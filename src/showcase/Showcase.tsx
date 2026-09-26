/**
 * Vitrine : les montres complètes, debout sur leur bracelet fermé, en arc de cercle,
 * donnent l'heure réelle. Un clic sur la montre du centre ouvre son mouvement :
 * la montre quitte le plateau et se retourne, le fond de boîte devient
 * transparent puis disparaît, la boîte s'efface, et le mouvement — le même objet
 * 3D que dans le visualiseur — prend le relais. « Retour à la vitrine » joue la
 * même animation à l'envers.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { vitrine, watchById } from '../watches'
import { type ShowcaseEntry, hasMovement } from '../engine/types'
import { MovementSim } from '../engine/movement'
import { movementExtent } from '../engine/plate'
import type { MovementModel } from '../three/buildMovement'
import type { Quality } from '../three/materials'
import { useViewer } from '../store'
import { openMovement } from '../navigation'
import { presetQuat } from '../scene/watchControls'
import { MID_LEVEL, SHADOW_NEAR, SHADOW_WIDE, applyViewOffset, frameDistance, keyLight, safeRect, setShadowSpan, viewOffset } from '../scene/framing'
import { getMovement, handoff } from '../scene/movementCache'
import { buildExterior, type ExteriorModel, type FadeGroup } from './exterior'
import { filterCatalog } from './filter'
import { X } from './exteriorMaterials'
import { loadGlbExterior } from './glb'
import { Fader } from './fade'

const ARC = 190 // rayon de l'arc de présentation (mm)
const STEP = 0.36 // écart angulaire entre deux montres (rad) : ≈ 68 mm
const TILT = 0.5 // la montre, debout sur son bracelet, est basculée vers l'arrière (rad)
const ELEV = 0.33 // la caméra regarde légèrement vers le bas (rad)
const DURATION = 2.8 // s
const FLOOR_Y = -30
const FADES: FadeGroup[] = ['strap', 'caseback', 'case', 'dial']

/** Habillages construits une fois pour toutes (la vitrine peut être remontée). */
const exteriors = new Map<string, ExteriorModel>()
/** Hauteur du centre de la tête au-dessus du plateau quand le bracelet y repose. */
const lifts = new Map<string, number>()
const glbRequested = new Set<string>()

/** Point le plus bas d'un objet (sommet par sommet, instances comprises). */
function lowestY(root: THREE.Object3D) {
  let min = Infinity
  const v = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const im = new THREE.Matrix4()
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const pos = mesh.geometry.getAttribute('position')
    const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh) : null
    for (let k = 0; k < (inst ? inst.count : 1); k++) {
      m.copy(mesh.matrixWorld)
      if (inst) m.multiply((inst.getMatrixAt(k, im), im))
      for (let i = 0; i < pos.count; i++) min = Math.min(min, v.fromBufferAttribute(pos, i).applyMatrix4(m).y)
    }
  })
  return min
}

function register(id: string, ex: ExteriorModel) {
  ex.group.userData.watchId = id
  ex.group.rotation.order = 'YXZ' // basculer d'abord, puis tourner face au centre de l'arc
  exteriors.set(id, ex)
  // la montre repose sur son bracelet : point le plus bas dans la pose de présentation
  const g = ex.group
  const parent = g.parent
  g.removeFromParent()
  g.position.set(0, 0, 0)
  g.rotation.set(-TILT, 0, 0)
  lifts.set(id, -lowestY(g))
  parent?.add(g)
}

/** Précompile les matériaux de fondu d'un habillage (sinon à-coup à la première ouverture). */
let warmer: ((ex: ExteriorModel) => void) | null = null

function exteriorFor(e: ShowcaseEntry, quality: Quality) {
  let ex = exteriors.get(e.id)
  if (!ex) {
    ex = buildExterior(e, quality)
    register(e.id, ex)
    warmer?.(ex)
  }
  return ex
}

/** Remet un habillage dans son état de vitrine (après une ouverture). */
function resetExterior(ex: ExteriorModel) {
  if (ex.head.parent !== ex.group) ex.group.add(ex.head)
  ex.head.position.set(0, 0, 0)
  ex.head.quaternion.identity()
  for (const g of FADES) ex.setFade(g, 1)
  ex.movementSlot.position.z = ex.slotZ
  for (const c of [...ex.movementSlot.children]) ex.movementSlot.remove(c)
}

