package com.audiofuse.gateway.config;

import com.audiofuse.gateway.websocket.AudioWebSocketHandler;
import com.audiofuse.gateway.websocket.LiveWebSocketHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.reactive.HandlerMapping;
import org.springframework.web.reactive.handler.SimpleUrlHandlerMapping;
import org.springframework.web.reactive.socket.server.support.WebSocketHandlerAdapter;

import java.util.HashMap;
import java.util.Map;

@Configuration
public class WebSocketConfig {
    private final AudioWebSocketHandler audioWebSocketHandler;
    private final LiveWebSocketHandler liveWebSocketHandler;

    public WebSocketConfig(AudioWebSocketHandler audioWebSocketHandler, LiveWebSocketHandler liveWebSocketHandler) {
        this.audioWebSocketHandler = audioWebSocketHandler;
        this.liveWebSocketHandler = liveWebSocketHandler;
    }

    @Bean
    public HandlerMapping webSocketMapping(){
        Map<String, Object> map = new HashMap<>();
        map.put("/ws/audio", audioWebSocketHandler);
        map.put("/ws/live", liveWebSocketHandler);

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
