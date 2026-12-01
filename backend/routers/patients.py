"""Patient discovery, 3-sequence slice preview, and custom patient upload endpoints."""
from __future__ import annotations

from pathlib import Path
import re

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from core.inference import get_patient_preview
from core.registry import get_dataset_info

router = APIRouter(prefix="/api/datasets", tags=["patients"])

_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9._-]+$")


@router.get("/{dataset_id}/patients")
def list_dataset_patients(dataset_id: str) -> dict:
    try:
        ds = get_dataset_info(dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    patients = ds["adapter"].list_patients()
    return {
        "dataset_id": dataset_id,
        "display_name": ds["display_name"],
        "distance_unit": ds["distance_unit"],
        "data_dir": str(ds["data_dir"].resolve()),
        "patients": patients,
    }


@router.get("/{dataset_id}/patients/{patient_id}/preview")
def preview_patient(dataset_id: str, patient_id: str) -> dict:
    try:
        return get_patient_preview(dataset_id, patient_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load patient preview: {exc}") from exc


@router.post("/{dataset_id}/patients/upload")
async def upload_patient(
    dataset_id: str,
    patient_id: str = Form(...),
    bssfp: UploadFile = File(...),
    lge: UploadFile = File(...),
    t2w: UploadFile = File(...),
    label: UploadFile | None = File(None),
) -> dict:
    """Save an uploaded 3-sequence patient (NIfTI) into backend/<dataset_id>/data/uploaded/<patient_id>/."""
    try:
        ds = get_dataset_info(dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    clean_pid = patient_id.strip()
    if not clean_pid or not _SAFE_ID_RE.match(clean_pid):
        raise HTTPException(
            status_code=400,
            detail="Patient ID must only contain letters, digits, '.', '_' or '-'.",
        )

    dest_dir: Path = ds["data_dir"] / "uploaded" / clean_pid
    dest_dir.mkdir(parents=True, exist_ok=True)

    async def _save_file(upload: UploadFile, canonical_stem: str) -> Path:
        orig = upload.filename or f"{canonical_stem}.nii.gz"
        suffix = ".nii.gz" if orig.lower().endswith(".nii.gz") else Path(orig).suffix or ".nii.gz"
        out_path = dest_dir / f"{clean_pid}_{canonical_stem}{suffix}"
        content = await upload.read()
        out_path.write_bytes(content)
        return out_path

    await _save_file(bssfp, "bSSFP")
    await _save_file(lge, "LGE")
    await _save_file(t2w, "T2w")
    if label is not None and label.filename:
        await _save_file(label, "label")

    try:
        preview = get_patient_preview(dataset_id, clean_pid)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Uploaded files could not be parsed: {exc}") from exc

    return {"status": "uploaded", "patient_id": clean_pid, "preview": preview}
