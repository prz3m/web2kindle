from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles


def frontend_dist() -> Path:
    return Path(__file__).resolve().parents[1] / "frontend" / "dist"


def mount_frontend(app: FastAPI, dist_dir: str | Path | None = None) -> None:
    dist = Path(dist_dir) if dist_dir is not None else frontend_dist()
    assets_dir = dist / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="frontend-assets")

    @app.get("/")
    @app.get("/history")
    def index_get():
        index_path = dist / "index.html"
        if not index_path.is_file():
            raise HTTPException(
                status_code=503,
                detail="Frontend build is missing; run pnpm --dir frontend build",
            )
        return FileResponse(index_path)
