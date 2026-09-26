/**
 * Dentures horlogères (profil ogival, flancs radiaux — esprit NIHS 20-25).
 * Tous les contours sont centrés sur l'axe, dent n°0 sur +X.
 */
import { type Poly, type Pt, circle, difference, offset, simplify, union } from './shapes'

const P = (r: number, a: number): Pt => [r * Math.cos(a), r * Math.sin(a)]

/** Roue : dents ogivales, fond arrondi. */
export function wheelOutline(Z: number, m: number): Poly {
  const r = (m * Z) / 2
  const ra = r + 1.35 * m
  const rf = r - 1.6 * m
  const pitch = (2 * Math.PI) / Z
  const half = (0.72 * m) / r
  const pts: Pt[] = []
  for (let k = 0; k < Z; k++) {
    const c = k * pitch
    pts.push(P(rf, c - half), P(r, c - half))
    for (const t of [0.3, 0.55, 0.75, 0.9, 0.97]) pts.push(P(r + (ra - r) * t, c - half * Math.sqrt(1 - t * t)))
    pts.push(P(ra, c))
    for (const t of [0.97, 0.9, 0.75, 0.55, 0.3]) pts.push(P(r + (ra - r) * t, c + half * Math.sqrt(1 - t * t)))
    pts.push(P(r, c + half), P(rf, c + half))
    for (const q of [0.25, 0.5, 0.75]) pts.push(P(rf - 0.3 * m * Math.sin(Math.PI * q), c + half + (pitch - 2 * half) * q))
  }
  return pts
}

/** Pignon : ailes à flancs radiaux et tête en demi-cercle. */
export function pinionOutline(Z: number, m: number): Poly {
  const r = (m * Z) / 2
  const rf = r - 1.7 * m
  const w = 0.55 * m // demi-épaisseur d'aile
  const tipC = r + 0.2 * m
  const pitch = (2 * Math.PI) / Z
  const pts: Pt[] = []
  for (let k = 0; k < Z; k++) {
    const c = k * pitch
    const ca = Math.cos(c)
    const sa = Math.sin(c)
    const loc = (x: number, y: number): Pt => [x * ca - y * sa, x * sa + y * ca]
    pts.push(loc(rf, -w * (rf / r)), loc(tipC, -w))
    for (let i = 1; i < 8; i++) {
      const b = -Math.PI / 2 + (i / 8) * Math.PI
      pts.push(loc(tipC + w * Math.cos(b), w * Math.sin(b)))
    }
    pts.push(loc(tipC, w), loc(rf, w * (rf / r)))
    const a0 = c + (w * (rf / r)) / rf
    const a1 = c + pitch - (w * (rf / r)) / rf
    for (const q of [0.33, 0.66]) pts.push(P(rf * 0.97, a0 + (a1 - a0) * q))
  }
  return pts
}

/** Rochet : dents en dents de scie (le cliquet glisse sur le dos). */
export function ratchetOutline(Z: number, m: number): Poly {
  const r = (m * Z) / 2
  const ra = r + 0.9 * m
  const rf = r - 1.3 * m
  const pitch = (2 * Math.PI) / Z
  const pts: Pt[] = []
  for (let k = 0; k < Z; k++) {
    const c = k * pitch
    pts.push(P(rf, c), P(ra, c + pitch * 0.06), P(ra - 0.25 * m, c + pitch * 0.18))
    for (const q of [0.4, 0.65, 0.88]) pts.push(P(ra - (ra - rf) * (q * q), c + pitch * (0.18 + 0.8 * q)))
  }
  return pts
}

/** Trous des bras (croisillons) d'une roue. */
export function crossingHoles(rimInner: number, hub: number, arms: number, armWidth: number, phase = 0): Poly[] {
  if (arms <= 0 || rimInner - hub < 0.25) return []
  const holes: Poly[] = []
  for (let i = 0; i < arms; i++) {
    const a0 = phase + (i / arms) * Math.PI * 2
    const a1 = phase + ((i + 1) / arms) * Math.PI * 2
    const dO = armWidth / 2 / rimInner
    const dI = armWidth / 2 / hub
    const pts: Pt[] = []
    const n = 40
    for (let j = 0; j <= n; j++) pts.push(P(rimInner, a0 + dO + ((a1 - dO - (a0 + dO)) * j) / n))
    for (let j = n; j >= 0; j--) pts.push(P(hub, a0 + dI + ((a1 - dI - (a0 + dI)) * j) / n))
    // ouverture : arrondit les angles aux jonctions des bras
    const rounded = offset(offset([pts], -Math.min(0.12, (rimInner - hub) * 0.2)), Math.min(0.12, (rimInner - hub) * 0.2))
    holes.push(...rounded.map((p) => simplify(p, 0.0015, 0.015)))
  }
  return holes
}

export interface GearBlank {
  outline: Poly
  holes: Poly[]
  /** Rayon extérieur. */
  radius: number
}

export function wheelBlank(Z: number, m: number, arms = 4, bore = 0.09): GearBlank {
  const r = (m * Z) / 2
  const rf = r - 1.6 * m
  const rim = Math.max(0.18, 0.09 * r)
  const hub = Math.max(0.42, 0.15 * r)
  const holes = [...crossingHoles(rf - rim, hub, arms, Math.max(0.2, 0.075 * r), Math.PI / arms / 2), circle(0, 0, bore, 24)]
  return { outline: wheelOutline(Z, m), holes, radius: r + 1.35 * m }
}

/** Roue d'échappement à dents en massue ; `skeleton` : roue ajourée (serge et bras fins). */
export function escapeBlank(toothPoly: readonly (readonly [number, number])[], teeth: number, rootR: number, bore = 0.08, skeleton = false): GearBlank {
  const pitch = (2 * Math.PI) / teeth
  const pts: Pt[] = []
  // ordre angulaire croissant : dos (Br, mid, H), massue, flanc de repos (Lc → Fr), puis fond
  const [Fr, Lc, H, mid, Br] = toothPoly
  for (let k = 0; k < teeth; k++) {
    const a = k * pitch
    const rot = ([x, y]: readonly [number, number]): Pt => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
    pts.push(rot(Br), rot(mid), rot(H), rot(Lc), rot(Fr))
    const aFr = Math.atan2(Fr[1], Fr[0]) + a
    const aBrNext = Math.atan2(Br[1], Br[0]) + a + pitch
    for (const q of [0.2, 0.4, 0.6, 0.8]) pts.push(P(rootR, aFr + (aBrNext - aFr) * q))
  }
  const rimIn = rootR - (skeleton ? 0.1 : 0.16)
  const hub = skeleton ? 0.3 : 0.38
  const holes = [...crossingHoles(rimIn, hub, 5, skeleton ? 0.075 : 0.13, 0.3), circle(0, 0, bore, 24)]
  return { outline: pts, holes, radius: Math.max(...toothPoly.map(([x, y]) => Math.hypot(x, y))) }
}

export { union, difference }
