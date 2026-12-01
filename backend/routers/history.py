"""Test history endpoints backed by SQLite + JSON result cache."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from core import history_db

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("")
def get_history(dataset_id: str | None = Query(default=None), limit: int = Query(default=200, ge=1, le=1000)) -> dict:
    return {"items": history_db.list_runs(dataset_id=dataset_id, limit=limit)}


@router.get("/{run_id}")
def get_history_item(run_id: str) -> dict:
    detail = history_db.get_run_detail(run_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"History run '{run_id}' not found.")
    return detail


@router.delete("/{run_id}")
def remove_history_item(run_id: str) -> dict:
    deleted = history_db.delete_run(run_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"History run '{run_id}' not found.")
    return {"deleted": True, "id": run_id}
