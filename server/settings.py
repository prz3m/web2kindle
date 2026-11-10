"""Runtime settings assembled by entry points before application composition."""

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True, slots=True)
class ServerSettings:
    documents_dir: Path
    database_file: Path | None = None
    simulate_send: bool = False
    send_interval_seconds: float = 60
    start_sender: bool = True
    mount_static: bool = True
    frontend_dist_dir: Path | None = None
