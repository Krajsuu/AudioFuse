from fastapi import FastAPI
from contextlib import asynccontextmanager
import asyncio
import uvicorn
import torch
import logging
import os
import ollama
import numpy as np
import prometheus_client
from transformers import pipeline
from faster_whisper import WhisperModel
from transport.grpc_server import serve_grpc, GRPC_PORT
from transport.rest_api import API_PORT, router, AI_SERVICE_HOST
from pipeline.moderation import OLLAMA_MODEL, OLLAMA_HOST
from py_eureka_client import eureka_client
from transport.rabbitmq import RabbitMQ, ANALYSIS_REQUESTS_QUEUE, ANALYSIS_REQUESTED_KEY, MODERATION_REQUESTS_QUEUE, MODERATION_REQUESTED_KEY
from pipeline.stt import STT_BEAM_SIZE, STT_INITIAL_PROMPT, STT_LANGUAGE, STT_TEMPERATURE, STT_VAD
from workers.analysis import AnalysisWorker
from pipeline import gpu
from pipeline.analyzer import FileAnalyzer
from pipeline.moderation import BielikGuard
from storage.minio_client import MinioStorage
from workers.moderation import ModerationWorker

STT_MODEL = os.getenv("STT_MODEL", "large-v3")

logger = logging.getLogger(__name__)

logging.basicConfig(
    level=logging.DEBUG,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%d-%b-%y %H:%M:%S",
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.models_loaded = False
    prometheus_client.start_http_server(9100)
    logger.info("[lifespan] AI Models loading...")
    try:
        whisper_compute_type = "float16" if torch.cuda.is_available() else "int8"
        logger.info(
            f"[lifespan] STT: model={STT_MODEL} beam={STT_BEAM_SIZE} temperature={STT_TEMPERATURE} "
            f"initial_prompt={STT_INITIAL_PROMPT!r} vad={STT_VAD} language={STT_LANGUAGE}"
        )
        global_whisper = WhisperModel(
            STT_MODEL,
            device="cuda" if torch.cuda.is_available() else "cpu",
            compute_type=whisper_compute_type
        )

        global_vad_model, global_vad_utils = torch.hub.load(
            repo_or_dir="snakers4/silero-vad",
            model="silero_vad",
            force_reload=True,
        )
        global_bielik_model = pipeline(
            "text-classification",
            model="speakleash/Bielik-Guard-0.5B-v1.1",
            device="cuda" if torch.cuda.is_available() else "cpu",
            token = os.getenv("HF_ACCESS_TOKEN"),
            top_k=None,
        )

        logger.info("processing models warmup...")
        try:
            list(global_whisper.transcribe(np.zeros(16000, dtype=np.float32), language="pl", word_timestamps=True))
            with ollama.Client(host=OLLAMA_HOST) as client:
                client.chat(
                    model=OLLAMA_MODEL,
                    messages=[
                        {"role": "system", "content": "You are a helpful assistant."},
                        {"role": "user", "content": "Hello, Ollama!"},
                    ],
                    keep_alive=-1
                )
            global_bielik_model("test")
            logger.info("processing models ok...")
        except Exception as e:
            logger.warning(f"Error during model warmup: {e}")

        asyncio.create_task(serve_grpc(global_whisper, global_vad_model, global_vad_utils, global_bielik_model,
                                       event_publisher=lambda: getattr(app.state, "mq", None)))
        app.state.models_loaded = True

        mq = RabbitMQ()
        await mq.connect()
        app.state.mq = mq

        await eureka_client.init_async(
            eureka_server=os.getenv("EUREKA_SERVICE_URL", "http://localhost:8761/eureka"),
            app_name="ai-service",
            instance_host=AI_SERVICE_HOST,
            instance_port=int(GRPC_PORT),
            health_check_url=f"http://{AI_SERVICE_HOST}:{API_PORT}/api/ai/health",
            status_page_url=f"http://{AI_SERVICE_HOST}:{API_PORT}/api/ai/health",
            metadata={"httpPort": str(API_PORT)},
            renewal_interval_in_secs=10,
            duration_in_secs=30,
        )

        storage = MinioStorage()
        worker = AnalysisWorker(
            mq=mq,
            storage=storage,
            analyzer=FileAnalyzer(global_whisper, STT_MODEL),
            guard=BielikGuard(bielik_pipeline=global_bielik_model),
            gpu_lock=gpu.LOCK,
        )
        moderationWorker = ModerationWorker(mq, storage)

        app.state.consumers = [
            asyncio.create_task(mq.consume(ANALYSIS_REQUESTS_QUEUE, ANALYSIS_REQUESTED_KEY, worker.handle)),
            asyncio.create_task(mq.consume(MODERATION_REQUESTS_QUEUE, MODERATION_REQUESTED_KEY, moderationWorker.handle)),
        ]

        yield

        for task in app.state.consumers:
            task.cancel()
        await mq.close()
        await eureka_client.stop_async()
    except Exception as e:
        logger.error(f"Krytyczny błąd podczas ładowania modeli: {e}")
        raise e

app = FastAPI(
    title="AudioFuse AI Service",
    lifespan=lifespan
)
app.include_router(router)

if __name__ == "__main__":
    logger.info("Uruchomienie FastApi ma porcie 8000")
    uvicorn.run(app, host="0.0.0.0", port=API_PORT)