import { RotateCcw } from 'lucide-react';
import { EQ_FREQ_LABELS, EQ_PRESETS } from '@/audio/eqPresets';
import { useLibraryStore } from '@/state/store';
import { RangeSlider } from './RangeSlider';

export function EqualizerStudio() {
  const eq = useLibraryStore((s) => s.equalizer);
  const setEqPreset = useLibraryStore((s) => s.setEqPreset);
  const setEqBandGain = useLibraryStore((s) => s.setEqBandGain);
  const setEqPreamp = useLibraryStore((s) => s.setEqPreamp);
  const setEqNormalize = useLibraryStore((s) => s.setEqNormalize);
  const resetEq = useLibraryStore((s) => s.resetEq);

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto px-3.5 py-3 shelf-scroll">
      {/* Preset Pills */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[var(--text-secondary)]">
            Profile · <span className="text-[var(--text-primary)] capitalize">{eq.preset.replace('-', ' ')}</span>
          </span>
          <button
            type="button"
            onClick={resetEq}
            className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/6"
          >
            <RotateCcw size={12} strokeWidth={1.5} />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {EQ_PRESETS.map((p) => {
            const active = eq.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setEqPreset(p.id)}
                className={`h-8 rounded-full px-3 text-[11px] font-medium transition-colors ${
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
      </div>

      {/* 10-Band Equalizer Sliders */}
      <div className="rounded-xl bg-[var(--bg-page)]/75 border border-[var(--hairline)] p-3 flex flex-col gap-2">
        {EQ_FREQ_LABELS.map((freqLabel, idx) => {
          const val = eq.bands[idx] ?? 0;
          return (
            <div key={freqLabel} className="grid grid-cols-[36px_minmax(0,1fr)_42px] items-center gap-2.5">
              <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{freqLabel}</span>
              <RangeSlider
                min={-12}
                max={12}
                step={0.5}
                value={val}
                alwaysThumb
                label={`${freqLabel} Hz gain`}
                valueText={`${val > 0 ? '+' : ''}${val} dB`}
                onChange={(next) => setEqBandGain(idx, next)}
              />
              <span className="text-right text-[11px] tabular-nums text-[var(--text-secondary)]">
                {val > 0 ? `+${val}` : val}dB
              </span>
            </div>
          );
        })}
      </div>

      {/* Preamp & Loudness Normalizer */}
      <div className="rounded-xl bg-[var(--bg-page)]/75 border border-[var(--hairline)] p-3 flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-[var(--text-secondary)]">Preamp headroom</span>
            <span className="tabular-nums text-[var(--text-primary)]">
              {eq.preampDb > 0 ? `+${eq.preampDb}` : eq.preampDb} dB
            </span>
          </div>
          <RangeSlider
            min={-12}
            max={6}
            step={0.5}
            value={eq.preampDb}
            alwaysThumb
            label="Preamp headroom"
            valueText={`${eq.preampDb} dB`}
            onChange={setEqPreamp}
          />
        </div>

        <label className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--hairline)] cursor-pointer">
          <div>
            <div className="text-[12px] font-medium text-[var(--text-primary)]">Loudness normalizer</div>
            <div className="text-[11px] text-[var(--text-muted)]">Smooths peak jumps between tracks</div>
          </div>
          <input
            type="checkbox"
            role="switch"
            {...({ switch: '' } as Record<string, string>)}
            checked={eq.normalize}
            onChange={(e) => setEqNormalize(e.currentTarget.checked)}
            className="vibe-switch"
          />
        </label>
      </div>
    </div>
  );
}
