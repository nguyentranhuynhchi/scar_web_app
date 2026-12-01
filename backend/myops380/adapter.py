"""Strictly isolated MyoPS380 data discovery & loading adapter.

Conventions aligned with SCAR (myops380_voxel_v3):
  - Intensity normalization:
      * If image is already in [0, 1.001]: preserve as-is (pre-normalized cache)
      * Else if image is in [0, 255.01]: unit255 -> clip(img / 255.0, 0, 1)
      * Else: positive-foreground [p1, p99] percentile fallback
  - Label canonicalization:
      * MyoPS380 legacy order: 0=BG, 1=Normal Myo, 2=Scar, 3=Edema
      * Canonical order:       0=BG, 1=Normal Myo, 2=Edema, 3=Scar
      * Swaps 2 <-> 3 via LUT [0, 1, 3, 2] unless file metadata explicitly declares canonical.
  - Metric distance unit: 'voxel' (spacing=None for HD95).
  - Visual 3D spacing: native header spacing if available and positive, else [1.0, 1.0, 8.0].
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import re
from typing import Any

import h5py
import nibabel as nib
import numpy as np

DATASET_ID = "myops380"
DISPLAY_NAME = "MyoPS380"
DISTANCE_UNIT = "voxel"
DATA_DIR = Path(__file__).resolve().parent / "data"
MODALITIES = ("bSSFP", "LGE", "T2w")

# Legacy MyoPS380 -> Canonical LUT: [0:BG, 1:Myo, 2:Scar->3, 3:Edema->2]
LEGACY_TO_CANONICAL_LUT = np.asarray([0, 1, 3, 2], dtype=np.uint8)


@dataclass
class PatientVolume:
    patient_id: str
    dataset_id: str
    bssfp: np.ndarray        # (H, W, D) float32 in [0, 1]
    lge: np.ndarray          # (H, W, D) float32 in [0, 1]
    t2w: np.ndarray          # (H, W, D) float32 in [0, 1]
    label: np.ndarray | None # (H, W, D) uint8 canonical 0..3
    spacing: list[float]     # Visual/physical [dx, dy, dz]
    spacing_unit: str        # 'voxel' for MyoPS380
    source_format: str
    has_ground_truth: bool


def normalize_myops380_image(image: np.ndarray) -> np.ndarray:
    arr = np.asarray(image, dtype=np.float32)
    arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
    if arr.size == 0:
        return arr
    mn, mx = float(arr.min()), float(arr.max())
    if mn >= -1e-4 and mx <= 1.001:
        return np.clip(arr, 0.0, 1.0).astype(np.float32)
    if mn >= -1e-4 and mx <= 255.01:
        return np.clip(arr / 255.0, 0.0, 1.0).astype(np.float32)
    fg = arr[arr != 0]
    if fg.size == 0:
        return np.zeros_like(arr, dtype=np.float32)
    lo, hi = np.percentile(fg, [1.0, 99.0])
    if hi <= lo:
        return np.zeros_like(arr, dtype=np.float32)
    return np.clip((arr - lo) / (hi - lo), 0.0, 1.0).astype(np.float32)


def canonicalize_myops380_label(label: np.ndarray, label_order: str = "legacy") -> np.ndarray:
    arr = np.rint(np.asarray(label, dtype=np.float32)).astype(np.int64)
    if arr.size == 0:
        raise ValueError("Empty segmentation label volume.")
    if arr.min() < 0 or arr.max() > 3:
        raise ValueError(f"MyoPS380 labels must be integers in 0..3; found {np.unique(arr).tolist()}")
    out = arr.astype(np.uint8, copy=True)
    if str(label_order).strip().lower() in ("legacy", "background_normal_scar_edema"):
        out = LEGACY_TO_CANONICAL_LUT[out]
    return out


def _strip_ext(filename: str) -> str:
    for ext in (".npy.h5", ".nii.gz", ".npz", ".h5", ".nii"):
        if filename.endswith(ext):
            return filename[: -len(ext)]
    return Path(filename).stem

def _find_nifti_map(directory: Path, strip_gt: bool = False) -> dict[str, Path]:
    if not directory.is_dir():
        return {}
    out: dict[str, Path] = {}
    for p in sorted((*directory.glob("*.nii"), *directory.glob("*.nii.gz"))):
        cid = _strip_ext(p.name)
        if strip_gt and cid.endswith("_gt"):
            cid = cid[:-3]
        out[cid] = p
    return out


def _find_h5_map(directory: Path) -> dict[str, Path]:
    if not directory.is_dir():
        return {}
    out: dict[str, Path] = {}
    for sub in (directory / "test_vol_h5", directory):
        if not sub.is_dir():
            continue
        for p in sorted((*sub.glob("*.npy.h5"), *sub.glob("*.h5"))):
            cid = _strip_ext(p.name)
            out.setdefault(cid, p)
    return out


def _match_patient_folder(folder: Path) -> dict[str, Path] | None:
    """Detect per-patient folder layout (e.g. data/case0001/bSSFP.nii.gz, LGE.nii.gz, T2w.nii.gz, label.nii.gz)."""
    if not folder.is_dir():
        return None
    files = list(folder.glob("*.nii.gz")) + list(folder.glob("*.nii"))
    if not files:
        return None
    found: dict[str, Path] = {}
    for f in files:
        low = f.name.lower()
        if any(k in low for k in ("bssfp", "_c0", "c0.", "cine")):
            found["bSSFP"] = f
        elif any(k in low for k in ("lge", "_de", "de.")):
            found["LGE"] = f
        elif any(k in low for k in ("t2w", "_t2", "t2.")):
            found["T2w"] = f
        elif any(k in low for k in ("label", "_gt", "_gd", "mask", "seg")):
            found["label"] = f
    if all(m in found for m in MODALITIES):
        return found
    return None


def _discover_index(data_dir: Path | None = None) -> dict[str, dict[str, Any]]:
    root = Path(data_dir) if data_dir is not None else DATA_DIR
    if not root.is_dir():
        return {}

    cases: dict[str, dict[str, Any]] = {}

    # 1. Standard SCAR NIfTI layout: data/bSSFP/*.nii.gz, data/LGE/*.nii.gz, data/T2w/*.nii.gz, data/label/*.nii.gz
    for base in (root, root / "raw", root / "Processed_data"):
        if (base / "bSSFP").is_dir() and (base / "LGE").is_dir() and (base / "T2w").is_dir():
            m0 = _find_nifti_map(base / "bSSFP")
            m1 = _find_nifti_map(base / "LGE")
            m2 = _find_nifti_map(base / "T2w")
            ml = _find_nifti_map(base / "label", strip_gt=True)
            for cid in sorted(set(m0) & set(m1) & set(m2)):
                cases[cid] = {
                    "format": "nifti_modalities",
                    "paths": {"bSSFP": m0[cid], "LGE": m1[cid], "T2w": m2[cid]},
                    "label_path": ml.get(cid),
                }

            # 2. Preprocessed H5 layout: data/bSSFP/test_vol_h5/*.npy.h5
            h0 = _find_h5_map(base / "bSSFP")
            h1 = _find_h5_map(base / "LGE")
            h2 = _find_h5_map(base / "T2w")
            for cid in sorted(set(h0) & set(h1) & set(h2)):
                if cid not in cases:
                    cases[cid] = {
                        "format": "h5_modalities",
                        "paths": {"bSSFP": h0[cid], "LGE": h1[cid], "T2w": h2[cid]},
                        "label_path": None,
                    }

    # 3. Single-file combined H5 in root or root/test_vol_h5
    for base in (root, root / "test_vol_h5"):
        if base.is_dir():
            for p in sorted((*base.glob("*.npy.h5"), *base.glob("*.h5"))):
                cid = _strip_ext(p.name)
                if cid not in cases:
                    cases[cid] = {"format": "h5_single", "path": p}

    # 4. Per-patient folders directly inside data/ or data/uploaded/
    for parent in (root, root / "uploaded"):
        if not parent.is_dir():
            continue
        for child in sorted(parent.iterdir()):
            if not child.is_dir() or child.name in ("bSSFP", "LGE", "T2w", "label", "raw", "Processed_data", "test_vol_h5", "uploaded"):
                continue
            matched = _match_patient_folder(child)
            if matched and child.name not in cases:
                cases[child.name] = {
                    "format": "nifti_folder",
                    "paths": {m: matched[m] for m in MODALITIES},
                    "label_path": matched.get("label"),
                }

    return cases


def _peek_case_metadata(cid: str, entry: dict[str, Any]) -> dict[str, Any]:
    fmt = entry["format"]
    num_slices = 0
    shape = [128, 128, 0]
    spacing = [1.0, 1.0, 8.0]
    has_gt = False
    try:
        if fmt in ("nifti_modalities", "nifti_folder"):
            hdr = nib.load(str(entry["paths"]["bSSFP"]))
            shape = [int(x) for x in hdr.shape[:3]]
            num_slices = shape[2] if len(shape) >= 3 else 1
            vs = nib.affines.voxel_sizes(hdr.affine)
            if np.isfinite(vs).all() and (vs > 0).all():
                spacing = [round(float(v), 3) for v in vs[:3]]
                # If header has isotropic 1,1,1 synthetic spacing, keep realistic CMR z-gap for 3D display
                if spacing[2] <= 1.05:
                    spacing = [spacing[0], spacing[1], 8.0]
            has_gt = entry.get("label_path") is not None and Path(entry["label_path"]).is_file()
        elif fmt == "h5_modalities":
            with h5py.File(entry["paths"]["bSSFP"], "r") as f:
                arr_shape = f["image"].shape
                shape = [int(x) for x in arr_shape[:3]]
                num_slices = shape[2] if len(shape) >= 3 else 1
                has_gt = any(k in f for k in ("label", "gt", "segmentation"))
        elif fmt == "h5_single":
            with h5py.File(entry["path"], "r") as f:
                key = "bSSFP" if "bSSFP" in f else "image"
                arr_shape = f[key].shape
                if len(arr_shape) == 4 and arr_shape[0] == 3:
                    shape = [int(x) for x in arr_shape[1:]]
                elif len(arr_shape) == 4 and arr_shape[-1] == 3:
                    shape = [int(x) for x in arr_shape[:3]]
                else:
                    shape = [int(x) for x in arr_shape[:3]]
                num_slices = shape[2] if len(shape) >= 3 else 1
                has_gt = any(k in f for k in ("label", "gt", "segmentation"))
    except Exception:
        pass

    return {
        "patient_id": cid,
        "dataset_id": DATASET_ID,
        "num_slices": num_slices,
        "shape": shape,
        "spacing": spacing,
        "spacing_unit": DISTANCE_UNIT,
        "has_ground_truth": has_gt,
        "source_format": fmt,
    }


def list_patients(data_dir: Path | None = None) -> list[dict[str, Any]]:
    index = _discover_index(data_dir)
    return [_peek_case_metadata(cid, entry) for cid, entry in index.items()]


def _ensure_3d_hwd(arr: np.ndarray) -> np.ndarray:
    arr = np.asarray(arr)
    if arr.ndim == 2:
        return arr[:, :, None]
    if arr.ndim == 4:
        return arr[:, :, :, 0]
    return arr


def load_patient(patient_id: str, data_dir: Path | None = None) -> PatientVolume:
    index = _discover_index(data_dir)
    if patient_id not in index:
        raise FileNotFoundError(f"Patient '{patient_id}' not found in MyoPS380 data directory ({DATA_DIR}).")

    entry = index[patient_id]
    fmt = entry["format"]
    spacing = [1.0, 1.0, 8.0]
    label_raw: np.ndarray | None = None
    label_order = "legacy"

    if fmt in ("nifti_modalities", "nifti_folder"):
        nib_b = nib.load(str(entry["paths"]["bSSFP"]))
        nib_l = nib.load(str(entry["paths"]["LGE"]))
        nib_t = nib.load(str(entry["paths"]["T2w"]))

        bssfp = normalize_myops380_image(_ensure_3d_hwd(nib_b.get_fdata(dtype=np.float32)))
        lge = normalize_myops380_image(_ensure_3d_hwd(nib_l.get_fdata(dtype=np.float32)))
        t2w = normalize_myops380_image(_ensure_3d_hwd(nib_t.get_fdata(dtype=np.float32)))

        vs = nib.affines.voxel_sizes(nib_b.affine)
        if np.isfinite(vs).all() and (vs > 0).all():
            spacing = [float(vs[0]), float(vs[1]), float(vs[2]) if float(vs[2]) > 1.05 else 8.0]

        if entry.get("label_path") is not None and Path(entry["label_path"]).is_file():
            nib_gt = nib.load(str(entry["label_path"]))
            label_raw = _ensure_3d_hwd(nib_gt.get_fdata(dtype=np.float32))

    elif fmt == "h5_modalities":
        imgs = []
        for m in MODALITIES:
            with h5py.File(entry["paths"][m], "r") as f:
                imgs.append(normalize_myops380_image(_ensure_3d_hwd(f["image"][:])))
                if label_raw is None:
                    for k in ("label", "gt", "segmentation"):
                        if k in f:
                            label_raw = _ensure_3d_hwd(f[k][:])
                            break
                if "label_order" in f.attrs:
                    val = f.attrs["label_order"]
                    label_order = val.decode("utf-8") if isinstance(val, bytes) else str(val)
        bssfp, lge, t2w = imgs

    elif fmt == "h5_single":
        with h5py.File(entry["path"], "r") as f:
            if "bSSFP" in f and "LGE" in f and "T2w" in f:
                bssfp = normalize_myops380_image(_ensure_3d_hwd(f["bSSFP"][:]))
                lge = normalize_myops380_image(_ensure_3d_hwd(f["LGE"][:]))
                t2w = normalize_myops380_image(_ensure_3d_hwd(f["T2w"][:]))
            elif "image" in f and "image1" in f and "image2" in f:
                bssfp = normalize_myops380_image(_ensure_3d_hwd(f["image"][:]))
                lge = normalize_myops380_image(_ensure_3d_hwd(f["image1"][:]))
                t2w = normalize_myops380_image(_ensure_3d_hwd(f["image2"][:]))
            else:
                raw_img = f["image"][:]
                if raw_img.ndim == 4 and raw_img.shape[0] == 3:
                    bssfp, lge, t2w = [normalize_myops380_image(raw_img[i]) for i in range(3)]
                elif raw_img.ndim == 4 and raw_img.shape[-1] == 3:
                    bssfp, lge, t2w = [normalize_myops380_image(raw_img[..., i]) for i in range(3)]
                else:
                    raise ValueError(f"Unsupported single-H5 image shape {raw_img.shape} in {entry['path']}")
            for k in ("label", "gt", "segmentation"):
                if k in f:
                    label_raw = _ensure_3d_hwd(f[k][:])
                    break
            if "label_order" in f.attrs:
                val = f.attrs["label_order"]
                label_order = val.decode("utf-8") if isinstance(val, bytes) else str(val)
    else:
        raise ValueError(f"Unsupported MyoPS380 data format: {fmt}")

    if not (bssfp.shape == lge.shape == t2w.shape):
        raise ValueError(f"Modality shape mismatch for {patient_id}: {bssfp.shape}, {lge.shape}, {t2w.shape}")

    label_canonical: np.ndarray | None = None
    if label_raw is not None:
        if label_raw.shape != bssfp.shape:
            raise ValueError(f"Label shape {label_raw.shape} differs from image shape {bssfp.shape}")
        label_canonical = canonicalize_myops380_label(label_raw, label_order=label_order)

    return PatientVolume(
        patient_id=patient_id,
        dataset_id=DATASET_ID,
        bssfp=bssfp.astype(np.float32),
        lge=lge.astype(np.float32),
        t2w=t2w.astype(np.float32),
        label=label_canonical,
        spacing=spacing,
        spacing_unit=DISTANCE_UNIT,
        source_format=fmt,
        has_ground_truth=label_canonical is not None,
    )
