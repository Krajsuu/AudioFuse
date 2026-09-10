FROM python:3.12-slim

WORKDIR /app

COPY ai-service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY ./ai-service .

RUN python -m grpc_tools.protoc -I./proto --python_out=. --grpc_python_out=. ./proto/audio.proto

EXPOSE 8000 50051

CMD ["python", "main.py"]