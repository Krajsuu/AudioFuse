import logging

from core.metrics import STT_SECONDS, MODERATION_SECONDS, REALTIME_FACTOR, SEGMENTS_TOTAL, ACTIVE_SESSIONS, \
    CENSORED_TOTAL, ERRORS_TOTAL
from proto import audio_pb2, audio_pb2_grpc
from transport.live import LiveSourceSession
from pipeline.stt import STTEngine
from pipeline.moderation import BielikGuard
from pipeline.buffer import SmartAudioBuffer
from pipeline import gpu
import os
import grpc
import asyncio
import time
import wave

logger = logging.getLogger(__name__)

GRPC_PORT = os.getenv("GRPC_PORT", "50051")
STT_ENHANCE = os.getenv("STT_ENHANCE", "1") == "1"

class AudioStreamServicer:
    def __init__(self, whisper_model, vad_model, vad_utils, bielik_pipeline, event_publisher=None):
        self.stt_engine = STTEngine(whisper_model = whisper_model)
        self.moderator = BielikGuard(bielik_pipeline=bielik_pipeline, banned_words=[])
        self.vad_model = vad_model
        self.vad_utils = vad_utils
        self._model_lock = gpu.LOCK
        self._vad_lock = asyncio.Lock()
        self.event_publisher = event_publisher or (lambda: None)
        self.live_active = 0

        self.stt_engine.transcribe_chunk(wave.Wave_read("assets/test.wav").readframes(wave.Wave_read("assets/test.wav").getnframes()))  # Warmup STT engine

    @staticmethod
    async def _prepare_stt_audio(audio_buffer: SmartAudioBuffer, audio_bytes: bytes) -> bytes | None:
        if not STT_ENHANCE:
            return None
        return await asyncio.to_thread(audio_buffer.enhance_sentence, audio_bytes)

    async def _process_and_yield(self, session_id: str, audio_bytes: bytes, stt_bytes: bytes | None = None):
        segment_seconds = len(audio_bytes) / 32000

        t0 = time.perf_counter()
        words_data, full_text = await asyncio.to_thread(self.stt_engine.transcribe_chunk, stt_bytes or audio_bytes)
        t1 = time.perf_counter()
        logger.debug(f"[STT] {session_id}: {full_text}")

        mutable_audio = bytearray(audio_bytes)
        censored_audio, flagged_categories, was_censored = await asyncio.to_thread(
            self.moderator.process_and_censor, full_text, words_data, mutable_audio
        )
        t2 = time.perf_counter()

        logger.info(
            f"[LATENCY] {session_id}: segment={segment_seconds:.2f}s | "
            f"STT={t1 - t0:.2f}s moderacja={t2 - t1:.2f}s total={t2 - t0:.2f}s "
            f"(x{(t2 - t0) / segment_seconds:.1f} real-time)"
        )
        STT_SECONDS.observe(t1 - t0)
        MODERATION_SECONDS.observe(t2 - t1)
        REALTIME_FACTOR.observe((t2 - t0) / segment_seconds)
        SEGMENTS_TOTAL.inc()
        if was_censored:
            for category in flagged_categories:
               CENSORED_TOTAL.labels(category=category).inc()

        return audio_pb2.AudioResponse(
            session_id=session_id,
            processed_chunk=bytes(censored_audio),
            transcript=full_text,
            was_censored=was_censored,
            flagged_categories=flagged_categories,
        )


    async def _process_sentence(self, session_id: str, audio_buffer: SmartAudioBuffer, sentence: bytes):
        stt_bytes = await self._prepare_stt_audio(audio_buffer, sentence)  # odszumianie: CPU
        async with self._model_lock.stream():                               # STT + Bielik: GPU
            return await self._process_and_yield(session_id, sentence, stt_bytes)

    async def ProcessAudioStream(self, request_iterator, context):
        ACTIVE_SESSIONS.inc()
        session_id = "UNKNOWN"
        audio_buffer = SmartAudioBuffer(vad_model=self.vad_model, vad_utils=self.vad_utils)
        logger.info("[gRPC] Nasluchuje nowej, rozpoczetej sesji")

        try:
            async for request in request_iterator:
                if session_id == "UNKNOWN":
                    session_id = request.session_id

                async with self._vad_lock:
                    full_sentence_bytes = await audio_buffer.process_chunk(request.audio_chunk)
                if full_sentence_bytes:
                    yield await self._process_sentence(session_id, audio_buffer, full_sentence_bytes)

            flushed_bytes = audio_buffer.flush()
            if flushed_bytes:
                yield await self._process_sentence(session_id, audio_buffer, flushed_bytes)
        except Exception as e:
            ERRORS_TOTAL.inc()
            logger.error(f"[gRPC] Błąd strumienia dla sesji {session_id}: {e}")
        finally:
            ACTIVE_SESSIONS.dec()
            logger.info(f"[gRPC] Sesja {session_id} zakończona.")



    async def ProcessLiveSource(self, request, context):
        async for response in LiveSourceSession(self, request, context).run():
            yield response


GRPC_MAX_MESSAGE_LENGTH = 20 * 1024 * 1024  # 20 MB

async def serve_grpc(global_whisper, global_vad_model, global_vad_utils, global_bielik_pipe, event_publisher=None):
    server = grpc.aio.server(options=[
        ("grpc.max_send_message_length", GRPC_MAX_MESSAGE_LENGTH),
        ("grpc.max_receive_message_length", GRPC_MAX_MESSAGE_LENGTH),
        ("grpc.http2.min_ping_interval_without_data_ms", 10000),
        ("grpc.keepalive_permit_without_calls", 1),
    ])

    servicer = AudioStreamServicer(
        whisper_model=global_whisper,
        vad_model=global_vad_model,
        vad_utils=global_vad_utils,
        bielik_pipeline=global_bielik_pipe,
        event_publisher=event_publisher,
    )
    audio_pb2_grpc.add_AudioStreamServiceServicer_to_server(servicer, server)

    cert_file, key_file = os.getenv("GRPC_TLS_CERT"), os.getenv("GRPC_TLS_KEY")
    if cert_file and key_file:
        with open(cert_file, "rb") as c, open(key_file, "rb") as k:
            credentials = grpc.ssl_server_credentials([(k.read(), c.read())])
        server.add_secure_port(f"[::]:{GRPC_PORT}", credentials)
    else:
        server.add_insecure_port(f"[::]:{GRPC_PORT}")
    await server.start()
    logger.info(f"[gRPC] Nasluchuje na porcie {GRPC_PORT}{' (TLS)' if cert_file and key_file else ''}")
    await server.wait_for_termination()