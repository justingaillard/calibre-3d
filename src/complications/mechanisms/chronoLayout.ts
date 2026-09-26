/**
 * Implantation du chronographe de l'atelier — géométrie pure (aucune dépendance Three), vérifiée
 * par tests/chrono.test.ts.
 *
 * Vue côté ponts, +Z vers le spectateur : +Y = 12 h, +X = 9 h (image miroir de la vue cadran).
 * Un mobile qui tourne en sens horaire vu du cadran tourne donc ici en sens trigonométrique.
 *
 * Règle de construction des leviers : un point d'un levier se déplace perpendiculairement au rayon
 * qui le relie au pivot. Pour qu'un bec agisse radialement sur la roue à colonnes, un frein sur la
 * roue de chronographe ou un marteau sur un cœur, le pivot est placé sur la tangente au point de
 * contact (cercle de Thalès). La roue d'embrayage reste en prise avec la roue d'entraînement parce
 * que le pivot de sa bascule est aligné avec leurs deux centres : leur entraxe ne varie qu'au second
 * ordre quand la bascule pivote.
 */

export type P2 = [number, number]

// ------------------------------------------------------------------ outils 2D
export const add = (a: P2, b: P2): P2 => [a[0] + b[0], a[1] + b[1]]
export const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]]
export const mul = (a: P2, k: number): P2 => [a[0] * k, a[1] * k]
export const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1]
export const cross = (a: P2, b: P2) => a[0] * b[1] - a[1] * b[0]
export const len = (a: P2) => Math.hypot(a[0], a[1])
export const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const unit = (a: number): P2 => [Math.cos(a), Math.sin(a)]
export const perp = (a: P2): P2 => [-a[1], a[0]]
export const ang = (a: P2) => Math.atan2(a[1], a[0])
export const norm = (a: P2): P2 => mul(a, 1 / len(a))
const deg = (d: number) => (d * Math.PI) / 180
const TAU = Math.PI * 2
/** Angle ramené dans ]−π, π]. */
export const wrapPi = (a: number) => a - TAU * Math.round(a / TAU)

export function rotAbout(p: P2, c: P2, a: number): P2 {
  const d = sub(p, c)
  const co = Math.cos(a)
  const s = Math.sin(a)
  return [c[0] + d[0] * co - d[1] * s, c[1] + d[0] * s + d[1] * co]
}

/** Intersection de deux cercles ; `side` choisit la solution à gauche (+1) ou à droite (−1) de c1→c2. */
export function circleX(c1: P2, r1: number, c2: P2, r2: number, side: 1 | -1): P2 {
  const d = dist(c1, c2)
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a))
  const u = mul(sub(c2, c1), 1 / d)
  return add(add(c1, mul(u, a)), mul(perp(u), side * h))
}

/** Les deux points de tangence depuis P au cercle (K, r). */
export function tangentPoints(P: P2, K: P2, r: number): [P2, P2] {
  const d = dist(P, K)
  const a = Math.acos(Math.min(1, r / d))
  const b = ang(sub(P, K))
  return [add(K, mul(unit(b + a), r)), add(K, mul(unit(b - a), r))]
}

/** Distance d'un point à un segment. */
export function segDist(p: P2, a: P2, b: P2) {
  const ab = sub(b, a)
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)))
  return dist(p, add(a, mul(ab, t)))
}

// ------------------------------------------------------------------ cœur de remise à zéro
/**
 * Cœur (même contour que `heartOutline` du kit) : rayon r0 = 0,42 r au creux, croissant
 * linéairement jusqu'à r à la pointe opposée. Creux vers −Y à l'angle 0.
 */
export function heartRadius(r: number, a: number) {
  // a : angle polaire local mesuré depuis la direction du creux (−Y)
  const u = Math.abs(wrapPi(a)) / Math.PI
  return r * (0.42 + 0.58 * u)
}

/**
 * Appui d'une face plane sur le cœur : distance du centre à la face quand le cœur est tourné de φ
 * par rapport à sa position de zéro (creux face au marteau). Minimum en φ = 0, croissante en |φ|.
 */
export function heartSupport(r: number, phi: number, n = 720) {
  let best = -Infinity
  for (let i = 0; i < n; i++) {
    const a = -Math.PI + (i / n) * TAU
    best = Math.max(best, heartRadius(r, a) * Math.cos(a + phi))
  }
  return best
}

