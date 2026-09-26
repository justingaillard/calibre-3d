/**
 * Indicateur de réserve de marche (vue côté ponts).
 *
 * Le ressort de barillet est tendu entre l'arbre (remontage) et le tambour (qui entraîne le rouage).
 * La réserve est donc la DIFFÉRENCE entre les tours donnés à l'arbre et ceux rendus par le tambour :
 * un différentiel planétaire la calcule. Son planétaire est mené par le rochet (via un renvoi, même
 * sens que l'arbre), sa couronne par le tambour (sens contraire) ; avec 15 × 40/12 = 35 × 80/56 = 50,
 * le porte-satellites tourne exactement de (arbre − tambour), puis deux réductions (2 et 6) mènent
 * l'aiguille : 9 tours armés (72 h) = trois quarts de tour d'aiguille.
 *
 * Le ressort est dessiné tel qu'il se range : détendu, ses spires s'appuient contre la paroi du
 * tambour ; armé, elles s'enroulent serrées autour de l'arbre (longueur de lame conservée).
 */
import * as THREE from 'three'
import type { MechanismControl, MechanismFactory } from '../types'
import { Builder, TAU, deg, polar, circle, internalTeeth, flowArrow, printedTexture, printMaterial, textAt, capsule, union, crossingHoles } from '../kit'
import { simplify, lathe, type Poly, type Pt } from '../../three/geometry/shapes'
import { ratchetOutline } from '../../three/geometry/gears'
import * as P from '../../three/geometry/parts'
import { durationFr } from '../time'

// ------------------------------------------------------------------ implantation et rapports
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k]
const unit = (a: number): Pt => [Math.cos(a), Math.sin(a)]

const M1 = 0.12 // tambour, rochet, renvoi, couronne du différentiel
const M2 = 0.08 // différentiel et réductions
const Z_DRUM = 80
const Z_CPIN = 10
const Z_CENTER = 72
const Z_RATCHET = 40
const Z_CROWNW = 20
const Z_IDLER = 42
const Z_W1 = 12
const Z_SUN = 15
const Z_PLANET = 10
const Z_RING = 35
const Z_RING_EXT = 56
const Z_CARRIER = 30
const Z_INT = 60
const Z_INTPIN = 8
const Z_HAND = 48
/** Réserve : 9 tours armés, 8 h par tour de tambour. */
const TURNS_MAX = 9
const H_PER_TURN = 8
const RES_H = TURNS_MAX * H_PER_TURN

const R = (z: number, m: number) => (z * m) / 2
const CB = polar(R(Z_DRUM, M1) + R(Z_CPIN, M1), deg(164))
const CCW = add(CB, mul(unit(deg(180)), R(Z_RATCHET, M1) + R(Z_CROWNW, M1)))
const DIR = deg(35)
const CDIFF = add(CB, mul(unit(DIR), R(Z_DRUM, M1) + R(Z_RING_EXT, M1)))
const CI = add(CB, mul(unit(DIR), R(Z_RATCHET, M1) + R(Z_IDLER, M1)))
const CINT = add(CDIFF, mul(unit(deg(-30)), R(Z_CARRIER, M2) + R(Z_INT, M2)))
const CH = add(CINT, mul(unit(deg(60)), R(Z_INTPIN, M2) + R(Z_HAND, M2)))
/** Rayons du tambour et du ressort. */
const R_WALL_IN = 4.85
const R_WALL_OUT = 5.15
const R_ARBOR = 1.2
const T_SPRING = 0.1
const Z_SPRING: [number, number] = [0.45, 1.85]

const signedArea = (p: Poly) => {
  let s = 0
  for (let i = 0; i < p.length; i++) s += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1]
  return s / 2
}
const solid = (polys: Poly[]) => union(polys.map((p) => (signedArea(p) < 0 ? [...p].reverse() : p))).map((p) => simplify(p))

// ------------------------------------------------------------------ ressort de barillet
/**
 * Spires sur l'arbre et contre la paroi pour W tours armés, à longueur de lame constante :
 * n_in (ra + n_in t/2) + n_out (Rw − n_out t/2) = C, n_in + n_out = u + W.
 */
