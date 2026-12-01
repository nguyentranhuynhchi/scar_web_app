import React, { useState } from 'react';
import { Upload, X } from 'lucide-react';
import type { DatasetId } from '../types';

interface UploadModalProps {
  datasetId: DatasetId;
  onClose: () => void;
  onUpload: (formData: FormData) => Promise<void>;
}

export const UploadModal: React.FC<UploadModalProps> = ({ datasetId, onClose, onUpload }) => {
  const [patientId, setPatientId] = useState('');
  const [bssfp, setBssfp] = useState<File | null>(null);
  const [lge, setLge] = useState<File | null>(null);
  const [t2w, setT2w] = useState<File | null>(null);
  const [label, setLabel] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId.trim() || !bssfp || !lge || !t2w) {
      setError('Patient ID and all 3 CMR sequences (bSSFP, LGE, T2w) are required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('patient_id', patientId.trim());
      fd.append('bssfp', bssfp);
      fd.append('lge', lge);
      fd.append('t2w', t2w);
      if (label) fd.append('label', label);
      await onUpload(fd);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-pacs-panel border border-pacs-borderStrong rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-pacs-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-pacs-text">
              Upload Patient Study ({datasetId === 'myops380' ? 'MyoPS380' : 'MyoPS++'})
            </h2>
            <p className="text-[11px] text-pacs-muted">
              Aligned 3D NIfTI volumes (.nii / .nii.gz)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-pacs-sub hover:text-pacs-text hover:bg-pacs-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
          <div>
            <label className="block text-pacs-sub mb-1 font-medium">Patient ID</label>
            <input
              type="text"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              placeholder={datasetId === 'myops380' ? 'e.g. case0101' : 'e.g. Case1005'}
              className="w-full px-2.5 py-1.5 rounded bg-pacs-bg border border-pacs-border text-pacs-text font-mono focus:outline-none focus:border-pacs-accent"
            />
          </div>

          {[
            { label: 'bSSFP / C0 Sequence *', setter: setBssfp, file: bssfp },
            { label: 'LGE / DE Sequence *', setter: setLge, file: lge },
            { label: 'T2w / T2 Sequence *', setter: setT2w, file: t2w },
            { label: 'Ground Truth Mask (Optional)', setter: setLabel, file: label },
          ].map((item) => (
            <div key={item.label}>
              <label className="block text-pacs-sub mb-1 font-medium">{item.label}</label>
              <input
                type="file"
                accept=".nii,.gz,.nii.gz"
                onChange={(e) => item.setter(e.target.files?.[0] ?? null)}
                className="w-full text-[11px] text-pacs-sub file:mr-3 file:py-1 file:px-2.5 file:rounded file:border file:border-pacs-borderStrong file:bg-pacs-surface file:text-pacs-text file:cursor-pointer hover:file:bg-pacs-hover"
              />
            </div>
          ))}

          {error && (
            <div className="p-2 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-[11px]">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-pacs-border">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-pacs-surface border border-pacs-border text-pacs-sub hover:text-pacs-text"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3 py-1.5 rounded bg-pacs-accent text-slate-950 font-semibold flex items-center gap-1.5 hover:bg-sky-400 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{submitting ? 'Uploading...' : 'Import Case'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
