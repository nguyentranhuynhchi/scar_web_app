import React from 'react';
import { Clock, Cpu, Database, ShieldCheck } from 'lucide-react';
import type { PredictionResponse, PrimaryMetricCard } from '../types';

interface MetricsPanelProps {
  prediction: PredictionResponse | null;
}

function fmtDice(val: number | null | undefined): string {
  if (val === null || val === undefined) return 'N/A';
  return `${(val * 100).toFixed(2)}%`;
}

function fmtHd95(val: number | null | undefined, unit: string): string {
  if (val === null || val === undefined) return 'N/A';
  return `${val.toFixed(2)} ${unit === 'mm' ? 'mm' : 'vx'}`;
}

const CARD_META: Array<{
  key: 'scar' | 'edema_inclusive' | 'myocardial_ring' | 'avg_pathology';
  dotClass: string;
  barClass: string;
  subtitle: string;
}> = [
  {
    key: 'scar',
    dotClass: 'bg-pacs-scar',
    barClass: 'bg-pacs-scar',
    subtitle: 'Class [3]',
  },
  {
    key: 'edema_inclusive',
    dotClass: 'bg-pacs-edema',
    barClass: 'bg-pacs-edema',
    subtitle: 'Class [2 ∪ 3]',
  },
  {
    key: 'myocardial_ring',
    dotClass: 'bg-pacs-myo',
    barClass: 'bg-pacs-myo',
    subtitle: 'Class [1 ∪ 2 ∪ 3]',
  },
  {
    key: 'avg_pathology',
    dotClass: 'bg-pacs-accent',
    barClass: 'bg-pacs-accent',
    subtitle: 'Mean (Scar, Edema Incl.)',
  },
];

