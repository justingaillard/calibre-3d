import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { MovementSim, type MovementState } from '../engine/movement'
import type { WatchDefinition } from '../engine/types'
import type { Quality } from '../three/materials'
import { detectQuality, useViewer } from '../store'
import { ticker } from '../audio/ticker'
import { watchById } from '../watches'
import { Showcase } from '../showcase/Showcase'
import { GlbDebugScene } from '../showcase/GlbDebug'
import { Workshop } from '../complications/Workshop'
import { WatchControls, presetQuat } from './watchControls'
import { lookOf } from './looks'
import { ghostMaterial } from '../three/appearance'
import { getMovement, handoff } from './movementCache'
import { movementExtent } from '../engine/plate'
import { MID_LEVEL, SHADOW_NEAR, applyViewOffset, frameDistance, safeRect, setShadowSpan } from './framing'

/**
 * Scène unique de l'application : un seul canevas, un seul studio et un seul
 * post-traitement pour la vitrine, le visualiseur et l'inspecteur de modèles.
 * Les transitions passent d'un écran à l'autre sans recréer le contexte WebGL.
 */
export function Stage() {
  const qPref = useViewer((s) => s.quality)
  const quality: Quality = qPref === 'auto' ? detectQuality() : qPref
  const [dpr, setDpr] = useState(quality === 'ultra' ? 2 : 1.75)
  const screen = useViewer((s) => s.screen)
  const watchId = useViewer((s) => s.watchId)
  const glbSrc = useViewer((s) => s.glbSrc)
  const complicationId = useViewer((s) => s.complicationId)
  const def = screen === 'mouvement' ? watchById(watchId) : undefined
  return (
    <Canvas
      shadows="percentage"
      flat
      dpr={[1, dpr]}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 28, near: 2, far: 2000, position: [0, 0, 90] }}
      onPointerDown={() => ticker.unlock()}
    >
      <color attach="background" args={['#070708']} />
      {/* brouillard toujours présent (programmes de rendu stables) ; seule la vitrine le rapproche */}
      <fog attach="fog" args={['#070708', 1e5, 1e5]} />
      <PerformanceMonitor onDecline={() => setDpr(1.25)} onIncline={() => setDpr(quality === 'ultra' ? 2 : 1.75)} />
      <Studio quality={quality} />
      {screen === 'vitrine' && <Showcase quality={quality} />}
      {def && <Rig key={def.id} def={def} quality={quality} />}
      {screen === 'glb' && glbSrc && <GlbDebugScene src={glbSrc} />}
      {screen === 'atelier' && complicationId && <Workshop key={complicationId} id={complicationId} quality={quality} />}
      <Effects quality={quality} />
    </Canvas>
  )
}

