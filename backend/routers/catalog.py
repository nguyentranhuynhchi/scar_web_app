"""Catalog endpoints: datasets, available dataset-scoped models, checkpoints, and device info."""
from __future__ import annotations

from fastapi import APIRouter

from core.registry import get_catalog

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/catalog")
def read_catalog() -> dict:
    return get_catalog()
