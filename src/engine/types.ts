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
  /** 'cock' : coq en porte-à-faux (un pied) ; 'balance-bridge' : pont de balancier traversant (deux pieds). */
  kind?: 'bridge' | 'cock' | 'balance-bridge'
  finish?: 'cotes' | 'perlage' | 'plain'
}

export type Family = 'diver' | 'dress-rect' | 'dress-round' | 'chrono-sport' | 'sport' | 'square' | 'generic'
export type Complication = 'date' | 'chronographe' | 'reserve-de-marche' | 'petite-seconde' | 'gmt'
export type Regulation = 'ancre-suisse' | 'co-axial' | 'spring-drive' | 'quartz'

export interface WatchModel {
  /** Nom du modèle de référence (texte seulement : aucun logo ni design reproduit). */
  name: string
  brand?: string
  family: Family
  /** Année d'introduction du modèle. */
  year?: number
  description: string
  complications?: Complication[]
}

export interface CaliberInfo {
  name: string
  winding: 'manual' | 'automatic' | 'quartz'
  regulation?: Regulation
  /** Alternances par heure (0 pour un régulateur non mécanique). */
  vph: number
  powerReserveH: number
  jewels: number
  /** Diamètre (calibre rond) ou plus grande dimension (calibre de forme), mm. */
  diameterMm: number
  /** Calibre de forme : largeur × longueur (mm). */
  sizeMm?: [number, number]
  heightMm: number
  /** Année d'introduction du calibre. */
  year?: number
}

/** Modèle 3D importé (GLB/GLTF) qui remplace la montre stylisée dans la vitrine. */
export interface GlbDef {
  /** Chemin sous public/, ex. '/models/ma-montre.glb'. */
  src: string
  /** Noms des objets du GLB à faire tourner (inspecteur : #/debug/glb?src=… ou npm run glb:inspect). */
  hands?: { hour?: string; minute?: string; second?: string }
  /** Correction d'orientation (degrés) si le cadran ne regarde pas vers +Z. */
  rotationDeg?: [number, number, number]
  /** Centre des aiguilles dans le repère normalisé (mm) ; par défaut, centre de la boîte. */
  pivot?: [number, number, number]
  /** Taille visée de la plus grande dimension de la tête de montre (mm). */
  size?: number
  credits: { author: string; source: string; license: string }
}

export interface ExteriorDef {
  case: {
    shape: 'round' | 'rect' | 'square'
    /** Diamètre (rond) ou largeur (rectangle/carré), mm. */
    width: number
    /** Hauteur de la boîte hors cornes (rectangle/carré), mm. */
    height?: number
    thickness: number
    metal: 'steel' | 'yellow-gold' | 'rose-gold' | 'titanium'
    lugWidth: number
    crownGuards?: boolean
    pushers?: boolean
  }
  bezel: { kind: 'plain' | 'diver' | 'tachymeter' | 'none'; color?: string }
  dial: {
    color: string
    finish: 'sunburst' | 'matte' | 'lacquer' | 'opaline' | 'textured'
    indices: 'diver' | 'baton' | 'roman' | 'arabic'
    lume?: boolean
    date?: { at: 3 | 6; magnifier?: boolean }
    subdials?: { at: 3 | 6 | 9; color?: string }[]
    powerReserve?: boolean
    railway?: boolean
    /** Inscriptions génériques (jamais de marque). */
    text?: string[]
  }
  hands: {
    style: 'sword' | 'dauphine' | 'baton' | 'leaf'
    color: 'steel' | 'blued' | 'gold'
    lume?: boolean
    seconds: 'center' | 'none'
    secondsColor?: string
  }
  strap: { kind: 'bracelet' | 'leather' | 'alligator'; color?: string }
  crown?: 'fluted' | 'onion'
  /** Échelle du mouvement dans la boîte (reconstitution plus grande ou plus petite que le réel). */
  movementScale?: number
  glb?: GlbDef
}

export interface WatchDefinition {
  id: string
  model: WatchModel
  caliber: CaliberInfo
  exterior?: ExteriorDef
  regulator: SwissLeverSpec & {
    escapeArbor: string
    balanceAt: [number, number]
    balanceRadius: number
    level: { escape: [number, number]; balance: [number, number]; roller: [number, number] }
    hairspringTurns: number
    /** Nombre de bras du balancier (3 par défaut). */
    balanceArms?: number
    /** Balancier à inertie variable (écrous de réglage sur la serge, sans raquette). */
    inertiaNuts?: number
    /** Alliage du spiral : bleu paramagnétique (Parachrom) ou Nivarox (par défaut). */
    hairspring?: 'nivarox' | 'parachrom'
  }
  /**
   * `radius` : rayon géométrique de la platine (par défaut diamètre du calibre / 2) ;
   * `shape` : platine de forme (tonneau) pour les calibres rectangulaires.
   */
  plate: { level: [number, number]; radius?: number; shape?: { kind: 'tonneau'; width: number; length: number; squareness?: number; bulge?: number } }
  arbors: ArborDef[]
  links: LinkDef[]
  hands: { hours: HandDef; minutes: HandDef; seconds?: HandDef }
  /** Cadran rond (`radius`) ou rectangulaire (`rect` : largeur × hauteur, mm). */
  dial: { level: number; radius: number; rect?: [number, number]; color: 'silver-sunburst' | 'black-lacquer' | 'white-enamel' | 'blue-sunburst' }
  bridges: BridgeDef[]
  winding: {
    stem: { level: number; from: number; to: number }
    /** Axe portant le pignon de remontoir (engrène la roue de couronne par contrate). */
    windingPinionX: number
  }
  /** Liste des approximations globales (fiche calibre). */
  approximations: string[]
}

/** Montre présente dans la vitrine dont le mouvement arrive dans une phase ultérieure. */
export interface ComingWatch {
  id: string
  status: 'coming'
  model: WatchModel
  caliber: CaliberInfo
  exterior: ExteriorDef
  approximations?: string[]
}

export type CatalogEntry = WatchDefinition | ComingWatch
/** Entrée de la vitrine : toujours habillée (habillage par défaut si le fichier n'en déclare pas). */
export type ShowcaseEntry = CatalogEntry & { exterior: ExteriorDef }
export const hasMovement = (e: CatalogEntry): e is WatchDefinition => !('status' in e)
export const defineComing = (w: Omit<ComingWatch, 'status'>): ComingWatch => ({ ...w, status: 'coming' })

export const defineWatch = (w: WatchDefinition) => w
