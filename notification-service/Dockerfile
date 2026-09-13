FROM maven:3.9.6-eclipse-temurin-21 AS builder
WORKDIR /build

COPY notification-service/pom.xml ./notification-service/
COPY notification-service/src ./notification-service/src

RUN cd notification-service && mvn clean package -Dmaven.test.skip=true

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

COPY --from=builder /build/notification-service/target/*.jar app.jar

ENTRYPOINT ["java", "-jar", "app.jar"]