/** Pendant la transition, le cadran et les aiguilles de l'habillage remplacent ceux du mouvement. */
function movementLooks(model: MovementModel, dialOn: boolean) {
  model.setLooks((p) => (p.id === 'aiguilles' || (p.id === 'cadran' && !dialOn) ? 'hidden' : 'solid'))
}

/**
 * Ambiance lumineuse selon la progression de la transition (0 = vitrine, 1 = visualiseur) ;
 * le visualiseur retrouve exactement ses réglages au moment où il prend le relais.
 */
/** Ambiance lumineuse de la scène : p = 0 vitrine, p = 1 visualiseur (et atelier). */
export function ambiance(scene: THREE.Scene, p: number, fogAt?: number) {
  const k = seg(p, 0.3, 0.95)
  scene.environmentIntensity = THREE.MathUtils.lerp(0.72, 0.55, k)
  // la tente lumineuse passe derrière les montres : cadrans sombres et profonds, liseré
  // lumineux sur les boîtes ; elle revient autour de l'objectif pour le visualiseur
  scene.environmentRotation.set(0, THREE.MathUtils.lerp(Math.PI, 0, k), 0)
  const key = keyLight(scene)
  if (key) key.intensity = THREE.MathUtils.lerp(1.4, 0.9, k)
  setShadowSpan(scene, THREE.MathUtils.lerp(SHADOW_WIDE, SHADOW_NEAR, seg(p, 0.35, 0.9)))
  // le sol se fond dans la nuit au-delà des montres (brouillard repoussé dans le visualiseur)
  if (scene.fog instanceof THREE.Fog) {
    scene.fog.near = p >= 1 || !fogAt ? 1e5 : fogAt * 1.2
    scene.fog.far = p >= 1 || !fogAt ? 1e5 : fogAt * 2.8
  }
}

