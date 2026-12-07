export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_FREQ_LABELS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'] as const;

export type EqPresetId =
  | 'flat'
  | 'vibe-studio'
  | 'bass-boost'
  | 'vocal-focus'
  | 'punch'
  | 'late-night'
  | 'acoustic'
  | 'custom';

export interface EqSettings {
  preset: EqPresetId;
  bands: number[]; // 10 gains in dB (-12..+12)
  preampDb: number;
  normalize: boolean;
}

export const EQ_PRESETS: Array<{ id: Exclude<EqPresetId, 'custom'>; label: string; bands: number[]; preampDb: number }> = [
  { id: 'flat', label: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preampDb: 0 },
  { id: 'vibe-studio', label: 'Vibe Studio', bands: [3, 2.5, 1, -0.5, -1, 0.5, 2, 3, 2.5, 2], preampDb: -1.5 },
  { id: 'bass-boost', label: 'Deep Bass', bands: [5.5, 5, 3.5, 1.5, 0, 0, 0.5, 1, 1.5, 1], preampDb: -2.5 },
  { id: 'vocal-focus', label: 'Vocals', bands: [-2, -1.5, -0.5, 1, 2.5, 3.5, 3.5, 2, 0.5, 0], preampDb: -1 },
  { id: 'punch', label: 'Club Punch', bands: [4.5, 4, 2, 0, -1, 0, 2.5, 4, 4.5, 3.5], preampDb: -2 },
  { id: 'late-night', label: 'Late Night', bands: [-2.5, -1.5, 0.5, 1.5, 2, 1.5, 1, -0.5, -1.5, -2.5], preampDb: 0 },
  { id: 'acoustic', label: 'Acoustic', bands: [1.5, 1, 0.5, 1, 2, 1.5, 2, 2.5, 2, 1.5], preampDb: -1 },
];

export const DEFAULT_EQ_SETTINGS: EqSettings = {
  preset: 'flat',
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  preampDb: 0,
  normalize: false,
};

export function clampGainDb(db: number): number {
  return Math.max(-12, Math.min(12, Math.round(db * 2) / 2));
}
