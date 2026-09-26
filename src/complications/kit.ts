/**
 * Boîte à outils des mécanismes de l'atelier : roues, anneaux à denture intérieure, disques
 * imprimés, leviers, ressorts, vis, rubis, flèches de liaison. Tout est construit dans le repère
 * du mécanisme (mm, XY face au spectateur, +Z vers lui) avec la bibliothèque PBR commune.
 */
import * as THREE from 'three'
import type { MaterialSet } from '../three/materials'
import { type Poly, type Pt, capsule, circle, extrude, merge, toShapes, union, difference } from '../three/geometry/shapes'
import { pinionOutline, wheelBlank, wheelOutline, crossingHoles } from '../three/geometry/gears'
import * as P from '../three/geometry/parts'
import type { MechanismPart } from './types'

export const TAU = Math.PI * 2
export const deg = (d: number) => (d * Math.PI) / 180
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
export const smooth = (x: number) => {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}
export const polar = (r: number, a: number): Pt => [r * Math.cos(a), r * Math.sin(a)]
export const wrap = (a: number) => a - TAU * Math.floor(a / TAU)

export type GearMaterial = 'gilt' | 'brass' | 'steel' | 'gold' | 'rhodium'

/** Construit et possède les géométries / matériaux d'un mécanisme (libérés par `dispose`). */
export class Builder {
  readonly root = new THREE.Group()
  readonly parts: MechanismPart[] = []
  private readonly geos: THREE.BufferGeometry[] = []
  private readonly owned: (THREE.Material | THREE.Texture)[] = []

  constructor(readonly M: MaterialSet) {}

  mesh(g: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], parent: THREE.Object3D = this.root) {
    this.geos.push(g)
    const m = new THREE.Mesh(g, mat)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  group(parent: THREE.Object3D = this.root, x = 0, y = 0, z = 0) {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    parent.add(g)
    return g
  }

  own<T extends THREE.Material | THREE.Texture>(x: T): T {
    this.owned.push(x)
    return x
  }

  /** Déclare une pièce (surbrillance depuis la fiche). */
  part(id: string, name: string, ...objects: THREE.Object3D[]) {
    const p = this.parts.find((q) => q.id === id)
    if (p) p.objects.push(...objects)
    else this.parts.push({ id, name, objects })
    for (const o of objects) o.traverse((c) => (c.userData.partId = id))
  }

  mats(kind: GearMaterial): THREE.Material[] {
    const M = this.M
    switch (kind) {
      case 'brass':
        return [M.brass, M.giltPolished]
      case 'steel':
        return [M.steelSatin, M.steelPolished]
      case 'gold':
        return [M.gold, M.gold]
      case 'rhodium':
        return [M.rhodiumMatte, M.rhodiumPolished]
      default:
        return [M.giltCircular, M.giltPolished]
    }
  }

  /** Roue dentée ajourée (profil d'horlogerie), centrée sur le groupe parent. */
  wheel(parent: THREE.Object3D, o: { teeth: number; module: number; level: [number, number]; crossings?: number; bore?: number; material?: GearMaterial }) {
    const blank = wheelBlank(o.teeth, o.module, o.crossings ?? 4, o.bore ?? 0.1)
    const g = extrude(toShapes([blank.outline], blank.holes), o.level[0], o.level[1], { bevel: 0.015, uv: 'circular' })
    return this.mesh(g, this.mats(o.material ?? 'gilt'), parent)
  }

  /** Roue pleine (sans croisillons). */
  disc(parent: THREE.Object3D, o: { teeth: number; module: number; level: [number, number]; bore?: number; material?: GearMaterial }) {
    const g = extrude(toShapes([wheelOutline(o.teeth, o.module)], [circle(0, 0, o.bore ?? 0.1, 24)]), o.level[0], o.level[1], { bevel: 0.015, uv: 'circular' })
    return this.mesh(g, this.mats(o.material ?? 'gilt'), parent)
  }

  pinion(parent: THREE.Object3D, o: { leaves: number; module: number; level: [number, number]; material?: GearMaterial }) {
    const g = extrude(toShapes([pinionOutline(o.leaves, o.module)], [circle(0, 0, 0.06, 12)]), o.level[0], o.level[1], { bevel: 0.008 })
    return this.mesh(g, this.mats(o.material ?? 'steel'), parent)
  }

  /** Axe (tige polie) de z0 à z1. */
  staff(parent: THREE.Object3D, z0: number, z1: number, r = 0.09) {
    return this.mesh(P.staffGeometry(z0, z1, r), this.M.steelPolished, parent)
  }

  /** Vis bleuie vue de face (tête à la cote z). */
  screw(parent: THREE.Object3D, x: number, y: number, z: number, r = 0.42) {
    const s = this.mesh(P.screwGeometry(r, 0.18, r * 0.2), this.M.bluedSteel, parent)
    s.position.set(x, y, z)
    s.rotation.z = (x * 7.3 + y * 3.1) % Math.PI
    return s
  }

  /** Rubis serti (dessus à la cote z). */
  jewel(parent: THREE.Object3D, x: number, y: number, z: number, r = 0.42) {
    const j = this.mesh(P.jewelGeometry(r, 0, 0.12), this.M.ruby, parent)
    j.position.set(x, y, z)
    return j
  }

  /** Plaque (platine ou pont) : contour extrudé avec anglage. */
  plate(parent: THREE.Object3D, outline: Poly[], holes: Poly[], level: [number, number], material: 'perlage' | 'cotes' | 'plain' = 'perlage') {
    const M = this.M
    const face = material === 'perlage' ? M.rhodiumPerlage : material === 'cotes' ? M.rhodiumCotes : M.rhodiumMatte
    return this.mesh(extrude(toShapes(outline, holes), level[0], level[1], { bevel: 0.08 }), [face, M.rhodiumPolished], parent)
  }

  /** Levier : chaîne de bras arrondis (largeur w) passant par les points, trou de pivot au premier. */
  lever(parent: THREE.Object3D, pts: Pt[], w: number, level: [number, number], extra: Poly[] = [], material: GearMaterial = 'steel', pivotHole = 0.12) {
    const polys: Poly[] = [circle(pts[0][0], pts[0][1], w * 0.8, 32), ...extra]
    for (let i = 0; i + 1 < pts.length; i++) polys.push(...capsule(pts[i], pts[i + 1], w))
    const body = union(polys)
    const holes = pivotHole > 0 ? [circle(pts[0][0], pts[0][1], pivotHole, 20)] : []
    return this.mesh(extrude(toShapes(body, holes), level[0], level[1], { bevel: 0.025 }), this.mats(material), parent)
  }

  /** Ressort-lame (acier bleui ou poli) suivant une polyligne. */
  spring(parent: THREE.Object3D, pts: Pt[], w: number, level: [number, number], blued = false) {
    const polys: Poly[] = []
    for (let i = 0; i + 1 < pts.length; i++) polys.push(...capsule(pts[i], pts[i + 1], w))
    return this.mesh(extrude(toShapes(union(polys)), level[0], level[1], { bevel: 0.01 }), blued ? this.M.bluedSteel : this.M.steelPolished, parent)
  }

  /** Forme libre (polygones) extrudée. */
  shape(parent: THREE.Object3D, polys: Poly[], holes: Poly[], level: [number, number], material: GearMaterial = 'steel', bevel = 0.02) {
    return this.mesh(extrude(toShapes(polys, holes), level[0], level[1], { bevel }), this.mats(material), parent)
  }

  dispose() {
    for (const g of this.geos) g.dispose()
    for (const x of this.owned) x.dispose()
  }
}

