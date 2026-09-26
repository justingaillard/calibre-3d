/**
 * Chronographe vu par le fond (côté ponts) : roue à colonnes ou came, embrayage horizontal, frein,
 * marteau et cœurs, compteur de 30 minutes ; variantes retour en vol (flyback) et rattrapante.
 *
 * L'implantation vient de chronoLayout.ts (géométrie pure, testée) ; ici, les pièces et leur
 * cinématique, entièrement en temps de montre (le ralenti ×0,01 montre chaque bascule) :
 *  - la roue de secondes du mouvement de base tourne en permanence (1 tour/min) ; la roue
 *    d'entraînement, sur le même axe, reste toujours en prise avec la roue d'embrayage ;
 *  - le poussoir A fait tourner la roue à colonnes d'une dent (un demi-pas de colonne) : le bec de la
 *    bascule tombe entre deux colonnes (embrayage) pendant que celui du frein monte sur une colonne
 *    (frein levé), et inversement à l'arrêt ;
 *  - à l'embrayage, les dents de la roue d'embrayage entrent dans celles de la roue de chronographe :
 *    l'aiguille saute d'une fraction de dent (défaut connu de l'embrayage horizontal) ;
 *  - le poussoir B fait frapper le marteau sur les cœurs, ramenés au zéro par le plus court chemin ;
 *    en marche, le doigt du marteau bute sur une colonne : la remise à zéro est bloquée (sauf flyback).
 */
import * as THREE from 'three'
import type { Mechanism, MechanismControl, MechanismFactory } from '../types'
import type { MaterialSet } from '../../three/materials'
import { Builder, TAU, circle, heartOutline, flowArrow, clamp01, smooth, meshOffset, capsule, union } from '../kit'
import { simplify, type Poly, type Pt } from '../../three/geometry/shapes'
import * as P from '../../three/geometry/parts'
import { CH, LV, chronoLayout, HeartTable, heartSupport, heartRoller, add, sub, mul, norm, perp, unit, ang, dist, dot, rotAbout, wrapPi, type P2 } from './chronoLayout'

export type ChronoKind = 'colonnes' | 'came'
export interface ChronoOpts {
  kind: ChronoKind
  flyback?: boolean
  split?: boolean
}

// ------------------------------------------------------------------ contours
const loc = (p: P2, o: P2): Pt => [p[0] - o[0], p[1] - o[1]]
const signedArea = (p: Poly) => {
  let s = 0
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i]
    const [x2, y2] = p[(i + 1) % p.length]
    s += x1 * y2 - x2 * y1
  }
  return s / 2
}
/** Union (contours orientés dans le sens trigonométrique, sinon les recouvrements s'annulent). */
const solid = (polys: Poly[]) => union(polys.map((p) => (signedArea(p) < 0 ? [...p].reverse() : p))).map((p) => simplify(p))

/** Bec arrondi : pointe en `tip`, dirigée vers `toward`. */
function beakPoly(tip: P2, toward: P2, l = 0.5, w = 0.44, r = 0.07): Poly {
  const d = norm(sub(toward, tip))
  const n = perp(d)
  const c = sub(tip, mul(d, r))
  const base = sub(tip, mul(d, l))
  const pts: Pt[] = [add(base, mul(n, -w / 2))]
  for (let i = 0; i <= 10; i++) pts.push(add(c, mul(unit(ang(n) - Math.PI + (i / 10) * Math.PI), r)))
  pts.push(add(base, mul(n, w / 2)))
  return pts
}

/** Patin de marteau : face de frappe en F (normale u, du cœur vers la face). */
function padPoly(F: P2, u: P2, len = 1.0, depth = 0.5): Poly {
  const t = perp(u)
  const a = add(F, mul(t, len / 2))
  const c = add(F, mul(t, -len / 2))
  return [c, a, add(a, mul(u, depth)), add(c, mul(u, depth))]
}

/** Profil des colonnes (rayon) à l'écart angulaire `rel` du centre d'une colonne. */
const COL_TOP = (12 * Math.PI) / 180
const COL_FOOT = (22 * Math.PI) / 180
function colProfile(rel: number, rTop: number, rFloor: number, pitch: number) {
  const x = Math.abs(rel - pitch * Math.round(rel / pitch))
  if (x <= COL_TOP) return rTop
  if (x >= COL_FOOT) return rFloor
  return rTop + ((rFloor - rTop) * (x - COL_TOP)) / (COL_FOOT - COL_TOP)
}
function columnsOutline(n: number, rTop: number, rFloor: number, phase: number): Poly {
  const pitch = TAU / n
  const pts: Pt[] = []
  const N = 90
  for (let k = 0; k < n; k++)
    for (let i = 0; i < N; i++) {
      const rel = (i / N - 0.5) * pitch
      const r = colProfile(rel, rTop, rFloor, pitch)
      const a = phase + k * pitch + rel
      pts.push([r * Math.cos(a), r * Math.sin(a)])
    }
  return pts
}

/** Rochet en dents de scie : face raide du côté `steep` (+1 : côté des angles croissants). */
const RATCHET: [number, number][] = [
  [0, 0],
  [0.15, 0],
  [0.8, 1],
  [0.86, 1],
  [0.89, 0],
  [1, 0],
]
function ratchetFrac(f: number, steep: 1 | -1) {
  const x = steep > 0 ? f : 1 - f
  for (let i = 0; i + 1 < RATCHET.length; i++) {
    const [a, u] = RATCHET[i]
    const [c, v] = RATCHET[i + 1]
    if (x >= a && x <= c) return u + ((v - u) * (x - a)) / Math.max(1e-9, c - a)
  }
  return 0
}
function ratchetOutline(teeth: number, rTip: number, rRoot: number, phase: number, steep: 1 | -1): Poly {
  const p = TAU / teeth
  const pts: Pt[] = []
  const fr = (steep > 0 ? RATCHET.map(([f]) => f) : RATCHET.map(([f]) => 1 - f).reverse()).filter((f) => f < 1)
  for (let k = 0; k < teeth; k++)
    for (const f of fr) {
      const r = rRoot + (rTip - rRoot) * ratchetFrac(f, steep)
      const a = phase + (k + f) * p
      pts.push([r * Math.cos(a), r * Math.sin(a)])
    }
  return pts
}

// ------------------------------------------------------------------ poussoirs
const IN = 0.045
const HOLD = 0.05
const OUT = 0.07
const pushProfile = (tau: number, held: boolean) => (tau < IN ? smooth(tau / IN) : held || tau < IN + HOLD ? 1 : 1 - smooth((tau - IN - HOLD) / OUT))
const pushDone = (tau: number, held: boolean) => !held && tau >= IN + HOLD + OUT

