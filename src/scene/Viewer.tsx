import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { compileWatch } from '../engine/compile'
import { MovementSim, type MovementState } from '../engine/movement'
import type { WatchDefinition } from '../engine/types'
import { buildMovement } from '../three/buildMovement'
import type { Quality } from '../three/materials'
import { detectQuality, useViewer } from '../store'
import { ticker } from '../audio/ticker'
import { WatchControls, presetQuat } from './watchControls'

/** Centre de l'épaisseur du mouvement (niveau), pour tourner autour du milieu. */
const MID_LEVEL = 1.0

export function Viewer({ def }: { def: WatchDefinition }) {
  const qPref = useViewer((s) => s.quality)
  const quality: Quality = qPref === 'auto' ? detectQuality() : qPref
  const [dpr, setDpr] = useState(quality === 'ultra' ? 2 : 1.75)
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
      <PerformanceMonitor onDecline={() => setDpr(1.25)} onIncline={() => setDpr(quality === 'ultra' ? 2 : 1.75)} />
      <Studio quality={quality} />
      <Rig def={def} quality={quality} />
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
      <directionalLight
        castShadow
        intensity={0.9}
        position={[35, 70, 95]}
        shadow-mapSize={quality === 'ultra' ? [4096, 4096] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
        shadow-camera-left={-17.5}
        shadow-camera-right={17.5}
        shadow-camera-top={17.5}
        shadow-camera-bottom={-17.5}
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

function Rig({ def, quality }: { def: WatchDefinition; quality: Quality }) {
  const { gl, camera, size, scene } = useThree()
  const watch = useRef<THREE.Group>(null)
  const controls = useMemo(() => new WatchControls(gl.domElement), [gl])
  useEffect(() => () => controls.dispose(), [controls])

  const cm = useMemo(() => {
    const t = performance.now()
    const c = compileWatch(def)
    if (import.meta.env.DEV) console.info(`[calibre] compilation ${(performance.now() - t).toFixed(0)} ms`)
    return c
  }, [def])
  const sim = useMemo(() => new MovementSim(cm), [cm])
  const model = useMemo(() => buildMovement(cm, quality), [cm, quality])
  useEffect(() => () => model.dispose(), [model])
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __calibre: unknown }).__calibre = { sim, model, controls, camera, cm, gl, scene }
  }, [sim, model, controls, camera, cm, gl, scene])

  // distance d'ensemble adaptée au format d'écran
  const fitDist = useMemo(() => {
    const span = def.caliber.diameterMm + 9
    const tan = Math.tan(THREE.MathUtils.degToRad(14))
    const aspect = size.width / Math.max(1, size.height)
    const byH = span / 0.8 / (2 * tan)
    const byW = span / 0.9 / (2 * tan * aspect)
    return Math.max(byH, byW)
  }, [def, size])

  // orientation initiale
  useEffect(() => {
    controls.quat.copy(presetQuat('bridges'))
    controls.dist = controls.distTarget = fitDist
  }, [controls]) // eslint-disable-line react-hooks/exhaustive-deps

  // réactions aux préréglages de vue
  const side = useViewer((s) => s.side)
  const focus = useViewer((s) => s.focus)
  const viewCount = useViewer((s) => s.viewCount)
  useEffect(() => {
    controls.animateTo(presetQuat(side, focus === 'full' ? 0.32 : 0.12, focus === 'full' ? 0.18 : 0.05))
    // distance de cadrage : la zone utile doit tenir en largeur comme en hauteur
    const tan = Math.tan(THREE.MathUtils.degToRad(14))
    const aspect = size.width / Math.max(1, size.height)
    const frame = (mm: number) => Math.max(mm / (2 * tan), mm / (2 * tan * aspect))
    controls.distTarget = focus === 'escapement' ? frame(9) : focus === 'balance' ? frame(12) : fitDist
    if (focus === 'full') {
      controls.focusWorld = null
      controls.panTarget.set(0, 0)
    }
  }, [side, focus, viewCount, controls, fitDist, size])

  // vue « échappement » : le reste du mouvement passe en verre dépoli
  useEffect(() => {
    model.setGhost(focus === 'escapement' ? new Set(['escape', 'ancre', 'balancier', 'spiral', 'platine']) : null)
  }, [focus, model])

  // visibilité des sous-ensembles
  const show = useViewer((s) => s.show)
  useEffect(() => {
    for (const o of model.groups.dial) o.visible = show.dial
    for (const o of model.groups.bridges) o.visible = show.bridges
    for (const o of model.groups.rotor) o.visible = show.rotor && (show.bridges || !model.groups.bridges.includes(o))
  }, [show, model])

  const stateRef = useRef<MovementState | null>(null)
  const last = useRef({ step: useViewer.getState().stepCount, resync: useViewer.getState().resyncCount, hud: 0 })
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), m: new THREE.Matrix4(), down: new THREE.Vector3() }), [])
  const moveGroup = useRef<THREE.Group>(null)

  useFrame((_, rawDt) => {
    const st = useViewer.getState()
    const dt = Math.min(rawDt, 0.1)
    controls.update(dt)
    const w = watch.current
    const mg = moveGroup.current
    if (!w || !mg) return
    w.quaternion.copy(controls.quat)

    // gravité dans le repère du mouvement : la montre est « en main »
    mg.updateWorldMatrix(true, false)
    tmp.m.copy(mg.matrixWorld).invert()
    tmp.down.set(0, -1, 0).transformDirection(tmp.m)
    sim.gravity = [tmp.down.x * 9.81, tmp.down.y * 9.81]
    sim.wrist = st.wrist

    const tau0 = sim.tau
    const w0 = sim.windingAngle
    let played = 0
    if (st.playing) played = dt * st.speed
    if (st.stepCount !== last.current.step) {
      played += st.speed / 60
      last.current.step = st.stepCount
    }
    if (played > 0) sim.advance(played)
    if (st.winding) sim.windByCrown(dt * 6.5)
    if (st.resyncCount !== last.current.resync) {
      sim.setHandsTo(new Date())
      last.current.resync = st.resyncCount
    }
    const s = sim.evaluate(stateRef.current ?? undefined)
    stateRef.current = s
    model.update(s)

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

    // cadrage : point focal suivi pendant la rotation
    if (st.focus !== 'full') {
      const p = st.focus === 'escapement' ? model.points.escapement : model.points.balance
      tmp.v.copy(p).applyMatrix4(model.root.matrixWorld)
      controls.focusWorld = controls.focusWorld ?? new THREE.Vector3()
      controls.focusWorld.copy(tmp.v)
      camera.userData.focusZ = tmp.v.z
    } else camera.userData.focusZ = 0
    camera.position.set(controls.pan.x, controls.pan.y, controls.dist + (camera.userData.focusZ ?? 0))
    camera.lookAt(controls.pan.x, controls.pan.y, camera.userData.focusZ ?? 0)

    // HUD à 10 Hz
    const now = performance.now()
    if (now - last.current.hud > 100) {
      last.current.hud = now
      st.set({
        hud: {
          reserveH: s.reserveH,
          reserveMaxH: sim.maxReserveH,
          amplitudeDeg: (s.amplitude * 180) / Math.PI,
          phase: s.running ? s.esc.phase : 'arrêt',
          running: s.running,
          displayedTime: sim.displayedTime(s),
          simTime: sim.t,
          beats: Math.max(0, s.esc.beat),
        },
      })
    }
  })

  return (
    <group ref={watch}>
      <group ref={moveGroup} position={[0, 0, MID_LEVEL]} scale={[1, 1, -1]}>
        <primitive object={model.root} />
      </group>
    </group>
  )
}
