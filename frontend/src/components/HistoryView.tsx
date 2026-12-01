import React, { useMemo, useState } from 'react';
import { Clock, ExternalLink, Search, Trash2 } from 'lucide-react';
import type { DatasetId, HistorySummaryItem } from '../types';

interface HistoryViewProps {
  items: HistorySummaryItem[];
  onLoadRun: (runId: string) => void;
  onDeleteRun: (runId: string) => void;
  loadingRunId: string | null;
}

function fmtDice(val: number | null): string {
  if (val === null || val === undefined) return '—';
  return `${(val * 100).toFixed(2)}%`;
}

function fmtHd(val: number | null, unit: string): string {
  if (val === null || val === undefined) return '—';
  return `${val.toFixed(2)} ${unit === 'mm' ? 'mm' : 'vx'}`;
}

function fmtTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('vi-VN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  items,
  onLoadRun,
  onDeleteRun,
  loadingRunId,
}) => {
  const [filterDs, setFilterDs] = useState<'all' | DatasetId>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filterDs !== 'all' && item.dataset_id !== filterDs) return false;
      if (!q) return true;
      return (
        item.patient_id.toLowerCase().includes(q) ||
        item.model_name.toLowerCase().includes(q) ||
        item.checkpoint_name.toLowerCase().includes(q)
      );
    });
  }, [items, filterDs, query]);

  return (
    <div className="h-full flex flex-col bg-pacs-bg overflow-hidden">
      {/* Toolbar */}
      <div className="shrink-0 px-5 py-3 bg-pacs-panel border-b border-pacs-border flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-pacs-text">Patient Evaluation History</h2>
          <p className="text-[11px] text-pacs-muted">
            Click any recorded run to reopen its full 2D slice overlays, 3D Virtual Heart, and SCAR
            metrics.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center bg-pacs-bg border border-pacs-border rounded p-0.5 text-xs">
            {(['all', 'myops380', 'myopspp'] as const).map((ds) => (
              <button
                key={ds}
                type="button"
                onClick={() => setFilterDs(ds)}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  filterDs === ds
                    ? 'bg-pacs-surface text-pacs-accent'
                    : 'text-pacs-sub hover:text-pacs-text'
                }`}
              >
                {ds === 'all' ? 'All Cohorts' : ds === 'myops380' ? 'MyoPS380' : 'MyoPS++'}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-pacs-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patient or model..."
              className="w-56 pl-8 pr-2.5 py-1.5 rounded bg-pacs-bg border border-pacs-border text-xs text-pacs-text placeholder:text-pacs-muted focus:outline-none focus:border-pacs-accent"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto p-5">
        {filtered.length === 0 ? (
          <div className="h-64 rounded border border-dashed border-pacs-borderStrong flex flex-col items-center justify-center text-center p-6">
            <Clock className="w-7 h-7 text-pacs-muted mb-2" />
            <div className="text-xs font-semibold text-pacs-text">No evaluation runs recorded</div>
            <p className="text-[11px] text-pacs-muted mt-1 max-w-sm">
              Every patient test run in the Workstation is automatically saved here with timestamp,
              model provenance, and all 4 SCAR 3D metrics.
            </p>
          </div>
        ) : (
          <div className="rounded border border-pacs-border overflow-hidden bg-pacs-panel">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-pacs-surface/80 border-b border-pacs-border text-[10px] font-mono uppercase text-pacs-muted">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Cohort</th>
                  <th className="py-2.5 px-3">Patient</th>
                  <th className="py-2.5 px-3">Model / Weights</th>
                  <th className="py-2.5 px-3 text-right">Scar (Dice / HD95)</th>
                  <th className="py-2.5 px-3 text-right">Edema Incl.</th>
                  <th className="py-2.5 px-3 text-right">Myocardium</th>
                  <th className="py-2.5 px-3 text-right">Avg. Pathology</th>
                  <th className="py-2.5 px-3 text-right">Latency</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pacs-border font-mono tabular-nums">
                {filtered.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onLoadRun(row.id)}
                    className="hover:bg-pacs-surface/60 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 text-[11px] text-pacs-sub whitespace-nowrap">
                      {fmtTime(row.created_at)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          row.dataset_id === 'myopspp'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-teal-500/15 text-teal-300'
                        }`}
                      >
                        {row.dataset_id === 'myopspp' ? 'MyoPS++' : 'MyoPS380'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-pacs-text font-semibold">
                      {row.patient_id}
                      <span className="ml-1.5 text-[10px] text-pacs-muted font-normal">
                        ({row.num_slices}sl)
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-pacs-text font-sans font-medium text-xs">
                        {row.model_name}
                      </div>
                      <div
                        className="text-[10px] text-pacs-muted truncate max-w-[180px]"
                        title={row.checkpoint_name}
                      >
                        {row.checkpoint_name}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="text-pacs-scar font-semibold">{fmtDice(row.scar_dice)}</div>
                      <div className="text-[10px] text-pacs-muted">
                        {fmtHd(row.scar_hd95, row.distance_unit)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="text-pacs-edema font-semibold">
                        {fmtDice(row.edema_incl_dice)}
                      </div>
                      <div className="text-[10px] text-pacs-muted">
                        {fmtHd(row.edema_incl_hd95, row.distance_unit)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="text-pacs-myo font-semibold">{fmtDice(row.myo_dice)}</div>
                      <div className="text-[10px] text-pacs-muted">
                        {fmtHd(row.myo_hd95, row.distance_unit)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="text-pacs-accent font-semibold">
                        {fmtDice(row.avg_path_dice)}
                      </div>
                      <div className="text-[10px] text-pacs-muted">
                        {fmtHd(row.avg_path_hd95, row.distance_unit)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-[11px] text-pacs-sub">
                      {(row.inference_ms / 1000).toFixed(2)}s
                    </td>
                    <td
                      className="py-2.5 px-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onLoadRun(row.id)}
                          disabled={loadingRunId === row.id}
                          className="p-1.5 rounded bg-pacs-surface border border-pacs-border text-pacs-accent hover:bg-pacs-hover"
                          title="Open run in Workstation"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRun(row.id)}
                          className="p-1.5 rounded bg-pacs-surface border border-pacs-border text-pacs-muted hover:text-red-400 hover:border-red-500/40"
                          title="Delete history entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
