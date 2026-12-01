import React, { useState } from 'react';
import { AlertCircle, Upload, X } from 'lucide-react';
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
      setError('Cần nhập mã bệnh nhân và đủ 3 chuỗi ảnh bSSFP, LGE, T2w.');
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
      setError(err instanceof Error ? err.message : 'Tải lên thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-cmr-bg/85 flex items-center justify-center p-[1.25rem]">
      <div className="w-full max-w-[28rem] bg-surface border border-border rounded-md overflow-hidden">
        <div className="px-[1.25rem] py-[1rem] border-b border-border flex items-center justify-between gap-[0.75rem]">
          <h2 className="text-panel font-semibold text-text">
            Tải lên ca bệnh ({datasetId === 'myops380' ? 'MyoPS380' : 'MyoPS++'})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="h-[2.222rem] w-[2.222rem] rounded-md flex items-center justify-center text-muted hover:text-text hover:bg-surface-2"
          >
            <X className="w-[1.1rem] h-[1.1rem]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-[1.25rem] space-y-[0.875rem] text-body">
          <div className="space-y-[0.375rem]">
            <label className="block text-label font-medium text-muted" htmlFor="upload-pid">
              Mã bệnh nhân
            </label>
            <input
              id="upload-pid"
              type="text"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              placeholder={datasetId === 'myops380' ? 'Ví dụ: case0101' : 'Ví dụ: Case1005'}
              className="w-full h-[2.222rem] px-[0.75rem] rounded-md bg-bg border border-border text-body text-text font-mono placeholder:text-muted focus:outline-none focus:border-accent"
            />
          </div>

          {[
            { label: 'Chuỗi bSSFP (C0) *', setter: setBssfp },
            { label: 'Chuỗi LGE (DE) *', setter: setLge },
            { label: 'Chuỗi T2w (T2) *', setter: setT2w },
            { label: 'Nhãn chuẩn Ground Truth (tùy chọn)', setter: setLabel },
          ].map((item) => (
            <div key={item.label} className="space-y-[0.375rem]">
              <label className="block text-label font-medium text-muted">{item.label}</label>
              <input
                type="file"
                accept=".nii,.gz,.nii.gz"
                onChange={(e) => item.setter(e.target.files?.[0] ?? null)}
                className="w-full text-label text-muted file:mr-[0.75rem] file:h-[2.222rem] file:px-[0.75rem] file:rounded-md file:border file:border-border file:bg-surface-2 file:text-label file:font-medium file:text-text file:cursor-pointer hover:file:border-muted"
              />
            </div>
          ))}

          {error && (
            <div className="p-[0.75rem] rounded-md bg-surface-2 border border-border text-label text-text flex items-start gap-[0.5rem]">
              <AlertCircle className="w-[1rem] h-[1rem] text-muted shrink-0 mt-[0.15rem]" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-[0.75rem] flex items-center justify-end gap-[0.625rem] border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="h-[2.222rem] px-[1rem] rounded-md bg-surface-2 border border-border text-body font-medium text-text hover:border-muted"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-[2.222rem] px-[1rem] rounded-md bg-accent text-accent-ink text-body font-semibold flex items-center gap-[0.5rem] hover:opacity-90 disabled:opacity-50"
            >
              <Upload className="w-[1rem] h-[1rem]" />
              <span>{submitting ? 'Đang tải...' : 'Nhập ca bệnh'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
