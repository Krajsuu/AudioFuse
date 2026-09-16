import torch
from fastapi import FastAPI
from contextlib import asynccontextmanager
import asyncio
import uvicorn
import torch
import logging
from transformers import WhisperModel
from transport.grpc_server import serve_grpc, GRPC_PORT
from transport.rest_api import API_PORT

logger = logging.getLogger(__name__)

logging.basicConfig(
    level=logging.DEBUG,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%d-%b-%y %H:%M:%S",
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"[lifespan] AI Models loading...")
    global_whisper = WhisperModel(
        "large-v2",
        device="cuda" if torch.cuda.is_available() else "cpu",
        compute_type="float16"
    )
    global_vad_model, global_vad_utils = torch.hub.load(
        repo_or_dir="snakers4/silero-vad",
        model="silero-vad",
        force_reload=True,
    )
    asyncio.create_task(serve_grpc(global_whisper, global_vad_model, global_vad_utils))
    yield

app = FastAPI(
    title="AudioFuse AI Service",
    lifespan=lifespan
)

@app.get("/health")
async def root():
    return {
        "status":"OK",
        "service":"ai-service",
        "grpc-port":GRPC_PORT,
        "gpu_status": torch.cuda.is_available(),
    }

if __name__ == "__main__":
    logger.info("Uruchomienie FastApi ma porcie 8000")
    uvicorn.run(app, host="0.0.0.0", port=API_PORT)