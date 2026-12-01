"""Exact SCAR 3D patient-level segmentation metrics (Dice, IoU, Precision, Recall, HD95, ASD).

Ported directly from SCAR/training/metrics/surface_distance.py to guarantee
100% protocol parity across both datasets:
  - myops380: distance_unit='voxel', spacing=None
  - myopspp:  distance_unit='mm',    spacing=(dx, dy, dz) in millimetres

Canonical label semantics:
  0: Background
  1: Normal Myocardium
  2: Edema (exclusive)
  3: Scar
"""
from __future__ import annotations

from typing import Any

import numpy as np
from scipy.ndimage import binary_erosion, distance_transform_edt, generate_binary_structure

CLASS_NAMES = ("background", "normal_myocardium", "edema", "scar")

REGIONS: dict[str, list[int]] = {
    "scar": [3],
    "edema_inclusive": [2, 3],
    "edema": [2],
    "myocardial_ring": [1, 2, 3],
    "normal_myocardium": [1],
}


def binary_metrics(
    prediction: np.ndarray,
    target: np.ndarray,
    spacing: np.ndarray | None = None,
    compute_distance: bool = True,
) -> dict[str, Any]:
    """Symmetric 3D surface distance (HD95, ASD) and overlap metrics."""
    pred = np.asarray(prediction, dtype=bool)
    truth = np.asarray(target, dtype=bool)
    if pred.shape != truth.shape:
        raise ValueError(f"Prediction {pred.shape} and target {truth.shape} shapes differ.")

    if spacing is not None:
        spacing = np.asarray(spacing, dtype=np.float64)
        if spacing.shape != (pred.ndim,) or not np.isfinite(spacing).all() or (spacing <= 0).any():
            raise ValueError(f"Invalid positive spacing vector: {spacing}")

    n_pred = int(pred.sum())
    n_true = int(truth.sum())
    overlap = int(np.logical_and(pred, truth).sum())

    if n_pred == 0 and n_true == 0:
        return {
            "dice": None,
            "iou": None,
            "precision": None,
            "recall": None,
            "hd95": None,
            "asd": None,
            "status": "both_empty",
            "prediction_voxels": 0,
            "target_voxels": 0,
        }

    result: dict[str, Any] = {
        "dice": float(2.0 * overlap / (n_pred + n_true)),
        "iou": float(overlap / (n_pred + n_true - overlap)),
        "precision": float(overlap / n_pred) if n_pred > 0 else None,
        "recall": float(overlap / n_true) if n_true > 0 else None,
        "hd95": None,
        "asd": None,
        "status": "ok",
        "prediction_voxels": n_pred,
        "target_voxels": n_true,
    }

    if n_pred == 0 or n_true == 0:
        result["status"] = "prediction_empty" if n_pred == 0 else "target_empty"
        return result

    if not compute_distance:
        return result

    structure = generate_binary_structure(pred.ndim, 1)
    pred_surface = pred ^ binary_erosion(pred, structure=structure, border_value=0)
    true_surface = truth ^ binary_erosion(truth, structure=structure, border_value=0)

    if not pred_surface.any() or not true_surface.any():
        return result

    distances = np.concatenate(
        (
            distance_transform_edt(~true_surface, sampling=spacing)[pred_surface],
            distance_transform_edt(~pred_surface, sampling=spacing)[true_surface],
        )
    )
    result["hd95"] = float(np.percentile(distances, 95))
    result["asd"] = float(np.mean(distances))
    return result


