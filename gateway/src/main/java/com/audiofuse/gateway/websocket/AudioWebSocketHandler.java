package com.audiofuse.gateway.websocket;

import com.audiofuse.grpc.audio.AudioRequest;
import com.audiofuse.grpc.audio.AudioResponse;
import com.audiofuse.grpc.audio.AudioStreamServiceGrpc;
import com.google.protobuf.ByteString;
import io.grpc.stub.StreamObserver;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.socket.WebSocketHandler;
import org.springframework.web.reactive.socket.WebSocketSession;
import reactor.core.publisher.Mono;

@Component
public class AudioWebSocketHandler implements WebSocketHandler {
    private final AudioStreamServiceGrpc.AudioStreamServiceStub audioStub;

    public AudioWebSocketHandler(AudioStreamServiceGrpc.AudioStreamServiceStub audioStub){
        this.audioStub = audioStub;
    }

    @Override
    public Mono<Void> handle(WebSocketSession session){
        String sessionId = session.getId();
        StreamObserver<AudioRequest> requestObserver = audioStub.processAudioStream(new StreamObserver<AudioResponse>() {
            @Override
            public void onNext(AudioResponse audioResponse) {
                byte[] responseBytes = audioResponse.getProcessedChunk().toByteArray();
                session.send(Mono.just(session.binaryMessage(factory -> factory.wrap(responseBytes))))
                        .subscribe();
            }

            @Override
            public void onError(Throwable throwable) {
                System.err.println("BŁĄD GRPC: " + throwable.getMessage());
                session.close().subscribe();
            }

            @Override
            public void onCompleted() {
                session.close().subscribe();
            }
        });
        return session.receive()
                .doOnNext(message -> {
                    byte[] payload = new byte[message.getPayload().readableByteCount()];
                    message.getPayload().read(payload);
                    AudioRequest request = AudioRequest.newBuilder()
                            .setSessionId(sessionId)
                            .setAudioChunk(ByteString.copyFrom(payload))
                            .setSampleRate(16000)
                            .build();
                    requestObserver.onNext(request);
                })
                .doOnComplete(requestObserver::onCompleted)
                .doOnError(requestObserver::onError)
                .then();
    }

}
