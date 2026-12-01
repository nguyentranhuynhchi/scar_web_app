"""Strictly isolated MyoPS++ data discovery & loading adapter.

Conventions aligned with SCAR (myopspp_predicted_roi_mm_v1 / MyoPSpp_UNet2D_ROI128_1mm):
  - Intensity normalization:
      * Pre-cropped ROI128_1mm cache/export is ALREADY in [0, 1] -> preserve WITHOUT re-normalizing!
      * Raw MyoPS++ NIfTI (> 1.05): apply SCAR's positive-voxel [p1, p99] percentile normalization.
  - Label canonicalization:
      * Raw MyoPS++ codes: {0:0, 200:1, 500:0, 600:0, 1220:2, 2221:3}
      * Pre-processed MyoPS++ cache (0..3): ALREADY canonical -> identity mapping (NEVER swap 2 <-> 3!).
  - Metric distance unit: 'mm' with real physical spacing [dx, dy, dz] from NIfTI affine or H5 metadata.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import h5py
import nibabel as nib
import numpy as np

DATASET_ID = "myopspp"
DISPLAY_NAME = "MyoPS++"
DISTANCE_UNIT = "mm"
DATA_DIR = Path(__file__).resolve().parent / "data"
MODALITIES = ("bSSFP", "LGE", "T2w")

# Exact SCAR MyoPS++ raw label mapping (LV=500, RV=600 mapped to background 0)
RAW_MAPPING: dict[int, int] = {0: 0, 200: 1, 500: 0, 600: 0, 1220: 2, 2221: 3}


@dataclass
class PatientVolume:
    patient_id: str
    dataset_id: str
    bssfp: np.ndarray        # (H, W, D) float32 in [0, 1]
    lge: np.ndarray          # (H, W, D) float32 in [0, 1]
    t2w: np.ndarray          # (H, W, D) float32 in [0, 1]
    label: np.ndarray | None # (H, W, D) uint8 canonical 0..3
    spacing: list[float]     # Real physical [dx, dy, dz] in mm
    spacing_unit: str        # 'mm' for MyoPS++
    source_format: str
    has_ground_truth: bool


def normalize_myopspp_image(image: np.ndarray) -> np.ndarray:
    """Preserve exported [0, 1] ROI128_1mm intensities; apply SCAR [p1, p99] percentile for raw MRI."""
    arr = np.asarray(image, dtype=np.float32)
    arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
    if arr.size == 0:
        return arr
    mn, mx = float(arr.min()), float(arr.max())
    if mn >= -1e-4 and mx <= 1.001:
        # Exported percentile-preserved [0, 1] cache -> do NOT re-normalize
        return np.clip(arr, 0.0, 1.0).astype(np.float32)
    positive = arr[arr > 0]
    if positive.size == 0:
        return np.zeros_like(arr, dtype=np.float32)
    lo, hi = np.percentile(positive, [1.0, 99.0])
    if hi <= lo:
        return np.zeros_like(arr, dtype=np.float32)
    return np.clip((arr - lo) / (hi - lo), 0.0, 1.0).astype(np.float32)


def canonicalize_myopspp_label(label: np.ndarray) -> np.ndarray:
    """Convert raw MyoPS++ codes {0,200,500,600,1220,2221} -> canonical 0..3, or keep canonical 0..3 identity."""
    arr = np.rint(np.asarray(label, dtype=np.float32)).astype(np.int64)
    if arr.size == 0:
        raise ValueError("Empty segmentation label volume.")
    uniq = set(int(v) for v in np.unique(arr))
    if uniq <= {0, 1, 2, 3}:
        # Already canonical (MyoPS++ cache) -> identity, NEVER swap!
        return arr.astype(np.uint8, copy=True)
    if uniq <= set(RAW_MAPPING.keys()):
        out = np.zeros(arr.shape, dtype=np.uint8)
        for raw_val, canon_val in RAW_MAPPING.items():
            out[arr == raw_val] = canon_val
        return out
    raise ValueError(
        f"Unexpected MyoPS++ label codes {sorted(uniq)}; expected canonical 0..3 or raw {sorted(RAW_MAPPING)}."
    )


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
        if strip_gt:
            for suf in ("_gt", "_gd", "_label", "_mask"):
                if cid.endswith(suf):
                    cid = cid[: -len(suf)]
                    break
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
    """Detect per-patient folder layout (supports MyoPS++ raw C0/DE/T2/gd OR bSSFP/LGE/T2w/label)."""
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

    # 1. Standard 3-modality folders (ROI128_1mm export, cache, or raw)
    for base in (root, root / "cache", root / "roi_128_1mm", root / "Processed_data"):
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

    # 2. Single-file H5 in root or root/test_vol_h5
    for base in (root, root / "test_vol_h5"):
        if base.is_dir():
            for p in sorted((*base.glob("*.npy.h5"), *base.glob("*.h5"))):
                cid = _strip_ext(p.name)
                if cid not in cases:
                    cases[cid] = {"format": "h5_single", "path": p}

    # 3. Per-patient folders directly inside data/ or data/uploaded/
    for parent in (root, root / "uploaded"):
        if not parent.is_dir():
            continue
        for child in sorted(parent.iterdir()):
            if not child.is_dir() or child.name in ("bSSFP", "LGE", "T2w", "label", "cache", "roi_128_1mm", "Processed_data", "test_vol_h5", "uploaded"):
                continue
            matched = _match_patient_folder(child)
            if matched and child.name not in cases:
                cases[child.name] = {
                    "format": "nifti_folder",
                    "paths": {m: matched[m] for m in MODALITIES},
                    "label_path": matched.get("label"),
                }

    return cases


def _extract_h5_spacing_mm(f: h5py.File) -> list[float]:
    if "spacing" in f:
        sp = np.asarray(f["spacing"][:], dtype=np.float64).ravel()
        if sp.size >= 3 and np.isfinite(sp[:3]).all() and (sp[:3] > 0).all():
            return [float(sp[0]), float(sp[1]), float(sp[2])]
    if "spacing" in f.attrs:
        sp = np.asarray(f.attrs["spacing"], dtype=np.float64).ravel()
        if sp.size >= 3 and np.isfinite(sp[:3]).all() and (sp[:3] > 0).all():
            return [float(sp[0]), float(sp[1]), float(sp[2])]
    if "slice_thickness" in f:
        sz = float(np.asarray(f["slice_thickness"][:], dtype=np.float64).ravel()[0])
        if np.isfinite(sz) and sz > 0:
            return [1.0, 1.0, sz]
    if "slice_thickness" in f.attrs:
        sz = float(np.asarray(f.attrs["slice_thickness"], dtype=np.float64).ravel()[0])
        if np.isfinite(sz) and sz > 0:
            return [1.0, 1.0, sz]
    return [1.0, 1.0, 10.0]


def _peek_case_metadata(cid: str, entry: dict[str, Any]) -> dict[str, Any]:
    fmt = entry["format"]
    num_slices = 0
    shape = [128, 128, 0]
    spacing = [1.0, 1.0, 10.0]
    has_gt = False
    try:
        if fmt in ("nifti_modalities", "nifti_folder"):
            hdr = nib.load(str(entry["paths"]["bSSFP"]))
            shape = [int(x) for x in hdr.shape[:3]]
            num_slices = shape[2] if len(shape) >= 3 else 1
            vs = nib.affines.voxel_sizes(hdr.affine)
            if np.isfinite(vs).all() and (vs > 0).all():
                spacing = [round(float(v), 3) for v in vs[:3]]
            has_gt = entry.get("label_path") is not None and Path(entry["label_path"]).is_file()
        elif fmt == "h5_modalities":
            with h5py.File(entry["paths"]["bSSFP"], "r") as f:
                arr_shape = f["image"].shape
                shape = [int(x) for x in arr_shape[:3]]
                num_slices = shape[2] if len(shape) >= 3 else 1
                spacing = [round(x, 3) for x in _extract_h5_spacing_mm(f)]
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
                spacing = [round(x, 3) for x in _extract_h5_spacing_mm(f)]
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
        raise FileNotFoundError(f"Patient '{patient_id}' not found in MyoPS++ data directory ({DATA_DIR}).")

    entry = index[patient_id]
    fmt = entry["format"]
    spacing = [1.0, 1.0, 10.0]
    label_raw: np.ndarray | None = None

    if fmt in ("nifti_modalities", "nifti_folder"):
        nib_b = nib.load(str(entry["paths"]["bSSFP"]))
        nib_l = nib.load(str(entry["paths"]["LGE"]))
        nib_t = nib.load(str(entry["paths"]["T2w"]))

        bssfp = normalize_myopspp_image(_ensure_3d_hwd(nib_b.get_fdata(dtype=np.float32)))
        lge = normalize_myopspp_image(_ensure_3d_hwd(nib_l.get_fdata(dtype=np.float32)))
        t2w = normalize_myopspp_image(_ensure_3d_hwd(nib_t.get_fdata(dtype=np.float32)))

        vs = nib.affines.voxel_sizes(nib_b.affine)
        if np.isfinite(vs).all() and (vs > 0).all():
            spacing = [float(vs[0]), float(vs[1]), float(vs[2])]

        if entry.get("label_path") is not None and Path(entry["label_path"]).is_file():
            nib_gt = nib.load(str(entry["label_path"]))
            label_raw = _ensure_3d_hwd(nib_gt.get_fdata(dtype=np.float32))

    elif fmt == "h5_modalities":
        imgs = []
        for idx, m in enumerate(MODALITIES):
            with h5py.File(entry["paths"][m], "r") as f:
                imgs.append(normalize_myopspp_image(_ensure_3d_hwd(f["image"][:])))
                if idx == 0:
                    spacing = _extract_h5_spacing_mm(f)
                if label_raw is None:
                    for k in ("label", "gt", "segmentation"):
                        if k in f:
                            label_raw = _ensure_3d_hwd(f[k][:])
                            break
        bssfp, lge, t2w = imgs

    elif fmt == "h5_single":
        with h5py.File(entry["path"], "r") as f:
            spacing = _extract_h5_spacing_mm(f)
            if "bSSFP" in f and "LGE" in f and "T2w" in f:
                bssfp = normalize_myopspp_image(_ensure_3d_hwd(f["bSSFP"][:]))
                lge = normalize_myopspp_image(_ensure_3d_hwd(f["LGE"][:]))
                t2w = normalize_myopspp_image(_ensure_3d_hwd(f["T2w"][:]))
            elif "image" in f and "image1" in f and "image2" in f:
                bssfp = normalize_myopspp_image(_ensure_3d_hwd(f["image"][:]))
                lge = normalize_myopspp_image(_ensure_3d_hwd(f["image1"][:]))
                t2w = normalize_myopspp_image(_ensure_3d_hwd(f["image2"][:]))
            else:
                raw_img = f["image"][:]
                if raw_img.ndim == 4 and raw_img.shape[0] == 3:
                    bssfp, lge, t2w = [normalize_myopspp_image(raw_img[i]) for i in range(3)]
                elif raw_img.ndim == 4 and raw_img.shape[-1] == 3:
                    bssfp, lge, t2w = [normalize_myopspp_image(raw_img[..., i]) for i in range(3)]
                else:
                    raise ValueError(f"Unsupported single-H5 image shape {raw_img.shape} in {entry['path']}")
            for k in ("label", "gt", "segmentation"):
                if k in f:
                    label_raw = _ensure_3d_hwd(f[k][:])
                    break
    else:
        raise ValueError(f"Unsupported MyoPS++ data format: {fmt}")

    if not (bssfp.shape == lge.shape == t2w.shape):
        raise ValueError(f"Modality shape mismatch for {patient_id}: {bssfp.shape}, {lge.shape}, {t2w.shape}")

    label_canonical: np.ndarray | None = None
    if label_raw is not None:
        if label_raw.shape != bssfp.shape:
            raise ValueError(f"Label shape {label_raw.shape} differs from image shape {bssfp.shape}")
        label_canonical = canonicalize_myopspp_label(label_raw)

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
