FROM maven:3.9.6-eclipse-temurin-21 AS builder
WORKDIR /build

COPY security-commons ./security-commons
RUN cd security-commons && mvn clean install -DskipTests

COPY gateway/pom.xml ./gateway/
COPY gateway/src ./gateway/src

RUN cd gateway && mvn clean package -Dmaven.test.skip=true

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

COPY --from=builder /build/gateway/target/*.jar app.jar

ENTRYPOINT ["java", "-jar", "app.jar"]