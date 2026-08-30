package com.audiofuse.identityservice.controller;


import com.audiofuse.identityservice.DTO.LoginRequest;
import com.audiofuse.security.JwtUtil;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/identity")
public class AuthController{
    private final JwtUtil jwtUtil;

    public AuthController(JwtUtil jwtUtil){
        this.jwtUtil = jwtUtil;
    }

    @PostMapping("/login")
    public String login(@RequestBody LoginRequest request){
        if("admin".equals(request.username()) && "admin123".equals(request.password())){
            return jwtUtil.generateToken(request.username());
        } else {
            throw new RuntimeException("Zle dane logowania");
        }
    }
}
