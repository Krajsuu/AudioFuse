package com.audiofuse.gateway.config;

import com.audiofuse.grpc.audio.AudioStreamServiceGrpc;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class GrpcClientConfig {
    @Value("${ai.service.host:localhost}")
    private String aiServiceHost;

    @Value("${ai.service.port:50051}")
    private int aiServicePort;

    @Bean
    public ManagedChannel grpcChannel(){
        return ManagedChannelBuilder.forAddress(aiServiceHost,aiServicePort)
                .usePlaintext()
                .build();
    }

    @Bean
    public AudioStreamServiceGrpc.AudioStreamServiceStub audioStreamServiceStub(ManagedChannel channel){
        return AudioStreamServiceGrpc.newStub(channel);
    }
}
