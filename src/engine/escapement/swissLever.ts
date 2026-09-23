/**
 * Échappement à ancre suisse — géométrie réelle + solveur de contact.
 *
 * Repère d'échappement (mm, vue côté cadran, +Z vers le cadran) :
 *   E = (0,0) centre de la roue d'échappement (tourne dans le sens trigo, α > 0)
 *   P = (0,d) axe de l'ancre (ψ > 0 = sens trigo)
 *   B = (0,d+L) axe du balancier (φ > 0 = sens trigo)
 *
 * Principe : la roue est poussée en permanence par le barillet ; elle avance donc
 * « aussi loin que les palettes le permettent ». En faisant tourner l'ancre d'une
 * butée à l'autre et en cherchant à chaque pas l'angle maximal sans interpénétration,
 * on obtient naturellement : repos, recul au dégagement, impulsion (sur la palette
 * puis sur la dent), chute, puis tirage vers la butée. Les tables résultantes sont
 * évaluées en forme fermée à partir du temps simulé.
 */
import {
  type Vec2,
  add,
  deg,
  dist,
  norm,
  polar,
  polysOverlap,
  rotate,
  rotatePoly,
  scale,
} from '../geom2d'

export interface SwissLeverSpec {
  type: 'swiss-lever'
  /** Nombre de dents de la roue d'échappement (15 en ancre suisse classique). */
  escapeTeeth: number
  /** Rayon extérieur (cercle des talons) en mm. */
  escapeRadius: number
  /** Angle de levée du balancier (°) — donnée de chronocomparateur. */
  liftAngleDeg: number
  /** Amplitude à pleine charge / réserve basse (°). */
  amplitudeFullDeg: number
  amplitudeLowDeg: number
  /** Géométrie fine (valeurs par défaut plausibles si absentes). */
  bankingDeg?: number
  lockDeg?: number
  palletLiftDeg?: number
  drawDeg?: number
  toothLift?: number
  palletWidthDeg?: number
  clubWidthDeg?: number
  /** Variante Chronergy : roue et ancre ajourées, efficacité accrue (visuel + fiche). */
  variant?: 'classic' | 'chronergy'
}

export interface EscapementGeometry {
  pitch: number
  d: number
  lockRadius: number
  heelRadius: number
  rootRadius: number
  /** Dent n°0, coin de repos sur l'axe +X (repère roue). */
  tooth: Vec2[]
  /** Palettes dans le repère de l'ancre (ψ = 0). */
  entryStone: Vec2[]
  exitStone: Vec2[]
  P: Vec2
  leverLength: number
  pinRadius: number
  bankingRad: number
}

interface SweepTable {
  psi0: number
  dPsi: number // signé
  alpha: Float64Array // relatif au début du battement
  dropIndex: number // dernier indice avant la chute
  psiDrop: number
}

export interface BeatEvent {
  kind: 'unlock' | 'impulse' | 'drop'
  /** Temps de marche τ (s) auquel l'événement se produit. */
  tau: number
  /** Palette concernée par la chute : 'entry' | 'exit'. */
  pallet: 'entry' | 'exit'
}

export interface EscapementState {
  phi: number // balancier (rad)
  psi: number // ancre (rad)
  alpha: number // roue d'échappement, absolu dans le repère d'échappement (rad)
  alphaRel: number // avance cumulée depuis τ = 0 (rad) → racine du rouage
  beat: number
  phase: 'repos' | 'dégagement' | 'impulsion' | 'chute' | 'tirage'
}

const DROP_DURATION = 0.0009 // s — chute libre de la roue (≈1,5°)
const DRAW_DURATION = 0.0014 // s — tirage de l'ancre jusqu'à la butée

export class SwissLeverEscapement {
  readonly geometry: EscapementGeometry
  readonly frequencyHz: number // oscillations complètes par seconde
  readonly period: number
  private readonly tableB: SweepTable // ψ : +ψb → −ψb (battement pair, φ croissant)
  private readonly tableA: SweepTable // ψ : −ψb → +ψb (battement impair)
  /** Angle absolu de la roue à τ = 0 (verrouillée sur la palette de sortie). */
  readonly alpha0: number
  readonly alphaEndB: number
  private readonly phiBank: number
  private readonly phiDropB: number
  private readonly phiDropA: number
  private readonly phiUnlockB: number
  private readonly phiUnlockA: number
  readonly spec: SwissLeverSpec

