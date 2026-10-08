from prometheus_client import Counter, Histogram, Gauge

STT_SECONDS = Histogram("stt_seconds", "Czas transkrypcji segmentu")
MODERATION_SECONDS = Histogram("moderation_seconds", "Czas moderacji (Bielik + Ollama)")
REALTIME_FACTOR = Histogram("segment_realtime_factor", "Czas przetwarzania / długość segmentu")
SEGMENTS_TOTAL = Counter("segments_total", "Przetworzone segmenty")
CENSORED_TOTAL = Counter("segments_censored_total", "Ocenzurowane segmenty", ["category"])
ACTIVE_SESSIONS = Gauge("active_sessions", "Aktywne sesje gRPC")
ERRORS_TOTAL = Counter("stream_errors_total", "Błędy strumienia")