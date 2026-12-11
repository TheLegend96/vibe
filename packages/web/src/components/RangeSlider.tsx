import { useEffect, useRef } from 'react';

export interface ScrubberMarker {
  id: string;
  timeSec: number;
  endSec?: number;
  kind: 'auto' | 'user';
  label?: string;
}

interface RangeSliderProps {
  value: number;
  min?: number;
  max: number;
  step?: number;
  label: string;
  valueText?: string;
  alwaysThumb?: boolean;
  markers?: ScrubberMarker[];
  activeLoop?: { startMs: number; endMs: number } | null;
  onChange: (value: number) => void;
  className?: string;
}

export function RangeSlider({
  value,
  min = 0,
  max,
  step = 0.5,
  label,
  valueText,
  alwaysThumb = false,
  markers,
  activeLoop,
  onChange,
  className = '',
}: RangeSliderProps) {
  const ref = useRef<HTMLInputElement | null>(null);
  const safeMax = max > min ? max : min + 1;
  const clamped = Math.max(min, Math.min(safeMax, value));
  const span = safeMax - min;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--attr-min', String(min));
    el.style.setProperty('--attr-max', String(safeMax));
    el.style.setProperty('--control-value', String(clamped));
  }, [clamped, min, safeMax]);

  return (
    <div className={`relative flex items-center w-full ${className}`}>
      {/* Visual Best Part loop highlight & marker ticks aligned cleanly on the track */}
      {(markers?.length || activeLoop) && span > 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-1 overflow-visible" aria-hidden="true">
          {activeLoop && (
            <div
              className="absolute top-0 h-full rounded-full bg-[var(--accent)]/60"
              style={{
                left: `${Math.max(0, Math.min(100, ((activeLoop.startMs / 1000 - min) / span) * 100))}%`,
                width: `${Math.max(
                  1.5,
                  Math.min(100, (((activeLoop.endMs - activeLoop.startMs) / 1000) / span) * 100),
                )}%`,
              }}
            />
          )}
          {markers?.map((m) => {
            const pct = Math.max(0, Math.min(100, ((m.timeSec - min) / span) * 100));
            return (
              <span
                key={m.id}
                title={m.label}
                className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full ${
                  m.kind === 'user'
                    ? 'size-2 bg-[var(--accent)] ring-2 ring-[var(--bg-page)]'
                    : 'h-2 w-1 bg-white/55'
                }`}
                style={{ left: `${pct}%` }}
              />
            );
          })}
        </div>
      )}

      <input
        ref={ref}
        type="range"
        min={min}
        max={safeMax}
        step={step}
        value={clamped}
        aria-label={label}
        aria-valuetext={valueText}
        onChange={(e) => {
          const next = Number(e.currentTarget.value);
          e.currentTarget.style.setProperty('--control-value', String(next));
          onChange(next);
        }}
        className={`relative z-10 vibe-range ${alwaysThumb ? 'vibe-range-always' : ''}`}
      />
    </div>
  );
}
