/**
 * Pièces procédurales (repère « mouvement » : XY vue cadran, z = niveau en mm).
 */
import * as THREE from 'three'
import { type Poly, type Pt, capsule, circle, close, difference, extrude, lathe, merge, open, simplify, toShapes, union } from './shapes'
import type { EscapementGeometry } from '../../engine/escapement/swissLever'
import type { CoAxialGeometry } from '../../engine/escapement/coAxial'
import { crossingHoles } from './gears'

// ---------------------------------------------------------------- pierres, vis

/** Rubis de pivot avec creusure d'huile ; dessus au niveau z = top. */
export function jewelGeometry(r = 0.48, top = 0, depth = 0.16) {
  const g = lathe(
    [
      [r, top - depth],
      [r, top - 0.02],
      [r - 0.03, top],
      [r * 0.48, top],
      [r * 0.26, top - 0.012],
      [0.05, top - 0.035],
      [0.05, top - depth],
      [r, top - depth],
    ],
    40,
  )
  return g
}

/** Noyure polie (chanfrein conique) autour d'une pierre. */
export function sinkGeometry(rIn = 0.48, rOut = 0.72, top = 0, depth = 0.07) {
  return lathe(
    [
      [rOut, top],
      [rIn, top - depth],
      [rIn, top - depth - 0.25],
    ],
    48,
  )
}

/** Tête de vis fendue (deux demi-têtes bombées + fond de fente). */
export function screwGeometry(r = 0.55, h = 0.24, slot = 0.11) {
  const a0 = Math.asin(slot / 2 / r)
  const arc = (from: number, to: number): Pt[] =>
    Array.from({ length: 33 }, (_, i) => {
      const a = from + ((to - from) * i) / 32
      return [r * Math.cos(a), r * Math.sin(a)] as Pt
    })
  const halves = toShapes([arc(a0, Math.PI - a0), arc(Math.PI + a0, 2 * Math.PI - a0)])
  const top = extrude(halves, h * 0.42, h, { bevel: 0.07 })
  const core = extrude(toShapes([circle(0, 0, r * 0.97, 40)]), 0, h * 0.44, { bevel: 0.02 })
  return merge([core, top])
}

const area = (p: Poly) => {
  let a = 0
  for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1]
  return a / 2
}

// ---------------------------------------------------------------- arbres

export function staffGeometry(z0: number, z1: number, r = 0.085) {
  const pr = r * 0.55
  const len = z1 - z0
  const pv = Math.min(0.18, len * 0.2)
  return lathe(
    [
      [0.001, z0],
      [pr, z0],
      [pr, z0 + pv],
      [r, z0 + pv + 0.03],
      [r, z1 - pv - 0.03],
      [pr, z1 - pv],
      [pr, z1],
      [0.001, z1],
    ],
    20,
  )
}

export function tubeGeometry(rIn: number, rOut: number, z0: number, z1: number) {
  return lathe(
    [
      [rIn, z0],
      [rOut, z0],
      [rOut, z1],
      [rIn, z1],
      [rIn, z0],
    ],
    40,
  )
}

// ---------------------------------------------------------------- aiguilles

