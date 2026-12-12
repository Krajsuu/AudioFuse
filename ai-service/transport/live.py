import asyncio
import logging
import os
import time
from collections import deque

import grpc

from core.metrics import (ERRORS_TOTAL, LIVE_ACTIVE, LIVE_AUDIO_SECONDS, LIVE_LATENCY, LIVE_MUTED_TOTAL,
                          LIVE_SEGMENT_SECONDS, LIVE_SESSIONS_TOTAL, MODERATION_SECONDS, REALTIME_FACTOR,
                          SEGMENTS_TOTAL, STT_SECONDS)
from messaging.messages import AnalysisEvent
from pipeline.buffer import SmartAudioBuffer
from pipeline.live_source import (BYTES_PER_SECOND, LIVE_FIRST_AUDIO_TIMEOUT, LIVE_MAX_SECONDS, LIVE_MAX_SESSIONS,
                                  LIVE_STALL_TIMEOUT, OUT_CHANNELS, OUT_FRAME_BYTES, OUT_SAMPLE_RATE, SAMPLE_RATE,
                                  Downsampler, FfmpegSource, SourceRejected, SourceUnavailable, mute_pcm,
                                  out_bytes_for, preflight)
from pipeline.moderation import MUTE_PAD_SECONDS
from pipeline.stt import STT_BEAM_SIZE, STT_LANGUAGE, STT_TEMPERATURE, STT_VAD
from proto import audio_pb2
from transport.rabbitmq import ANALYSIS_EVENT_KEY

logger = logging.getLogger(__name__)

_END = object()


class _SourceEnded(Exception):
    def __init__(self, message: str, failed: bool):
        super().__init__(message)
        self.failed = failed


