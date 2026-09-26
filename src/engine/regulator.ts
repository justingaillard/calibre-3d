/**
 * Organe régulateur : ce qui impose sa cadence au rouage.
 *
 *  - ancre suisse, co-axial : balancier-spiral + échappement (tables en forme fermée) ;
 *  - Spring Drive : roue glissante freinée par des bobines, asservie à un quartz ;
 *  - quartz : moteur pas à pas piloté par un circuit (un pas par seconde).
 *
 * La racine « escapement » du rouage (roue d'échappement, roue glissante ou rotor du
 * moteur) est entraînée par `evaluate(τ).alphaRel` : tout le rouage reste une fonction
 * exacte du temps de marche τ, quel que soit le régulateur.
 */
export type RegulatorKind = 'swiss-lever' | 'co-axial' | 'spring-drive' | 'quartz'

export type Phase =
  | 'repos'
  | 'dégagement'
  | 'impulsion'
  | 'impulsion directe'
  | 'impulsion indirecte'
  | 'chute'
  | 'tirage'
  | 'glissement'
  | 'pas'

export interface RegulatorState {
  /** Balancier (rad) — ou angle de la roue glissante / du rotor du moteur. */
  phi: number
  /** Ancre (rad) ; 0 sans ancre. */
  psi: number
  /** Roue d'échappement (ou racine du rouage), absolu dans le repère d'échappement (rad). */
  alpha: number
  /** Avance cumulée depuis τ = 0 (rad) → racine du rouage. */
  alphaRel: number
  beat: number
  phase: Phase
}

export interface BeatEvent {
  kind: 'unlock' | 'impulse' | 'drop' | 'step'
  /** Temps de marche τ (s) auquel l'événement se produit. */
  tau: number
  /** Palette (ou côté) concernée. */
  pallet: 'entry' | 'exit'
}

export interface Regulator {
  readonly kind: RegulatorKind
  /** Période de l'organe réglant (s) : oscillation du balancier, tour de roue glissante, pas du moteur. */
  readonly period: number
  readonly frequencyHz: number
  /** Avance de la racine du rouage (rad) pendant une période. */
  readonly advancePerPeriod: number
  /** Le mouvement a-t-il un balancier (amplitude, arrêt amorti, stop-seconde) ? */
  readonly hasBalance: boolean
  evaluate(tau: number, amplitude: number): RegulatorState
  /** Événements sonores de la demi-période k (temps de marche absolus). */
  beatEvents(k: number, amplitude: number): BeatEvent[]
  amplitudeFor(reserveFraction: number): number
}
