/**
 * Simulation d'un mouvement compilé.
 *
 * - L'échappement et tout le rouage sont évalués en forme fermée à partir du
 *   temps de marche τ : pas de dérive, ralenti et pas-à-pas exacts.
 * - Le rotor (pendule excentré) et le remontage sont intégrés pas à pas, car ils
 *   dépendent de l'orientation de la montre (gravité) à chaque instant.
 */
import type { Vec2 } from './geom2d'
import type { BeatEvent, EscapementState } from './escapement/swissLever'
import type { CompiledMovement } from './compile'

export interface MovementState {
  angles: Float64Array
  esc: EscapementState
  amplitude: number
  rotorAngle: number
  reserveH: number
  reserveFraction: number
  running: boolean
  windingAngle: number
  crownAngle: number
  /** Couronne tirée en position de mise à l'heure (balancier arrêté). */
  hacked: boolean
  hands: { hours: number; minutes: number; seconds: number }
}

const G = 9.81
/** r_cm / k² d'une masse oscillante de 2824 (≈ 6 mm / (8 mm)²), en m⁻¹. */
const ROTOR_K = 94
const ROTOR_DAMPING = 2.6
const ROTOR_STEP = 1 / 600

export class MovementSim {
  readonly cm: CompiledMovement
  /** Temps simulé (s). */
  t = 0
  /** Temps de marche effectif (s) : s'arrête quand la réserve est vide. */
  tau = 0
  reserveH: number
  windingAngle = 0
  crownAngle = 0
  rotorAngle = -Math.PI / 2
  rotorOmega = 0
  /** Gravité projetée dans le plan du mouvement (m/s², repère vue cadran). */
  gravity: Vec2 = [0, -G]
  wrist = false
  handOffsets = { hours: 0, minutes: 0, seconds: 0 }
  /** Couronne tirée : le levier stop-seconde bloque le balancier. */
  hacked = false
  /** Glissement cumulé de la chaussée sur l'axe de centre (mise à l'heure, rad). */
  settingSlip = 0
  private stop: { t: number; A: number; esc: EscapementState } | null = null
  private readonly rotorToArbor: number
  private readonly idx: {
    hours: number
    minutes: number
    seconds: number
  }

  constructor(cm: CompiledMovement, opts: { reserveFraction?: number; now?: Date } = {}) {
    this.cm = cm
    this.reserveH = cm.def.caliber.powerReserveH * (opts.reserveFraction ?? 0.85)
    const rev = cm.arbors.find((a) => cm.arbors.some((b) => b.def.oneWayFrom === a.def.id))
    const out = cm.arbors.find((a) => a.def.oneWayFrom)
    this.rotorToArbor = rev && out ? Math.abs(rev.ratioN) / Math.abs(out.ratioN) : 0
    const h = cm.def.hands
    this.idx = {
      hours: cm.byId.get(h.hours.arbor)!.index,
      minutes: cm.byId.get(h.minutes.arbor)!.index,
      seconds: h.seconds ? cm.byId.get(h.seconds.arbor)!.index : -1,
    }
    this.setHandsTo(opts.now ?? new Date())
  }

  get maxReserveH() {
    return this.cm.def.caliber.powerReserveH
  }

  get running() {
    return this.stop === null && !this.hacked
  }

  get hasRotor() {
    return this.rotorToArbor > 0
  }

  amplitude(): number {
    if (this.stop) return this.stop.A * Math.exp(-(this.t - this.stop.t) / 1.1)
    return this.cm.escapement.amplitudeFor(this.reserveH / this.maxReserveH)
  }

  /** Avance la simulation de dt secondes simulées. */
  advance(dt: number) {
    if (dt <= 0) return
    this.t += dt
    if (this.stop === null && !this.hacked) {
      this.tau += dt
      this.reserveH -= dt / 3600
      if (this.reserveH <= 0) {
        this.reserveH = 0
        const A = this.amplitude()
        this.stop = { t: this.t, A, esc: this.cm.escapement.evaluate(this.tau, A) }
      }
    }
    if (this.hasRotor) this.stepRotor(dt)
  }

