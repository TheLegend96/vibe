import { useEffect, useRef } from 'react';
import { playerEngine } from '@/audio/playerEngine';
import { usePlayerStore } from '@/state/store';

/**
 * Lightweight 60fps hairline audio spectrum strip driven by WebAudio AnalyserNode.
 * Pauses animation work cleanly when playback pauses or reduced motion is preferred.
 */
export function AudioSpectrum({ bars = 24, height = 22, className = '' }: { bars?: number; height?: number; className?: string }) {
  const playing = usePlayerStore((s) => s.playing);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = bars * 5;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const data = new Uint8Array(new ArrayBuffer(64));
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const hasData = playing && !reduced && playerEngine.getSpectrumData(data);

      for (let i = 0; i < bars; i++) {
        const bin = hasData ? data[Math.min(data.length - 1, Math.floor((i / bars) * 38) + 1)] : 0;
        const idleCurve = 0.22 + 0.18 * Math.sin((i / Math.max(1, bars - 1)) * Math.PI);
        const ratio = hasData && bin > 2 ? Math.max(0.18, bin / 255) : idleCurve;
        const barH = Math.max(4, Math.round(ratio * (height - 2)));
        const x = i * 5;
        const y = Math.round((height - barH) / 2);
        ctx.fillStyle = hasData && bin > 2
          ? `rgba(179, 136, 255, ${0.42 + ratio * 0.55})`
          : 'rgba(179, 136, 255, 0.28)';
        ctx.beginPath();
        ctx.roundRect(x, y, 2.5, barH, 1.5);
        ctx.fill();
      }

      if (playing && !reduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [bars, height, playing]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: bars * 5, height }}
      className={`shrink-0 pointer-events-none ${className}`}
      aria-hidden="true"
    />
  );
}