def evaluate_patient_volume(
    prediction: np.ndarray,
    target: np.ndarray,
    dataset_id: str,
    spacing: np.ndarray | list[float] | None = None,
    compute_distance: bool = True,
) -> dict[str, Any]:
    """Compute SCAR 3D patient-level metrics for a single patient volume (H, W, D).

    Toggles distance calculation unit strictly by dataset_id:
      - myops380 -> voxel (spacing=None)
      - myopspp  -> mm    (requires positive 3-element physical spacing)
    """
    pred = np.asarray(prediction, dtype=np.uint8)
    truth = np.asarray(target, dtype=np.uint8)
    if pred.ndim != 3 or pred.shape != truth.shape or pred.size == 0:
        raise ValueError(f"Expected matching nonempty 3D HWD volumes, got {pred.shape} vs {truth.shape}")

    if dataset_id == "myopspp":
        unit = "mm"
        if spacing is None:
            eval_spacing = np.array([1.0, 1.0, 10.0], dtype=np.float64)
        else:
            eval_spacing = np.asarray(spacing, dtype=np.float64)
            if eval_spacing.shape != (3,) or not np.isfinite(eval_spacing).all() or (eval_spacing <= 0).any():
                eval_spacing = np.array([1.0, 1.0, 10.0], dtype=np.float64)
        protocol_id = "myopspp_predicted_roi_mm_v1"
    else:
        unit = "voxel"
        eval_spacing = None
        protocol_id = "myops380_voxel_v3"

    regions_out: dict[str, dict[str, Any]] = {}
    for region_name, class_ids in REGIONS.items():
        m = binary_metrics(
            np.isin(pred, class_ids),
            np.isin(truth, class_ids),
            spacing=eval_spacing,
            compute_distance=compute_distance,
        )
        m["hd95_unit"] = unit
        regions_out[region_name] = m

    def _mean_pair(key: str, r1: str, r2: str) -> float | None:
        v1 = regions_out[r1].get(key)
        v2 = regions_out[r2].get(key)
        if v1 is not None and v2 is not None:
            return float((v1 + v2) / 2.0)
        return None

    avg_pathology = {
        "dice": _mean_pair("dice", "scar", "edema_inclusive"),
        "iou": _mean_pair("iou", "scar", "edema_inclusive"),
        "hd95": _mean_pair("hd95", "scar", "edema_inclusive"),
        "asd": _mean_pair("asd", "scar", "edema_inclusive"),
        "hd95_unit": unit,
        "definition": "mean(scar, edema_inclusive)",
    }

    avg_pathology_exclusive = {
        "dice": _mean_pair("dice", "scar", "edema"),
        "hd95": _mean_pair("hd95", "scar", "edema"),
        "hd95_unit": unit,
        "definition": "mean(scar, edema_exclusive)",
    }

    # Primary 4 clinical scorecard metrics shown in UI & History DB
    primary_cards = {
        "scar": {
            "label": "Scar",
            "dice": regions_out["scar"]["dice"],
            "hd95": regions_out["scar"]["hd95"],
            "iou": regions_out["scar"]["iou"],
            "status": regions_out["scar"]["status"],
            "unit": unit,
        },
        "edema_inclusive": {
            "label": "Edema Inclusive",
            "dice": regions_out["edema_inclusive"]["dice"],
            "hd95": regions_out["edema_inclusive"]["hd95"],
            "iou": regions_out["edema_inclusive"]["iou"],
            "status": regions_out["edema_inclusive"]["status"],
            "unit": unit,
        },
        "myocardial_ring": {
            "label": "Myocardium",
            "dice": regions_out["myocardial_ring"]["dice"],
            "hd95": regions_out["myocardial_ring"]["hd95"],
            "iou": regions_out["myocardial_ring"]["iou"],
            "status": regions_out["myocardial_ring"]["status"],
            "unit": unit,
        },
        "avg_pathology": {
            "label": "Avg. Pathology",
            "dice": avg_pathology["dice"],
            "hd95": avg_pathology["hd95"],
            "iou": avg_pathology["iou"],
            "status": "ok" if avg_pathology["dice"] is not None else "undefined",
            "unit": unit,
        },
    }

    return {
        "protocol_id": protocol_id,
        "distance_unit": unit,
        "spacing_used": eval_spacing.tolist() if eval_spacing is not None else None,
        "primary": primary_cards,
        "regions": regions_out,
        "avg_pathology": avg_pathology,
        "avg_pathology_exclusive": avg_pathology_exclusive,
    }


def compute_tissue_statistics(mask: np.ndarray, spacing: list[float] | None, unit: str) -> dict[str, Any]:
    """Compute voxel counts and physical volume (mL) for each canonical tissue class."""
    arr = np.asarray(mask, dtype=np.uint8)
    voxel_vol_mm3 = None
    if spacing is not None and len(spacing) == 3 and unit == "mm":
        voxel_vol_mm3 = float(spacing[0] * spacing[1] * spacing[2])

    counts = {
        "background": int((arr == 0).sum()),
        "normal_myocardium": int((arr == 1).sum()),
        "edema": int((arr == 2).sum()),
        "scar": int((arr == 3).sum()),
    }
    myo_total = counts["normal_myocardium"] + counts["edema"] + counts["scar"]
    scar_pct_of_myo = float(100.0 * counts["scar"] / myo_total) if myo_total > 0 else 0.0
    edema_incl_pct_of_myo = float(100.0 * (counts["edema"] + counts["scar"]) / myo_total) if myo_total > 0 else 0.0

    volumes_ml = None
    if voxel_vol_mm3 is not None:
        volumes_ml = {k: round((v * voxel_vol_mm3) / 1000.0, 3) for k, v in counts.items()}

    return {
        "voxel_counts": counts,
        "myocardium_total_voxels": myo_total,
        "scar_burden_pct": round(scar_pct_of_myo, 2),
        "edema_inclusive_burden_pct": round(edema_incl_pct_of_myo, 2),
        "volumes_ml": volumes_ml,
    }
