export type FontChoice = 'system' | 'geist' | 'satoshi' | 'anek' | 'anek-wide' | 'serif' | 'mono';

export type TypographyPresetId = 'vibe-studio' | 'soft-minimal' | 'editorial' | 'apple-clean' | 'custom';

export interface TypographySettings {
  preset: TypographyPresetId;
  bodyFont: FontChoice;
  headerFont: 'same' | FontChoice;
  scale: number; // 0.85..1.15
  spacing: 'tight' | 'balanced' | 'airy';
  headerWeight: 'light' | 'balanced' | 'punchy';
}

export const DEFAULT_TYPOGRAPHY: TypographySettings = {
  preset: 'apple-clean',
  bodyFont: 'system',
  headerFont: 'same',
  scale: 1,
  spacing: 'balanced',
  headerWeight: 'balanced',
};

export const TYPOGRAPHY_PRESETS: Array<{
  id: Exclude<TypographyPresetId, 'custom'>;
  label: string;
  subtitle: string;
  settings: Omit<TypographySettings, 'preset'>;
}> = [
  {
    id: 'vibe-studio',
    label: 'Vibe Studio',
    subtitle: 'Anek Latin headers + Geist body',
    settings: { bodyFont: 'geist', headerFont: 'anek-wide', scale: 1, spacing: 'balanced', headerWeight: 'punchy' },
  },
  {
    id: 'soft-minimal',
    label: 'Soft Minimal',
    subtitle: 'Geometric Satoshi throughout',
    settings: { bodyFont: 'satoshi', headerFont: 'same', scale: 1, spacing: 'balanced', headerWeight: 'balanced' },
  },
  {
    id: 'editorial',
    label: 'Editorial',
    subtitle: 'Anek Latin display + crisp Geist',
    settings: { bodyFont: 'geist', headerFont: 'anek', scale: 1.02, spacing: 'airy', headerWeight: 'balanced' },
  },
  {
    id: 'apple-clean',
    label: 'SF Clean',
    subtitle: 'Native macOS system typography',
    settings: { bodyFont: 'system', headerFont: 'same', scale: 1, spacing: 'balanced', headerWeight: 'balanced' },
  },
];

export const FONT_CHOICE_LABELS: Record<FontChoice, string> = {
  system: 'macOS System (SF Pro)',
  geist: 'Geist',
  satoshi: 'Satoshi',
  anek: 'Anek Latin',
  'anek-wide': 'Anek Latin Wide',
  serif: 'New York Serif',
  mono: 'SF Mono',
};

function fontStack(choice: FontChoice): string {
  switch (choice) {
    case 'geist':
      return '"VibeGeist", -apple-system, BlinkMacSystemFont, sans-serif';
    case 'satoshi':
      return '"VibeSatoshi", -apple-system, BlinkMacSystemFont, sans-serif';
    case 'anek':
    case 'anek-wide':
      return '"VibeAnek", -apple-system, BlinkMacSystemFont, sans-serif';
    case 'serif':
      return '"New York", ui-serif, Georgia, serif';
    case 'mono':
      return '"SF Mono", ui-monospace, monospace';
    default:
      return '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif';
  }
}

export function applyTypographyToDocument(settings: TypographySettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const effectiveHeader = settings.headerFont === 'same' ? settings.bodyFont : settings.headerFont;

  root.style.setProperty('--font-body', fontStack(settings.bodyFont));
  root.style.setProperty('--font-heading', fontStack(effectiveHeader));
  root.style.setProperty('--font-scale', String(Math.max(0.85, Math.min(1.15, settings.scale || 1))));
  root.style.setProperty(
    '--font-tracking',
    settings.spacing === 'tight' ? '-0.02em' : settings.spacing === 'airy' ? '0.02em' : '-0.005em',
  );
  root.style.setProperty(
    '--heading-weight',
    settings.headerWeight === 'light' ? '400' : settings.headerWeight === 'punchy' ? '600' : '500',
  );
  root.style.setProperty('--heading-width', effectiveHeader === 'anek-wide' ? '"wdth" 115' : '"wdth" 100');
}