function faceted(tris: [THREE.Vector3, THREE.Vector3, THREE.Vector3, 'up' | 'down' | 'side'][]) {
  const pos: number[] = []
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  for (const [a, b, c, dir] of tris) {
    e1.subVectors(b, a)
    e2.subVectors(c, a)
    const nz = e1.x * e2.y - e1.y * e2.x
    // « up » = face tournée vers le cadran → normale −z dans le repère mouvement
    const flip = dir === 'up' ? nz > 0 : dir === 'down' ? nz < 0 : false
    const [p, q, r] = flip ? [a, c, b] : [a, b, c]
    pos.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** Aiguille dauphine à arête centrale (les deux facettes accrochent la lumière). */
export function dauphineHand(length: number, level: number, width: number) {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const t = 0.07
  const ridge = 0.1
  const tail = V(0, -length * 0.12, level - ridge)
  const tip = V(0, length, level - ridge * 0.25)
  const r = V(width, length * 0.06, level)
  const l = V(-width, length * 0.06, level)
  const rb = V(width, length * 0.06, level + t)
  const lb = V(-width, length * 0.06, level + t)
  const tailb = V(0, -length * 0.12, level + t)
  const tipb = V(0, length, level + t)
  const hand = faceted([
    [tail, r, tip, 'up'],
    [tail, tip, l, 'up'],
    [tailb, tipb, rb, 'down'],
    [tailb, lb, tipb, 'down'],
    [r, rb, tip, 'side'],
    [rb, tipb, tip, 'side'],
    [l, tip, lb, 'side'],
    [lb, tip, tipb, 'side'],
    [r, tail, rb, 'side'],
    [rb, tail, tailb, 'side'],
    [l, lb, tail, 'side'],
    [lb, tailb, tail, 'side'],
  ])
  const hub = lathe(
    [
      [0.12, level + t],
      [0.5, level + t],
      [0.5, level - 0.02],
      [0.42, level - 0.1],
      [0.12, level - 0.1],
    ],
    32,
  )
  return merge([hand, hub].map(stripUV))
}

/** Trotteuse fine avec contrepoids. */
export function needleHand(length: number, level: number) {
  const outline: Pt[] = [
    [-0.05, -3.1],
    [-0.07, 0],
    [-0.018, length],
    [0.018, length],
    [0.07, 0],
    [0.05, -3.1],
  ]
  const needle = extrude(toShapes([outline]), level - 0.05, level, {})
  const cw = extrude(toShapes(union([circle(0, -2.7, 0.55, 40), circle(0, 0, 0.38, 32)])), level - 0.06, level, { bevel: 0.015 })
  const hub = lathe(
    [
      [0.09, level + 0.02],
      [0.3, level + 0.02],
      [0.3, level - 0.14],
      [0.09, level - 0.14],
    ],
    24,
  )
  return merge([needle, cw, hub].map(stripUV))
}

function stripUV(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g
  n.deleteAttribute('uv')
  n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2))
  return n
}

// ---------------------------------------------------------------- spiral

/**
 * Spiral plat qui « respire » : l'extrémité intérieure suit le balancier,
 * l'extérieure est tenue par le piton. Mis à jour chaque image sur le CPU.
 */
export class Hairspring {
  readonly geometry = new THREE.BufferGeometry()
  private readonly s: Float32Array
  private readonly theta0: Float32Array
  private readonly r0: Float32Array
  private readonly moving: Uint8Array
  private readonly pos: Float32Array
  private readonly nrm: Float32Array
  private readonly n: number
  private readonly pitch: number

