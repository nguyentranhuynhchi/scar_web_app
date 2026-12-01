import React from 'react';
import {
  Activity,
  Cpu,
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
  const currentDs: DatasetCatalogItem | undefined = catalog?.datasets.find(
    (d) => d.dataset_id === activeDataset
  );
  const models: ModelCatalogItem[] = currentDs?.models ?? [];
  const currentModel = models.find((m) => m.model_id === selectedModelId) ?? models[0];

  return (
    <header className="h-12 shrink-0 bg-pacs-panel border-b border-pacs-border px-3 flex items-center justify-between gap-3 select-none">
      {/* Left: Brand & Navigation */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 pr-3 border-r border-pacs-border">
          <div className="w-7 h-7 rounded bg-pacs-surface border border-pacs-borderStrong flex items-center justify-center">
            <Activity className="w-4 h-4 text-pacs-accent" />
          </div>
          <div className="leading-tight">
            <div className="text-xs font-semibold tracking-wider text-pacs-text uppercase">
              SCAR CMR
            </div>
            <div className="text-[10px] font-mono text-pacs-muted">
              CLINICAL WORKSTATION
            </div>
          </div>
        </div>

        {/* Workspace / History Switch */}
        <nav className="flex items-center bg-pacs-bg border border-pacs-border rounded p-0.5">
          <button
            type="button"
            onClick={() => onSelectTab('workstation')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              activeTab === 'workstation'
                ? 'bg-pacs-surface text-pacs-text border border-pacs-borderStrong'
                : 'text-pacs-sub hover:text-pacs-text border border-transparent'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Workstation</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('history')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              activeTab === 'history'
                ? 'bg-pacs-surface text-pacs-text border border-pacs-borderStrong'
                : 'text-pacs-sub hover:text-pacs-text border border-transparent'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
            <span className="ml-0.5 px-1.5 py-0.2 rounded bg-pacs-bg text-[10px] font-mono text-pacs-sub tabular-nums">
              {historyCount}
            </span>
          </button>
        </nav>

        {/* Dataset Isolated Cohort Switch */}
        <div className="flex items-center gap-1.5 pl-1">
          <span className="text-[10px] uppercase tracking-wider text-pacs-muted font-medium hidden xl:inline">
            Cohort
          </span>
          <div className="flex items-center bg-pacs-bg border border-pacs-border rounded p-0.5">
            {(['myops380', 'myopspp'] as DatasetId[]).map((dsId) => {
              const info = catalog?.datasets.find((d) => d.dataset_id === dsId);
              const active = activeDataset === dsId;
              return (
                <button
                  key={dsId}
                  type="button"
                  onClick={() => onSelectDataset(dsId)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'bg-pacs-accent/15 text-pacs-accent border border-pacs-accent/40'
                      : 'text-pacs-sub hover:text-pacs-text border border-transparent'
                  }`}
                >
                  <span>{dsId === 'myops380' ? 'MyoPS380' : 'MyoPS++'}</span>
                  <span className="text-[10px] font-mono opacity-75">
                    {dsId === 'myops380' ? 'vox' : 'mm'}
                  </span>
                  {info && (
                    <span className="text-[10px] font-mono opacity-60 tabular-nums">
                      ({info.patient_count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Center/Right: Dataset-Scoped Model + Checkpoint Selector + Controls */}
      <div className="flex items-center gap-2">
        {/* Model selector */}
        <div className="flex items-center gap-1.5 bg-pacs-bg border border-pacs-border rounded px-2 py-1">
          <span className="text-[10px] uppercase tracking-wider text-pacs-muted font-medium">
            Model
          </span>
          <select
            value={selectedModelId}
            onChange={(e) => onSelectModel(e.target.value)}
            className="bg-transparent text-xs font-medium text-pacs-text focus:outline-none cursor-pointer pr-1"
            aria-label="Select segmentation model"
          >
            {models.length === 0 && <option value="">No models</option>}
            {models.map((m) => (
              <option key={m.model_id} value={m.model_id} className="bg-pacs-panel text-pacs-text">
                {m.display_name} {!m.ready ? '(No ckpt)' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Checkpoint selector */}
        <div className="flex items-center gap-1.5 bg-pacs-bg border border-pacs-border rounded px-2 py-1 max-w-[230px]">
          <span className="text-[10px] uppercase tracking-wider text-pacs-muted font-medium shrink-0">
            Weights
          </span>
          <select
            value={selectedCheckpoint}
            onChange={(e) => onSelectCheckpoint(e.target.value)}
            disabled={!currentModel || currentModel.checkpoints.length === 0}
            className="bg-transparent text-xs font-mono text-pacs-text focus:outline-none cursor-pointer truncate disabled:text-pacs-muted disabled:cursor-not-allowed"
            aria-label="Select checkpoint weights"
          >
            {!currentModel || currentModel.checkpoints.length === 0 ? (
              <option value="" className="bg-pacs-panel text-pacs-muted">
                Drop .pt in checkpoints/
              </option>
            ) : (
              currentModel.checkpoints.map((c) => (
                <option key={c.name} value={c.name} className="bg-pacs-panel text-pacs-text">
                  {c.name} ({c.size_mb} MB)
                </option>
              ))
            )}
          </select>
        </div>

        {/* Device badge */}
        <div
          className="hidden md:flex items-center gap-1 px-2 py-1 rounded bg-pacs-bg border border-pacs-border text-[11px] font-mono text-pacs-sub"
          title={catalog?.cuda_name ? `GPU: ${catalog.cuda_name}` : 'Inference running on CPU'}
        >
          <Cpu className="w-3.5 h-3.5 text-pacs-muted" />
          <span className="uppercase">{catalog?.device ?? 'CPU'}</span>
        </div>

        {/* Refresh catalog */}
        <button
          type="button"
          onClick={onRefreshCatalog}
          title="Rescan data/ and checkpoints/ folders"
          className="p-1.5 rounded bg-pacs-bg border border-pacs-border text-pacs-sub hover:text-pacs-text hover:border-pacs-borderStrong transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-pacs-accent' : ''}`} />
        </button>

        {/* Web / App 1-click PWA Install button or Desktop App indicator */}
        {isStandaloneApp ? (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-pacs-surface border border-pacs-borderStrong text-[11px] font-medium text-pacs-myo"
            title="Running in standalone App window mode"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>App Mode</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onInstallPwa}
            title={
              canInstallPwa
                ? 'Install as standalone Desktop/Mobile App (1-click PWA)'
                : 'Install as Desktop App via browser menu or run launch.py --mode app'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
              canInstallPwa
                ? 'bg-pacs-accent/15 text-pacs-accent border-pacs-accent/40 hover:bg-pacs-accent/25'
                : 'bg-pacs-surface text-pacs-sub border-pacs-border hover:text-pacs-text hover:border-pacs-borderStrong'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Install App</span>
          </button>
        )}
      </div>
    </header>
  );
};
