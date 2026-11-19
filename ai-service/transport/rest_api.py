import os
from fastapi import APIRouter, Request, status
from fastapi.responses import JSONResponse
import torch
import logging

API_PORT = int(os.getenv("API_PORT", 8000))
AI_SERVICE_HOST = os.getenv("AI_SERVICE_HOST", "localhost")
logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ai", tags=["Health & Status"])

@router.get("/health")
async def health(request : Request) -> JSONResponse:
    models_ready = getattr(request.app.state, "models_loaded", False)
    if models_ready:
        return JSONResponse(
            status_code=status.HTTP_200_OK,
            content={
                "status": "OK",
                "service": "AudioFuse AI",
                "CUDA" : torch.cuda.is_available(),
                "message": "Wszystkie modele (Whisper, VAD, Bielik) sa gotowe do pracy."
            }
        )
    else:
        logger.warning("Odpytano /health, ale modele nie wszystkie modele sa zaladowane.")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "NOT READY",
                "service": "AudioFuse AI",
                "CUDA" : torch.cuda.is_available(),
                "host": AI_SERVICE_HOST,
                "port": API_PORT,
                "message": "Nie wszystkie modele sa jeszcze do pracy. Moze trwac ich ladowanie..."
            }
        )
