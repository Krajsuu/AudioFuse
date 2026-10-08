package com.audiofuse.gateway.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.reactive.function.client.WebClient;

@Configuration
public class SessionClientConfig {
    @Value("${session.service.host}") private String host;
    @Value("${session.service.port}") private int port;

    @Bean
    public WebClient sessionWebClient(){
        return WebClient.builder().baseUrl("http://"+host+":"+port).build();
    }
}