  private stepRotor(dt: number) {
    // Au-delà de quelques secondes d'un coup (saut de temps), on simule une
    // fenêtre représentative et on extrapole le remontage.
    const WINDOW = 5
    if (dt > WINDOW) {
      if (!this.wrist) {
        const [gx, gy] = this.gravity
        this.rotorAngle = Math.atan2(gy, gx)
        this.rotorOmega = 0
        return
      }
      const before = this.windingAngle
      this.stepRotor(WINDOW)
      const rate = (this.windingAngle - before) / WINDOW
      this.wind(rate * (dt - WINDOW))
      return
    }
    const n = Math.ceil(dt / ROTOR_STEP)
    const h = dt / n
    let th = this.rotorAngle
    let om = this.rotorOmega
    let tv = 0
    const t0 = this.t - dt
    for (let i = 0; i < n; i++) {
      let [gx, gy] = this.gravity
      if (this.wrist) {
        // poignet en mouvement : balancement du bras + rotations de l'avant-bras
        const tt = t0 + i * h
        const a =
          0.95 * Math.sin(2 * Math.PI * 0.92 * tt) +
          0.55 * Math.sin(2 * Math.PI * 0.37 * tt + 1.3) +
          0.25 * Math.sin(2 * Math.PI * 2.3 * tt + 0.4)
        const base = Math.atan2(gy, gx) + a
        const mag = Math.hypot(gx, gy) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 0.21 * tt))
        const swing = 5.5 * Math.sin(2 * Math.PI * 0.92 * tt + 0.8)
        gx = mag * Math.cos(base) + swing * 0.6
        gy = mag * Math.sin(base) + swing * 0.3
      }
      const acc = ROTOR_K * (Math.cos(th) * gy - Math.sin(th) * gx) - ROTOR_DAMPING * om
      om += acc * h
      const d = om * h
      th += d
      tv += Math.abs(d)
    }
    this.rotorAngle = th
    this.rotorOmega = om
    if (tv > 0) this.wind(tv * this.rotorToArbor)
  }

  /** Remonte l'arbre de barillet d'un angle (rad). Au-delà du plein, la bride glisse. */
  wind(arborAngle: number) {
    this.windingAngle += arborAngle
    const gained = (arborAngle / (2 * Math.PI)) * this.cm.hoursPerBarrelTurn
    this.reserveH = Math.min(this.maxReserveH, this.reserveH + gained)
    if (this.stop && this.reserveH > 0.02) this.stop = null
  }

  /** Remontage manuel par la couronne (rad d'arbre de barillet). */
  windByCrown(arborAngle: number) {
    const ratchet = this.cm.arbors.find((a) => a.components.some((c) => c.def.kind === 'ratchet'))
    const crown = this.cm.arbors.find((a) => a.components.some((c) => c.def.kind === 'crown-wheel'))
    if (ratchet && crown) {
      const zr = ratchet.components.find((c) => c.def.kind === 'ratchet')!.teeth
      const zc = crown.components.find((c) => c.def.kind === 'crown-wheel')!.teeth
      this.crownAngle += (arborAngle * zr) / zc / 1.6
    }
    this.wind(arborAngle)
  }

  /**
   * Mise à l'heure (couronne tirée) : la chaussée glisse sur l'axe de centre et
   * entraîne la minuterie ; le rouage et l'échappement restent immobiles.
   * `minutes` > 0 fait avancer l'aiguille des minutes.
   */
  setTime(minutes: number) {
    const cannon = this.cm.byId.get(this.cm.def.hands.minutes.arbor)
    const ratio = cannon?.slip?.ratio ?? 1
    // une minute = 1/60 de tour d'aiguille, sens horaire = angle négatif
    this.settingSlip += ((-2 * Math.PI) / 60) * minutes / ratio
    this.crownAngle += minutes * 0.35
  }

  escapementState(): EscapementState {
    // sans balancier (Spring Drive, quartz), l'organe réglant s'arrête net
    if (this.stop && !this.cm.escapement.hasBalance) return this.stop.esc
    if (this.stop) {
      const A = this.amplitude()
      const w = (2 * Math.PI) / this.cm.escapement.period
      const phi = -A * Math.cos(w * (this.tau + (this.t - this.stop.t)))
      return { ...this.stop.esc, phi }
    }
    return this.cm.escapement.evaluate(this.tau, this.amplitude())
  }

  evaluate(out?: MovementState): MovementState {
    const esc = this.escapementState()
    const angles = out?.angles ?? new Float64Array(this.cm.arbors.length)
    for (const a of this.cm.arbors) {
      angles[a.index] =
        a.root === 'escapement'
          ? a.ratioN * esc.alphaRel + (a.slip ? a.slip.ratio * this.settingSlip : 0)
          : a.root === 'winding'
            ? a.ratioN * this.windingAngle
            : a.root === 'rotor'
              ? a.ratioN * this.rotorAngle
              : 0
    }
    const hands = {
      hours: angles[this.idx.hours] + this.handOffsets.hours,
      minutes: angles[this.idx.minutes] + this.handOffsets.minutes,
      seconds: this.idx.seconds >= 0 ? angles[this.idx.seconds] + this.handOffsets.seconds : 0,
    }
    const state: MovementState = {
      angles,
      esc,
      amplitude: this.amplitude(),
      rotorAngle: this.rotorAngle,
      reserveH: this.reserveH,
      reserveFraction: this.reserveH / this.maxReserveH,
      running: this.running,
      windingAngle: this.windingAngle,
      crownAngle: this.crownAngle,
      hacked: this.hacked,
      hands,
    }
    return state
  }

  /** Cale les aiguilles sur une heure (comme en tirant la couronne). */
  setHandsTo(date: Date) {
    const s = this.evaluate()
    const sec = date.getSeconds() + date.getMilliseconds() / 1000
    const min = date.getMinutes() + sec / 60
    const hr = (date.getHours() % 12) + min / 60
    const raw = {
      hours: s.hands.hours - this.handOffsets.hours,
      minutes: s.hands.minutes - this.handOffsets.minutes,
      seconds: s.hands.seconds - this.handOffsets.seconds,
    }
    this.handOffsets = {
      hours: (-2 * Math.PI * hr) / 12 - raw.hours,
      minutes: (-2 * Math.PI * min) / 60 - raw.minutes,
      seconds: (-2 * Math.PI * sec) / 60 - raw.seconds,
    }
  }

  /** Heure affichée par les aiguilles (secondes depuis 0 h, modulo 12 h). */
  displayedTime(state: MovementState): number {
    return mod(-state.hands.hours / (2 * Math.PI), 1) * 43200
  }

  /** Événements d'échappement entre deux temps de marche (bornés). */
  events(tauFrom: number, tauTo: number, max = 64): BeatEvent[] {
    if (tauTo <= tauFrom || !this.running) return []
    const e = this.cm.escapement
    const half = e.period / 2
    const k0 = Math.floor(tauFrom / half) - 1
    const k1 = Math.min(Math.floor(tauTo / half) + 1, k0 + max)
    const A = this.amplitude()
    const out: BeatEvent[] = []
    for (let k = Math.max(0, k0); k <= k1; k++)
      for (const ev of e.beatEvents(k, A)) if (ev.tau > tauFrom && ev.tau <= tauTo) out.push(ev)
    return out
  }
}

const mod = (x: number, m: number) => ((x % m) + m) % m