  constructor(
    rIn: number,
    rOut: number,
    turns: number,
    private readonly z0: number,
    private readonly z1: number,
    private readonly thick = 0.032,
    studAngle = -Math.PI * 0.62,
  ) {
    const perTurn = 64
    const nSpiral = Math.round(turns * perTurn)
    const nTerm = 16
    this.n = nSpiral + 1 + nTerm
    this.s = new Float32Array(this.n)
    this.theta0 = new Float32Array(this.n)
    this.r0 = new Float32Array(this.n)
    this.moving = new Uint8Array(this.n)
    this.pitch = (rOut - rIn) / turns
    const thetaEnd = studAngle
    const thetaStart = thetaEnd - turns * 2 * Math.PI
    for (let i = 0; i <= nSpiral; i++) {
      const s = i / nSpiral
      this.s[i] = s
      this.theta0[i] = thetaStart + (thetaEnd - thetaStart) * s
      this.r0[i] = rIn + (rOut - rIn) * s
      this.moving[i] = 1
    }
    // courbe terminale : s'écarte vers le piton en passant entre les goupilles de raquette
    for (let j = 1; j <= nTerm; j++) {
      const i = nSpiral + j
      const t = j / nTerm
      this.s[i] = 1
      this.theta0[i] = thetaEnd + 0.55 * t
      this.r0[i] = rOut + 0.28 * Math.sin((t * Math.PI) / 2)
      this.moving[i] = 0
    }
    const verts = this.n * 8
    this.pos = new Float32Array(verts * 3)
    this.nrm = new Float32Array(verts * 3)
    const idx: number[] = []
    for (let i = 0; i < this.n - 1; i++) {
      for (let f = 0; f < 4; f++) {
        const a = i * 8 + f * 2
        const b = a + 1
        const c = a + 8
        const d = b + 8
        idx.push(a, c, b, b, c, d)
      }
    }
    this.geometry.setIndex(idx)
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage))
    this.update(0)
    this.geometry.computeBoundingSphere()
  }

  update(phi: number) {
    const { pos, nrm, z0, z1 } = this
    const h = this.thick / 2
    const breathe = (0.34 * this.pitch) / 5.2
    for (let i = 0; i < this.n; i++) {
      const s = this.s[i]
      const mv = this.moving[i]
      const th = this.theta0[i] + (mv ? phi * (1 - s) : 0)
      const r = this.r0[i] + (mv ? breathe * phi * s * (1 - s) * 4 : 0)
      const c = Math.cos(th)
      const sn = Math.sin(th)
      const ro = r + h
      const ri = r - h
      const k = i * 24
      // faces : extérieure, supérieure, intérieure, inférieure (2 sommets chacune)
      const faces: [number, number, number, number, number, number, number][] = [
        [ro, z0, ro, z1, c, sn, 0],
        [ro, z1, ri, z1, 0, 0, 1],
        [ri, z1, ri, z0, -c, -sn, 0],
        [ri, z0, ro, z0, 0, 0, -1],
      ]
      for (let f = 0; f < 4; f++) {
        const [ra, za, rb, zb, nx, ny, nz] = faces[f]
        const o = k + f * 6
        pos[o] = ra * c
        pos[o + 1] = ra * sn
        pos[o + 2] = za
        pos[o + 3] = rb * c
        pos[o + 4] = rb * sn
        pos[o + 5] = zb
        nrm[o] = nrm[o + 3] = nx
        nrm[o + 1] = nrm[o + 4] = ny
        nrm[o + 2] = nrm[o + 5] = nz
      }
    }
    this.geometry.getAttribute('position').needsUpdate = true
    this.geometry.getAttribute('normal').needsUpdate = true
  }

  get studPoint(): Pt {
    const i = this.n - 1
    return [this.r0[i] * Math.cos(this.theta0[i]), this.r0[i] * Math.sin(this.theta0[i])]
  }
}

// ---------------------------------------------------------------- balancier

export function balanceGeometry(R: number, z0: number, z1: number, arms = 3) {
  const rimW = Math.max(0.36, R * 0.085)
  const ring = toShapes([circle(0, 0, R, 160), [...circle(0, 0, R - rimW, 160)].reverse()])
  const rim = extrude(ring, z0, z1, { bevel: 0.035, uv: 'circular', uvRadius: 6.5 })
  const armParts: Poly[] = [circle(0, 0, 0.62, 40)]
  for (let i = 0; i < arms; i++) {
    const a = Math.PI / 2 + (i / arms) * Math.PI * 2
    armParts.push(...capsule([0, 0], [(R - rimW * 0.5) * Math.cos(a), (R - rimW * 0.5) * Math.sin(a)], 0.34))
  }
  const armShape = toShapes(close(union(armParts), 0.25), [circle(0, 0, 0.1, 20)])
  const armsG = extrude(armShape, z0 + 0.05, z0 + 0.16, { bevel: 0.03, uv: 'circular', uvRadius: 6.5 })
  return merge([rim, armsG])
}

/**
 * Écrou de réglage inertiel (balancier libre) : petit cylindre fendu vissé dans la serge,
 * orienté vers le centre ; le tourner déplace sa masse et ajuste la marche.
 */
