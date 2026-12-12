import asyncio
import logging
import os
import subprocess
import tempfile

from messaging.messages import AnalysisEvent, ModerationRequest
from pipeline.moderation import MUTE_PAD_SECONDS
from transport.rabbitmq import ANALYSIS_EVENT_KEY

logger = logging.getLogger(__name__)

class ModerationWorker:
    def __init__(self, mq, storage):
        self.mq = mq
        self.storage = storage

    async def _emit(self, event: AnalysisEvent):
        await self.mq.publish(ANALYSIS_EVENT_KEY, event.to_dict())

    async def handle(self, body: dict):
        request = ModerationRequest.from_dict(body)
        rid, vid = request.recordingId, request.versionId
        logger.info(f"[moderation] start recordingId={rid} versionId={vid}, zakresow={len(request.ranges)}")

        src = out = None
        try:
            src = await asyncio.to_thread(self.storage.download_to_temp, request.sourceBucket, request.sourceObjectKey)
            out = await asyncio.to_thread(self._mute, src, request.ranges)
            size = await asyncio.to_thread(self.storage.upload_file, request.targetBucket, request.targetObjectKey, out, "audio/mpeg")
            await self._emit(AnalysisEvent("MODERATED", rid, versionId=vid, objectKey=request.targetObjectKey, sizeBytes=size))
            logger.info(f"[moderation] done {rid}/{vid} ({size} B)")
        except Exception as e:
            logger.exception(f"[moderation] failed {rid}/{vid} ({request.sourceBucket}/{request.sourceObjectKey}): {e}")
            await self._emit(AnalysisEvent("MODERATION_FAILED", rid, versionId=vid, error=str(e)[:2000]))
        finally:
            for p in (src, out):
                if p and os.path.exists(p):
                    os.remove(p)

    @staticmethod
    def _mute(src: str, ranges: list[dict]) -> str:
        fd, out = tempfile.mkstemp(suffix=".mp3")
        os.close(fd)
        cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", src]
        if ranges:
            cond = "+".join(
                f"between(t,{max(0.0, float(r['startS']) - MUTE_PAD_SECONDS):.3f},{float(r['endS']) + MUTE_PAD_SECONDS:.3f})"
                for r in ranges)
            cmd += ["-af", f"asetnsamples=n=64:p=0,volume=enable='{cond}':volume=0"]
        cmd += ["-vn", "-codec:a", "libmp3lame", "-q:a", "2", out]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        if result.returncode != 0:
            os.remove(out)
            raise RuntimeError(f"ffmpeg: {result.stderr.strip()[:500]}")
        return out