export function buildChrono(M: MaterialSet, opts: ChronoOpts) {
  const g = chronoLayout(CH)
  const b = new Builder(M)
  const root = b.root
  const cam = opts.kind === 'came'
  const fly = !!opts.flyback
  const hasSplit = !!opts.split
  const O = g.O
  const D = g.D
  const K = CH.K
  const H = CH.H
  const halfPitch = g.colPitch / 2
  const sK = g.opA.sK
  const steep = -sK as 1 | -1

  // ------------------------------------------------------------ pont du mouvement de base
  const plate = b.plate(root, [circle(0, 0, CH.plateR, 256)], [], LV.plate, 'cotes')
  const jewels: THREE.Object3D[] = []
  for (const [x, y] of [O, D, g.counter.I, g.counter.M, K] as P2[]) {
    const sink = b.mesh(P.sinkGeometry(0.3, 0.5, 0.001, 0.05), M.rhodiumPolished)
    sink.position.set(x, y, 0)
    jewels.push(sink, b.jewel(root, x, y, -0.02, 0.3))
  }
  b.part('platine', 'Pont du mouvement de base', plate, ...jewels)

  // ------------------------------------------------------------ roue de secondes + roue d'entraînement
  const fourth = b.group(root, D[0], D[1])
  const fourthWheel = b.wheel(fourth, { teeth: 70, module: 0.09, level: LV.fourth, crossings: 5 })
  b.staff(fourth, -1.35, LV.train[1] + 0.14, 0.1)
  const driveWheel = b.disc(fourth, { teeth: CH.zDrv, module: CH.m, level: LV.train, material: 'steel', bore: 0.1 })
  const driveHub = b.mesh(P.tubeGeometry(0.1, 0.42, LV.train[0] - 0.12, LV.train[1] + 0.04), M.steelPolished, fourth)
  const smallSec = b.group(fourth)
  b.mesh(P.needleHand(2.4, LV.hands), M.bluedSteel, smallSec)
  b.part('secondes', 'Roue de secondes du mouvement de base (entrée)', fourthWheel)
  b.part('entrainement', 'Roue d’entraînement du chronographe', driveWheel, driveHub)

  // ------------------------------------------------------------ roue de chronographe (+ cœur, doigt, aiguille)
  const run = b.group(root)
  const runWheel = b.wheel(run, { teeth: CH.zRun, module: CH.m, level: LV.train, crossings: 4, material: 'gilt' })
  b.staff(run, -1.35, 1.78, 0.1)
  const runHub = b.mesh(P.tubeGeometry(0.1, 0.4, LV.train[0] - 0.06, LV.train[1] + 0.05), M.steelPolished, run)
  const heartRun = b.shape(run, [heartOutline(CH.heartRun)], [circle(0, 0, 0.1, 16)], LV.hammer, 'steel', 0.02)
  heartRun.rotation.z = ang(g.hammer.faceO.u) + Math.PI / 2
  const fingerDir = ang(g.counter.I)
  const fTip = mul(unit(fingerDir), CH.rFinger - 0.06)
  const runFinger = b.shape(
    run,
    solid([circle(0, 0, 0.42, 32), ...capsule([0, 0], fTip, 0.3), beakPoly(mul(unit(fingerDir), CH.rFinger), mul(unit(fingerDir), 5), 0.35, 0.3)]),
    [circle(0, 0, 0.1, 16)],
    LV.counter,
    'steel',
    0.015,
  )
  const runHand = b.group(run)
  b.mesh(P.needleHand(11.6, LV.hands), M.handPolished, runHand)
  b.part('roue-chrono', 'Roue de chronographe (aiguille centrale)', runWheel, runHub, runHand)
  b.part('coeur', 'Cœur de remise à zéro', heartRun)
  b.part('doigt', 'Doigt de compteur (une dent par tour)', runFinger)

  // ------------------------------------------------------------ bascule d'embrayage + roue d'embrayage
  const Pc = g.clutch.Pc
  const clutch = b.group(root, Pc[0], Pc[1])
  const cLoc = loc(g.clutch.Cd, Pc)
  const cBeak = loc(g.clutch.beak, Pc)
  const kLocC = loc(K, Pc)
  const cBeakBase = add(cBeak, mul(norm(sub(cBeak, kLocC)), 0.42))
  const clutchLever = b.shape(
    clutch,
    solid([circle(0, 0, 0.55, 40), ...capsule([0, 0], cLoc, 0.8), circle(cLoc[0], cLoc[1], 0.55, 40), ...capsule([0, 0], cBeakBase, 0.52), beakPoly(cBeak, kLocC, 0.48, 0.42)]),
    [circle(0, 0, 0.13, 20)],
    LV.clutch,
    'steel',
    0.03,
  )
  const clutchBlocks: THREE.Object3D[] = []
  if (cam) clutchBlocks.push(b.shape(clutch, [beakPoly(cBeak, kLocC, 0.4, 0.36)], [], [0.44, LV.clutch[0] + 0.01], 'steel', 0.015))
  b.screw(root, Pc[0], Pc[1], LV.clutch[1], 0.34)
  const couple = b.group(clutch, cLoc[0], cLoc[1])
  const coupleWheel = b.disc(couple, { teeth: CH.zCpl, module: CH.m, level: LV.train, material: 'steel' })
  b.staff(couple, LV.clutch[1] - 0.02, LV.train[1] + 0.12, 0.07)
  const coupleJewel = b.jewel(clutch, cLoc[0], cLoc[1], LV.clutch[1] + 0.001, 0.22)
  b.part('embrayage', 'Bascule et roue d’embrayage', clutchLever, coupleWheel, coupleJewel, ...clutchBlocks)

  // ------------------------------------------------------------ roue à colonnes (ou came) + rochet
  const colWheel = b.group(root, K[0], K[1])
  // rochet calé : une face raide juste devant le cliquet au repos
  const thPawl = ang(sub(g.opA.pawl, K))
  const rp = TAU / (2 * CH.columns)
  const ratchetPhase = thPawl - (steep > 0 ? 0.93 : 0.07) * rp
  const ratchet = b.shape(colWheel, [ratchetOutline(2 * CH.columns, CH.rRatchet, CH.rRatchetRoot, ratchetPhase, steep)], [circle(0, 0, 0.12, 16)], LV.ratchet, 'steel', 0.012)
  const controlParts: THREE.Object3D[] = [ratchet]
  if (!cam) {
    controlParts.push(b.shape(colWheel, [circle(0, 0, CH.rRatchetRoot - 0.04, 96)], [circle(0, 0, 0.12, 16)], [LV.ratchet[1], 0.42], 'steel', 0.012))
    const cols = b.shape(colWheel, [columnsOutline(CH.columns, CH.rCol, CH.rFloor, g.thetaClutch)], [circle(0, 0, 0.12, 16)], [0.42, LV.columnsTop], 'steel', 0.03)
    cols.material = [M.steelSatin, M.steelPolished]
    controlParts.push(cols)
  } else {
    // came plate découpée : même profil que les colonnes, en une seule épaisseur
    controlParts.push(b.shape(colWheel, [columnsOutline(CH.columns, CH.rCol, CH.rFloor, g.thetaClutch)], [circle(0, 0, 0.12, 16)], [0.42, 0.62], 'steel', 0.02))
  }
  const cap = b.mesh(P.screwGeometry(0.46, 0.16, 0.09), M.steelPolished, colWheel)
  cap.position.z = cam ? 0.62 : LV.columnsTop
  controlParts.push(cap)
  b.part('commande', cam ? 'Came de commande (pièce découpée)' : 'Roue à colonnes', ...controlParts)

  // ------------------------------------------------------------ sautoir de roue à colonnes
  // au repos, le bec du sautoir est au fond d'une dent, au même calage que le cliquet
  const thJ = thPawl + Math.round((1.0 - thPawl) / rp) * rp
  const jContact = add(K, mul(unit(thJ), CH.rRatchetRoot + 0.02))
  const jPivot = add(jContact, mul(unit(thJ - Math.PI / 2), 2.1))
  const jumper = b.group(root, jPivot[0], jPivot[1])
  const jTipL = loc(jContact, jPivot)
  const jumperMesh = b.shape(
    jumper,
    solid([circle(0, 0, 0.42, 32), ...capsule([0, 0], add(jTipL, mul(unit(thJ), 0.35)), 0.34), beakPoly(jTipL, loc(K, jPivot), 0.4, 0.34, 0.05)]),
    [circle(0, 0, 0.11, 16)],
    LV.ratchet,
    'steel',
    0.02,
  )
  b.screw(root, jPivot[0], jPivot[1], LV.ratchet[1], 0.3)
  const jArm = dist(jContact, jPivot)
  const jSign = Math.sign(dot(perp(sub(jContact, jPivot)), sub(jContact, K))) // rotation qui écarte le bec

  // ------------------------------------------------------------ levier de commande A + cliquet
  const PA = g.opA.P
  const opA = b.group(root, PA[0], PA[1])
  const eA = loc(g.opA.E, PA)
  const pawlW = loc(g.opA.pawl, PA)
  const armDir = norm(pawlW)
  const pawlPivot = sub(pawlW, mul(armDir, 1.05))
  const opAMesh = b.shape(
    opA,
    solid([circle(0, 0, 0.55, 40), ...capsule([0, 0], eA, 0.62), circle(eA[0], eA[1], 0.45, 32), ...capsule([0, 0], pawlPivot, 0.5), circle(pawlPivot[0], pawlPivot[1], 0.34, 24)]),
    [circle(0, 0, 0.13, 20)],
    [0.36, 0.48],
    'steel',
    0.03,
  )
  b.screw(root, PA[0], PA[1], 0.48, 0.34)
  const pawl = b.group(opA, pawlPivot[0], pawlPivot[1])
  const pawlTip = sub(pawlW, pawlPivot)
  const pawlPush = mul(perp(armDir), g.opA.s) // sens de déplacement du cliquet
  const pawlMesh = b.shape(pawl, solid([circle(0, 0, 0.26, 24), ...capsule([0, 0], mul(armDir, 0.75), 0.3), beakPoly(pawlTip, add(pawlTip, mul(pawlPush, -1)), 0.3, 0.26, 0.04)]), [circle(0, 0, 0.07, 12)], LV.ratchet, 'steel', 0.015)
  const pawlPin = b.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 12).rotateX(Math.PI / 2), M.steelPolished, pawl)
  pawlPin.position.z = 0.36
  const pawlLift = Math.sign(dot(perp(pawlTip), sub(g.opA.pawl, K))) || 1
  b.part('commande-a', 'Poussoir A : levier de commande, cliquet et sautoir', opAMesh, pawlMesh, jumperMesh)

  // ------------------------------------------------------------ frein
  const Pb = g.brake.P
  const brake = b.group(root, Pb[0], Pb[1])
  const tLift = rotAbout(g.brake.T, Pb, g.brake.s * g.brake.dB)
  const tLoc = loc(tLift, Pb)
  const tOut = norm(tLift)
  const shoeC = add(tLoc, mul(tOut, 0.16))
  const bBeak = loc(g.brake.beak, Pb)
  const kLocB = loc(K, Pb)
  const bBeakBase = add(bBeak, mul(norm(sub(bBeak, kLocB)), 0.4))
  const brakeMesh = b.shape(
    brake,
    solid([circle(0, 0, 0.5, 40), ...capsule([0, 0], shoeC, 0.5), ...capsule([0, 0], bBeakBase, 0.46), beakPoly(bBeak, kLocB, 0.46, 0.4)]),
    [circle(0, 0, 0.13, 20)],
    LV.brake,
    'steel',
    0.025,
  )
  const shoeT = perp(tOut)
  const shoe = b.shape(
    brake,
    solid([
      [
        add(shoeC, add(mul(shoeT, -0.36), mul(tOut, -0.16))),
        add(shoeC, add(mul(shoeT, 0.36), mul(tOut, -0.16))),
        add(shoeC, add(mul(shoeT, 0.3), mul(tOut, 0.2))),
        add(shoeC, add(mul(shoeT, -0.3), mul(tOut, 0.2))),
      ],
    ]),
    [],
    [LV.brake[0], LV.train[1] + 0.02],
    'steel',
    0.02,
  )
  b.screw(root, Pb[0], Pb[1], LV.brake[1], 0.3)
  b.part('frein', 'Frein de la roue de chronographe', brakeMesh, shoe)

  // ------------------------------------------------------------ marteau (+ doigt de blocage, goupille)
  const hammer = b.group(root, H[0], H[1])
  const hg = g.hammer
  const uORest: P2 = unit(ang(hg.faceO.u) - CH.sH * hg.dH)
  const uMRest: P2 = unit(ang(hg.faceM.u) - CH.sH * hg.dH)
  const fO = loc(hg.faceORest, H)
  const fM = loc(hg.faceMRest, H)
  const fZ = loc(hg.fingerRest, H)
  const kLocH = loc(K, H)
  const pin = loc(CH.hammerTail, H)
  const hammerMesh = b.shape(
    hammer,
    solid([
      circle(0, 0, 0.62, 40),
      ...capsule([0, 0], add(fO, mul(uORest, 0.42)), 0.56),
      padPoly(fO, uORest, 1.0, 0.5),
      ...capsule([0, 0], add(fM, mul(uMRest, 0.42)), 0.52),
      padPoly(fM, uMRest, 0.9, 0.46),
      ...(fly ? [] : capsule([0, 0], add(fZ, mul(norm(sub(fZ, kLocH)), 0.3)), 0.42)),
      ...capsule([0, 0], pin, 0.5),
      circle(pin[0], pin[1], 0.34, 24),
    ]),
    [circle(0, 0, 0.14, 20)],
    LV.hammer,
    'steel',
    0.035,
  )
  const hammerExtra: THREE.Object3D[] = []
  if (!fly) hammerExtra.push(b.shape(hammer, [beakPoly(fZ, kLocH, 0.36, 0.34, 0.05)], [], [cam ? 0.44 : 0.8, LV.hammer[1]], 'steel', 0.015))
  const pinMesh = b.mesh(new THREE.CylinderGeometry(0.16, 0.16, LV.hammer[0] - LV.ratchet[0], 16).rotateX(Math.PI / 2), M.steelPolished, hammer)
  pinMesh.position.set(pin[0], pin[1], (LV.hammer[0] + LV.ratchet[0]) / 2)
  hammerExtra.push(pinMesh)
  const hammerPost = b.mesh(P.tubeGeometry(0.14, 0.34, 0, LV.hammer[0]), M.steelPolished)
  hammerPost.position.set(H[0], H[1], 0)
  b.screw(root, H[0], H[1], LV.hammer[1], 0.36)
  b.part('marteau', 'Marteau de remise à zéro', hammerMesh, ...hammerExtra, hammerPost)

  // ------------------------------------------------------------ levier de remise à zéro (poussoir B)
  const PR = g.reset.P
  const resetLever = b.group(root, PR[0], PR[1])
  const eB = loc(g.reset.E, PR)
  const pinR = loc(CH.hammerTail, PR)
  const vR = norm(mul(perp(pinR), g.reset.s))
  const resetEnd = sub(pinR, mul(vR, 0.3))
  const resetMesh = b.shape(
    resetLever,
    solid([circle(0, 0, 0.55, 40), ...capsule([0, 0], eB, 0.6), circle(eB[0], eB[1], 0.45, 32), ...capsule([0, 0], resetEnd, 0.5), circle(resetEnd[0], resetEnd[1], 0.3, 24)]),
    [circle(0, 0, 0.13, 20)],
    LV.ratchet,
    'steel',
    0.03,
  )
  b.screw(root, PR[0], PR[1], LV.ratchet[1], 0.34)
  b.part('commande-b', 'Poussoir B : levier de remise à zéro', resetMesh)

  // ------------------------------------------------------------ compteur de minutes
  const I = g.counter.I
  const Mc = g.counter.M
  const inter = b.group(root, I[0], I[1])
  const interWheel = b.disc(inter, { teeth: CH.zInt, module: CH.mCounter, level: LV.counter, material: 'gilt' })
  b.staff(inter, -0.05, LV.counter[1] + 0.14, 0.08)
  const counter = b.group(root, Mc[0], Mc[1])
  const counterWheel = b.wheel(counter, { teeth: CH.zMin, module: CH.mCounter, level: LV.counter, crossings: 0, material: 'gilt' })
  b.staff(counter, -1.35, LV.hammer[1] + 0.12, 0.09)
  const heartMin = b.shape(counter, [heartOutline(CH.heartMin)], [circle(0, 0, 0.09, 16)], LV.hammer, 'steel', 0.02)
  heartMin.rotation.z = ang(g.hammer.faceM.u) + Math.PI / 2
  const minHand = b.group(counter)
  b.mesh(P.needleHand(1.9, LV.hands), M.bluedSteel, minHand)
  // sautoir du compteur
  const cjA = (-100 * Math.PI) / 180
  const pitchM = TAU / CH.zMin
  const cjContact = add(Mc, mul(unit(cjA), g.counter.rMin - 0.02))
  const cjPivot = add(cjContact, mul(unit(cjA + Math.PI / 2), 2.2))
  const cJumper = b.group(root, cjPivot[0], cjPivot[1])
  const cjTip = loc(cjContact, cjPivot)
  const cJumperMesh = b.shape(
    cJumper,
    solid([circle(0, 0, 0.4, 32), ...capsule([0, 0], add(cjTip, mul(unit(cjA), 0.35)), 0.32), beakPoly(cjTip, loc(Mc, cjPivot), 0.35, 0.3, 0.05)]),
    [circle(0, 0, 0.11, 16)],
    LV.counter,
    'steel',
    0.02,
  )
  b.screw(root, cjPivot[0], cjPivot[1], LV.counter[1], 0.3)
  const cjArm = dist(cjContact, cjPivot)
  const cjSign = Math.sign(dot(perp(sub(cjContact, cjPivot)), sub(cjContact, Mc)))
  b.part('compteur', 'Compteur de minutes, son cœur et son sautoir', counterWheel, heartMin, cJumperMesh, minHand)
  b.part('intermediaire', 'Roue intermédiaire de compteur', interWheel)

  // ------------------------------------------------------------ ressorts (lames d'acier bleui vissées)
  const springs: THREE.Object3D[] = []
  /** Lame appuyant en `tip` sur un levier, poussée `push`, fixée en `anchor`. */
  const blade = (anchor: P2, tip: P2, push: P2, level: [number, number], bow = 0.3) => {
    const pts: Pt[] = []
    for (let i = 0; i <= 12; i++) {
      const u = i / 12
      pts.push(add(add(anchor, mul(sub(tip, anchor), u)), mul(push, -bow * Math.sin(Math.PI * u))))
    }
    springs.push(b.spring(root, pts, 0.13, level, true))
    springs.push(b.shape(root, [circle(anchor[0], anchor[1], 0.4, 32)], [], level, 'steel', 0.02))
    springs.push(b.screw(root, anchor[0], anchor[1], level[1], 0.28))
  }
  /** Ressort d'un levier (pivot Pv) qui le pousse dans le sens `s` au point Q du bras. */
  const leverSpring = (Pv: P2, Q: P2, s: number, level: [number, number], halfW: number, length: number, flip = false) => {
    const push = mul(perp(norm(sub(Q, Pv))), s)
    const tip = sub(Q, mul(push, halfW + 0.07))
    const along = mul(norm(sub(Q, Pv)), flip ? -1 : 1)
    blade(add(add(tip, mul(along, length)), mul(push, -0.5)), tip, push, level)
  }
  // bascule d'embrayage : poussée vers l'embrayage (le bec cherche le creux)
  leverSpring(Pc, add(Pc, mul(sub(g.clutch.Cd, Pc), 0.62)), -g.clutch.sC, LV.clutch, 0.4, 2.6)
  // frein : poussé contre la roue
  leverSpring(Pb, add(Pb, mul(sub(tLift, Pb), 0.55)), -g.brake.s, LV.brake, 0.25, 2.2, true)
  // marteau : rappel au repos
  leverSpring(H, add(H, mul(sub(CH.hammerTail, H), 0.4)), -CH.sH, LV.hammer, 0.25, 2.8)
  // leviers de commande : rappel
  leverSpring(PA, add(PA, mul(sub(g.opA.pawl, PA), 0.35)), -g.opA.s, [0.36, 0.48], 0.25, 2.2, true)
  leverSpring(PR, add(PR, mul(sub(CH.hammerTail, PR), 0.45)), -g.reset.s, LV.ratchet, 0.25, 2.0)
  // sautoirs
  leverSpring(jPivot, add(jPivot, mul(sub(jContact, jPivot), 0.55)), -jSign, LV.ratchet, 0.17, 1.8, true)
  leverSpring(cjPivot, add(cjPivot, mul(sub(cjContact, cjPivot), 0.55)), -cjSign, LV.counter, 0.16, 1.8, true)
  b.part('ressorts', 'Ressorts (lames d’acier bleui)', ...springs)

  // ------------------------------------------------------------ poussoirs
  const pusher = (a: number, label: string) => {
    const grp = b.group(root)
    const dir = unit(a)
    const stem = b.mesh(new THREE.CylinderGeometry(0.34, 0.34, 2.2, 20).rotateZ(Math.PI / 2), M.steelPolished, grp)
    stem.position.set(...mul(dir, CH.pusherR + 1.0), 0.1)
    stem.rotation.z = a
    const head = b.mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.6, 32).rotateZ(Math.PI / 2), M.steelPolished, grp)
    head.position.set(...mul(dir, CH.pusherR + 2.8), 0.1)
    head.rotation.z = a
    b.part(`poussoir-${label.toLowerCase()}`, `Poussoir ${label}`, stem, head)
    return { grp, dir }
  }
  const pA = pusher(CH.pusherA, 'A')
  const pB = pusher(CH.pusherB, 'B')

  // ------------------------------------------------------------ rattrapante
  const S = g.split
  const L6 = LV.split
  const L7 = LV.splitTop
  const LR2: [number, number] = [1.12, 1.22]
  const rOpen2 = CH.rCol2 + 0.02
  const tailTravel = S.jawStroke * dist(S.tail1, S.scissor)
  const rClosed2 = rOpen2 - tailTravel
  const tailAngle1 = ang(sub(S.tail1, S.K2))
  const tailAngle2 = ang(sub(S.tail2, S.K2))
  const rollerTable = new HeartTable((phi) => heartRoller(CH.splitHeart, CH.roller, phi))
  let open1 = 1
  let split: {
    wheel: THREE.Group
    lever: THREE.Group
    jaw1: THREE.Group
    jaw2: THREE.Group
    col: THREE.Group
    op: THREE.Group
    pawl: THREE.Group
    pusher: { grp: THREE.Group; dir: P2 }
    sign1: number
    sign2: number
    pawlLift: number
  } | null = null
  if (hasSplit) {
    // cœur de rattrapante, sur l'axe de la roue de chronographe (creux vers +Y local)
    const sHeart = b.shape(run, [heartOutline(CH.splitHeart)], [circle(0, 0, 0.1, 16)], L7, 'steel', 0.02)
    sHeart.rotation.z = Math.PI
    b.part('coeur-rattrapante', 'Cœur de rattrapante', sHeart)
    // roue de rattrapante (jante fine) + levier à galet
    const wheel = b.group(root)
    const sw = b.wheel(wheel, { teeth: 180, module: (2 * CH.splitR) / 180, level: L6, crossings: 5, material: 'gilt' })
    const swHub = b.mesh(P.tubeGeometry(0.11, 0.36, L6[0] - 0.05, L7[1]), M.steelPolished, wheel)
    const sHand = b.group(wheel)
    b.mesh(P.needleHand(11.3, LV.hands + 0.14), M.gold, sHand)
    const lever = b.group(wheel, S.rollerPivot[0], S.rollerPivot[1])
    const rl = loc(S.rollerAt, S.rollerPivot)
    const rlMesh = b.shape(lever, solid([circle(0, 0, 0.32, 24), ...capsule([0, 0], rl, 0.34), circle(rl[0], rl[1], 0.3, 24)]), [circle(0, 0, 0.08, 12), circle(rl[0], rl[1], 0.07, 12)], L7, 'steel', 0.015)
    const roller = b.mesh(new THREE.CylinderGeometry(CH.roller, CH.roller, L7[1] - L7[0] + 0.02, 24).rotateX(Math.PI / 2), M.ruby, lever)
    roller.position.set(rl[0], rl[1], (L7[0] + L7[1]) / 2)
    const rlScrew = b.screw(wheel, S.rollerPivot[0], S.rollerPivot[1], L7[1], 0.22)
    const rsPts: Pt[] = []
    for (let i = 0; i <= 10; i++) {
      const u = i / 10
      rsPts.push([S.rollerPivot[0] + 0.9 + 1.5 * u, S.rollerR0 + 0.62 + 0.18 * Math.sin(Math.PI * u) - 0.1 * u])
    }
    const rSpring = b.spring(wheel, rsPts, 0.1, L7, true)
    b.part('rattrapante', 'Roue de rattrapante et levier à galet', sw, swHub, rlMesh, roller, rlScrew, rSpring, sHand)

    // pince en ciseaux (géométrie de construction = fermée : pointes sur la jante)
    const sign1 = Math.sign(dot(perp(sub(S.jawT1, S.scissor)), S.jawT1))
    const sign2 = Math.sign(dot(perp(sub(S.jawT2, S.scissor)), S.jawT2))
    const tail1C = rotAbout(S.tail1, S.scissor, -sign1 * S.jawStroke)
    const tail2C = rotAbout(S.tail2, S.scissor, -sign2 * S.jawStroke)
    const jaw = (tip: P2, tail: P2, dz: number) => {
      const grp = b.group(root, S.scissor[0], S.scissor[1], dz)
      const tl = loc(tip, S.scissor)
      const tt = loc(tail, S.scissor)
      const mesh = b.shape(
        grp,
        solid([circle(0, 0, 0.42, 32), ...capsule([0, 0], add(tl, mul(norm(tip), 0.25)), 0.42), ...capsule([0, 0], tt, 0.38), circle(tt[0], tt[1], 0.2, 16)]),
        [circle(0, 0, 0.12, 16)],
        L6,
        'steel',
        0.02,
      )
      return { grp, mesh }
    }
    const j1 = jaw(S.jawT1, tail1C, 0)
    const j2 = jaw(S.jawT2, tail2C, 0.001)
    const scPost = b.mesh(P.tubeGeometry(0.12, 0.3, 0, L6[0]), M.steelPolished)
    scPost.position.set(S.scissor[0], S.scissor[1], 0)
    const scScrew = b.screw(root, S.scissor[0], S.scissor[1], L6[1] + 0.001, 0.3)
    b.part('pince', 'Pince de rattrapante (ciseaux)', j1.mesh, j2.mesh, scPost, scScrew)

    // pont, roue à colonnes de rattrapante, levier de commande C
    const bridge = b.plate(root, solid([...capsule(S.K2, S.PC, 3.0), circle(S.K2[0], S.K2[1], 1.9, 48)]), [], [0.86, LR2[0] - 0.01], 'cotes')
    const feet: THREE.Object3D[] = []
    for (const f of [add(S.K2, mul(norm(sub(S.PC, S.K2)), 2.6)), sub(S.K2, mul(norm(sub(S.PC, S.K2)), 1.2))] as P2[]) {
      const foot = b.mesh(P.tubeGeometry(0.001, 0.36, 0, 0.87), M.rhodiumPolished)
      foot.position.set(f[0], f[1], 0)
      feet.push(foot)
    }
    const col = b.group(root, S.K2[0], S.K2[1])
    const th2 = ang(sub(S.pawl, S.K2))
    const steep2 = -S.sK as 1 | -1
    const r2 = b.shape(col, [ratchetOutline(2 * CH.columns, CH.rRatchet2, CH.rRatchet2 - 0.15, th2 - (steep2 > 0 ? 0.93 : 0.07) * rp, steep2)], [circle(0, 0, 0.1, 16)], LR2, 'steel', 0.012)
    const c2base = b.shape(col, [circle(0, 0, CH.rRatchet2 - 0.19, 64)], [circle(0, 0, 0.1, 16)], [LR2[1], LR2[1] + 0.06], 'steel', 0.01)
    const c2 = b.shape(col, [columnsOutline(CH.columns, CH.rCol2, CH.rFloor2, tailAngle2)], [circle(0, 0, 0.1, 16)], [LR2[1] + 0.06, 1.55], 'steel', 0.025)
    c2.material = [M.steelSatin, M.steelPolished]
    const cap2 = b.mesh(P.screwGeometry(0.36, 0.13, 0.08), M.steelPolished, col)
    cap2.position.z = 1.55
    b.staff(col, 0.86, 1.6, 0.08)
    const op = b.group(root, S.PC[0], S.PC[1])
    const eC = loc(S.EC, S.PC)
    const p2 = loc(S.pawl, S.PC)
    const dir2 = norm(p2)
    const pp2 = sub(p2, mul(dir2, 0.95))
    const opCMesh = b.shape(
      op,
      solid([circle(0, 0, 0.5, 40), ...capsule([0, 0], eC, 0.58), circle(eC[0], eC[1], 0.42, 32), ...capsule([0, 0], pp2, 0.46), circle(pp2[0], pp2[1], 0.3, 24)]),
      [circle(0, 0, 0.12, 20)],
      [LR2[1] + 0.02, LR2[1] + 0.13],
      'steel',
      0.03,
    )
    b.screw(root, S.PC[0], S.PC[1], LR2[1] + 0.13, 0.32)
    const pw = b.group(op, pp2[0], pp2[1])
    const pt2 = sub(p2, pp2)
    const push2 = mul(perp(dir2), S.s)
    const pawl2Mesh = b.shape(pw, solid([circle(0, 0, 0.22, 20), ...capsule([0, 0], mul(dir2, 0.7), 0.26), beakPoly(pt2, add(pt2, mul(push2, -1)), 0.26, 0.22, 0.04)]), [circle(0, 0, 0.06, 12)], LR2, 'steel', 0.015)
    b.part('commande-c', 'Poussoir C : roue à colonnes et levier de rattrapante', r2, c2base, c2, cap2, opCMesh, pawl2Mesh)
    b.part('pont-rattrapante', 'Pont de rattrapante', bridge, ...feet)
    split = {
      wheel,
      lever,
      jaw1: j1.grp,
      jaw2: j2.grp,
      col,
      op,
      pawl: pw,
      pusher: pusher(CH.pusherSplit, 'C'),
      sign1,
      sign2,
      pawlLift: Math.sign(dot(perp(pt2), sub(S.pawl, S.K2))) || 1,
    }
  }

  // ------------------------------------------------------------ liaison : roue de secondes → chronographe
  const arrow = flowArrow(b, [
    [D[0] - 2.2, D[1] - 2.4, 0.3],
    [D[0] - 2.6, D[1] + 0.9, 1.05],
    [g.clutch.Ce[0], g.clutch.Ce[1] + 0.2, 1.1],
    [1.9, 1.3, 1.1],
  ])

  // ------------------------------------------------------------ calages et tables
  const offDrive = 0
  const heartO = new HeartTable((phi) => heartSupport(CH.heartRun, phi))
  const heartM = new HeartTable((phi) => heartSupport(CH.heartMin, phi))
  const rFingerRest = dist(hg.fingerRest, K)
  const rFingerStrike = dist(rotAbout(hg.fingerRest, H, CH.sH * hg.dH), K)
  const thFinger = ang(sub(hg.fingerRest, K))
  const thClutchBeak = g.thetaClutch
  const thBrakeBeak = ang(sub(g.brake.beak, K))
  const rEng = CH.rCol - g.clutch.beakStroke
  const rApp = CH.rCol - g.brake.beakStroke
  const pitchO = TAU / CH.zRun
  const stepM = TAU / CH.zMin
  const colAt = (thFixed: number, rho: number) => colProfile(thFixed - rho - thClutchBeak, CH.rCol, CH.rFloor, g.colPitch)

  // ------------------------------------------------------------ état (temps de montre)
  let Tm = 0
  let realClock = 0
  let colIndex = 0
  let pushA: { t0: number; effective: boolean; committed: boolean } | null = null
  let pushB: { t0: number; held: boolean; struck?: boolean } | null = null
  let col2Index = 0
  let pushC: { t0: number; committed: boolean } | null = null
  let runA = 0 // rotation cumulée de la roue de chronographe depuis le zéro
  let minA = 0 // rotation du compteur de minutes
  let minAnim: { t0: number; from: number } | null = null
  let turns = 0
  let engagedPrev = false
  let lastJump: number | null = null
  let resetting: { phiO: number; phiM: number; done: boolean } | null = null
  let blocked = -10
  let psiS = 0
  let splitSecs = 0
  let showLink = true
  let clutchE = 0
  let dbg: Record<string, number> = {}

  const update = (t: number, dtw: number, dtReal: number) => {
    realClock += dtReal
    Tm += dtw
    const sec = ((t % 60) + 60) % 60
    const thD = (TAU * sec) / 60
    const dThD = (TAU * dtw) / 60
    fourth.rotation.z = thD + offDrive

    // ---- poussoir A → roue à colonnes (une dent par pression)
    let rho = colIndex * sK * halfPitch
    let pa = 0
    let outA = 0
    if (pushA) {
      const tau = Tm - pushA.t0
      pa = pushProfile(tau, false)
      outA = clamp01((tau - IN - HOLD) / OUT)
      if (pushA.effective) {
        if (!pushA.committed) rho = (colIndex + smooth(clamp01(tau / IN))) * sK * halfPitch
        if (tau >= IN && !pushA.committed) {
          colIndex++
          pushA.committed = true
          rho = colIndex * sK * halfPitch
        }
      } else pa *= 0.22
      if (pushDone(tau, false)) pushA = null
    }
    colWheel.rotation.z = rho
    opA.rotation.z = g.opA.s * g.opA.d * pa
    // cliquet : se soulève au retour pour repasser la dent suivante
    pawl.rotation.z = pawlLift * 0.16 * Math.sin(Math.PI * outA)
    // sautoir : suit le profil du rochet sous son bec
    {
      const f = ((((thJ - rho - ratchetPhase) / rp) % 1) + 1) % 1
      const r = CH.rRatchetRoot + (CH.rRatchet - CH.rRatchetRoot) * ratchetFrac(f, steep)
      jumper.rotation.z = (jSign * Math.max(0, r - CH.rRatchetRoot - 0.02)) / jArm
    }

    // ---- poussoir B → levier de remise à zéro → marteau (butée du doigt sur la roue à colonnes)
    let pb = 0
    let fMax = 1
    if (!fly) {
      const prof = colAt(thFinger, rho)
      fMax = clamp01((rFingerRest - Math.max(prof + 0.005, CH.rFloor + 0.03)) / (rFingerRest - rFingerStrike))
    }
    // frappe complète dès que le poussoir a atteint le fond de sa course (même si l'image l'a manquée)
    let struck = false
    if (pushB) {
      const tau = Tm - pushB.t0
      pb = pushProfile(tau, pushB.held)
      if (tau >= IN && fMax > 0.999) struck = pushB.struck = true
      else if (pushB.struck && pb > 0) struck = true
      if (pushDone(tau, pushB.held)) pushB = null
    }
    const h = Math.min(pb, fMax)
    dbg = { pb, fMax, h, rho, colIndex, runA, thFinger, rFingerRest, rFingerStrike }
    if (pb > 0.2 && fMax < 0.5) blocked = realClock
    hammer.rotation.z = CH.sH * hg.dH * h
    resetLever.rotation.z = g.reset.s * (g.reset.d / 1.2) * h
    const hit = smooth(clamp01(h * 2.5)) // le marteau lève le frein (et, en flyback, la bascule)

    // ---- bascule d'embrayage et frein : becs sur le profil des colonnes
    const rC = Math.max(rEng, colAt(thClutchBeak, rho))
    let e = (CH.rCol - rC) / (CH.rCol - rEng)
    if (fly) e *= 1 - hit
    clutchE = e
    const clutchRot = -g.clutch.sC * g.clutch.dC * e
    clutch.rotation.z = clutchRot
    const rB = Math.max(rApp, colAt(thBrakeBeak, rho))
    const a = ((CH.rCol - rB) / (CH.rCol - rApp)) * (1 - hit)
    brake.rotation.z = -g.brake.s * g.brake.dB * a

    // roue d'embrayage : roule sur la roue d'entraînement (toujours en prise)
    const C = rotAbout(g.clutch.Cd, Pc, clutchRot)
    const phiC = meshOffset(thD + offDrive, CH.zDrv, CH.zCpl, ang(sub(C, D)))
    couple.rotation.z = phiC - clutchRot

    // ---- roue de chronographe : entraînée quand les dentures sont en prise
    const engaged = e > 0.62
    if (engaged && !engagedPrev) {
      // entrée des dents : la roue se recale sur la denture de la roue d'embrayage
      const req = meshOffset(phiC, CH.zCpl, CH.zRun, ang(sub(O, C)))
      let d = (req - runA) % pitchO
      if (d > pitchO / 2) d -= pitchO
      if (d < -pitchO / 2) d += pitchO
      runA += d
      lastJump = (d / TAU) * 60
    }
    engagedPrev = engaged
    if (engaged) runA += dThD
    // compteur : un pas par tour de la roue de chronographe (le doigt passe devant la roue intermédiaire)
    const newTurns = Math.floor(Math.max(0, runA) / TAU)
    if (newTurns > turns && !resetting) {
      minAnim = { t0: Tm, from: minA }
      minA += stepM * (newTurns - turns)
    }
    turns = newTurns

    // ---- remise à zéro : les faces du marteau limitent la rotation des cœurs
    if (h > 0.001 || struck) {
      if (!resetting) resetting = { phiO: wrapPi(runA), phiM: wrapPi(minA), done: false }
      const dO = hg.supO + hg.armO * hg.dH * (1 - h)
      const dM = hg.supM + hg.armM * hg.dH * (1 - h)
      const limO = heartO.maxPhi(dO)
      const limM = heartM.maxPhi(dM)
      if (Math.abs(resetting.phiO) > limO) resetting.phiO = Math.sign(resetting.phiO) * limO
      if (Math.abs(resetting.phiM) > limM) resetting.phiM = Math.sign(resetting.phiM) * limM
      if (limO < Math.PI - 1e-6) {
        runA = resetting.phiO
        turns = 0
      }
      if (limM < Math.PI - 1e-6) {
        minA = resetting.phiM
        minAnim = null
      }
      if (h > 0.999 || (struck && !resetting.done)) {
        resetting.done = true
        runA = 0
        minA = 0
        turns = 0
        lastJump = null
        resetting.phiO = 0
        resetting.phiM = 0
      }
    } else resetting = null
    let minShow = minA
    if (minAnim) {
      const u = clamp01((Tm - minAnim.t0) / 0.035)
      minShow = minAnim.from + (minA - minAnim.from) * smooth(u)
      if (u >= 1) minAnim = null
    }
    run.rotation.z = runA
    counter.rotation.z = minShow
    inter.rotation.z = meshOffset(minShow, CH.zMin, CH.zInt, ang(sub(I, Mc)))
    {
      const f = (((minShow / pitchM) % 1) + 1) % 1
      const lift = 0.5 * (1 - Math.cos(TAU * f)) * 2.2 * CH.mCounter
      cJumper.rotation.z = (cjSign * lift) / cjArm
    }

    // ---- poussoirs (course vers l'intérieur)
    pA.grp.position.set(...mul(pA.dir, -0.6 * pa), 0)
    pB.grp.position.set(...mul(pB.dir, -0.6 * h), 0)

    // ---- rattrapante
    if (split) {
      let rho2 = col2Index * S.sK * halfPitch
      let pc = 0
      let outC = 0
      if (pushC) {
        const tau = Tm - pushC.t0
        pc = pushProfile(tau, false)
        outC = clamp01((tau - IN - HOLD) / OUT)
        if (!pushC.committed) rho2 = (col2Index + smooth(clamp01(tau / IN))) * S.sK * halfPitch
        if (tau >= IN && !pushC.committed) {
          col2Index++
          pushC.committed = true
          rho2 = col2Index * S.sK * halfPitch
          if (col2Index % 2 === 1) splitSecs = (Math.max(0, runA) / TAU) * 60
        }
        if (pushDone(tau, false)) pushC = null
      }
      split.col.rotation.z = rho2
      split.op.rotation.z = S.s * S.d * pc
      split.pawl.rotation.z = split.pawlLift * 0.16 * Math.sin(Math.PI * outC)
      split.pusher.grp.position.set(...mul(split.pusher.dir, -0.6 * pc), 0)
      // queues sur les colonnes : pince ouverte ; dans un creux : fermée
      const r1 = Math.max(rClosed2, colProfile(tailAngle1 - rho2 - tailAngle2, rOpen2, CH.rFloor2, g.colPitch))
      const r2 = Math.max(rClosed2, colProfile(tailAngle2 - rho2 - tailAngle2, rOpen2, CH.rFloor2, g.colPitch))
      open1 = clamp01(Math.min((r1 - rClosed2) / tailTravel, (r2 - rClosed2) / tailTravel))
      split.jaw1.rotation.z = split.sign1 * S.jawStroke * open1
      split.jaw2.rotation.z = split.sign2 * S.jawStroke * open1
      // serrée, la roue de rattrapante s'arrête ; libre, le galet la ramène dans le creux du cœur
      if (open1 > 0.35) {
        const rel = wrapPi(runA - psiS)
        psiS = runA - rel * Math.exp(-dtw / 0.004)
      }
      split.wheel.rotation.z = psiS
      const rr = rollerTable.at(wrapPi(runA - psiS))
      split.lever.rotation.z = Math.atan2(rr - S.rollerR0, dist(S.rollerAt, S.rollerPivot))
    }

    arrow.group.visible = showLink
    arrow.update(realClock)
  }

  const running = () => colIndex % 2 === 1
  const pressA = () => {
    if (pushA) return
    // le marteau engagé (remise à zéro en cours) immobilise la roue à colonnes
    pushA = { t0: Tm, effective: !resetting && !pushB, committed: false }
  }
  const pressB = () => {
    if (pushB) return
    pushB = { t0: Tm, held: fly }
  }
  const releaseB = () => {
    if (pushB && pushB.held) {
      pushB.held = false
      pushB.t0 = Math.min(pushB.t0, Tm - IN - HOLD)
    }
  }
  const pressC = () => {
    if (!pushC) pushC = { t0: Tm, committed: false }
  }

  const controls: MechanismControl[] = [
    { id: 'a', label: 'A · Départ / arrêt', kind: 'press', hint: 'Fait tourner la roue d’un cran', onPress: pressA },
    fly
      ? { id: 'b', label: 'B · Retour en vol', kind: 'hold', hint: 'Maintenir : zéro ; relâcher : repart', onPress: pressB, onRelease: releaseB }
      : { id: 'b', label: 'B · Remise à zéro', kind: 'press', hint: 'En marche, le marteau est bloqué', onPress: pressB },
  ]
  if (hasSplit) controls.push({ id: 'c', label: 'C · Rattrapante', kind: 'press', hint: 'Arrête ou fait rattraper l’aiguille dorée', onPress: pressC })
  controls.push({ id: 'link', label: 'Liaison avec le rouage', kind: 'toggle', value: () => showLink, onPress: () => (showLink = !showLink), hint: 'D’où vient l’énergie' })

  const fmt = (s: number) => {
    const v = Math.max(0, s)
    const m = Math.floor(v / 60)
    const r = v - m * 60
    return `${String(m).padStart(2, '0')}:${r.toFixed(1).replace('.', ',').padStart(4, '0')}`
  }
  const readouts = () => {
    const secs = (Math.max(0, runA) / TAU) * 60
    const out: { label: string; value: string; warn?: boolean }[] = [
      { label: 'Temps chronométré', value: fmt(secs) },
      { label: 'Compteur de minutes', value: `${Math.floor(secs / 60) % 30} min (30 au tour)` },
    ]
    if (hasSplit) out.push({ label: 'Rattrapante', value: open1 < 0.5 ? `${fmt(splitSecs)} (arrêtée)` : 'avec l’aiguille centrale' })
    const st = running()
    out.push({
      label: 'État',
      value: pushB && fly && st ? 'retour en vol : cœurs tenus à zéro' : st ? 'en marche : embrayé, frein levé' : secs > 0.05 ? 'arrêté : débrayé, frein serré' : 'à zéro',
    })
    if (realClock - blocked < 2.5) out.push({ label: 'Remise à zéro', value: 'bloquée : le doigt du marteau bute sur une colonne', warn: true })
    if (lastJump !== null) out.push({ label: 'Saut au départ', value: `${lastJump >= 0 ? '+' : '−'}${Math.abs(lastJump).toFixed(2).replace('.', ',')} s (entrée des dents)` })
    out.push({ label: 'Roue d’embrayage', value: clutchE > 0.62 ? 'en prise avec la roue de chronographe' : 'écartée (débrayée)' })
    return out
  }

  return { b, root, update, controls, readouts, debug: () => dbg }
}

/** Fabrique : un chronographe selon les options. */
export const chronoFactory =
  (opts: ChronoOpts): MechanismFactory =>
  ({ M }) => {
    const c = buildChrono(M, opts)
    return {
      root: c.root,
      update: c.update,
      controls: c.controls,
      readouts: c.readouts,
      parts: c.b.parts,
      extent: 33,
      defaultSpeed: 1,
      tilt: 0.6,
      dispose: () => c.b.dispose(),
      debug: c.debug,
    } as Mechanism
  }

export default chronoFactory({ kind: 'colonnes' })
