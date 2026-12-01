"""Dynamic dataset-scoped registry for adapters, model runners, and checkpoints."""
from __future__ import annotations

import importlib
from pathlib import Path
from typing import Any

import torch

from core.base_runner import BaseModelRunner
from myops380 import adapter as myops380_adapter
from myopspp import adapter as myopspp_adapter

BACKEND_ROOT = Path(__file__).resolve().parents[1]

DATASETS: dict[str, dict[str, Any]] = {
    "myops380": {
        "dataset_id": "myops380",
        "display_name": "MyoPS380",
        "subtitle": "380-patient multi-sequence CMR cohort (voxel HD95)",
        "distance_unit": "voxel",
        "adapter": myops380_adapter,
        "root": BACKEND_ROOT / "myops380",
        "data_dir": BACKEND_ROOT / "myops380" / "data",
        "models_dir": BACKEND_ROOT / "myops380" / "models",
    },
    "myopspp": {
        "dataset_id": "myopspp",
        "display_name": "MyoPS++",
        "subtitle": "Predicted-ROI 128x128 1mm physical cohort (mm HD95)",
        "distance_unit": "mm",
        "adapter": myopspp_adapter,
        "root": BACKEND_ROOT / "myopspp",
        "data_dir": BACKEND_ROOT / "myopspp" / "data",
        "models_dir": BACKEND_ROOT / "myopspp" / "models",
    },
}

# Cache instantiated runners keyed by (dataset_id, model_id)
_RUNNER_CACHE: dict[tuple[str, str], BaseModelRunner] = {}

CHECKPOINT_EXTS = (".pt", ".pth", ".ckpt", ".safetensors")


def get_dataset_info(dataset_id: str) -> dict[str, Any]:
    if dataset_id not in DATASETS:
        raise ValueError(f"Unknown dataset_id '{dataset_id}'. Expected one of {list(DATASETS)}.")
    return DATASETS[dataset_id]


def list_checkpoints(dataset_id: str, model_id: str) -> list[dict[str, Any]]:
    ds = get_dataset_info(dataset_id)
    ckpt_dir = ds["models_dir"] / model_id / "checkpoints"
    if not ckpt_dir.is_dir():
        return []
    items: list[dict[str, Any]] = []
    for p in sorted(ckpt_dir.iterdir()):
        if p.is_file() and p.suffix.lower() in CHECKPOINT_EXTS:
            items.append(
                {
                    "name": p.name,
                    "size_mb": round(p.stat().st_size / (1024 * 1024), 2),
                    "path": str(p),
                }
            )
    return items


def resolve_checkpoint_path(dataset_id: str, model_id: str, checkpoint_name: str | None) -> Path:
    ds = get_dataset_info(dataset_id)
    ckpt_dir = (ds["models_dir"] / model_id / "checkpoints").resolve()
    available = list_checkpoints(dataset_id, model_id)
    if not available:
        raise FileNotFoundError(
            f"No checkpoint (.pt/.pth) found in {ckpt_dir}. "
            f"Please copy a trained {model_id} checkpoint for {dataset_id} into that folder."
        )
    if not checkpoint_name:
        return Path(available[0]["path"]).resolve()
    candidate = (ckpt_dir / Path(checkpoint_name).name).resolve()
    if candidate.parent != ckpt_dir or not candidate.is_file():
        raise FileNotFoundError(f"Checkpoint '{checkpoint_name}' not found in {ckpt_dir}.")
    return candidate


def _load_runner_class(dataset_id: str, model_id: str) -> type[BaseModelRunner]:
    module_name = f"{dataset_id}.models.{model_id}.runner"
    mod = importlib.import_module(module_name)
    runner_cls = getattr(mod, "Runner", None)
    if runner_cls is None or not issubclass(runner_cls, BaseModelRunner):
        raise RuntimeError(f"Module '{module_name}' must export a Runner subclass of BaseModelRunner.")
    return runner_cls


def get_runner(dataset_id: str, model_id: str) -> BaseModelRunner:
    get_dataset_info(dataset_id)
    key = (dataset_id, model_id)
    if key not in _RUNNER_CACHE:
        runner_cls = _load_runner_class(dataset_id, model_id)
        _RUNNER_CACHE[key] = runner_cls(device="auto")
    return _RUNNER_CACHE[key]


def discover_models(dataset_id: str) -> list[dict[str, Any]]:
    ds = get_dataset_info(dataset_id)
    models_dir: Path = ds["models_dir"]
    if not models_dir.is_dir():
        return []
    models: list[dict[str, Any]] = []
    for child in sorted(models_dir.iterdir()):
        if not child.is_dir() or child.name.startswith("_"):
            continue
        if not (child / "runner.py").is_file():
            continue
        model_id = child.name
        try:
            runner_cls = _load_runner_class(dataset_id, model_id)
            ckpts = list_checkpoints(dataset_id, model_id)
            models.append(
                {
                    "model_id": getattr(runner_cls, "model_id", model_id),
                    "display_name": getattr(runner_cls, "display_name", model_id),
                    "dataset_id": dataset_id,
                    "input_size": list(getattr(runner_cls, "input_size", (128, 128))),
                    "architecture_summary": getattr(runner_cls, "architecture_summary", ""),
                    "checkpoints": ckpts,
                    "ready": len(ckpts) > 0,
                    "checkpoints_dir": str((child / "checkpoints").resolve()),
                }
            )
        except Exception as exc:
            models.append(
                {
                    "model_id": model_id,
                    "display_name": model_id,
                    "dataset_id": dataset_id,
                    "input_size": [128, 128],
                    "architecture_summary": f"Load error: {exc}",
                    "checkpoints": [],
                    "ready": False,
                    "checkpoints_dir": str((child / "checkpoints").resolve()),
                }
            )
    return models


def get_catalog() -> dict[str, Any]:
    datasets_out: list[dict[str, Any]] = []
    for ds_id, info in DATASETS.items():
        patients = info["adapter"].list_patients()
        models = discover_models(ds_id)
        datasets_out.append(
            {
                "dataset_id": ds_id,
                "display_name": info["display_name"],
                "subtitle": info["subtitle"],
                "distance_unit": info["distance_unit"],
                "data_dir": str(info["data_dir"].resolve()),
                "patient_count": len(patients),
                "models": models,
            }
        )
    return {
        "device": "cuda" if torch.cuda.is_available() else "cpu",
        "cuda_name": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None,
        "datasets": datasets_out,
    }