/**
 * Contour intérieur d'un anneau à denture intérieure : `teeth` dents pointant vers le centre,
 * pointes au rayon rTip, fonds au rayon rRoot. Dent n°0 centrée sur l'angle 0.
 */
export function internalTeeth(teeth: number, rTip: number, rRoot: number, tipShare = 0.22, n = 4): Poly {
  const pitch = TAU / teeth
  const pts: Pt[] = []
  for (let k = 0; k < teeth; k++) {
    const a = k * pitch
    const half = (tipShare * pitch) / 2
    // flanc montant, plateau de pointe, flanc descendant, fond
    pts.push(polar(rRoot, a - pitch * 0.32))
    pts.push(polar(rTip, a - half))
    pts.push(polar(rTip, a + half))
    pts.push(polar(rRoot, a + pitch * 0.32))
    for (let i = 1; i < n; i++) pts.push(polar(rRoot, a + pitch * 0.32 + ((pitch * 0.36) * i) / n))
  }
  return pts
}

/** Étoile (dents triangulaires) : `teeth` pointes au rayon rOut, creux au rayon rIn. */
export function starOutline(teeth: number, rOut: number, rIn: number, phase = 0, tipW = 0.18): Poly {
  const pitch = TAU / teeth
  const pts: Pt[] = []
  for (let k = 0; k < teeth; k++) {
    const a = phase + k * pitch
    const w = (tipW / rOut) / 2
    pts.push(polar(rIn, a - pitch / 2))
    pts.push(polar(rOut, a - w))
    pts.push(polar(rOut, a + w))
  }
  return pts
}

/** Cœur de remise à zéro (cardioïde) : le creux regarde vers −Y (angle −90°) à l'angle 0. */
export function heartOutline(r: number, n = 96): Poly {
  // rayon croissant linéairement de r0 (creux) à r1 (pointe opposée) : le marteau ramène toujours
  // le cœur vers son creux par le plus court chemin
  const r0 = r * 0.42
  const r1 = r
  const pts: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = -Math.PI + (i / n) * TAU // -π..π, creux en -π/2 après rotation
    const u = Math.abs(a) / Math.PI // 0 au creux, 1 à l'opposé
    const rr = r0 + (r1 - r0) * u
    const b = a - Math.PI / 2
    pts.push([rr * Math.cos(b), rr * Math.sin(b)])
  }
  return pts
}

