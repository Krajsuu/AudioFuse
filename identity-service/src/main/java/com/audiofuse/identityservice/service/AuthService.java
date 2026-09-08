package com.audiofuse.identityservice.service;

import com.audiofuse.identityservice.DTO.RegisterRequest;
import com.audiofuse.identityservice.model.User;
import com.audiofuse.identityservice.repository.TokenRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AuthService {
    public final TokenRepository tokenRepository;
    public final UserService userService;

    @Transactional
    public String registerUser(RegisterRequest request){
        if(userService.isEmailTekan(request.email())){
            throw new RuntimeException("Email already taken");
        }
        User newUser = userService.createNewUser(request.email(), request.password());
        return "registered!";
    }

}
