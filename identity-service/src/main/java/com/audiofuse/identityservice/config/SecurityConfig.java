package com.audiofuse.identityservice.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable()) // Wyłączamy ochronę CSRF, bo używamy JWT i REST API
                .authorizeHttpRequests(auth -> auth
                        // Zezwalamy na logowanie bez tokenu!
                        .requestMatchers("/api/identity/login", "/api/identity/status").permitAll()
                        // Pamiętasz nasze podejście? Ufamy Gatewayowi. Skoro żądanie tu dotarło,
                        // znaczy, że Gateway je zweryfikował. Dlatego resztę też przepuszczamy.
                        .anyRequest().permitAll()
                );

        return http.build();
    }
}