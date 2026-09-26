/**
 * Flèches animées de la chaîne de transmission : un tube par liaison, dont les
 * tirets avancent dans le sens de l'énergie, colorés selon le sous-ensemble.
 * Toujours dessinées par-dessus la géométrie (comme un calque pédagogique).
 */
import * as THREE from 'three'
import type { CompiledMovement } from '../engine/compile'
import type { Chain, FlowEdge } from '../engine/flow'
import { type Subassembly, withBalance } from '../engine/types'
import { SUB_COLOR } from '../engine/subassemblies'

type V3 = [number, number, number]

export interface FlowArrows {
  group: THREE.Group
  /** Recalcule les tracés (après une vue éclatée). */
  rebuild(offsetOf: (partId: string) => number): void
  setHighlight(chainId: string | null, partVisible?: (id: string) => boolean): void
  update(time: number): void
  dispose(): void
}

const vert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const frag = /* glsl */ `
  uniform vec3 color;
  uniform float time;
  uniform float len;
  uniform float opacity;
  varying vec2 vUv;
  void main() {
    float d = fract(vUv.x * len / 1.2 - time * 0.8);
    float dash = smoothstep(0.0, 0.1, d) * (1.0 - smoothstep(0.5, 0.62, d));
    gl_FragColor = vec4(mix(color, vec3(1.0), 0.15 + 0.35 * dash), opacity * (0.45 + 0.55 * dash));
  }`

