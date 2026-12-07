/**
 * Computes equal-power crossfade curves (`cos` fade-out and `sin` fade-in)
 * so perceived loudness stays constant across deck transitions.
 */
export function buildEqualPowerCurve(direction: 'in' | 'out', steps = 64): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(steps * 4));
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    curve[i] = direction === 'out' ? Math.cos((t * Math.PI) / 2) : Math.sin((t * Math.PI) / 2);
  }
  return curve;
}
