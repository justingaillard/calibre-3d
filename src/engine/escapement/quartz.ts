/**
 * Régulateur à quartz : un diapason de quartz vibre à 32 768 Hz ; le circuit divise
 * cette fréquence par deux quinze fois (2¹⁵ = 32 768) et envoie une impulsion par
 * seconde à la bobine d'un moteur pas à pas (type Lavet). Son rotor aimanté fait un
 * demi-tour à chaque impulsion et entraîne le rouage : la trotteuse saute d'une seconde.
 * Le rotor tourne en sens horaire (vu côté cadran) : α décroît.
 */
import type { QuartzRegulatorDef } from '../types'
import type { BeatEvent, Regulator, RegulatorState } from '../regulator'

/** Durée d'un pas du rotor (s). */
const STEP_DURATION = 0.03

export class QuartzRegulator implements Regulator {
  readonly kind = 'quartz' as const
  readonly hasBalance = false
  readonly period: number
  readonly frequencyHz: number
  readonly advancePerPeriod: number
  readonly spec: QuartzRegulatorDef
  private readonly step: number

  constructor(spec: QuartzRegulatorDef) {
    this.spec = spec
    this.frequencyHz = spec.stepsPerSecond
    this.period = 1 / spec.stepsPerSecond
    this.step = (spec.stepDeg * Math.PI) / 180
    this.advancePerPeriod = -this.step
  }

  evaluate(tau: number): RegulatorState {
    const x = tau * this.frequencyHz
    const n = Math.floor(x)
    const u = Math.min(1, ((x - n) * this.period) / STEP_DURATION)
    const e = 1 - (1 - u) ** 3
    const a = -this.step * (n + e)
    return { phi: a, psi: 0, alpha: a, alphaRel: a, beat: n, phase: u < 1 ? 'pas' : 'repos' }
  }

  /** Un « tic » discret au début de chaque période (demi-périodes paires). */
  beatEvents(k: number): BeatEvent[] {
    if (k % 2) return []
    return [{ kind: 'step', tau: (k / 2) * this.period, pallet: 'entry' }]
  }

  amplitudeFor() {
    return 1
  }
}
