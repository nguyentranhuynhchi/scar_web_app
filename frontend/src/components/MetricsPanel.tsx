import React from 'react';
import type { PredictionResponse, PrimaryMetricCard } from '../types';

interface MetricsPanelProps {
  prediction: PredictionResponse | null;
}

function fmtDice(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  return `${(val * 100).toFixed(2)}%`;
}

function fmtHd95(val: number | null | undefined, unit: string): string {
  if (val === null || val === undefined) return '—';
  return `${val.toFixed(2)} ${unit === 'mm' ? 'mm' : 'vx'}`;
}

const SCORECARD_ROWS: Array<{
  key: 'scar' | 'edema_inclusive' | 'myocardial_ring' | 'avg_pathology';
  label: string;
}> = [
  { key: 'scar', label: 'Scar' },
  { key: 'edema_inclusive', label: 'Edema Incl.' },
  { key: 'myocardial_ring', label: 'Myocardium' },
  { key: 'avg_pathology', label: 'Avg. Path.' },
];

export const MetricsPanel: React.FC<MetricsPanelProps> = ({ prediction }) => {
  if (!prediction) {
    return (
      <aside className="w-[20rem] shrink-0 bg-surface border-l border-border p-[1.25rem] flex items-center justify-center text-center">
        <p className="text-body text-muted">
          Chạy phân đoạn để xem chỉ số Dice và HD95 3D.
        </p>
      </aside>
    );
  }

  const metrics = prediction.metrics;
  const stats = prediction.prediction_stats;

  return (
    <aside className="w-[20rem] shrink-0 bg-surface border-l border-border flex flex-col h-full overflow-y-auto">
      {/* Header */}
      <div className="p-[1.25rem] border-b border-border space-y-[0.25rem]">
        <h2 className="text-panel font-semibold text-text">Chỉ số đánh giá 3D</h2>
        <div className="font-mono text-label text-muted tabular-nums">
          {prediction.patient_id} · {prediction.num_slices} lát
        </div>
      </div>

      {/* Scorecard: 1 clean row per class (Name | Dice 26-30px | HD95) */}
      <div className="p-[1.25rem] border-b border-border">
        {metrics ? (
          <div className="divide-y divide-border">
            <div className="grid grid-cols-[1fr_auto_auto] gap-[0.625rem] pb-[0.5rem] text-label text-muted">
              <span>Lớp</span>
              <span className="text-right">Dice</span>
              <span className="text-right w-[4.5rem]">HD95</span>
            </div>
            {SCORECARD_ROWS.map((row) => {
              const card: PrimaryMetricCard = metrics.primary[row.key];
              return (
                <div
                  key={row.key}
                  className="grid grid-cols-[1fr_auto_auto] gap-[0.625rem] items-baseline py-[0.75rem]"
                >
                  <span className="text-body font-medium text-text truncate">{row.label}</span>
                  <span className="font-mono text-[1.45rem] leading-tight font-semibold text-text tabular-nums text-right">
                    {fmtDice(card.dice)}
                  </span>
                  <span className="font-mono text-label text-muted tabular-nums text-right w-[4.5rem]">
                    {fmtHd95(card.hd95, card.unit)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-body text-muted">
            Ca bệnh không có nhãn chuẩn Ground Truth để tính Dice và HD95.
          </p>
        )}
      </div>

      {/* Tissue Quantification */}
      <div className="p-[1.25rem] border-b border-border space-y-[0.75rem]">
        <h3 className="text-panel font-semibold text-text">Tỷ lệ mô dự đoán</h3>
        <div className="grid grid-cols-2 gap-[0.75rem]">
          <div className="p-[0.75rem] rounded-md bg-bg border border-border">
            <div className="text-label text-muted">Scar / Myo</div>
            <div className="font-mono text-[1.45rem] leading-tight font-semibold text-text tabular-nums mt-[0.2rem]">
              {stats.scar_burden_pct.toFixed(1)}%
            </div>
          </div>
          <div className="p-[0.75rem] rounded-md bg-bg border border-border">
            <div className="text-label text-muted">Edema + Scar</div>
            <div className="font-mono text-[1.45rem] leading-tight font-semibold text-text tabular-nums mt-[0.2rem]">
              {stats.edema_inclusive_burden_pct.toFixed(1)}%
            </div>
          </div>
        </div>

        <div className="space-y-[0.4rem] text-label tabular-nums">
          <div className="flex justify-between gap-[0.5rem]">
            <span className="text-muted">Normal Myo</span>
            <span className="font-mono text-text">
              {stats.voxel_counts.normal_myocardium.toLocaleString()} vx
              {stats.volumes_ml ? ` (${stats.volumes_ml.normal_myocardium} mL)` : ''}
            </span>
          </div>
          <div className="flex justify-between gap-[0.5rem]">
            <span className="text-muted">Edema</span>
            <span className="font-mono text-text">
              {stats.voxel_counts.edema.toLocaleString()} vx
              {stats.volumes_ml ? ` (${stats.volumes_ml.edema} mL)` : ''}
            </span>
          </div>
          <div className="flex justify-between gap-[0.5rem]">
            <span className="text-muted">Scar</span>
            <span className="font-mono text-text">
              {stats.voxel_counts.scar.toLocaleString()} vx
              {stats.volumes_ml ? ` (${stats.volumes_ml.scar} mL)` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Run Provenance */}
      <div className="p-[1.25rem] space-y-[0.45rem] text-label">
        <div className="flex items-center justify-between gap-[0.75rem]">
          <span className="text-muted">Mô hình</span>
          <span className="text-text font-medium truncate">{prediction.model_name}</span>
        </div>
        <div className="flex items-center justify-between gap-[0.75rem]">
          <span className="text-muted">Weights</span>
          <span
            className="font-mono text-text truncate max-w-[11rem]"
            title={prediction.checkpoint_name}
          >
            {prediction.checkpoint_name}
          </span>
        </div>
        <div className="flex items-center justify-between gap-[0.75rem]">
          <span className="text-muted">Thời gian</span>
          <span className="font-mono text-text tabular-nums">
            {(prediction.inference_ms / 1000).toFixed(2)}s
          </span>
        </div>
      </div>
    </aside>
  );
};
