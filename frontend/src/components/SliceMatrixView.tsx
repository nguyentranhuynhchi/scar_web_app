import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Maximize2, SlidersHorizontal } from 'lucide-react';
import type {
  BaseSequenceKey,
  PatientPreviewResponse,
  PredictionResponse,
} from '../types';

interface SliceMatrixViewProps {
  preview: PatientPreviewResponse | null;
  prediction: PredictionResponse | null;
  isPredicting: boolean;
  isLoadingPreview: boolean;
  baseSequence: BaseSequenceKey;
  onChangeBaseSequence: (seq: BaseSequenceKey) => void;
  overlayOpacity: number;
  onChangeOverlayOpacity: (opacity: number) => void;
  onOpenZoom: (sliceIndex: number) => void;
}

export const SliceMatrixView: React.FC<SliceMatrixViewProps> = ({
  preview,
  prediction,
  isPredicting,
  isLoadingPreview,
  baseSequence,
  onChangeBaseSequence,
  overlayOpacity,
  onChangeOverlayOpacity,
  onOpenZoom,
}) => {
  const [showInputsWithResult, setShowInputsWithResult] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isPredicting) {
      setElapsedSec(0);
      return;
    }
    const start = performance.now();
    const timer = window.setInterval(() => {
      setElapsedSec((performance.now() - start) / 1000);
    }, 100);
    return () => window.clearInterval(timer);
  }, [isPredicting]);

  const slices = prediction?.slices ?? preview?.slices ?? [];
  const hasResult = Boolean(prediction);
  const hasGt = Boolean(prediction?.ground_truth_slices);

  if (isLoadingPreview) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-pacs-sub gap-2">
        <div className="w-6 h-6 border-2 border-pacs-accent border-t-transparent rounded-full animate-spin" />
        <div className="text-xs font-mono">Loading multi-sequence patient volume...</div>
      </div>
    );
  }

  if (!preview && !prediction) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center">
        <div className="max-w-md space-y-2">
          <div className="text-xs font-mono uppercase tracking-widest text-pacs-muted">
            CMR Segmentation Viewport
          </div>
          <h3 className="text-sm font-semibold text-pacs-text">
            Select a patient study from the left sidebar
          </h3>
          <p className="text-xs text-pacs-sub leading-relaxed">
            All short-axis slices across <span className="font-mono text-pacs-text">bSSFP</span>,{' '}
            <span className="font-mono text-pacs-text">LGE</span>, and{' '}
            <span className="font-mono text-pacs-text">T2w</span> will appear in a synchronized
            matrix. Click <strong className="text-pacs-text">Run Patient Test</strong> to segment
            the full 3D cardiac volume.
          </p>
        </div>
      </div>
    );
  }

  const getBaseImg = (z: number): string | null => {
    const s = slices[z];
    if (!s || baseSequence === 'none') return null;
    return s[baseSequence];
  };

  // Determine grid columns
  const showInputs = !hasResult || showInputsWithResult;

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Sub-toolbar for overlay controls & tissue legend */}
      <div className="shrink-0 px-3 py-2 border-b border-pacs-border bg-pacs-panel/60 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Tissue Legend */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-mono text-pacs-muted uppercase">Legend:</span>
          <span className="flex items-center gap-1.5 text-[11px] text-pacs-sub">
            <span className="w-2.5 h-2.5 rounded-sm bg-pacs-myo inline-block" />
            Normal Myo
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-pacs-sub">
            <span className="w-2.5 h-2.5 rounded-sm bg-pacs-edema inline-block" />
            Edema
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-pacs-sub">
            <span className="w-2.5 h-2.5 rounded-sm bg-pacs-scar inline-block" />
            Scar
          </span>
        </div>

        {/* Overlay Controls (shown when prediction result is active) */}
        {hasResult && (
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => setShowInputsWithResult((v) => !v)}
              className="flex items-center gap-1.5 px-2 py-1 rounded bg-pacs-surface border border-pacs-border text-[11px] text-pacs-sub hover:text-pacs-text transition-colors"
            >
              {showInputsWithResult ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>{showInputsWithResult ? 'Hide Raw Inputs' : 'Show 3 Input Cols'}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase font-mono text-pacs-muted">Underlay</span>
              <div className="flex items-center bg-pacs-bg border border-pacs-border rounded p-0.5">
                {(['lge', 'bssfp', 't2w', 'none'] as BaseSequenceKey[]).map((seq) => (
                  <button
                    key={seq}
                    type="button"
                    onClick={() => onChangeBaseSequence(seq)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase transition-colors ${
                      baseSequence === seq
                        ? 'bg-pacs-surface text-pacs-accent'
                        : 'text-pacs-muted hover:text-pacs-sub'
                    }`}
                  >
                    {seq === 'none' ? 'Mask' : seq}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3 h-3 text-pacs-muted" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(overlayOpacity * 100)}
                onChange={(e) => onChangeOverlayOpacity(Number(e.target.value) / 100)}
                className="w-20 accent-sky-500 cursor-pointer"
                aria-label="Overlay opacity"
              />
              <span className="font-mono text-[11px] text-pacs-sub w-8 text-right tabular-nums">
                {Math.round(overlayOpacity * 100)}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Slice Matrix */}
      <div className="flex-1 overflow-y-auto p-3 relative">
        {/* Predicting Banner */}
        {isPredicting && (
          <div className="mb-3 px-3 py-2 rounded bg-pacs-accent/10 border border-pacs-accent/35 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-pacs-accent font-medium">
              <div className="w-3.5 h-3.5 border-2 border-pacs-accent border-t-transparent rounded-full animate-spin" />
              <span>
                Running 3D patient-level inference across {slices.length} short-axis slices...
              </span>
            </div>
            <span className="font-mono text-pacs-accent tabular-nums">
              {elapsedSec.toFixed(1)}s
            </span>
          </div>
        )}

        {/* Column Header Row */}
        <div
          className="grid gap-2.5 mb-2 sticky top-0 z-10 bg-pacs-bg/95 backdrop-blur py-1.5 border-b border-pacs-border"
          style={{
            gridTemplateColumns: hasResult
              ? showInputs
                ? hasGt
                  ? '48px repeat(3, minmax(110px, 1fr)) repeat(2, minmax(150px, 1.35fr))'
                  : '48px repeat(3, minmax(110px, 1fr)) minmax(170px, 1.5fr)'
                : hasGt
                  ? '52px repeat(2, minmax(220px, 340px))'
                  : '52px minmax(260px, 380px)'
              : '52px repeat(3, minmax(160px, 280px))',
          }}
        >
          <div className="text-[10px] font-mono uppercase text-pacs-muted flex items-center justify-center">
            Slice
          </div>
          {showInputs && (
            <>
              <div className="text-[11px] font-mono font-semibold text-pacs-sub text-center">
                bSSFP (C0)
              </div>
              <div className="text-[11px] font-mono font-semibold text-pacs-sub text-center">
                LGE (DE)
              </div>
              <div className="text-[11px] font-mono font-semibold text-pacs-sub text-center">
                T2w (T2)
              </div>
            </>
          )}
          {hasResult && (
            <div className="text-[11px] font-mono font-semibold text-pacs-accent text-center">
              AI Prediction ({prediction?.model_name})
            </div>
          )}
          {hasResult && hasGt && (
            <div className="text-[11px] font-mono font-semibold text-pacs-myo text-center">
              Ground Truth (Canonical)
            </div>
          )}
        </div>

        {/* Slice Rows */}
        <div className="space-y-2.5 pb-6">
          {slices.map((sl, z) => {
            const predSl = prediction?.prediction_slices?.[z];
            const gtSl = prediction?.ground_truth_slices?.[z];
            const baseImg = getBaseImg(z);

            return (
              <div
                key={sl.index}
                className="grid gap-2.5 items-center"
                style={{
                  gridTemplateColumns: hasResult
                    ? showInputs
                      ? hasGt
                        ? '48px repeat(3, minmax(110px, 1fr)) repeat(2, minmax(150px, 1.35fr))'
                        : '48px repeat(3, minmax(110px, 1fr)) minmax(170px, 1.5fr)'
                      : hasGt
                        ? '52px repeat(2, minmax(220px, 340px))'
                        : '52px minmax(260px, 380px)'
                    : '52px repeat(3, minmax(160px, 280px))',
                }}
              >
                {/* Slice Index Badge */}
                <div className="flex flex-col items-center justify-center">
                  <span className="font-mono text-xs font-semibold text-pacs-text tabular-nums">
                    Z{String(z + 1).padStart(2, '0')}
                  </span>
                  <span className="font-mono text-[10px] text-pacs-muted tabular-nums">
                    /{slices.length}
                  </span>
                </div>

                {/* 3 Raw Input Sequences */}
                {showInputs &&
                  (['bssfp', 'lge', 't2w'] as const).map((seqKey) => (
                    <button
                      key={seqKey}
                      type="button"
                      onClick={() => onOpenZoom(z)}
                      className="group relative aspect-square bg-black rounded border border-pacs-border hover:border-pacs-accent/60 overflow-hidden transition-colors"
                      title={`Click to zoom Slice Z${z + 1}`}
                    >
                      <img
                        src={sl[seqKey]}
                        alt={`${seqKey} slice ${z + 1}`}
                        className="w-full h-full object-contain [image-rendering:pixelated]"
                        draggable={false}
                      />
                      {isPredicting && (
                        <div className="absolute inset-0 pointer-events-none overflow-hidden">
                          <div className="w-full h-6 bg-gradient-to-b from-transparent via-sky-400/25 to-transparent pacs-scanline" />
                        </div>
                      )}
                      <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded bg-black/70 text-pacs-text">
                        <Maximize2 className="w-3 h-3" />
                      </div>
                    </button>
                  ))}

                {/* AI Prediction Column */}
                {hasResult && predSl && (
                  <button
                    type="button"
                    onClick={() => onOpenZoom(z)}
                    className="group relative aspect-square bg-black rounded border border-pacs-accent/40 hover:border-pacs-accent overflow-hidden transition-colors"
                    title={`Click to zoom & split-compare Slice Z${z + 1}`}
                  >
                    {baseImg && (
                      <img
                        src={baseImg}
                        alt={`Base ${baseSequence} slice ${z + 1}`}
                        className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                        draggable={false}
                      />
                    )}
                    <img
                      src={predSl.overlay}
                      alt={`AI prediction slice ${z + 1}`}
                      style={{ opacity: overlayOpacity }}
                      className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                      draggable={false}
                    />
                    <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between text-[10px] font-mono bg-black/75 px-1.5 py-0.5 rounded text-pacs-sub tabular-nums">
                      <span className="text-pacs-scar">S:{predSl.counts.scar}</span>
                      <span className="text-pacs-edema">E:{predSl.counts.edema}</span>
                      <span className="text-pacs-myo">M:{predSl.counts.myo}</span>
                    </div>
                    <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded bg-black/75 text-pacs-text">
                      <Maximize2 className="w-3 h-3" />
                    </div>
                  </button>
                )}

                {/* Ground Truth Column */}
                {hasResult && hasGt && gtSl && (
                  <button
                    type="button"
                    onClick={() => onOpenZoom(z)}
                    className="group relative aspect-square bg-black rounded border border-pacs-myo/35 hover:border-pacs-myo overflow-hidden transition-colors"
                    title={`Click to zoom & split-compare Slice Z${z + 1}`}
                  >
                    {baseImg && (
                      <img
                        src={baseImg}
                        alt={`Base ${baseSequence} slice ${z + 1}`}
                        className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                        draggable={false}
                      />
                    )}
                    <img
                      src={gtSl.overlay}
                      alt={`Ground truth slice ${z + 1}`}
                      style={{ opacity: overlayOpacity }}
                      className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                      draggable={false}
                    />
                    <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between text-[10px] font-mono bg-black/75 px-1.5 py-0.5 rounded text-pacs-sub tabular-nums">
                      <span className="text-pacs-scar">S:{gtSl.counts.scar}</span>
                      <span className="text-pacs-edema">E:{gtSl.counts.edema}</span>
                      <span className="text-pacs-myo">M:{gtSl.counts.myo}</span>
                    </div>
                    <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded bg-black/75 text-pacs-text">
                      <Maximize2 className="w-3 h-3" />
                    </div>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