/**
 * Appui d'un galet de rayon ρ sur le cœur (rattrapante) : distance du centre du cœur au centre du
 * galet, le galet étant sur la droite du creux et le cœur tourné de φ.
 */
export function heartRoller(r: number, rho: number, phi: number, n = 720) {
  let best = -Infinity
  for (let i = 0; i < n; i++) {
    const a = -Math.PI + (i / n) * TAU
    const rr = heartRadius(r, a)
    const along = rr * Math.cos(a + phi)
    const side = rr * Math.sin(a + phi)
    if (Math.abs(side) <= rho) best = Math.max(best, along + Math.sqrt(rho * rho - side * side))
  }
  return best
}

/** Table monotone φ ↦ appui (φ ∈ [0, π]) et sa réciproque : le marteau fixe |φ| maximal. */
export class HeartTable {
  readonly phis: number[] = []
  readonly vals: number[] = []
  constructor(f: (phi: number) => number, n = 181) {
    let m = -Infinity
    for (let i = 0; i < n; i++) {
      const phi = (i / (n - 1)) * Math.PI
      m = Math.max(m, f(phi))
      this.phis.push(phi)
      this.vals.push(m)
    }
  }
  at(phi: number) {
    const x = Math.min(Math.PI, Math.abs(wrapPi(phi)))
    const i = Math.min(this.phis.length - 2, Math.floor((x / Math.PI) * (this.phis.length - 1)))
    const t = (x - this.phis[i]) / (this.phis[i + 1] - this.phis[i])
    return this.vals[i] + (this.vals[i + 1] - this.vals[i]) * t
  }
  /** |φ| maximal pour lequel l'appui ne dépasse pas d. */
  maxPhi(d: number) {
    if (d <= this.vals[0]) return 0
    for (let i = 1; i < this.vals.length; i++)
      if (this.vals[i] >= d) {
        const t = (d - this.vals[i - 1]) / Math.max(1e-9, this.vals[i] - this.vals[i - 1])
        return this.phis[i - 1] + (this.phis[i] - this.phis[i - 1]) * t
      }
    return Math.PI
  }
}

// ------------------------------------------------------------------ niveaux
/** Niveaux (mm) au-dessus du pont du mouvement de base (face supérieure = 0). */
export const LV = {
  plate: [-0.8, 0] as [number, number],
  fourth: [0.1, 0.2] as [number, number],
  ratchet: [0.22, 0.34] as [number, number],
  brake: [0.42, 0.54] as [number, number],
  clutch: [0.6, 0.72] as [number, number],
  train: [0.78, 0.88] as [number, number],
  counter: [0.94, 1.04] as [number, number],
  hammer: [1.1, 1.24] as [number, number],
  split: [1.32, 1.42] as [number, number],
  splitTop: [1.48, 1.6] as [number, number],
  columnsTop: 1.02,
  /** Aiguilles (côté cadran, sous la platine). */
  hands: -1.25,
}