function springCoils(W: number) {
  const t = T_SPRING
  const ra = R_ARBOR + 0.05
  const Rw = R_WALL_IN - 0.02
  // détendu : u spires contre la paroi ; armé (9 tours) : u + 9 spires sur l'arbre
  // u(Rw − u t/2) = (u + 9)(ra + (u + 9) t/2)  →  u² t − u (Rw − ra − 9t) + 9 ra + 40,5 t = 0
  const a = t
  const bq = -(Rw - ra - TURNS_MAX * t)
  const c = TURNS_MAX * ra + (TURNS_MAX * TURNS_MAX * t) / 2
  const u = (-bq - Math.sqrt(bq * bq - 4 * a * c)) / (2 * a)
  const C = u * (Rw - (u * t) / 2)
  const S = u + W
  // n_in ra + t n_in²/2 + (S − n_in) Rw − t (S − n_in)²/2 = C
  const A2 = t / 2 - t / 2
  const B2 = ra - Rw + t * S
  const C2 = S * Rw - (t * S * S) / 2 - C
  const nIn = A2 !== 0 ? 0 : Math.min(S, Math.max(0, -C2 / B2))
  return { u, nIn, nOut: S - nIn, ra, Rw, t }
}

/** Ruban du ressort (faces intérieure, extérieure et dessus), mis à jour à chaque image. */
class SpringRibbon {
  readonly geometry = new THREE.BufferGeometry()
  private readonly pos: Float32Array
  private readonly nor: Float32Array
  private readonly n: number
  constructor(maxPts = 1400) {
    this.n = maxPts
    this.pos = new Float32Array(maxPts * 6 * 3)
    this.nor = new Float32Array(maxPts * 6 * 3)
    const idx: number[] = []
    for (let i = 0; i + 1 < maxPts; i++) {
      const a = i * 6
      const b = (i + 1) * 6
      // face extérieure (0,1), intérieure (2,3), dessus (4,5)
      idx.push(a, b, a + 1, a + 1, b, b + 1)
      idx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2)
      idx.push(a + 4, b + 4, a + 5, a + 5, b + 4, b + 5)
    }
    this.geometry.setIndex(idx)
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setDrawRange(0, 0)
  }
  /** Chemin : liste de (rayon, angle) de l'extrémité intérieure vers l'extérieure. */
  set(path: [number, number][], z0: number, z1: number, t: number) {
    const n = Math.min(path.length, this.n)
    for (let i = 0; i < n; i++) {
      const [r, a] = path[i]
      const c = Math.cos(a)
      const s = Math.sin(a)
      const ro = r + t / 2
      const ri = r - t / 2
      const v = (k: number, x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
        const o = (i * 6 + k) * 3
        this.pos[o] = x
        this.pos[o + 1] = y
        this.pos[o + 2] = z
        this.nor[o] = nx
        this.nor[o + 1] = ny
        this.nor[o + 2] = nz
      }
      v(0, ro * c, ro * s, z0, c, s, 0)
      v(1, ro * c, ro * s, z1, c, s, 0)
      v(2, ri * c, ri * s, z0, -c, -s, 0)
      v(3, ri * c, ri * s, z1, -c, -s, 0)
      v(4, ro * c, ro * s, z1, 0, 0, 1)
      v(5, ri * c, ri * s, z1, 0, 0, 1)
    }
    this.geometry.setDrawRange(0, Math.max(0, (n - 1) * 18))
    ;(this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    ;(this.geometry.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true
    this.geometry.computeBoundingSphere()
  }
}

const factory: MechanismFactory = ({ M }) => {
  const b = new Builder(M)
  const root = b.root

  // ------------------------------------------------------------ platine
  const plate = b.plate(root, [circle(0, 0, 13.2, 256)], [], [-0.8, 0], 'perlage')
  b.part('platine', 'Platine', plate)

  // ------------------------------------------------------------ barillet : tambour denté, paroi, couvercle ajouré, ressort
  const barrel = b.group(root, CB[0], CB[1])
  const drumTeeth = b.wheel(barrel, { teeth: Z_DRUM, module: M1, level: [0.1, 0.35], crossings: 0, material: 'gilt' })
  const wall = b.mesh(P.tubeGeometry(R_WALL_IN, R_WALL_OUT, 0.35, 1.95), M.giltPolished, barrel)
  const coverHoles = crossingHoles(R_WALL_IN - 0.35, 1.7, 4, 0.7, deg(20))
  const cover = b.shape(barrel, [circle(0, 0, R_WALL_OUT, 160)], [...coverHoles, circle(0, 0, 0.5, 32)], [1.95, 2.1], 'gilt', 0.02)
  // bride : crochet du ressort sur la paroi
  const bride = b.shape(barrel, [[polar(R_WALL_IN - 0.02, deg(-6)), polar(R_WALL_IN - 0.02, deg(6)), polar(R_WALL_IN - 0.3, deg(5)), polar(R_WALL_IN - 0.3, deg(-5))]], [], [0.45, 1.85], 'steel', 0.01)
  b.part('barillet', 'Barillet (tambour denté, couvercle ajouré)', drumTeeth, wall, cover, bride)
  const arbor = b.group(root, CB[0], CB[1])
  const arborCore = b.mesh(P.tubeGeometry(0.2, R_ARBOR, 0.36, 1.9), M.steelPolished, arbor)
  const hook = b.shape(arbor, [[polar(R_ARBOR, deg(-12)), polar(R_ARBOR + 0.18, deg(-4)), polar(R_ARBOR, deg(4))]], [], [0.45, 1.85], 'steel', 0.01)
  b.staff(arbor, -0.3, 2.7, 0.22)
  const ratchet = b.group(arbor)
  const ratchetMesh = b.shape(ratchet, [ratchetOutline(Z_RATCHET, M1)], [circle(0, 0, 0.35, 4)], [2.2, 2.5], 'steel', 0.015)
  ratchetMesh.material = [M.steelSnail, M.steelPolished]
  b.screw(ratchet, 0, 0, 2.55, 0.5)
  b.part('arbre', 'Arbre de barillet et rochet', arborCore, hook, ratchetMesh)
  const ribbon = new SpringRibbon()
  const springMat = b.own(new THREE.MeshPhysicalMaterial({ color: '#c9cdd3', metalness: 1, roughness: 0.28, side: THREE.DoubleSide }))
  const spring = new THREE.Mesh(ribbon.geometry, springMat)
  spring.castShadow = true
  spring.receiveShadow = true
  spring.frustumCulled = false
  const springGroup = b.group(root, CB[0], CB[1])
  springGroup.add(spring)
  b.own(springMat)
  b.part('ressort', 'Ressort de barillet', spring)

  // ------------------------------------------------------------ rouage : pignon et roue de centre
  const center = b.group(root)
  const cPin = b.pinion(center, { leaves: Z_CPIN, module: M1, level: [0.1, 0.35] })
  const cWheel = b.wheel(center, { teeth: Z_CENTER, module: 0.1, level: [0.45, 0.6], crossings: 4 })
  b.staff(center, -0.3, 1.0, 0.1)
  b.part('centre', 'Roue de centre (1 tour par heure)', cPin, cWheel)

  // ------------------------------------------------------------ remontage : couronne, pignon, roue de couronne, cliquet
  const crownW = b.group(root, CCW[0], CCW[1])
  const cwMesh = b.wheel(crownW, { teeth: Z_CROWNW, module: M1, level: [2.2, 2.5], crossings: 0, material: 'steel' })
  b.staff(crownW, 1.5, 2.6, 0.1)
  const stemDir = unit(Math.PI)
  const stem = b.group(root)
  const stemY = CCW[1]
  const stemMesh = b.mesh(new THREE.CylinderGeometry(0.28, 0.28, 13.9 - (-CCW[0] + 1.0), 20).rotateZ(Math.PI / 2), M.steelPolished, stem)
  stemMesh.position.set(-(-CCW[0] + 1.0 + 13.9) / 2, stemY, 2.05)
  const wPinion = b.mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 16).rotateZ(Math.PI / 2), M.steelSatin, stem)
  wPinion.position.set(CCW[0] - 1.35, stemY, 2.05)
  const crown = b.mesh(lathe([[0.001, 0], [1.3, 0], [1.4, 0.1], [1.4, 1.5], [1.25, 1.65], [0.001, 1.65]], 48), M.steelPolished, stem)
  crown.rotation.y = -Math.PI / 2
  crown.position.set(-14.1, stemY, 2.05)
  void stemDir
  const clickPivot = add(CB, polar(3.6, deg(95)))
  const click = b.group(root, clickPivot[0], clickPivot[1])
  const clickTip = add(CB, polar(R(Z_RATCHET, M1) - 0.05, deg(75)))
  const clickMesh = b.lever(click, [[0, 0], [clickTip[0] - clickPivot[0], clickTip[1] - clickPivot[1]]], 0.36, [2.2, 2.5], [circle(clickTip[0] - clickPivot[0], clickTip[1] - clickPivot[1], 0.18, 16)], 'steel', 0.12)
  b.screw(root, clickPivot[0], clickPivot[1], 2.5, 0.32)
  const clickSpring = b.spring(root, [add(clickPivot, [-1.8, 0.6]), add(clickPivot, [-0.9, 0.55]), add(clickPivot, [-0.25, 0.25])], 0.12, [2.2, 2.45], true)
  b.part('remontage', 'Couronne, tige, pignon et roue de couronne', stemMesh, wPinion, crown, cwMesh)
  b.part('cliquet', 'Cliquet et son ressort', clickMesh, clickSpring)

  // ------------------------------------------------------------ différentiel planétaire
  const diff = b.group(root, CDIFF[0], CDIFF[1])
  // couronne : denture extérieure (menée par le tambour) + denture intérieure
  const ringG = b.group(diff)
  const ringExt = b.wheel(ringG, { teeth: Z_RING_EXT, module: M1, level: [0.1, 0.35], crossings: 5, material: 'gilt' })
  const rIn = R(Z_RING, M2)
  const ringCup = b.shape(ringG, [circle(0, 0, rIn + 0.32, 96)], [internalTeeth(Z_RING, rIn - M2, rIn + 1.25 * M2, 0.3)], [0.62, 0.78], 'gilt', 0.012)
  const ringWall = b.mesh(P.tubeGeometry(rIn + 0.12, rIn + 0.32, 0.35, 0.62), M.giltPolished, ringG)
  // planétaire (sur l'arbre qui monte au renvoi)
  const sunG = b.group(diff)
  const sunMesh = b.pinion(sunG, { leaves: Z_SUN, module: M2, level: [0.62, 0.78], material: 'steel' })
  b.staff(sunG, 0.38, 2.62, 0.08)
  const w1 = b.pinion(sunG, { leaves: Z_W1, module: M1, level: [2.2, 2.5], material: 'steel' })
  // porte-satellites + satellites + roue de sortie
  const carrier = b.group(diff)
  const carrierPlate = b.shape(carrier, solid([circle(0, 0, 0.5, 32), ...[0, 1, 2].flatMap((k) => capsule([0, 0], polar(R(Z_SUN + Z_PLANET, M2), (k * TAU) / 3), 0.42))]), [circle(0, 0, 0.1, 16)], [0.8, 0.88], 'steel', 0.012)
  const carrierGear = b.disc(carrier, { teeth: Z_CARRIER, module: M2, level: [0.92, 1.0], material: 'brass', bore: 0.1 })
  const planets: THREE.Group[] = []
  const planetMeshes: THREE.Object3D[] = []
  for (let k = 0; k < 3; k++) {
    const p = polar(R(Z_SUN + Z_PLANET, M2), (k * TAU) / 3)
    const g = b.group(carrier, p[0], p[1])
    planetMeshes.push(b.pinion(g, { leaves: Z_PLANET, module: M2, level: [0.62, 0.78], material: 'steel' }))
    planets.push(g)
  }
  b.part('differentiel', 'Différentiel : planétaire, satellites, couronne', sunMesh, ringExt, ringCup, ringWall, ...planetMeshes, carrierPlate)
  b.part('sortie', 'Porte-satellites (sortie du différentiel)', carrierGear)

  // renvoi rochet → planétaire (même sens que l'arbre)
  const idler = b.group(root, CI[0], CI[1])
  const idlerMesh = b.wheel(idler, { teeth: Z_IDLER, module: M1, level: [2.2, 2.5], crossings: 4, material: 'gilt' })
  b.staff(idler, -0.3, 2.62, 0.08)
  b.part('renvoi', 'Renvoi (rochet → planétaire)', idlerMesh, w1)

  // réductions vers l'aiguille
  const inter = b.group(root, CINT[0], CINT[1])
  const interMesh = b.wheel(inter, { teeth: Z_INT, module: M2, level: [0.92, 1.0], crossings: 4, material: 'gilt' })
  const interPin = b.pinion(inter, { leaves: Z_INTPIN, module: M2, level: [1.05, 1.15] })
  b.staff(inter, -0.3, 1.3, 0.07)
  const handW = b.group(root, CH[0], CH[1])
  const handWheel = b.wheel(handW, { teeth: Z_HAND, module: M2, level: [1.05, 1.15], crossings: 4, material: 'gilt' })
  b.staff(handW, -0.3, 2.15, 0.08)
  const hand = b.group(handW)
  const handMesh = b.shape(hand, solid([[[-0.09, -0.4], [-0.09, 0], [-0.03, 2.05], [0.03, 2.05], [0.09, 0], [0.09, -0.4]], circle(0, 0, 0.26, 24)]), [circle(0, 0, 0.06, 12)], [2.02, 2.08], 'steel', 0.01)
  handMesh.material = M.bluedSteel
  b.part('reduction', 'Réductions (2 × 6) vers l’aiguille', interMesh, interPin, handWheel)

  // secteur gradué (arc imprimé, 270°), fixe : 0 h en bas à droite, la réserve monte en sens
  // trigonométrique (sens imposé par le train : porte-satellites → 2 → 6)
  const A0 = deg(-45)
  const SWEEP = deg(270)
  const gaugeR = 2.6
  const gaugeTex = printedTexture(gaugeR, (g) => {
    g.fillStyle = '#efebe3'
    g.fillRect(-gaugeR, -gaugeR, 2 * gaugeR, 2 * gaugeR)
    for (let h = 0; h <= RES_H; h += 6) {
      const a = A0 + (SWEEP * h) / RES_H
      const [x0, y0] = polar(1.92, a)
      const [x1, y1] = polar(h % 24 === 0 ? 2.2 : 2.08, a)
      g.lineWidth = h % 24 === 0 ? 0.07 : 0.035
      g.strokeStyle = h <= 12 ? '#9b1c1c' : '#050607'
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
      if (h % 24 === 0) {
        g.fillStyle = '#050607'
        const [tx, ty] = polar(2.42, a)
        textAt(g, String(h), tx, ty, a - Math.PI / 2, 0.3, 'Inter', 700)
      }
    }
  })
  b.own(gaugeTex)
  const arcPts: Pt[] = []
  for (let i = 0; i <= 64; i++) arcPts.push(polar(2.6, A0 - deg(8) + ((SWEEP + deg(16)) * i) / 64))
  for (let i = 64; i >= 0; i--) arcPts.push(polar(1.85, A0 - deg(8) + ((SWEEP + deg(16)) * i) / 64))
  const lacquer = b.own(new THREE.MeshPhysicalMaterial({ color: '#efebe3', roughness: 0.55, clearcoat: 0.12, clearcoatRoughness: 0.3 }))
  const gaugeG = b.group(root, CH[0], CH[1])
  const gauge = b.shape(gaugeG, [arcPts], [], [1.9, 1.96], 'steel', 0.01)
  gauge.material = [lacquer, lacquer]
  // impression limitée à l'arc : texture découpée par le même contour
  const printShape = new THREE.Shape(arcPts.map(([x, y]) => new THREE.Vector2(x, y)))
  const printGeo = new THREE.ShapeGeometry(printShape, 1)
  const pp = printGeo.getAttribute('position')
  const uv = printGeo.getAttribute('uv')
  for (let i = 0; i < pp.count; i++) uv.setXY(i, pp.getX(i) / (2 * gaugeR) + 0.5, pp.getY(i) / (2 * gaugeR) + 0.5)
  printGeo.translate(0, 0, 1.961)
  const gaugePrint = b.mesh(printGeo, b.own(printMaterial(gaugeTex, { roughness: 0.55, clearcoat: 0.1 })), gaugeG)
  gaugePrint.castShadow = false
  b.part('cadran', 'Secteur de réserve de marche et aiguille', gauge, gaugePrint, hand)

  // ------------------------------------------------------------ liaison : barillet → rouage et → différentiel
  const arrow = flowArrow(b, [
    [CB[0] + 1.5, CB[1] + 2.4, 2.7],
    [CI[0], CI[1] + 0.6, 2.9],
    [CDIFF[0] - 0.4, CDIFF[1] + 0.2, 2.8],
    [CDIFF[0] + 0.9, CDIFF[1] - 0.6, 1.3],
    [CH[0] - 0.8, CH[1] - 0.5, 1.4],
  ])

  // ------------------------------------------------------------ état
  const W0 = 5.5
  let W = W0 // tours armés
  // l'aiguille suit la roue ; son calage fait pointer la graduation de la réserve initiale
  hand.rotation.z = A0 + (TAU * W0) / (TURNS_MAX / 0.75) - Math.PI / 2
  let thA = 0 // arbre (tours cumulés, rad)
  let thD = 0 // tambour
  let winding = false
  let realClock = 0
  let stopped = false
  let showLink = true
  let clickPhase = 0
  const pathBuf: [number, number][] = []

  const updateSpring = () => {
    const { nIn, nOut, ra, Rw, t } = springCoils(W)
    pathBuf.length = 0
    // du crochet de l'arbre vers la bride : spires sur l'arbre, passage libre (demi-tour), spires contre la paroi
    const a0 = thA - deg(8)
    const per = 64
    let a = a0
    const nA = Math.round(nIn * per)
    for (let i = 0; i < nA; i++) {
      pathBuf.push([ra + (t * i) / per, a])
      a -= TAU / per
    }
    const r1 = ra + t * nIn
    const r2 = Rw - t * nOut
    const nT = per / 2
    for (let i = 0; i <= nT; i++) {
      const u = i / nT
      const s = u * u * (3 - 2 * u)
      pathBuf.push([r1 + (r2 - r1) * s, a])
      a -= TAU / per
    }
    // spires contre la paroi, la dernière aboutit à la bride (angle du tambour)
    const nW = Math.round(nOut * per)
    // on recale l'angle final sur la bride : l'écart est absorbé par le passage libre
    const endTarget = thD
    const drift = ((endTarget - (a - (nW * TAU) / per)) % TAU + TAU) % TAU
    const corr = drift > Math.PI ? drift - TAU : drift
    const tStart = pathBuf.length - nT - 1
    for (let i = tStart; i < pathBuf.length; i++) pathBuf[i][1] += (corr * (i - tStart)) / nT
    a += corr
    for (let i = 0; i < nW; i++) {
      pathBuf.push([r2 + (t * i) / per, a])
      a -= TAU / per
    }
    ribbon.set(pathBuf, Z_SPRING[0], Z_SPRING[1], 0.075)
  }

  let lastT: number | null = null
  const update = (t: number, _dtw: number, dtReal: number) => {
    realClock += dtReal
    // temps de montre écoulé, sauts d'horloge compris (un retour en arrière ne recharge rien)
    const dtw = lastT === null ? 0 : Math.max(0, t - lastT)
    lastT = t
    // marche : le tambour rend un tour toutes les 8 h tant qu'il reste de la réserve
    if (W > 0) {
      const d = Math.min(W, dtw / (H_PER_TURN * 3600))
      W -= d
      thD += d * TAU
      stopped = W <= 1e-6
    }
    // remontage (temps réel) : l'arbre tourne, le rochet passe sous le cliquet
    if (winding && W < TURNS_MAX) {
      const d = Math.min(TURNS_MAX - W, dtReal * 1.2)
      W += d
      thA += d * TAU
      clickPhase += (d * Z_RATCHET)
      stopped = false
    }
    barrel.rotation.z = thD
    arbor.rotation.z = thA
    springGroup.rotation.z = 0
    updateSpring()
    // rouage : pignon de centre (10) mené par le tambour (80)
    center.rotation.z = (-thD * Z_DRUM) / Z_CPIN
    crownW.rotation.z = (-thA * Z_RATCHET) / Z_CROWNW
    stem.children.forEach((c) => {
      if (c === crown || c === wPinion) c.rotation.x = (-thA * Z_RATCHET) / Z_CROWNW
    })
    // cliquet : se soulève à chaque dent
    const f = clickPhase - Math.floor(clickPhase)
    click.rotation.z = winding ? deg(4) * (f < 0.8 ? f / 0.8 : (1 - f) / 0.2) : 0
    // différentiel
    const thSun = (thA * Z_RATCHET) / Z_W1 // renvoi : même sens que l'arbre
    const thRing = (-thD * Z_DRUM) / Z_RING_EXT
    const thCarrier = (Z_SUN * thSun + Z_RING * thRing) / (Z_SUN + Z_RING)
    idler.rotation.z = (-thA * Z_RATCHET) / Z_IDLER
    sunG.rotation.z = thSun
    ringG.rotation.z = thRing
    carrier.rotation.z = thCarrier
    for (const p of planets) p.rotation.z = thCarrier - (Z_SUN / Z_PLANET) * (thSun - thCarrier)
    const thInt = (-thCarrier * Z_CARRIER) / Z_INT
    inter.rotation.z = thInt
    const thHand = (-thInt * Z_INTPIN) / Z_HAND
    handW.rotation.z = thHand
    arrow.group.visible = showLink
    arrow.update(realClock)
  }

  let openBarrel = false
  const controls: MechanismControl[] = [
    { id: 'wind', label: 'Remonter', kind: 'hold', hint: 'Maintenir : la couronne arme le ressort', onPress: () => (winding = true), onRelease: () => (winding = false) },
    {
      id: 'open',
      label: 'Voir le ressort',
      kind: 'toggle',
      value: () => openBarrel,
      hint: 'Retire le couvercle et le rochet',
      onPress: () => {
        openBarrel = !openBarrel
        cover.visible = !openBarrel
        ratchet.visible = !openBarrel
        click.visible = !openBarrel
        clickSpring.visible = !openBarrel
      },
    },
    { id: 'link', label: 'Liaison avec le rouage', kind: 'toggle', value: () => showLink, onPress: () => (showLink = !showLink), hint: 'Où va l’énergie' },
  ]
  const readouts = () => {
    const h = W * H_PER_TURN
    return [
      { label: 'Réserve', value: stopped ? 'épuisée : la montre est arrêtée' : `${durationFr(h * 3600)} sur ${RES_H} h`, warn: stopped || h < 12 },
      { label: 'Ressort', value: `${W.toFixed(2).replace('.', ',')} tours armés sur ${TURNS_MAX}` },
      { label: 'Tambour', value: '1 tour en 8 h (mène la roue de centre)' },
      { label: 'Différentiel', value: 'aiguille = tours de l’arbre − tours du tambour' },
    ]
  }

  update(0, 0, 0)
  return {
    root,
    update,
    controls,
    readouts,
    parts: b.parts,
    extent: 30,
    defaultSpeed: 3600,
    tilt: 0.55,
    dispose: () => {
      ribbon.geometry.dispose()
      b.dispose()
    },
  }
}

export default factory
