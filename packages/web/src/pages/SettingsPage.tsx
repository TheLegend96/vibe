import { Download, RotateCcw, SlidersHorizontal, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAuthStatus } from '@/components/ConnectDialog';
import { RangeSlider } from '@/components/RangeSlider';
import { isDesktopApp } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import { FONT_CHOICE_LABELS, type FontChoice, TYPOGRAPHY_PRESETS } from '@/state/typography';

const CROSSFADE_OPTIONS = [
  { value: 0, label: 'Off' },
  { value: 3, label: '3s' },
  { value: 6, label: '6s' },
  { value: 10, label: '10s' },
] as const;

const FONT_KEYS = Object.keys(FONT_CHOICE_LABELS) as FontChoice[];

export function SettingsPage() {
  const auth = useAuthStatus();
  const desktop = isDesktopApp();
  const setAuthModalOpen = usePlayerStore((s) => s.setAuthModalOpen);
  const toggleSidePanel = usePlayerStore((s) => s.toggleSidePanel);

  const crossfadeSec = useLibraryStore((s) => s.crossfadeSec);
  const autoPlayRadio = useLibraryStore((s) => s.autoPlayRadio);
  const videoEnabled = useLibraryStore((s) => s.videoEnabled);
  const equalizer = useLibraryStore((s) => s.equalizer);
  const typography = useLibraryStore((s) => s.typography);

  const setCrossfadeSec = useLibraryStore((s) => s.setCrossfadeSec);
  const setAutoPlayRadio = useLibraryStore((s) => s.setAutoPlayRadio);
  const setVideoEnabled = useLibraryStore((s) => s.setVideoEnabled);
  const setEqNormalize = useLibraryStore((s) => s.setEqNormalize);
  const setTypographyPreset = useLibraryStore((s) => s.setTypographyPreset);
  const updateTypography = useLibraryStore((s) => s.updateTypography);
  const resetTypography = useLibraryStore((s) => s.resetTypography);
  const exportBackupJson = useLibraryStore((s) => s.exportBackupJson);
  const importBackupJson = useLibraryStore((s) => s.importBackupJson);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vibe-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Exported playlists, likes, Best Parts, EQ, and fonts.');
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const { importedParts, importedPlaylists } = importBackupJson(text);
      setBackupNotice(`Imported ${importedParts} best part(s) and ${importedPlaylists} playlist(s).`);
    } catch {
      setBackupNotice('Invalid Vibe backup JSON file.');
    }
  };

  return (
    <div className="vibe-page-inner max-w-3xl pt-20 pb-8 flex flex-col gap-8 animate-fade-enter">
      <h1 className="vibe-heading text-[32px] tracking-tight text-[var(--text-primary)]">Settings</h1>

      {/* Account */}
      <section className="flex flex-col gap-3">
        <h2 className="vibe-heading text-[14px] text-[var(--text-secondary)]">YouTube Music</h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-5">
          <div>
            <div className="text-[14px] font-medium text-[var(--text-primary)]">
              {auth.data?.signedIn ? `Signed in as ${auth.data.name}` : 'Not signed in'}
            </div>
            <div className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              Optional personal account sync for playlists, liked songs, and age-restricted tracks.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="shrink-0 h-9 rounded-xl bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10"
          >
            {auth.data?.signedIn ? 'Manage' : 'Connect'}
          </button>
        </div>
      </section>

      {/* Typography Studio (from Vibe Appearance -> Font) */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="vibe-heading text-[14px] text-[var(--text-secondary)]">Typography Studio</h2>
          <button
            type="button"
            onClick={resetTypography}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/6"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-5 flex flex-col gap-5">
          {/* Live Specimen Preview */}
          <div className="rounded-xl bg-[var(--bg-page)] border border-[var(--hairline)] p-4 flex flex-col gap-1">
            <div className="vibe-heading text-[22px] tracking-tight text-[var(--text-primary)]">
              Every verse lands in focus
            </div>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Live typography across headers, shelves, lyrics, and your Best Parts collection.
            </p>
          </div>

          {/* Quick Pairings */}
          <div className="flex flex-col gap-2">
            <div className="text-[13px] font-medium text-[var(--text-primary)]">Quick pairings</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TYPOGRAPHY_PRESETS.map((p) => {
                const active = typography.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setTypographyPreset(p.id)}
                    className={`rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/50'
                        : 'bg-[var(--bg-page)]/60 border-[var(--hairline)] hover:bg-white/5'
                    }`}
                  >
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">{p.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">{p.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Body & Header Font Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Body font</span>
              <select
                value={typography.bodyFont}
                onChange={(e) => updateTypography({ bodyFont: e.currentTarget.value as FontChoice })}
                className="h-9 rounded-xl bg-[var(--bg-page)] border border-[var(--hairline-strong)] px-3 text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              >
                {FONT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {FONT_CHOICE_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">Header font</span>
              <select
                value={typography.headerFont}
                onChange={(e) => updateTypography({ headerFont: e.currentTarget.value as 'same' | FontChoice })}
                className="h-9 rounded-xl bg-[var(--bg-page)] border border-[var(--hairline-strong)] px-3 text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              >
                <option value="same">Same as body</option>
                {FONT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {FONT_CHOICE_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Scale, Tracking & Weight */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-[12px]">
                <span className="text-[var(--text-secondary)]">Text scale</span>
                <span className="tabular-nums text-[var(--text-primary)]">{Math.round(typography.scale * 100)}%</span>
              </div>
              <RangeSlider
                min={0.85}
                max={1.15}
                step={0.01}
                value={typography.scale}
                alwaysThumb
                label="Text scale"
                onChange={(v) => updateTypography({ scale: v })}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] text-[var(--text-secondary)]">Letter spacing</span>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-page)] p-1 border border-[var(--hairline)]">
                {(['tight', 'balanced', 'airy'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => updateTypography({ spacing: sp })}
                    className={`h-8 rounded-lg text-[12px] font-medium capitalize transition-colors ${
                      typography.spacing === sp ? 'bg-[var(--bg-raised)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] text-[var(--text-secondary)]">Header weight</span>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-page)] p-1 border border-[var(--hairline)]">
                {(['light', 'balanced', 'punchy'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => updateTypography({ headerWeight: w })}
                    className={`h-8 rounded-lg text-[12px] font-medium capitalize transition-colors ${
                      typography.headerWeight === w ? 'bg-[var(--bg-raised)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Playback & Audio DSP */}
      <section className="flex flex-col gap-3">
        <h2 className="vibe-heading text-[14px] text-[var(--text-secondary)]">Audio and playback</h2>
        <div className="divide-y divide-[var(--hairline)] rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)]">
          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <div className="text-[14px] font-medium text-[var(--text-primary)]">10-Band Audio Equalizer</div>
              <div className="text-[13px] text-[var(--text-secondary)] mt-0.5 capitalize">
                Current profile: {equalizer.preset.replace('-', ' ')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleSidePanel('eq')}
              className="inline-flex items-center gap-2 h-9 rounded-xl bg-[var(--accent-soft)] px-4 text-[13px] font-medium text-[var(--accent)] hover:bg-[var(--accent-solid)] hover:text-white transition-colors"
            >
              <SlidersHorizontal size={14} strokeWidth={1.5} />
              <span>Open EQ Studio</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <div className="text-[14px] font-medium text-[var(--text-primary)]">Crossfade transitions</div>
              <div className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                Equal-power WebAudio blend between standard queued tracks.
              </div>
            </div>
            <div className="flex items-center gap-1 rounded-full bg-[var(--bg-page)] border border-[var(--hairline)] p-1">
              {CROSSFADE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCrossfadeSec(opt.value)}
                  className={`h-8 rounded-full px-3.5 text-[12px] font-medium tabular-nums transition-colors ${
                    crossfadeSec === opt.value
                      ? 'bg-[var(--bg-raised)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <div className="text-[14px] font-medium text-[var(--text-primary)]">Loudness normalizer</div>
              <div className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                Balances level differences across tracks with dynamic compression.
              </div>
            </div>
            <input
              type="checkbox"
              role="switch"
              {...({ switch: '' } as Record<string, string>)}
              checked={equalizer.normalize}
              onChange={(e) => setEqNormalize(e.currentTarget.checked)}
              className="vibe-switch"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <div className="text-[14px] font-medium text-[var(--text-primary)]">AutoPlay radio</div>
              <div className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                Automatically queue similar tracks when your standard queue finishes.
              </div>
            </div>
            <input
              type="checkbox"
              role="switch"
              {...({ switch: '' } as Record<string, string>)}
              checked={autoPlayRadio}
              onChange={(e) => setAutoPlayRadio(e.currentTarget.checked)}
              className="vibe-switch"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <div className="text-[14px] font-medium text-[var(--text-primary)]">Music video streams</div>
              <div className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                Load synchronized HD video tracks inside Now Playing when available.
              </div>
            </div>
            <input
              type="checkbox"
              role="switch"
              {...({ switch: '' } as Record<string, string>)}
              checked={videoEnabled}
              onChange={(e) => setVideoEnabled(e.currentTarget.checked)}
              className="vibe-switch"
            />
          </label>
        </div>
      </section>

      {/* Backup & Restore */}
      <section className="flex flex-col gap-3">
        <h2 className="vibe-heading text-[14px] text-[var(--text-secondary)]">Backup and library</h2>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[14px] font-medium text-[var(--text-primary)]">Local snapshot</div>
            <div className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              Export or merge Playlists, Likes, Saved Best Parts, EQ, and Typography settings.
            </div>
            {backupNotice && <p className="text-[12px] text-[var(--accent)] mt-1">{backupNotice}</p>}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 h-9 rounded-xl bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10"
            >
              <Download size={14} strokeWidth={1.5} />
              <span>Export</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => void handleImportFile(e.currentTarget.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 rounded-xl bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10"
            >
              <Upload size={14} strokeWidth={1.5} />
              <span>Import</span>
            </button>
          </div>
        </div>
      </section>

      {/* Engine & About */}
      <section className="flex flex-col gap-3">
        <h2 className="vibe-heading text-[14px] text-[var(--text-secondary)]">Engine and license</h2>
        <div className="divide-y divide-[var(--hairline)] rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)]">
          <div className="flex items-center justify-between gap-4 p-5">
            <div className="text-[14px] font-medium text-[var(--text-primary)]">Streaming backend</div>
            <div className="text-[13px] text-[var(--text-secondary)]">
              {desktop ? 'Vibe Desktop Engine · Active' : 'Vibe Local Proxy · Active'}
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 p-5">
            <div className="text-[14px] font-medium text-[var(--text-primary)]">Version and license</div>
            <div className="text-[13px] text-[var(--text-secondary)]">Vibe 2.1.0 · MIT License</div>
          </div>
        </div>
      </section>
    </div>
  );
}