function Studio({ quality }: { quality: Quality }) {
  return (
    <>
      {/* Tente de studio macro : fond gris doux, ouverture lumineuse autour de l'objectif,
          boîte à lumière haute et bandes latérales pour les longs reflets. */}
      <Environment resolution={quality === 'medium' ? 256 : 512} frames={1} environmentIntensity={0.55}>
        <color attach="background" args={['#1c1d21']} />
        <Lightformer form="ring" intensity={0.8} scale={320} position={[0, 0, 240]} />
        <Lightformer form="ring" intensity={0.9} scale={60} position={[0, 0, 160]} />
        <Lightformer form="circle" intensity={0.3} scale={90} position={[0, 0, 260]} />
        <Lightformer form="rect" intensity={2.2} scale={[160, 60, 1]} position={[0, 130, 60]} />
        <Lightformer form="rect" intensity={1.6} scale={[16, 180, 1]} position={[-130, 10, 40]} />
        <Lightformer form="rect" intensity={1.3} scale={[16, 180, 1]} position={[130, -10, 40]} />
        <Lightformer form="rect" intensity={0.45} color="#cfdcff" scale={[220, 220, 1]} position={[0, -150, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#ffe2c0" scale={[80, 30, 1]} position={[50, 50, -140]} />
      </Environment>
      {/* Lampe principale : son cadre d'ombre est réglé par l'écran actif (setShadowSpan). */}
      <directionalLight
        name="key"
        castShadow
        intensity={0.9}
        position={[35, 70, 95]}
        shadow-mapSize={quality === 'ultra' ? [4096, 4096] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
        shadow-camera-left={-SHADOW_NEAR}
        shadow-camera-right={SHADOW_NEAR}
        shadow-camera-top={SHADOW_NEAR}
        shadow-camera-bottom={-SHADOW_NEAR}
        shadow-camera-near={60}
        shadow-camera-far={200}
      />
      <ambientLight intensity={0.05} />
    </>
  )
}

function Effects({ quality }: { quality: Quality }) {
  const dof = useRef<DepthOfFieldEffect>(null)
  const camera = useThree((s) => s.camera)
  useFrame(() => {
    const d = dof.current
    if (!d) return
    d.cocMaterial.worldFocusDistance = camera.position.z - (camera.userData.focusZ ?? 0)
    d.cocMaterial.worldFocusRange = Math.max(4, camera.position.z * 0.16)
  })
  const effects = [
    <N8AO key="ao" aoRadius={1.2} distanceFalloff={0.6} intensity={quality === 'medium' ? 1.6 : 2.2} quality={quality === 'ultra' ? 'medium' : 'performance'} halfRes={quality !== 'ultra'} depthAwareUpsampling />,
    <Bloom key="bloom" mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.25} intensity={0.3} />,
  ]
  if (quality === 'ultra') effects.push(<DepthOfField key="dof" ref={dof} worldFocusDistance={90} worldFocusRange={14} bokehScale={2.4} />)
  effects.push(<ToneMapping key="tm" mode={ToneMappingMode.NEUTRAL} />, <Vignette key="vig" offset={0.28} darkness={0.62} />)
  if (quality !== 'ultra') effects.push(<SMAA key="smaa" />)
  return (
    <EffectComposer multisampling={quality === 'ultra' ? 4 : 0} enableNormalPass={false}>
      {effects}
    </EffectComposer>
  )
}

/** Visualiseur du mouvement. */
function Rig({ def, quality }: { def: WatchDefinition; quality: Quality }) {
  const { gl, camera, size, scene, clock } = useThree()
  const watch = useRef<THREE.Group>(null)
  const controls = useMemo(() => new WatchControls(gl.domElement), [gl])
  useEffect(() => {
    controls.attach()
    return () => controls.dispose()
  }, [controls])

  // même objet 3D que dans la vitrine : la transition ne reconstruit rien
  const { cm, model } = useMemo(() => getMovement(def, quality), [def, quality])
  // la simulation passe de la vitrine au visualiseur : la montre ne s'arrête pas de battre
  const sim = useMemo(() => (handoff.sim?.cm === cm ? handoff.sim : new MovementSim(cm)), [cm])
  useEffect(() => {
    if (handoff.sim === sim) handoff.sim = null
  }, [sim])
  /** Échelle du mouvement : la même que dans la boîte de la vitrine. */
  const s = def.exterior?.movementScale ?? 1
  useEffect(() => {
    useViewer.getState().set({ movement: { cm, model } })
    if (import.meta.env.DEV) (window as unknown as { __calibre: unknown }).__calibre = { sim, model, controls, camera, cm, gl, scene }
    return () => useViewer.getState().set({ movement: null })
  }, [sim, model, controls, camera, cm, gl, scene])
  useEffect(() => setShadowSpan(scene, SHADOW_NEAR), [scene])

  // --- zone libre : partie de l'écran que les panneaux laissent visible (px CSS)
  const safeKey = useViewer((st) => {
    const r = safeRect(st, size.width, size.height)
    return `${r.x},${r.y},${r.w},${r.h}`
  })
  const safe = useMemo(() => {
    const [x, y, w, h] = safeKey.split(',').map(Number)
    return { x, y, w, h }
  }, [safeKey])
  useLayoutEffect(() => applyViewOffset(camera as THREE.PerspectiveCamera, safe, size.width, size.height), [camera, safe, size])
  // cadrage : distance pour qu'une zone de `mm` (monde) tienne dans la zone libre
  const frame = useCallback((mm: number) => frameDistance(mm, safe, size.height), [safe, size])
  const fitDist = frame(movementExtent(def) + 6)
  const fitRef = useRef(fitDist)
  fitRef.current = fitDist

  // orientation initiale : celle de la fin de l'ouverture dans la vitrine
  useEffect(() => {
    controls.quat.copy(presetQuat('bridges'))
    controls.dist = controls.distTarget = fitRef.current
  }, [controls])

  // --- préréglages de vue, sélection, vue éclatée → orientation et distance
  const side = useViewer((st) => st.side)
  const focus = useViewer((st) => st.focus)
  const viewCount = useViewer((st) => st.viewCount)
  const selected = useViewer((st) => st.selected)
  const explode = useViewer((st) => st.explode)
  const exploded = explode > 0.001
  useEffect(() => {
    if (exploded) controls.animateTo(presetQuat(side, 1.0, 0.45))
    else controls.animateTo(presetQuat(side, focus === 'full' ? 0.32 : 0.12, focus === 'full' ? 0.18 : 0.05))
    controls.userPanned = false
  }, [side, focus, viewCount, exploded, controls])
  useEffect(() => {
    const b = selected ? model.partBounds(selected) : null
    controls.distTarget = b
      ? THREE.MathUtils.clamp(frame(Math.max(5, b.radius * 2.8) * s), 14, fitDist)
      : focus === 'escapement'
        ? frame(7 * s)
        : focus === 'balance'
          ? frame(12 * s)
          : fitDist + model.explodeHeight(explode) * 1.15 * s
    controls.userPanned = false
  }, [selected, focus, viewCount, explode, model, frame, fitDist, controls, s])

  // --- vue éclatée : la valeur affichée rejoint la consigne en douceur (useFrame)
  const shownExplode = useRef(0)
  useEffect(() => {
    shownExplode.current = 0
    model.setExplode(0)
  }, [model])

  // --- rendu des pièces (masquage, sélection, isolement, rayons X, transmission)
  useEffect(() => {
    const apply = () => {
      const st = useViewer.getState()
      model.setLooks((p) => lookOf(p, st))
      model.showFlow(st.flow, st.flowHighlight, (id) => {
        const p = model.parts.get(id)
        return !p || lookOf(p, st) !== 'hidden'
      })
    }
    apply()
    return useViewer.subscribe((st, prev) => {
      if (
        st.show !== prev.show ||
        st.hidden !== prev.hidden ||
        st.selected !== prev.selected ||
        st.isolate !== prev.isolate ||
        st.focus !== prev.focus ||
        st.flow !== prev.flow ||
        st.flowHighlight !== prev.flowHighlight ||
        st.xray !== prev.xray
      )
        apply()
    })
  }, [model])

  // --- sélection d'une pièce au toucher
  useEffect(() => {
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const visible = (o: THREE.Object3D | null): boolean => {
      for (let x = o; x; x = x.parent) if (!x.visible) return false
      return true
    }
    controls.onTap = (x, y) => {
      const st = useViewer.getState()
      if (st.closing) return
      const r = gl.domElement.getBoundingClientRect()
      ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      // on traverse le verre : une pièce pleine touchée passe avant une pièce fantôme
      const hits = raycaster.intersectObject(model.root, true).filter((h) => h.object.userData.partId && visible(h.object))
      const isGhost = (o: THREE.Object3D) => {
        const m = (o as THREE.Mesh).material
        return (Array.isArray(m) ? m[0] : m) === ghostMaterial
      }
      const hit = hits.find((h) => !isGhost(h.object)) ?? hits[0]
      if (hit) {
        const id = hit.object.userData.partId as string
        st.set({ selected: id === st.selected ? null : id, panelOpen: false })
        return
      }
      if (st.selected) st.set({ selected: null })
    }
    return () => {
      controls.onTap = () => {}
    }
  }, [controls, gl, camera, model])

  const stateRef = useRef<MovementState | null>(null)
  const last = useRef({ step: useViewer.getState().stepCount, resync: useViewer.getState().resyncCount, hud: 0, settingHold: 0, closing: 0 })
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), m: new THREE.Matrix4(), down: new THREE.Vector3(), home: presetQuat('bridges') }), [])
  const moveGroup = useRef<THREE.Group>(null)

  useFrame((_, rawDt) => {
    const st = useViewer.getState()
    const dt = Math.min(rawDt, 0.1)
    controls.update(dt)
    const w = watch.current
    const mg = moveGroup.current
    if (!w || !mg) return

    // fermeture : la montre revient à sa pose de départ, puis la vitrine la reprend
    if (st.closing) {
      last.current.closing += dt
      const settled =
        controls.quat.angleTo(tmp.home) < 0.01 &&
        Math.abs(controls.dist - fitRef.current) < 0.2 &&
        shownExplode.current < 1e-3 &&
        controls.pan.lengthSq() < 1e-3
      if (settled || last.current.closing > 1.4) {
        controls.quat.copy(tmp.home)
        controls.dist = controls.distTarget = fitRef.current
        controls.pan.set(0, 0)
        controls.panTarget.set(0, 0)
        if (shownExplode.current !== 0) {
          shownExplode.current = 0
          model.setExplode(0)
        }
        if (last.current.closing < 1e3) {
          last.current.closing = 1e3 // une seule fois
          handoff.sim = sim
          st.set({ screen: 'vitrine' })
        }
      }
    } else last.current.closing = 0
    w.quaternion.copy(controls.quat)

    // gravité dans le repère du mouvement : la montre est « en main »
    mg.updateWorldMatrix(true, false)
    tmp.m.copy(mg.matrixWorld).invert()
    tmp.down.set(0, -1, 0).transformDirection(tmp.m)
    sim.gravity = [tmp.down.x * 9.81, tmp.down.y * 9.81]
    sim.wrist = st.wrist

    // couronne tirée : stop-seconde ; maintien des flèches = mise à l'heure accélérée
    sim.hacked = st.crownPulled
    if (st.crownPulled && st.setting !== 0) {
      last.current.settingHold += dt
      const rate = Math.min(240, 12 + 60 * last.current.settingHold ** 2) // minutes par seconde
      sim.setTime(st.setting * rate * dt)
    } else last.current.settingHold = 0

    const tau0 = sim.tau
    const w0 = sim.windingAngle
    let played = 0
    if (st.playing) played = dt * st.speed
    if (st.stepCount !== last.current.step) {
      played += st.speed / 60
      last.current.step = st.stepCount
    }
    if (played > 0) sim.advance(played)
    if (st.winding && !st.crownPulled) sim.windByCrown(dt * 6.5)
    if (st.resyncCount !== last.current.resync) {
      sim.setHandsTo(new Date())
      last.current.resync = st.resyncCount
    }
    if (shownExplode.current !== st.explode) {
      let ex = shownExplode.current + (st.explode - shownExplode.current) * (1 - Math.exp(-dt * 5))
      if (Math.abs(ex - st.explode) < 1e-3) ex = st.explode
      shownExplode.current = ex
      model.setExplode(ex)
    }
    const state = sim.evaluate(stateRef.current ?? undefined)
    stateRef.current = state
    model.update(state, clock.elapsedTime)

    // son
    if (st.sound && played > 0) {
      const evs = sim.events(tau0, sim.tau).map((e) => ({ kind: e.kind, pallet: e.pallet, delay: (e.tau - tau0) / Math.max(st.speed, 1e-6) }))
      ticker.play(evs, st.speed)
    }
    if (st.sound) {
      const pitch = (2 * Math.PI) / 72
      const clicks = Math.floor(sim.windingAngle / pitch) - Math.floor(w0 / pitch)
      if (clicks > 0) ticker.play(Array.from({ length: Math.min(clicks, 3) }, (_, i) => ({ kind: 'ratchet' as const, delay: (i * dt) / 3 })), 1)
    }

    // cadrage : point suivi pendant la rotation (pièce choisie, fonction, ou milieu de la pile)
    const b = st.selected ? model.partBounds(st.selected) : null
    if (b) tmp.v.copy(b.center)
    else if (st.focus === 'escapement') tmp.v.copy(model.points.escapement)
    else if (st.focus === 'balance') tmp.v.copy(model.points.balance)
    else tmp.v.set(0, 0, model.explodeCenter(shownExplode.current))
    tmp.v.applyMatrix4(model.root.matrixWorld)
    if (!controls.userPanned) {
      controls.focusWorld = controls.focusWorld ?? new THREE.Vector3()
      controls.focusWorld.copy(tmp.v)
    }
    camera.userData.focusZ = tmp.v.z
    camera.position.set(controls.pan.x, controls.pan.y, controls.dist + tmp.v.z)
    camera.lookAt(controls.pan.x, controls.pan.y, tmp.v.z)

    // HUD à 10 Hz
    const now = performance.now()
    if (now - last.current.hud > 100) {
      last.current.hud = now
      st.set({
        hud: {
          reserveH: state.reserveH,
          reserveMaxH: sim.maxReserveH,
          amplitudeDeg: (state.amplitude * 180) / Math.PI,
          phase: state.hacked ? 'stop-seconde' : state.running ? state.esc.phase : 'arrêt',
          running: state.running || state.hacked,
          displayedTime: sim.displayedTime(state),
          simTime: sim.t,
          beats: Math.max(0, state.esc.beat),
        },
      })
    }
  })

  return (
    <group ref={watch}>
      {/* même pose que l'emplacement du mouvement dans la boîte de la vitrine */}
      <group ref={moveGroup} position={[0, 0, s * MID_LEVEL]} scale={[s, s, -s]}>
        <primitive object={model.root} />
      </group>
    </group>
  )
}