export function inertiaNutGeometry(z0: number, z1: number, r = 0.27) {
  const body = extrude(toShapes([circle(0, 0, r, 28)]), z0, z1, { bevel: 0.03 })
  // fente de tournevis sur la face supérieure
  const slot = extrude(toShapes([[[-r, -0.035], [r, -0.035], [r, 0.035], [-r, 0.035]]]), z1 - 0.02, z1 + 0.005, {})
  return merge([body, slot])
}

/** Plateau (grand et petit) + cheville ; la cheville pointe vers −Y (vers l'ancre) à φ = 0. */
export function rollerGeometry(pinRadius: number, level: [number, number]) {
  const [a, b] = level
  const big = extrude(toShapes([circle(0, 0, pinRadius + 0.16, 48)], [circle(0, 0, 0.09, 16)]), a + 0.1, a + 0.16, { bevel: 0.015 })
  const safety = difference([circle(0, 0, pinRadius * 0.62, 48)], [circle(0, -pinRadius * 0.62, 0.13, 24)])
  const small = extrude(toShapes(safety, [circle(0, 0, 0.09, 16)]), a + 0.17, b, { bevel: 0.01 })
  return merge([big, small])
}

export function impulsePinGeometry(pinRadius: number, level: [number, number]) {
  const e: Pt[] = Array.from({ length: 24 }, (_, i) => {
    const t = (i / 24) * Math.PI * 2
    return [0.05 * Math.cos(t), -pinRadius + 0.06 * Math.sin(t)] as Pt
  })
  return extrude(toShapes([e]), level[0] - 0.06, level[0] + 0.16, {})
}

// ---------------------------------------------------------------- ancre

export function palletFork(g: EscapementGeometry, level: [number, number]) {
  const P = g.P
  const rel = (p: readonly [number, number]): Pt => [p[0] - P[0], p[1] - P[1]]
  const entry = g.entryStone.map(rel)
  const exit = g.exitStone.map(rel)
  const outerMid = (s: Pt[]): Pt => [(s[2][0] + s[3][0]) / 2, (s[2][1] + s[3][1]) / 2]
  const innerMid = (s: Pt[]): Pt => [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2]
  const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const slotY = g.leverLength - g.pinRadius
  const arms: Poly[] = [
    circle(0, 0, 0.42, 40),
    ...capsule([0, 0], lerp(innerMid(entry), outerMid(entry), 0.62), 0.5),
    ...capsule([0, 0], lerp(innerMid(exit), outerMid(exit), 0.62), 0.5),
    ...capsule([0, 0], [0, slotY - 0.25], 0.28),
    [
      [-0.36, slotY - 0.42],
      [0.36, slotY - 0.42],
      [0.3, slotY + 0.3],
      [-0.3, slotY + 0.3],
    ],
  ]
  let body = close(union(arms), 0.35)
  body = difference(body, [[[-0.085, slotY - 0.13], [0.085, slotY - 0.13], [0.085, slotY + 1], [-0.085, slotY + 1]], entry, exit])
  body = open(body, 0.04).map((p) => simplify(p, 0.0015, 0.012))
  const bodyG = extrude(toShapes(body, [circle(0, 0, 0.08, 16)]), level[0] + 0.1, level[1] + 0.08, { bevel: 0.03 })
  // les palettes sont décrites dans un ordre quelconque : on les oriente en « plein »
  const solid = (p: Pt[]) => (area(p) < 0 ? [...p].reverse() : p)
  const entryG = extrude(toShapes([solid(entry)]), level[0] - 0.04, level[1] + 0.1, {})
  const exitG = extrude(toShapes([solid(exit)]), level[0] - 0.04, level[1] + 0.1, {})
  return { body: bodyG, stones: merge([entryG, exitG]) }
}

// ---------------------------------------------------------------- co-axial

/**
 * Étages de l'échappement co-axial : petite roue côté cadran, grande roue côté ponts. Vue côté
 * cadran (vue « échappement »), la petite roue et la palette d'impulsion passent devant : les deux
 * impulsions restent visibles.
 */
