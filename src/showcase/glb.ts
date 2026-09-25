/**
 * Import de modèles 3D (GLB/GLTF) fournis par l'utilisateur.
 *
 * - normalisation : orientation corrigée (rotationDeg), largeur ramenée à celle
 *   de la boîte (+ couronne), centrage sur le centre des aiguilles ;
 * - aiguilles : retrouvées par leur nom, rattachées à un pivot sur l'axe du cadran ;
 *   leur angle de départ est estimé d'après leur géométrie (pointe = direction) ;
 * - même interface que l'habillage procédural : la transition marche pareil.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { GlbDef, ShowcaseEntry } from '../engine/types'
import type { ExteriorModel, FadeGroup } from './exterior'

const loader = new GLTFLoader()

export async function loadGlb(src: string): Promise<THREE.Group | null> {
  try {
    const gltf = await loader.loadAsync(src)
    return gltf.scene
  } catch (e) {
    console.warn(`[calibre] modèle introuvable ou illisible : ${src}`, e)
    return null
  }
}

/** Oriente, met à l'échelle et centre un modèle ; renvoie le facteur d'échelle. */
export function normalize(root: THREE.Object3D, glb: Pick<GlbDef, 'rotationDeg' | 'pivot' | 'size'>, fallbackWidth: number) {
  if (glb.rotationDeg) root.rotation.set(...(glb.rotationDeg.map((d) => THREE.MathUtils.degToRad(d)) as [number, number, number]))
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  const size = box.getSize(new THREE.Vector3())
  // la largeur (axe 3 h – 9 h) ne dépend pas du bracelet, contrairement à la hauteur
  const k = (glb.size ?? fallbackWidth) / Math.max(1e-6, size.x)
  root.scale.multiplyScalar(k)
  root.updateMatrixWorld(true)
  const b2 = new THREE.Box3().setFromObject(root)
  const c = b2.getCenter(new THREE.Vector3())
  root.position.sub(glb.pivot ? new THREE.Vector3(...glb.pivot) : c)
  return k
}

/** Angle (depuis 12 h, sens trigo) vers lequel pointe une aiguille, d'après sa géométrie. */
function pointingAngle(obj: THREE.Object3D, pivotWorld: THREE.Vector3) {
  const box = new THREE.Box3().setFromObject(obj)
  const c = box.getCenter(new THREE.Vector3()).sub(pivotWorld)
  return Math.atan2(c.y, c.x) - Math.PI / 2
}

export async function loadGlbExterior(entry: ShowcaseEntry, glb: GlbDef): Promise<ExteriorModel | null> {
  const scene = await loadGlb(glb.src)
  if (!scene) return null
  const group = new THREE.Group()
  const head = new THREE.Group()
  group.add(head)
  head.add(scene)
  normalize(scene, glb, entry.exterior.case.width + 4)
  head.updateMatrixWorld(true)
  const meshes: THREE.Mesh[] = []
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone()
    // les verres du modèle ne projettent pas d'ombre
    m.castShadow = !(Array.isArray(m.material) ? m.material : [m.material]).some((x) => x.transparent)
    m.receiveShadow = true
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      mat.userData.baseOpacity = mat.opacity
      mat.userData.baseTransparent = mat.transparent
    }
    meshes.push(m)
  })

  // aiguilles : pivot sur l'axe du cadran (origine après centrage)
  const pivotWorld = new THREE.Vector3(0, 0, 0)
  const hands: { g: THREE.Group; start: number; kind: 'hour' | 'minute' | 'second' }[] = []
  for (const kind of ['hour', 'minute', 'second'] as const) {
    const name = glb.hands?.[kind]
    if (!name) continue
    const obj = scene.getObjectByName(name)
    if (!obj) {
      console.warn(`[calibre] aiguille « ${name} » absente du modèle ${glb.src} (inspecteur : #/debug/glb?src=${glb.src})`)
      continue
    }
    const pivot = new THREE.Group()
    head.add(pivot)
    const start = pointingAngle(obj, pivotWorld)
    pivot.attach(obj)
    hands.push({ g: pivot, start, kind })
  }

  const movementSlot = new THREE.Group()
  const s = entry.exterior.movementScale ?? 1
  movementSlot.scale.set(s, s, -s)
  head.add(movementSlot)
  const box = new THREE.Box3().setFromObject(head)
  const size = box.getSize(new THREE.Vector3())
  const steps = entry.caliber.regulation === 'spring-drive' ? 0 : entry.caliber.regulation === 'quartz' ? 1 : entry.caliber.vph / 3600

  return {
    group,
    head,
    movementSlot,
    slotZ: 0,
    scale: s,
    dims: { width: size.x, height: Math.min(size.y, entry.exterior.case.width * 1.6), zBack: box.min.z, zTop: box.max.z },
    update(date) {
      const sec = date.getSeconds() + date.getMilliseconds() / 1000
      const min = date.getMinutes() + sec / 60
      const hr = (date.getHours() % 12) + min / 60
      const stepped = steps > 0 ? Math.floor(sec * steps) / steps : sec
      for (const h of hands) {
        const target = h.kind === 'hour' ? (-2 * Math.PI * hr) / 12 : h.kind === 'minute' ? (-2 * Math.PI * min) / 60 : (-2 * Math.PI * stepped) / 60
        h.g.rotation.z = target - h.start
      }
    },
    // un modèle importé n'a pas de fond de boîte identifié : tout s'efface ensemble
    setFade(g: FadeGroup, o: number) {
      if (g !== 'caseback' && g !== 'case') return
      for (const m of meshes) {
        m.visible = o > 0.01
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          mat.opacity = ((mat.userData.baseOpacity as number) ?? 1) * o
          mat.transparent = o < 0.999 || !!mat.userData.baseTransparent
          mat.depthWrite = o >= 0.999
        }
      }
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) m.geometry.dispose()
      })
    },
  }
}

/** Arbre des objets d'un modèle (outil de débogage). */
export interface GlbNode {
  name: string
  type: string
  depth: number
  meshes: number
  uuid: string
}

export function listNodes(root: THREE.Object3D): GlbNode[] {
  const out: GlbNode[] = []
  const walk = (o: THREE.Object3D, depth: number) => {
    let meshes = 0
    o.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) meshes++
    })
    out.push({ name: o.name || '(sans nom)', type: o.type, depth, meshes, uuid: o.uuid })
    for (const c of o.children) walk(c, depth + 1)
  }
  walk(root, 0)
  return out
}
