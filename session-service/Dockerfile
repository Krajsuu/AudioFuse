FROM maven:3.9.6-eclipse-temurin-21 AS builder
WORKDIR /build

COPY security-commons ./security-commons
RUN cd security-commons && mvn clean install -DskipTests

COPY session-service/pom.xml ./session-service/
COPY session-service/src ./session-service/src

RUN cd session-service && mvn clean package -Dmaven.test.skip=true

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

COPY --from=builder /build/session-service/target/*.jar app.jar

ENTRYPOINT ["java", "-jar", "app.jar"]