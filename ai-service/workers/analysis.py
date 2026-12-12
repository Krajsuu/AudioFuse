import asyncio
import logging
import os
import time

from messaging.messages import AnalysisEvent, AnalysisRequest
from transport.rabbitmq import ANALYSIS_EVENT_KEY

logger = logging.getLogger(__name__)


class AnalysisWorker:
    """Obsługa wiadomości z kolejki analysis.requests: MinIO -> STT -> moderacja -> zdarzenia."""

    def __init__(self, mq, storage, analyzer, guard, gpu_lock):
        self.mq = mq
        self.storage = storage
        self.analyzer = analyzer
        self.guard = guard
        self.gpu_lock = gpu_lock

    async def _emit(self, event: AnalysisEvent):
        await self.mq.publish(ANALYSIS_EVENT_KEY, event.to_dict())

    async def handle(self, body: dict):
        request = AnalysisRequest.from_dict(body)
        rid = request.recordingId
        logger.info(f"[analysis] start {rid} ({request.bucket}/{request.objectKey})")
        path = None
        t0 = time.perf_counter()
        try:
            path = await asyncio.to_thread(self.storage.download_to_temp, request.bucket, request.objectKey)
            info = await asyncio.to_thread(self.analyzer.probe, path)
            # dekodowanie raz; prepare wybiera też tryb VAD (patrz FILE_VAD_MIN_SPEECH)
            audio, config = await asyncio.to_thread(self.analyzer.prepare, path)
            if not info.get("durationS"):
                # część formatów (np. webm z MediaRecordera) nie ma długości w nagłówku
                info["durationS"] = round(len(audio) / 16000, 3)
            await self._emit(AnalysisEvent("STARTED", rid, analysisConfig=config, **info))

            # blokada GPU jest brana w _run na każdy krok modelu, nie na cały plik
            loop = asyncio.get_running_loop()
            await asyncio.to_thread(self._run, audio, config["vad"], rid, info.get("durationS"), loop)

            processing_s = round(time.perf_counter() - t0, 3)
            await self._emit(AnalysisEvent("COMPLETED", rid, processingS=processing_s))
            logger.info(f"[analysis] done {rid} in {processing_s}s")
        except Exception as e:
            logger.exception(f"[analysis] failed {rid}")
            await self._emit(AnalysisEvent("FAILED", rid, error=str(e)[:2000]))
        finally:
            if path is not None and os.path.exists(path):
                os.remove(path)

    def _run(self, audio, vad: bool, rid: str, duration: float | None, loop: asyncio.AbstractEventLoop):
        """Działa w wątku. Zdarzenia wysyłamy od razu do pętli zdarzeń, żeby panel widział postęp na żywo."""

        def emit(event: AnalysisEvent):
            asyncio.run_coroutine_threadsafe(self._emit(event), loop).result()

        t_prev = time.perf_counter()
        for idx, seg in enumerate(self.analyzer.transcribe(audio, vad=vad, gpu_step=self.gpu_lock.background)):
            t_stt = time.perf_counter()
            with self.gpu_lock.background():
                scores, flags = self.guard.find_flags(seg["text"], seg["words"])
            t_mod = time.perf_counter()

            emit(AnalysisEvent("SEGMENT", rid, segment={
                "idx": idx,
                "startS": seg["start"],
                "endS": seg["end"],
                "transcript": seg["text"],
                "flagged": bool(flags),
                "words": seg["words"],
                "scores": {k: round(float(v), 4) for k, v in scores.items()},
                "sttMs": int((t_stt - t_prev) * 1000),
                "moderationMs": int((t_mod - t_stt) * 1000),
                "flags": flags,
            }))
            if duration:
                emit(AnalysisEvent("PROGRESS", rid, progress=round(min(seg["end"] / duration, 0.99), 3)))
            t_prev = time.perf_counter()
