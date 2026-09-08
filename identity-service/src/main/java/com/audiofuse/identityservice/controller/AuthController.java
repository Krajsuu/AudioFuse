package com.audiofuse.identityservice.controller;


import com.audiofuse.identityservice.DTO.LoginRequest;
import com.audiofuse.identityservice.DTO.RegisterRequest;
import com.audiofuse.identityservice.service.AuthService;
import com.audiofuse.identityservice.service.UserService;
import com.audiofuse.security.JwtUtil;
import lombok.AllArgsConstructor;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/identity")
@RequiredArgsConstructor
public class AuthController{
    private final JwtUtil jwtUtil;
    private final AuthService authService;

    @PostMapping("/login")
    public String login(@RequestBody LoginRequest request){
        if("admin".equals(request.username()) && "admin123".equals(request.password())){
            return jwtUtil.generateToken(request.username());
        } else {
            throw new RuntimeException("Zle dane logowania");
        }
    }

    @PostMapping("/register")
    public String register(@RequestBody RegisterRequest request){
        String responseMessage = authService.registerUser(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(responseMessage);
    }
}
