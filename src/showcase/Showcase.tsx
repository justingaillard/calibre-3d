/**
 * Vitrine : les montres complètes, posées sur des coussins en arc de cercle,
 * donnent l'heure réelle. Un clic sur la montre du centre ouvre son mouvement :
 * la montre se retourne, le fond de boîte devient transparent puis disparaît,
 * et le mouvement — le même objet 3D que dans le visualiseur — prend le relais.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { catalog, watchById } from '../watches'
import { type CatalogEntry, hasMovement } from '../engine/types'
import { MovementSim } from '../engine/movement'
import { useViewer, detectQuality } from '../store'
import { presetQuat } from '../scene/watchControls'
import { applyViewOffset, frameDistance, safeRect } from '../scene/framing'
import { getMovement } from '../scene/movementCache'
import { buildExterior, type ExteriorModel } from './exterior'
import { filterCatalog } from './filter'
import { X } from './exteriorMaterials'
import { loadGlbExterior } from './glb'

const ARC = 170 // rayon de l'arc de présentation (mm)
const STEP = 0.3 // écart angulaire entre deux montres (rad)
const OPEN_DURATION = 2.8 // s

/** Habillages construits une fois pour toutes (la vitrine peut être remontée). */
const exteriors = new Map<string, ExteriorModel>()
const loadingGlb = new Set<string>()

function exteriorFor(e: CatalogEntry) {
  let ex = exteriors.get(e.id)
  if (!ex) {
    ex = buildExterior(e)
    exteriors.set(e.id, ex)
  }
  return ex
}

