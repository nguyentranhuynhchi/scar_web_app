"""SQLite persistence and JSON result cache for patient test history."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

STORAGE_DIR = Path(__file__).resolve().parents[1] / "storage"
DB_PATH = STORAGE_DIR / "history.db"
RESULTS_DIR = STORAGE_DIR / "results"


def _connect() -> sqlite3.Connection:
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS test_history (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                dataset_id TEXT NOT NULL,
                patient_id TEXT NOT NULL,
                model_id TEXT NOT NULL,
                model_name TEXT NOT NULL,
                checkpoint_name TEXT NOT NULL,
                num_slices INTEGER NOT NULL,
                inference_ms REAL NOT NULL,
                has_ground_truth INTEGER NOT NULL,
                distance_unit TEXT NOT NULL,
                scar_dice REAL,
                scar_hd95 REAL,
                edema_incl_dice REAL,
                edema_incl_hd95 REAL,
                myo_dice REAL,
                myo_hd95 REAL,
                avg_path_dice REAL,
                avg_path_hd95 REAL,
                result_file TEXT NOT NULL
            )
            """
        )
        conn.commit()


def save_run(result_payload: dict[str, Any]) -> dict[str, Any]:
    init_db()
    run_id = result_payload.get("run_id") or uuid4().hex[:12]
    created_at = result_payload.get("created_at") or datetime.now(timezone.utc).isoformat()
    result_payload["run_id"] = run_id
    result_payload["created_at"] = created_at

    result_file = RESULTS_DIR / f"{run_id}.json"
    result_file.write_text(json.dumps(result_payload), encoding="utf-8")

    metrics = result_payload.get("metrics") or {}
    primary = metrics.get("primary") or {}

    def _m(key: str, field: str) -> float | None:
        item = primary.get(key)
        if not isinstance(item, dict):
            return None
        val = item.get(field)
        return float(val) if val is not None else None

    row = {
        "id": run_id,
        "created_at": created_at,
        "dataset_id": result_payload["dataset_id"],
        "patient_id": result_payload["patient_id"],
        "model_id": result_payload["model_id"],
        "model_name": result_payload["model_name"],
        "checkpoint_name": result_payload["checkpoint_name"],
        "num_slices": int(result_payload["num_slices"]),
        "inference_ms": float(result_payload["inference_ms"]),
        "has_ground_truth": 1 if result_payload.get("has_ground_truth") else 0,
        "distance_unit": result_payload.get("distance_unit", "voxel"),
        "scar_dice": _m("scar", "dice"),
        "scar_hd95": _m("scar", "hd95"),
        "edema_incl_dice": _m("edema_inclusive", "dice"),
        "edema_incl_hd95": _m("edema_inclusive", "hd95"),
        "myo_dice": _m("myocardial_ring", "dice"),
        "myo_hd95": _m("myocardial_ring", "hd95"),
        "avg_path_dice": _m("avg_pathology", "dice"),
        "avg_path_hd95": _m("avg_pathology", "hd95"),
        "result_file": str(result_file.name),
    }

    with _connect() as conn:
        conn.execute(
            """
            INSERT INTO test_history (
                id, created_at, dataset_id, patient_id, model_id, model_name,
                checkpoint_name, num_slices, inference_ms, has_ground_truth,
                distance_unit, scar_dice, scar_hd95, edema_incl_dice, edema_incl_hd95,
                myo_dice, myo_hd95, avg_path_dice, avg_path_hd95, result_file
            ) VALUES (
                :id, :created_at, :dataset_id, :patient_id, :model_id, :model_name,
                :checkpoint_name, :num_slices, :inference_ms, :has_ground_truth,
                :distance_unit, :scar_dice, :scar_hd95, :edema_incl_dice, :edema_incl_hd95,
                :myo_dice, :myo_hd95, :avg_path_dice, :avg_path_hd95, :result_file
            )
            """,
            row,
        )
        conn.commit()
    return row


def list_runs(dataset_id: str | None = None, limit: int = 200) -> list[dict[str, Any]]:
    init_db()
    with _connect() as conn:
        if dataset_id:
            cur = conn.execute(
                "SELECT * FROM test_history WHERE dataset_id = ? ORDER BY created_at DESC LIMIT ?",
                (dataset_id, limit),
            )
        else:
            cur = conn.execute(
                "SELECT * FROM test_history ORDER BY created_at DESC LIMIT ?",
                (limit,),
            )
        rows = [dict(r) for r in cur.fetchall()]
    for r in rows:
        r["has_ground_truth"] = bool(r["has_ground_truth"])
    return rows


def get_run_detail(run_id: str) -> dict[str, Any] | None:
    init_db()
    with _connect() as conn:
        cur = conn.execute("SELECT result_file FROM test_history WHERE id = ?", (run_id,))
        row = cur.fetchone()
    if row is None:
        return None
    path = RESULTS_DIR / row["result_file"]
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def delete_run(run_id: str) -> bool:
    init_db()
    with _connect() as conn:
        cur = conn.execute("SELECT result_file FROM test_history WHERE id = ?", (run_id,))
        row = cur.fetchone()
        if row is None:
            return False
        conn.execute("DELETE FROM test_history WHERE id = ?", (run_id,))
        conn.commit()
    path = RESULTS_DIR / row["result_file"]
    if path.is_file():
        path.unlink(missing_ok=True)
    return True
