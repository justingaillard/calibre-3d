/**
 * Format des fichiers de données de montre.
 *
 * Conventions (voir CLAUDE.md) :
 *  - unités : millimètres, degrés dans les fichiers de données ;
 *  - plan XY en « vue cadran » : +X = 3 h, +Y = 12 h, origine = centre du mouvement ;
 *  - niveaux (level) : hauteur en mm au-dessus de la face côté ponts de la platine,
 *    positive vers les ponts / le fond, négative vers le cadran.
 */
import type { SwissLeverSpec } from './escapement/swissLever'

export type Subassembly =
  | 'bati' // platine, ponts, vis
  | 'energie' // barillet, ressort
  | 'remontage' // tige, couronne, rochet, cliquet
  | 'automatique' // rotor, inverseurs
  | 'finissage' // rouage centre → échappement
  | 'echappement' // roue d'échappement, ancre
  | 'regulation' // balancier, spiral, amortisseur
  | 'minuterie' // chaussée, roue de minuterie, roue des heures
  | 'affichage' // cadran, aiguilles

export type MaterialKey =
  | 'gilt' // laiton doré
  | 'brass'
  | 'rhodium' // maillechort rhodié
  | 'steel' // acier poli
  | 'steelMatte'
  | 'bluedSteel'
  | 'glucydur'
  | 'nivarox'
  | 'parachrom'
  | 'ruby'
  | 'gold'

export interface PartInfo {
  /** Nom français usuel. */
  fr: string
  /** Terme technique / synonyme d'atelier. */
  tech?: string
  role: string
  material?: string
  /** Valeur non publiée par le fabricant : reconstitution plausible. */
  approximate?: string
}

export type ComponentDef =
  | { id: string; kind: 'wheel'; teeth: number; level: [number, number]; crossings?: number; material?: MaterialKey }
  | { id: string; kind: 'pinion'; leaves: number; level: [number, number]; material?: MaterialKey }
  | { id: string; kind: 'barrel'; teeth: number; level: [number, number]; drumLevel: [number, number] }
  | { id: string; kind: 'ratchet'; teeth: number; level: [number, number] }
  | { id: string; kind: 'crown-wheel'; teeth: number; level: [number, number] }
  | { id: string; kind: 'cannon'; leaves: number; level: [number, number]; tube: [number, number] }
  | { id: string; kind: 'hour-wheel'; teeth: number; level: [number, number]; tube: [number, number] }
  | { id: string; kind: 'escape-wheel'; level: [number, number] }
  | { id: string; kind: 'rotor'; level: [number, number]; radius: number }

export type ArborPlacement =
  | { at: [number, number] }
  /** Placé à l'entraxe d'engrènement de `link`, à l'angle donné autour de `from`. */
  | { from: string; link: string; angleDeg: number }
  /** Coaxial à un autre axe (chaussée sur l'axe de centre, etc.). */
  | { coaxial: string }
  /** À l'intersection de deux entraxes (roue intermédiaire qui engrène avec deux mobiles). */
  | { between: [string, string]; links: [string, string]; side: 1 | -1 }

export interface ArborDef {
  id: string
  info: PartInfo
  subassembly: Subassembly
  place: ArborPlacement
  /** Étendue verticale de l'axe (pivot à pivot). */
  span: [number, number]
  components: ComponentDef[]
  /** Pivots montés sur rubis (dessinés automatiquement dans la platine et le pont). */
  jeweled?: boolean
  /** Couplage à sens unique (inverseur à cliquets) depuis un axe coaxial. */
  oneWayFrom?: string
}

export type LinkDef =
  /** Engrènement extérieur « arbre.composant » ↔ « arbre.composant ». */
  | { id: string; kind: 'mesh'; a: string; b: string; module: number | 'fit' }
  /** Friction (chaussée sur l'axe de centre) : même rotation en marche. */
  | { id: string; kind: 'friction'; a: string; b: string }

export interface HandDef {
  arbor: string
  style: 'baton' | 'dauphine' | 'sword' | 'leaf' | 'needle'
  length: number
  level: number
}

export interface BridgeDef {
  id: string
  info: PartInfo
  /** Axes dont le pivot supérieur est tenu par ce pont. */
  holds: string[]
  /** Points supplémentaires (pieds, vis) que la forme doit englober. */
  feet: [number, number][]
  screws: [number, number][]
  level: [number, number]
  /** Axes dont la zone doit être évitée (disque de rayon donné). */
  avoid?: { at: string | [number, number]; radius: number }[]
  /** Largeur des bras reliant les pivots. */
  width?: number
  /** Zones pleines supplémentaires (ex. le pont de barillet couvre tout le barillet). */
  pads?: { at: string; radius: number }[]
  kind?: 'bridge' | 'cock'
  finish?: 'cotes' | 'perlage' | 'plain'
}

export interface WatchDefinition {
  id: string
  model: {
    name: string
    brand?: string
    family: 'diver' | 'dress-rect' | 'dress-round' | 'chrono-sport' | 'sport' | 'generic'
    year?: number
    description: string
  }
  caliber: {
    name: string
    winding: 'manual' | 'automatic' | 'quartz'
    vph: number
    powerReserveH: number
    jewels: number
    diameterMm: number
    heightMm: number
    year?: number
  }
  regulator: SwissLeverSpec & {
    escapeArbor: string
    balanceAt: [number, number]
    balanceRadius: number
    level: { escape: [number, number]; balance: [number, number]; roller: [number, number] }
    hairspringTurns: number
  }
  plate: { level: [number, number] }
  arbors: ArborDef[]
  links: LinkDef[]
  hands: { hours: HandDef; minutes: HandDef; seconds?: HandDef }
  dial: { level: number; radius: number; color: 'silver-sunburst' | 'black-lacquer' | 'white-enamel' | 'blue-sunburst' }
  bridges: BridgeDef[]
  winding: {
    stem: { level: number; from: number; to: number }
    /** Axe portant le pignon de remontoir (engrène la roue de couronne par contrate). */
    windingPinionX: number
  }
  /** Liste des approximations globales (fiche calibre). */
  approximations: string[]
}

export const defineWatch = (w: WatchDefinition) => w