  constructor(spec: SwissLeverSpec, vph: number, leverLength: number) {
    this.spec = spec
    this.frequencyHz = vph / 3600 / 2
    this.period = 1 / this.frequencyHz

    const Z = spec.escapeTeeth
    const pitch = (2 * Math.PI) / Z
    const RH = spec.escapeRadius
    const c = spec.toothLift ?? 0.06 * (RH / 2.1)
    const RL = RH - c
    const depth = 0.29 * RH
    const Rroot = RL - depth
    const span = 2.5 * pitch
    const d = RL / Math.cos(span / 2)
    const P: Vec2 = [0, d]
    const psiB = deg(spec.bankingDeg ?? 5.5)
    const lam = deg(spec.lockDeg ?? 1.75)
    const iota1 = deg(spec.palletLiftDeg ?? 5.2)
    const draw = deg(spec.drawDeg ?? 12)
    const pw = deg(spec.palletWidthDeg ?? (5 * 15) / Z)
    const gc = deg(spec.clubWidthDeg ?? (5.5 * 15) / Z)
    const lean = deg(24)

    // --- Dent (repère roue, coin de repos à l'angle 0) ---
    const Lc = polar(RL, 0)
    const H = polar(RH, -gc)
    const leanDir: Vec2 = [-Math.cos(lean), -Math.sin(lean)]
    const Fr = add(Lc, scale(leanDir, depth / Math.cos(lean)))
    const frAngle = Math.atan2(Fr[1], Fr[0])
    const stem = 0.14 * (RH / 2.1)
    const brAngle = frAngle - stem / Rroot
    const Br = polar(Rroot, brAngle)
    const mid = polar((RH + Rroot) / 2 - 0.02, (-gc + brAngle) / 2 - deg(1.5))
    const tooth: Vec2[] = [Fr, Lc, H, mid, Br]

    // --- Palettes ---
    const entryC = Math.PI / 2 - span / 2
    const exitC = Math.PI / 2 + span / 2
    const stoneLen = 0.34 * RH
    const makeStone = (thetaL: number, thetaD: number, psiUnlock: number, psiReachD: number): Vec2[] => {
      // points définis dans le repère roue aux instants clés, ramenés au repère ancre
      const L = rotate(polar(RL, thetaL), -psiUnlock, P)
      const D = rotate(polar(RL, thetaD), -psiReachD, P)
      const u = rotate(norm(polar(1, thetaL + draw)), -psiUnlock) as Vec2
      return [L, D, add(D, scale(u, stoneLen)), add(L, scale(u, stoneLen))]
    }
    const entryStone = makeStone(entryC - pw / 2, entryC + pw / 2, -psiB + lam, -psiB + lam + iota1)
    const exitStone = makeStone(exitC - pw / 2, exitC + pw / 2, psiB - lam, psiB - lam - iota1)

    // --- Cheville / fourchette : rayon de cheville donnant l'angle de levée voulu ---
    const halfLift = deg(spec.liftAngleDeg) / 2
    const psiOf = (rp: number, phi: number) => Math.atan2(-rp * Math.sin(phi), leverLength - rp * Math.cos(phi))
    let lo = 0.05
    let hi = leverLength / 2
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2
      if (Math.abs(psiOf(m, halfLift)) < psiB) lo = m
      else hi = m
    }
    const pinRadius = (lo + hi) / 2

    this.geometry = {
      pitch,
      d,
      lockRadius: RL,
      heelRadius: RH,
      rootRadius: Rroot,
      tooth,
      entryStone,
      exitStone,
      P,
      leverLength,
      pinRadius,
      bankingRad: psiB,
    }

    // --- Solveur ---
    const collides = (alpha: number, psi: number) => {
      const stones = [rotatePoly(entryStone, psi, P), rotatePoly(exitStone, psi, P)]
      for (let k = 0; k < Z; k++) {
        const a = alpha + k * pitch
        const ca = Math.atan2(Math.sin(a), Math.cos(a))
        if (ca < deg(15) || ca > deg(170)) continue
        const t = rotatePoly(tooth, a)
        if (polysOverlap(t, stones[0]) || polysOverlap(t, stones[1])) return true
      }
      return false
    }
    const settle = (alpha: number, psi: number): number => {
      const step = deg(0.02)
      if (collides(alpha, psi)) {
        let free = alpha - step
        let n = 0
        while (collides(free, psi)) {
          free -= step
          if (++n > 2000) throw new Error('Échappement bloqué (recul impossible)')
        }
        let bad = free + step
        for (let i = 0; i < 40; i++) {
          const m = (free + bad) / 2
          if (collides(m, psi)) bad = m
          else free = m
        }
        return free
      }
      let free = alpha
      let n = 0
      while (!collides(free + step, psi)) {
        free += step
        if (++n > 4000) throw new Error("Échappement emballé : aucune palette n'arrête la roue")
      }
      let bad = free + step
      for (let i = 0; i < 40; i++) {
        const m = (free + bad) / 2
        if (collides(m, psi)) bad = m
        else free = m
      }
      return free
    }

