"""FastAPI entrypoint for SCAR Clinical CMR Workstation."""
from __future__ import annotations

from pathlib import Path
import sys

# Ensure backend directory is on sys.path regardless of CWD
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from core.history_db import init_db
from routers import catalog, history, patients, predict

app = FastAPI(
    title="SCAR Clinical CMR Workstation API",
    version="1.0.0",
    description="Multi-Sequence Cardiac MRI Myocardial Pathology Segmentation Backend (MyoPS380 & MyoPS++)",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(catalog.router)
app.include_router(patients.router)
app.include_router(predict.router)
app.include_router(history.router)


@app.on_event("startup")
def _startup() -> None:
    init_db()


# Serve built React SPA when frontend/dist exists (used in Desktop App mode & single-port production mode)
FRONTEND_DIST = BACKEND_DIR.parent / "frontend" / "dist"
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and candidate.is_file() and FRONTEND_DIST.resolve() in candidate.parents:
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
