package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.model.ModeratedVersion;
import com.audiofuse.sessionservice.model.ModerationStatus;
import com.audiofuse.sessionservice.model.Recording;
import com.audiofuse.sessionservice.repository.ModeratedVersionRepository;
import io.minio.GetObjectArgs;
import io.minio.MinioClient;
import io.minio.StatObjectArgs;
import io.minio.StatObjectResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.InputStream;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class AudioService {
    private static final Pattern RANGE = Pattern.compile("^bytes=([0-9]*)-([0-9]*)$");

    private final MinioClient minioClient;
    private final RecordingAccess access;
    private final ModeratedVersionRepository moderatedVersions;

    @Value("${minio.original-bucket}")
    private String originalBucket;

    @Value("${minio.moderated-bucket}")
    private String moderatedBucket;

    public enum Variant { ORIGINAL, MODERATED }

    public record AudioPart(InputStream stream, String contentType, String fileName,
                            long start, long end, long total, boolean partial) {
        public long length() { return end - start + 1; }
    }

    public static class RangeNotSatisfiable extends RuntimeException {
        public final long total;
        public RangeNotSatisfiable(long total) { super("Nieprawidłowy zakres"); this.total = total; }
    }

    public AudioPart open(UUID userId, String role, UUID recordingId, Variant variant, String rangeHeader) {
        Recording r = access.require(userId, role, recordingId);
        if (r.getObjectKeyOriginal() == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Sesja na żywo nie ma zapisanego audio");
        }
        String bucket;
        String key;
        String fileName;
        if (variant == Variant.MODERATED) {
            ModeratedVersion v = moderatedVersions.findFirstByRecordingIdAndModerationStatusOrderByCreatedAtDesc(recordingId, ModerationStatus.DONE)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Brak zmoderowanej wersji"));
            bucket = moderatedBucket;
            key = v.getObjectKey();
            fileName = "moderated_" + baseName(r.getOriginalName()) + ".mp3";
        } else {
            bucket = originalBucket;
            key = r.getObjectKeyOriginal();
            fileName = r.getOriginalName();
        }

        try {
            StatObjectResponse stat = minioClient.statObject(StatObjectArgs.builder().bucket(bucket).object(key).build());
            long total = stat.size();
            long[] range = parseRange(rangeHeader, total);
            boolean partial = range != null;
            long start = partial ? range[0] : 0;
            long end = partial ? range[1] : total - 1;

            GetObjectArgs.Builder get = GetObjectArgs.builder().bucket(bucket).object(key);
            if (partial) get.offset(start).length(end - start + 1);
            InputStream in = minioClient.getObject(get.build());

            String type = stat.contentType() != null ? stat.contentType() : r.getContentType();
            return new AudioPart(in, type, fileName, start, end, total, partial);
        } catch (RangeNotSatisfiable | ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Nie udało się odczytać pliku z magazynu");
        }
    }

    static long[] parseRange(String header, long total) {
        if (header == null || header.isBlank()) return null;
        Matcher m = RANGE.matcher(header.trim());
        if (!m.matches() || total == 0) throw new RangeNotSatisfiable(total);
        String a = m.group(1), b = m.group(2);
        long start, end;
        if (a.isEmpty()) {                       // bytes=-n: ostatnie n bajtów
            if (b.isEmpty()) throw new RangeNotSatisfiable(total);
            long n = Long.parseLong(b);
            if (n == 0) throw new RangeNotSatisfiable(total);
            start = Math.max(0, total - n);
            end = total - 1;
        } else {
            start = Long.parseLong(a);
            end = b.isEmpty() ? total - 1 : Math.min(Long.parseLong(b), total - 1);
        }
        if (start >= total || start > end) throw new RangeNotSatisfiable(total);
        return new long[]{start, end};
    }

    private static String baseName(String name) {
        if (name == null || name.isBlank()) return "nagranie";
        int dot = name.lastIndexOf('.');
        return dot > 0 ? name.substring(0, dot) : name;
    }
}
