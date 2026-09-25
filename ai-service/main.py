from fastapi import FastAPI
from contextlib import asynccontextmanager
import asyncio
import uvicorn
import torch
import logging
import os
from transformers import pipeline
from faster_whisper import WhisperModel
from transport.grpc_server import serve_grpc, GRPC_PORT
from transport.rest_api import API_PORT, router

logger = logging.getLogger(__name__)

logging.basicConfig(
    level=logging.DEBUG,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%d-%b-%y %H:%M:%S",
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.models_loaded = False
    logger.info(f"[lifespan] AI Models loading...")
    try:
        whisper_compute_type = "float16" if torch.cuda.is_available() else "int8"
        global_whisper = WhisperModel(
            "large-v2",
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
        )
        asyncio.create_task(serve_grpc(global_whisper, global_vad_model, global_vad_utils, global_bielik_model))
        app.state.models_loaded = True
        yield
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