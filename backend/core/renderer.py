"""Rendering utilities for 2D slice PNGs (base64 data URLs) and compact 3D volume payloads."""
from __future__ import annotations

import base64
import io
import zlib
from typing import Any

import numpy as np
from PIL import Image


# Clinical PACS tissue palette (R, G, B, A) for transparent mask overlays
# 0: Background (transparent)
# 1: Normal Myocardium -> Clinical Cyan/Teal (#2DD4BF)
# 2: Edema             -> Clinical Amber     (#F59E0B)
# 3: Scar              -> Clinical Crimson   (#EF4444)
MASK_PALETTE_RGBA = np.array(
    [
        [0, 0, 0, 0],
        [45, 212, 191, 210],
        [245, 158, 11, 225],
        [239, 68, 68, 235],
    ],
    dtype=np.uint8,
)


def _normalize_for_display(slice_2d: np.ndarray) -> np.ndarray:
    """Convert float MRI slice [0, 1] (or arbitrary positive range) to clean uint8 grayscale."""
    arr = np.asarray(slice_2d, dtype=np.float32)
    if arr.size == 0:
        return np.zeros((1, 1), dtype=np.uint8)
    arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
    mn, mx = float(arr.min()), float(arr.max())
    if mx <= mn + 1e-8:
        return np.zeros(arr.shape, dtype=np.uint8)
    # Gentle windowing if image is already normalized [0, 1], otherwise robust percentile window
    if mn >= -1e-4 and mx <= 1.001:
        pos = arr[arr > 0]
        if pos.size > 16:
            hi = float(np.percentile(pos, 99.5))
            lo = float(np.percentile(pos, 0.5))
            if hi > lo + 1e-4:
                arr = np.clip((arr - lo) / (hi - lo), 0.0, 1.0)
        return (np.clip(arr, 0.0, 1.0) * 255.0).astype(np.uint8)
    pos = arr[arr > 0]
    if pos.size > 16:
        lo, hi = np.percentile(pos, [1.0, 99.5])
        if hi > lo + 1e-4:
            arr = np.clip((arr - lo) / (hi - lo), 0.0, 1.0)
            return (arr * 255.0).astype(np.uint8)
    arr = (arr - mn) / (mx - mn)
    return (np.clip(arr, 0.0, 1.0) * 255.0).astype(np.uint8)


def _to_data_url(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def encode_mri_slice_png(slice_2d: np.ndarray) -> str:
    """Encode a 2D MRI slice to a base64 PNG data URL."""
    gray = _normalize_for_display(slice_2d)
    return _to_data_url(Image.fromarray(gray, mode="L"))


def encode_mask_overlay_png(mask_2d: np.ndarray) -> str:
    """Encode a canonical 0..3 mask slice as a transparent RGBA PNG overlay."""
    m = np.clip(np.asarray(mask_2d, dtype=np.uint8), 0, 3)
    rgba = MASK_PALETTE_RGBA[m]
    return _to_data_url(Image.fromarray(rgba, mode="RGBA"))


def encode_volume_slices(
    bssfp: np.ndarray,
    lge: np.ndarray,
    t2w: np.ndarray,
) -> list[dict[str, Any]]:
    """Encode all N slices of the 3 MRI sequences for frontend preview and overlay."""
    depth = bssfp.shape[2]
    slices: list[dict[str, Any]] = []
    for z in range(depth):
        slices.append(
            {
                "index": z,
                "bssfp": encode_mri_slice_png(bssfp[:, :, z]),
                "lge": encode_mri_slice_png(lge[:, :, z]),
                "t2w": encode_mri_slice_png(t2w[:, :, z]),
            }
        )
    return slices


def encode_mask_slices(mask_3d: np.ndarray) -> list[dict[str, Any]]:
    """Encode all N slices of a 3D canonical mask (H, W, D) with per-slice pixel counts."""
    depth = mask_3d.shape[2]
    out: list[dict[str, Any]] = []
    for z in range(depth):
        sl = mask_3d[:, :, z]
        out.append(
            {
                "index": z,
                "overlay": encode_mask_overlay_png(sl),
                "counts": {
                    "myo": int((sl == 1).sum()),
                    "edema": int((sl == 2).sum()),
                    "scar": int((sl == 3).sum()),
                },
            }
        )
    return out


def encode_volume_3d_payload(
    pred_mask: np.ndarray,
    gt_mask: np.ndarray | None,
    spacing: list[float],
    spacing_unit: str,
) -> dict[str, Any]:
    """Encode 3D segmentation masks for the Three.js Virtual Heart renderer.

    Packs the canonical (H, W, D) uint8 mask as a compact base64 array (row-major H, W, D)
    so Three.js can render exact physical slabs at true (dx, dy, dz) positions with
    empty inter-slice gaps (zero hallucinated interpolation).
    """
    h, w, d = [int(x) for x in pred_mask.shape]

    def _pack_sparse_voxels(vol: np.ndarray) -> dict[str, list[int]]:
        """Extract exact (y, x, z) coordinates per class (1=Myo, 2=Edema, 3=Scar).

        Sparse integer coordinate triples are tiny (~15-60 KB JSON) because cardiac
        myocardium occupies <6% of the 128x128xD grid, and Three.js can feed them
        directly into InstancedMesh with zero decompression overhead.
        """
        classes: dict[str, list[int]] = {}
        for cls_id, cls_name in ((1, "myo"), (2, "edema"), (3, "scar")):
            coords = np.argwhere(vol == cls_id)  # (N, 3) -> [row(y), col(x), slice(z)]
            # Flatten [y0, x0, z0, y1, x1, z1, ...] for ultra-compact JSON transport
            classes[cls_name] = coords.astype(np.int32).ravel().tolist()
        return classes

    payload: dict[str, Any] = {
        "shape": [h, w, d],
        "spacing": [float(s) for s in spacing],
        "spacing_unit": spacing_unit,
        "prediction": _pack_sparse_voxels(pred_mask),
        "ground_truth": _pack_sparse_voxels(gt_mask) if gt_mask is not None else None,
        "has_ground_truth": gt_mask is not None,
    }
    return payload
