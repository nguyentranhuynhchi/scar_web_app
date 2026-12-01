import React, { useMemo, useState } from 'react';
import { ExternalLink, Search, Trash2 } from 'lucide-react';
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
    <div className="h-full flex flex-col bg-bg overflow-hidden">
      {/* Toolbar */}
      <div className="shrink-0 px-[1.5rem] py-[1rem] bg-surface border-b border-border flex flex-wrap items-center justify-between gap-[1rem]">
        <h2 className="text-panel font-semibold text-text">Lịch sử đánh giá ({filtered.length})</h2>

        <div className="flex items-center gap-[0.75rem] flex-wrap">
          <div className="flex items-center bg-bg border border-border rounded-md p-[0.2rem]">
            {(['all', 'myops380', 'myopspp'] as const).map((ds) => (
              <button
                key={ds}
                type="button"
                onClick={() => setFilterDs(ds)}
                className={`h-[2.222rem] px-[0.875rem] rounded text-label font-medium border transition-colors ${
                  filterDs === ds
                    ? 'bg-surface-2 text-text border-accent'
                    : 'bg-transparent text-muted border-transparent hover:text-text'
                }`}
              >
                {ds === 'all' ? 'Tất cả' : ds === 'myops380' ? 'MyoPS380' : 'MyoPS++'}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-[1rem] h-[1rem] text-muted absolute left-[0.75rem] top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã ca hoặc mô hình..."
              aria-label="Tìm lịch sử đánh giá"
              className="w-[16rem] h-[2.222rem] pl-[2.25rem] pr-[0.75rem] rounded-md bg-bg border border-border text-body text-text placeholder:text-muted focus:outline-none focus:border-accent"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto p-[1.5rem]">
        {filtered.length === 0 ? (
          <div className="h-[14rem] rounded-md border border-border bg-surface flex items-center justify-center text-center p-[1.5rem]">
            <p className="text-body text-muted">Chưa có lượt đánh giá nào được lưu.</p>
          </div>
        ) : (
          <div className="rounded-md border border-border overflow-x-auto bg-surface">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-2 border-b border-border text-label font-semibold text-muted">
                  <th className="py-[0.75rem] px-[1rem]">Thời gian</th>
                  <th className="py-[0.75rem] px-[1rem]">Bộ dữ liệu</th>
                  <th className="py-[0.75rem] px-[1rem]">Mã ca</th>
                  <th className="py-[0.75rem] px-[1rem]">Mô hình</th>
                  <th className="py-[0.75rem] px-[1rem] text-right">Scar</th>
                  <th className="py-[0.75rem] px-[1rem] text-right">Edema Incl.</th>
                  <th className="py-[0.75rem] px-[1rem] text-right">Myocardium</th>
                  <th className="py-[0.75rem] px-[1rem] text-right">Avg. Path.</th>
                  <th className="py-[0.75rem] px-[1rem] text-right">Tốc độ</th>
                  <th className="py-[0.75rem] px-[1rem] text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {filtered.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onLoadRun(row.id)}
                    className="hover:bg-surface-2/60 cursor-pointer transition-colors"
                  >
                    <td className="py-[0.75rem] px-[1rem] font-mono text-label text-muted whitespace-nowrap">
                      {fmtTime(row.created_at)}
                    </td>
                    <td className="py-[0.75rem] px-[1rem] text-body text-text whitespace-nowrap">
                      {row.dataset_id === 'myopspp' ? 'MyoPS++' : 'MyoPS380'}
                    </td>
                    <td className="py-[0.75rem] px-[1rem] font-mono text-body font-medium text-text whitespace-nowrap">
                      {row.patient_id}
                    </td>
                    <td className="py-[0.75rem] px-[1rem]">
                      <div className="text-body font-medium text-text">{row.model_name}</div>
                      <div
                        className="font-mono text-label text-muted truncate max-w-[12rem]"
                        title={row.checkpoint_name}
                      >
                        {row.checkpoint_name}
                      </div>
                    </td>
                    <td className="py-[0.75rem] px-[1rem] text-right font-mono">
                      <div className="text-body font-semibold text-text">
                        {fmtDice(row.scar_dice)}
                      </div>
                      <div className="text-label text-muted">
                        {fmtHd(row.scar_hd95, row.distance_unit)}
                      </div>
                    </td>
                    <td className="py-[0.75rem] px-[1rem] text-right font-mono">
                      <div className="text-body font-semibold text-text">
                        {fmtDice(row.edema_incl_dice)}
                      </div>
                      <div className="text-label text-muted">
                        {fmtHd(row.edema_incl_hd95, row.distance_unit)}
                      </div>
                    </td>
                    <td className="py-[0.75rem] px-[1rem] text-right font-mono">
                      <div className="text-body font-semibold text-text">
                        {fmtDice(row.myo_dice)}
                      </div>
                      <div className="text-label text-muted">
                        {fmtHd(row.myo_hd95, row.distance_unit)}
                      </div>
                    </td>
                    <td className="py-[0.75rem] px-[1rem] text-right font-mono">
                      <div className="text-body font-semibold text-text">
                        {fmtDice(row.avg_path_dice)}
                      </div>
                      <div className="text-label text-muted">
                        {fmtHd(row.avg_path_hd95, row.distance_unit)}
                      </div>
                    </td>
                    <td className="py-[0.75rem] px-[1rem] text-right font-mono text-label text-muted whitespace-nowrap">
                      {(row.inference_ms / 1000).toFixed(2)}s
                    </td>
                    <td
                      className="py-[0.75rem] px-[1rem] text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-[0.375rem]">
                        <button
                          type="button"
                          onClick={() => onLoadRun(row.id)}
                          disabled={loadingRunId === row.id}
                          aria-label={`Mở lại ca ${row.patient_id}`}
                          className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-accent hover:border-accent"
                        >
                          <ExternalLink className="w-[1rem] h-[1rem]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRun(row.id)}
                          aria-label={`Xóa lượt đánh giá ${row.patient_id}`}
                          className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-muted hover:text-text hover:border-muted"
                        >
                          <Trash2 className="w-[1rem] h-[1rem]" />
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