// ------------------------------------------------------------------ paramètres
export const CH = {
  /** Module des roues de chronographe (denture fine). */
  m: 0.07,
  zRun: 80,
  zDrv: 80,
  zCpl: 30,
  /** Axe de la roue de secondes du mouvement de base (petite seconde à 9 h). */
  D: [6.2, 0] as P2,
  /** Distance du pivot de la bascule au-delà de la roue d'embrayage, sur la droite D → C. */
  kClutch: 1.8,
  /** Débattement de la roue d'embrayage (mm). */
  cplStroke: 0.22,
  /** Roue à colonnes. */
  K: [-1.4, 5.6] as P2,
  columns: 6,
  rCol: 1.25,
  rFloor: 0.74,
  rRatchet: 1.45,
  rRatchetRoot: 1.27,
  /** Frein : point d'appui sur la denture de la roue de chronographe, côté du pivot. */
  brakeAngle: deg(135),
  brakeSide: -1 as 1 | -1,
  brakeLift: 0.12,
  /** Marteau : pivot et sens de frappe (+1 trigonométrique). */
  H: [-3.5, 4] as P2,
  sH: -1 as 1 | -1,
  hammerMargin: 0.1,
  /** Compteur de minutes (30 min, à 3 h côté cadran). */
  M: [-6.2, 0] as P2,
  rFinger: 2.45,
  zInt: 20,
  zMin: 30,
  mCounter: 0.13,
  interSide: 1 as 1 | -1,
  interDist: 3.6,
  heartRun: 0.95,
  heartMin: 0.7,
  /** Poussoirs (angles vue côté ponts) : A départ/arrêt à 2 h, B remise à zéro à 4 h, C rattrapante à 10 h. */
  pusherA: deg(150),
  pusherB: deg(210),
  pusherC: deg(30),
  pusherR: 13.15,
  pusherStroke: 0.7,
  /** Pivot du levier de commande (poussoir A → roue à colonnes). */
  PA: [-8.1, 7.3] as P2,
  /** Pivot du levier de remise à zéro (poussoir B → goupille du marteau). */
  PR: [-12, -3.8] as P2,
  /** Goupille du marteau, poussée par le levier de remise à zéro. */
  hammerTail: [-8.86, -0.5] as P2,
  plateR: 14,
  /** Rattrapante : roue (jante lisse), pince en ciseaux centrée sur `clampAt`, poussoir C à 8 h. */
  splitR: 2.5,
  clampAt: deg(-60),
  clampSpread: deg(40),
  clampLift: 0.1,
  K2dist: 6.9,
  rCol2: 0.95,
  rFloor2: 0.56,
  rRatchet2: 1.12,
  pusherSplit: deg(-30),
  PC: [8.5, -8.3] as P2,
  splitHeart: 0.8,
  roller: 0.2,
}
export type ChronoParams = typeof CH

