package com.audiofuse.sessionservice.controller;

import com.audiofuse.sessionservice.DTO.ModerationResponse;
import com.audiofuse.sessionservice.DTO.RecordingDetailResponse;
import com.audiofuse.sessionservice.DTO.RecordingResponse;
import com.audiofuse.sessionservice.DTO.SegmentResponse;
import com.audiofuse.sessionservice.service.AudioService;
import com.audiofuse.sessionservice.service.RecordingQueryService;
import com.audiofuse.sessionservice.service.RecordingService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/recordings")
@RequiredArgsConstructor
public class RecordingsController {
    private static final String USER = "X-User-Id";
    private static final String ROLE = "X-User-Role";

    private final RecordingService recordingService;
    private final RecordingQueryService queries;
    private final AudioService audioService;


    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<RecordingResponse> upload(@RequestHeader(USER) UUID userId,
                                                    @RequestParam("file") MultipartFile file) {
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(RecordingResponse.from(recordingService.upload(userId, file)));
    }

    @GetMapping
    public Page<RecordingResponse> list(@RequestHeader(USER) UUID userId,
                                        @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC)
                                        Pageable pageable) {
        return queries.listOwn(userId, pageable);
    }

    @GetMapping("/{id}")
    public RecordingDetailResponse get(@RequestHeader(USER) UUID userId,
                                       @RequestHeader(value = ROLE, required = false) String role,
                                       @PathVariable UUID id) {
        return queries.detail(userId, role, id);
    }

    @GetMapping("/{id}/segments")
    public List<SegmentResponse> segments(@RequestHeader(USER) UUID userId,
                                          @RequestHeader(value = ROLE, required = false) String role,
                                          @PathVariable UUID id) {
        return queries.segments(userId, role, id);
    }


    @GetMapping("/{id}/audio")
    public ResponseEntity<StreamingResponseBody> audio(@RequestHeader(USER) UUID userId,
                                                       @RequestHeader(value = ROLE, required = false) String role,
                                                       @RequestHeader(value = HttpHeaders.RANGE, required = false) String range,
                                                       @PathVariable UUID id,
                                                       @RequestParam(defaultValue = "original") String variant,
                                                       @RequestParam(defaultValue = "false") boolean download) {
        AudioService.Variant v = "moderated".equalsIgnoreCase(variant)
                ? AudioService.Variant.MODERATED : AudioService.Variant.ORIGINAL;
        AudioService.AudioPart part;
        try {
            part = audioService.open(userId, role, id, v, range);
        } catch (AudioService.RangeNotSatisfiable e) {
            return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    .header(HttpHeaders.CONTENT_RANGE, "bytes */" + e.total)
                    .build();
        }

        StreamingResponseBody body = out -> {
            try (InputStream in = part.stream()) {
                in.transferTo(out);
            }
        };
        ContentDisposition disposition = (download ? ContentDisposition.attachment() : ContentDisposition.inline())
                .filename(part.fileName(), StandardCharsets.UTF_8)
                .build();
        String type = part.contentType() == null || part.contentType().isBlank()
                ? MediaType.APPLICATION_OCTET_STREAM_VALUE : part.contentType();

        ResponseEntity.BodyBuilder res = ResponseEntity
                .status(part.partial() ? HttpStatus.PARTIAL_CONTENT : HttpStatus.OK)
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .contentType(MediaType.parseMediaType(type))
                .contentLength(part.length());
        if (part.partial()) {
            res.header(HttpHeaders.CONTENT_RANGE, "bytes " + part.start() + "-" + part.end() + "/" + part.total());
        }
        return res.body(body);
    }

    @PostMapping("/{id}/reanalyze")
    public ResponseEntity<RecordingResponse> reanalyze(@RequestHeader(USER) UUID userId,
                                                       @RequestHeader(value = ROLE, required = false) String role,
                                                       @PathVariable UUID id) {
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(RecordingResponse.from(recordingService.reanalyze(userId, role, id)));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@RequestHeader(USER) UUID userId,
                       @RequestHeader(value = ROLE, required = false) String role,
                       @PathVariable UUID id) {
        recordingService.delete(userId, role, id);
    }

    @PostMapping("/{id}/moderate")
    public ResponseEntity<ModerationResponse> moderate(@RequestHeader(USER) UUID userId,
                                                       @RequestHeader(value = ROLE, required = false) String role,
                                                       @PathVariable UUID id) {
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(ModerationResponse.from(recordingService.moderate(userId, role, id), id));
    }
}
