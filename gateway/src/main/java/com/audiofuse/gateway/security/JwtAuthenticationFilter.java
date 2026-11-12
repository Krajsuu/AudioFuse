package com.audiofuse.gateway.security;
import com.audiofuse.security.JwtUtil;
import com.audiofuse.security.model.TokenPayload;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import org.springframework.http.HttpStatus;
import reactor.core.publisher.Mono;
import java.util.List;

@Component
public class JwtAuthenticationFilter implements WebFilter {
    private final JwtUtil jwtUtil;

    public JwtAuthenticationFilter(JwtUtil jwtUtil){
        this.jwtUtil = jwtUtil;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain){
        String token = null;
        String path = exchange.getRequest().getPath().toString();

        if(exchange.getRequest().getMethod() == HttpMethod.OPTIONS) return chain.filter(exchange);

        if(path.contains("/api/identity/login") ||
                path.contains("/api/identity/register") ||
                path.contains("/api/identity/verify") ||
                path.contains("/actuator")) {
            return chain.filter(exchange);
        }

        if (exchange.getRequest().getHeaders().containsKey(HttpHeaders.AUTHORIZATION)) {
            String authHeader = exchange.getRequest().getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
            if (authHeader != null && authHeader.startsWith("Bearer ")) {
                token = authHeader.substring(7).trim();
            }
        } else if (exchange.getRequest().getQueryParams().containsKey("token")) {
            token = exchange.getRequest().getQueryParams().getFirst("token");
        } else if (token == null || token.isEmpty()){
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }

        if(jwtUtil.isTokenValid(token)) {
                TokenPayload payload = jwtUtil.getPayloadFromToken(token);

                ServerHttpRequest modifiedRequest = exchange.getRequest().mutate()
                        .header("X-User-Email", payload.email())
                        .header("X-User-Role", payload.role())
                        .header("X-User-Id", payload.userId())
                        .build();

                ServerWebExchange modifiedExchange = exchange.mutate().request(modifiedRequest).build();

                UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(payload.email(), null, List.of(new SimpleGrantedAuthority(payload.role())));
                return chain.filter(modifiedExchange)
                        .contextWrite(ReactiveSecurityContextHolder.withAuthentication(auth));

        }
        return chain.filter(exchange);
    }
}
