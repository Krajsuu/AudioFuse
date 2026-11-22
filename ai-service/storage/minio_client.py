import os
import tempfile
from urllib.parse import urlparse

from minio import Minio


class MinioStorage:

    def __init__(self):
        endpoint = os.getenv("MINIO_ENDPOINT", "http://minio:9000")
        parsed = urlparse(endpoint if "://" in endpoint else f"http://{endpoint}")
        self.client = Minio(
            parsed.netloc,
            access_key=os.getenv("MINIO_ROOT_USER"),
            secret_key=os.getenv("MINIO_ROOT_PASSWORD"),
            secure=parsed.scheme == "https",
        )

    def download_to_temp(self, bucket: str, object_key: str) -> str:
        suffix = os.path.splitext(object_key)[1]
        fd, path = tempfile.mkstemp(suffix=suffix)
        os.close(fd)
        try:
            self.client.fget_object(bucket, object_key, path)
        except Exception:
            os.remove(path)
            raise
        return path

    def upload_file(self, bucket: str, object_key: str, path: str, content_type: str) -> int:
        self.client.fput_object(bucket, object_key, path, content_type=content_type)
        return os.path.getsize(path)
