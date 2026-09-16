class BielikGuard:
    def __init__(self, bielik_pipeline):
        self.bielik_pipeline = bielik_pipeline

    def process_and_censor(self, full_text: str, words_data: list, audio_bytes: bytes) -> bytearray: