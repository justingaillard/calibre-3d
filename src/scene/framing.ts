import * as THREE from 'three'
import type { useViewer } from '../store'

type State = ReturnType<typeof useViewer.getState>
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Centre de l'épaisseur du mouvement (niveau) : la montre tourne autour de ce point. */
export const MID_LEVEL = 1.0
/** Demi-largeur du cadre d'ombre de la lampe principale (mm) : gros plan / vitrine. */
export const SHADOW_NEAR = 17.5
export const SHADOW_WIDE = 130

/** Partie de l'écran laissée libre par les panneaux (px CSS). */
export function safeRect(st: State, W: number, H: number): Rect {
  if (st.screen !== 'mouvement') {
    // vitrine : en-tête et filtres en haut, fiche de la montre en bas
    const top = W >= 1024 ? 110 : 150
    const bottom = W >= 1024 ? 170 : 260
    return { x: 0, y: top, w: W, h: Math.max(200, H - top - bottom) }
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

/** Décalage de l'axe optique qui centre l'image dans la zone libre. */
export function viewOffset(safe: Rect, W: number, H: number) {
  return { x: W / 2 - (safe.x + safe.w / 2), y: H / 2 - (safe.y + safe.h / 2) }
}

export function applyViewOffset(cam: THREE.PerspectiveCamera, safe: Rect, W: number, H: number) {
  const o = viewOffset(safe, W, H)
  cam.setViewOffset(W, H, o.x, o.y, W, H)
}

/**
 * Cadre d'ombre de la lampe principale : serré sur le mouvement (ombres fines),
 * large dans la vitrine (toutes les montres et leurs bracelets).
 */
export function setShadowSpan(scene: THREE.Object3D, half: number) {
  const light = keyLight(scene)
  if (!light) return
  const cam = light.shadow.camera
  if (Math.abs(cam.right - half) < 1e-3) return
  cam.left = cam.bottom = -half
  cam.right = cam.top = half
  cam.updateProjectionMatrix()
  // le biais suit la taille d'un texel d'ombre
  light.shadow.normalBias = 0.06 * (half / SHADOW_NEAR)
}

const keys = new WeakMap<THREE.Object3D, THREE.DirectionalLight>()
/** Lampe principale du studio (recherche mise en cache : la scène compte des milliers d'objets). */
export function keyLight(scene: THREE.Object3D) {
  let light = keys.get(scene)
  if (!light || light.parent !== scene) {
    light = scene.getObjectByName('key') as THREE.DirectionalLight | undefined
    if (light) keys.set(scene, light)
  }
  return light
}
