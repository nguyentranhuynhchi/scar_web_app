"""Patient-level segmentation inference endpoint."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from core.inference import run_patient_inference

router = APIRouter(prefix="/api", tags=["predict"])


class PredictRequest(BaseModel):
    dataset_id: str
    patient_id: str
    model_id: str
    checkpoint_name: str | None = None
    save_to_history: bool = True


@router.post("/predict")
def predict_patient(req: PredictRequest) -> dict:
    try:
        return run_patient_inference(
            dataset_id=req.dataset_id,
            patient_id=req.patient_id,
            model_id=req.model_id,
            checkpoint_name=req.checkpoint_name,
            save_to_history=req.save_to_history,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Inference failed: {exc}") from exc
