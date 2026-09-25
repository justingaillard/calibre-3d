import * as THREE from 'three'
import type { useViewer } from '../store'

type State = ReturnType<typeof useViewer.getState>
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Partie de l'écran laissée libre par les panneaux (px CSS). */
export function safeRect(st: State, W: number, H: number): Rect {
  if (st.screen !== 'mouvement') {
    // vitrine : barre de filtres en haut, carte en bas
    const bottom = W >= 1024 ? 150 : 250
    return { x: 0, y: W >= 1024 ? 110 : 150, w: W, h: Math.max(200, H - (W >= 1024 ? 110 : 150) - bottom) }
  }
  const card = !!st.selected || st.flow || st.tour !== null
  if (W >= 1024) {
    const left = card ? 360 : 0
    return { x: left, y: 80, w: W - left - 330, h: H - 80 - 170 }
  }
  const bottomUi = W >= 640 ? 170 : 200
  const sheet = card ? Math.min(0.38 * H, 330) + 8 : st.panelOpen ? 0.52 * H + 8 : 0
  const top = 84
  return { x: 0, y: top, w: W, h: Math.max(160, H - top - bottomUi - sheet) }
}

/** Distance caméra pour qu'une zone de `mm` tienne dans la zone libre (fov vertical 28°). */
export function frameDistance(mm: number, safe: Rect, H: number) {
  const tan = Math.tan(THREE.MathUtils.degToRad(14))
  const byH = (mm / (2 * tan)) * (H / Math.max(1, safe.h))
  const byW = (mm / (2 * tan)) * (H / Math.max(1, safe.w))
  return Math.max(byH, byW)
}

/** Décale l'axe optique au centre de la zone libre. */
export function applyViewOffset(cam: THREE.PerspectiveCamera, safe: Rect, W: number, H: number) {
  cam.setViewOffset(W, H, W / 2 - (safe.x + safe.w / 2), H / 2 - (safe.y + safe.h / 2), W, H)
}
