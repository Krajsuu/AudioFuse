import os
import tempfile
from urllib.parse import urlparse

import urllib3
from minio import Minio


class MinioStorage:

    def __init__(self):
        endpoint = os.getenv("MINIO_ENDPOINT", "http://minio:9000")
        parsed = urlparse(endpoint if "://" in endpoint else f"http://{endpoint}")
        ca_file = os.getenv("TLS_CA_FILE") or None
        http_client = None
        if parsed.scheme == "https" and ca_file:
            http_client = urllib3.PoolManager(
                timeout=urllib3.Timeout(connect=300, read=300),
                maxsize=10,
                cert_reqs="CERT_REQUIRED",
                ca_certs=ca_file,
                retries=urllib3.Retry(total=5, backoff_factor=0.2, status_forcelist=[500, 502, 503, 504]),
            )
        self.client = Minio(
            parsed.netloc,
            access_key=os.getenv("MINIO_ROOT_USER"),
            secret_key=os.getenv("MINIO_ROOT_PASSWORD"),
            secure=parsed.scheme == "https",
            http_client=http_client,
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
