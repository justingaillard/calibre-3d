/**
 * Atelier des complications : format d'une fiche et d'un mécanisme animé.
 *
 * Une complication = une fiche (texte) + éventuellement un mécanisme 3D (vague 5a), chargé à la
 * demande (import dynamique : le code des mécanismes ne pèse pas sur la vitrine).
 */
import type * as THREE from 'three'
import type { MaterialSet, Quality } from '../three/materials'

export type ComplicationCategory = 'temps' | 'calendriers' | 'chronographes' | 'sonneries' | 'regulation' | 'autres'

export const CATEGORY_FR: Record<ComplicationCategory, string> = {
  temps: 'Temps',
  calendriers: 'Calendriers',
  chronographes: 'Chronographes',
  sonneries: 'Sonneries',
  regulation: 'Régulation',
  autres: 'Autres',
}

export interface ComplicationFiche {
  /** Comment ça marche, en quelques phrases. */
  principe: string
  /** Pièces clés (nom, rôle). */
  pieces: { nom: string; role: string }[]
  histoire: string
  /** Montres célèbres qui l'utilisent (texte seulement). */
  montres: string[]
  /** D'où le module prend son énergie et comment il s'embraye sur le mouvement de base. */
  liaison: string
}

export interface ComplicationDef {
  id: string
  name: string
  category: ComplicationCategory
  /** Une ligne pour la carte du catalogue. */
  short: string
  fiche: ComplicationFiche
  /** Mécanisme animé (vague 5a) ; les autres ont leur fiche, le mécanisme viendra en 5b. */
  mechanism?: () => Promise<{ default: MechanismFactory }>
  /** Montres de la vitrine qui portent cette complication (identifiants). */
  inVitrine?: string[]
}

export interface MechanismContext {
  M: MaterialSet
  quality: Quality
}

/** Bouton proposé par le mécanisme (poussoir, correcteur, déclencheur…). */
export interface MechanismControl {
  id: string
  label: string
  /**
   * 'press' : action immédiate ; 'hold' : actif tant qu'on maintient ; 'toggle' : bascule ;
   * 'seek' : saut de l'horloge de l'atelier vers `seekTo()` (et vitesse `speed` si donnée).
   */
  kind: 'press' | 'hold' | 'toggle' | 'seek'
  seekTo?: () => number
  speed?: number
  /** Pour 'toggle' : valeur courante. */
  value?: () => boolean
  onPress?: () => void
  onRelease?: () => void
  /** Désactivé (ex. rattrapante sans chronographe en marche). */
  disabled?: () => boolean
  /** Petite légende sous le bouton. */
  hint?: string
}

/** Pièce du mécanisme (surbrillance depuis la fiche). */
export interface MechanismPart {
  id: string
  name: string
  objects: THREE.Object3D[]
}

export interface Mechanism {
  /** Repère : XY face au spectateur (mm), +Z vers lui ; origine = centre du module. */
  root: THREE.Group
  /**
   * t : heure affichée (secondes depuis l'époque, heure LOCALE) ; dtWatch : temps de montre
   * écoulé depuis l'image précédente (s) ; dtReal : temps réel (s).
   */
  update(t: number, dtWatch: number, dtReal: number): void
  controls: MechanismControl[]
  /** Lectures affichées (date du mécanisme, date civile, temps chronométré…). */
  readouts(): { label: string; value: string; warn?: boolean }[]
  parts: MechanismPart[]
  /** Encombrement (mm) pour le cadrage. */
  extent: number
  /** Vitesse de lecture proposée à l'ouverture (× temps réel). */
  defaultSpeed: number
  /** Inclinaison de départ (rad) : de face par défaut. */
  tilt?: number
  dispose(): void
}

export type MechanismFactory = (ctx: MechanismContext) => Mechanism