    // Verrouillage initial sur la palette de sortie, ancre en butée +ψb
    const alphaStart = settle(exitC - pw / 2 - deg(6), psiB)
    const sweep = (from: number, to: number, a0: number): SweepTable => {
      const N = 1800
      const dPsi = (to - from) / N
      const alpha = new Float64Array(N + 1)
      let a = a0
      let dropIndex = -1
      for (let i = 0; i <= N; i++) {
        const next = settle(a, from + i * dPsi)
        if (i > 0 && next - a > deg(0.5) && dropIndex < 0) dropIndex = i - 1
        a = next
        alpha[i] = a - a0
      }
      if (dropIndex < 0) throw new Error('Aucune chute détectée : géométrie incohérente')
      return { psi0: from, dPsi, alpha, dropIndex, psiDrop: from + dropIndex * dPsi }
    }
    this.tableB = sweep(psiB, -psiB, alphaStart)
    this.alpha0 = alphaStart
    this.alphaEndB = this.tableB.alpha[this.tableB.alpha.length - 1]
    this.tableA = sweep(-psiB, psiB, alphaStart + this.alphaEndB)

    const phiOf = (psi: number) => {
      // ψ(φ) décroissant sur [−π/2, π/2]
      let a = -Math.PI / 2
      let b = Math.PI / 2
      for (let i = 0; i < 60; i++) {
        const m = (a + b) / 2
        if (psiOf(pinRadius, m) > psi) a = m
        else b = m
      }
      return (a + b) / 2
    }
    this.psiGeom = (phi: number) => psiOf(pinRadius, phi)
    this.phiBank = phiOf(-psiB)
    this.phiDropB = phiOf(this.tableB.psiDrop)
    this.phiDropA = phiOf(this.tableA.psiDrop)
    this.phiUnlockB = phiOf(psiB - lam)
    this.phiUnlockA = phiOf(-psiB + lam)
  }

  readonly psiGeom: (phi: number) => number

  /** Avance de la roue sur une oscillation complète (doit valoir un pas de denture). */
  get advancePerOscillation(): number {
    return this.alphaEndB + this.tableA.alpha[this.tableA.alpha.length - 1]
  }

  get dropAngles() {
    const b = this.tableB
    const a = this.tableA
    return {
      B: b.alpha[b.dropIndex + 1] - b.alpha[b.dropIndex],
      A: a.alpha[a.dropIndex + 1] - a.alpha[a.dropIndex],
    }
  }

  /** Angle de levée réellement obtenu (°) — contrôle de cohérence. */
  get liftAngle(): number {
    return 2 * this.phiBank
  }

  /** Amplitude minimale pour que l'échappement fonctionne (rad). */
  get minimumAmplitude(): number {
    return Math.max(this.phiDropB, -this.phiDropA) * 1.05
  }

  amplitudeFor(reserveFraction: number): number {
    const f = Math.max(0, Math.min(1, reserveFraction))
    const hi = deg(this.spec.amplitudeFullDeg)
    const lo = deg(this.spec.amplitudeLowDeg)
    // courbe de couple d'un ressort moderne : plateau, puis chute en fin de réserve
    const x = 1 - f
    return hi - (hi - lo) * (0.35 * x + 0.65 * x ** 6)
  }

  private lookup(t: SweepTable, psi: number, branch: 'pre' | 'post'): number {
    let x = (psi - t.psi0) / t.dPsi
    if (branch === 'pre') x = Math.min(x, t.dropIndex)
    else x = Math.max(x, t.dropIndex + 1)
    x = Math.max(0, Math.min(t.alpha.length - 1, x))
    const i = Math.floor(x)
    const f = x - i
    const a = t.alpha[i]
    const b = t.alpha[Math.min(i + 1, t.alpha.length - 1)]
    return a + (b - a) * f
  }

  /**
   * État de l'échappement au temps de marche τ, pour une amplitude A (rad).
   * Forme fermée : aucun cumul d'erreur, le pas à pas et le ralenti sont exacts.
   */
  evaluate(tau: number, A: number): EscapementState {
    const T = this.period
    const w = (2 * Math.PI) / T
    const halfT = T / 2
    const k = Math.floor(tau / halfT)
    const s = tau - (T / 4 + k * halfT)
    const phi = -A * Math.cos(w * tau)
    const typeB = k % 2 === 0
    const dir = typeB ? 1 : -1
    const table = typeB ? this.tableB : this.tableA
    const psiStart = typeB ? this.geometry.bankingRad : -this.geometry.bankingRad
    const psiEnd = -psiStart
    const cycles = Math.floor(k / 2)
    const base = cycles * this.geometry.pitch + (typeB ? 0 : this.alphaEndB)
    const sOf = (v: number) => Math.asin(Math.max(-1, Math.min(1, v / (dir * A)))) / w

    const phiEnter = typeB ? -this.phiBank : this.phiBank
    const phiDrop = typeB ? this.phiDropB : this.phiDropA
    const phiUnlock = typeB ? this.phiUnlockB : this.phiUnlockA
    const sEnter = sOf(phiEnter)
    const sDrop = sOf(phiDrop)
    const clampPsi = (p: number) => Math.max(-this.geometry.bankingRad, Math.min(this.geometry.bankingRad, p))

    let psi: number
    let rel: number
    let phase: EscapementState['phase']
    if (s < sEnter) {
      psi = psiStart
      rel = 0
      phase = 'repos'
    } else if (s < sDrop) {
      psi = clampPsi(this.psiGeom(phi))
      rel = this.lookup(table, psi, 'pre')
      phase = (typeB ? phi < phiUnlock : phi > phiUnlock) ? 'dégagement' : 'impulsion'
    } else {
      const u = s - sDrop
      const pinPsi = clampPsi(this.psiGeom(phi))
      if (u < DROP_DURATION) {
        psi = pinPsi
        const pre = this.lookup(table, table.psiDrop, 'pre')
        const phiLand = dir * A * Math.sin(w * (sDrop + DROP_DURATION))
        const post = this.lookup(table, clampPsi(this.psiGeom(phiLand)), 'post')
        const x = u / DROP_DURATION
        rel = pre + (post - pre) * x * x
        phase = 'chute'
      } else {
        const phiLand = dir * A * Math.sin(w * (sDrop + DROP_DURATION))
        const psiLand = clampPsi(this.psiGeom(phiLand))
        const v = Math.min(1, (u - DROP_DURATION) / DRAW_DURATION)
        const e = 1 - (1 - v) ** 3
        let p = psiLand + (psiEnd - psiLand) * e
        // l'ancre ne peut pas être en retard sur la cheville
        p = typeB ? Math.min(p, pinPsi) : Math.max(p, pinPsi)
        psi = p
        rel = this.lookup(table, psi, 'post')
        phase = v < 1 ? 'tirage' : 'repos'
      }
    }
    return { phi, psi, alpha: this.alpha0 + base + rel, alphaRel: base + rel, beat: k, phase }
  }

  /** Événements sonores/visuels du battement k (temps de marche absolus). */
  beatEvents(k: number, A: number): BeatEvent[] {
    const T = this.period
    const w = (2 * Math.PI) / T
    const tk = T / 4 + (k * T) / 2
    const typeB = k % 2 === 0
    const dir = typeB ? 1 : -1
    const sOf = (v: number) => Math.asin(Math.max(-1, Math.min(1, v / (dir * A)))) / w
    const enter = sOf(typeB ? -this.phiBank : this.phiBank)
    const unlock = sOf(typeB ? this.phiUnlockB : this.phiUnlockA)
    const drop = sOf(typeB ? this.phiDropB : this.phiDropA) + DROP_DURATION
    // battement pair : dégagement de la palette de sortie, chute sur la palette d'entrée
    const landing = typeB ? 'entry' : 'exit'
    return [
      { kind: 'unlock', tau: tk + enter, pallet: landing },
      { kind: 'impulse', tau: tk + unlock, pallet: landing },
      { kind: 'drop', tau: tk + drop, pallet: landing },
    ]
  }

  /** Contrôle géométrique : aucune dent ne pénètre les palettes (utilisé par les tests). */
  checkPenetration(samples = 400, A = deg(280)): number {
    const g = this.geometry
    let worst = 0
    for (let i = 0; i < samples; i++) {
      const tau = (i / samples) * this.period * 2
      const st = this.evaluate(tau, A)
      const stones = [rotatePoly(g.entryStone, st.psi, g.P), rotatePoly(g.exitStone, st.psi, g.P)]
      for (let k = 0; k < this.spec.escapeTeeth; k++) {
        const t = rotatePoly(g.tooth, st.alpha + k * g.pitch - deg(0.05))
        if (polysOverlap(t, stones[0]) || polysOverlap(t, stones[1])) worst++
      }
    }
    return worst
  }

  /** Distance P–B utile au placement. */
  static pivotDistance(escapeRadius: number, teeth: number, toothLift?: number) {
    const c = toothLift ?? 0.06 * (escapeRadius / 2.1)
    return (escapeRadius - c) / Math.cos((2.5 * 2 * Math.PI) / teeth / 2)
  }
}

export const _internal = { dist }
