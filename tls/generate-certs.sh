#!/usr/bin/env bash
set -euo pipefail
export MSYS_NO_PATHCONV=1

DIR="$(cd "$(dirname "$0")" && (pwd -W 2>/dev/null || pwd))"
OUT="$DIR/certs"
DAYS_CA=3650
DAYS_LEAF=825
SERVICES=(gateway ai-service session-service identity-service rabbitmq minio postgres-db)

mkdir -p "$OUT"

if [[ ! -f "$OUT/ca.key" || "${1:-}" == "--new-ca" ]]; then
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$OUT/ca.key"
    openssl req -x509 -new -key "$OUT/ca.key" -sha256 -days "$DAYS_CA" -out "$OUT/ca.crt" \
        -subj "/O=AudioFuse/CN=AudioFuse Local CA" \
        -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
        -addext "keyUsage=critical,keyCertSign,cRLSign"
    echo "Utworzono CA: $OUT/ca.crt"
fi

issue() {
    local name="$1" san="$2"
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$OUT/$name.key"
    openssl req -new -key "$OUT/$name.key" -out "$OUT/$name.csr" -subj "/O=AudioFuse/CN=$name"
    printf '%s\n' "basicConstraints=critical,CA:FALSE" "keyUsage=critical,digitalSignature,keyEncipherment" \
        "extendedKeyUsage=serverAuth" "subjectAltName=$san" > "$OUT/$name.ext"
    openssl x509 -req -in "$OUT/$name.csr" -CA "$OUT/ca.crt" -CAkey "$OUT/ca.key" -CAcreateserial \
        -out "$OUT/$name.crt" -days "$DAYS_LEAF" -sha256 -extfile "$OUT/$name.ext"
    rm -f "$OUT/$name.csr" "$OUT/$name.ext"
    echo "Certyfikat: $name ($san)"
}

issue edge "DNS:localhost,IP:127.0.0.1"
for s in "${SERVICES[@]}"; do
    issue "$s" "DNS:$s,DNS:localhost"
done

mkdir -p "$OUT/minio/CAs"
cp "$OUT/minio.crt" "$OUT/minio/public.crt"
cp "$OUT/minio.key" "$OUT/minio/private.key"
cp "$OUT/ca.crt" "$OUT/minio/CAs/ca.crt"

docker run --rm -v "$OUT:/certs" eclipse-temurin:21-jre-alpine sh -c '
    rm -f /certs/truststore.p12 &&
    cp "$JAVA_HOME/lib/security/cacerts" /certs/truststore.p12 &&
    keytool -importcert -noprompt -alias audiofuse-ca -file /certs/ca.crt \
        -keystore /certs/truststore.p12 -storetype PKCS12 -storepass changeit >/dev/null'
echo "Truststore JVM (domyślne CA JDK + CA projektu): $OUT/truststore.p12"

chmod 644 "$OUT"/*.crt "$OUT"/*.key "$OUT/truststore.p12"
echo "Gotowe. Zaimportuj $OUT/ca.crt do zaufanych głównych urzędów certyfikacji."