export function coAxialTiers(level: [number, number]) {
  const [z0, z1] = level
  const t = 0.4 * (z1 - z0)
  return { small: [z0, z0 + t] as [number, number], large: [z1 - t, z1] as [number, number] }
}

/** Roue d'échappement co-axiale : deux dentures « en griffe » sur le même axe, ajourées. */
export function coAxialWheels(g: CoAxialGeometry, level: [number, number]) {
  const { large, small } = coAxialTiers(level)
  const orient = (p: Pt[]) => (area(p) < 0 ? [...p].reverse() : p)
  const largeHoles = [...crossingHoles(g.largeRoot - 0.13, 0.34, 5, 0.085, 0.2), circle(0, 0, 0.08, 24)]
  const largeG = extrude(toShapes([orient(g.largeOutline as Pt[])], largeHoles), large[0], large[1], { bevel: 0.012 })
  const smallHoles = [...crossingHoles(g.smallRoot - 0.12, 0.3, 5, 0.075, 0.5), circle(0, 0, 0.08, 24)]
  const smallG = extrude(toShapes([orient(g.smallOutline as Pt[])], smallHoles), small[0], small[1], { bevel: 0.01 })
  // moyeu entre les deux étages
  const hub = tubeGeometry(0.08, 0.3, large[1] - 0.01, small[0] + 0.01)
  return { large: largeG, small: smallG, hub }
}

/**
 * Ancre co-axiale (repère local : rotation γ + ψ) : deux palettes de repos qui descendent sur la
 * grande roue, une palette d'impulsion au niveau de la petite roue, une fourchette vers le
 * balancier. Le corps passe au-dessus de la grande roue (niveau de la petite).
 */
export function coAxialLever(g: CoAxialGeometry, level: [number, number]) {
  const { large, small } = coAxialTiers(level)
  // corps de l'ancre au niveau de la petite roue, sous la grande roue
  const bodyZ0 = small[0] + 0.06
  const top = Math.min(small[1] + 0.07, large[0] - 0.03)
  const slotY = g.leverLength - g.pinRadius
  const rot = g.forkAngle - Math.PI / 2
  const F = (x: number, y: number): Pt => [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]
  const P = (poly: readonly (readonly [number, number])[]) => poly.map(([x, y]) => [x, y] as Pt)
  const lockP = P(g.lockPlus)
  const lockM = P(g.lockMinus)
  const pallet = P(g.impulsePallet)
  const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const mid = (a: Pt, b: Pt): Pt => lerp(a, b, 0.5)
  // palettes de repos : [bout intérieur −θ, extérieur −θ, extérieur +θ, intérieur +θ]
  const outer = (s: Pt[]) => mid(s[1], s[2])
  const inner = (s: Pt[]) => mid(s[0], s[3])
  const arms: Poly[] = [
    circle(0, 0, 0.4, 40),
    ...capsule([0, 0], lerp(inner(lockP), outer(lockP), 0.75), 0.24),
    ...capsule([0, 0], lerp(inner(lockM), outer(lockM), 0.75), 0.24),
    // palette d'impulsion : [coin intérieur, bout extérieur, …] — le bras la tient par l'extérieur
    ...capsule([0, 0], lerp(pallet[0], pallet[1], 0.8), 0.2),
    ...capsule([0, 0], F(0, slotY - 0.25), 0.26),
    [F(-0.34, slotY - 0.42), F(0.34, slotY - 0.42), F(0.28, slotY + 0.28), F(-0.28, slotY + 0.28)],
  ]
  let body = close(union(arms), 0.3)
  const slot = [F(-0.085, slotY - 0.13), F(0.085, slotY - 0.13), F(0.085, slotY + 1), F(-0.085, slotY + 1)]
  body = difference(body, [slot, lockP, lockM, pallet])
  body = open(body, 0.035).map((p) => simplify(p, 0.0015, 0.012))
  const bodyG = extrude(toShapes(body, [circle(0, 0, 0.08, 16)]), bodyZ0, top, { bevel: 0.03 })
  const solid = (p: Pt[]) => (area(p) < 0 ? [...p].reverse() : p)
  // les palettes de repos montent jusqu'à la grande roue ; la palette d'impulsion reste à l'étage de la petite
  const locks = [lockP, lockM].map((s) => extrude(toShapes([solid(s)]), bodyZ0 - 0.02, large[1] + 0.02, {}))
  const imp = extrude(toShapes([solid(pallet)]), small[0] - 0.02, top + 0.02, {})
  return { body: bodyG, stones: merge([...locks, imp]) }
}

