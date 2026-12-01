"""End-to-end patient inference orchestrator (Adapter -> Model Runner -> SCAR Metrics -> 2D/3D Render -> SQLite History)."""
from __future__ import annotations

import time
from typing import Any

import torch

from core import history_db
from core.metrics import compute_tissue_statistics, evaluate_patient_volume
from core.registry import get_dataset_info, get_runner, resolve_checkpoint_path
from core.renderer import (
    encode_mask_slices,
    encode_volume_3d_payload,
    encode_volume_slices,
)


def get_patient_preview(dataset_id: str, patient_id: str) -> dict[str, Any]:
    ds = get_dataset_info(dataset_id)
    vol = ds["adapter"].load_patient(patient_id)
    slices = encode_volume_slices(vol.bssfp, vol.lge, vol.t2w)
    return {
        "patient_id": vol.patient_id,
        "dataset_id": vol.dataset_id,
        "shape": [int(x) for x in vol.bssfp.shape],
        "num_slices": int(vol.bssfp.shape[2]),
        "spacing": [round(float(x), 3) for x in vol.spacing],
        "spacing_unit": vol.spacing_unit,
        "has_ground_truth": vol.has_ground_truth,
        "source_format": vol.source_format,
        "slices": slices,
    }


def run_patient_inference(
    dataset_id: str,
    patient_id: str,
    model_id: str,
    checkpoint_name: str | None = None,
    save_to_history: bool = True,
) -> dict[str, Any]:
    ds = get_dataset_info(dataset_id)
    vol = ds["adapter"].load_patient(patient_id)

    ckpt_path = resolve_checkpoint_path(dataset_id, model_id, checkpoint_name)
    runner = get_runner(dataset_id, model_id)
    runner.ensure_loaded(ckpt_path)

    if runner.device.type == "cuda":
        torch.cuda.synchronize(runner.device)
    t0 = time.perf_counter()

    pred_mask = runner.predict_volume(vol.bssfp, vol.lge, vol.t2w)

    if runner.device.type == "cuda":
        torch.cuda.synchronize(runner.device)
    inference_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    metrics = None
    if vol.label is not None:
        metrics = evaluate_patient_volume(
            prediction=pred_mask,
            target=vol.label,
            dataset_id=dataset_id,
            spacing=vol.spacing if dataset_id == "myopspp" else None,
            compute_distance=True,
        )

    pred_stats = compute_tissue_statistics(pred_mask, vol.spacing, vol.spacing_unit)
    gt_stats = (
        compute_tissue_statistics(vol.label, vol.spacing, vol.spacing_unit)
        if vol.label is not None
        else None
    )

    mri_slices = encode_volume_slices(vol.bssfp, vol.lge, vol.t2w)
    pred_slices = encode_mask_slices(pred_mask)
    gt_slices = encode_mask_slices(vol.label) if vol.label is not None else None
    volume_3d = encode_volume_3d_payload(pred_mask, vol.label, vol.spacing, vol.spacing_unit)

    result: dict[str, Any] = {
        "dataset_id": dataset_id,
        "dataset_name": ds["display_name"],
        "patient_id": vol.patient_id,
        "model_id": runner.model_id,
        "model_name": runner.display_name,
        "checkpoint_name": ckpt_path.name,
        "device": str(runner.device),
        "shape": [int(x) for x in vol.bssfp.shape],
        "num_slices": int(vol.bssfp.shape[2]),
        "spacing": [round(float(x), 3) for x in vol.spacing],
        "spacing_unit": vol.spacing_unit,
        "distance_unit": ds["distance_unit"],
        "has_ground_truth": vol.has_ground_truth,
        "inference_ms": inference_ms,
        "metrics": metrics,
        "prediction_stats": pred_stats,
        "ground_truth_stats": gt_stats,
        "slices": mri_slices,
        "prediction_slices": pred_slices,
        "ground_truth_slices": gt_slices,
        "volume_3d": volume_3d,
    }

    if save_to_history:
        history_db.save_run(result)

    return result
