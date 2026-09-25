import { create } from 'zustand'
import type { Quality } from './three/materials'
import type { Subassembly } from './engine/types'
import type { CompiledMovement } from './engine/compile'
import type { MovementModel } from './three/buildMovement'

export type Side = 'bridges' | 'dial'
export type Screen = 'vitrine' | 'mouvement' | 'glb'
export interface Filters {
  winding: 'all' | 'manual' | 'automatic' | 'quartz'
  family: 'all' | 'diver' | 'dress' | 'chrono' | 'sport' | 'square'
  complication: 'all' | 'date' | 'chronographe' | 'reserve-de-marche'
}
export type Focus = 'full' | 'escapement' | 'balance'

export interface Hud {
  reserveH: number
  reserveMaxH: number
  amplitudeDeg: number
  phase: string
  running: boolean
  displayedTime: number
  simTime: number
  beats: number
}

interface ViewerState {
  // --- navigation
  screen: Screen
  watchId: string
  /** Index (dans la liste filtrée) de la montre au centre de la vitrine. */
  focusIndex: number
  hovered: string | null
  filters: Filters
  /** Ouverture en cours : de la vitrine vers le mouvement. */
  opening: string | null
  /** Fermeture en cours : du mouvement vers la vitrine (la montre se referme). */
  closing: string | null
  credits: boolean
  glbSrc: string | null
  playing: boolean
  speed: number
  sound: boolean
  side: Side
  focus: Focus
  wrist: boolean
  show: { dial: boolean; bridges: boolean; rotor: boolean }
  quality: 'auto' | Quality
  winding: boolean
  stepCount: number
  resyncCount: number
  viewCount: number
  hud: Hud
  panelOpen: boolean
  // --- outils de visualisation
  selected: string | null
  explode: number
  xray: boolean
  flow: boolean
  flowHighlight: string | null
  hidden: Partial<Record<Subassembly, boolean>>
  isolate: Subassembly | null
  tour: number | null
  crownPulled: boolean
  setting: -1 | 0 | 1
  /** Mouvement affiché (objets non sérialisables, lus par l'interface). */
  movement: { cm: CompiledMovement; model: MovementModel } | null
  set: (p: Partial<Omit<ViewerState, 'set'>>) => void
  toggle: (k: keyof ViewerState['show']) => void
  toggleHidden: (s: Subassembly) => void
}

export const useViewer = create<ViewerState>((set) => ({
  screen: 'vitrine',
  watchId: 'generic-2824',
  focusIndex: 0,
  hovered: null,
  filters: { winding: 'all', family: 'all', complication: 'all' },
  opening: null,
  closing: null,
  credits: false,
  glbSrc: null,
  playing: true,
  speed: 1,
  sound: true,
  side: 'bridges',
  focus: 'full',
  wrist: false,
  show: { dial: true, bridges: true, rotor: true },
  quality: 'auto',
  winding: false,
  stepCount: 0,
  resyncCount: 0,
  viewCount: 0,
  panelOpen: false,
  hud: { reserveH: 0, reserveMaxH: 1, amplitudeDeg: 0, phase: 'repos', running: true, displayedTime: 0, simTime: 0, beats: 0 },
  selected: null,
  explode: 0,
  xray: false,
  flow: false,
  flowHighlight: null,
  hidden: {},
  isolate: null,
  tour: null,
  crownPulled: false,
  setting: 0,
  movement: null,
  set: (p) => set(p),
  toggle: (k) => set((s) => ({ show: { ...s.show, [k]: !s.show[k] } })),
  toggleHidden: (k) => set((s) => ({ hidden: { ...s.hidden, [k]: !s.hidden[k] } })),
}))

export function detectQuality(): Quality {
  const ua = navigator.userAgent
  const mobile = /iPhone|iPad|Android|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua) && window.innerWidth < 900)
  if (mobile) return 'medium'
  return 'high'
}

if (import.meta.env.DEV) (window as unknown as { __viewer: typeof useViewer }).__viewer = useViewer
