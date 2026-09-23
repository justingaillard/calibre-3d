export function fmtSpeed(s: number) {
  if (s >= 10) return `×${Math.round(s)}`
  if (s >= 1) return `×${s.toFixed(s < 2 ? 1 : 0).replace('.', ',')}`
  return `×${s.toPrecision(1).replace('.', ',')}`
}

export function fmtTime(sec: number) {
  const t = Math.floor(sec)
  const h = Math.floor(t / 3600) % 12 || 12
  const m = Math.floor(t / 60) % 60
  const s = t % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
