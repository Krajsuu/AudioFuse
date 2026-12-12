import json
import logging
import os

import ssl

import aio_pika

logger = logging.getLogger(__name__)

EXCHANGE = "analysis.exchange"
ANALYSIS_REQUESTS_QUEUE = "analysis.requests"
MODERATION_REQUESTS_QUEUE = "moderation.requests"
ANALYSIS_REQUESTED_KEY = "analysis.requested"
MODERATION_REQUESTED_KEY = "moderation.requested"
ANALYSIS_EVENT_KEY = "analysis.event"

DLX = "analysis.dlx"
DLQ_SUFFIX = ".dlq"


class RabbitMQ:
    def __init__(self):
        self.user = os.getenv("RABBIT_USERNAME", "guest")
        self.password = os.getenv("RABBIT_PASSWORD", "guest")
        self.host = os.getenv("RABBITMQ_HOST", "rabbitmq")
        self.port = int(os.getenv("RABBITMQ_PORT", "5672"))
        self.ca_file = os.getenv("TLS_CA_FILE") or None
        self.connection = None
        self.channel = None
        self.exchange = None
        self.dlx = None

    async def connect(self):
        ssl_context = ssl.create_default_context(cafile=self.ca_file) if self.ca_file else None
        self.connection = await aio_pika.connect_robust(
            host=self.host, port=self.port, login=self.user, password=self.password,
            ssl=ssl_context is not None, ssl_context=ssl_context,
        )
        self.channel = await self.connection.channel()
        await self.channel.set_qos(prefetch_count=1)
        self.exchange = await self.channel.declare_exchange(
            EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True
        )
        self.dlx = await self.channel.declare_exchange(DLX, aio_pika.ExchangeType.DIRECT, durable=True)
        logger.info(f"[rabbitmq] connected to {self.host}:{self.port}{' (TLS)' if self.ca_file else ''}")

    async def close(self):
        if self.connection:
            await self.connection.close()

    async def consume(self, queue_name: str, routing_key: str, handler):
        if not self.channel:
            raise RuntimeError("Połączenie z RabbitMQ nie zostało nawiązane.")
        dlq = await self.channel.declare_queue(queue_name + DLQ_SUFFIX, durable=True)
        await dlq.bind(self.dlx, queue_name)
        queue = await self.channel.declare_queue(queue_name, durable=True, arguments={
            "x-dead-letter-exchange": DLX,
            "x-dead-letter-routing-key": queue_name,
        })
        await queue.bind(self.exchange, routing_key)
        async with queue.iterator() as messages:
            async for message in messages:
                # wyjątek wewnątrz process() odrzuca wiadomość (reject bez requeue) -> DLQ;
                # błędy analizy worker obsługuje sam (zdarzenie FAILED), tu trafiają np. złe JSON-y
                try:
                    async with message.process(requeue=False):
                        await handler(json.loads(message.body))
                except Exception:
                    logger.exception(f"[rabbitmq] wiadomość z {queue_name} odrzucona do {queue_name + DLQ_SUFFIX}")

    async def publish(self, routing_key: str, payload: dict):
        if not self.channel:
            raise RuntimeError("Połączenie z RabbitMQ nie zostało nawiązane.")
        await self.exchange.publish(
            aio_pika.Message(
                json.dumps(payload).encode(),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            ),
            routing_key=routing_key,
        )
