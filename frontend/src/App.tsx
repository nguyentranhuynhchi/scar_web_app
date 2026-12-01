import React, { useCallback, useEffect, useState } from 'react';
import { Box, Columns, Grid2X2, X } from 'lucide-react';
import { api } from './api/client';
import { HistoryView } from './components/HistoryView';
import { MetricsPanel } from './components/MetricsPanel';
import { PatientSidebar } from './components/PatientSidebar';
import { SliceMatrixView } from './components/SliceMatrixView';
import { SliceZoomModal } from './components/SliceZoomModal';
import { TopBar } from './components/TopBar';
import { UploadModal } from './components/UploadModal';
import { VirtualHeart3D } from './components/VirtualHeart3D';
import type {
  BaseSequenceKey,
  CatalogResponse,
  DatasetId,
  HistorySummaryItem,
  PatientListItem,
  PatientPreviewResponse,
  PredictionResponse,
} from './types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type ViewportLayout = '2d' | 'split' | '3d';

export default function App() {
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [activeDataset, setActiveDataset] = useState<DatasetId>('myops380');
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<string>('');

  const [patients, setPatients] = useState<PatientListItem[]>([]);
  const [dataDir, setDataDir] = useState<string>('');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PatientPreviewResponse | null>(null);
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);

  const [activeTab, setActiveTab] = useState<'workstation' | 'history'>('workstation');
  const [viewportLayout, setViewportLayout] = useState<ViewportLayout>('2d');
  const [baseSequence, setBaseSequence] = useState<BaseSequenceKey>('lge');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.72);
  const [zoomSliceIndex, setZoomSliceIndex] = useState<number | null>(null);

  const [historyItems, setHistoryItems] = useState<HistorySummaryItem[]>([]);
  const [loadingRunId, setLoadingRunId] = useState<string | null>(null);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isPredicting, setIsPredicting] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // PWA Install / App-mode state
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandaloneApp, setIsStandaloneApp] = useState(false);
  const [showAppModeHint, setShowAppModeHint] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window as unknown as { pywebview?: unknown }).pywebview);
    setIsStandaloneApp(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const syncModelSelectionForDataset = useCallback(
    (cat: CatalogResponse, dsId: DatasetId, preferredModel?: string) => {
      const ds = cat.datasets.find((d) => d.dataset_id === dsId);
      const models = ds?.models ?? [];
      if (models.length === 0) {
        setSelectedModelId('');
        setSelectedCheckpoint('');
        return;
      }
      const chosen =
        models.find((m) => m.model_id === preferredModel) ??
        models.find((m) => m.ready) ??
        models[0];
      setSelectedModelId(chosen.model_id);
      setSelectedCheckpoint(chosen.checkpoints[0]?.name ?? '');
    },
    []
  );

  const loadHistory = useCallback(async () => {
    try {
      const res = await api.listHistory();
      setHistoryItems(res.items);
    } catch {
      // ignore initial history load error
    }
  }, []);

  const loadPatients = useCallback(async (dsId: DatasetId) => {
    try {
      const res = await api.listPatients(dsId);
      setPatients(res.patients);
      setDataDir(res.data_dir);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to list patients');
    }
  }, []);

  const refreshCatalog = useCallback(
    async (dsOverride?: DatasetId) => {
      setIsRefreshing(true);
      setErrorBanner(null);
      try {
        const cat = await api.getCatalog();
        setCatalog(cat);
        const targetDs = dsOverride ?? activeDataset;
        syncModelSelectionForDataset(cat, targetDs, selectedModelId);
        await Promise.all([loadPatients(targetDs), loadHistory()]);
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? `Backend unreachable: ${err.message}`
            : 'Cannot connect to backend API (port 8000).'
        );
      } finally {
        setIsRefreshing(false);
      }
    },
    [activeDataset, selectedModelId, syncModelSelectionForDataset, loadPatients, loadHistory]
  );

  useEffect(() => {
    refreshCatalog('myops380');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectDataset = async (dsId: DatasetId) => {
    if (dsId === activeDataset) return;
    setActiveDataset(dsId);
    setSelectedPatientId(null);
    setPreview(null);
    setPrediction(null);
    setViewportLayout('2d');
    setErrorBanner(null);
    if (catalog) {
      syncModelSelectionForDataset(catalog, dsId);
    }
    await loadPatients(dsId);
  };

  const handleSelectModel = (modelId: string) => {
    setSelectedModelId(modelId);
    const ds = catalog?.datasets.find((d) => d.dataset_id === activeDataset);
    const m = ds?.models.find((x) => x.model_id === modelId);
    setSelectedCheckpoint(m?.checkpoints[0]?.name ?? '');
  };

  const handleSelectPatient = async (patientId: string) => {
    setSelectedPatientId(patientId);
    setPrediction(null);
    setErrorBanner(null);
    setIsLoadingPreview(true);
    setActiveTab('workstation');
    try {
      const prev = await api.getPatientPreview(activeDataset, patientId);
      setPreview(prev);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load patient preview');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleUploadPatient = async (formData: FormData) => {
    const res = await api.uploadPatient(activeDataset, formData);
    await refreshCatalog(activeDataset);
    setSelectedPatientId(res.patient_id);
    setPreview(res.preview);
    setPrediction(null);
  };

  const handleRunTest = async () => {
    if (!selectedPatientId || !selectedModelId) return;
    setIsPredicting(true);
    setErrorBanner(null);
    try {
      const result = await api.runPrediction({
        dataset_id: activeDataset,
        patient_id: selectedPatientId,
        model_id: selectedModelId,
        checkpoint_name: selectedCheckpoint || null,
        save_to_history: true,
      });
      setPrediction(result);
      await loadHistory();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Inference failed');
    } finally {
      setIsPredicting(false);
    }
  };

  const handleLoadHistoryRun = async (runId: string) => {
    setLoadingRunId(runId);
    setErrorBanner(null);
    try {
      const detail = await api.getHistoryDetail(runId);
      setActiveDataset(detail.dataset_id);
      if (catalog) {
        syncModelSelectionForDataset(catalog, detail.dataset_id, detail.model_id);
      }
      setSelectedCheckpoint(detail.checkpoint_name);
      setSelectedPatientId(detail.patient_id);
      setPreview({
        patient_id: detail.patient_id,
        dataset_id: detail.dataset_id,
        shape: detail.shape,
        num_slices: detail.num_slices,
        spacing: detail.spacing,
        spacing_unit: detail.spacing_unit,
        has_ground_truth: detail.has_ground_truth,
        source_format: 'history_cache',
        slices: detail.slices,
      });
      setPrediction(detail);
      setActiveTab('workstation');
      await loadPatients(detail.dataset_id);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load history run');
    } finally {
      setLoadingRunId(null);
    }
  };

  const handleDeleteHistoryRun = async (runId: string) => {
    try {
      await api.deleteHistory(runId);
      setHistoryItems((prev) => prev.filter((item) => item.id !== runId));
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete history entry');
    }
  };

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      setShowAppModeHint(true);
    }
  };

  const currentDsCatalog = catalog?.datasets.find((d) => d.dataset_id === activeDataset);
  const currentModel = currentDsCatalog?.models.find((m) => m.model_id === selectedModelId);

  return (
    <div className="h-screen w-screen flex flex-col bg-pacs-bg text-pacs-text overflow-hidden">
      <TopBar
        catalog={catalog}
        activeDataset={activeDataset}
        onSelectDataset={handleSelectDataset}
        selectedModelId={selectedModelId}
        onSelectModel={handleSelectModel}
        selectedCheckpoint={selectedCheckpoint}
        onSelectCheckpoint={setSelectedCheckpoint}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onRefreshCatalog={() => refreshCatalog()}
        isRefreshing={isRefreshing}
        canInstallPwa={Boolean(deferredPrompt)}
        isStandaloneApp={isStandaloneApp}
        onInstallPwa={handleInstallPwa}
        historyCount={historyItems.length}
      />

      {errorBanner && (
        <div className="shrink-0 px-4 py-2 bg-red-500/12 border-b border-red-500/35 text-xs text-red-200 flex items-center justify-between gap-3">
          <span className="font-mono">{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-red-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {activeTab === 'history' ? (
          <div className="flex-1 min-w-0">
            <HistoryView
              items={historyItems}
              onLoadRun={handleLoadHistoryRun}
              onDeleteRun={handleDeleteHistoryRun}
              loadingRunId={loadingRunId}
            />
          </div>
        ) : (
          <>
            <PatientSidebar
              datasetId={activeDataset}
              dataDir={dataDir}
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={handleSelectPatient}
              onOpenUpload={() => setShowUploadModal(true)}
              onRunTest={handleRunTest}
              isPredicting={isPredicting}
              isLoadingPreview={isLoadingPreview}
              selectedModel={currentModel}
              selectedCheckpoint={selectedCheckpoint}
            />

            {/* Center Viewport: 2D Matrix / 3D Virtual Heart / Split */}
            <main className="flex-1 min-w-0 flex flex-col bg-pacs-bg overflow-hidden">
              {/* Viewport Mode Bar */}
              <div className="h-10 shrink-0 px-3 bg-pacs-panel/90 border-b border-pacs-border flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-pacs-text font-semibold">
                    {selectedPatientId ?? 'No Study Selected'}
                  </span>
                  {preview && (
                    <span className="font-mono text-[11px] text-pacs-muted">
                      · {preview.num_slices} slices · {preview.shape[0]}×{preview.shape[1]}
                    </span>
                  )}
                  {prediction && (
                    <span className="px-1.5 py-0.5 rounded bg-pacs-accent/15 text-pacs-accent font-mono text-[10px]">
                      SEGMENTED
                    </span>
                  )}
                </div>

                {/* 2D | Split (2D+3D) | 3D Virtual Heart Switch */}
                <div className="flex items-center bg-pacs-bg border border-pacs-border rounded p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setViewportLayout('2d')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1.5 font-medium transition-colors ${
                      viewportLayout === '2d'
                        ? 'bg-pacs-surface text-pacs-text border border-pacs-borderStrong'
                        : 'text-pacs-sub hover:text-pacs-text border border-transparent'
                    }`}
                  >
                    <Grid2X2 className="w-3.5 h-3.5" />
                    <span>2D Slices</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportLayout('split')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1.5 font-medium transition-colors ${
                      viewportLayout === 'split'
                        ? 'bg-pacs-surface text-pacs-text border border-pacs-borderStrong'
                        : 'text-pacs-sub hover:text-pacs-text border border-transparent'
                    }`}
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span>2D + 3D Split</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportLayout('3d')}
                    className={`px-2.5 py-1 rounded flex items-center gap-1.5 font-medium transition-colors ${
                      viewportLayout === '3d'
                        ? 'bg-pacs-surface text-pacs-accent border border-pacs-accent/40'
                        : 'text-pacs-sub hover:text-pacs-text border border-transparent'
                    }`}
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>3D Virtual Heart</span>
                  </button>
                </div>
              </div>

              {/* Viewport Body */}
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {(viewportLayout === '2d' || viewportLayout === 'split') && (
                  <div
                    className={`min-h-0 overflow-hidden ${
                      viewportLayout === 'split'
                        ? 'w-[54%] border-r border-pacs-border'
                        : 'flex-1'
                    }`}
                  >
                    <SliceMatrixView
                      preview={preview}
                      prediction={prediction}
                      isPredicting={isPredicting}
                      isLoadingPreview={isLoadingPreview}
                      baseSequence={baseSequence}
                      onChangeBaseSequence={setBaseSequence}
                      overlayOpacity={overlayOpacity}
                      onChangeOverlayOpacity={setOverlayOpacity}
                      onOpenZoom={(z) => setZoomSliceIndex(z)}
                    />
                  </div>
                )}

                {(viewportLayout === '3d' || viewportLayout === 'split') && (
                  <div className="flex-1 min-w-0 min-h-0">
                    <VirtualHeart3D
                      volume={prediction?.volume_3d ?? null}
                      patientId={prediction?.patient_id ?? selectedPatientId ?? undefined}
                    />
                  </div>
                )}
              </div>
            </main>

            <MetricsPanel prediction={prediction} />
          </>
        )}
      </div>

      {/* 2D Zoom + Split Curtain Modal */}
      {zoomSliceIndex !== null && (
        <SliceZoomModal
          sliceIndex={zoomSliceIndex}
          onChangeSlice={setZoomSliceIndex}
          preview={preview}
          prediction={prediction}
          baseSequence={baseSequence}
          overlayOpacity={overlayOpacity}
          onClose={() => setZoomSliceIndex(null)}
        />
      )}

      {/* Custom Patient NIfTI Upload Modal */}
      {showUploadModal && (
        <UploadModal
          datasetId={activeDataset}
          onClose={() => setShowUploadModal(false)}
          onUpload={handleUploadPatient}
        />
      )}

      {/* Desktop App / PWA Install Instructions Modal (when browser prompt isn't deferred) */}
      {showAppModeHint && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-pacs-panel border border-pacs-borderStrong rounded-lg p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-pacs-text">
                Run as Desktop App (Web / App Unified)
              </h3>
              <button
                type="button"
                onClick={() => setShowAppModeHint(false)}
                className="text-pacs-sub hover:text-pacs-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-pacs-sub leading-relaxed">
              You can open this exact interface as a standalone Desktop App in two ways:
            </p>
            <div className="space-y-2">
              <div className="p-2.5 rounded bg-pacs-bg border border-pacs-border">
                <div className="font-semibold text-pacs-text mb-1">
                  1. Browser PWA Install (Chrome / Edge)
                </div>
                <p className="text-pacs-muted">
                  Click the <strong>Install icon</strong> in the browser address bar (or Menu →
                  Apps → Install SCAR Clinical CMR Workstation).
                </p>
              </div>
              <div className="p-2.5 rounded bg-pacs-bg border border-pacs-border">
                <div className="font-semibold text-pacs-text mb-1">
                  2. Native Desktop App Launcher
                </div>
                <p className="text-pacs-muted">
                  Double-click <code className="text-pacs-accent">start_app.bat</code> or run:
                </p>
                <code className="block mt-1 px-2 py-1 rounded bg-pacs-panel text-pacs-text font-mono text-[11px]">
                  python launch.py --mode app
                </code>
              </div>
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowAppModeHint(false)}
                className="px-3 py-1.5 rounded bg-pacs-accent text-slate-950 font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
