import { create } from 'zustand'
import type { Quality } from './three/materials'

export type Side = 'bridges' | 'dial'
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
  set: (p: Partial<Omit<ViewerState, 'set'>>) => void
  toggle: (k: keyof ViewerState['show']) => void
}

export const useViewer = create<ViewerState>((set) => ({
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
  set: (p) => set(p),
  toggle: (k) => set((s) => ({ show: { ...s.show, [k]: !s.show[k] } })),
}))

export function detectQuality(): Quality {
  const ua = navigator.userAgent
  const mobile = /iPhone|iPad|Android|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua) && window.innerWidth < 900)
  if (mobile) return 'medium'
  return 'high'
}

if (import.meta.env.DEV) (window as unknown as { __viewer: typeof useViewer }).__viewer = useViewer