export const MetricsPanel: React.FC<MetricsPanelProps> = ({ prediction }) => {
  if (!prediction) {
    return (
      <aside className="w-[300px] shrink-0 bg-pacs-panel border-l border-pacs-border p-4 flex flex-col justify-center text-center">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-pacs-muted">
            Quantitative Evaluation
          </div>
          <p className="text-xs text-pacs-sub leading-relaxed">
            Run patient inference to compute 3D SCAR metrics (Scar, Edema Inclusive, Myocardium,
            Avg. Pathology — Dice &amp; HD95) and tissue burden.
          </p>
        </div>
      </aside>
    );
  }

  const metrics = prediction.metrics;
  const stats = prediction.prediction_stats;

  return (
    <aside className="w-[310px] shrink-0 bg-pacs-panel border-l border-pacs-border flex flex-col h-full overflow-y-auto">
      {/* Header */}
      <div className="p-3 border-b border-pacs-border">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-pacs-text">
            3D Clinical Scorecard
          </span>
          <span className="px-1.5 py-0.5 rounded bg-pacs-surface border border-pacs-border font-mono text-[10px] text-pacs-accent">
            {prediction.distance_unit === 'mm' ? 'HD95: mm' : 'HD95: voxel'}
          </span>
        </div>
        <div className="mt-1 text-[11px] font-mono text-pacs-muted">
          Patient {prediction.patient_id} · {prediction.num_slices} slices
        </div>
      </div>

      {/* 4 Primary SCAR Metric Cards */}
      <div className="p-3 space-y-2 border-b border-pacs-border">
        {metrics ? (
          CARD_META.map((cfg) => {
            const card: PrimaryMetricCard = metrics.primary[cfg.key];
            const pct = card.dice !== null ? Math.max(0, Math.min(100, card.dice * 100)) : 0;
            return (
              <div
                key={cfg.key}
                className="p-2.5 rounded bg-pacs-bg border border-pacs-border space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${cfg.dotClass}`} />
                    <span className="text-xs font-semibold text-pacs-text">{card.label}</span>
                  </div>
                  <span className="text-[10px] font-mono text-pacs-muted">{cfg.subtitle}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <div>
                    <div className="text-[10px] uppercase text-pacs-muted font-mono">3D Dice</div>
                    <div className="text-base font-mono font-semibold text-pacs-text tabular-nums">
                      {fmtDice(card.dice)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase text-pacs-muted font-mono">HD95</div>
                    <div className="text-base font-mono font-semibold text-pacs-sub tabular-nums">
                      {fmtHd95(card.hd95, card.unit)}
                    </div>
                  </div>
                </div>

                <div className="h-1 w-full bg-pacs-surface rounded-full overflow-hidden">
                  <div
                    className={`h-full ${cfg.barClass} transition-all duration-300`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })
        ) : (
          <div className="p-3 rounded bg-pacs-bg border border-pacs-border text-xs text-pacs-sub space-y-1">
            <div className="font-medium text-pacs-text">Ground Truth Not Present</div>
            <p className="text-[11px] text-pacs-muted leading-relaxed">
              This patient study has no reference label mask. AI prediction overlays, tissue
              burden, and 3D Virtual Heart reconstruction are available.
            </p>
          </div>
        )}
      </div>

      {/* Tissue Quantification */}
      <div className="p-3 border-b border-pacs-border space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-pacs-sub">
          Predicted Tissue Burden
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2 rounded bg-pacs-bg border border-pacs-border">
            <div className="text-[10px] font-mono text-pacs-muted uppercase">Scar / Myo</div>
            <div className="text-sm font-mono font-semibold text-pacs-scar tabular-nums">
              {stats.scar_burden_pct.toFixed(1)}%
            </div>
          </div>
          <div className="p-2 rounded bg-pacs-bg border border-pacs-border">
            <div className="text-[10px] font-mono text-pacs-muted uppercase">Edema+Scar</div>
            <div className="text-sm font-mono font-semibold text-pacs-edema tabular-nums">
              {stats.edema_inclusive_burden_pct.toFixed(1)}%
            </div>
          </div>
        </div>

        <div className="text-[11px] font-mono space-y-1 pt-1 tabular-nums">
          <div className="flex justify-between text-pacs-sub">
            <span className="text-pacs-myo">Normal Myo</span>
            <span>
              {stats.voxel_counts.normal_myocardium.toLocaleString()} vx
              {stats.volumes_ml ? ` (${stats.volumes_ml.normal_myocardium} mL)` : ''}
            </span>
          </div>
          <div className="flex justify-between text-pacs-sub">
            <span className="text-pacs-edema">Edema (Excl.)</span>
            <span>
              {stats.voxel_counts.edema.toLocaleString()} vx
              {stats.volumes_ml ? ` (${stats.volumes_ml.edema} mL)` : ''}
            </span>
          </div>
          <div className="flex justify-between text-pacs-sub">
            <span className="text-pacs-scar">Scar</span>
            <span>
              {stats.voxel_counts.scar.toLocaleString()} vx
              {stats.volumes_ml ? ` (${stats.volumes_ml.scar} mL)` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Provenance Footer */}
      <div className="p-3 space-y-1.5 text-[11px] font-mono text-pacs-muted">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Model
          </span>
          <span className="text-pacs-sub truncate">{prediction.model_name}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1">
            <Database className="w-3 h-3" /> Weights
          </span>
          <span className="text-pacs-sub truncate max-w-[170px]" title={prediction.checkpoint_name}>
            {prediction.checkpoint_name}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" /> Latency
          </span>
          <span className="text-pacs-sub tabular-nums">
            {(prediction.inference_ms / 1000).toFixed(2)}s ({prediction.inference_ms.toFixed(0)} ms)
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1">
            <Cpu className="w-3 h-3" /> Device
          </span>
          <span className="text-pacs-sub uppercase">{prediction.device}</span>
        </div>
        {metrics && (
          <div className="pt-1 text-[10px] text-pacs-muted/80 truncate" title={metrics.protocol_id}>
            Protocol: {metrics.protocol_id}
          </div>
        )}
      </div>
    </aside>
  );
};
