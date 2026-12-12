from prometheus_client import Counter, Histogram, Gauge

STT_SECONDS = Histogram("stt_seconds", "Czas transkrypcji segmentu")
MODERATION_SECONDS = Histogram("moderation_seconds", "Czas moderacji (Bielik + Ollama)")
REALTIME_FACTOR = Histogram("segment_realtime_factor", "Czas przetwarzania / długość segmentu")
SEGMENTS_TOTAL = Counter("segments_total", "Przetworzone segmenty")
CENSORED_TOTAL = Counter("segments_censored_total", "Ocenzurowane segmenty", ["category"])
ACTIVE_SESSIONS = Gauge("active_sessions", "Aktywne sesje gRPC")
ERRORS_TOTAL = Counter("stream_errors_total", "Błędy strumienia")

LIVE_ACTIVE = Gauge("live_active_sessions", "Aktywne sesje radia na żywo")
LIVE_SESSIONS_TOTAL = Counter("live_sessions_total", "Sesje radia na żywo wg wyniku", ["result"])
LIVE_LATENCY = Histogram(
    "live_latency_seconds", "Od odczytu końca fragmentu ze źródła do wysłania ocenzurowanego audio",
    buckets=(0.25, 0.5, 1, 1.5, 2, 3, 5, 8, 12, 20, 30),
)
LIVE_SEGMENT_SECONDS = Histogram(
    "live_segment_seconds", "Długość fragmentu audio w sesji live", buckets=(1, 2, 3, 5, 7, 10, 12, 15),
)
LIVE_AUDIO_SECONDS = Counter("live_audio_seconds_total", "Sekundy audio pobrane ze źródeł live")
LIVE_MUTED_TOTAL = Counter("live_muted_total", "Wyciszone fragmenty w sesjach live", ["category"])
