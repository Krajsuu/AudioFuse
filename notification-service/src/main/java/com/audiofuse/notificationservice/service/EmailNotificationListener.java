package com.audiofuse.notificationservice.service;

import com.audiofuse.notificationservice.DTO.UserRegistrationEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class EmailNotificationListener {
    private final JavaMailSender mailSender;

    @Value("${app.public-url:http://localhost:5173}")
    private String publicUrl;

    @RabbitListener(queues= "notification.activation.queue")
    public void handleUserRegistration(UserRegistrationEvent event) {
        if (event == null || event.email() == null || event.email().isBlank() || event.token() == null || event.token().isBlank()) {
            throw new IllegalArgumentException("Missing email or activation token in registration event");
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setTo(event.email());
        message.setSubject("AudioFuse - Aktywacja konta");
        String activationLink = publicUrl + "/verify?token=" + event.token();
        message.setText("Witaj!\n\nKliknij w poniższy link, aby aktywować konto:\n" + activationLink);
        mailSender.send(message);
        System.out.println("Mail wyslany - slay");
    }
}
