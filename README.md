AudioFuse Project

## Uruchomienie (TLS)

Cała komunikacja sieciowa jest szyfrowana certyfikatami wystawionymi przez lokalne CA projektu.

1. Wygeneruj certyfikaty (Git Bash / Linux / macOS, wymagane `openssl` i Docker):

   ```
   bash tls/generate-certs.sh
   ```

   Pliki trafiają do `tls/certs/` (poza repozytorium). Ponowne uruchomienie odnawia certyfikaty usług,
   a `--new-ca` dodatkowo tworzy nowe CA.

2. Zaimportuj `tls/certs/ca.crt` do zaufanych głównych urzędów certyfikacji (Windows: `certmgr.msc` →
   Zaufane główne urzędy certyfikacji → Importuj), żeby przeglądarka akceptowała `https://localhost`.

3. Uruchom system:

   ```
   docker compose up -d --build
   ```

   Aplikacja jest dostępna pod `https://localhost` (port 80 przekierowuje na 443).

## Kanały komunikacji

| Kanał | Protokół |
|---|---|
| przeglądarka → edge (nginx) | HTTPS / WSS, TLS 1.2–1.3 |
| edge → gateway | HTTPS z weryfikacją certyfikatu |
| gateway → identity-service, session-service | HTTPS (Eureka rejestruje porty bezpieczne) |
| gateway → ai-service | gRPC po TLS |
| usługi → RabbitMQ | AMQPS (5671), port 5672 wyłączony |
| usługi → MinIO | HTTPS |
| usługi → PostgreSQL | TLS, `sslmode=verify-full`, połączenia bez TLS odrzucane |
| Eureka, Prometheus, metryki | HTTP w wewnętrznej sieci Dockera |

Na hoście publikowane są tylko porty 80 i 443. Konsole administracyjne (Eureka 8761, PostgreSQL 5435,
RabbitMQ 15672, MinIO 9001, Grafana 3000) nasłuchują wyłącznie na `127.0.0.1`. Połączenie z bazą
z narzędzia zewnętrznego wymaga SSL (`sslmode=require` lub `verify-full` z `tls/certs/ca.crt`).

Frontend w trybie deweloperskim (`npm run dev`) korzysta z API przez `VITE_API_URL=https://localhost`.
