package com.audiofuse.sessionservice.config;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.support.converter.JacksonJsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RabbitMQConfig {
    public static final String EXCHANGE_NAME = "analysis.exchange";

    public static final String ANALYSIS_REQUESTS_QUEUE = "analysis.requests";
    public static final String MODERATION_REQUESTS_QUEUE = "moderation.requests";
    public static final String ANALYSIS_EVENTS_QUEUE = "analysis.events";

    public static final String ANALYSIS_REQUESTED_KEY = "analysis.requested";
    public static final String MODERATION_REQUESTED_KEY = "moderation.requested";
    public static final String ANALYSIS_EVENT_KEY = "analysis.event";

    public static final String DLX_NAME = "analysis.dlx";
    public static final String DLQ_SUFFIX = ".dlq";

    @Bean
    TopicExchange analysisExchange() {
        return new TopicExchange(EXCHANGE_NAME, true, false);
    }

    @Bean
    DirectExchange deadLetterExchange() {
        return new DirectExchange(DLX_NAME, true, false);
    }

    @Bean
    Queue analysisRequestsQueue() {
        return withDeadLetter(ANALYSIS_REQUESTS_QUEUE);
    }

    @Bean
    Queue moderationRequestsQueue() {
        return withDeadLetter(MODERATION_REQUESTS_QUEUE);
    }

    @Bean
    Queue analysisEventsQueue() {
        return withDeadLetter(ANALYSIS_EVENTS_QUEUE);
    }

    @Bean
    Queue analysisRequestsDlq() {
        return QueueBuilder.durable(ANALYSIS_REQUESTS_QUEUE + DLQ_SUFFIX).build();
    }

    @Bean
    Queue moderationRequestsDlq() {
        return QueueBuilder.durable(MODERATION_REQUESTS_QUEUE + DLQ_SUFFIX).build();
    }

    @Bean
    Queue analysisEventsDlq() {
        return QueueBuilder.durable(ANALYSIS_EVENTS_QUEUE + DLQ_SUFFIX).build();
    }

    @Bean
    Binding analysisRequestsDlqBinding() {
        return BindingBuilder.bind(analysisRequestsDlq()).to(deadLetterExchange()).with(ANALYSIS_REQUESTS_QUEUE);
    }

    @Bean
    Binding moderationRequestsDlqBinding() {
        return BindingBuilder.bind(moderationRequestsDlq()).to(deadLetterExchange()).with(MODERATION_REQUESTS_QUEUE);
    }

    @Bean
    Binding analysisEventsDlqBinding() {
        return BindingBuilder.bind(analysisEventsDlq()).to(deadLetterExchange()).with(ANALYSIS_EVENTS_QUEUE);
    }

    private static Queue withDeadLetter(String name) {
        return QueueBuilder.durable(name)
                .deadLetterExchange(DLX_NAME)
                .deadLetterRoutingKey(name)
                .build();
    }

    @Bean
    Binding analysisRequestedBinding() {
        return BindingBuilder.bind(analysisRequestsQueue()).to(analysisExchange()).with(ANALYSIS_REQUESTED_KEY);
    }

    @Bean
    Binding moderationRequestedBinding() {
        return BindingBuilder.bind(moderationRequestsQueue()).to(analysisExchange()).with(MODERATION_REQUESTED_KEY);
    }

    @Bean
    Binding analysisEventBinding() {
        return BindingBuilder.bind(analysisEventsQueue()).to(analysisExchange()).with(ANALYSIS_EVENT_KEY);
    }

    @Bean
    MessageConverter jsonMessageConverter() {
        return new JacksonJsonMessageConverter();
    }
}
