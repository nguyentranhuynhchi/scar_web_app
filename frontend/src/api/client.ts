import type {
  CatalogResponse,
  DatasetId,
  HistorySummaryItem,
  PatientPreviewResponse,
  PatientsListResponse,
  PredictionResponse,
} from '../types';

const API_BASE = '';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, options);
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail) message = String(data.detail);
    } catch {
      const txt = await res.text();
      if (txt) message = txt;
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getCatalog: () => requestJson<CatalogResponse>('/api/catalog'),

  listPatients: (datasetId: DatasetId) =>
    requestJson<PatientsListResponse>(`/api/datasets/${datasetId}/patients`),

  getPatientPreview: (datasetId: DatasetId, patientId: string) =>
    requestJson<PatientPreviewResponse>(
      `/api/datasets/${datasetId}/patients/${encodeURIComponent(patientId)}/preview`
    ),

  uploadPatient: (datasetId: DatasetId, formData: FormData) =>
    requestJson<{ status: string; patient_id: string; preview: PatientPreviewResponse }>(
      `/api/datasets/${datasetId}/patients/upload`,
      { method: 'POST', body: formData }
    ),

  runPrediction: (payload: {
    dataset_id: DatasetId;
    patient_id: string;
    model_id: string;
    checkpoint_name: string | null;
    save_to_history?: boolean;
  }) =>
    requestJson<PredictionResponse>('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listHistory: (datasetId?: DatasetId) => {
    const q = datasetId ? `?dataset_id=${datasetId}` : '';
    return requestJson<{ items: HistorySummaryItem[] }>(`/api/history${q}`);
  },

  getHistoryDetail: (runId: string) =>
    requestJson<PredictionResponse>(`/api/history/${encodeURIComponent(runId)}`),

  deleteHistory: (runId: string) =>
    requestJson<{ deleted: boolean; id: string }>(`/api/history/${encodeURIComponent(runId)}`, {
      method: 'DELETE',
    }),
};
