/**
 * Génération des ponts à partir des pivots qu'ils tiennent :
 * disques autour des pivots et des pieds, bras selon un arbre couvrant minimal,
 * congés (fermeture), dégagements (balancier, autres ponts), arrondis (ouverture).
 */
import type { BridgeDef } from '../../engine/types'
import type { CompiledMovement } from '../../engine/compile'
import { plateOutline } from '../../engine/plate'
import { type Poly, type Pt, capsule, circle, close, difference, intersect, offset, open, simplify, union } from './shapes'

export interface BridgeShape {
  def: BridgeDef
  polys: Poly[]
  pivots: { id: string; at: Pt }[]
}

export function resolvePoint(cm: CompiledMovement, ref: string): Pt {
  if (ref === '@balance') return cm.frame.B as Pt
  if (ref === '@pallet') return cm.frame.P as Pt
  if (ref === '@cock-foot') {
    const holder = cm.def.bridges.find((b) => b.holds.includes('@balance'))
    if (!holder) throw new Error('Pas de pont de balancier')
    return holder.feet[0]
  }
  const a = cm.byId.get(ref)
  if (!a) throw new Error(`Point inconnu : ${ref}`)
  return a.pos as Pt
}

function mst(points: Pt[]): [Pt, Pt][] {
  const inTree = [0]
  const edges: [Pt, Pt][] = []
  while (inTree.length < points.length) {
    let best: [number, number, number] = [-1, -1, Infinity]
    for (const i of inTree)
      for (let j = 0; j < points.length; j++) {
        if (inTree.includes(j)) continue
        const d = Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1])
        if (d < best[2]) best = [i, j, d]
      }
    inTree.push(best[1])
    edges.push([points[best[0]], points[best[1]]])
  }
  return edges
}

export function buildBridges(cm: CompiledMovement): BridgeShape[] {
  const plate = offset([plateOutline(cm.def).map(([x, y]) => [x, y] as Pt)], -0.25)
  const out: BridgeShape[] = []
  for (const def of cm.def.bridges) {
    const pivots = def.holds.map((id) => ({ id, at: resolvePoint(cm, id) }))
    const w = def.width ?? 1.8
    let polys: Poly[]
    if (def.kind === 'cock') {
      // coq : tête ronde sur le balancier, bras galbé jusqu'au pied vissé
      const head = pivots[0].at
      const foot = def.feet[0]
      const parts: Poly[] = [circle(head[0], head[1], 1.75), circle(foot[0], foot[1], 1.55)]
      const n = 16
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const r = 1.4 - 0.5 * Math.sin(Math.PI * t) + 0.1 * t
        parts.push(circle(head[0] + (foot[0] - head[0]) * t, head[1] + (foot[1] - head[1]) * t, r, 40))
      }
      polys = close(union(parts), 0.9)
    } else if (def.kind === 'balance-bridge') {
      // pont traversant : bande d'un pied à l'autre en passant par l'axe du balancier,
      // bossage rond au centre (pierre et amortisseur), pieds élargis
      const head = pivots[0].at
      const [fa, fb] = def.feet
      const parts: Poly[] = [circle(head[0], head[1], w * 0.78, 64), circle(fa[0], fa[1], w * 0.62), circle(fb[0], fb[1], w * 0.62)]
      parts.push(...capsule(fa, head, w * 0.82), ...capsule(head, fb, w * 0.82))
      polys = close(union(parts), w * 0.9)
    } else {
      const parts: Poly[] = []
      for (const p of pivots) parts.push(circle(p.at[0], p.at[1], Math.max(w * 0.62, 1.05)))
      for (const f of def.feet) parts.push(circle(f[0], f[1], w * 0.6))
      for (const pad of def.pads ?? []) {
        const c = resolvePoint(cm, pad.at)
        parts.push(circle(c[0], c[1], pad.radius, 128))
      }
      for (const [a, b] of mst([...pivots.map((p) => p.at), ...def.feet])) parts.push(...capsule(a, b, w))
      polys = close(union(parts), Math.max(1.4, w * 0.75))
    }
    // dégagements : autres ponts (avec un jour), disques interdits
    for (const av of def.avoid ?? []) {
      const other = typeof av.at === 'string' ? out.find((o) => o.def.id === av.at) : undefined
      if (other) {
        polys = difference(polys, offset(other.polys, av.radius))
        continue
      }
      const c = typeof av.at === 'string' ? resolvePoint(cm, av.at) : av.at
      polys = difference(polys, [circle(c[0], c[1], av.radius, 128)])
    }
    polys = intersect(polys, plate)
    polys = open(polys, 0.35).map((p) => simplify(p))
    out.push({ def, polys, pivots })
  }
  return out
}
