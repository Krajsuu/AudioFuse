from fastapi import FastAPI
from contextlib import asynccontextmanager
import grpc
import asyncio
import uvicorn
import os
import logging

import audio_pb2
import audio_pb2_grpc


logger = logging.getLogger(__name__)
logging.basicConfig(
    level=logging.DEBUG,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    datefmt="%d-%b-%y %H:%M:%S",
)
GRPC_PORT = os.getenv("GRPC_PORT", "50051")
API_PORT = int(os.getenv("API_PORT", 8000))

class AudioStreamServicer:
    async def ProcessAudioStream(self, request_iterator, context):
        async for request in request_iterator:
            session_id = request.session_id
            chunk = request.audio_chunk
            logger.info(f"[gRPC] Otrzymano {len(chunk)} bajtow dla sesji {session_id}")
            processed_chunk = chunk
            yield audio_pb2.AudioResponse(
                session_id=session_id,
                processed_chunk=processed_chunk,
                transcript="[Brak tekstu - wczesna faza]",
                is_speech_detected=True,
            )

async def serve_grpc():
    server = grpc.aio.server()
    audio_pb2_grpc.add_AudioStreamServiceServicer_to_server(AudioStreamServicer(), server)
    server.add_insecure_port(f"[::]:{GRPC_PORT}")
    await server.start()
    logger.info(f"[gRPC] Nasluchuje na porcie {GRPC_PORT}")
    await server.wait_for_termination()

@asynccontextmanager
async def lifespan(app: FastAPI):
    asyncio.create_task(serve_grpc())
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
    }

if __name__ == "__main__":
    logger.info("Uruchomienie FastApi ma porcie 8000")
    uvicorn.run(app, host="0.0.0.0", port=API_PORT)