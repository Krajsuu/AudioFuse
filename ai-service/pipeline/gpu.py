"""Wspólny dostęp do GPU dla streamingu (gRPC) i analizy plików (worker RabbitMQ).

Modele (Whisper, Bielik) są współdzielone i nie mogą liczyć równolegle. Streaming ma
pierwszeństwo, bo opóźnienie jest tam odczuwalne od razu, a analiza pliku działa w tle:
- streaming bierze blokadę na czas jednego fragmentu audio,
- worker bierze ją osobno na każdy krok modelu (kolejny segment Whispera, ocena Bielika)
  i nie dostaje jej, dopóki czeka jakikolwiek strumień.
Dzięki temu analiza długiego pliku nie blokuje streamingu dłużej niż na jeden segment.
"""
import asyncio
import threading
from contextlib import asynccontextmanager, contextmanager


class PriorityGpuLock:
    def __init__(self):
        self._cond = threading.Condition()
        self._busy = False
        self._waiting_high = 0

    def acquire(self, high: bool) -> None:
        with self._cond:
            if high:
                self._waiting_high += 1
            try:
                while self._busy or (not high and self._waiting_high > 0):
                    self._cond.wait()
            finally:
                if high:
                    self._waiting_high -= 1
            self._busy = True

    def release(self) -> None:
        with self._cond:
            self._busy = False
            self._cond.notify_all()

    @property
    def stream_waiting(self) -> bool:
        return self._waiting_high > 0

    @contextmanager
    def background(self):
        """Synchronicznie, z wątku workera: niski priorytet."""
        self.acquire(high=False)
        try:
            yield
        finally:
            self.release()

    @asynccontextmanager
    async def stream(self):
        """Z pętli zdarzeń (gRPC): wysoki priorytet. Czekanie odbywa się w wątku, nie blokuje pętli."""
        waiter = asyncio.ensure_future(asyncio.to_thread(self.acquire, True))
        try:
            await asyncio.shield(waiter)
        except asyncio.CancelledError:
            # strumień przerwany w trakcie czekania: wątek i tak dostanie blokadę, więc ją oddajemy
            waiter.add_done_callback(lambda f: None if f.cancelled() or f.exception() else self.release())
            raise
        try:
            yield
        finally:
            self.release()


LOCK = PriorityGpuLock()
