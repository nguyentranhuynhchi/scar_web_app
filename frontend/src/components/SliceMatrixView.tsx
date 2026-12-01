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
      <div className="h-full flex flex-col items-center justify-center text-muted gap-[0.75rem]">
        <div className="w-[1.5rem] h-[1.5rem] border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <span className="text-body">Đang tải các lát cắt MRI...</span>
      </div>
    );
  }

  if (!preview && !prediction) {
    return (
      <div className="h-full flex items-center justify-center p-[2rem] text-center">
        <p className="text-body text-muted">
          Chọn một ca bệnh ở cột trái để xem 3 chuỗi ảnh MRI và chạy phân đoạn.
        </p>
      </div>
    );
  }

  const getBaseImg = (z: number): string | null => {
    const s = slices[z];
    if (!s || baseSequence === 'none') return null;
    return s[baseSequence];
  };

  const showInputs = !hasResult || showInputsWithResult;

  const gridTemplate = hasResult
    ? showInputs
      ? hasGt
        ? '3rem repeat(3, minmax(0, 1fr)) repeat(2, minmax(0, 1.25fr))'
        : '3rem repeat(3, minmax(0, 1fr)) minmax(0, 1.35fr)'
      : hasGt
        ? '3rem repeat(2, minmax(0, 1fr))'
        : '3rem minmax(0, 22rem)'
    : '3rem repeat(3, minmax(0, 1fr))';

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* Sub-toolbar: Medical Legend (color + shape for colorblind distinction) & Overlay Controls */}
      <div className="shrink-0 px-[1.25rem] py-[0.625rem] border-b border-border bg-surface flex flex-wrap items-center justify-between gap-[0.75rem]">
        <div className="flex items-center gap-[1rem] flex-wrap">
          <span className="flex items-center gap-[0.4rem] text-label text-text">
            <svg className="w-[0.75rem] h-[0.75rem] shrink-0" viewBox="0 0 12 12" aria-hidden="true">
              <circle cx="6" cy="6" r="5" fill="var(--myo)" />
            </svg>
            Normal Myo
          </span>
          <span className="flex items-center gap-[0.4rem] text-label text-text">
            <svg className="w-[0.75rem] h-[0.75rem] shrink-0" viewBox="0 0 12 12" aria-hidden="true">
              <polygon points="6,1 11,11 1,11" fill="var(--edema)" />
            </svg>
            Edema
          </span>
          <span className="flex items-center gap-[0.4rem] text-label text-text">
            <svg className="w-[0.75rem] h-[0.75rem] shrink-0" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="1.5" y="1.5" width="9" height="9" fill="var(--scar)" />
            </svg>
            Scar
          </span>
        </div>

        {hasResult && (
          <div className="flex items-center gap-[0.75rem] flex-wrap">
            <button
              type="button"
              onClick={() => setShowInputsWithResult((v) => !v)}
              className="h-[2.222rem] px-[0.75rem] rounded-md bg-surface-2 border border-border text-label font-medium text-text hover:border-muted flex items-center gap-[0.375rem] transition-colors"
            >
              {showInputsWithResult ? (
                <EyeOff className="w-[0.95rem] h-[0.95rem] text-muted" />
              ) : (
                <Eye className="w-[0.95rem] h-[0.95rem] text-muted" />
              )}
              <span>{showInputsWithResult ? 'Ẩn ảnh gốc' : 'Hiện 3 chuỗi gốc'}</span>
            </button>

            <div className="flex items-center bg-bg border border-border rounded-md p-[0.2rem]">
              {(['lge', 'bssfp', 't2w', 'none'] as BaseSequenceKey[]).map((seq) => (
                <button
                  key={seq}
                  type="button"
                  onClick={() => onChangeBaseSequence(seq)}
                  className={`h-[1.95rem] px-[0.625rem] rounded text-label font-medium border transition-colors ${
                    baseSequence === seq
                      ? 'bg-surface-2 text-text border-accent'
                      : 'bg-transparent text-muted border-transparent hover:text-text'
                  }`}
                >
                  {seq === 'none'
                    ? 'Mask'
                    : seq === 'bssfp'
                      ? 'bSSFP'
                      : seq === 'lge'
                        ? 'LGE'
                        : 'T2w'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-[0.5rem]">
              <SlidersHorizontal className="w-[0.95rem] h-[0.95rem] text-muted shrink-0" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(overlayOpacity * 100)}
                onChange={(e) => onChangeOverlayOpacity(Number(e.target.value) / 100)}
                className="w-[5rem] cursor-pointer"
                style={{ accentColor: 'var(--accent)' }}
                aria-label="Độ mờ lớp phủ"
              />
              <span className="font-mono text-label text-muted w-[2.75rem] text-right tabular-nums">
                {Math.round(overlayOpacity * 100)}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Slice Matrix */}
      <div className="flex-1 overflow-y-auto px-[1.25rem] pb-[1.5rem] pt-0 relative">
        {isPredicting && (
          <div className="mt-[0.75rem] mb-[0.5rem] px-[1rem] py-[0.75rem] rounded-md bg-surface-2 border border-accent flex items-center justify-between text-body">
            <div className="flex items-center gap-[0.625rem] text-text font-medium">
              <div className="w-[1rem] h-[1rem] border-2 border-accent border-t-transparent rounded-full animate-spin shrink-0" />
              <span>Đang phân đoạn {slices.length} lát cắt...</span>
            </div>
            <span className="font-mono text-body text-text tabular-nums">
              {elapsedSec.toFixed(1)}s
            </span>
          </div>
        )}

        {/* Column Header Row (flush at top: 0 so scrolled slices never peek above) */}
        <div
          className="grid gap-[0.75rem] mb-[0.75rem] sticky top-0 z-10 bg-bg pt-[0.75rem] pb-[0.5rem] border-b border-border"
          style={{ gridTemplateColumns: gridTemplate }}
        >
          <div className="text-label font-medium text-muted flex items-center justify-center">
            Lát
          </div>
          {showInputs && (
            <>
              <div className="text-label font-semibold text-text text-center">bSSFP</div>
              <div className="text-label font-semibold text-text text-center">LGE</div>
              <div className="text-label font-semibold text-text text-center">T2w</div>
            </>
          )}
          {hasResult && (
            <div className="text-label font-semibold text-text text-center">
              Dự đoán AI ({prediction?.model_name})
            </div>
          )}
          {hasResult && hasGt && (
            <div className="text-label font-semibold text-text text-center">Ground Truth</div>
          )}
        </div>

        {/* Slice Rows */}
        <div className="space-y-[0.75rem] pb-[1.5rem]">
          {slices.map((sl, z) => {
            const predSl = prediction?.prediction_slices?.[z];
            const gtSl = prediction?.ground_truth_slices?.[z];
            const baseImg = getBaseImg(z);

            return (
              <div
                key={sl.index}
                className="grid gap-[0.75rem] items-center"
                style={{ gridTemplateColumns: gridTemplate }}
              >
                <div className="text-center font-mono text-label font-medium text-muted tabular-nums">
                  Z{String(z + 1).padStart(2, '0')}
                </div>

                {showInputs &&
                  (['bssfp', 'lge', 't2w'] as const).map((seqKey) => (
                    <button
                      key={seqKey}
                      type="button"
                      onClick={() => onOpenZoom(z)}
                      className="group relative aspect-square bg-cmr-bg rounded-md border border-border hover:border-accent overflow-hidden transition-colors"
                      title={`Phóng to lát Z${z + 1}`}
                    >
                      <img
                        src={sl[seqKey]}
                        alt={`${seqKey} lát ${z + 1}`}
                        className="w-full h-full object-contain [image-rendering:pixelated]"
                        draggable={false}
                      />
                      {isPredicting && (
                        <div className="absolute inset-0 pointer-events-none overflow-hidden">
                          <div className="w-full h-[1.25rem] cmr-scanline" />
                        </div>
                      )}
                      <div className="absolute top-[0.5rem] right-[0.5rem] opacity-0 group-hover:opacity-100 transition-opacity p-[0.35rem] rounded bg-surface/90 border border-border text-text">
                        <Maximize2 className="w-[0.9rem] h-[0.9rem]" />
                      </div>
                    </button>
                  ))}

                {hasResult && predSl && (
                  <button
                    type="button"
                    onClick={() => onOpenZoom(z)}
                    className="group relative aspect-square bg-cmr-bg rounded-md border border-border hover:border-accent overflow-hidden transition-colors"
                    title={`Phóng to và so sánh lát Z${z + 1}`}
                  >
                    {baseImg && (
                      <img
                        src={baseImg}
                        alt={`Ảnh nền lát ${z + 1}`}
                        className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                        draggable={false}
                      />
                    )}
                    <img
                      src={predSl.overlay}
                      alt={`Dự đoán AI lát ${z + 1}`}
                      style={{ opacity: overlayOpacity }}
                      className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                      draggable={false}
                    />
                    <div className="absolute top-[0.5rem] right-[0.5rem] opacity-0 group-hover:opacity-100 transition-opacity p-[0.35rem] rounded bg-surface/90 border border-border text-text">
                      <Maximize2 className="w-[0.9rem] h-[0.9rem]" />
                    </div>
                  </button>
                )}

                {hasResult && hasGt && gtSl && (
                  <button
                    type="button"
                    onClick={() => onOpenZoom(z)}
                    className="group relative aspect-square bg-cmr-bg rounded-md border border-border hover:border-accent overflow-hidden transition-colors"
                    title={`Phóng to và so sánh lát Z${z + 1}`}
                  >
                    {baseImg && (
                      <img
                        src={baseImg}
                        alt={`Ảnh nền lát ${z + 1}`}
                        className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                        draggable={false}
                      />
                    )}
                    <img
                      src={gtSl.overlay}
                      alt={`Ground Truth lát ${z + 1}`}
                      style={{ opacity: overlayOpacity }}
                      className="absolute inset-0 w-full h-full object-contain [image-rendering:pixelated]"
                      draggable={false}
                    />
                    <div className="absolute top-[0.5rem] right-[0.5rem] opacity-0 group-hover:opacity-100 transition-opacity p-[0.35rem] rounded bg-surface/90 border border-border text-text">
                      <Maximize2 className="w-[0.9rem] h-[0.9rem]" />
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
