"""MyoPS380-scoped mmFormer inference runner (exact parity with mmFormer/predict.py)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from scipy.ndimage import zoom
import torch

from core.base_runner import BaseModelRunner
from .arch.mmformer import Model


class Runner(BaseModelRunner):
    model_id = "mmformer"
    display_name = "mmFormer"
    dataset_id = "myops380"
    input_size = (128, 128)
    architecture_summary = "Multi-modal Transformer (3-branch CNN + Intra/Inter-Modal Transformer, 128x128)"

    def build_model(self) -> torch.nn.Module:
        return Model(num_cls=4, num_modals=3)

    def load_checkpoint(self, checkpoint_path: Path) -> None:
        model = self.build_model()
        ckpt = torch.load(str(checkpoint_path), map_location="cpu", weights_only=False)
        if isinstance(ckpt, dict) and "model_state_dict" in ckpt:
            state_dict = ckpt["model_state_dict"]
        elif isinstance(ckpt, dict) and "model" in ckpt:
            state_dict = ckpt["model"]
        elif isinstance(ckpt, dict) and "state_dict" in ckpt:
            state_dict = ckpt["state_dict"]
        else:
            state_dict = ckpt
        model.load_state_dict(state_dict)
        model.to(self.device)
        model.eval()
        self.model = model

    @torch.inference_mode()
    def predict_volume(
        self,
        bssfp: np.ndarray,
        lge: np.ndarray,
        t2w: np.ndarray,
    ) -> np.ndarray:
        if self.model is None:
            raise RuntimeError("Model weights have not been loaded.")
        h, w, d = bssfp.shape
        target_h, target_w = self.input_size
        pred_3d = np.zeros((h, w, d), dtype=np.uint8)

        self.model.eval()
        for z in range(d):
            s0 = bssfp[:, :, z]
            s1 = lge[:, :, z]
            s2 = t2w[:, :, z]

            if h != target_h or w != target_w:
                zh, zw = target_h / float(h), target_w / float(w)
                s0 = zoom(s0, (zh, zw), order=1)
                s1 = zoom(s1, (zh, zw), order=1)
                s2 = zoom(s2, (zh, zw), order=1)

            x = torch.stack(
                [
                    torch.from_numpy(np.ascontiguousarray(s0, dtype=np.float32)),
                    torch.from_numpy(np.ascontiguousarray(s1, dtype=np.float32)),
                    torch.from_numpy(np.ascontiguousarray(s2, dtype=np.float32)),
                ],
                dim=0,
            ).unsqueeze(0).to(self.device)

            out = self.model(x)
            logits = out[0] if isinstance(out, (tuple, list)) else out
            pred_slice = torch.argmax(logits, dim=1).squeeze(0).cpu().numpy().astype(np.uint8)

            if h != target_h or w != target_w:
                pred_slice = zoom(pred_slice, (h / float(target_h), w / float(target_w)), order=0).astype(np.uint8)

            pred_3d[:, :, z] = pred_slice

        return pred_3d