/** Caméra de la vitrine : un peu au-dessus de la montre visée, qu'elle regarde en plongée douce. */
function vitrineCamera(look: THREE.Vector3, d: number, out: THREE.Vector3) {
  return out.set(look.x, look.y + d * Math.sin(ELEV), look.z + d * Math.cos(ELEV))
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const seg = (p: number, a: number, b: number) => ease((p - a) / (b - a))

interface Transition {
  id: string
  /** +1 : ouverture (vitrine → mouvement) ; −1 : fermeture. */
  dir: 1 | -1
  /** 0 = montre posée sur le plateau, 1 = mouvement seul, dans la pose du visualiseur. */
  t: number
  ex: ExteriorModel
  model: MovementModel
  sim: MovementSim
  dialOn: boolean
  fromPos: THREE.Vector3
  fromQuat: THREE.Quaternion
  toQuat: THREE.Quaternion
  camFrom: THREE.Vector3
  lookFrom: THREE.Vector3
  offFrom: { x: number; y: number }
  camTo: THREE.Vector3
  lookTo: THREE.Vector3
  offTo: { x: number; y: number }
}

export function Showcase({ quality }: { quality: Quality }) {
  const { camera, size, scene, gl, clock } = useThree()
  const filters = useViewer((s) => s.filters)
  const list = useMemo(() => filterCatalog(vitrine, filters), [filters])
  const listRef = useRef(list)
  listRef.current = list
  const group = useRef<THREE.Group>(null)
  const focusAnim = useRef(useViewer.getState().focusIndex)
  const yaw = useRef(new Map<string, number>())
  const look = useRef(new THREE.Vector3(0, -2, 0))
  const framed = useRef(false)
  /** Distance de la caméra à la montre du centre (portée du brouillard). */
  const fogAt = useRef(0)
  const tr = useRef<Transition | null>(null)
  const pointer = useRef<{ x: number; y: number; dirty: boolean } | null>(null)
  const drag = useRef<{ id: number; x0: number; f0: number; moved: boolean; lastX: number; lastT: number; vx: number } | null>(null)
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(), zero: new THREE.Vector3() }), [])

  if (import.meta.env.DEV) (window as unknown as { __vitrine: unknown }).__vitrine = { exteriors, scene, camera, tr, gl, lifts }

  // sol de la vitrine (voir le rendu) : pas d'ombre portée dure, ombres de contact floutées
  const floor = useRef<THREE.Mesh>(null)
  const contact = useRef<THREE.Group>(null)
  const floorFade = useMemo(() => new Fader(), [])
  useEffect(() => {
    if (!floor.current) return
    floorFade.add(floor.current)
    const g = new THREE.Group()
    g.add(...floorFade.warmup())
    scene.add(g)
    gl.compileAsync(g, camera, scene)
      .catch(() => {})
      .finally(() => scene.remove(g))
  }, [floorFade, scene, gl, camera])

  // précompilation asynchrone des matériaux de fondu, avec les lumières de la scène
  warmer = (ex: ExteriorModel) => {
    const g = new THREE.Group()
    g.add(...ex.warmup())
    scene.add(g)
    gl.compileAsync(g, camera, scene)
      .catch(() => {})
      .finally(() => scene.remove(g))
  }
  useEffect(() => {
    for (const ex of exteriors.values()) warmer?.(ex)
    return () => {
      warmer = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // construction immédiate des montres visibles (les autres suivent image par image)
  useMemo(() => {
    const st = useViewer.getState()
    const f = st.closing ? Math.max(0, list.findIndex((e) => e.id === st.closing)) : st.focusIndex
    for (let i = Math.max(0, f - 1); i <= Math.min(list.length - 1, f + 1); i++) exteriorFor(list[i], quality)
  }, [list, quality])

  // en quittant la vitrine : habillages remis en état, ambiance du visualiseur
  useEffect(
    () => () => {
      for (const ex of exteriors.values()) resetExterior(ex)
      document.body.style.cursor = ''
      ambiance(scene, 1)
    },
    [scene],
  )

  // --- montre visée par le pointeur
  const picker = useMemo(() => ({ ray: new THREE.Raycaster(), ndc: new THREE.Vector2() }), [])
  const pick = (clientX: number, clientY: number): string | null => {
    const g = group.current
    if (!g) return null
    const r = gl.domElement.getBoundingClientRect()
    picker.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    picker.ray.setFromCamera(picker.ndc, camera)
    for (const h of picker.ray.intersectObject(g, true)) {
      let visible = true
      let id: string | null = null
      for (let o: THREE.Object3D | null = h.object; o; o = o.parent) {
        if (!o.visible) visible = false
        id ??= (o.userData.watchId as string | undefined) ?? null
      }
      if (visible && id) return id
    }
    return null
  }

  // --- glisser (doigt ou souris), molette, survol, clic
  useEffect(() => {
    const el = gl.domElement
    el.style.touchAction = 'none'
    const busy = () => {
      const st = useViewer.getState()
      return !!(tr.current || st.opening || st.closing)
    }
    const pxPerStep = () => Math.min(320, el.clientWidth * 0.42)
    const down = (e: PointerEvent) => {
      if (busy() || e.button > 0) return
      el.setPointerCapture(e.pointerId)
      drag.current = { id: e.pointerId, x0: e.clientX, f0: focusAnim.current, moved: false, lastX: e.clientX, lastT: performance.now(), vx: 0 }
    }
    const move = (e: PointerEvent) => {
      pointer.current = { x: e.clientX, y: e.clientY, dirty: true }
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      const dx = e.clientX - d.x0
      if (!d.moved && Math.abs(dx) > 8) {
        d.moved = true
        useViewer.getState().set({ hovered: null })
      }
      if (!d.moved) return
      const now = performance.now()
      d.vx = 0.8 * d.vx + 0.2 * ((e.clientX - d.lastX) / Math.max(1, now - d.lastT))
      d.lastX = e.clientX
      d.lastT = now
      // la vitrine suit le doigt, avec une résistance au-delà des extrémités
      const n = listRef.current.length
      let f = d.f0 - dx / pxPerStep()
      if (f < 0) f = -0.35 * (1 - Math.exp(f / 0.35))
      if (f > n - 1) f = n - 1 + 0.35 * (1 - Math.exp(-(f - (n - 1)) / 0.35))
      focusAnim.current = f
      const nearest = THREE.MathUtils.clamp(Math.round(f), 0, n - 1)
      if (nearest !== useViewer.getState().focusIndex) useViewer.getState().set({ focusIndex: nearest })
    }
    const up = (e: PointerEvent) => {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      drag.current = null
      const st = useViewer.getState()
      const n = listRef.current.length
      if (d.moved) {
        // lancer : la vitesse du geste emporte la vitrine un peu plus loin
        const target = Math.round(focusAnim.current - (d.vx * 180) / pxPerStep())
        st.set({ focusIndex: THREE.MathUtils.clamp(target, 0, n - 1) })
        return
      }
      if (busy() || e.type === 'pointercancel') return
      const id = pick(e.clientX, e.clientY)
      if (!id) return
      const i = listRef.current.findIndex((x) => x.id === id)
      if (i !== st.focusIndex) st.set({ focusIndex: i })
      else openMovement(id)
    }
    let acc = 0
    let lastStep = 0
    const wheel = (e: WheelEvent) => {
      if (busy()) return
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
      acc += delta
      const now = performance.now()
      if (Math.abs(acc) < 70 || now - lastStep < 280) return
      const st = useViewer.getState()
      st.set({ focusIndex: THREE.MathUtils.clamp(st.focusIndex + Math.sign(acc), 0, listRef.current.length - 1) })
      acc = 0
      lastStep = now
    }
    const leave = () => {
      pointer.current = null
      if (useViewer.getState().hovered) useViewer.getState().set({ hovered: null })
      document.body.style.cursor = ''
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('wheel', wheel, { passive: true })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Pose ouverte = pose de départ du visualiseur ; cadrages vitrine et mouvement. */
  const framings = (id: string) => {
    const def = watchById(id)!
    const st = useViewer.getState()
    const W = size.width
    const H = size.height
    const safeV = safeRect({ ...st, screen: 'vitrine' }, W, H)
    const safeM = safeRect({ ...st, screen: 'mouvement', selected: null, flow: false, tour: null, panelOpen: false }, W, H)
    const dV = frameDistance(W >= 1024 ? 88 : 64, safeV, H)
    fogAt.current = dV
    const look = new THREE.Vector3(0, FLOOR_Y + (lifts.get(id) ?? 0), 0)
    return {
      vitrine: { cam: vitrineCamera(look, dV, new THREE.Vector3()), look, off: viewOffset(safeV, W, H) },
      mouvement: { cam: new THREE.Vector3(0, 0, frameDistance(movementExtent(def) + 6, safeM, H)), look: new THREE.Vector3(), off: viewOffset(safeM, W, H) },
    }
  }

  const prepareMovement = (id: string, ex: ExteriorModel, dialOn: boolean) => {
    const { cm, model } = getMovement(watchById(id)!, quality)
    ex.movementSlot.add(model.root)
    model.setExplode(0)
    model.showFlow(false)
    movementLooks(model, dialOn)
    return { cm, model }
  }

  const startOpening = (id: string) => {
    const ex = exteriors.get(id)
    if (!ex || !watchById(id) || tr.current) return
    const { cm, model } = prepareMovement(id, ex, false)
    // la tête quitte son bracelet (repère monde conservé)
    ex.head.updateWorldMatrix(true, true)
    const fromPos = ex.head.getWorldPosition(new THREE.Vector3())
    const fromQuat = ex.head.getWorldQuaternion(new THREE.Quaternion())
    scene.attach(ex.head)
    const f = framings(id)
    const cam = camera as THREE.PerspectiveCamera
    tr.current = {
      id,
      dir: 1,
      t: 0,
      ex,
      model,
      sim: new MovementSim(cm),
      dialOn: false,
      fromPos,
      fromQuat,
      toQuat: presetQuat('bridges'),
      camFrom: cam.position.clone(),
      lookFrom: look.current.clone(),
      offFrom: cam.view ? { x: cam.view.offsetX, y: cam.view.offsetY } : f.vitrine.off,
      camTo: f.mouvement.cam,
      lookTo: f.mouvement.look,
      offTo: f.mouvement.off,
    }
  }

  const startClosing = (id: string) => {
    const entry = list.find((e) => e.id === id)
    if (!entry || !watchById(id)) {
      useViewer.getState().set({ closing: null })
      return
    }
    const ex = exteriorFor(entry, quality)
    // pose sur le plateau : celle du groupe (déjà placé dans l'arc pour cette image)
    ex.group.updateWorldMatrix(true, false)
    const fromPos = new THREE.Vector3()
    const fromQuat = new THREE.Quaternion()
    ex.group.matrixWorld.decompose(fromPos, fromQuat, tmp.s)
    const { cm, model } = prepareMovement(id, ex, true)
    scene.add(ex.head)
    const sim = handoff.sim?.cm === cm ? handoff.sim : new MovementSim(cm)
    handoff.sim = null
    const f = framings(id)
    tr.current = {
      id,
      dir: -1,
      t: 1,
      ex,
      model,
      sim,
      dialOn: true,
      fromPos,
      fromQuat,
      toQuat: presetQuat('bridges'),
      camFrom: f.vitrine.cam,
      lookFrom: f.vitrine.look,
      offFrom: f.vitrine.off,
      camTo: f.mouvement.cam,
      lookTo: f.mouvement.look,
      offTo: f.mouvement.off,
    }
    look.current.copy(f.vitrine.look)
    framed.current = true
  }

  // ouverture demandée par l'interface (clic, bouton « Explorer le mouvement », Entrée)
  useEffect(
    () =>
      useViewer.subscribe((st, prev) => {
        if (st.opening && st.opening !== prev.opening && !tr.current) startOpening(st.opening)
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const st = useViewer.getState()
    const now = new Date()
    const W = size.width
    const H = size.height
    const cam = camera as THREE.PerspectiveCamera
    const g = group.current
    if (!g) return
    // caméra libre pour le réglage de la mise en scène (dev uniquement)
    const freeCam = import.meta.env.DEV && (window as unknown as { __freeCam?: boolean }).__freeCam

    // construction progressive des habillages restants, et remplacement par les GLB importés
    const missing = list.find((e) => !exteriors.has(e.id))
    if (missing) exteriorFor(missing, quality)
    for (const e of list) {
      const glb = e.exterior.glb
      if (!glb || glbRequested.has(e.id)) continue
      glbRequested.add(e.id)
      loadGlbExterior(e, glb).then((ex) => {
        if (!ex) return
        const old = exteriors.get(e.id)
        old?.group.removeFromParent()
        register(e.id, ex)
        warmer?.(ex)
      })
    }

    // fermeture demandée : la vitrine s'ouvre directement sur la montre concernée
    if (st.closing && !tr.current) {
      const i = list.findIndex((e) => e.id === st.closing)
      focusAnim.current = Math.max(0, i)
    }
    const T = tr.current
    const focus = THREE.MathUtils.clamp(st.focusIndex, 0, Math.max(0, list.length - 1))
    if (!drag.current?.moved) focusAnim.current += (focus - focusAnim.current) * (1 - Math.exp(-dt * 6))

    // montres hors filtre : retirées de l'arc
    for (const [id, ex] of exteriors) if (!list.some((e) => e.id === id)) ex.group.visible = false

    // disposition en arc
    list.forEach((e, i) => {
      const ex = exteriors.get(e.id)
      if (!ex) return
      if (ex.group.parent !== g) g.add(ex.group)
      const k = i - focusAnim.current
      const th = k * STEP
      const lift = lifts.get(e.id) ?? 0
      const target = st.hovered === e.id && !T ? 0.32 : 0
      const y0 = yaw.current.get(e.id) ?? 0
      const y1 = y0 + (target - y0) * (1 - Math.exp(-dt * 5))
      yaw.current.set(e.id, y1)
      ex.group.position.set(ARC * Math.sin(th), FLOOR_Y + lift, -ARC * (1 - Math.cos(th)))
      ex.group.rotation.set(-TILT, -th + y1, 0)
      // hors champ : ni dessinée, ni dans les passes d'ombre
      ex.group.visible = Math.abs(k) < 2.4
      ex.update(now)
      if (!T || T.id !== e.id) {
        const fadeOut = T ? 1 - seg(T.t, 0, 0.3) : 1
        // les montres s'effacent en approchant du bord de l'arc
        const o = fadeOut * THREE.MathUtils.clamp((2.4 - Math.abs(k)) / 0.5, 0, 1)
        for (const fg of FADES) ex.setFade(fg, o)
      }
    })

    if (st.closing && !T) startClosing(st.closing)
    const tr0 = tr.current

    // sol : s'efface pendant la transition
    const floorOpacity = tr0 ? 1 - seg(tr0.t, 0, 0.4) : 1
    floorFade.set(floorOpacity)
    const shadowMat = (contact.current?.children[0] as THREE.Mesh | undefined)?.material as THREE.MeshBasicMaterial | undefined
    if (shadowMat) shadowMat.opacity = 2.2 * floorOpacity

    if (!tr0) {
      // survol : légère rotation de la montre visée et sa fiche
      const p = pointer.current
      if (p?.dirty && !drag.current) {
        p.dirty = false
        const id = pick(p.x, p.y)
        if (id !== st.hovered) st.set({ hovered: id })
        document.body.style.cursor = id ? 'pointer' : ''
      }
      // cadrage de la vitrine : la montre centrale et un peu de ses voisines
      const safe = safeRect(st, W, H)
      applyViewOffset(cam, safe, W, H)
      const d = frameDistance(W >= 1024 ? 88 : 64, safe, H)
      const ty = FLOOR_Y + (list[focus] ? (lifts.get(list[focus].id) ?? 0) : 20)
      const k = framed.current ? 1 - Math.exp(-dt * 4) : 1
      framed.current = true
      look.current.lerp(tmp.v.set(0, ty, 0), k)
      if (!freeCam) {
        cam.position.lerp(vitrineCamera(look.current, d, tmp.v), k)
        cam.lookAt(look.current)
      }
      fogAt.current = d
      ambiance(scene, 0, d)
      return
    }

    // ---- transition (ouverture ou fermeture) : tout est fonction de t
    tr0.t = THREE.MathUtils.clamp(tr0.t + (tr0.dir * dt) / DURATION, 0, 1)
    const p = tr0.t
    const ex = tr0.ex
    ex.head.position.lerpVectors(tr0.fromPos, tmp.zero, seg(p, 0.05, 0.62))
    ex.head.quaternion.copy(tr0.fromQuat).slerp(tr0.toQuat, seg(p, 0.12, 0.62))
    ex.setFade('strap', 1 - seg(p, 0, 0.3))
    ex.setFade('caseback', 1 - seg(p, 0.45, 0.72))
    ex.setFade('case', 1 - seg(p, 0.7, 0.95))
    ex.setFade('dial', 1 - seg(p, 0.7, 0.95))
    // le mouvement se centre sur son épaisseur, comme dans le visualiseur
    ex.movementSlot.position.z = THREE.MathUtils.lerp(ex.slotZ, ex.scale * MID_LEVEL, seg(p, 0.6, 0.95))
    const dialOn = p > 0.72
    if (dialOn !== tr0.dialOn) {
      tr0.dialOn = dialOn
      movementLooks(tr0.model, dialOn)
    }
    // la montre bat pendant qu'on l'ouvre, et son rotor suit la gravité
    ex.movementSlot.updateWorldMatrix(true, false)
    tmp.m.copy(ex.movementSlot.matrixWorld).invert()
    tmp.v.set(0, -1, 0).transformDirection(tmp.m)
    tr0.sim.gravity = [tmp.v.x * 9.81, tmp.v.y * 9.81]
    tr0.sim.advance(dt)
    tr0.model.update(tr0.sim.evaluate(), clock.elapsedTime)
    // caméra et ombre passent du cadrage vitrine au cadrage mouvement
    const k = seg(p, 0.05, 1)
    cam.position.lerpVectors(tr0.camFrom, tr0.camTo, k)
    cam.lookAt(tmp.v.lerpVectors(tr0.lookFrom, tr0.lookTo, k))
    cam.setViewOffset(W, H, THREE.MathUtils.lerp(tr0.offFrom.x, tr0.offTo.x, k), THREE.MathUtils.lerp(tr0.offFrom.y, tr0.offTo.y, k), W, H)
    camera.userData.focusZ = 0
    ambiance(scene, p, fogAt.current)

    if (tr0.dir > 0 && p >= 1) {
      // le visualiseur reprend la même simulation, le même objet, la même pose
      tr.current = null
      handoff.sim = tr0.sim
      st.set({ screen: 'mouvement', watchId: tr0.id, opening: null, focus: 'full', side: 'bridges', viewCount: st.viewCount + 1 })
    } else if (tr0.dir < 0 && p <= 0) {
      tr.current = null
      resetExterior(ex)
      look.current.copy(tr0.lookFrom)
      st.set({ closing: null })
    }
  })

  return (
    <>
      {/* plateau de suède sombre, flaque de lumière sous la montre du centre */}
      <mesh ref={floor} rotation-x={-Math.PI / 2} position-y={FLOOR_Y} material={X.floor()}>
        <circleGeometry args={[900, 96]} />
      </mesh>
      <ContactShadows ref={contact} position={[0, FLOOR_Y + 0.02, 0]} scale={560} resolution={quality === 'medium' ? 512 : 1024} blur={2.2} far={45} opacity={2.2} />
      <group ref={group} />
    </>
  )
}

/** Montre sous le pointeur ou au centre : celle que décrit la fiche. */
export function useShowcaseEntry() {
  const filters = useViewer((s) => s.filters)
  const focusIndex = useViewer((s) => s.focusIndex)
  const hovered = useViewer((s) => s.hovered)
  const list = useMemo(() => filterCatalog(vitrine, filters), [filters])
  const focused = list[Math.min(focusIndex, list.length - 1)] ?? null
  const shown = (hovered && list.find((e) => e.id === hovered)) || focused
  return { list, focused, shown, index: focused ? list.indexOf(focused) : -1, canOpen: !!shown && hasMovement(shown) }
}
