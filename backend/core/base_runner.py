"""Abstract base class for dataset-scoped segmentation model runners."""
from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

import numpy as np
import torch


class BaseModelRunner(ABC):
    """Unified inference contract implemented by every dataset-scoped model."""

    model_id: str = ""
    display_name: str = ""
    dataset_id: str = ""
    input_size: tuple[int, int] = (128, 128)
    architecture_summary: str = ""

    def __init__(self, device: str | torch.device = "auto") -> None:
        self.device = self.resolve_device(device)
        self.model: torch.nn.Module | None = None
        self.loaded_checkpoint: Path | None = None

    @staticmethod
    def resolve_device(requested: str | torch.device = "auto") -> torch.device:
        if isinstance(requested, torch.device):
            return requested
        if requested == "auto":
            return torch.device("cuda" if torch.cuda.is_available() else "cpu")
        dev = torch.device(requested)
        if dev.type == "cuda" and not torch.cuda.is_available():
            return torch.device("cpu")
        return dev

    @abstractmethod
    def build_model(self) -> torch.nn.Module:
        """Instantiate the PyTorch model architecture."""

    @abstractmethod
    def load_checkpoint(self, checkpoint_path: Path) -> None:
        """Load trained weights into the instantiated model and set eval mode."""

    @abstractmethod
    def predict_volume(
        self,
        bssfp: np.ndarray,
        lge: np.ndarray,
        t2w: np.ndarray,
    ) -> np.ndarray:
        """Run deterministic 3D volume inference on aligned (H, W, D) modalities.

        Returns canonical uint8 mask (H, W, D) with classes:
          0: Background
          1: Normal Myocardium
          2: Edema
          3: Scar
        """

    def ensure_loaded(self, checkpoint_path: Path) -> None:
        resolved = Path(checkpoint_path).resolve()
        if not resolved.is_file():
            raise FileNotFoundError(f"Checkpoint file not found: {resolved}")
        if self.model is not None and self.loaded_checkpoint == resolved:
            return
        self.load_checkpoint(resolved)
        self.loaded_checkpoint = resolved

    def metadata(self) -> dict[str, Any]:
        return {
            "model_id": self.model_id,
            "display_name": self.display_name,
            "dataset_id": self.dataset_id,
            "input_size": list(self.input_size),
            "architecture_summary": self.architecture_summary,
        }