/** Remet un habillage dans son état de vitrine (après une ouverture). */
function resetExterior(ex: ExteriorModel) {
  if (ex.head.parent !== ex.group) ex.group.add(ex.head)
  ex.head.position.set(0, 0, 0)
  ex.head.quaternion.identity()
  for (const g of ['strap', 'caseback', 'case', 'dial'] as const) ex.setFade(g, 1)
  ex.movementSlot.position.z = ex.slotZ
  for (const c of [...ex.movementSlot.children]) ex.movementSlot.remove(c)
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const seg = (p: number, a: number, b: number) => ease((p - a) / (b - a))

export function Showcase() {
  const { camera, size, scene, gl } = useThree()
  const filters = useViewer((s) => s.filters)
  const list = useMemo(() => filterCatalog(catalog, filters), [filters])
  const listRef = useRef(list)
  listRef.current = list
  const group = useRef<THREE.Group>(null)
  const focusAnim = useRef(useViewer.getState().focusIndex)
  const yaw = useRef(new Map<string, number>())
  const look = useRef(new THREE.Vector3(0, -2, 0))
  const opening = useRef<{
    id: string
    t: number
    ex: ExteriorModel
    sim: MovementSim
    model: ReturnType<typeof getMovement>['model']
    fromPos: THREE.Vector3
    fromQuat: THREE.Quaternion
    toQuat: THREE.Quaternion
    camFrom: THREE.Vector3
    lookFrom: THREE.Vector3
    camTo: THREE.Vector3
    lookTo: THREE.Vector3
    offFrom: { x: number; y: number }
    offTo: { x: number; y: number }
  } | null>(null)

  // sol de la vitrine
  const floor = useMemo(() => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(900, 96), X.floor())
    m.rotation.x = -Math.PI / 2
    m.receiveShadow = true
    return m
  }, [])

  // construction immédiate des montres visibles (les autres suivent image par image)
  useMemo(() => {
    const f = useViewer.getState().focusIndex
    for (let i = Math.max(0, f - 1); i <= Math.min(list.length - 1, f + 1); i++) exteriorFor(list[i])
  }, [list])

  // remise à zéro quand on quitte la vitrine
  useEffect(
    () => () => {
      for (const ex of exteriors.values()) resetExterior(ex)
    },
    [],
  )

  // glisser horizontalement (doigt ou souris) pour faire défiler
  useEffect(() => {
    const el = gl.domElement
    let x0: number | null = null
    let moved = false
    const down = (e: PointerEvent) => {
      x0 = e.clientX
      moved = false
    }
    const move = (e: PointerEvent) => {
      if (x0 === null || useViewer.getState().opening) return
      const dx = e.clientX - x0
      if (Math.abs(dx) > 50) {
        const st = useViewer.getState()
        const n = listRef.current.length
        st.set({ focusIndex: THREE.MathUtils.clamp(st.focusIndex + (dx < 0 ? 1 : -1), 0, n - 1) })
        x0 = e.clientX
        moved = true
      }
    }
    const up = () => {
      x0 = null
    }
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) < 12 || useViewer.getState().opening) return
      const st = useViewer.getState()
      st.set({ focusIndex: THREE.MathUtils.clamp(st.focusIndex + Math.sign(e.deltaX), 0, listRef.current.length - 1) })
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('wheel', wheel, { passive: true })
    el.dataset.swiped = ''
    const clickGuard = (e: MouseEvent) => {
      if (moved) e.stopPropagation()
    }
    el.addEventListener('click', clickGuard, true)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('click', clickGuard, true)
    }
  }, [gl])

  const startOpening = (id: string) => {
    const def = watchById(id)
    const ex = exteriors.get(id)
    if (!def || !ex) return
    const st = useViewer.getState()
    const quality = st.quality === 'auto' ? detectQuality() : st.quality
    const { cm, model } = getMovement(def, quality)
    ex.movementSlot.add(model.root)
    model.setExplode(0)
    model.showFlow(false)
    model.setLooks((p) => (p.id === 'cadran' || p.id === 'aiguilles' ? 'hidden' : 'solid'))
    const sim = new MovementSim(cm)
    // la tête quitte son coussin (repère monde conservé)
    ex.head.updateWorldMatrix(true, true)
    scene.attach(ex.head)
    const s = ex.scale
    const toQuat = presetQuat('bridges')
    // cadrage final identique à celui du visualiseur au démarrage
    const W = size.width
    const H = size.height
    const safeTo = safeRect({ ...st, screen: 'mouvement', selected: null, flow: false, tour: null }, W, H)
    const dist = frameDistance(def.caliber.diameterMm + 7, safeTo, H)
    const center = new THREE.Vector3(0, 0, 1 - s).applyQuaternion(toQuat)
    const safeFrom = safeRect(st, W, H)
    opening.current = {
      id,
      t: 0,
      ex,
      sim,
      model,
      fromPos: ex.head.position.clone(),
      fromQuat: ex.head.quaternion.clone(),
      toQuat,
      camFrom: camera.position.clone(),
      lookFrom: look.current.clone(),
      camTo: new THREE.Vector3(center.x, center.y, dist + center.z),
      lookTo: center,
      offFrom: { x: W / 2 - (safeFrom.x + safeFrom.w / 2), y: H / 2 - (safeFrom.y + safeFrom.h / 2) },
      offTo: { x: W / 2 - (safeTo.x + safeTo.w / 2), y: H / 2 - (safeTo.y + safeTo.h / 2) },
    }
    st.set({ opening: id, hovered: null })
  }

  // ouverture demandée depuis l'interface (bouton « Explorer le mouvement »)
  useEffect(
    () =>
      useViewer.subscribe((st, prev) => {
        if (st.opening && st.opening !== prev.opening && !opening.current) startOpening(st.opening)
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const st = useViewer.getState()
    const now = new Date()
    const W = size.width
    const H = size.height

    // construction progressive des habillages restants, et remplacement par les GLB importés
    const missing = list.find((e) => !exteriors.has(e.id))
    if (missing) exteriorFor(missing)
    for (const e of list) {
      const glb = e.exterior.glb
      if (glb && !loadingGlb.has(e.id)) {
        loadingGlb.add(e.id)
        loadGlbExterior(e, glb).then((ex) => {
          if (!ex) return
          const old = exteriors.get(e.id)
          old?.group.removeFromParent()
          exteriors.set(e.id, ex)
          group.current?.add(ex.group)
        })
      }
    }

    const op = opening.current
    const focus = THREE.MathUtils.clamp(st.focusIndex, 0, Math.max(0, list.length - 1))
    focusAnim.current += (focus - focusAnim.current) * (1 - Math.exp(-dt * 6))

    // disposition en arc
    list.forEach((e, i) => {
      const ex = exteriors.get(e.id)
      if (!ex) return
      if (ex.group.parent !== group.current) group.current?.add(ex.group)
      const k = i - focusAnim.current
      const th = k * STEP
      const floorY = -30
      const lift = ex.dims.height / 2 + 9
      const target = st.hovered === e.id && !op ? 0.32 : 0
      const y0 = yaw.current.get(e.id) ?? 0
      const y1 = y0 + (target - y0) * (1 - Math.exp(-dt * 5))
      yaw.current.set(e.id, y1)
      ex.group.position.set(ARC * Math.sin(th), floorY + lift, -ARC * (1 - Math.cos(th)))
      ex.group.rotation.set(-0.16, -th + y1, 0)
      ex.group.visible = Math.abs(k) < 3.6
      ex.update(now)
      if (!op || op.id !== e.id) {
        const fadeOut = op ? 1 - seg(op.t, 0, 0.3) : 1
        const side = THREE.MathUtils.clamp(1.6 - Math.abs(k) * 0.35, 0.25, 1)
        const o = fadeOut * (Math.abs(k) > 2.6 ? side : 1)
        for (const g of ['strap', 'case', 'caseback', 'dial'] as const) ex.setFade(g, o)
      }
    })
    // sol : s'efface pendant l'ouverture
    floor.position.y = -30
    ;(floor.material as THREE.MeshPhysicalMaterial).opacity = op ? 1 - seg(op.t, 0, 0.4) : 1
    ;(floor.material as THREE.MeshPhysicalMaterial).transparent = !!op
    floor.visible = !op || op.t < 0.4

    const cam = camera as THREE.PerspectiveCamera
    if (!op) {
      // cadrage de la vitrine : la montre centrale et un peu de ses voisines
      const safe = safeRect(st, W, H)
      applyViewOffset(cam, safe, W, H)
      const d = frameDistance(W >= 1024 ? 105 : 72, safe, H)
      const focused = list[focus] ? exteriors.get(list[focus].id) : null
      const ty = focused ? focused.group.position.y - 2 : -2
      look.current.lerp(new THREE.Vector3(0, ty, 0), 1 - Math.exp(-dt * 4))
      cam.position.lerp(new THREE.Vector3(0, look.current.y + d * 0.16, d), 1 - Math.exp(-dt * 4))
      cam.lookAt(look.current)
      return
    }

    // ---- ouverture
    op.t = Math.min(1, op.t + dt / OPEN_DURATION)
    const p = op.t
    const ex = op.ex
    const turn = seg(p, 0.12, 0.62)
    ex.head.position.lerpVectors(op.fromPos, new THREE.Vector3(0, 0, 0), seg(p, 0.05, 0.62))
    ex.head.quaternion.copy(op.fromQuat).slerp(op.toQuat, turn)
    ex.setFade('strap', 1 - seg(p, 0, 0.3))
    ex.setFade('caseback', 1 - seg(p, 0.45, 0.72))
    ex.setFade('case', 1 - seg(p, 0.7, 0.95))
    ex.setFade('dial', 1 - seg(p, 0.7, 0.95))
    ex.movementSlot.position.z = THREE.MathUtils.lerp(ex.slotZ, 1.0, seg(p, 0.6, 0.95))
    // la montre bat pendant qu'on l'ouvre
    op.sim.advance(dt)
    op.model.update(op.sim.evaluate(), 0)
    const k = seg(p, 0.05, 1)
    cam.position.lerpVectors(op.camFrom, op.camTo, k)
    const lk = op.lookFrom.clone().lerp(op.lookTo, k)
    cam.lookAt(lk)
    cam.setViewOffset(W, H, THREE.MathUtils.lerp(op.offFrom.x, op.offTo.x, k), THREE.MathUtils.lerp(op.offFrom.y, op.offTo.y, k), W, H)
    if (p >= 1) {
      const id = op.id
      opening.current = null
      st.set({
        screen: 'mouvement',
        watchId: id,
        opening: null,
        side: 'bridges',
        focus: 'full',
        selected: null,
        explode: 0,
        xray: false,
        flow: false,
        isolate: null,
        tour: null,
        viewCount: st.viewCount + 1,
      })
    }
  })

  return (
    <>
      <primitive object={floor} />
      <group ref={group}>
        {list.map((e, i) => {
          const ex = exteriors.get(e.id)
          if (!ex) return null
          return (
            <primitive
              key={e.id}
              object={ex.group}
              onPointerOver={(ev: { stopPropagation: () => void }) => {
                ev.stopPropagation()
                if (!useViewer.getState().opening) useViewer.getState().set({ hovered: e.id })
                document.body.style.cursor = 'pointer'
              }}
              onPointerOut={() => {
                if (useViewer.getState().hovered === e.id) useViewer.getState().set({ hovered: null })
                document.body.style.cursor = ''
              }}
              onClick={(ev: { stopPropagation: () => void }) => {
                ev.stopPropagation()
                const st = useViewer.getState()
                if (st.opening) return
                if (i !== st.focusIndex) st.set({ focusIndex: i })
                else if (hasMovement(e)) startOpening(e.id)
              }}
            />
          )
        })}
      </group>
    </>
  )
}
