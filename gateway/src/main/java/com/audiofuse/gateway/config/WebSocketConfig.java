package com.audiofuse.gateway.config;

import com.audiofuse.gateway.websocket.AudioWebSocketHandler;
import org.springframework.web.reactive.HandlerMapping;

import java.util.HashMap;
import java.util.Map;

public class WebSocketConfig {
    private final AudioWebSocketHandler audioWebSocketHandler;

    public WebSocketConfig(AudioWebSocketHandler audioWebSocketHandler) {
        this.audioWebSocketHandler = audioWebSocketHandler;
    }

    @Bean
    public HandlerMapping webSocketMapping(){
        Map<String, Object> map = new HashMap<>();
        map.put("/ws/audio", audioWebSocketHandler);

        SimpleUrlHandlerMapping mapping = new SimpleUrlHandlerMapping();
        mapping.setUrlMap(map);
        mapping.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return mapping;
    }

    @Bean
    public WebSocketHandlerAdapter handlerAdapter() {
        return new WebSocketHandlerAdapter();
    }

}