/** Limaçon (came en spirale à marches) : `steps` marches du rayon r0 au rayon r1. */
export function snailOutline(steps: number, r0: number, r1: number, n = 12): Poly {
  const pitch = TAU / steps
  const pts: Pt[] = []
  for (let k = 0; k < steps; k++) {
    const r = r0 + ((r1 - r0) * k) / (steps - 1)
    for (let i = 0; i <= n; i++) pts.push(polar(r, k * pitch + (pitch * i) / n))
  }
  return pts
}

/**
 * Décalage angulaire d'une roue menée pour que ses dents s'imbriquent avec la menante (même
 * condition que le compilateur : f_a + f_b = ½ sur la ligne des centres). `beta` : angle de la
 * ligne des centres, de la menante vers la menée.
 */
export function meshOffset(srcOffset: number, srcTeeth: number, dstTeeth: number, beta: number) {
  const pa = TAU / srcTeeth
  const pb = TAU / dstTeeth
  const fa = ((((beta - srcOffset) / pa) % 1) + 1) % 1
  const fb = (((0.5 - fa) % 1) + 1) % 1
  return beta + Math.PI - fb * pb
}

/** Texture de disque ou d'anneau imprimé (plan XY : u = x / 2R + ½, v = y / 2R + ½). */
export function printedTexture(R: number, draw: (g: CanvasRenderingContext2D, k: number) => void, px = 2048) {
  const c = document.createElement('canvas')
  c.width = c.height = px
  const g = c.getContext('2d')!
  const k = px / (2 * R)
  const paint = () => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, px, px)
    // repère centré, Y vers le haut (comme le mécanisme)
    g.setTransform(k, 0, 0, -k, px / 2, px / 2)
    draw(g, k)
  }
  paint()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (typeof document !== 'undefined' && document.fonts) void document.fonts.ready.then(() => {
    paint()
    t.needsUpdate = true
  })
  return t
}

/** Écrit un texte centré en (x, y), tourné de `angle` (rad), lisible (repère Y vers le haut). */
export function textAt(g: CanvasRenderingContext2D, s: string, x: number, y: number, angle: number, size: number, font = 'Inter', weight = 500) {
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  g.scale(1, -1)
  g.font = `${weight} ${size}px "${font}", Helvetica, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(s, 0, 0)
  g.restore()
}

/** Anneau plat (UV planaires) au rayon [r0, r1], à la cote z. */
export function flatRing(r0: number, r1: number, z: number, segments = 256) {
  const g = new THREE.RingGeometry(r0, r1, segments, 1)
  // UV planaires sur le rayon extérieur (RingGeometry le fait déjà) ; on les recale sur R = r1
  g.translate(0, 0, z)
  return g
}

/** Disque plat (UV planaires) de rayon r, à la cote z. */
export function flatDisc(r: number, z: number, segments = 128) {
  const g = new THREE.CircleGeometry(r, segments)
  g.translate(0, 0, z)
  return g
}

/** Matériau d'impression (disques de date, de jours, de lune) : laque mate + texture. */
export function printMaterial(map: THREE.Texture, opts: { roughness?: number; clearcoat?: number } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: opts.roughness ?? 0.42, metalness: 0, clearcoat: opts.clearcoat ?? 0.3, clearcoatRoughness: 0.2 })
  m.polygonOffset = true
  m.polygonOffsetFactor = -2
  m.polygonOffsetUnits = -4
  return m
}

// ---------------------------------------------------------------- flèche de liaison
const arrowVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const arrowFrag = /* glsl */ `
  uniform vec3 color; uniform float time; uniform float len; uniform float opacity;
  varying vec2 vUv;
  void main() {
    float d = fract(vUv.x * len / 1.0 - time * 0.9);
    float dash = smoothstep(0.0, 0.1, d) * (1.0 - smoothstep(0.5, 0.62, d));
    gl_FragColor = vec4(mix(color, vec3(1.0), 0.15 + 0.35 * dash), opacity * (0.45 + 0.55 * dash));
  }`

/** Flèche animée (d'où vient l'énergie), toujours au premier plan. */
export function flowArrow(b: Builder, pts: [number, number, number][], color = '#e8a33d', radius = 0.12) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal')
  const length = curve.getLength()
  const mat = b.own(
    new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, len: { value: length }, opacity: { value: 1 } },
      vertexShader: arrowVert,
      fragmentShader: arrowFrag,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  )
  const tube = b.mesh(new THREE.TubeGeometry(curve, Math.max(24, Math.round(length * 10)), radius, 10, false), mat)
  tube.castShadow = tube.receiveShadow = false
  const headMat = b.own(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.3), transparent: true, depthTest: false, depthWrite: false }))
  const head = b.mesh(new THREE.ConeGeometry(radius * 2.6, radius * 6, 18).rotateX(Math.PI / 2), headMat)
  head.castShadow = head.receiveShadow = false
  head.position.copy(curve.getPointAt(0.92))
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(0.92).normalize())
  tube.renderOrder = head.renderOrder = 30
  const group = new THREE.Group()
  group.add(tube, head)
  b.root.add(group)
  return {
    group,
    update(t: number) {
      mat.uniforms.time.value = t
    },
  }
}

export { union, difference, capsule, circle, crossingHoles, merge }
