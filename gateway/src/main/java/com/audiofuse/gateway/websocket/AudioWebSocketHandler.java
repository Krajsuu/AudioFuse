package com.audiofuse.gateway.websocket;

import com.audiofuse.gateway.DTO.CreateSessionRequest;
import com.audiofuse.gateway.config.SessionClientConfig;
import com.audiofuse.grpc.audio.AudioRequest;
import com.audiofuse.grpc.audio.AudioResponse;
import com.audiofuse.grpc.audio.AudioStreamServiceGrpc;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.protobuf.ByteString;
import io.grpc.stub.StreamObserver;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.socket.WebSocketHandler;
import org.springframework.web.reactive.socket.WebSocketMessage;
import org.springframework.web.reactive.socket.WebSocketSession;
import org.springframework.web.util.UriComponentsBuilder;
import reactor.core.publisher.Mono;
import reactor.core.publisher.Sinks;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

@Component
public class AudioWebSocketHandler implements WebSocketHandler {
    private final AudioStreamServiceGrpc.AudioStreamServiceStub audioStub;
    private final WebClient sessionWebClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public AudioWebSocketHandler(AudioStreamServiceGrpc.AudioStreamServiceStub audioStub,
                                 WebClient sessionWebClient){
        this.audioStub = audioStub;
        this.sessionWebClient = sessionWebClient;
    }

    @Override
    public Mono<Void> handle(WebSocketSession session){
        String sessionId = session.getId();
        String userId = session.getHandshakeInfo().getHeaders().getFirst("X-User-Id");
        System.out.println("userId = " + userId);
        Instant startedAt= Instant.now();
        boolean sendTranscripts = "true".equalsIgnoreCase(UriComponentsBuilder
                .fromUri(session.getHandshakeInfo().getUri()).build().getQueryParams().getFirst("transcripts"));
        Sinks.Many<WebSocketMessage> outputSink = Sinks.many().unicast().onBackpressureBuffer();

        AtomicBoolean requestStreamClosed = new AtomicBoolean(false);
        AtomicLong totalBytes = new AtomicLong();
        AtomicInteger censoredSegments = new AtomicInteger();
        Set<String> categories = ConcurrentHashMap.newKeySet();
        AtomicLong lagSumMs = new AtomicLong();
        AtomicInteger responses = new AtomicInteger();

        @SuppressWarnings("unchecked")
        StreamObserver<AudioRequest>[] requestObserverHolder = new StreamObserver[1];
        Runnable completeRequestStream = () -> {
            if (requestStreamClosed.compareAndSet(false, true)) {
                requestObserverHolder[0].onCompleted();
            }
        };

        requestObserverHolder[0] = audioStub.processAudioStream(new StreamObserver<AudioResponse>() {
            @Override
            public void onNext(AudioResponse audioResponse) {
                byte[] responseBytes = audioResponse.getProcessedChunk().toByteArray();
                long bytesSoFar = totalBytes.addAndGet(responseBytes.length);

                if (audioResponse.getWasCensored()) {
                    censoredSegments.incrementAndGet();
                }
                categories.addAll(audioResponse.getFlaggedCategoriesList());

                long elapsedMs = Instant.now().toEpochMilli() - startedAt.toEpochMilli();
                long audioPositionMs = bytesSoFar * 1000 / 32000;
                lagSumMs.addAndGet(elapsedMs - audioPositionMs);
                responses.incrementAndGet();
                outputSink.tryEmitNext(session.binaryMessage(factory -> factory.wrap(responseBytes)));
                if (sendTranscripts) {
                    try {
                        String json = objectMapper.writeValueAsString(Map.of(
                                "transcript", audioResponse.getTranscript(),
                                "wasCensored", audioResponse.getWasCensored(),
                                "flaggedCategories", audioResponse.getFlaggedCategoriesList()
                        ));
                        outputSink.tryEmitNext(session.textMessage(json));
                    } catch (JsonProcessingException e) {
                        System.err.println("Nie udało się zserializować transkrypcji: " + e.getMessage());
                    }
                }
            }

            @Override
            public void onError(Throwable throwable) {
                System.err.println("BŁĄD GRPC: " + throwable.getMessage());
                outputSink.tryEmitError(throwable);
                session.close().subscribe();
            }

            @Override
            public void onCompleted() {
                outputSink.tryEmitComplete();
                session.close().subscribe();
            }
        });
        StreamObserver<AudioRequest> requestObserver = requestObserverHolder[0];

        Mono<Void> inbound = session.receive()
                .doOnNext(message -> {
                    if (message.getType() == WebSocketMessage.Type.TEXT) {
                        completeRequestStream.run();
                        return;
                    }
                    byte[] payload = new byte[message.getPayload().readableByteCount()];
                    message.getPayload().read(payload);
                    AudioRequest request = AudioRequest.newBuilder()
                            .setSessionId(sessionId)
                            .setAudioChunk(ByteString.copyFrom(payload))
                            .setSampleRate(16000)
                            .build();
                    requestObserver.onNext(request);
                })
                .doOnComplete(completeRequestStream::run)
                .doOnError(throwable -> {
                    if (requestStreamClosed.compareAndSet(false, true)) {
                        requestObserver.onError(throwable);
                    }
                })
                .then();

        Mono<Void> outbound = session.send(outputSink.asFlux());

        return Mono.when(inbound, outbound).doFinally(signal -> {

            int n = responses.get();
            long avgLagMs = n == 0 ? 0 : lagSumMs.get() / n;
            double durationSeconds = totalBytes.get() / 32000.0;
            if(userId != null && n != 0) {
                CreateSessionRequest request = new CreateSessionRequest(
                        userId, startedAt, (int) durationSeconds, (censoredSegments.get() > 0), censoredSegments.get(), (int) avgLagMs, List.copyOf(categories)
                );
                sessionWebClient.post()
                        .uri("/internal/sessions").bodyValue(request).retrieve().toBodilessEntity()
                        .doOnError(e -> System.out.println("Nie zapisano sesji" + e.getMessage()))
                        .onErrorResume(e -> Mono.empty()).subscribe();
            }
        });
    }

}
