/**
 * Apparence des pièces : pleine, fantôme (verre « rayons X »), teintée par
 * sous-ensemble (code couleur de la chaîne de transmission) ou masquée.
 */
import * as THREE from 'three'
import type { Subassembly } from '../engine/types'
import { SUB_COLOR } from '../engine/subassemblies'

export type Look = 'solid' | 'ghost' | 'tint' | 'hidden'

/** Verre à liseré de Fresnel : on devine les contours sans masquer ce qui est derrière. */
export const ghostMaterial = new THREE.ShaderMaterial({
  uniforms: {
    color: { value: new THREE.Color('#b9d2ff') },
    base: { value: 0.035 },
    rim: { value: 0.5 },
  },
  vertexShader: /* glsl */ `
    varying vec3 vN;
    varying vec3 vV;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform float base;
    uniform float rim;
    varying vec3 vN;
    varying vec3 vV;
    // normales nulles sur faces dégénérées : normalize(0) = NaN, que le bloom
    // propagerait à toute l'image → on protège chaque division
    vec3 safeNormalize(vec3 v, vec3 fallback) {
      float l = length(v);
      return l > 1e-6 ? v / l : fallback;
    }
    void main() {
      vec3 n = safeNormalize(vN, vec3(0.0, 0.0, 1.0));
      vec3 v = safeNormalize(vV, vec3(0.0, 0.0, 1.0));
      float f = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 2.4);
      gl_FragColor = vec4(color, clamp(base + rim * f, 0.0, 1.0));
    }`,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
})

const tintCache = new Map<string, THREE.MeshStandardMaterial>()
export function tintMaterial(sub: Subassembly) {
  let m = tintCache.get(sub)
  if (!m) {
    const c = new THREE.Color(SUB_COLOR[sub])
    m = new THREE.MeshStandardMaterial({ color: c, metalness: 0.55, roughness: 0.32, emissive: c.clone().multiplyScalar(0.18) })
    tintCache.set(sub, m)
  }
  return m
}

interface Saved {
  mat: THREE.Material | THREE.Material[]
  cast: boolean
}

/** Applique un rendu à une liste d'objets (et à leurs descendants). */
export function applyLook(objects: THREE.Object3D[], look: Look, sub: Subassembly) {
  for (const obj of objects) {
    obj.visible = look !== 'hidden'
    if (look === 'hidden') continue
    obj.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      if (m.userData.decal) {
        m.visible = look === 'solid'
        return
      }
      const saved = (m.userData.saved ??= { mat: m.material, cast: m.castShadow } as Saved) as Saved
      if (look === 'solid') {
        m.material = saved.mat
        m.castShadow = saved.cast
      } else if (look === 'ghost') {
        m.material = Array.isArray(saved.mat) ? saved.mat.map(() => ghostMaterial) : ghostMaterial
        m.castShadow = false
      } else {
        const t = tintMaterial(sub)
        m.material = Array.isArray(saved.mat) ? saved.mat.map(() => t) : t
        m.castShadow = saved.cast
      }
    })
  }
}
