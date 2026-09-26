/**
 * Quantième annuel et quantième perpétuel (vue côté cadran).
 *
 * Chaque nuit, un doigt de la roue 24 h avance l'étoile des quantièmes (31 dents) d'une dent ; son
 * sautoir la cale. La fin des mois courts est l'affaire du GRAND LEVIER : juste après minuit, la came
 * de la roue 24 h le relâche ; il pivote jusqu'à ce que son palpeur bute sur la came des mois
 * (48 positions : 4 ans, années bissextiles comprises — ou programme de 12 mois pour l'annuel). Plus
 * le mois est court, plus il pivote loin : son crochet recule de 1, 2 ou 3 dents. La dent de fin de
 * mois de l'étoile n'est à portée que la bonne nuit (le 31 d'un mois de 30 jours, le 29 d'un
 * février ordinaire…) ; au retour, le crochet la pousse jusqu'au 1er, et le doigt de mois de
 * l'étoile avance la roue des 48 mois d'un cran.
 *
 * Le quantième annuel ne connaît que les mois de 30 et 31 jours (février y compte 30 jours) : il faut
 * le corriger le 1er mars. Le perpétuel se trompe en 2100 (non bissextile), puis en 2200 et 2300.
 */
import * as THREE from 'three'
import type { MechanismControl, MechanismFactory } from '../types'
import { Builder, TAU, deg, polar, circle, starOutline, flowArrow, clamp01, smooth, wrap, meshOffset, printedTexture, flatRing, flatDisc, printMaterial, textAt, capsule, union } from '../kit'
import { roundedRect, simplify, offset, type Poly, type Pt } from '../../three/geometry/shapes'
import { localTime, JOURS, MOIS } from '../time'
import { motionWorks, pushCW, solveFinger, vJumper, liftOf } from './calendarKit'

export type CalendarKind = 'annuel' | 'perpetuel'

// ------------------------------------------------------------------ implantation
const CD: Pt = [0, -6.2] // étoile des quantièmes (compteur à 6 h)
const CW: Pt = [-6.2, 0] // étoile des jours (compteur à 9 h)
const A24_DATE = deg(-35)
const A24_DAY = deg(125)
const A_MIN = deg(45)
const Z31 = 31
const P31 = TAU / Z31
const RD_TIP = 3.2
const RD_ROOT = 2.85
const Z7 = 7
const P7 = TAU / Z7
const RW_TIP = 2.2
const RW_ROOT = 1.62
/** Pivot du grand levier. */
const G: Pt = [5.2, -10.3]
/** Rayon du crochet (dent de fin de mois) sur l'étoile des quantièmes. */
const R_STEP = 1.0
const Z48 = 48
const P48 = TAU / Z48
const M48 = 0.13
const R48 = (M48 * Z48) / 2
/** Roue des 48 mois (4 ans) et roue des mois (12 dents, un tour par an, aiguille des mois). */
const CQ: Pt = [6.5, -6.2]
const Z12 = 12
const CMO: Pt = [CQ[0] + ((M48 * (Z48 + Z12)) / 2) * Math.cos((70 * Math.PI) / 180), CQ[1] + ((M48 * (Z48 + Z12)) / 2) * Math.sin((70 * Math.PI) / 180)]
const R_CAM = 1.9
const R24CAM = 2.0
/** Recul supplémentaire du crochet au-delà de la dent (en dents). */
const MARGIN = 0.35
const W_MAX = 3.6
const JUMP = 0.02

const MONTH_ABBR = ['JANV', 'FÉVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC']
const DAY_ABBR = ['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM']

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]]
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k]
const len = (a: Pt) => Math.hypot(a[0], a[1])
const dist = (a: Pt, b: Pt) => len(sub(a, b))
const ang = (a: Pt) => Math.atan2(a[1], a[0])
const unit = (a: number): Pt => [Math.cos(a), Math.sin(a)]
const perp = (a: Pt): Pt => [-a[1], a[0]]
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1]
const norm = (a: Pt) => mul(a, 1 / len(a))
function tangents(P0: Pt, K: Pt, r: number): [Pt, Pt] {
  const d = dist(P0, K)
  const a = Math.acos(Math.min(1, r / d))
  const b = ang(sub(P0, K))
  return [add(K, mul(unit(b + a), r)), add(K, mul(unit(b - a), r))]
}
/** Aiguille de compteur (bâton effilé, acier bleui) pointant vers +Y. */
function batonHand(b: Builder, parent: THREE.Object3D, L: number, z: number) {
  const outline: Pt[] = [
    [-0.12, -0.55],
    [-0.12, 0],
    [-0.035, L],
    [0.035, L],
    [0.12, 0],
    [0.12, -0.55],
  ]
  const m = b.shape(parent, solid([outline, circle(0, 0, 0.3, 32), circle(0, -0.55, 0.16, 20)]), [circle(0, 0, 0.07, 12)], [z, z + 0.06], 'steel', 0.012)
  m.material = b.M.bluedSteel
  return m
}
const signedArea = (p: Poly) => {
  let s = 0
  for (let i = 0; i < p.length; i++) s += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1]
  return s / 2
}
const solid = (polys: Poly[]) => union(polys.map((p) => (signedArea(p) < 0 ? [...p].reverse() : p))).map((p) => simplify(p))

