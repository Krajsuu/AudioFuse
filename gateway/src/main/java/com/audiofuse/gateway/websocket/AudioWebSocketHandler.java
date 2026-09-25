package com.audiofuse.gateway.websocket;

import com.audiofuse.grpc.audio.AudioRequest;
import com.audiofuse.grpc.audio.AudioResponse;
import com.audiofuse.grpc.audio.AudioStreamServiceGrpc;
import com.google.protobuf.ByteString;
import io.grpc.stub.StreamObserver;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.socket.WebSocketHandler;
import org.springframework.web.reactive.socket.WebSocketMessage;
import org.springframework.web.reactive.socket.WebSocketSession;
import reactor.core.publisher.Mono;
import reactor.core.publisher.Sinks;

import java.util.concurrent.atomic.AtomicBoolean;

@Component
public class AudioWebSocketHandler implements WebSocketHandler {
    private final AudioStreamServiceGrpc.AudioStreamServiceStub audioStub;

    public AudioWebSocketHandler(AudioStreamServiceGrpc.AudioStreamServiceStub audioStub){
        this.audioStub = audioStub;
    }

    @Override
    public Mono<Void> handle(WebSocketSession session){
        String sessionId = session.getId();
        Sinks.Many<WebSocketMessage> outputSink = Sinks.many().unicast().onBackpressureBuffer();
        AtomicBoolean requestStreamClosed = new AtomicBoolean(false);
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
                outputSink.tryEmitNext(session.binaryMessage(factory -> factory.wrap(responseBytes)));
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

        return Mono.when(inbound, outbound);
    }

}
