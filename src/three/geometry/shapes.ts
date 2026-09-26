/**
 * Polygones 2D (Clipper) → formes Three.js extrudées avec anglage.
 */
import * as THREE from 'three'
import ClipperLib, { type Path, type Paths } from 'clipper-lib'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Pt = [number, number]
export type Poly = Pt[]

/*
 * Opérations booléennes et décalages : Clipper 1 (clipper-lib), éprouvé pour les
 * décalages à joints ronds. Coordonnées entières en µm.
 */
const S = 1000
/** Tolérance d'arc des congés (µm). */
const ARC_TOL = 2
const NZ = ClipperLib.PolyFillType.pftNonZero

const toPath = (p: Poly): Path => p.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }))
/** Supprime les éclats microscopiques produits par les opérations booléennes. */
const fromPaths = (ps: Paths): Poly[] =>
  ps.filter((p) => p.length > 2 && Math.abs(ClipperLib.Clipper.Area(p)) > 0.004 * S * S).map((p) => p.map((q) => [q.X / S, q.Y / S] as Pt))

function boolOp(type: number, a: Poly[], b: Poly[]): Poly[] {
  const c = new ClipperLib.Clipper()
  c.AddPaths(a.map(toPath), ClipperLib.PolyType.ptSubject, true)
  if (b.length) c.AddPaths(b.map(toPath), ClipperLib.PolyType.ptClip, true)
  const sol: Paths = []
  c.Execute(type, sol, NZ, NZ)
  return fromPaths(sol)
}

function inflate(paths: Paths, delta: number, endType: number): Paths {
  const co = new ClipperLib.ClipperOffset(2, ARC_TOL)
  co.AddPaths(paths, ClipperLib.JoinType.jtRound, endType)
  const sol: Paths = []
  co.Execute(sol, delta)
  return sol
}

export const circle = (cx: number, cy: number, r: number, n = 64): Poly =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt
  })

export const union = (polys: Poly[]) => boolOp(ClipperLib.ClipType.ctUnion, polys, [])
export const difference = (a: Poly[], b: Poly[]) => boolOp(ClipperLib.ClipType.ctDifference, a, b)
export const intersect = (a: Poly[], b: Poly[]) => boolOp(ClipperLib.ClipType.ctIntersection, a, b)
export const offset = (polys: Poly[], delta: number) => fromPaths(inflate(polys.map(toPath), delta * S, ClipperLib.EndType.etClosedPolygon))
/** Bras de largeur w entre deux points (extrémités arrondies). */
/** Rectangle à coins arrondis centré (w × h, rayon r). */
export function roundedRect(w: number, h: number, r: number): Poly {
  const pts: Pt[] = []
  const n = 10
  const corners: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, (3 * Math.PI) / 2],
  ]
  for (const [cx, cy, a0] of corners) for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(a0 + (i / n) * (Math.PI / 2)), cy + r * Math.sin(a0 + (i / n) * (Math.PI / 2))])
  return pts
}

export const capsule = (a: Pt, b: Pt, w: number) => fromPaths(inflate([toPath([a, b])], (w / 2) * S, ClipperLib.EndType.etOpenRound))
/** Congés concaves (fermeture morphologique). */
export const close = (p: Poly[], r: number) => offset(offset(p, r), -r)
/** Arrondi des angles saillants (ouverture morphologique). */
export const open = (p: Poly[], r: number) => offset(offset(p, -r), r)

const area = (p: Poly) => {
  let s = 0
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i]
    const [x2, y2] = p[(i + 1) % p.length]
    s += x1 * y2 - x2 * y1
  }
  return s / 2
}
const inside = (pt: Pt, poly: Poly) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

