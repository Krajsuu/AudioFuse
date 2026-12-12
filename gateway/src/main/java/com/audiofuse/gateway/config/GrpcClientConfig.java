package com.audiofuse.gateway.config;

import com.audiofuse.grpc.audio.AudioStreamServiceGrpc;
import io.grpc.Grpc;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.TlsChannelCredentials;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.File;
import java.io.IOException;
import java.util.concurrent.TimeUnit;

@Configuration
public class GrpcClientConfig {
    @Value("${ai.grpc.host:localhost}")
    private String aiServiceHost;

    @Value("${ai.grpc.port:50051}")
    private int aiServicePort;

    @Value("${ai.grpc.tls-ca:}")
    private String aiServiceTlsCa;

    private static final int GRPC_MAX_MESSAGE_LENGTH = 20 * 1024 * 1024; // 20 MB

    @Bean
    public ManagedChannel grpcChannel() throws IOException {
        ManagedChannelBuilder<?> builder = aiServiceTlsCa.isBlank()
                ? ManagedChannelBuilder.forAddress(aiServiceHost, aiServicePort).usePlaintext()
                : Grpc.newChannelBuilderForAddress(aiServiceHost, aiServicePort,
                        TlsChannelCredentials.newBuilder().trustManager(new File(aiServiceTlsCa)).build());
        return builder
                .maxInboundMessageSize(GRPC_MAX_MESSAGE_LENGTH)
                .keepAliveTime(20, TimeUnit.SECONDS)
                .keepAliveTimeout(10, TimeUnit.SECONDS)
                .keepAliveWithoutCalls(true)
                .idleTimeout(30, TimeUnit.SECONDS)
                .build();
    }

    @Bean
    public AudioStreamServiceGrpc.AudioStreamServiceStub audioStreamServiceStub(ManagedChannel channel){
        return AudioStreamServiceGrpc.newStub(channel);
    }
}
