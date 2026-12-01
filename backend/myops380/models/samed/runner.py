"""MyoPS380-scoped SAMed (LoRA ViT-B) inference runner (exact parity with SAMed/predict.py)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

from core.base_runner import BaseModelRunner
from .arch.sam_lora_image_encoder import LoRA_Sam
from .arch.segment_anything import sam_model_registry


class Runner(BaseModelRunner):
    model_id = "samed"
    display_name = "SAMed (ViT-B LoRA)"
    dataset_id = "myops380"
    input_size = (128, 128)
    architecture_summary = "SAM ViT-B Image Encoder + LoRA (rank=4) + Mask Decoder (128x128)"

    def __init__(
        self,
        device: str | torch.device = "auto",
        vit_name: str = "vit_b",
        rank: int = 4,
        num_classes: int = 4,
        batch_size: int = 8,
    ) -> None:
        super().__init__(device=device)
        self.vit_name = vit_name
        self.rank = rank
        self.num_classes = num_classes
        self.batch_size = batch_size

    def build_model(self) -> torch.nn.Module:
        num_multimask = self.num_classes - 1 if self.num_classes > 1 else 1
        sam, _ = sam_model_registry[self.vit_name](
            image_size=self.input_size[0],
            num_classes=num_multimask,
            checkpoint=None,
            pixel_mean=[0, 0, 0],
            pixel_std=[1, 1, 1],
        )
        return LoRA_Sam(sam, r=self.rank)

    def load_checkpoint(self, checkpoint_path: Path) -> None:
        net = self.build_model()
        ckpt_data = torch.load(str(checkpoint_path), map_location="cpu", weights_only=False)
        if isinstance(ckpt_data, dict) and "model_state_dict" in ckpt_data:
            net.load_state_dict(ckpt_data["model_state_dict"])
        elif isinstance(ckpt_data, dict) and "model" in ckpt_data:
            net.load_state_dict(ckpt_data["model"])
        elif isinstance(ckpt_data, dict) and "state_dict" in ckpt_data:
            net.load_state_dict(ckpt_data["state_dict"])
        else:
            net.load_lora_parameters(str(checkpoint_path))
        net.float().to(self.device).eval()
        self.model = net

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
        img_size = self.input_size[0]
        prediction = np.empty((h, w, d), dtype=np.uint8)

        self.model.eval()
        for start in range(0, d, self.batch_size):
            stop = min(start + self.batch_size, d)
            s0 = torch.from_numpy(np.ascontiguousarray(bssfp[:, :, start:stop].transpose(2, 0, 1), dtype=np.float32)).to(self.device)
            s1 = torch.from_numpy(np.ascontiguousarray(lge[:, :, start:stop].transpose(2, 0, 1), dtype=np.float32)).to(self.device)
            s2 = torch.from_numpy(np.ascontiguousarray(t2w[:, :, start:stop].transpose(2, 0, 1), dtype=np.float32)).to(self.device)

            batch_input = torch.stack([s0, s1, s2], dim=1)
            if batch_input.shape[-2:] != (img_size, img_size):
                batch_input = F.interpolate(batch_input, (img_size, img_size), mode="bilinear", align_corners=False)

            outputs = self.model(batch_input, multimask_output=True, image_size=img_size)
            logits = outputs["masks"]
            if logits.shape[-2:] != (h, w):
                logits = F.interpolate(logits.float(), (h, w), mode="bilinear", align_corners=False)

            pred_slices = logits.argmax(dim=1).cpu().numpy().astype(np.uint8)
            prediction[:, :, start:stop] = pred_slices.transpose(1, 2, 0)

        return prediction
