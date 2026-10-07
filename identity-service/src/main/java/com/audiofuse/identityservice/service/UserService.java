package com.audiofuse.identityservice.service;

import com.audiofuse.identityservice.DTO.AuthResponse;
import com.audiofuse.identityservice.model.Role;
import com.audiofuse.identityservice.model.User;
import com.audiofuse.identityservice.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
@RequiredArgsConstructor
public class UserService {
    public final UserRepository userRepository;
    public final PasswordEncoder passwordEncoder;

    public User createNewUser(String email, String rawPassword){
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setRole(Role.ROLE_USER);

        return userRepository.save(user);
    }

    public User getUserByEmail(String email){
        return userRepository.findByEmail(email).orElseThrow(() -> new RuntimeException("User not found"));
    }

    public Boolean isEmailTaken(String email){
        return userRepository.existsByEmail(email);
    }

    public Boolean isAccountActivated(String email){
        return userRepository.findByEmail(email).map(User::getIsEnabled).orElse(false);
    }

    public Boolean isPasswordValid(String rawPassword, String email){
        User user = userRepository.findByEmail(email).orElseThrow(()-> new RuntimeException("User not found"));
        return passwordEncoder.matches(rawPassword, user.getPasswordHash());
    }

}
