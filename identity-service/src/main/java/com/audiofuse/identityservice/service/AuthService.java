package com.audiofuse.identityservice.service;

import com.audiofuse.identityservice.DTO.RegisterRequest;
import com.audiofuse.identityservice.config.RabbitMQConfig;
import com.audiofuse.identityservice.event.UserRegisterEvent;
import com.audiofuse.identityservice.model.TokenType;
import com.audiofuse.identityservice.model.User;
import com.audiofuse.identityservice.model.VerificationToken;
import com.audiofuse.identityservice.repository.TokenRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Service;
import com.audiofuse.security.JwtUtil;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuthService {
    public final TokenRepository tokenRepository;
    public final UserService userService;
    private final JwtUtil jwtUtil;
    private final RabbitTemplate rabbitTemplate;

    @Transactional
    public String registerUser(RegisterRequest request){
        if(userService.isEmailTaken(request.email())){
            throw new RuntimeException("Email already taken");
        }
        User newUser = userService.createNewUser(request.email(), request.password());

        String tokenValue = UUID.randomUUID().toString();
        VerificationToken token = new VerificationToken();
        token.setUser(newUser);
        token.setToken(tokenValue);
        token.setTokenType(TokenType.ACCOUNT_ACTIVATION);
        token.setExpiresAt(Instant.now().plus(Duration.ofHours(24)));

        tokenRepository.save(token);

        UserRegisterEvent event = new UserRegisterEvent(newUser.getEmail(), tokenValue);
        rabbitTemplate.convertAndSend(
                RabbitMQConfig.EXCHANGE_NAME,
                RabbitMQConfig.ROUTING_KEY,
                event
        );


        System.out.println("\n=== [MOCK EMAIL] ===");
        System.out.println("Do: " + newUser.getEmail());
        System.out.println("Kliknij w link, aby aktywować konto:");
        System.out.println("http://localhost:8080/api/identity/verify?token=" + tokenValue);
        System.out.println("====================\n");
        return "registered!";
    }

    @Transactional
    public String verifyAccount(String tokenValue){
        VerificationToken token = tokenRepository.findByToken(tokenValue).orElseThrow(() -> new RuntimeException("Nieprawidlowy token!"));
        if(token.getExpiresAt().isBefore(Instant.now())){
            throw new RuntimeException("Token wygasl");
        }
        User user = token.getUser();
        user.setIsEnabled(true);
        tokenRepository.delete(token);
        return "Konto zostalo aktywowane";
    }

    @Transactional
    public String loginUser(String email, String password){
        if(!userService.isEmailTaken(email)){
            throw new RuntimeException("Account doesn't exist");
        }
        if(!userService.isAccountActivated(email)){
            throw new RuntimeException("Account is not Activated");
        }
        if(userService.isPasswordValid(password, email)){
            User user = userService.getUserByEmail(email);
            return jwtUtil.generateToken(email, user.getRole().toString(), user.getId().toString());
        } else {
            throw new RuntimeException("Password incorrect");
        }
    }

}
