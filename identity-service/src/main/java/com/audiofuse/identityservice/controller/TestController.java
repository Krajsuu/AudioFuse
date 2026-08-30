package com.audiofuse.identityservice.controller;

import com.audiofuse.identityservice.DTO.LoginRequest;
import com.audiofuse.identityservice.service.JwtProvider;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/identity")
public class TestController {

    private final JwtProvider jwtProvider;

    public TestController(JwtProvider jwtProvider){
        this.jwtProvider = jwtProvider;
    }

    @GetMapping("/status")
    public String getStatus(){
        return "Hello! Identity-service is working on port 8081";
    }
}