/**
 * Plateau d'ellipse ajouré du co-axial : un moyeu et un bras qui porte l'ellipse (pointant vers −Y
 * à φ = 0, comme `rollerGeometry`). Un disque plein cacherait, vue côté cadran, le plateau
 * d'impulsion et sa pierre, que la grande roue vient pousser.
 */
export function slimRollerGeometry(pinRadius: number, level: [number, number]) {
  const [a, b] = level
  const hub = extrude(toShapes([circle(0, 0, 0.3, 40)], [circle(0, 0, 0.09, 16)]), a + 0.1, b, { bevel: 0.012 })
  const arm = extrude(toShapes(union(capsule([0, 0], [0, -pinRadius + 0.02], 0.2))), a + 0.1, a + 0.17, { bevel: 0.01 })
  return merge([hub, arm])
}

/** Plateau d'impulsion du balancier co-axial (au niveau de la grande roue) et sa pierre. */
export function coAxialRoller(g: CoAxialGeometry, level: [number, number]) {
  const { large } = coAxialTiers(level)
  const disc = extrude(toShapes([circle(0, 0, g.rollerRadius, 72)], [circle(0, 0, 0.1, 16)]), large[0] + 0.01, large[1] - 0.01, { bevel: 0.015 })
  const solid = (p: Pt[]) => (area(p) < 0 ? [...p].reverse() : p)
  const stone = extrude(toShapes([solid(g.rollerStone.map(([x, y]) => [x, y] as Pt))]), large[0], large[1], {})
  return { disc, stone }
}

// ---------------------------------------------------------------- rotor

export function rotorGeometry(R: number, level: [number, number]) {
  const sector = (r0: number, r1: number, a0: number, a1: number): Poly => {
    const pts: Pt[] = []
    for (let i = 0; i <= 90; i++) {
      const a = a0 + ((a1 - a0) * i) / 90
      pts.push([r1 * Math.cos(a), r1 * Math.sin(a)])
    }
    for (let i = 90; i >= 0; i--) {
      const a = a0 + ((a1 - a0) * i) / 90
      pts.push([r0 * Math.cos(a), r0 * Math.sin(a)])
    }
    return pts
  }
  const span = (100 * Math.PI) / 180
  // le plateau s'arrête sous la masse périphérique (pas de faces confondues)
  const plate = open(close(union([sector(2.2, R - 0.9, -span, span), circle(0, 0, 2.9, 64)]), 1.6), 0.4).map((p) => simplify(p))
  const [z0, z1] = level
  const plateG = extrude(toShapes(plate, [circle(0, 0, 1.78, 48)]), z0 + 0.05, z1, { bevel: 0.06, uv: 'circular', uvRadius: 13 })
  const rim = open(union([sector(R - 1.75, R, -span, span)]), 0.35).map((p) => simplify(p))
  const rimG = extrude(toShapes(rim), z0 - 0.12, z1 + 0.1, { bevel: 0.08, uv: 'circular', uvRadius: 13 })
  return { plate: plateG, rim: rimG }
}

export function bearingGeometry(level: number) {
  const outer = tubeGeometry(1.2, 1.78, level - 0.2, level + 0.14)
  const inner = tubeGeometry(0.45, 0.93, level - 0.22, level + 0.12)
  const balls: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const b = new THREE.SphereGeometry(0.135, 16, 12)
    b.translate(1.065 * Math.cos(a), 1.065 * Math.sin(a), level - 0.03)
    balls.push(b)
  }
  return { outer, inner, balls: merge(balls.map((b) => b.toNonIndexed())) }
}