export function buildFlowArrows(
  cm: CompiledMovement,
  flow: FlowEdge[],
  chains: Chain[],
  subOf: (partId: string) => Subassembly,
): FlowArrows {
  const group = new THREE.Group()
  group.renderOrder = 20
  const time = { value: 0 }
  const def = cm.def
  const reg = def.regulator
  const { E, P, B, gamma } = cm.frame
  const rot = (x: number, y: number): [number, number] => [Math.cos(gamma) * x - Math.sin(gamma) * y, Math.sin(gamma) * x + Math.cos(gamma) * y]
  const lift = 0.18

  const compOf = (key: string) => {
    const [a, c] = key.split('.')
    return cm.byId.get(a)!.components.find((x) => x.def.id === c)!
  }
  const midLevel = (lv: readonly [number, number]) => (lv[0] + lv[1]) / 2
  const arborLevel = (id: string) => {
    const a = cm.byId.get(id)!
    const lv = a.components.map((c) => midLevel(c.def.kind === 'barrel' ? c.def.drumLevel : c.def.level))
    return lv.reduce((s, v) => s + v, 0) / lv.length
  }
  const pointOf = (id: string, role: 'out' | 'in'): V3 => {
    const a = cm.byId.get(id)
    if (a) return [a.pos[0], a.pos[1], arborLevel(id) + lift]
    if (withBalance(reg)) {
      switch (id) {
        case 'ancre':
          return [P[0], P[1], midLevel(reg.level.escape) + lift]
        case 'balancier':
          return [B[0], B[1], (role === 'in' ? midLevel(reg.level.roller) : midLevel(reg.level.balance)) + lift]
        case 'spiral': {
          const [x, y] = rot(1.4, 0)
          return [B[0] + x, B[1] + y, reg.level.balance[1] + 0.2]
        }
      }
    } else {
      // régulateurs électroniques : bobines, circuit, quartz, pile
      const z = reg.level[0]
      switch (id) {
        case 'bobines': {
          const c = reg.type === 'spring-drive' ? reg.coils : []
          const cx = c.reduce((s2, q) => s2 + q[0], 0) / Math.max(1, c.length)
          const cy = c.reduce((s2, q) => s2 + q[1], 0) / Math.max(1, c.length)
          return [cx, cy, midLevel(reg.level) + lift]
        }
        case 'bobine':
          return reg.type === 'quartz' ? [reg.coilAt[0], reg.coilAt[1], z + 0.7 + lift] : [0, 0, 0]
        case 'circuit':
          return [reg.chipAt[0], reg.chipAt[1], z + 0.45 + lift]
        case 'quartz':
          return [reg.quartzAt[0], reg.quartzAt[1], z + 0.6 + lift]
        case 'pile':
          return reg.type === 'quartz' ? [reg.batteryAt[0], reg.batteryAt[1], midLevel(reg.level) + lift] : [0, 0, 0]
      }
    }
    switch (id) {
      case 'aiguilles':
        return [0.9, 0.9, def.hands.minutes.level - 0.25]
      case 'tige':
        return [def.winding.windingPinionX + 1.5, 0, def.winding.stem.level + 0.5]
    }
    return [0, 0, 0]
  }

  const pathFor = (e: FlowEdge): V3[] => {
    if (e.kind === 'engrenage' && e.link) {
      const l = cm.links.find((x) => x.id === e.link)!
      const [ka, kb] = l.a.split('.')[0] === e.from ? [l.a, l.b] : [l.b, l.a]
      const ca = compOf(ka)
      const cb = compOf(kb)
      const A = cm.byId.get(e.from)!.pos
      const Bp = cm.byId.get(e.to)!.pos
      const ra = (ca.module * ca.teeth) / 2
      const rb = (cb.module * cb.teeth) / 2
      const t = ra / (ra + rb)
      const za = midLevel(ca.def.level) + lift
      const zb = midLevel(cb.def.level) + lift
      const cx = A[0] + (Bp[0] - A[0]) * t
      const cy = A[1] + (Bp[1] - A[1]) * t
      return [
        [A[0], A[1], za],
        [cx, cy, (za + zb) / 2],
        [Bp[0], Bp[1], zb],
      ]
    }
    if (e.kind === 'échappement' && withBalance(reg)) {
      const z = midLevel(reg.level.escape) + lift
      // point de passage : la palette de repos (ancre suisse : palette d'entrée)
      let w: [number, number]
      if (cm.lever) {
        const stone = cm.lever.geometry.entryStone
        w = rot((stone[0][0] + stone[1][0]) / 2, (stone[0][1] + stone[1][1]) / 2)
        w = [E[0] + w[0], E[1] + w[1]]
      } else {
        const s2 = cm.coaxial!.geometry.lockPlus
        const [lx, ly] = rot(s2.reduce((a2, q) => a2 + q[0], 0) / s2.length, s2.reduce((a2, q) => a2 + q[1], 0) / s2.length)
        w = [P[0] + lx, P[1] + ly]
      }
      return [
        [E[0], E[1], z],
        [w[0], w[1], z],
        [P[0], P[1], z],
      ]
    }
    if (e.kind === 'impulsion' && withBalance(reg)) {
      if (e.from !== 'ancre') {
        // co-axial : la grande roue pousse directement la pierre du plateau
        const z = midLevel(reg.level.escape) + lift
        const d = Math.hypot(B[0] - E[0], B[1] - E[1])
        const R = reg.escapeRadius
        return [
          [E[0], E[1], z],
          [E[0] + ((B[0] - E[0]) * R) / d, E[1] + ((B[1] - E[1]) * R) / d, z],
          [B[0], B[1], z],
        ]
      }
      const g = cm.lever?.geometry ?? cm.coaxial!.geometry
      const d = Math.hypot(B[0] - P[0], B[1] - P[1])
      const f = (g.leverLength - g.pinRadius) / d
      const z = midLevel(reg.level.roller) + lift
      return [
        [P[0], P[1], z],
        [P[0] + (B[0] - P[0]) * f, P[1] + (B[1] - P[1]) * f, z],
        [B[0], B[1], z],
      ]
    }
    const a = pointOf(e.from, 'out')
    const b = pointOf(e.to, 'in')
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05) {
      // liaison coaxiale (friction, sens unique, ressort) : flèche verticale à côté de l'axe
      const o = 0.75
      return [
        [a[0] + o, a[1], a[2]],
        [a[0] + o * 1.25, a[1], (a[2] + b[2]) / 2],
        [b[0] + o, b[1], b[2]],
      ]
    }
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(a[2], b[2]) + 0.4]
    return [a, mid, b]
  }

  // liaisons à dessiner : couples consécutifs des chaînes
  const pairs = new Map<string, { edge: FlowEdge; chains: Set<string> }>()
  for (const ch of chains)
    for (let i = 0; i < ch.path.length - 1; i++) {
      const e = flow.find((f) => f.from === ch.path[i] && f.to === ch.path[i + 1])
      if (!e) continue
      const k = `${e.from}>${e.to}`
      const p = pairs.get(k) ?? { edge: e, chains: new Set<string>() }
      p.chains.add(ch.id)
      pairs.set(k, p)
    }

  const items: { mesh: THREE.Mesh; head: THREE.Mesh; mat: THREE.ShaderMaterial; chains: Set<string>; edge: FlowEdge }[] = []
  const headGeo = new THREE.ConeGeometry(0.34, 0.8, 18)
  headGeo.rotateX(Math.PI / 2) // pointe vers +Z

  for (const { edge, chains: cs } of pairs.values()) {
    const color = new THREE.Color(SUB_COLOR[subOf(edge.from)])
    const mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: color }, time, len: { value: 1 }, opacity: { value: 1 } },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat)
    const headMat = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.4), transparent: true, depthTest: false, depthWrite: false })
    const head = new THREE.Mesh(headGeo, headMat)
    mesh.renderOrder = head.renderOrder = 20
    group.add(mesh, head)
    items.push({ mesh, head, mat, chains: cs, edge })
  }

  const rebuild = (offsetOf: (id: string) => number) => {
    for (const it of items) {
      const pts = pathFor(it.edge)
      const oa = offsetOf(it.edge.from)
      const ob = offsetOf(it.edge.to)
      const n = pts.length - 1
      const v = pts.map((p, i) => new THREE.Vector3(p[0], p[1], p[2] + oa + ((ob - oa) * i) / n))
      const curve = new THREE.CatmullRomCurve3(v, false, 'centripetal')
      const length = curve.getLength()
      it.mesh.geometry.dispose()
      it.mesh.geometry = new THREE.TubeGeometry(curve, Math.max(16, Math.round(length * 10)), 0.14, 10, false)
      it.mat.uniforms.len.value = length
      const tHead = 0.86
      it.head.position.copy(curve.getPointAt(tHead))
      // orientation en repère local (le parent a une échelle négative : pas de lookAt en monde)
      it.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(tHead).normalize())
    }
  }
  rebuild(() => 0)

  return {
    group,
    rebuild,
    setHighlight(id, partVisible = () => true) {
      for (const it of items) {
        const shown = partVisible(it.edge.from) && partVisible(it.edge.to)
        it.mesh.visible = it.head.visible = shown
        const on = !id || it.chains.has(id)
        it.mat.uniforms.opacity.value = on ? 1 : 0.12
        ;(it.head.material as THREE.MeshBasicMaterial).opacity = on ? 1 : 0.12
      }
    },
    update(t) {
      time.value = t
    },
    dispose() {
      for (const it of items) {
        it.mesh.geometry.dispose()
        it.mat.dispose()
        ;(it.head.material as THREE.Material).dispose()
      }
      headGeo.dispose()
    },
  }
}