function rdp(p: Poly, eps: number): Poly {
  if (p.length < 3) return p
  const keep = new Uint8Array(p.length)
  keep[0] = keep[p.length - 1] = 1
  const stack: [number, number][] = [[0, p.length - 1]]
  while (stack.length) {
    const [i0, i1] = stack.pop()!
    const [ax, ay] = p[i0]
    const [bx, by] = p[i1]
    const dx = bx - ax
    const dy = by - ay
    const L = Math.hypot(dx, dy) || 1e-12
    let best = -1
    let bi = -1
    for (let i = i0 + 1; i < i1; i++) {
      const d = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / L
      if (d > best) {
        best = d
        bi = i
      }
    }
    if (best > eps) {
      keep[bi] = 1
      stack.push([i0, bi], [bi, i1])
    }
  }
  return p.filter((_, i) => keep[i])
}

/**
 * Simplifie un contour : supprime les points quasi alignés et trop rapprochés.
 * Indispensable avant l'anglage : sur des segments minuscules presque colinéaires,
 * le biseau de ExtrudeGeometry diverge et produit des pointes.
 */
export function simplify(p: Poly, eps = 0.003, minSeg = 0.03): Poly {
  if (p.length < 4) return p
  // contour fermé : on coupe au point le plus éloigné du premier, puis RDP sur chaque moitié
  let k = 1
  let far = 0
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1])
    if (d > far) {
      far = d
      k = i
    }
  }
  const pts = [...rdp(p.slice(0, k + 1), eps).slice(0, -1), ...rdp([...p.slice(k), p[0]], eps).slice(0, -1)]
  const out: Pt[] = []
  for (const pt of pts) {
    const last = out[out.length - 1]
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) >= minSeg) out.push(pt)
  }
  while (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < minSeg) out.pop()
  return out
}

/** Regroupe contours extérieurs et trous en THREE.Shape. */
export function toShapes(polys: Poly[], extraHoles: Poly[] = []): THREE.Shape[] {
  const outers = polys.filter((p) => area(p) > 0 && p.length > 2)
  const holes = [...polys.filter((p) => area(p) < 0 && p.length > 2), ...extraHoles.map((h) => (area(h) > 0 ? [...h].reverse() : h))]
  return outers.map((o) => {
    const s = new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x, y)))
    for (const h of holes) if (inside(h[0], o)) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))))
    return s
  })
}

export interface ExtrudeOpts {
  /** Anglage (mm). 0 = arêtes vives. */
  bevel?: number
  /** 'circular' : UV centrées pour les grains concentriques. */
  uv?: 'planar' | 'circular'
  uvRadius?: number
}

/**
 * Extrusion entre z0 et z1 (niveaux du mouvement). Groupe 0 = faces (finition),
 * groupe 1 = flancs et anglages (poli miroir).
 */
export function extrude(shapes: THREE.Shape[], z0: number, z1: number, opts: ExtrudeOpts = {}): THREE.BufferGeometry {
  const h = z1 - z0
  const bv = Math.min(opts.bevel ?? 0, h * 0.35)
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth: h - 2 * bv,
    bevelEnabled: bv > 0,
    bevelThickness: bv,
    bevelSize: bv,
    bevelOffset: -bv,
    bevelSegments: 1,
    curveSegments: 1,
  })
  geo.translate(0, 0, z0 + bv)
  if (opts.uv === 'circular') {
    const R = opts.uvRadius ?? 6.5
    const pos = geo.getAttribute('position')
    const uv = geo.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * R) + 0.5, pos.getY(i) / (2 * R) + 0.5)
    uv.needsUpdate = true
  }
  // normales lissées le long des courbes, vives sur les arêtes (faces ↔ anglage ↔ flanc)
  return toCreasedNormals(geo, (32 * Math.PI) / 180)
}

/** Fusion pour un matériau unique (les groupes d'origine sont perdus). */
export function merge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(geos, false)
  if (!g) throw new Error('Fusion de géométries impossible')
  return g
}

/** Solide de révolution autour de Z (profil [r, z]). */
export function lathe(profile: [number, number][], segments = 48): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    segments,
  )
  // Lathe tourne autour de Y : on bascule vers Z
  g.rotateX(Math.PI / 2)
  g.computeVertexNormals()
  return g
}
