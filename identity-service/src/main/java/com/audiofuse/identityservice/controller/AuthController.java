package com.audiofuse.identityservice.controller;


import com.audiofuse.identityservice.DTO.AuthResponse;
import com.audiofuse.identityservice.DTO.LoginRequest;
import com.audiofuse.identityservice.DTO.RegisterRequest;
import com.audiofuse.identityservice.service.AuthService;
import com.audiofuse.security.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.apache.coyote.Response;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/identity")
@RequiredArgsConstructor
public class AuthController{
    private final AuthService authService;

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@RequestBody LoginRequest request){
        String token = authService.loginUser(request.email(), request.password());
        AuthResponse response = new AuthResponse(token);
        return ResponseEntity.status(HttpStatus.OK).body(response);
    }

    @PostMapping("/register")
    public ResponseEntity<String> register(@RequestBody RegisterRequest request){
        String responseMessage = authService.registerUser(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(responseMessage);
    }

    @PostMapping("/verify")
    public ResponseEntity<String> verify(@RequestParam("token") String token){
        String responseMessage = authService.verifyAccount(token);
        return ResponseEntity.ok(responseMessage);
    }
}