// ---------------------------------------------------------------- remontoir

/** Couronne moletée + tige, le long de +X, centrée sur y = 0 à z = level. */
export function crownAndStem(from: number, to: number, level: number) {
  const stem = new THREE.CylinderGeometry(0.28, 0.28, to - from, 20)
  stem.rotateZ(Math.PI / 2)
  stem.translate((from + to) / 2, 0, level)
  const flutes: Pt[] = []
  const n = 30
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2
    const r = i % 2 ? 1.9 : 2.02
    flutes.push([r * Math.cos(a), r * Math.sin(a)])
  }
  const body = extrude(toShapes([flutes]), 0, 2.1, { bevel: 0.08 })
  const cap = lathe(
    [
      [0.001, 2.1],
      [1.75, 2.1],
      [1.6, 2.35],
      [0.9, 2.5],
      [0.001, 2.53],
    ],
    48,
  )
  const neck = tubeGeometry(0.28, 0.8, -0.6, 0.02)
  const crown = merge([body, cap, neck].map((g) => stripUV(g)))
  crown.rotateY(Math.PI / 2)
  crown.translate(to, 0, level)
  return { stem, crown }
}

export function windingPinion(x: number, level: number, r = 0.42, teeth = 16) {
  const pts: Pt[] = []
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2
    const rr = i % 2 ? r * 0.8 : r
    pts.push([rr * Math.cos(a), rr * Math.sin(a)])
  }
  const g = extrude(toShapes([pts], [circle(0, 0, 0.2, 4)]), 0, 0.5, { bevel: 0.02 })
  g.rotateY(Math.PI / 2)
  g.translate(x - 0.25, 0, level)
  return g
}

/** Cliquet de rochet : doigt qui retombe de dent en dent. Pivot à l'origine. */
export function clickGeometry(toward: Pt, level: [number, number]) {
  const len = Math.hypot(toward[0], toward[1])
  const body = open(close(union([circle(0, 0, 0.55, 40), ...capsule([0, 0], [toward[0] * 0.92, toward[1] * 0.92], 0.42)]), 0.2), 0.06)
  const tip: Poly = [
    [toward[0] * 0.9, toward[1] * 0.9],
    [toward[0] * 1.02 + (toward[1] / len) * 0.12, toward[1] * 1.02 - (toward[0] / len) * 0.12],
    [toward[0] * 0.92 + (toward[1] / len) * 0.22, toward[1] * 0.92 - (toward[0] / len) * 0.22],
  ]
  return extrude(toShapes(union([...body, tip]).map((p) => simplify(p, 0.002, 0.015)), [circle(0, 0, 0.18, 20)]), level[0], level[1], { bevel: 0.04 })
}

// ---------------------------------------------------------------- amortisseur

export function shockAbsorber(top: number) {
  const setting = lathe(
    [
      [0.3, top],
      [0.72, top],
      [0.72, top + 0.06],
      [0.64, top + 0.1],
      [0.3, top + 0.1],
    ],
    48,
  )
  const cap = lathe(
    [
      [0.001, top + 0.11],
      [0.3, top + 0.11],
      [0.28, top + 0.13],
      [0.001, top + 0.135],
    ],
    32,
  )
  const lyrePts: [number, number][] = [
    [-0.42, -0.86],
    [-0.8, -0.35],
    [-0.86, 0.25],
    [-0.52, 0.78],
    [-0.14, 0.7],
    [0, 0.5],
    [0.14, 0.7],
    [0.52, 0.78],
    [0.86, 0.25],
    [0.8, -0.35],
    [0.42, -0.86],
  ]
  const curve = new THREE.CatmullRomCurve3(lyrePts.map(([x, y]) => new THREE.Vector3(x, y, top + 0.15)))
  const lyre = new THREE.TubeGeometry(curve, 96, 0.034, 8, false)
  return { setting, cap, lyre }
}

export { circle, toShapes, extrude, merge, union, difference, capsule, close, open }
