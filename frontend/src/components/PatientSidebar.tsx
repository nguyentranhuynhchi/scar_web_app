import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FolderOpen,
  Layers,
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
}

export const PatientSidebar: React.FC<PatientSidebarProps> = ({
  datasetId,
  dataDir,
  patients,
  selectedPatientId,
  onSelectPatient,
  onOpenUpload,
  onRunTest,
  isPredicting,
  isLoadingPreview,
  selectedModel,
  selectedCheckpoint,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => p.patient_id.toLowerCase().includes(q));
  }, [patients, query]);

  const activePatient = patients.find((p) => p.patient_id === selectedPatientId) ?? null;
  const canRun = Boolean(
    activePatient && selectedModel && selectedModel.ready && selectedCheckpoint && !isPredicting && !isLoadingPreview
  );

  return (
    <aside className="w-[272px] shrink-0 bg-pacs-panel border-r border-pacs-border flex flex-col h-full select-none">
      {/* Cohort Header + Search + Upload */}
      <div className="p-3 border-b border-pacs-border space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-pacs-text tracking-wide uppercase">
              Patient Studies
            </div>
            <div className="text-[11px] font-mono text-pacs-muted">
              {datasetId === 'myops380' ? 'MyoPS380' : 'MyoPS++'} · {patients.length} cases
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenUpload}
            className="flex items-center gap-1 px-2 py-1 rounded bg-pacs-surface border border-pacs-borderStrong text-[11px] font-medium text-pacs-text hover:bg-pacs-hover transition-colors"
            title="Upload 3-sequence NIfTI case (bSSFP, LGE, T2w)"
          >
            <Upload className="w-3 h-3 text-pacs-accent" />
            <span>Upload</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-pacs-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter patient ID..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded bg-pacs-bg border border-pacs-border text-xs text-pacs-text placeholder:text-pacs-muted focus:outline-none focus:border-pacs-accent"
          />
        </div>
      </div>

      {/* Patient Scroll List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filtered.length === 0 ? (
          <div className="p-3 rounded border border-dashed border-pacs-borderStrong bg-pacs-bg/60 text-xs space-y-2">
            <div className="flex items-center gap-1.5 text-pacs-sub font-medium">
              <FolderOpen className="w-3.5 h-3.5 text-pacs-muted" />
              <span>{patients.length === 0 ? 'No patient volumes found' : 'No matching ID'}</span>
            </div>
            {patients.length === 0 && (
              <>
                <p className="text-[11px] text-pacs-muted leading-relaxed">
                  Drop NIfTI (<code className="text-pacs-sub">bSSFP/LGE/T2w</code>) or{' '}
                  <code className="text-pacs-sub">.npy.h5</code> files into:
                </p>
                <div className="p-2 rounded bg-pacs-panel border border-pacs-border font-mono text-[10px] text-pacs-sub break-all select-text">
                  {dataDir || `backend/${datasetId}/data`}
                </div>
                <p className="text-[11px] text-pacs-muted">
                  Or click <strong className="text-pacs-text">Upload</strong> above to add a case directly.
                </p>
              </>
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
                className={`w-full text-left px-2.5 py-2 rounded border transition-colors ${
                  isSelected
                    ? 'bg-pacs-accent/12 border-pacs-accent/50 text-pacs-text'
                    : 'bg-transparent border-transparent hover:bg-pacs-surface hover:border-pacs-border text-pacs-sub'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium text-pacs-text truncate">
                    {p.patient_id}
                  </span>
                  {p.has_ground_truth ? (
                    <span className="px-1.5 py-0.5 rounded bg-pacs-myo/15 text-pacs-myo font-mono text-[10px] shrink-0">
                      GT
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-pacs-surface text-pacs-muted font-mono text-[10px] shrink-0">
                      NO GT
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-pacs-muted tabular-nums">
                  <span className="flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    {p.num_slices} slices
                  </span>
                  <span>
                    {p.spacing[0].toFixed(1)}×{p.spacing[1].toFixed(1)}×{p.spacing[2].toFixed(1)}{' '}
                    {p.spacing_unit === 'mm' ? 'mm' : 'vx'}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bottom Action Dock */}
      <div className="p-3 border-t border-pacs-border bg-pacs-bg/70 space-y-2.5">
        {activePatient ? (
          <div className="text-[11px] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-pacs-muted">Selected Case</span>
              <span className="font-mono text-pacs-text font-medium">{activePatient.patient_id}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-pacs-muted">Matrix (H×W×D)</span>
              <span className="font-mono text-pacs-sub tabular-nums">
                {activePatient.shape.join('×')}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-pacs-muted">Protocol Unit</span>
              <span className="font-mono text-pacs-sub">
                {datasetId === 'myopspp' ? 'Physical (mm)' : 'Voxel (myops380)'}
              </span>
            </div>
          </div>
        ) : (
          <div className="text-[11px] text-pacs-muted">
            Select a patient study to inspect all 3 CMR sequences.
          </div>
        )}

        {/* Checkpoint readiness warning */}
        {selectedModel && !selectedModel.ready && (
          <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div className="leading-snug">
              Missing <code className="font-mono">.pt</code> weights for{' '}
              <strong>{selectedModel.display_name}</strong> ({datasetId}). Copy into:
              <div className="font-mono text-[10px] text-amber-200/80 break-all mt-0.5 select-text">
                {selectedModel.checkpoints_dir}
              </div>
            </div>
          </div>
        )}

        {selectedModel && selectedModel.ready && selectedCheckpoint && (
          <div className="flex items-center gap-1.5 text-[11px] text-pacs-myo/90">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-mono">
              {selectedModel.display_name} · {selectedCheckpoint}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onRunTest}
          disabled={!canRun}
          className={`w-full py-2 px-3 rounded text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
            canRun
              ? 'bg-pacs-accent text-slate-950 hover:bg-sky-400 cursor-pointer'
              : 'bg-pacs-surface text-pacs-muted border border-pacs-border cursor-not-allowed'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{isPredicting ? 'Segmenting Volume...' : 'Run Patient Test'}</span>
        </button>
      </div>
    </aside>
  );
};
