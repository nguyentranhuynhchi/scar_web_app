import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Download,
  History,
  LayoutGrid,
  Monitor,
  RefreshCw,
} from 'lucide-react';
import type { CatalogResponse, DatasetCatalogItem, DatasetId, ModelCatalogItem } from '../types';

interface TopBarProps {
  catalog: CatalogResponse | null;
  activeDataset: DatasetId;
  onSelectDataset: (ds: DatasetId) => void;
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  selectedCheckpoint: string;
  onSelectCheckpoint: (ckpt: string) => void;
  activeTab: 'workstation' | 'history';
  onSelectTab: (tab: 'workstation' | 'history') => void;
  onRefreshCatalog: () => void;
  isRefreshing: boolean;
  canInstallPwa: boolean;
  isStandaloneApp: boolean;
  onInstallPwa: () => void;
  historyCount: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  catalog,
  activeDataset,
  onSelectDataset,
  selectedModelId,
  onSelectModel,
  selectedCheckpoint,
  onSelectCheckpoint,
  activeTab,
  onSelectTab,
  onRefreshCatalog,
  isRefreshing,
  canInstallPwa,
  isStandaloneApp,
  onInstallPwa,
  historyCount,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const currentDs: DatasetCatalogItem | undefined = catalog?.datasets.find(
    (d) => d.dataset_id === activeDataset
  );
  const models: ModelCatalogItem[] = currentDs?.models ?? [];
  const currentModel = models.find((m) => m.model_id === selectedModelId) ?? models[0];
  const deviceLabel = catalog?.device === 'cuda' ? 'GPU' : 'CPU';
  const modelLabel = currentModel ? currentModel.display_name : 'Chưa chọn model';
  const isModelReady = Boolean(currentModel?.ready && selectedCheckpoint);

  return (
    <header className="h-[3.5rem] shrink-0 bg-surface border-b border-border px-[1.25rem] flex items-center justify-between gap-[1rem] select-none">
      {/* 1. Logo + Name */}
      <div className="flex items-center gap-[0.625rem] shrink-0">
        <div className="w-[2.222rem] h-[2.222rem] rounded-md bg-surface-2 border border-border flex items-center justify-center shrink-0">
          <Activity className="w-[1.1rem] h-[1.1rem] text-accent" />
        </div>
        <span className="text-panel font-semibold text-text whitespace-nowrap">
          SCAR CMR
        </span>
      </div>

      {/* 2. Workstation / History */}
      <nav className="flex items-center bg-bg border border-border rounded-md p-[0.2rem] shrink-0">
        <button
          type="button"
          onClick={() => onSelectTab('workstation')}
          className={`h-[2.222rem] px-[0.875rem] rounded flex items-center gap-[0.5rem] text-body font-medium whitespace-nowrap border transition-colors ${
            activeTab === 'workstation'
              ? 'bg-surface-2 text-text border-accent'
              : 'bg-transparent text-muted border-transparent hover:text-text'
          }`}
        >
          <LayoutGrid className="w-[1rem] h-[1rem] shrink-0" />
          <span>Workstation</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('history')}
          className={`h-[2.222rem] px-[0.875rem] rounded flex items-center gap-[0.5rem] text-body font-medium whitespace-nowrap border transition-colors ${
            activeTab === 'history'
              ? 'bg-surface-2 text-text border-accent'
              : 'bg-transparent text-muted border-transparent hover:text-text'
          }`}
        >
          <History className="w-[1rem] h-[1rem] shrink-0" />
          <span>History ({historyCount})</span>
        </button>
      </nav>

      {/* 3. Cohort Switch */}
      <div className="flex items-center bg-bg border border-border rounded-md p-[0.2rem] shrink-0">
        {(['myops380', 'myopspp'] as DatasetId[]).map((dsId) => {
          const active = activeDataset === dsId;
          return (
            <button
              key={dsId}
              type="button"
              onClick={() => onSelectDataset(dsId)}
              className={`h-[2.222rem] px-[0.875rem] rounded text-body font-medium whitespace-nowrap border transition-colors ${
                active
                  ? 'bg-surface-2 text-text border-accent'
                  : 'bg-transparent text-muted border-transparent hover:text-text'
              }`}
            >
              {dsId === 'myops380' ? 'MyoPS380' : 'MyoPS++'}
            </button>
          );
        })}
      </div>

