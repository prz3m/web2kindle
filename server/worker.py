"""Lifecycle for the single in-process delivery worker."""

from __future__ import annotations

import logging
from collections.abc import Callable
from threading import Event, Thread

logger = logging.getLogger("web2kindle.server.worker")


class DeliveryWorker:
    """Schedule delivery ticks; retry and outcome policy stays in service.delivery."""

    def __init__(self, send_next: Callable[[], None], *, interval_seconds: float = 1) -> None:
        self._send_next = send_next
        self._interval_seconds = interval_seconds
        self._stop = Event()
        self._thread = Thread(target=self._run, name="article-sender", daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread.is_alive():
            self._thread.join()

    def _run(self) -> None:
        while not self._stop.wait(self._interval_seconds):
            try:
                self._send_next()
            except Exception:
                logger.exception("Background sender tick failed")
