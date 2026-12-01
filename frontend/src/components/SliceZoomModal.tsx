import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BaseSequenceKey,
  PatientPreviewResponse,
  PredictionResponse,
} from '../types';

interface SliceZoomModalProps {
  sliceIndex: number;
  onChangeSlice: (idx: number) => void;
  preview: PatientPreviewResponse | null;
  prediction: PredictionResponse | null;
  baseSequence: BaseSequenceKey;
  overlayOpacity: number;
  onClose: () => void;
}

type InspectMode = 'split' | 'ai' | 'gt' | 'bssfp' | 'lge' | 't2w';

export const SliceZoomModal: React.FC<SliceZoomModalProps> = ({
  sliceIndex,
  onChangeSlice,
  preview,
  prediction,
  baseSequence,
  overlayOpacity,
  onClose,
}) => {
  const slices = prediction?.slices ?? preview?.slices ?? [];
  const hasPred = Boolean(prediction?.prediction_slices?.[sliceIndex]);
  const hasGt = Boolean(prediction?.ground_truth_slices?.[sliceIndex]);

  const [mode, setMode] = useState<InspectMode>(
    hasPred && hasGt ? 'split' : hasPred ? 'ai' : 'lge'
  );
  const [zoom, setZoom] = useState(2.2);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [splitPct, setSplitPct] = useState(50);
  const [isPanning, setIsPanning] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && sliceIndex > 0) onChangeSlice(sliceIndex - 1);
      if (e.key === 'ArrowRight' && sliceIndex < slices.length - 1) onChangeSlice(sliceIndex + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, sliceIndex, slices.length, onChangeSlice]);

  const currentSlice = slices[sliceIndex];
  const predSlice = prediction?.prediction_slices?.[sliceIndex];
  const gtSlice = prediction?.ground_truth_slices?.[sliceIndex];

  if (!currentSlice) return null;

  const baseImg = baseSequence === 'none' ? null : currentSlice[baseSequence];

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    setZoom((z) => Math.max(1, Math.min(6, Number((z + delta).toFixed(2)))));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsPanning(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isPanning) return;
    setPan({
      x: dragStart.current.panX + (e.clientX - dragStart.current.x),
      y: dragStart.current.panY + (e.clientY - dragStart.current.y),
    });
  };

  const handlePointerUp = () => setIsPanning(false);

  const resetView = () => {
    setZoom(2.2);
    setPan({ x: 0, y: 0 });
    setSplitPct(50);
  };

  const availableModes: Array<{ id: InspectMode; label: string }> = [
    ...(hasPred && hasGt ? [{ id: 'split' as const, label: 'So sánh (AI | GT)' }] : []),
    ...(hasPred ? [{ id: 'ai' as const, label: 'Dự đoán AI' }] : []),
    ...(hasGt ? [{ id: 'gt' as const, label: 'Ground Truth' }] : []),
    { id: 'bssfp', label: 'bSSFP' },
    { id: 'lge', label: 'LGE' },
    { id: 't2w', label: 'T2w' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-cmr-bg/95 flex flex-col">
      {/* Top Modal Bar */}
      <div className="h-[3.5rem] shrink-0 px-[1.25rem] bg-surface border-b border-border flex items-center justify-between gap-[1rem]">
        <div className="flex items-center gap-[0.75rem]">
          <span className="font-mono text-body font-semibold text-text tabular-nums">
            Lát Z{String(sliceIndex + 1).padStart(2, '0')} / {slices.length}
          </span>
          <div className="flex items-center gap-[0.375rem]">
            <button
              type="button"
              disabled={sliceIndex <= 0}
              onClick={() => onChangeSlice(sliceIndex - 1)}
              aria-label="Lát trước"
              className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-text hover:border-muted disabled:opacity-40"
            >
              <ChevronLeft className="w-[1rem] h-[1rem]" />
            </button>
            <button
              type="button"
              disabled={sliceIndex >= slices.length - 1}
              onClick={() => onChangeSlice(sliceIndex + 1)}
              aria-label="Lát tiếp theo"
              className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-text hover:border-muted disabled:opacity-40"
            >
              <ChevronRight className="w-[1rem] h-[1rem]" />
            </button>
          </div>

          <div className="flex items-center bg-bg border border-border rounded-md p-[0.2rem]">
            {availableModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`h-[2rem] px-[0.75rem] rounded text-label font-medium border transition-colors ${
                  mode === m.id
                    ? 'bg-surface-2 text-text border-accent'
                    : 'bg-transparent text-muted border-transparent hover:text-text'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-[0.5rem]">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))))}
            aria-label="Thu nhỏ"
            className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-text hover:border-muted"
          >
            <ZoomOut className="w-[1rem] h-[1rem]" />
          </button>
          <span className="font-mono text-body text-text w-[3.25rem] text-center tabular-nums">
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(6, Number((z + 0.5).toFixed(2))))}
            aria-label="Phóng to"
            className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-text hover:border-muted"
          >
            <ZoomIn className="w-[1rem] h-[1rem]" />
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Đặt lại khung nhìn"
            className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-text hover:border-muted"
          >
            <RotateCcw className="w-[1rem] h-[1rem]" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="ml-[0.5rem] h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-text hover:border-muted"
          >
            <X className="w-[1.1rem] h-[1.1rem]" />
          </button>
        </div>
      </div>

      {/* Interactive Zoom/Pan Canvas */}
      <div
        className="flex-1 overflow-hidden flex items-center justify-center relative cursor-grab active:cursor-grabbing select-none bg-cmr-bg"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div
          className="relative w-[20rem] h-[20rem] bg-cmr-bg border border-border"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          {mode === 'bssfp' || mode === 'lge' || mode === 't2w' ? (
            <img
              src={currentSlice[mode]}
              alt={mode}
              className="w-full h-full object-contain [image-rendering:pixelated]"
              draggable={false}
            />
          ) : mode === 'ai' && predSlice ? (
            <>
              {baseImg && (
                <img
                  src={baseImg}
                  alt="Ảnh nền MRI"
                  className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                  draggable={false}
                />
              )}
              <img
                src={predSlice.overlay}
                alt="Dự đoán AI"
                style={{ opacity: overlayOpacity }}
                className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                draggable={false}
              />
            </>
          ) : mode === 'gt' && gtSlice ? (
            <>
              {baseImg && (
                <img
                  src={baseImg}
                  alt="Ảnh nền MRI"
                  className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                  draggable={false}
                />
              )}
              <img
                src={gtSlice.overlay}
                alt="Ground Truth"
                style={{ opacity: overlayOpacity }}
                className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                draggable={false}
              />
            </>
          ) : mode === 'split' && predSlice && gtSlice ? (
            <>
              {baseImg && (
                <img
                  src={baseImg}
                  alt="Ảnh nền MRI"
                  className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                  draggable={false}
                />
              )}
              <img
                src={predSlice.overlay}
                alt="Dự đoán AI"
                style={{
                  opacity: overlayOpacity,
                  clipPath: `inset(0 ${100 - splitPct}% 0 0)`,
                }}
                className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                draggable={false}
              />
              <img
                src={gtSlice.overlay}
                alt="Ground Truth"
                style={{
                  opacity: overlayOpacity,
                  clipPath: `inset(0 0 0 ${splitPct}%)`,
                }}
                className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                draggable={false}
              />
              <div
                className="absolute top-0 bottom-0 w-[1px] bg-text pointer-events-none"
                style={{ left: `${splitPct}%` }}
              />
            </>
          ) : null}
        </div>

        {mode === 'split' && (
          <div className="absolute top-[1rem] left-[1.25rem] right-[1.25rem] flex justify-between pointer-events-none text-label font-medium">
            <span className="px-[0.75rem] py-[0.35rem] rounded-md bg-surface border border-border text-text">
              Trái: Dự đoán AI
            </span>
            <span className="px-[0.75rem] py-[0.35rem] rounded-md bg-surface border border-border text-text">
              Phải: Ground Truth
            </span>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <div className="h-[3.25rem] shrink-0 px-[1.25rem] bg-surface border-t border-border flex items-center justify-between text-label">
        <div className="text-muted flex items-center gap-[1rem]">
          <span>Cuộn để phóng to · Kéo để dịch ảnh · Mũi tên để đổi lát</span>
          {predSlice && (
            <span className="font-mono text-text tabular-nums">
              Scar {predSlice.counts.scar} · Edema {predSlice.counts.edema} · Myo{' '}
              {predSlice.counts.myo} px
            </span>
          )}
        </div>

        {mode === 'split' && (
          <div className="flex items-center gap-[0.625rem]">
            <Columns2 className="w-[1rem] h-[1rem] text-accent" />
            <span className="text-muted">Vách chia</span>
            <input
              type="range"
              min={0}
              max={100}
              value={splitPct}
              onChange={(e) => setSplitPct(Number(e.target.value))}
              className="w-[8rem] cursor-pointer"
              style={{ accentColor: 'var(--accent)' }}
              aria-label="Vị trí vách so sánh"
            />
            <span className="font-mono text-text w-[2.75rem] text-right tabular-nums">
              {splitPct}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
