import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Box,
  Columns,
  Grid2X2,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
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

  // PWA Install / Standalone App state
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

  // Left sidebar collapse & drag-resize state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(300);
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const resizeStartRef = useRef({ startX: 0, startWidth: 300 });

  useEffect(() => {
    if (!isResizingSidebar) return;
    const onMove = (e: MouseEvent) => {
      const next = resizeStartRef.current.startWidth + (e.clientX - resizeStartRef.current.startX);
      setSidebarWidth(Math.max(220, Math.min(420, next)));
    };
    const onUp = () => setIsResizingSidebar(false);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isResizingSidebar]);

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
    <div className="h-screen w-screen flex flex-col bg-bg text-text overflow-hidden">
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
        <div className="shrink-0 px-[1.25rem] py-[0.625rem] bg-surface-2 border-b border-border text-label text-text flex items-center justify-between gap-[0.75rem]">
          <div className="flex items-center gap-[0.5rem] min-w-0">
            <AlertCircle className="w-[1rem] h-[1rem] text-muted shrink-0" />
            <span className="truncate">{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Đóng thông báo lỗi"
            className="h-[2rem] w-[2rem] rounded flex items-center justify-center text-muted hover:text-text hover:bg-surface shrink-0"
          >
            <X className="w-[1rem] h-[1rem]" />
          </button>
        </div>
      )}

      {/* Main 3-Column Content Area */}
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
            {sidebarOpen && (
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
                  widthPx={sidebarWidth}
                />
                {/* Zero-gap overlaid draggable resize handle along the 1px border */}
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Kéo thả đổi độ rộng danh sách ca"
                  title="Kéo thả để đổi độ rộng (nhấp đúp để đặt lại)"
                  onMouseDown={(e) => {
                    resizeStartRef.current = { startX: e.clientX, startWidth: sidebarWidth };
                    setIsResizingSidebar(true);
                  }}
                  onDoubleClick={() => setSidebarWidth(300)}
                  className={`w-[0.45rem] -ml-[0.225rem] -mr-[0.225rem] relative z-20 shrink-0 cursor-col-resize transition-colors ${
                    isResizingSidebar ? 'bg-accent' : 'bg-transparent hover:bg-accent/70'
                  }`}
                />
              </>
            )}

            {/* Center Viewport: 2D Matrix / 3D Virtual Heart / Split */}
            <main className="flex-1 min-w-0 flex flex-col bg-bg overflow-hidden">
              {/* Viewport Mode Bar */}
              <div className="h-[3.25rem] shrink-0 px-[1.25rem] bg-surface border-b border-border flex items-center justify-between gap-[0.75rem]">
                <div className="flex items-center gap-[0.625rem] min-w-0">
                  <button
                    type="button"
                    onClick={() => setSidebarOpen((v) => !v)}
                    aria-label={sidebarOpen ? 'Ẩn danh sách ca' : 'Hiện danh sách ca'}
                    title={sidebarOpen ? 'Ẩn danh sách ca' : 'Hiện danh sách ca'}
                    className="h-[2.222rem] w-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center text-text hover:border-accent shrink-0 transition-colors"
                  >
                    {sidebarOpen ? (
                      <PanelLeftClose className="w-[1.05rem] h-[1.05rem]" />
                    ) : (
                      <PanelLeftOpen className="w-[1.05rem] h-[1.05rem]" />
                    )}
                  </button>
                  <span className="font-mono text-body font-semibold text-text truncate">
                    {selectedPatientId ?? 'Chưa chọn ca bệnh'}
                  </span>
                  {preview && (
                    <span className="font-mono text-label text-muted tabular-nums whitespace-nowrap">
                      {preview.num_slices} lát · {preview.shape[0]}×{preview.shape[1]}
                    </span>
                  )}
                </div>

                <div className="flex items-center bg-bg border border-border rounded-md p-[0.2rem] shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewportLayout('2d')}
                    className={`h-[2.222rem] px-[0.75rem] rounded flex items-center gap-[0.375rem] text-label font-medium whitespace-nowrap border transition-colors ${
                      viewportLayout === '2d'
                        ? 'bg-surface-2 text-text border-accent'
                        : 'bg-transparent text-muted border-transparent hover:text-text'
                    }`}
                  >
                    <Grid2X2 className="w-[0.95rem] h-[0.95rem] shrink-0" />
                    <span>2D</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportLayout('split')}
                    className={`h-[2.222rem] px-[0.75rem] rounded flex items-center gap-[0.375rem] text-label font-medium whitespace-nowrap border transition-colors ${
                      viewportLayout === 'split'
                        ? 'bg-surface-2 text-text border-accent'
                        : 'bg-transparent text-muted border-transparent hover:text-text'
                    }`}
                  >
                    <Columns className="w-[0.95rem] h-[0.95rem] shrink-0" />
                    <span>2D + 3D</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportLayout('3d')}
                    className={`h-[2.222rem] px-[0.75rem] rounded flex items-center gap-[0.375rem] text-label font-medium whitespace-nowrap border transition-colors ${
                      viewportLayout === '3d'
                        ? 'bg-surface-2 text-text border-accent'
                        : 'bg-transparent text-muted border-transparent hover:text-text'
                    }`}
                  >
                    <Box className="w-[0.95rem] h-[0.95rem] shrink-0" />
                    <span>3D</span>
                  </button>
                </div>
              </div>

              {/* Viewport Body */}
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {(viewportLayout === '2d' || viewportLayout === 'split') && (
                  <div
                    className={`min-h-0 overflow-hidden ${
                      viewportLayout === 'split'
                        ? 'w-[54%] border-r border-border'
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

      {/* App Mode Instructions Modal (when already installed or browser menu needed) */}
      {showAppModeHint && (
        <div className="fixed inset-0 z-50 bg-cmr-bg/85 flex items-center justify-center p-[1.25rem]">
          <div className="w-full max-w-[26rem] bg-surface border border-border rounded-md p-[1.25rem] space-y-[1rem]">
            <div className="flex items-center justify-between gap-[0.75rem]">
              <h3 className="text-panel font-semibold text-text">Mở ở chế độ Desktop App</h3>
              <button
                type="button"
                onClick={() => setShowAppModeHint(false)}
                aria-label="Đóng"
                className="h-[2.222rem] w-[2.222rem] rounded-md flex items-center justify-center text-muted hover:text-text hover:bg-surface-2"
              >
                <X className="w-[1rem] h-[1rem]" />
              </button>
            </div>
            <div className="space-y-[0.75rem] text-body text-muted">
              <div className="p-[0.875rem] rounded-md bg-bg border border-border space-y-[0.25rem]">
                <div className="font-semibold text-text">Cách 1 — Qua thanh địa chỉ trình duyệt</div>
                <p className="text-label">
                  Bấm nút <strong className="text-text">Open in app / Install</strong> ngay góc phải
                  thanh địa chỉ Chrome/Edge.
                </p>
              </div>
              <div className="p-[0.875rem] rounded-md bg-bg border border-border space-y-[0.25rem]">
                <div className="font-semibold text-text">Cách 2 — Chạy trực tiếp cửa sổ App</div>
                <p className="text-label">
                  Nhấp đúp <code className="font-mono text-text">start_app.bat</code> trong thư mục{' '}
                  <code className="font-mono text-text">scar_web_app</code>.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAppModeHint(false)}
                className="h-[2.222rem] px-[1rem] rounded-md bg-accent text-accent-ink text-body font-semibold"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
