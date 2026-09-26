/**
 * Scène de l'atelier : un mécanisme de complication, animé par sa propre horloge (du ralenti
 * ×0,01 jusqu'à un mois par seconde pour les calendriers), tenu « en main » comme une montre.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useViewer } from '../store'
import { getMaterials, type Quality } from '../three/materials'
import { WatchControls } from '../scene/watchControls'
import { applyViewOffset, frameDistance, SHADOW_NEAR, setShadowSpan, type Rect } from '../scene/framing'
import { complicationById } from './catalog'
import { ambiance } from '../showcase/Showcase'
import type { Mechanism } from './types'

/** Zone de l'écran laissée libre par le panneau de l'atelier (px CSS). */
export function atelierSafeRect(W: number, H: number): Rect {
  if (W >= 1024) return { x: 0, y: 72, w: W - 440, h: H - 72 - 24 }
  return { x: 0, y: 64, w: W, h: Math.max(160, H * 0.52 - 64) }
}

export function Workshop({ id, quality }: { id: string; quality: Quality }) {
  const { gl, camera, size, scene } = useThree()
  const controls = useMemo(() => new WatchControls(gl.domElement), [gl])
  useEffect(() => {
    controls.attach()
    return () => controls.dispose()
  }, [controls])
  const [mech, setMech] = useState<Mechanism | null>(null)

  // chargement à la demande du mécanisme
  useEffect(() => {
    let alive = true
    let made: Mechanism | null = null
    const def = complicationById(id)
    if (!def?.mechanism) return
    void def.mechanism().then((mod) => {
      if (!alive) return
      made = mod.default({ M: getMaterials(quality), quality })
      setMech(made)
      useViewer.getState().set({ atelierMech: made, atelierSpeed: made.defaultSpeed, atelierPlaying: true })
    })
    return () => {
      alive = false
      made?.dispose()
      setMech(null)
      useViewer.getState().set({ atelierMech: null })
    }
  }, [id, quality])

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __atelier: unknown }).__atelier = { controls, camera, mech, gl, scene }
  }, [controls, camera, mech, gl, scene])

  // lumière du visualiseur (la vitrine place la tente derrière les montres et rapproche le brouillard)
  useEffect(() => {
    ambiance(scene, 1)
    setShadowSpan(scene, SHADOW_NEAR)
  }, [scene])
  const safe = useMemo(() => atelierSafeRect(size.width, size.height), [size])
  useLayoutEffect(() => applyViewOffset(camera as THREE.PerspectiveCamera, safe, size.width, size.height), [camera, safe, size])

  // pose de départ : de face, légèrement inclinée ; distance pour que le mécanisme tienne
  useEffect(() => {
    if (!mech) return
    const tilt = mech.tilt ?? 0.32
    controls.quat.setFromEuler(new THREE.Euler(-tilt, 0.12, 0))
    controls.animateTo(controls.quat.clone())
    controls.dist = controls.distTarget = frameDistance(mech.extent * 1.12, safe, size.height)
    controls.pan.set(0, 0)
    controls.panTarget.set(0, 0)
    controls.userPanned = false
  }, [mech, controls, safe, size])

  // surbrillance d'une pièce survolée dans la fiche
  useEffect(() => {
    if (!mech) return
    const glow = new THREE.Color('#e8b45c')
    const apply = (hover: string | null) => {
      for (const p of mech.parts)
        for (const o of p.objects)
          o.traverse((c) => {
            const m = (c as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
            if (!m) return
            const first = (Array.isArray(m) ? m[0] : m) as THREE.MeshPhysicalMaterial
            if (!('emissive' in first)) return
            // matériau propre à l'objet, créé à la première surbrillance
            if (!c.userData.hoverMat) {
              const clone = Array.isArray(m) ? m.map((x) => x.clone()) : m.clone()
              c.userData.baseMat = m
              c.userData.hoverMat = clone
              for (const x of Array.isArray(clone) ? clone : [clone]) {
                const pm = x as THREE.MeshPhysicalMaterial
                if ('emissive' in pm) {
                  pm.emissive = glow.clone()
                  pm.emissiveIntensity = 0.35
                }
              }
            }
            ;(c as THREE.Mesh).material = p.id === hover ? c.userData.hoverMat : c.userData.baseMat
          })
    }
    apply(useViewer.getState().atelierHover)
    return useViewer.subscribe((st, prev) => {
      if (st.atelierHover !== prev.atelierHover) apply(st.atelierHover)
    })
  }, [mech])

  const t = useRef(Date.now() / 1000)
  const lastHud = useRef(0)
  const group = useRef<THREE.Group>(null)

  useFrame((_, rawDt) => {
    const st = useViewer.getState()
    const dt = Math.min(rawDt, 0.1)
    controls.update(dt)
    const g = group.current
    if (!g || !mech) return
    if (st.atelierSeek !== null) {
      t.current = st.atelierSeek
      st.set({ atelierSeek: null })
    }
    const dtw = st.atelierPlaying ? dt * st.atelierSpeed : 0
    t.current += dtw
    mech.update(t.current, dtw, dt)
    g.quaternion.copy(controls.quat)
    camera.userData.focusZ = 0
    camera.position.set(controls.pan.x, controls.pan.y, controls.dist)
    camera.lookAt(controls.pan.x, controls.pan.y, 0)
    const now = performance.now()
    if (now - lastHud.current > 100) {
      lastHud.current = now
      st.set({ atelierClock: t.current })
    }
  })

  return <group ref={group}>{mech && <primitive object={mech.root} />}</group>
}
