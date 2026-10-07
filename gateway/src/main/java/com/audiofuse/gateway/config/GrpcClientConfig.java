package com.audiofuse.gateway.config;

import com.audiofuse.grpc.audio.AudioStreamServiceGrpc;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.TimeUnit;

@Configuration
public class GrpcClientConfig {
    @Value("${ai.service.host:localhost}")
    private String aiServiceHost;

    @Value("${ai.service.port:50051}")
    private int aiServicePort;

    private static final int GRPC_MAX_MESSAGE_LENGTH = 20 * 1024 * 1024; // 20 MB

    @Bean
    public ManagedChannel grpcChannel(){
        return ManagedChannelBuilder.forAddress(aiServiceHost,aiServicePort)
                .usePlaintext()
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
