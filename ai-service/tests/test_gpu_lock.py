import asyncio
import threading
import time
import unittest

from pipeline.gpu import PriorityGpuLock


class PriorityGpuLockTest(unittest.TestCase):
    def test_stream_overtakes_waiting_background(self):
        """Worker czeka na swój następny krok, a w tym czasie przychodzi strumień: strumień wchodzi pierwszy."""
        lock = PriorityGpuLock()
        order = []

        async def scenario():
            lock.acquire(high=False)           # worker liczy segment 1

            def worker_next_step():
                with lock.background():
                    order.append("worker")

            t = threading.Thread(target=worker_next_step)
            t.start()                          # worker czeka na segment 2
            await asyncio.sleep(0.05)

            async def stream_chunk():
                async with lock.stream():
                    order.append("stream")

            s = asyncio.create_task(stream_chunk())
            await asyncio.sleep(0.05)          # strumień też czeka
            lock.release()                     # koniec segmentu 1
            await s
            await asyncio.to_thread(t.join)

        asyncio.run(scenario())
        self.assertEqual(order, ["stream", "worker"])

    def test_background_waits_while_stream_queued(self):
        lock = PriorityGpuLock()
        lock.acquire(high=True)
        lock._waiting_high = 1                 # symulacja kolejnego czekającego strumienia
        lock.release()
        got = threading.Event()
        t = threading.Thread(target=lambda: (lock.acquire(high=False), got.set()))
        t.start()
        time.sleep(0.05)
        self.assertFalse(got.is_set())         # worker nie wchodzi, dopóki czeka strumień
        with lock._cond:
            lock._waiting_high = 0
            lock._cond.notify_all()
        t.join(1)
        self.assertTrue(got.is_set())

    def test_cancelled_stream_releases_lock(self):
        lock = PriorityGpuLock()

        async def scenario():
            lock.acquire(high=False)

            async def stream_chunk():
                async with lock.stream():
                    pass

            s = asyncio.create_task(stream_chunk())
            await asyncio.sleep(0.05)
            s.cancel()                         # klient zerwał połączenie w trakcie czekania
            lock.release()
            await asyncio.sleep(0.1)
            # blokada nie może zostać zajęta na zawsze
            await asyncio.wait_for(asyncio.to_thread(lock.acquire, False), 1)
            lock.release()

        asyncio.run(scenario())


if __name__ == "__main__":
    unittest.main()
