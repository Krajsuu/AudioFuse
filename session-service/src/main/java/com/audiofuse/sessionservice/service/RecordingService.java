package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.messaging.AnalysingRequestMessage;
import com.audiofuse.sessionservice.messaging.RecordingQueuedEvent;
import com.audiofuse.sessionservice.model.Recording;
import com.audiofuse.sessionservice.model.RecordingStatus;
import com.audiofuse.sessionservice.model.Source;
import com.audiofuse.sessionservice.model.ModeratedVersion;
import com.audiofuse.sessionservice.repository.FlagRepository;
import com.audiofuse.sessionservice.repository.ModeratedVersionRepository;
import com.audiofuse.sessionservice.repository.RecordingRepository;
import com.audiofuse.sessionservice.repository.RecordingStatsRepository;
import com.audiofuse.sessionservice.repository.SegmentRepository;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.InputStream;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RecordingService {
    private static final Set<String> EXT = Set.of("mp3", "wav", "m4a", "ogg", "flac", "webm");

    private final MinioClient minioClient;
    private final RecordingRepository recordings;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate transactionTemplate;
    private final RecordingAccess access;

    private final FlagRepository flags;
    private final SegmentRepository segments;
    private final RecordingStatsRepository stats;
    private final ModeratedVersionRepository moderatedVersions;

    @Value("${minio.original-bucket}")
    private String bucket;

    @Value("${minio.moderated-bucket}")
    private String moderatedBucket;

    public Recording upload(UUID userId, MultipartFile file) {
        String name = Optional.ofNullable(file.getOriginalFilename()).orElse(UUID.randomUUID().toString());
        String ext = name.contains(".") ? name.substring(name.lastIndexOf(".") + 1).toLowerCase() : "";
        String type = Optional.ofNullable(file.getContentType()).orElse("");
        if (file.isEmpty() || !EXT.contains(ext) || type.startsWith("video/")) {
            throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Dozwolone tylko pliki audio");
        }
        String key = userId + "/" + UUID.randomUUID() + "." + ext;
        try (InputStream in = file.getInputStream()) {
            minioClient.putObject(PutObjectArgs.builder()
                    .bucket(bucket)
                    .object(key)
                    .stream(in, file.getSize(), -1)
                    .contentType(type)
                    .build()
            );
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Nie udalo sie przetworzyc pliku.");
        }

        try {
            return transactionTemplate.execute(status -> {
                Recording record = new Recording();
                record.setUserID(userId);
                record.setOriginalName(name);
                record.setContentType(type);
                record.setSizeBytes(file.getSize());
                record.setSource(Source.UPLOAD);
                record.setStatus(RecordingStatus.QUEUED);
                record.setObjectKeyOriginal(key);
                record = recordings.save(record);
                events.publishEvent(new RecordingQueuedEvent(
                        new AnalysingRequestMessage(record.getId(), userId, bucket, key)
                ));
                return record;
            });
        } catch (RuntimeException e) {
            removeQuietly(key);
            throw e;
        }

    }

    public Recording reanalyze(UUID userId, String role, UUID recordingId) {
        return transactionTemplate.execute(status -> {
            Recording r = access.require(userId, role, recordingId);
            if (r.getStatus() == RecordingStatus.QUEUED || r.getStatus() == RecordingStatus.PROCESSING) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Analiza nagrania już trwa");
            }
            r.setStatus(RecordingStatus.QUEUED);
            r.setProgress(0.0);
            r.setErrorMessage(null);
            r = recordings.save(r);
            events.publishEvent(new RecordingQueuedEvent(
                    new AnalysingRequestMessage(r.getId(), r.getUserID(), bucket, r.getObjectKeyOriginal())
            ));
            return r;
        });
    }

    public void delete(UUID userId, String role, UUID recordingId) {
        Recording r = access.require(userId, role, recordingId);
        List<String> moderatedKeys = moderatedVersions.findByRecordingIdOrderByCreatedAtDesc(recordingId)
                .stream().map(ModeratedVersion::getObjectKey).toList();

        transactionTemplate.executeWithoutResult(status -> {
            flags.deleteByRecordingId(recordingId);
            segments.deleteByRecordingId(recordingId);
            stats.deleteByRecordingId(recordingId);
            moderatedVersions.deleteByRecordingId(recordingId);
            recordings.deleteById(recordingId);
        });

        removeQuietly(bucket, r.getObjectKeyOriginal());
        moderatedKeys.forEach(key -> removeQuietly(moderatedBucket, key));
    }

    private void removeQuietly(String key) {
        removeQuietly(bucket, key);
    }

    private void removeQuietly(String bucket, String key){
        try {
            minioClient.removeObject(RemoveObjectArgs.builder()
                    .bucket(bucket)
                    .object(key)
                    .build());
        } catch(Exception ignored){

        }
    }

}