      {/* 4. Model/Device Popover Trigger + Install App */}
      <div className="flex items-center gap-[0.5rem] shrink-0">
        <div className="relative shrink-0" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            className={`h-[2.222rem] px-[0.875rem] rounded-md bg-surface-2 border text-body font-medium flex items-center gap-[0.5rem] whitespace-nowrap transition-colors ${
              menuOpen ? 'border-accent text-text' : 'border-border text-text hover:border-muted'
            }`}
          >
            {isModelReady ? (
              <CheckCircle2 className="w-[1rem] h-[1rem] text-accent shrink-0" />
            ) : (
              <AlertCircle className="w-[1rem] h-[1rem] text-muted shrink-0" />
            )}
            <span>
              {modelLabel} · {deviceLabel}
            </span>
            <ChevronDown className="w-[1rem] h-[1rem] text-muted shrink-0" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-[0.5rem] w-[22rem] rounded-md bg-surface border border-border p-[1.25rem] space-y-[1rem] z-50">
              <div className="flex items-center justify-between">
                <span className="text-panel font-semibold text-text">Cấu hình mô hình</span>
                <span className="text-label font-mono text-muted">{deviceLabel}</span>
              </div>

              <div className="space-y-[0.375rem]">
                <label className="block text-label font-medium text-muted" htmlFor="model-select">
                  Mô hình ({activeDataset === 'myops380' ? 'MyoPS380' : 'MyoPS++'})
                </label>
                <select
                  id="model-select"
                  value={selectedModelId}
                  onChange={(e) => onSelectModel(e.target.value)}
                  className="w-full h-[2.222rem] px-[0.75rem] rounded-md bg-bg border border-border text-body text-text focus:outline-none focus:border-accent"
                >
                  {models.length === 0 && <option value="">Không có mô hình</option>}
                  {models.map((m) => (
                    <option key={m.model_id} value={m.model_id} className="bg-surface text-text">
                      {m.display_name} {!m.ready ? '(Thiếu weights)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-[0.375rem]">
                <label className="block text-label font-medium text-muted" htmlFor="weights-select">
                  File weights
                </label>
                <select
                  id="weights-select"
                  value={selectedCheckpoint}
                  onChange={(e) => onSelectCheckpoint(e.target.value)}
                  disabled={!currentModel || currentModel.checkpoints.length === 0}
                  className="w-full h-[2.222rem] px-[0.75rem] rounded-md bg-bg border border-border font-mono text-label text-text focus:outline-none focus:border-accent disabled:text-muted disabled:cursor-not-allowed"
                >
                  {!currentModel || currentModel.checkpoints.length === 0 ? (
                    <option value="" className="bg-surface text-muted">
                      Chưa có file .pt trong checkpoints/
                    </option>
                  ) : (
                    currentModel.checkpoints.map((c) => (
                      <option key={c.name} value={c.name} className="bg-surface text-text">
                        {c.name} ({c.size_mb} MB)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="pt-[0.5rem] border-t border-border flex items-center justify-between gap-[0.75rem]">
                <span className="text-label text-muted flex items-center gap-[0.375rem]">
                  {isModelReady ? (
                    <>
                      <CheckCircle2 className="w-[0.95rem] h-[0.95rem] text-accent shrink-0" />
                      <span>Sẵn sàng suy luận</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-[0.95rem] h-[0.95rem] text-muted shrink-0" />
                      <span>Thiếu checkpoint</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={onRefreshCatalog}
                  className="h-[2.222rem] px-[0.75rem] rounded-md bg-surface-2 border border-border text-label font-medium text-text hover:border-muted flex items-center gap-[0.375rem] shrink-0"
                >
                  <RefreshCw
                    className={`w-[0.95rem] h-[0.95rem] ${isRefreshing ? 'animate-spin text-accent' : 'text-muted'}`}
                  />
                  <span>Quét lại</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {isStandaloneApp ? (
          <div className="h-[2.222rem] px-[0.75rem] rounded-md bg-surface-2 border border-border text-label font-medium text-text flex items-center gap-[0.4rem] whitespace-nowrap">
            <Monitor className="w-[0.95rem] h-[0.95rem] text-accent shrink-0" />
            <span>App</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onInstallPwa}
            title="Cài đặt thành ứng dụng Desktop/App độc lập"
            className={`h-[2.222rem] px-[0.75rem] rounded-md text-label font-medium border flex items-center gap-[0.4rem] whitespace-nowrap transition-colors ${
              canInstallPwa
                ? 'bg-accent text-accent-ink border-accent hover:opacity-90'
                : 'bg-surface-2 text-text border-border hover:border-accent'
            }`}
          >
            <Download className="w-[0.95rem] h-[0.95rem] shrink-0" />
            <span>Cài App</span>
          </button>
        )}
      </div>
    </header>
  );
};
