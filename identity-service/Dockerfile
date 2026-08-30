FROM maven:3.9.6-eclipse-temurin-21 AS builder
WORKDIR /build

COPY security-commons ./security-commons
RUN cd security-commons && mvn clean install -DskipTests

COPY identity-service/pom.xml ./identity-service/
COPY identity-service/src ./identity-service/src

RUN cd identity-service && mvn clean package -Dmaven.test.skip=true

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

COPY --from=builder /build/identity-service/target/*.jar app.jar

ENTRYPOINT ["java", "-jar", "app.jar"]