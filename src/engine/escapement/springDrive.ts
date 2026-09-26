/**
 * Régulateur Spring Drive (Seiko, 1999) : pas d'échappement ni de balancier.
 * Le ressort entraîne le rouage jusqu'à une « roue glissante » : le rotor aimanté d'une
 * petite génératrice. Le courant qu'elle produit alimente un circuit et un quartz de
 * 32 768 Hz ; le circuit compare la vitesse de la roue à la référence du quartz et freine
 * la roue par ses bobines. La roue tourne donc à vitesse CONSTANTE (8 tours/s) : la
 * trotteuse glisse sans aucun saut, et rien ne fait « tic ».
 */
import type { SpringDriveRegulatorDef } from '../types'
import type { BeatEvent, Regulator, RegulatorState } from '../regulator'

export class SpringDriveRegulator implements Regulator {
  readonly kind = 'spring-drive' as const
  readonly hasBalance = false
  readonly period: number
  readonly frequencyHz: number
  readonly advancePerPeriod = 2 * Math.PI
  readonly spec: SpringDriveRegulatorDef

  constructor(spec: SpringDriveRegulatorDef) {
    this.spec = spec
    this.frequencyHz = spec.glideHz
    this.period = 1 / spec.glideHz
  }

  evaluate(tau: number): RegulatorState {
    const a = 2 * Math.PI * this.frequencyHz * tau
    return { phi: a, psi: 0, alpha: a, alphaRel: a, beat: Math.floor(tau * this.frequencyHz), phase: 'glissement' }
  }

  /** Aucun choc : le mouvement est silencieux. */
  beatEvents(): BeatEvent[] {
    return []
  }

  amplitudeFor() {
    return 1
  }
}
