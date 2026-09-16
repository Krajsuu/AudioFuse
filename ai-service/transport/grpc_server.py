import logging
from proto import audio_pb2, audio_pb2_grpc
import os
import grpc

logger = logging.getLogger(__name__)

GRPC_PORT = os.getenv("GRPC_PORT", "50051")

GLOBAL_VAD_MODEL = None
GLOBAL_WHISPER_MODEL = None
GLOBAL_VAD_UTILS = None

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

async def serve_grpc(global_whisper, global_vad_model, global_vad_utils):
    global GLOBAL_WHISPER_MODEL
    global GLOBAL_VAD_MODEL
    global GLOBAL_VAD_UTILS

    GLOBAL_VAD_MODEL = global_vad_model
    GLOBAL_WHISPER_MODEL = global_whisper
    GLOBAL_VAD_UTILS = global_vad_utils

    server = grpc.aio.server()
    audio_pb2_grpc.add_AudioStreamServiceServicer_to_server(AudioStreamServicer(), server)
    server.add_insecure_port(f"[::]:{GRPC_PORT}")
    await server.start()
    logger.info(f"[gRPC] Nasluchuje na porcie {GRPC_PORT}")
    await server.wait_for_termination()