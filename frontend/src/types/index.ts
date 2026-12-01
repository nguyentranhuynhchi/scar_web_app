export type DatasetId = 'myops380' | 'myopspp';

export interface CheckpointInfo {
  name: string;
  size_mb: number;
  path: string;
}

export interface ModelCatalogItem {
  model_id: string;
  display_name: string;
  dataset_id: DatasetId;
  input_size: [number, number];
  architecture_summary: string;
  checkpoints: CheckpointInfo[];
  ready: boolean;
  checkpoints_dir: string;
}

export interface DatasetCatalogItem {
  dataset_id: DatasetId;
  display_name: string;
  subtitle: string;
  distance_unit: 'voxel' | 'mm';
  data_dir: string;
  patient_count: number;
  models: ModelCatalogItem[];
}

export interface CatalogResponse {
  device: 'cuda' | 'cpu';
  cuda_name: string | null;
  datasets: DatasetCatalogItem[];
}

export interface PatientListItem {
  patient_id: string;
  dataset_id: DatasetId;
  num_slices: number;
  shape: [number, number, number];
  spacing: [number, number, number];
  spacing_unit: 'voxel' | 'mm';
  has_ground_truth: boolean;
  source_format: string;
}

export interface PatientsListResponse {
  dataset_id: DatasetId;
  display_name: string;
  distance_unit: 'voxel' | 'mm';
  data_dir: string;
  patients: PatientListItem[];
}

export interface SliceImages {
  index: number;
  bssfp: string;
  lge: string;
  t2w: string;
}

export interface MaskSliceItem {
  index: number;
  overlay: string;
  counts: {
    myo: number;
    edema: number;
    scar: number;
  };
}

export interface PatientPreviewResponse {
  patient_id: string;
  dataset_id: DatasetId;
  shape: [number, number, number];
  num_slices: number;
  spacing: [number, number, number];
  spacing_unit: 'voxel' | 'mm';
  has_ground_truth: boolean;
  source_format: string;
  slices: SliceImages[];
}

export interface PrimaryMetricCard {
  label: string;
  dice: number | null;
  hd95: number | null;
  iou: number | null;
  status: string;
  unit: 'voxel' | 'mm';
}

export interface RegionMetrics {
  dice: number | null;
  iou: number | null;
  precision: number | null;
  recall: number | null;
  hd95: number | null;
  asd: number | null;
  status: string;
  prediction_voxels: number;
  target_voxels: number;
  hd95_unit: 'voxel' | 'mm';
}

export interface EvaluationMetrics {
  protocol_id: string;
  distance_unit: 'voxel' | 'mm';
  spacing_used: [number, number, number] | null;
  primary: {
    scar: PrimaryMetricCard;
    edema_inclusive: PrimaryMetricCard;
    myocardial_ring: PrimaryMetricCard;
    avg_pathology: PrimaryMetricCard;
  };
  regions: Record<string, RegionMetrics>;
  avg_pathology: {
    dice: number | null;
    iou: number | null;
    hd95: number | null;
    asd: number | null;
    hd95_unit: 'voxel' | 'mm';
    definition: string;
  };
}

export interface TissueStats {
  voxel_counts: {
    background: number;
    normal_myocardium: number;
    edema: number;
    scar: number;
  };
  myocardium_total_voxels: number;
  scar_burden_pct: number;
  edema_inclusive_burden_pct: number;
  volumes_ml: Record<string, number> | null;
}

export interface SparseClassCoords {
  myo: number[];
  edema: number[];
  scar: number[];
}

export interface Volume3DPayload {
  shape: [number, number, number];
  spacing: [number, number, number];
  spacing_unit: 'voxel' | 'mm';
  prediction: SparseClassCoords;
  ground_truth: SparseClassCoords | null;
  has_ground_truth: boolean;
}

export interface PredictionResponse {
  run_id?: string;
  created_at?: string;
  dataset_id: DatasetId;
  dataset_name: string;
  patient_id: string;
  model_id: string;
  model_name: string;
  checkpoint_name: string;
  device: string;
  shape: [number, number, number];
  num_slices: number;
  spacing: [number, number, number];
  spacing_unit: 'voxel' | 'mm';
  distance_unit: 'voxel' | 'mm';
  has_ground_truth: boolean;
  inference_ms: number;
  metrics: EvaluationMetrics | null;
  prediction_stats: TissueStats;
  ground_truth_stats: TissueStats | null;
  slices: SliceImages[];
  prediction_slices: MaskSliceItem[];
  ground_truth_slices: MaskSliceItem[] | null;
  volume_3d: Volume3DPayload;
}

export interface HistorySummaryItem {
  id: string;
  created_at: string;
  dataset_id: DatasetId;
  patient_id: string;
  model_id: string;
  model_name: string;
  checkpoint_name: string;
  num_slices: number;
  inference_ms: number;
  has_ground_truth: boolean;
  distance_unit: 'voxel' | 'mm';
  scar_dice: number | null;
  scar_hd95: number | null;
  edema_incl_dice: number | null;
  edema_incl_hd95: number | null;
  myo_dice: number | null;
  myo_hd95: number | null;
  avg_path_dice: number | null;
  avg_path_hd95: number | null;
}

export type BaseSequenceKey = 'lge' | 'bssfp' | 't2w' | 'none';