class LiveSourceSession:
    def __init__(self, servicer, request, context):
        self.s = servicer
        self.request = request
        self.context = context
        self.session_id = request.session_id or "live"
        limit = request.max_seconds if request.max_seconds > 0 else LIVE_MAX_SECONDS
        self.max_bytes = min(limit, LIVE_MAX_SECONDS) * BYTES_PER_SECOND
        self.queue: asyncio.Queue = asyncio.Queue()
        self.read_bytes = 0
        self.read_times: deque[tuple[int, float]] = deque()
        self.segment_idx = 0
        self.processing_s = 0.0
        self.started_event = False
        self.end_reason: _SourceEnded | None = None

    async def _emit(self, event: AnalysisEvent):
        mq = self.s.event_publisher()
        if mq is None:
            logger.warning(f"[live] {self.session_id}: brak połączenia z RabbitMQ, zdarzenie {event.type} pominięte")
            return
        try:
            await mq.publish(ANALYSIS_EVENT_KEY, event.to_dict())
        except Exception:
            logger.exception(f"[live] {self.session_id}: nie udało się wysłać zdarzenia {event.type}")

    def _time_at(self, byte_pos: int) -> float:
        for total, t in self.read_times:
            if total >= byte_pos:
                return t
        return time.monotonic()

    async def _reader(self, source: FfmpegSource, first_audio: asyncio.Future):
        buffer = SmartAudioBuffer(vad_model=self.s.vad_model, vad_utils=self.s.vad_utils)
        downsampler = Downsampler()
        out_pending = bytearray()
        emitted_bytes = 0

        def take_out(analysis_len: int, rest: bool = False) -> bytes:
            n = len(out_pending) if rest else min(len(out_pending), out_bytes_for(analysis_len))
            part = bytes(out_pending[:n])
            del out_pending[:n]
            return part

        try:
            while self.read_bytes < self.max_bytes:
                timeout = LIVE_STALL_TIMEOUT if first_audio.done() else LIVE_FIRST_AUDIO_TIMEOUT
                try:
                    chunk = await source.read_chunk(timeout)
                except asyncio.TimeoutError:
                    raise _SourceEnded(f"Brak danych ze strumienia od {int(timeout)} s", failed=True)
                if not chunk:
                    detail = source.error_text
                    raise _SourceEnded("Strumień zakończył się" + (f": {detail}" if detail else ""),
                                       failed=bool(detail) or not first_audio.done())
                chunk = chunk[: len(chunk) - (len(chunk) % OUT_FRAME_BYTES)]
                if not chunk:
                    continue
                out_pending.extend(chunk)
                chunk = downsampler.process(chunk)
                now = time.monotonic()
                self.read_bytes += len(chunk)
                self.read_times.append((self.read_bytes, now))
                while len(self.read_times) > 600:
                    self.read_times.popleft()
                LIVE_AUDIO_SECONDS.inc(len(chunk) / BYTES_PER_SECOND)
                if not first_audio.done():
                    first_audio.set_result(True)

                async with self.s._vad_lock:
                    sentence = await buffer.process_chunk_soft(chunk)
                if sentence:
                    start = emitted_bytes
                    emitted_bytes += len(sentence)
                    await self.queue.put((sentence, take_out(len(sentence)), start, emitted_bytes,
                                          self._time_at(emitted_bytes), buffer))
            self.end_reason = _SourceEnded("Osiągnięto limit czasu sesji", failed=False)
        except _SourceEnded as e:
            self.end_reason = e
        except asyncio.CancelledError:
            raise
        except Exception as e:
            logger.exception(f"[live] {self.session_id}: błąd odczytu")
            self.end_reason = _SourceEnded(f"Błąd odczytu strumienia: {e}", failed=True)
        finally:
            if not first_audio.done():
                first_audio.set_exception(self.end_reason or _SourceEnded("Strumień nie zwrócił audio", True))
            rest = buffer.flush()
            if rest and len(rest) >= BYTES_PER_SECOND // 2:
                start = emitted_bytes
                emitted_bytes += len(rest)
                self.queue.put_nowait((rest, take_out(len(rest), rest=True), start, emitted_bytes,
                                       self._time_at(emitted_bytes), buffer))
            self.queue.put_nowait(_END)

    async def _process(self, sentence: bytes, out_audio: bytes, start_b: int, end_b: int, t_read: float,
                       buffer: SmartAudioBuffer):
        seg_start = start_b / BYTES_PER_SECOND
        seg_end = end_b / BYTES_PER_SECOND
        stt_bytes = await self.s._prepare_stt_audio(buffer, sentence)
        async with self.s._model_lock.stream():
            t0 = time.perf_counter()
            words, text, dropped = await asyncio.to_thread(self.s.stt_engine.transcribe_live, stt_bytes or sentence)
            t1 = time.perf_counter()
            scores, flags = await asyncio.to_thread(self.s.moderator.find_flags, text, words)
            t2 = time.perf_counter()
        for d in dropped:
            logger.info(f"[live] {self.session_id}: odrzucony segment Whispera {d}")

        audio = bytearray(out_audio)
        for f in flags:
            if f["action"] == "MUTE":
                mute_pcm(audio, f["startS"], f["endS"], MUTE_PAD_SECONDS)
                LIVE_MUTED_TOTAL.labels(category=f["category"]).inc()

        duration = seg_end - seg_start
        self.processing_s += t2 - t0
        STT_SECONDS.observe(t1 - t0)
        MODERATION_SECONDS.observe(t2 - t1)
        if duration > 0:
            REALTIME_FACTOR.observe((t2 - t0) / duration)
        LIVE_SEGMENT_SECONDS.observe(duration)
        SEGMENTS_TOTAL.inc()

        abs_flags = [{**f, "startS": round(seg_start + f["startS"], 3), "endS": round(seg_start + f["endS"], 3)}
                     for f in flags]
        abs_words = [{"word": w["word"], "start": round(seg_start + w["start"], 3), "end": round(seg_start + w["end"], 3)}
                     for w in words]
        if text.strip():
            await self._emit(AnalysisEvent("SEGMENT", self.session_id, segment={
                "idx": self.segment_idx,
                "startS": round(seg_start, 3),
                "endS": round(seg_end, 3),
                "transcript": text,
                "flagged": bool(flags),
                "words": abs_words,
                "scores": {k: round(float(v), 4) for k, v in scores.items()},
                "sttMs": int((t1 - t0) * 1000),
                "moderationMs": int((t2 - t1) * 1000),
                "flags": abs_flags,
            }))
            self.segment_idx += 1

        latency = time.monotonic() - t_read
        LIVE_LATENCY.observe(latency)
        logger.info(f"[LATENCY] live {self.session_id}: segment={duration:.2f}s STT={t1 - t0:.2f}s "
                    f"moderacja={t2 - t1:.2f}s opóźnienie={latency:.2f}s flagi={len(flags)}")
        muted = [f for f in abs_flags if f["action"] == "MUTE"]
        return audio_pb2.AudioResponse(
            session_id=self.session_id,
            processed_chunk=bytes(audio),
            transcript=text,
            was_censored=bool(muted),
            flagged_categories=sorted({f["category"] for f in abs_flags}),
            segment_start_s=seg_start,
            segment_end_s=seg_end,
            flags=[audio_pb2.Flag(start_s=f["startS"], end_s=f["endS"], text=f["text"], category=f["category"],
                                  score=float(f["score"] or 0), action=f["action"]) for f in abs_flags],
            latency_ms=int(latency * 1000),
            sample_rate=OUT_SAMPLE_RATE,
            channels=OUT_CHANNELS,
        )

    async def _abort(self, code, message: str, result: str):
        LIVE_SESSIONS_TOTAL.labels(result=result).inc()
        logger.warning(f"[live] {self.session_id}: {code.name} {message}")
        await self.context.abort(code, message)

    async def run(self):
        url = self.request.url.strip()
        if self.s.live_active >= LIVE_MAX_SESSIONS:
            await self._abort(grpc.StatusCode.RESOURCE_EXHAUSTED,
                              f"Osiągnięto limit równoległych sesji na żywo ({LIVE_MAX_SESSIONS}). Spróbuj za chwilę.",
                              "limit")
        self.s.live_active += 1
        LIVE_ACTIVE.inc()
        source = None
        reader = None
        result = "ok"
        try:
            try:
                final_url = await asyncio.to_thread(preflight, url)
            except SourceRejected as e:
                result = "rejected"
                await self.context.abort(grpc.StatusCode.INVALID_ARGUMENT, str(e))
            except SourceUnavailable as e:
                result = "unavailable"
                await self.context.abort(grpc.StatusCode.UNAVAILABLE, str(e))

            source = FfmpegSource(final_url)
            await source.start()
            first_audio = asyncio.get_running_loop().create_future()
            reader = asyncio.create_task(self._reader(source, first_audio))
            try:
                await first_audio
            except _SourceEnded as e:
                result = "unavailable"
                await self.context.abort(grpc.StatusCode.UNAVAILABLE, f"Nie udało się odtworzyć strumienia. {e}")

            logger.info(f"[live] {self.session_id}: start {final_url}")
            await self._emit(AnalysisEvent("STARTED", self.session_id, sampleRate=SAMPLE_RATE, channels=1,
                                           analysisConfig={
                                               "mode": "live", "streamUrl": url, "model": os.getenv("STT_MODEL", "large-v3"),
                                               "language": STT_LANGUAGE, "beamSize": STT_BEAM_SIZE,
                                               "temperature": STT_TEMPERATURE, "vad": STT_VAD,
                                               "segmenter": "silero-vad", "moderation": self.s.moderator.config.name,
                                               "spanMinScore": self.s.moderator.config.span_min_score,
                                           }))
            self.started_event = True

            while True:
                item = await self.queue.get()
                if item is _END:
                    break
                yield await self._process(*item)

            if self.end_reason and self.end_reason.failed:
                result = "source_ended"
                await self.context.abort(grpc.StatusCode.UNAVAILABLE, str(self.end_reason))
        except asyncio.CancelledError:
            result = "cancelled"
            raise
        except Exception as e:
            if isinstance(e, grpc.aio.AbortError) or type(e).__name__ == "AbortError":
                raise
            result = "error"
            ERRORS_TOTAL.inc()
            logger.exception(f"[live] {self.session_id}: błąd sesji")
            await self.context.abort(grpc.StatusCode.INTERNAL, f"Błąd przetwarzania: {e}")
        finally:
            if reader is not None:
                reader.cancel()
            if source is not None:
                await source.stop()
            self.s.live_active -= 1
            LIVE_ACTIVE.dec()
            LIVE_SESSIONS_TOTAL.labels(result=result).inc()
            if self.started_event:
                duration = round(self.read_bytes / BYTES_PER_SECOND, 3)
                asyncio.get_running_loop().create_task(self._finish(duration))
            logger.info(f"[live] {self.session_id}: koniec ({result}), audio {self.read_bytes / BYTES_PER_SECOND:.1f}s")

    async def _finish(self, duration: float):
        await self._emit(AnalysisEvent("COMPLETED", self.session_id, durationS=duration,
                                       processingS=round(self.processing_s, 3)))
