from dataclasses import dataclass, asdict



@dataclass
class AnalysisRequest:
    recordingId: str
    userId: str
    bucket: str
    objectKey: str

    @classmethod
    def from_dict(cls, data: dict) -> "AnalysisRequest":
        missing = [k for k in ("recordingId", "bucket", "objectKey") if not data.get(k)]
        if missing:
            raise ValueError(f"Brak pól w żądaniu analizy: {missing}")
        return cls(
            recordingId=str(data["recordingId"]),
            userId=str(data.get("userId", "")),
            bucket=data["bucket"],
            objectKey=data["objectKey"],
        )

@dataclass
class ModerationRequest:
    recordingId: str
    versionId: str
    sourceBucket: str
    sourceObjectKey: str
    targetBucket: str
    targetObjectKey: str
    ranges: list[dict]

    @classmethod
    def from_dict(cls, data: dict) -> "ModerationRequest":
        missing = [k for k in ("recordingId", "versionId", "sourceBucket", "sourceObjectKey", "targetBucket", "targetObjectKey") if not data.get(k)]
        if missing:
            raise ValueError(f"Brak pól w żądaniu moderacji: {missing}")
        return cls(
            recordingId=str(data["recordingId"]),
            versionId=str(data["versionId"]),
            sourceBucket=data["sourceBucket"],
            sourceObjectKey=data["sourceObjectKey"],
            targetBucket=data["targetBucket"],
            targetObjectKey=data["targetObjectKey"],
            ranges=data.get("ranges", []),
        )



@dataclass
class AnalysisEvent:
    type: str  # STARTED, SEGMENT, PROGRESS, COMPLETED, FAILED, MODERATED, MODERATION_FAILED
    recordingId: str
    durationS: float | None = None
    sampleRate: int | None = None
    channels: int | None = None
    analysisConfig: dict | None = None
    segment: dict | None = None
    progress: float | None = None
    processingS: float | None = None
    error: str | None = None
    versionId: str | None = None
    objectKey: str | None = None
    sizeBytes: int | None = None

    def to_dict(self) -> dict:
        # pola None pomijamy, po stronie Javy i tak zostaną null
        return {k: v for k, v in asdict(self).items() if v is not None}
