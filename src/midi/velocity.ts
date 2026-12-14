/** Velocity pelo volume cantado: `dinamica` controla quanto da variação cantada passa. */
export function velocity(velVoz: number, dinamica: number): number {
  const v = Math.min(1, Math.max(0, velVoz));
  const curva = Math.pow(v, 0.8);
  return Math.min(1, Math.max(0.08, 0.72 + (curva - 0.72) * dinamica));
}
