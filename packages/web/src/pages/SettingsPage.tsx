import { ChevronDown, Download, RotateCcw, SlidersHorizontal, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { EQ_PRESETS, type EqPresetId } from '@/audio/eqPresets';
import { useAuthStatus, UserAvatar } from '@/components/ConnectDialog';
import { RangeSlider } from '@/components/RangeSlider';
import { UpdatePanel, useUpdateStatus } from '@/components/UpdateDialog';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import { FONT_CHOICE_LABELS, type FontChoice, TYPOGRAPHY_PRESETS } from '@/state/typography';

const SIMPLE_SOUND_PRESETS: Array<{ id: Exclude<EqPresetId, 'custom'>; label: string }> = [
  { id: 'flat', label: 'Flat' },
  { id: 'bass-boost', label: 'Deep Bass' },
  { id: 'vocal-focus', label: 'Vocals' },
  { id: 'late-night', label: 'Late Night' },
];

const CROSSFADE_OPTIONS = [
  { value: 0, label: 'Off' },
  { value: 3, label: '3s' },
  { value: 6, label: '6s' },
  { value: 10, label: '10s' },
] as const;

const FONT_KEYS = Object.keys(FONT_CHOICE_LABELS) as FontChoice[];

export function SettingsPage() {
  const auth = useAuthStatus();
  const { data: updateState } = useUpdateStatus();
  const setAuthModalOpen = usePlayerStore((s) => s.setAuthModalOpen);
  const toggleSidePanel = usePlayerStore((s) => s.toggleSidePanel);

  const crossfadeSec = useLibraryStore((s) => s.crossfadeSec);
  const autoPlayRadio = useLibraryStore((s) => s.autoPlayRadio);
  const videoEnabled = useLibraryStore((s) => s.videoEnabled);
  const equalizer = useLibraryStore((s) => s.equalizer);
  const typography = useLibraryStore((s) => s.typography);

  const setEqPreset = useLibraryStore((s) => s.setEqPreset);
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
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vibe-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Backup saved.');
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const { importedParts, importedPlaylists } = importBackupJson(text);
      setBackupNotice(`Restored ${importedParts} saved moment(s) and ${importedPlaylists} playlist(s).`);
    } catch {
      setBackupNotice('Could not read that backup file.');
    }
  };

  return (
    <div className="vibe-page-inner max-w-2xl pt-20 pb-8 flex flex-col gap-7 animate-fade-enter">
      <h1 className="vibe-heading text-[34px] md:text-[42px] font-semibold tracking-tight leading-none text-[var(--text-primary)]">Settings</h1>

      {/* Account */}
      <section className="flex flex-col gap-2.5">
        <h2 className="text-[13px] font-medium text-[var(--text-secondary)] px-1">Account</h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {auth.data?.signedIn ? (
              <UserAvatar src={auth.data.avatarUrl} name={auth.data.name} sizeClass="size-9" />
            ) : null}
            <div className="min-w-0">
              <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                {auth.data?.signedIn ? auth.data.name : 'Google Account'}
              </div>
              <div className="truncate text-[13px] text-[var(--text-secondary)] mt-0.5">
                {auth.data?.signedIn
                  ? auth.data.handle || 'Playlists and liked songs synced'
                  : 'Sync YouTube playlists and liked songs'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="shrink-0 h-9 rounded-full bg-white/[0.06] border border-[var(--hairline)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/[0.11] transition-colors"
          >
            {auth.data?.signedIn ? 'Manage' : 'Sign in'}
          </button>
        </div>
      </section>

      {/* Everyday Audio & Playback */}
      <section className="flex flex-col gap-2.5">
        <h2 className="text-[13px] font-medium text-[var(--text-secondary)] px-1">Playback</h2>
        <div className="divide-y divide-[var(--hairline)] rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)]">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <span className="text-[14px] font-medium text-[var(--text-primary)]">Sound profile</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {SIMPLE_SOUND_PRESETS.map((opt) => {
                const active = equalizer.preset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEqPreset(opt.id)}
                    className={`h-8 rounded-full px-3 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-solid)] text-[var(--accent-ink)]'
                        : 'bg-white/6 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <span className="text-[14px] font-medium text-[var(--text-primary)]">Crossfade</span>
            <div className="flex items-center gap-1 rounded-full bg-[var(--bg-page)] border border-[var(--hairline)] p-1">
              {CROSSFADE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCrossfadeSec(opt.value)}
                  className={`h-8 rounded-full px-3 text-[12px] font-medium tabular-nums transition-colors ${
                    crossfadeSec === opt.value
                      ? 'vibe-glass-lens text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 px-5 py-4 cursor-pointer">
            <span className="text-[14px] font-medium text-[var(--text-primary)]">Keep playing similar music</span>
            <input
              type="checkbox"
              role="switch"
              {...({ switch: '' } as Record<string, string>)}
              checked={autoPlayRadio}
              onChange={(e) => setAutoPlayRadio(e.currentTarget.checked)}
              className="vibe-switch"
            />
          </label>

          <label className="flex items-center justify-between gap-4 px-5 py-4 cursor-pointer">
            <span className="text-[14px] font-medium text-[var(--text-primary)]">Show music videos when available</span>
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

      {/* Library Backup */}
      <section className="flex flex-col gap-2.5">
        <h2 className="text-[13px] font-medium text-[var(--text-secondary)] px-1">Backup</h2>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[14px] font-medium text-[var(--text-primary)]">Playlists & saved moments</div>
            {backupNotice && <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">{backupNotice}</p>}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 h-9 rounded-full bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10"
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
              className="inline-flex items-center gap-1.5 h-9 rounded-full bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10"
            >
              <Upload size={14} strokeWidth={1.5} />
              <span>Import</span>
            </button>
          </div>
        </div>
      </section>

      {/* Progressive Disclosure: Granular Equalizer & Font Controls */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] overflow-hidden">
        <button
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.03] transition-colors"
        >
          <span>Advanced sound &amp; display</span>
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            className={`transition-transform duration-200 ${advancedOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {advancedOpen && (
          <div className="border-t border-[var(--hairline)] p-5 flex flex-col gap-6">
          {/* Audio DSP */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[var(--text-primary)]">Equalizer &amp; loudness</span>
              <button
                type="button"
                onClick={() => toggleSidePanel('eq')}
                className="inline-flex items-center gap-1.5 h-8 rounded-full bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-white/12 transition-colors"
              >
                <SlidersHorizontal size={13} strokeWidth={1.5} />
                <span>Open 10-band equalizer</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {EQ_PRESETS.map((p) => {
                const active = equalizer.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setEqPreset(p.id)}
                    className={`h-8 rounded-full px-3 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--accent-solid)] text-[var(--accent-ink)]'
                        : 'bg-white/6 text-[var(--text-secondary)] hover:bg-white/12 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between gap-4 pt-2 cursor-pointer">
              <span className="text-[13px] text-[var(--text-secondary)]">Loudness normalization</span>
              <input
                type="checkbox"
                role="switch"
                {...({ switch: '' } as Record<string, string>)}
                checked={equalizer.normalize}
                onChange={(e) => setEqNormalize(e.currentTarget.checked)}
                className="vibe-switch"
              />
            </label>
          </div>

          {/* Display / Fonts */}
          <div className="border-t border-[var(--hairline)] pt-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[var(--text-primary)]">Typography</span>
              <button
                type="button"
                onClick={resetTypography}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/6"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            </div>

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
                        ? 'vibe-glass-lens border-white/25'
                        : 'bg-[var(--bg-page)]/60 border-[var(--hairline)] hover:bg-white/5'
                    }`}
                  >
                    <div className="text-[12.5px] font-medium text-[var(--text-primary)]">{p.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">{p.subtitle}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] text-[var(--text-secondary)]">Body font</span>
                <select
                  value={typography.bodyFont}
                  onChange={(e) => updateTypography({ bodyFont: e.currentTarget.value as FontChoice })}
                  className="h-9 rounded-xl bg-[var(--bg-page)] border border-[var(--hairline-strong)] px-3 text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-white/40"
                >
                  {FONT_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {FONT_CHOICE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] text-[var(--text-secondary)]">Header font</span>
                <select
                  value={typography.headerFont}
                  onChange={(e) => updateTypography({ headerFont: e.currentTarget.value as 'same' | FontChoice })}
                  className="h-9 rounded-xl bg-[var(--bg-page)] border border-[var(--hairline-strong)] px-3 text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-white/40"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Text size</span>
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
                <span className="text-[12px] text-[var(--text-secondary)]">Spacing</span>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-page)] p-1 border border-[var(--hairline)]">
                  {(['tight', 'balanced', 'airy'] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => updateTypography({ spacing: sp })}
                      className={`h-8 rounded-lg text-[12px] font-medium capitalize transition-colors ${
                        typography.spacing === sp ? 'vibe-glass-lens text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] text-[var(--text-secondary)]">Weight</span>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-page)] p-1 border border-[var(--hairline)]">
                  {(['light', 'balanced', 'punchy'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => updateTypography({ headerWeight: w })}
                      className={`h-8 rounded-lg text-[12px] font-medium capitalize transition-colors ${
                        typography.headerWeight === w ? 'vibe-glass-lens text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          </div>
        )}
      </div>

      {/* Updates */}
      <section className="flex flex-col gap-2.5">
        <h2 className="text-[13px] font-medium text-[var(--text-secondary)] px-1">Updates</h2>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] px-5 py-4">
          <UpdatePanel />
        </div>
      </section>

      <div className="px-1 text-[12px] text-[var(--text-muted)]">
        Vibe {updateState?.currentVersion ?? '2.2.0'} · MIT License
      </div>
    </div>
  );
}