// ------------------------------------------------------------------ implantation
export function chronoLayout(p: ChronoParams = CH) {
  const O: P2 = [0, 0]
  const D = p.D
  const R = (z: number, m = p.m) => (m * z) / 2
  const rRun = R(p.zRun)
  const rDrv = R(p.zDrv)
  const rCpl = R(p.zCpl)

  // ---- embrayage horizontal : roue d'embrayage toujours en prise avec la roue d'entraînement
  const Ce = circleX(D, rDrv + rCpl, O, rRun + rCpl, -1)
  const Pc = add(Ce, mul(norm(sub(Ce, D)), p.kClutch))
  // sens de rotation qui écarte la roue d'embrayage de la roue de chronographe
  const sC = Math.sign(dot(perp(sub(Ce, Pc)), sub(Ce, O))) as 1 | -1
  const dC = p.cplStroke / p.kClutch
  const Cd = rotAbout(Ce, Pc, sC * dC)
  // bec de la bascule (débrayée : sur une colonne) : tangence depuis le pivot, du côté où le
  // débrayage l'écarte de la roue à colonnes
  const clutchBeak = tangentPoints(Pc, p.K, p.rCol).find((q) => sC * dot(perp(sub(q, Pc)), sub(q, p.K)) > 0)!
  const thetaClutch = ang(sub(clutchBeak, p.K))
  const colPitch = TAU / p.columns
  /** Angles (repère fixe) des creux quand le chronographe est arrêté. */
  const gapAt = (theta: number) => {
    const x = wrapPi(theta - thetaClutch - colPitch / 2)
    return wrapPi(x - colPitch * Math.round(x / colPitch))
  }

  // ---- frein : appui radial sur la denture ; bec dans un creux à l'arrêt (serré par son ressort)
  const T = mul(unit(p.brakeAngle), rRun + p.m)
  const tDir = unit(p.brakeAngle + p.brakeSide * (Math.PI / 2))
  const brakeAt = (L: number) => {
    const P = add(T, mul(tDir, L))
    // sens qui soulève le frein (écarte T de la roue)
    const s = Math.sign(dot(perp(sub(T, P)), T)) as 1 | -1
    const beak = tangentPoints(P, p.K, p.rCol).find((q) => s * dot(perp(sub(q, P)), sub(q, p.K)) > 0)!
    return { P, s, beak, err: gapAt(ang(sub(beak, p.K))) }
  }
  // longueur du bras : le bec doit tomber au milieu d'un creux quand le chronographe est arrêté
  let brakeL = NaN
  {
    let prev = brakeAt(1.2)
    for (let L = 1.25; L <= 8; L += 0.05) {
      const cur = brakeAt(L)
      if (Math.sign(cur.err) !== Math.sign(prev.err) && Math.abs(cur.err - prev.err) < 0.5) {
        let lo = L - 0.05
        let hi = L
        for (let i = 0; i < 50; i++) {
          const mid = (lo + hi) / 2
          if (Math.sign(brakeAt(mid).err) === Math.sign(brakeAt(lo).err)) lo = mid
          else hi = mid
        }
        brakeL = (lo + hi) / 2
        break
      }
      prev = cur
    }
  }
  const brake = brakeAt(brakeL)
  const dB = p.brakeLift / brakeL
  const brakeBeakStroke = dist(brake.beak, brake.P) * dB

  // ---- compteur de minutes : doigt de la roue de chronographe → roue intermédiaire → compteur
  const rInt = R(p.zInt, p.mCounter)
  const rMin = R(p.zMin, p.mCounter)
  const I = circleX(O, p.interDist, p.M, rInt + rMin, p.interSide)

  // ---- marteau : faces sur les cœurs (Thalès), un seul sens de frappe
  const supO = heartSupport(p.heartRun, 0)
  const supM = heartSupport(p.heartMin, 0)
  const faceFor = (X: P2, d: number, s: 1 | -1) => {
    const w = sub(p.H, X)
    const a = Math.acos(d / len(w))
    for (const k of [1, -1]) {
      const u = unit(ang(w) + k * a)
      const F = add(X, mul(u, d))
      if (s * dot(perp(sub(F, p.H)), sub(X, F)) > 0) return { F, u }
    }
    throw new Error('marteau : aucune face')
  }
  const sH = p.sH
  const faceO = faceFor(O, supO, sH)
  const faceM = faceFor(p.M, supM, sH)
  const armO = dist(faceO.F, p.H)
  const armM = dist(faceM.F, p.H)
  // course : au repos, les faces laissent tourner les cœurs (pointe comprise)
  const dH = Math.max((p.heartRun - supO + p.hammerMargin) / armO, (p.heartMin - supM + p.hammerMargin) / armM)
  // doigt de blocage : devant une colonne en marche (butée), face à un creux à l'arrêt
  let finger = { theta: 0, Z: [0, 0] as P2, align: -1 }
  for (let k = 0; k < p.columns; k++) {
    const theta = thetaClutch + colPitch / 2 + k * colPitch
    const Z = add(p.K, mul(unit(theta), p.rCol + 0.035))
    const v = mul(perp(sub(Z, p.H)), sH)
    const align = dot(norm(v), norm(sub(p.K, Z)))
    if (align > finger.align) finger = { theta, Z, align }
  }
  // la frappe relâchée (au repos), les faces sont à la distance d'appui + course
  const faceORest = rotAbout(faceO.F, p.H, -sH * dH)
  const faceMRest = rotAbout(faceM.F, p.H, -sH * dH)
  // doigt au repos juste devant la roue à colonnes (jeu de 0,035 mm) : la frappe l'y enfonce
  const fingerRest = finger.Z

  // ---- levier de commande (poussoir A) : cliquet tangent à la roue à colonnes
  const EA = mul(unit(p.pusherA), p.pusherR - 0.35)
  const pushA = unit(p.pusherA + Math.PI)
  const sA = Math.sign(cross(sub(EA, p.PA), pushA)) as 1 | -1
  const pawl = add(p.K, mul(norm(sub(p.PA, p.K)), p.rRatchet))
  // le cliquet avance la roue d'une dent (demi-pas de colonne)
  const sK = Math.sign(dot(mul(perp(sub(pawl, p.PA)), sA), perp(sub(pawl, p.K)))) as 1 | -1
  const armA = dist(EA, p.PA)
  const effA = Math.abs(cross(norm(sub(EA, p.PA)), pushA))
  const dA = (p.pusherStroke * effA) / armA
  const pawlTravel = dA * dist(pawl, p.PA)
  const toothArc = (TAU / (2 * p.columns)) * p.rRatchet

  // ---- levier de remise à zéro (poussoir B) → queue du marteau
  const EB = mul(unit(p.pusherB), p.pusherR - 0.35)
  const pushB = unit(p.pusherB + Math.PI)
  const sR = Math.sign(cross(sub(EB, p.PR), pushB)) as 1 | -1
  const tail = p.hammerTail
  const vTailR = mul(perp(sub(tail, p.PR)), sR) // vitesse du levier au contact (par radian)
  const vTailH = mul(perp(sub(tail, p.H)), sH) // vitesse de la queue du marteau (par radian)
  const tailAlign = dot(norm(vTailR), norm(vTailH))
  const effB = Math.abs(cross(norm(sub(EB, p.PR)), pushB))
  // rotation du levier nécessaire pour la frappe complète du marteau (+ 20 % de surcourse)
  const dR = (1.2 * dH * len(vTailH)) / (len(vTailR) * Math.max(0.2, tailAlign))
  const pusherBTravel = (dR * dist(EB, p.PR)) / effB

  // ---- rattrapante : pince en ciseaux (pivot à l'intersection des tangentes aux deux points de
  // serrage : chaque mâchoire presse radialement), queues écartées par une colonne = pince ouverte
  const jawT1 = mul(unit(p.clampAt + p.clampSpread), p.splitR)
  const jawT2 = mul(unit(p.clampAt - p.clampSpread), p.splitR)
  const scissor = mul(unit(p.clampAt), p.splitR / Math.cos(p.clampSpread))
  const K2 = mul(unit(p.clampAt), p.K2dist)
  const tailDir = unit(p.clampAt)
  const side = perp(tailDir)
  // chaque queue touche la roue à colonnes de rattrapante de part et d'autre (à 180°)
  const tail1 = sub(K2, mul(side, p.rCol2 + 0.02)) // relié à la mâchoire T1 (croisement des ciseaux)
  const tail2 = add(K2, mul(side, p.rCol2 + 0.02))
  const EC = mul(unit(p.pusherSplit), p.pusherR - 0.35)
  const pushC = unit(p.pusherSplit + Math.PI)
  const sCl = Math.sign(cross(sub(EC, p.PC), pushC)) as 1 | -1
  const pawl2 = add(K2, mul(norm(sub(p.PC, K2)), p.rRatchet2))
  const sK2 = Math.sign(dot(mul(perp(sub(pawl2, p.PC)), sCl), perp(sub(pawl2, K2)))) as 1 | -1
  const effC = Math.abs(cross(norm(sub(EC, p.PC)), pushC))
  const dCl = (p.pusherStroke * effC) / dist(EC, p.PC)
  const pawl2Travel = dCl * dist(pawl2, p.PC)
  const tooth2Arc = (TAU / (2 * p.columns)) * p.rRatchet2
  // levier à galet (sur la roue de rattrapante, repère de la roue) : galet dans le creux du cœur,
  // creux orienté vers +Y local ; pivot sur la tangente au galet
  const rollerR0 = heartRoller(p.splitHeart, p.roller, 0)
  const rollerAt: P2 = [0, rollerR0]
  const rollerPivot: P2 = [-1.7, rollerR0]

  return {
    O,
    D,
    rRun,
    rDrv,
    rCpl,
    clutch: { Ce, Cd, Pc, sC, dC, beak: clutchBeak, beakStroke: dist(clutchBeak, Pc) * dC },
    thetaClutch,
    colPitch,
    gapAt,
    brake: { T, P: brake.P, s: brake.s, L: brakeL, dB, beak: brake.beak, beakStroke: brakeBeakStroke, err: brake.err },
    counter: { M: p.M, I, rInt, rMin },
    hammer: { H: p.H, sH, dH, faceO, faceM, faceORest, faceMRest, supO, supM, armO, armM, finger, fingerRest },
    opA: { P: p.PA, E: EA, push: pushA, s: sA, d: dA, pawl, sK, pawlTravel, toothArc, arm: armA },
    reset: { P: p.PR, E: EB, push: pushB, s: sR, d: dR, tail, tailAlign, pusherTravel: pusherBTravel },
    split: {
      jawT1,
      jawT2,
      scissor,
      K2,
      tail1,
      tail2,
      jawStroke: p.clampLift / dist(jawT1, scissor),
      PC: p.PC,
      EC,
      pushC,
      s: sCl,
      d: dCl,
      pawl: pawl2,
      sK: sK2,
      pawlTravel: pawl2Travel,
      toothArc: tooth2Arc,
      rollerR0,
      rollerAt,
      rollerPivot,
    },
  }
}
export type ChronoGeo = ReturnType<typeof chronoLayout>
