/**
 * Outil de débogage des modèles importés : #/debug/glb?src=/models/xxx.glb
 * Liste tous les objets du GLB (pour renseigner hands.hour / minute / second) ;
 * survoler un nom met l'objet en surbrillance dans la vue 3D.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { create } from 'zustand'
import { type GlbNode, listNodes, loadGlb, normalize } from './glb'
import { applyViewOffset, frameDistance } from '../scene/framing'

interface DebugState {
  nodes: GlbNode[]
  status: 'idle' | 'loading' | 'ok' | 'error'
  highlight: string | null
  set: (p: Partial<Omit<DebugState, 'set'>>) => void
}
export const useGlbDebug = create<DebugState>((set) => ({ nodes: [], status: 'idle', highlight: null, set: (p) => set(p) }))

const HIGHLIGHT = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85, depthTest: false })

export function GlbDebugScene({ src }: { src: string }) {
  const [root, setRoot] = useState<THREE.Group | null>(null)
  const { camera, size } = useThree()
  useEffect(() => {
    let alive = true
    useGlbDebug.getState().set({ status: 'loading', nodes: [] })
    loadGlb(src).then((g) => {
      if (!alive) return
      if (!g) return useGlbDebug.getState().set({ status: 'error' })
      normalize(g, {}, 44)
      setRoot(g)
      useGlbDebug.getState().set({ status: 'ok', nodes: listNodes(g) })
    })
    return () => {
      alive = false
    }
  }, [src])

  // surbrillance de l'objet survolé dans la liste
  useEffect(
    () =>
      useGlbDebug.subscribe((st) => {
        if (!root) return
        root.traverse((o) => {
          const m = o as THREE.Mesh
          if (!m.isMesh) return
          m.userData.orig ??= m.material
          m.material = m.userData.orig
        })
        const target = st.highlight ? root.getObjectByProperty('uuid', st.highlight) : null
        target?.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) m.material = HIGHLIGHT
        })
      }),
    [root],
  )

  useFrame((state) => {
    if (!root) return
    const cam = camera as THREE.PerspectiveCamera
    const W = size.width
    const H = size.height
    const safe = W >= 1024 ? { x: 380, y: 60, w: W - 400, h: H - 120 } : { x: 0, y: 60, w: W, h: H * 0.5 }
    applyViewOffset(cam, safe, W, H)
    const d = frameDistance(60, safe, H)
    const a = state.clock.elapsedTime * 0.25
    cam.position.set(Math.sin(a) * d * 0.35, d * 0.12, Math.cos(a) * d)
    cam.lookAt(0, 0, 0)
  })

  return root ? <primitive object={root} /> : null
}

export function GlbDebugPanel({ src }: { src: string }) {
  const { nodes, status, set } = useGlbDebug()
  const guess = (n: string) => (/hour|heure|hh/i.test(n) ? 'heures ?' : /min/i.test(n) ? 'minutes ?' : /sec/i.test(n) ? 'secondes ?' : '')
  return (
    <aside className="absolute inset-x-2 bottom-2 top-auto z-10 max-h-[46vh] overflow-y-auto rounded-2xl border border-line bg-panel p-4 backdrop-blur-xl lg:inset-x-auto lg:left-5 lg:top-5 lg:bottom-5 lg:max-h-none lg:w-[340px]">
      <h2 className="font-serif text-xl text-[#f5f0e8]">Inspecteur de modèle</h2>
      <p className="mt-1 break-all text-xs text-mute">{src}</p>
      {status === 'loading' && <p className="mt-3 text-xs text-mute">Chargement…</p>}
      {status === 'error' && <p className="mt-3 text-xs text-rose-300">Fichier introuvable ou illisible. Placez-le dans public/models/.</p>}
      {status === 'ok' && (
        <>
          <p className="mt-2 text-[11px] leading-snug text-mute">
            Survolez un nom pour le repérer. Recopiez les noms des aiguilles dans <code className="text-gold-soft">exterior.glb.hands</code> du fichier de la montre.
          </p>
          <ul className="mt-3 space-y-0.5 font-mono text-[11px]">
            {nodes.map((n) => (
              <li
                key={n.uuid}
                onMouseEnter={() => set({ highlight: n.uuid })}
                onMouseLeave={() => set({ highlight: null })}
                onClick={() => navigator.clipboard?.writeText(n.name)}
                className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-white/8"
                style={{ paddingLeft: 4 + n.depth * 12 }}
                title="Cliquer pour copier le nom"
              >
                <span className="text-[#ece8e1]">{n.name}</span>
                <span className="text-mute">{n.type}</span>
                {n.meshes > 0 && <span className="text-mute">· {n.meshes} maillage{n.meshes > 1 ? 's' : ''}</span>}
                {guess(n.name) && <span className="ml-auto text-gold">{guess(n.name)}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
      <a href="#/" className="mt-4 inline-block text-xs text-gold-soft hover:underline">
        ← Retour à la vitrine
      </a>
    </aside>
  )
}
