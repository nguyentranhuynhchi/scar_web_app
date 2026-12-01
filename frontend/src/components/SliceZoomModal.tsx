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

  const baseImg =
    baseSequence === 'none' ? null : currentSlice[baseSequence];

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
    ...(hasPred && hasGt ? [{ id: 'split' as const, label: 'Split (AI | GT)' }] : []),
    ...(hasPred ? [{ id: 'ai' as const, label: 'AI Pred' }] : []),
    ...(hasGt ? [{ id: 'gt' as const, label: 'Ground Truth' }] : []),
    { id: 'bssfp', label: 'bSSFP' },
    { id: 'lge', label: 'LGE' },
    { id: 't2w', label: 'T2w' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col">
      {/* Top Modal Bar */}
      <div className="h-12 shrink-0 px-4 bg-pacs-panel border-b border-pacs-border flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-semibold text-pacs-text">
            Slice Z{String(sliceIndex + 1).padStart(2, '0')} / {slices.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={sliceIndex <= 0}
              onClick={() => onChangeSlice(sliceIndex - 1)}
              className="p-1 rounded bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={sliceIndex >= slices.length - 1}
              onClick={() => onChangeSlice(sliceIndex + 1)}
              className="p-1 rounded bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center bg-pacs-bg border border-pacs-border rounded p-0.5">
            {availableModes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                  mode === m.id
                    ? 'bg-pacs-accent/15 text-pacs-accent border border-pacs-accent/40'
                    : 'text-pacs-sub hover:text-pacs-text border border-transparent'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))))}
            className="p-1.5 rounded bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-xs text-pacs-text w-12 text-center tabular-nums">
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(6, Number((z + 0.5).toFixed(2))))}
            className="p-1.5 rounded bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1.5 rounded bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text"
            title="Reset Zoom & Pan"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-2 p-1.5 rounded bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Interactive Zoom/Pan Canvas */}
      <div
        className="flex-1 overflow-hidden flex items-center justify-center relative cursor-grab active:cursor-grabbing select-none"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div
          className="relative w-[340px] h-[340px] bg-black border border-pacs-borderStrong shadow-2xl"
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
                  alt="Base MRI"
                  className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                  draggable={false}
                />
              )}
              <img
                src={predSlice.overlay}
                alt="AI Prediction"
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
                  alt="Base MRI"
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
                  alt="Base MRI"
                  className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                  draggable={false}
                />
              )}
              {/* Left side: AI Prediction */}
              <img
                src={predSlice.overlay}
                alt="AI Prediction"
                style={{
                  opacity: overlayOpacity,
                  clipPath: `inset(0 ${100 - splitPct}% 0 0)`,
                }}
                className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                draggable={false}
              />
              {/* Right side: Ground Truth */}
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
              {/* Split Curtain Line */}
              <div
                className="absolute top-0 bottom-0 w-[1px] bg-white/90 pointer-events-none"
                style={{ left: `${splitPct}%` }}
              />
            </>
          ) : null}
        </div>

        {/* Split Labels */}
        {mode === 'split' && (
          <div className="absolute top-4 left-4 right-4 flex justify-between pointer-events-none text-xs font-mono">
            <span className="px-2 py-1 rounded bg-pacs-panel/90 border border-pacs-accent/40 text-pacs-accent">
              LEFT: AI Prediction
            </span>
            <span className="px-2 py-1 rounded bg-pacs-panel/90 border border-pacs-myo/40 text-pacs-myo">
              RIGHT: Ground Truth
            </span>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <div className="h-12 shrink-0 px-4 bg-pacs-panel border-t border-pacs-border flex items-center justify-between text-xs">
        <div className="font-mono text-pacs-sub flex items-center gap-4 tabular-nums">
          <span>Scroll to zoom (1×–6×) · Drag to pan · Arrow keys to switch slices</span>
          {predSlice && (
            <span>
              AI px — <span className="text-pacs-scar">Scar:{predSlice.counts.scar}</span>{' '}
              <span className="text-pacs-edema">Edema:{predSlice.counts.edema}</span>{' '}
              <span className="text-pacs-myo">Myo:{predSlice.counts.myo}</span>
            </span>
          )}
        </div>

        {mode === 'split' && (
          <div className="flex items-center gap-2">
            <Columns2 className="w-3.5 h-3.5 text-pacs-accent" />
            <span className="font-mono text-[11px] text-pacs-sub">Curtain</span>
            <input
              type="range"
              min={0}
              max={100}
              value={splitPct}
              onChange={(e) => setSplitPct(Number(e.target.value))}
              className="w-36 accent-sky-500 cursor-pointer"
            />
            <span className="font-mono text-[11px] text-pacs-text w-8 text-right tabular-nums">
              {splitPct}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
