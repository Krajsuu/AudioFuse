FROM python:3.12-slim

WORKDIR /app

# Install system deps required by audio libraries and building wheels
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libsndfile1 \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .

# Upgrade pip and wheel
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

# Install torch stack in one transaction with pinned compatible versions
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cu128 \
    torch==2.9.1 \
    torchvision==0.24.1 \
    torchaudio==2.9.1

# Then install remaining Python deps
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN python -m grpc_tools.protoc -I./proto --python_out=. --grpc_python_out=. ./proto/audio.proto

EXPOSE 8000 50051

CMD ["python", "main.py"]