// ------------------------------------------------------------------ logique du calendrier
/** Dents supplémentaires à sauter en fin de mois (0 : 31 jours ; 1 : 30 ; 2 : 29 ; 3 : 28). */
export function extraTeeth(kind: CalendarKind, pos: number) {
  const month = ((pos % 12) + 12) % 12
  const year = Math.floor((((pos % 48) + 48) % 48) / 12) // 0 = année bissextile du cycle
  const base = [0, 3, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0][month]
  if (month === 1) return kind === 'annuel' ? 1 : year === 0 ? 2 : 3
  return base
}
export interface CalState {
  d: number
  /** Position de la roue des 48 mois (nombre de mois depuis la référence du cycle). */
  mi: number
}
export function nightStep(kind: CalendarKind, s: CalState): CalState & { via: 'doigt' | 'levier' | null; k: number } {
  const d1 = s.d + 1
  if (d1 === 32) return { d: 1, mi: s.mi + 1, via: 'doigt', k: 0 }
  const k = extraTeeth(kind, s.mi)
  if (k >= 1 && d1 === 32 - k) return { d: 1, mi: s.mi + 1, via: 'levier', k }
  return { d: d1, mi: s.mi, via: null, k }
}

export function calendarFactory(kind: CalendarKind): MechanismFactory {
  return ({ M }) => {
    const b = new Builder(M)
    const root = b.root
    const perpetual = kind === 'perpetuel'

    // ------------------------------------------------------------ platine, minuterie, roues 24 h
    const plate = b.plate(root, [circle(0, 0, 13.2, 256)], [circle(0, 0, 0.62, 32)], [-0.8, 0], 'perlage')
    b.part('platine', 'Platine (côté cadran)', plate)
    const mw = motionWorks(b, M, A24_DATE, A_MIN, [A24_DAY])
    const C24 = mw.c24
    const w24day = mw.others[0]

    // ------------------------------------------------------------ étoile des quantièmes (31) + aiguille
    const dateStar = b.group(root, CD[0], CD[1])
    const a0d = ang(sub(C24, CD)) + 0.3 * P31
    const dStarMesh = b.shape(dateStar, [starOutline(Z31, RD_TIP, RD_ROOT, a0d, 0.06)], [circle(0, 0, 0.1, 16)], [0.45, 0.55], 'steel', 0.012)
    b.staff(dateStar, -0.1, 1.28, 0.09)
    const dateHand = b.group(dateStar)
    batonHand(b, dateHand, 2.3, 1.14)
    // dent de fin de mois : au 1er, juste passée devant le crochet au repos
    const h0 = ang(sub(G, CD))
    const sigma = h0 - 0.12 * P31
    // face côté trigonométrique quasi radiale : c'est elle que le crochet pousse
    const stepTooth: Pt[] = [polar(0.72, sigma - deg(14)), polar(1.28, sigma - deg(3)), polar(1.28, sigma), polar(0.72, sigma + deg(1))]
    const stepMesh = b.shape(dateStar, solid([circle(0, 0, 0.82, 48), stepTooth]), [circle(0, 0, 0.1, 16)], [0.58, 0.64], 'steel', 0.01)
    // doigt de mois : passe devant la roue des 48 mois au milieu du passage 31 → 1
    const RFm = dist(CD, CQ) - (R48 - 1.1 * M48)
    const mu = ang(sub(CQ, CD)) + 30.5 * P31
    const monthFinger = b.shape(dateStar, solid([circle(0, 0, 0.5, 32), ...capsule([0, 0], polar(RFm - 0.08, mu), 0.3), circle(...polar(RFm - 0.08, mu), 0.18, 16)]), [circle(0, 0, 0.1, 16)], [0.68, 0.76], 'steel', 0.012)
    b.part('etoile-quantiemes', 'Étoile des quantièmes (31 dents) et aiguille de date', dStarMesh, dateHand)
    b.part('dent-fin-de-mois', 'Dent de fin de mois (limaçon des quantièmes)', stepMesh)
    b.part('doigt-mois', 'Doigt de mois', monthFinger)

    // doigt de la roue 24 h (poussée du soir, bascule à minuit)
    const RFd = dist(C24, CD) - RD_ROOT - 0.02
    const pushDate = (F: Pt) => pushCW(F, CD, RD_TIP, RD_ROOT, a0d, P31, 0.01)
    const fDate = solveFinger(mw, RFd, pushDate, 0.5 * P31)
    const dateFinger = b.group(mw.g24)
    const dfMesh = b.lever(dateFinger, [polar(0.7, fDate), polar(RFd, fDate)], 0.28, [0.45, 0.55], [circle(0, 0, 0.55, 32)], 'steel', 0.1)
    const thJd = a0d + Math.round((ang(sub(CD, G)) + deg(40) - a0d) / P31 - 0.5) * P31 + 0.5 * P31
    const jDate = vJumper(b, CD, thJd, RD_ROOT + 0.05, 2.6, [0.45, 0.55], 1, 0.3)
    b.part('doigt-date', 'Doigt de quantième (roue 24 h)', dfMesh)
    b.part('sautoir-date', 'Sautoir des quantièmes', jDate.mesh, jDate.screw, jDate.spring, jDate.foot, jDate.footScrew)

    // ------------------------------------------------------------ étoile des jours (7) + aiguille
    const dayStar = b.group(root, CW[0], CW[1])
    const a0w = ang(sub(w24day.c, CW)) + 0.3 * P7
    const wStarMesh = b.shape(dayStar, [starOutline(Z7, RW_TIP, RW_ROOT, a0w, 0.12)], [circle(0, 0, 0.1, 16)], [0.36, 0.44], 'steel', 0.012)
    b.staff(dayStar, -0.1, 1.28, 0.09)
    const dayHand = b.group(dayStar)
    batonHand(b, dayHand, 2.2, 1.14)
    const RFw = dist(w24day.c, CW) - RW_ROOT - 0.02
    const pushDay = (F: Pt) => pushCW(F, CW, RW_TIP, RW_ROOT, a0w, P7, 0.02)
    const fDay = solveFinger({ c24: w24day.c, off24: w24day.off }, RFw, pushDay, 0.5 * P7)
    const dayFinger = b.group(w24day.g)
    const dwMesh = b.lever(dayFinger, [polar(0.7, fDay), polar(RFw, fDay)], 0.28, [0.36, 0.44], [circle(0, 0, 0.55, 32)], 'steel', 0.1)
    const thJw = a0w + Math.round((deg(180) - a0w) / P7 - 0.5) * P7 + 0.5 * P7
    const jDay = vJumper(b, CW, thJw, RW_ROOT + 0.05, 2.3, [0.36, 0.44], -1, 0.3)
    b.part('etoile-jours', 'Étoile des jours (7 dents) et aiguille', wStarMesh, dayHand)
    b.part('doigt-jours', 'Doigt des jours (seconde roue 24 h)', dwMesh)
    b.part('sautoir-jours', 'Sautoir des jours', jDay.mesh, jDay.screw, jDay.spring, jDay.foot, jDay.footScrew)

    // ------------------------------------------------------------ grand levier : crochet, palpeur, queue
    const hookArm = dist(G, CD) - R_STEP
    /** Rotation du levier (rad) pour un recul de w dents du crochet (sens horaire autour de G). */
    const lambda = (w: number) => (-w * P31 * R_STEP) / hookArm
    const HK = add(CD, mul(unit(h0), R_STEP))
    const feelPick = tangents(G, CQ, R_CAM).find((p) => dot(mul(perp(sub(p, G)), -1), sub(CQ, p)) > 0)!
    const tailPick = tangents(G, C24, R24CAM).find((p) => dot(mul(perp(sub(p, G)), -1), sub(C24, p)) > 0)!
    const feelArm = dist(feelPick, G)
    const tailArm = dist(tailPick, G)
    const feelPerTooth = (feelArm * P31 * R_STEP) / hookArm
    const tailPerTooth = (tailArm * P31 * R_STEP) / hookArm
    const lever = b.group(root, G[0], G[1])
    const lh = sub(HK, G)
    const lf = sub(feelPick, G)
    const lt = sub(tailPick, G)
    const outF = norm(sub(feelPick, CQ))
    const outT = norm(sub(tailPick, C24))
    const hookBack = add(lh, mul(norm(sub(G, CD)), 0.35))
    const leverMesh = b.shape(
      lever,
      solid([
        circle(0, 0, 0.6, 40),
        ...capsule([0, 0], hookBack, 0.5),
        ...capsule([0, 0], add(lf, mul(outF, 0.35)), 0.46),
        ...capsule([0, 0], add(lt, mul(outT, 0.35)), 0.46),
      ]),
      [circle(0, 0, 0.14, 20)],
      [0.58, 0.64],
      'steel',
      0.02,
    )
    // crochet (pointe en V vers la dent), palpeur et queue (becs arrondis)
    const hookDir = perp(norm(sub(HK, CD))) // sens trigonométrique autour de l'étoile
    const hookTip: Pt[] = [add(lh, mul(hookDir, -0.18)), add(lh, mul(norm(sub(CD, G)), 0.05)), add(lh, mul(hookDir, 0.22)), add(hookBack, mul(hookDir, 0.22)), add(hookBack, mul(hookDir, -0.22))]
    const hookMesh = b.shape(lever, solid([hookTip]), [], [0.58, 0.64], 'steel', 0.01)
    const noses = b.shape(lever, solid([circle(lf[0], lf[1], 0.22, 20), ...capsule(lf, add(lf, mul(outF, 0.4)), 0.36), circle(lt[0], lt[1], 0.22, 20), ...capsule(lt, add(lt, mul(outT, 0.4)), 0.36)]), [], [0.58, 0.64], 'steel', 0.01)
    const leverScrew = b.screw(root, G[0], G[1], 0.64, 0.36)
    // ressort du grand levier : le pousse à pivoter (le palpeur cherche la came)
    const sp = add(G, mul(norm(lt), 1.6))
    const spPush = mul(perp(norm(lt)), -1)
    const spTip = sub(sp, mul(spPush, 0.3))
    const spAnchor = add(add(spTip, mul(norm(lt), 2.4)), mul(spPush, -0.5))
    const lvSpring = b.spring(root, [spAnchor, add(mul(add(spAnchor, spTip), 0.5), mul(spPush, -0.3)), spTip], 0.13, [0.58, 0.63], true)
    const lvFoot = b.shape(root, [circle(spAnchor[0], spAnchor[1], 0.32, 24)], [], [0.58, 0.63], 'steel', 0.015)
    const lvFootScrew = b.screw(root, spAnchor[0], spAnchor[1], 0.63, 0.22)
    b.part('grand-levier', 'Grand levier (crochet, palpeur, queue)', leverMesh, hookMesh, noses, leverScrew, lvSpring, lvFoot, lvFootScrew)

    // came de la roue 24 h : encoche au passage de minuit (relâche puis réarme le grand levier)
    const tailAng = ang(sub(tailPick, C24))
    const notch = (x: number) => (x < 0 || x > deg(10) ? 0 : x < deg(2) ? smooth(x / deg(2)) : x < deg(5) ? 1 : 1 - smooth((x - deg(5)) / deg(5)))
    const camPts: Pt[] = []
    const NC = 360
    const relAng0 = tailAng - mw.off24 // angle local sous la queue à minuit
    for (let i = 0; i < NC; i++) {
      const a = (i / NC) * TAU
      const x = wrap(relAng0 - a)
      const r = R24CAM - (W_MAX + 0.15) * tailPerTooth * notch(x > Math.PI ? x - TAU : x)
      camPts.push(polar(r, a))
    }
    // came ajourée : couronne profilée + trois bras
    const camHoles: Poly[] = []
    for (let k = 0; k < 3; k++) {
      const a0 = (k * TAU) / 3 + deg(14)
      const a1 = ((k + 1) * TAU) / 3 - deg(14)
      const hole: Pt[] = []
      for (let i = 0; i <= 20; i++) hole.push(polar(R24CAM - (W_MAX + 0.15) * tailPerTooth - 0.35, a0 + ((a1 - a0) * i) / 20))
      for (let i = 20; i >= 0; i--) hole.push(polar(0.55, a0 + ((a1 - a0) * i) / 20))
      camHoles.push(hole)
    }
    const cam24 = b.shape(mw.g24, [camPts], [circle(0, 0, 0.1, 16), ...camHoles], [0.58, 0.64], 'steel', 0.01)
    b.part('came-24h', 'Came de la roue 24 h (déclenche le grand levier)', cam24)

    // ------------------------------------------------------------ roue des 48 mois + came + disque des mois
    const wheel48 = b.group(root, CQ[0], CQ[1])
    const w48Mesh = b.disc(wheel48, { teeth: Z48, module: M48, level: [0.68, 0.76], material: 'brass' })
    b.staff(wheel48, -0.1, 0.95, 0.09)
    // came : le palpeur est au repos au rayon R_CAM ; une encoche par mois court
    const feelAng = ang(sub(feelPick, CQ))
    const rCam = (k: number) => (k === 0 ? R_CAM : R_CAM - (k + MARGIN) * feelPerTooth)
    const camQ: Pt[] = []
    const NQ = 48 * 16
    for (let i = 0; i < NQ; i++) {
      // position de la roue telle que ce point local soit sous le palpeur : feelAng = rot + a, rot = mi·P48
      const a = (i / NQ) * TAU
      const miF = wrap(feelAng - a) / P48
      const m0 = Math.floor(miF + 0.5)
      const f = miF + 0.5 - m0 // 0..1 à travers la position
      const kHere = extraTeeth(kind, m0)
      const kPrev = extraTeeth(kind, m0 - 1)
      const kNext = extraTeeth(kind, m0 + 1)
      // paliers reliés par des rampes centrées sur les limites de secteur
      let r = rCam(kHere)
      if (f < 0.18) {
        const mid = (rCam(kPrev) + rCam(kHere)) / 2
        r = mid + (rCam(kHere) - mid) * smooth(f / 0.18)
      } else if (f > 0.82) {
        const mid = (rCam(kHere) + rCam(kNext)) / 2
        r = rCam(kHere) + (mid - rCam(kHere)) * smooth((f - 0.82) / 0.18)
      }
      camQ.push(polar(r, a))
    }
    const camMesh = b.shape(wheel48, [camQ], [circle(0, 0, 0.1, 16)], [0.58, 0.64], 'steel', 0.012)
    // disque des années du cycle (B, 1, 2, 3 : un quart de tour par an), lu dans un guichet
    const winAng = ang(sub([0, 0], CQ))
    const discR = R48 - 0.2
    const discTex = printedTexture(discR, (g) => {
      g.fillStyle = '#efebe3'
      g.fillRect(-discR, -discR, 2 * discR, 2 * discR)
      if (!perpetual) return
      for (let y = 0; y < 4; y++) {
        // secteur de l'année y : il passe sous le guichet pendant ses 12 mois ; symbole répété
        // tous les 4 mois pour qu'il y en ait toujours un dans le guichet
        if (y === 0) {
          g.fillStyle = 'rgba(155, 28, 28, 0.12)'
          g.beginPath()
          g.moveTo(0, 0)
          g.arc(0, 0, discR, winAng - 12 * P48 + P48 / 2, winAng + P48 / 2)
          g.closePath()
          g.fill()
        }
        for (const mo of [1.5, 5.5, 9.5]) {
          const a = winAng - (12 * y + mo) * P48
          const [x, yy] = polar(discR - 0.85, a)
          g.fillStyle = y === 0 ? '#9b1c1c' : '#050607'
          textAt(g, y === 0 ? 'B' : String(y), x, yy, a - Math.PI / 2, 0.7, 'Inter', 700)
        }
      }
    })
    b.own(discTex)
    const yearDisc = b.mesh(flatDisc(discR, 0.9, 160), b.own(printMaterial(discTex, { roughness: 0.55, clearcoat: 0.1 })), wheel48)
    yearDisc.castShadow = false
    const thJq = winAng + deg(115)
    const jQ = vJumper(b, CQ, thJq, R48 - 1.25 * M48 + 0.03, 2.2, [0.68, 0.76], 1, 0.28)
    // roue des mois (12 dents, 4:1) : un tour par an, porte l'aiguille des mois
    const monthWheel = b.group(root, CMO[0], CMO[1])
    const mwMesh = b.disc(monthWheel, { teeth: Z12, module: M48, level: [0.68, 0.76], material: 'brass' })
    // calage des dentures 48/12 (l'aiguille, elle, reste sur le groupe)
    mwMesh.rotation.z = meshOffset(0, Z48, Z12, ang(sub(CMO, CQ)))
    b.staff(monthWheel, -0.1, 1.28, 0.08)
    const monthHand = b.group(monthWheel)
    batonHand(b, monthHand, 2.2, 1.14)
    b.part('roue-48', perpetual ? 'Roue et came des 48 mois (4 ans), disque des années' : 'Roue et came-programme des mois', w48Mesh, camMesh, yearDisc)
    b.part('roue-mois', 'Roue des mois (un tour par an) et aiguille', mwMesh, monthHand)
    b.part('sautoir-mois', 'Sautoir de la roue des 48 mois', jQ.mesh, jQ.screw, jQ.spring, jQ.foot, jQ.footScrew)

    // ------------------------------------------------------------ cadran : compteurs imprimés, guichet des années
    const lacquer = b.own(new THREE.MeshPhysicalMaterial({ color: '#efebe3', roughness: 0.55, clearcoat: 0.12, clearcoatRoughness: 0.3 }))
    const counterRing = (c: Pt, labels: string[], size: number, id: string, name: string) => {
      const R = 2.6
      const tex = printedTexture(R, (g) => {
        g.fillStyle = '#efebe3'
        g.fillRect(-R, -R, 2 * R, 2 * R)
        g.fillStyle = '#050607'
        const n = labels.length
        for (let i = 0; i < n; i++) {
          const a = deg(90) - (i * TAU) / n
          const [x, y] = polar(2.1, a)
          textAt(g, labels[i], x, y, a - Math.PI / 2, size, 'Inter', 700)
          const [tx, ty] = polar(1.62, a)
          g.beginPath()
          g.arc(tx, ty, 0.045, 0, TAU)
          g.fill()
        }
      })
      b.own(tex)
      const ring = b.shape(root, [circle(c[0], c[1], R, 128)], [circle(c[0], c[1], 1.45, 96)], [1.02, 1.07], 'steel', 0.01)
      ring.material = [lacquer, lacquer]
      const printed = b.mesh(flatRing(1.5, R - 0.03, 1.071, 128), b.own(printMaterial(tex, { roughness: 0.55, clearcoat: 0.1 })))
      printed.position.set(c[0], c[1], 0)
      printed.castShadow = false
      b.part(id, name, ring, printed)
      return ring
    }
    counterRing(CD, Array.from({ length: 31 }, (_, i) => (i % 2 === 0 ? String(i + 1) : '·')), 0.42, 'compteur-date', 'Compteur des quantièmes')
    counterRing(CW, DAY_ABBR.map((_, i) => DAY_ABBR[i]), 0.42, 'compteur-jours', 'Compteur des jours')
    counterRing(CMO, MONTH_ABBR, 0.34, 'compteur-mois', 'Compteur des mois')
    // guichet des années du cycle (perpétuel seulement)
    const wc = add(CQ, mul(unit(winAng), discR - 0.85))
    const winPoly = roundedRect(1.25, 1.15, 0.2).map(([x, y]) => {
      const c = Math.cos(winAng - Math.PI / 2)
      const s = Math.sin(winAng - Math.PI / 2)
      return [wc[0] + x * c - y * s, wc[1] + x * s + y * c] as Pt
    })
    const ghostMat = b.own(new THREE.MeshPhysicalMaterial({ color: '#f4efe6', roughness: 0.4, transparent: true, opacity: 0.1, depthWrite: false }))
    const ghostHoles: Poly[] = [circle(0, 0, 0.7, 24), circle(CD[0], CD[1], 2.6, 96), circle(CW[0], CW[1], 2.6, 96), circle(CMO[0], CMO[1], 2.6, 96)]
    if (perpetual) ghostHoles.push(circle(wc[0], wc[1], 1.1, 64))
    const ghost = b.shape(root, [circle(0, 0, 13.0, 256)], ghostHoles, [1.0, 1.04], 'steel', 0)
    ghost.material = ghostMat
    ghost.castShadow = false
    ghost.renderOrder = 5
    const winParts: THREE.Object3D[] = [ghost]
    if (perpetual) {
      const winPlate = b.shape(root, [circle(wc[0], wc[1], 1.1, 64)], [winPoly], [1.0, 1.06], 'steel', 0.01)
      winPlate.material = [lacquer, lacquer]
      const winFrame = b.shape(root, offset([winPoly], 0.12), [winPoly], [1.0, 1.1], 'gold', 0.015)
      winParts.push(winPlate, winFrame)
    }
    b.part('guichet', perpetual ? 'Cadran et guichet de l’année bissextile' : 'Cadran', ...winParts)

    // ------------------------------------------------------------ liaison
    const arrow = flowArrow(b, [
      [0.9, 0.8, 0.9],
      [1.9, 2.5, 1.2],
      [C24[0] + 0.6, C24[1] - 0.8, 0.95],
      [CD[0] - 1.4, CD[1] + 1.6, 0.9],
    ])

    // ------------------------------------------------------------ état : nuits calculées une à une
    let t0: number | null = null
    let day0 = 0
    let wd0 = 0
    let start: CalState = { d: 1, mi: 0 }
    const corrections = new Map<number, { d: number; m: number }>()
    let dayCorr = 0
    let cache: { day: number; st: CalState } | null = null
    let realClock = 0
    let lastT = 0
    let showLink = true
    let last = { st: start as CalState, wd: 0, via: null as 'doigt' | 'levier' | null, k: 0 }

    const applyCorr = (st: CalState, c: { d: number; m: number } | undefined): CalState => {
      if (!c) return st
      let { d, mi } = st
      for (let i = 0; i < c.d; i++) {
        d++
        if (d === 32) {
          d = 1
          mi++
        }
      }
      mi += c.m
      return { d, mi }
    }
    /** État établi du mécanisme après les événements de la nuit du jour `day`. */
    const settled = (day: number): CalState => {
      if (!cache || day < cache.day) cache = { day: day0, st: applyCorr(start, corrections.get(day0)) }
      while (cache.day < day) {
        const n = nightStep(kind, cache.st)
        cache = { day: cache.day + 1, st: applyCorr({ d: n.d, mi: n.mi }, corrections.get(cache.day + 1)) }
      }
      return cache.st
    }

    const update = (t: number, _dtw: number, dtReal: number) => {
      realClock += dtReal
      lastT = t
      const ltm = localTime(t)
      if (t0 === null) {
        // réglé la veille sur le calendrier civil : la nuit écoulée est jouée par le mécanisme
        t0 = t
        const y = localTime(t - 86400)
        day0 = ltm.day - 1
        wd0 = y.date.getDay()
        start = { d: y.date.getDate(), mi: (((y.date.getFullYear() % 4) + 4) % 4) * 12 + y.date.getMonth() }
        cache = null
      }
      const s = ltm.s
      mw.update(s)
      const day = ltm.day
      const prev = settled(day - 1)
      const night = nightStep(kind, prev)
      const now = applyCorr({ d: night.d, mi: night.mi }, corrections.get(day))
      const th = mw.th24(s)

      // --- quantièmes : position continue (en dents) de l'étoile
      let pos = prev.d - 1 // 0 = le 1er
      const jf = s < JUMP ? smooth(s / JUMP) : 1
      // poussée du soir (pour la nuit suivante)
      let adv = 0
      if (s > 12 * 3600) adv = Math.min(0.5, pushDate([C24[0] + RFd * Math.cos(mw.off24 + th + fDate), C24[1] + RFd * Math.sin(mw.off24 + th + fDate)]) / P31)
      // grand levier : recul limité par la came des mois ; au retour, pousse la dent de fin de mois
      const kNight = night.via === 'levier' ? night.k : 0
      const allow = s < 3600 ? W_MAX * notch(th) : 0
      const camAllow = extraTeeth(kind, prev.mi) === 0 ? 0 : extraTeeth(kind, prev.mi) + MARGIN
      const w = Math.min(allow, camAllow)
      let extra = 0
      if (kNight > 0 && s < 3600) {
        // après le recul maximal, le crochet revient : la dent (à kNight dents) est poussée jusqu'au 1er
        const past = th > deg(5)
        extra = past ? kNight - Math.min(kNight, w) : 0
      }
      if (s < 3600) {
        // nuit en cours : saut du doigt (d → d + 1), puis poussée du grand levier
        pos = prev.d - 1 + jf + extra
        if (jf < 1) pos = prev.d - 1 + 0.5 + 0.5 * jf
        adv = 0
      } else pos = now.d - 1
      // correctifs manuels : l'état établi a changé ; la position suit (animation courte)
      if (s >= 3600) pos = now.d - 1
      const datePos = pos + adv
      const rotD = -datePos * P31
      dateStar.rotation.z = rotD
      jDate.set(liftOf(wrap(-rotD) / P31) * (RD_TIP - RD_ROOT - 0.05))
      lever.rotation.z = lambda(w)

      // --- roue des 48 mois : un cran quand l'étoile passe du 31 au 1er
      let miShow = s < 3600 ? prev.mi : now.mi
      if (s < 3600 && night.mi > prev.mi) {
        // passage 31 → 1 : quand la position franchit 30 → 31 (dent du 31 vers celle du 1er)
        const through = clamp01(datePos - 30)
        miShow = prev.mi + smooth(through)
      }
      wheel48.rotation.z = miShow * P48
      jQ.set(liftOf(miShow) * 1.1 * M48 * 2)
      // roue des mois : 4 fois plus vite, en sens horaire (engrenage extérieur)
      monthWheel.rotation.z = -miShow * 4 * P48

      // --- jours de la semaine
      const nights = day - day0
      const wd = (((wd0 + nights + dayCorr) % 7) + 7) % 7
      let wAdv = 0
      if (s > 12 * 3600) wAdv = Math.min(0.5 * P7, pushDay([w24day.c[0] + RFw * Math.cos(w24day.off + th + fDay), w24day.c[1] + RFw * Math.sin(w24day.off + th + fDay)]))
      let wBase = -wd * P7
      if (jf < 1) {
        wBase = -(wd - 1) * P7 - 0.5 * P7 - 0.5 * P7 * jf
        wAdv = 0
      }
      const rotW = wBase - wAdv
      dayStar.rotation.z = rotW
      jDay.set(liftOf(wrap(-rotW) / P7) * (RW_TIP - RW_ROOT - 0.05))

      last = { st: now, wd, via: night.via, k: night.k }
      arrow.group.visible = showLink
      arrow.update(realClock)
    }

    // ------------------------------------------------------------ commandes
    const nextDate = (month: number, dayOfMonth: number, hour: number, minYear?: number) => {
      const now = new Date(lastT * 1000)
      let y = minYear ?? now.getFullYear()
      let d = new Date(y, month, dayOfMonth, hour, 0, 0)
      if (!minYear && d.getTime() / 1000 < lastT + 60) {
        y++
        d = new Date(y, month, dayOfMonth, hour, 0, 0)
      }
      return d.getTime() / 1000
    }
    const correct = (dd: number, dm: number) => {
      const day = localTime(lastT).day
      const c = corrections.get(day) ?? { d: 0, m: 0 }
      corrections.set(day, { d: c.d + dd, m: c.m + dm })
      cache = null
    }
    const controls: MechanismControl[] = [
      { id: 'feb', label: 'Fin février', kind: 'seek', seekTo: () => nextDate(1, 28, 23), speed: 1200, hint: '28 février, 23 h' },
      { id: 'apr', label: 'Fin avril (30 j)', kind: 'seek', seekTo: () => nextDate(3, 30, 23), speed: 1200, hint: '30 avril, 23 h' },
    ]
    if (perpetual) controls.push({ id: '2100', label: 'Février 2100', kind: 'seek', seekTo: () => nextDate(1, 28, 23, 2100), speed: 1200, hint: '2100 n’est pas bissextile' })
    controls.push(
      { id: 'cd', label: 'Date +1', kind: 'press', hint: 'Correcteur du quantième', onPress: () => correct(1, 0) },
      { id: 'cm', label: 'Mois +1', kind: 'press', hint: 'Correcteur du mois', onPress: () => correct(0, 1) },
      { id: 'cw', label: 'Jour +1', kind: 'press', hint: 'Correcteur du jour', onPress: () => (dayCorr += 1) },
      { id: 'link', label: 'Liaison avec la minuterie', kind: 'toggle', value: () => showLink, onPress: () => (showLink = !showLink), hint: 'D’où vient l’énergie' },
    )

    const yearLabel = (mi: number) => {
      const y = Math.floor((((mi % 48) + 48) % 48) / 12)
      return y === 0 ? 'année bissextile' : `${y}${y === 1 ? 're' : 'e'} année après la bissextile`
    }
    const readouts = () => {
      const ltm = localTime(lastT)
      const st = last.st
      const m = ((st.mi % 12) + 12) % 12
      const civilD = ltm.date.getDate()
      const civilM = ltm.date.getMonth()
      const ok = civilD === st.d && civilM === m && ltm.date.getDay() === last.wd
      const k = extraTeeth(kind, st.mi)
      const out: { label: string; value: string; warn?: boolean }[] = [
        { label: 'Affiché', value: `${JOURS[last.wd]} ${st.d} ${MOIS[m]}` },
        { label: 'Date civile', value: `${JOURS[ltm.date.getDay()]} ${civilD} ${MOIS[civilM]} ${ltm.date.getFullYear()}` },
        ok ? { label: 'Concordance', value: 'le calendrier est juste' } : { label: 'À corriger', value: kind === 'annuel' && civilM === 2 ? 'février compté 30 jours : corriger le 1er mars' : 'le mécanisme n’a pas suivi le calendrier civil', warn: true },
        { label: 'Mois en cours', value: `${31 - k} jours pour le mécanisme${k ? ` : le grand levier recule de ${k} dent${k > 1 ? 's' : ''}` : ' : saut normal du 31 au 1er'}` },
      ]
      if (perpetual) out.push({ label: 'Cycle de 4 ans', value: yearLabel(st.mi) })
      if (last.via === 'levier' && ltm.s < 3600) out.push({ label: 'Cette nuit', value: `fin de mois : ${last.k + 1} dents d’un coup (grand levier)` })
      return out
    }

    return {
      root,
      update,
      controls,
      readouts,
      parts: b.parts,
      extent: 27.5,
      defaultSpeed: 3600,
      tilt: 0.5,
      dispose: () => b.dispose(),
    }
  }
}

export default calendarFactory('perpetuel')
