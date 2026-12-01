import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Play,
  Search,
  Upload,
} from 'lucide-react';
import type { DatasetId, ModelCatalogItem, PatientListItem } from '../types';

interface PatientSidebarProps {
  datasetId: DatasetId;
  dataDir: string;
  patients: PatientListItem[];
  selectedPatientId: string | null;
  onSelectPatient: (patientId: string) => void;
  onOpenUpload: () => void;
  onRunTest: () => void;
  isPredicting: boolean;
  isLoadingPreview: boolean;
  selectedModel: ModelCatalogItem | undefined;
  selectedCheckpoint: string;
  widthPx: number;
}

export const PatientSidebar: React.FC<PatientSidebarProps> = ({
  datasetId,
  patients,
  selectedPatientId,
  onSelectPatient,
  onOpenUpload,
  onRunTest,
  isPredicting,
  isLoadingPreview,
  selectedModel,
  selectedCheckpoint,
  widthPx,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => p.patient_id.toLowerCase().includes(q));
  }, [patients, query]);

  const activePatient = patients.find((p) => p.patient_id === selectedPatientId) ?? null;
  const canRun = Boolean(
    activePatient &&
      selectedModel &&
      selectedModel.ready &&
      selectedCheckpoint &&
      !isPredicting &&
      !isLoadingPreview
  );

  return (
    <aside
      style={{ width: `${widthPx}px` }}
      className="shrink-0 bg-surface border-r border-border flex flex-col h-full select-none overflow-hidden"
    >
      {/* Header + Search */}
      <div className="p-[1.25rem] border-b border-border space-y-[0.875rem]">
        <div className="flex items-center justify-between gap-[0.5rem]">
          <h2 className="text-panel font-semibold text-text">
            Danh sách ca ({patients.length})
          </h2>
          <button
            type="button"
            onClick={onOpenUpload}
            className="h-[2.222rem] px-[0.75rem] rounded-md bg-surface-2 border border-border text-label font-medium text-text hover:border-muted flex items-center gap-[0.375rem] shrink-0 transition-colors"
            title="Tải lên bộ NIfTI 3 chuỗi (bSSFP, LGE, T2w)"
          >
            <Upload className="w-[0.95rem] h-[0.95rem] text-accent shrink-0" />
            <span>Tải lên</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-[1rem] h-[1rem] text-muted absolute left-[0.75rem] top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm mã bệnh nhân..."
            aria-label="Tìm mã bệnh nhân"
            className="w-full h-[2.222rem] pl-[2.25rem] pr-[0.75rem] rounded-md bg-bg border border-border text-body text-text placeholder:text-muted focus:outline-none focus:border-accent"
          />
        </div>
      </div>

      {/* Patient Scroll List */}
      <div className="flex-1 overflow-y-auto px-[1.25rem] py-[0.875rem] space-y-[0.375rem]">
        {filtered.length === 0 ? (
          <div className="p-[1rem] rounded-md border border-border bg-bg space-y-[0.875rem]">
            <p className="text-label text-muted">
              {patients.length === 0
                ? `Chưa có dữ liệu trong thư mục ${datasetId === 'myops380' ? 'MyoPS380' : 'MyoPS++'}.`
                : 'Không tìm thấy mã bệnh nhân phù hợp.'}
            </p>
            {patients.length === 0 && (
              <button
                type="button"
                onClick={onOpenUpload}
                className="w-full h-[2.222rem] px-[0.875rem] rounded-md bg-surface-2 border border-border text-label font-medium text-text hover:border-accent flex items-center justify-center gap-[0.5rem]"
              >
                <Upload className="w-[0.95rem] h-[0.95rem] text-accent" />
                <span>Tải lên ca bệnh</span>
              </button>
            )}
          </div>
        ) : (
          filtered.map((p) => {
            const isSelected = p.patient_id === selectedPatientId;
            return (
              <button
                key={p.patient_id}
                type="button"
                onClick={() => onSelectPatient(p.patient_id)}
                className={`w-full text-left px-[0.875rem] py-[0.625rem] rounded-md border transition-colors ${
                  isSelected
                    ? 'bg-surface-2 border-accent text-text'
                    : 'bg-transparent border-transparent hover:bg-surface-2/60 hover:border-border text-text'
                }`}
              >
                <div className="flex items-center justify-between gap-[0.5rem]">
                  <span className="font-mono text-body font-medium text-text truncate">
                    {p.patient_id}
                  </span>
                  <span className="font-mono text-label text-muted tabular-nums shrink-0 flex items-center gap-[0.25rem]">
                    {p.has_ground_truth && (
                      <Check
                        className="w-[0.9rem] h-[0.9rem] text-muted shrink-0"
                        aria-label="Có nhãn chuẩn"
                      />
                    )}
                    {p.num_slices} lát
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Action Dock */}
      <div className="p-[1.25rem] border-t border-border bg-surface space-y-[0.75rem]">
        {selectedModel && !selectedModel.ready && (
          <div className="p-[0.75rem] rounded-md bg-surface-2 border border-border text-label text-text flex items-start gap-[0.5rem]">
            <AlertCircle className="w-[1rem] h-[1rem] text-muted shrink-0 mt-[0.15rem]" />
            <span>Thiếu file weights cho {selectedModel.display_name}.</span>
          </div>
        )}

        <button
          type="button"
          onClick={onRunTest}
          disabled={!canRun}
          className={`w-full h-[2.222rem] px-[1rem] rounded-md text-body font-semibold flex items-center justify-center gap-[0.5rem] transition-colors ${
            canRun
              ? 'bg-accent text-accent-ink hover:opacity-90 cursor-pointer'
              : 'bg-surface-2 text-muted border border-border cursor-not-allowed'
          }`}
        >
          <Play className="w-[1rem] h-[1rem] fill-current shrink-0" />
          <span>{isPredicting ? 'Đang phân đoạn...' : 'Chạy phân đoạn'}</span>
        </button>
      </div>
    </aside>
  );
};
