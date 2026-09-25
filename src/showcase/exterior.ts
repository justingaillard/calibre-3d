/**
 * Habillage procédural d'une montre (boîte, lunette, glace, cadran, aiguilles,
 * couronne, fond, bracelet) posé sur un coussin de présentation.
 *
 * Repère « tête » : XY = plan du cadran (+Y = 12 h, +X = 3 h), +Z vers
 * l'observateur, origine au centre de la boîte. Aucun logo, aucun design copié :
 * seules les familles (plongée, habillée rectangulaire…) sont évoquées.
 */
import * as THREE from 'three'
import type { CatalogEntry, ExteriorDef } from '../engine/types'
import { type Poly, type Pt, circle, difference, extrude, lathe, merge, offset, open, simplify, toShapes, union } from '../three/geometry/shapes'
import { dauphineHand } from '../three/geometry/parts'
import { getMaterials } from '../three/materials'
import { X } from './exteriorMaterials'

export type FadeGroup = 'strap' | 'caseback' | 'case' | 'dial'

export interface ExteriorModel {
  group: THREE.Group
  /** Tête de montre (sans bracelet ni coussin) : c'est elle qui se retourne à la transition. */
  head: THREE.Group
  /** Emplacement du mouvement : position z et échelle (s, s, −s), comme dans le visualiseur. */
  movementSlot: THREE.Group
  slotZ: number
  scale: number
  update(date: Date): void
  setFade(g: FadeGroup, o: number): void
  dims: { width: number; height: number; zBack: number; zTop: number }
  dispose(): void
}

const TAU = Math.PI * 2

function roundedRect(w: number, h: number, r: number): Poly {
  const pts: Pt[] = []
  const n = 10
  const corners: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, (3 * Math.PI) / 2],
  ]
  for (const [cx, cy, a0] of corners) for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(a0 + (i / n) * (Math.PI / 2)), cy + r * Math.sin(a0 + (i / n) * (Math.PI / 2))])
  return pts
}

/** Permutation (x,y,z) → (z,x,y) : une forme tracée en (Y,Z) puis extrudée le long de X. */
const toSideways = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)

export function buildExterior(entry: CatalogEntry): ExteriorModel {
  const ex = entry.exterior as ExteriorDef
  const c = ex.case
  const T = c.thickness
  const zBack = -0.45 * T
  const zTop = 0.55 * T
  const dialZ = 0.2 * T
  const hasBezel = ex.bezel.kind !== 'none'
  const caseTop = zTop - (ex.bezel.kind === 'diver' || ex.bezel.kind === 'tachymeter' ? 1.9 : hasBezel ? 1.1 : 0.9)
  const round = c.shape === 'round'
  const W = c.width
  const H = round ? c.width : (c.height ?? c.width)
  const R = W / 2
  const lugLen = round ? 8.5 : c.shape === 'rect' ? 5 : 4

  const group = new THREE.Group()
  const head = new THREE.Group()
  group.add(head)
  const fade: Record<FadeGroup, THREE.Mesh[]> = { strap: [], caseback: [], case: [], dial: [] }
  const disposables: THREE.BufferGeometry[] = []
  const matClones = new Map<THREE.Material, THREE.Material>()
  /** Chaque montre a ses propres matériaux (pour pouvoir les fondre séparément). */
  const own = (m: THREE.Material) => {
    let k = matClones.get(m)
    if (!k) {
      k = m.clone()
      k.userData.baseOpacity = m.opacity
      k.userData.baseTransparent = m.transparent
      matClones.set(m, k)
    }
    return k
  }
  /** Enregistre un maillage (simple ou instancié) : matériaux propres, ombres, groupe de fondu. */
  const reg = (mesh: THREE.Mesh, fg: FadeGroup) => {
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material)
    mesh.castShadow = mesh.receiveShadow = true
    disposables.push(mesh.geometry)
    fade[fg].push(mesh)
    return mesh
  }
  const add = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], fg: FadeGroup, parent: THREE.Object3D = head) => {
    const mesh = new THREE.Mesh(g, m)
    parent.add(mesh)
    return reg(mesh, fg)
  }
  const metalPol = X.polished(c.metal)
  const metalBru = X.brushed(c.metal, 0.08)
  const metalBruLathe = X.brushed(c.metal, 1)

  // ------------------------------------------------------------------ boîte
  let crystalShape: Poly
  let dialShape: Poly
  let backShape: Poly | null = null
  if (round) {
    const Ri = R - 2.6
    add(
      lathe(
        [
          [Ri, zBack + 1.3],
          [R - 1.0, zBack + 1.3],
          [R - 0.3, zBack + 1.9],
          [R, zBack + 2.7],
          [R, caseTop - 1.0],
          [R - 0.35, caseTop - 0.3],
          [R - 1.3, caseTop],
          [Ri, caseTop],
          [Ri, zBack + 1.3],
        ],
        128,
      ),
      metalBruLathe,
      'case',
    )
    // cornes : profil latéral (Y,Z) extrudé le long de X
    const lugT = 2.4
    const y0 = R - 2
    const y1 = R + lugLen
    const top: Pt[] = []
    const bot: Pt[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const y = y0 + (y1 - y0) * t
      top.push([y, caseTop - 0.7 - 3.2 * t * t])
      bot.push([y, zBack + 2.6 + (caseTop - 0.7 - 3.2 - 2.7 - (zBack + 2.6)) * t ** 1.6])
    }
    const lugPoly = [...top, ...bot.reverse()]
    const lugGeo = extrude(toShapes([simplify(lugPoly, 0.01, 0.05)]), -lugT / 2, lugT / 2, { bevel: 0.55 })
    lugGeo.applyMatrix4(toSideways)
    for (const sy of [1, -1])
      for (const sx of [1, -1]) {
        const g = lugGeo.clone()
        g.translate(sx * (c.lugWidth / 2 + lugT / 2), 0, 0)
        if (sy < 0) g.rotateZ(Math.PI)
        add(g, [metalPol, metalBru], 'case')
      }
    disposables.push(lugGeo)
    crystalShape = circle(0, 0, hasBezel && ex.bezel.kind !== 'plain' ? R - 4.1 : R - 1.6, 128)
    dialShape = circle(0, 0, R - 2.3, 160)
  } else {
    const r = Math.min(W, H) * (c.shape === 'rect' ? 0.1 : 0.16)
    // brancards : les flancs se prolongent en cornes
    const bars: Poly[] = []
    const inner = c.lugWidth / 2 + 0.2
    for (const s of [1, -1]) bars.push(roundedRect(W / 2 - inner, H + 2 * lugLen, 1.2).map(([x, y]) => [x + s * (inner + (W / 2 - inner) / 2), y] as Pt))
    const outline = open(union([roundedRect(W, H, r), ...bars]), 0.6).map((p) => simplify(p, 0.004, 0.04))
    add(extrude(toShapes(outline), zBack + 1.1, caseTop, { bevel: 1.1 }), [metalPol, metalPol], 'case')
    crystalShape = roundedRect(W - 3.4, H - 3.8, Math.max(0.8, r - 1.2))
    dialShape = roundedRect(W - 3.8, H - 4.2, Math.max(0.6, r - 1.4))
    backShape = roundedRect(W - 1.6, H - 1.6, Math.max(1, r - 0.4))
  }

  // ------------------------------------------------------------------ lunette
  if (round && ex.bezel.kind !== 'none') {
    if (ex.bezel.kind === 'plain') {
      add(
        lathe(
          [
            [R - 1.6, caseTop],
            [R - 0.1, caseTop],
            [R - 0.25, caseTop + 0.45],
            [R - 1.0, zTop - 0.25],
            [R - 1.6, zTop - 0.3],
            [R - 1.6, caseTop],
          ],
          128,
        ),
        metalPol,
        'case',
      )
    } else {
      // lunette tournante : bord « pièce de monnaie » + insert gravé
      const notched: Pt[] = []
      const nN = 120
      for (let i = 0; i < nN * 4; i++) {
        const a = (i / (nN * 4)) * TAU
        const k = i % 4
        notched.push([(R + (k === 1 || k === 2 ? 0.28 : 0.02)) * Math.cos(a), (R + (k === 1 || k === 2 ? 0.28 : 0.02)) * Math.sin(a)])
      }
      add(extrude(toShapes([notched], [circle(0, 0, R - 1.1, 128)]), caseTop, zTop - 0.35, { bevel: 0.12 }), [metalBru, metalPol], 'case')
      const insertMat =
        ex.bezel.kind === 'diver' ? X.ceramic(ex.bezel.color ?? '#0b0c0e') : X.anodized(ex.bezel.color ?? '#0c0d10')
      add(extrude(toShapes([circle(0, 0, R - 1.05, 128)], [circle(0, 0, R - 4.1, 128)]), zTop - 0.55, zTop - 0.25, { bevel: 0.05, uv: 'circular', uvRadius: R }), [insertMat, metalPol], 'case')
      const print = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), own(X.ink('#d9dce0')))
      ;(print.material as THREE.MeshStandardMaterial).alphaMap = bezelPrint(R, ex.bezel.kind)
      ;(print.material as THREE.MeshStandardMaterial).color = new THREE.Color('#e3e6ea')
      print.position.z = zTop - 0.245
      head.add(print)
      fade.case.push(print)
      disposables.push(print.geometry)
      if (ex.bezel.kind === 'diver') {
        const pip = add(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 24).rotateX(Math.PI / 2), X.lume(), 'case')
        pip.position.set(0, R - 2.55, zTop - 0.2)
      }
    }
  }

  // ------------------------------------------------------------------ glace saphir
  if (round) {
    const Rc = (crystalShape as Pt[]).reduce((m, p) => Math.max(m, Math.hypot(p[0], p[1])), 0)
    add(
      lathe(
        [
          [0.001, zTop - 1.3],
          [Rc, zTop - 1.3],
          [Rc, zTop - 0.35],
          [Rc - 0.35, zTop - 0.03],
          [0.001, zTop],
        ],
        96,
      ),
      X.sapphire(),
      'case',
    )
  } else add(extrude(toShapes([crystalShape]), zTop - 1.2, zTop, { bevel: 0.35 }), X.sapphire(), 'case')

  // ------------------------------------------------------------------ couronne, poussoirs, protège-couronne
  const crownX = round ? R : W / 2
  const crownGeo =
    ex.crown === 'onion'
      ? lathe(
          [
            [0.001, 0],
            [0.7, 0],
            [0.7, 0.6],
            [1.9, 1.2],
            [2.2, 2.2],
            [1.6, 3.4],
            [0.6, 3.8],
            [0.001, 3.85],
          ],
          40,
        )
      : fluted(round ? (c.crownGuards ? 3.4 : 2.8) : 2.2, 3.2)
  crownGeo.rotateY(Math.PI / 2)
  crownGeo.translate(crownX - 0.4, 0, (caseTop + zBack + 2.7) / 2)
  add(crownGeo, metalPol, 'case')
  if (c.crownGuards) {
    for (const s of [1, -1]) {
      const g = extrude(toShapes([roundedRect(3.6, 1.8, 0.8)]), -1.6, 1.6, { bevel: 0.5 })
      g.rotateY(Math.PI / 2)
      g.translate(R + 0.6, s * 3.9, (caseTop + zBack + 2.7) / 2)
      add(g, metalPol, 'case')
    }
  }
  if (c.pushers) {
    for (const a of [0.7, -0.7]) {
      const g = new THREE.CylinderGeometry(1.25, 1.25, 3.2, 28)
      g.rotateZ(-Math.PI / 2)
      g.translate(R + 1.4, 0, 0)
      g.rotateZ(a)
      g.translate(0, 0, (caseTop + zBack + 2.7) / 2)
      add(g, metalPol, 'case')
    }
  }

  // ------------------------------------------------------------------ fond de boîte
  const back = round
    ? lathe(
        [
          [0.001, zBack - 0.25],
          [R - 3.5, zBack - 0.1],
          [R - 1.4, zBack + 0.4],
          [R - 1.0, zBack + 1.35],
          [0.001, zBack + 1.35],
        ],
        128,
      )
    : extrude(toShapes([backShape!]), zBack, zBack + 1.2, { bevel: 0.4 })
  add(back, round ? metalBruLathe : metalBru, 'caseback')

  // ------------------------------------------------------------------ cadran
  const M = getMaterials('high')
  const d = ex.dial
  const dialRadius = round ? R - 2.3 : Math.max(W, H) / 2
  let dialPoly: Poly[] = [dialShape]
  const datePos = d.date ? dateSpot(d.date.at, round ? R - 2.3 : Math.min(W, H) / 2 - 2) : null
  if (datePos) dialPoly = difference(dialPoly, [roundedRect(2.6, 2.1, 0.3).map(([x, y]) => [x + datePos[0], y + datePos[1]] as Pt)])
  const dialMat = d.finish === 'sunburst' ? (() => {
    const m = M.dialSunburst.clone()
    m.color = new THREE.Color(d.color)
    return m
  })() : X.dial(d)
  add(extrude(toShapes(dialPoly, [circle(0, 0, 0.5, 24)]), dialZ - 0.4, dialZ, { bevel: 0.04, uv: 'circular', uvRadius: dialRadius }), [dialMat, metalPol], 'dial')
  const dark = new THREE.Color(d.color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.4
  const inkColor = dark ? '#eceff2' : '#16181c'
  const printMesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * dialRadius, 2 * dialRadius), own(X.ink(inkColor)))
  ;(printMesh.material as THREE.MeshStandardMaterial).alphaMap = dialPrint(ex, dialRadius, round, W, H)
  printMesh.position.z = dialZ + 0.004
  head.add(printMesh)
  fade.dial.push(printMesh)
  disposables.push(printMesh.geometry)

  // index appliqués
  const idxGeos: THREE.BufferGeometry[] = []
  const lumeGeos: THREE.BufferGeometry[] = []
  const rIdx = round ? R - 4.6 : 0
  if (round && (d.indices === 'diver' || d.indices === 'baton')) {
    for (let h = 0; h < 12; h++) {
      const a = Math.PI / 2 - (h * TAU) / 12
      if (datePos && h === d.date!.at % 12) continue
      if (d.subdials?.some((sd) => sd.at % 12 === h)) continue
      let shape: Poly
      if (d.indices === 'diver') {
        if (h === 0) shape = [[0, -2.2], [1.7, 1.2], [-1.7, 1.2]]
        else if (h === 6 || h === 9 || h === 3) shape = roundedRect(1.45, 4.4, 0.3)
        else shape = circle(0, 0, 1.35, 32)
      } else shape = roundedRect(0.9, h === 0 ? 4.2 : 3.6, 0.1)
      const rr = rIdx - (d.indices === 'diver' && h !== 0 && ![3, 6, 9].includes(h) ? 0.6 : 0.9)
      const place = (p: Poly) => p.map(([x, y]) => {
        const rx = x * Math.cos(a - Math.PI / 2) - y * Math.sin(a - Math.PI / 2)
        const ry = x * Math.sin(a - Math.PI / 2) + y * Math.cos(a - Math.PI / 2)
        return [rx + rr * Math.cos(a), ry + rr * Math.sin(a)] as Pt
      })
      const copies = d.indices === 'baton' && h === 0 ? [-0.75, 0.75] : [0]
      for (const dx of copies) {
        const s = place(shape.map(([x, y]) => [x + dx, y] as Pt))
        const surround = d.lume ? offset([s], 0.22) : [s]
        idxGeos.push(extrude(toShapes(surround), dialZ, dialZ + 0.32, { bevel: 0.08 }))
        if (d.lume) lumeGeos.push(extrude(toShapes([s]), dialZ + 0.3, dialZ + 0.36, {}))
      }
    }
  }
  if (idxGeos.length) add(merge(idxGeos), X.polished('steel'), 'dial')
  if (lumeGeos.length) add(merge(lumeGeos), X.lume(), 'dial')

  // guichet de date + disque + loupe
  let dateTex: THREE.CanvasTexture | null = null
  if (datePos) {
    dateTex = dateTexture(new Date().getDate(), dark && !d.date!.magnifier ? '#111' : '#fff', dark && !d.date!.magnifier ? '#eee' : '#111')
    const disc = add(new THREE.PlaneGeometry(2.6, 2.1), new THREE.MeshStandardMaterial({ map: dateTex, roughness: 0.6 }), 'dial')
    disc.position.set(datePos[0], datePos[1], dialZ - 0.45)
    const frame = difference([roundedRect(3.1, 2.6, 0.4)], [roundedRect(2.6, 2.1, 0.3)]).map((p) => p.map(([x, y]) => [x + datePos[0], y + datePos[1]] as Pt))
    add(extrude(toShapes(frame), dialZ, dialZ + 0.2, { bevel: 0.05 }), X.polished('steel'), 'dial')
    if (d.date!.magnifier) {
      // loupe : lentille sur la glace ; la date agrandie est simulée dessous
      const lens = add(lathe([[0.001, 0], [3.3, 0], [3.1, 0.35], [2.2, 0.75], [0.001, 0.9]], 48), X.sapphire(), 'case')
      lens.position.set(datePos[0], datePos[1], zTop)
      const big = add(new THREE.CircleGeometry(2.9, 48), new THREE.MeshStandardMaterial({ map: dateTexture(new Date().getDate(), '#fff', '#111', true), roughness: 0.5 }), 'dial')
      big.position.set(datePos[0], datePos[1], dialZ + 0.05)
    }
  }

  // compteurs
  const subHands: THREE.Mesh[] = []
  for (const sd of d.subdials ?? []) {
    const p = subdialSpot(sd.at, dialRadius)
    const rs = dialRadius * 0.26
    const m = sd.color ? X.dial({ ...d, color: sd.color, finish: 'matte' }) : dialMat
    const disc = add(extrude(toShapes([circle(0, 0, rs, 64)]), dialZ - 0.12, dialZ + 0.01, { bevel: 0.03, uv: 'circular', uvRadius: rs }), [m, metalPol], 'dial')
    disc.position.set(p[0], p[1], 0)
    const hand = add(extrude(toShapes([[[-0.12, -0.8], [0.12, -0.8], [0.05, rs * 0.9], [-0.05, rs * 0.9]]]), dialZ + 0.05, dialZ + 0.12, {}), X.polished('steel'), 'dial')
    hand.position.set(p[0], p[1], 0)
    subHands.push(hand)
  }

  // réserve de marche
  let prHand: THREE.Mesh | null = null
  if (d.powerReserve) {
    prHand = add(extrude(toShapes([[[-0.1, -0.5], [0.1, -0.5], [0.04, 3.6], [-0.04, 3.6]]]), dialZ + 0.05, dialZ + 0.12, {}), X.polished('steel'), 'dial')
    prHand.position.set(-dialRadius * 0.42, -dialRadius * 0.2, 0)
  }

  // ------------------------------------------------------------------ aiguilles
  const handMat = ex.hands.color === 'blued' ? M.bluedSteel : ex.hands.color === 'gold' ? X.polished('yellow-gold') : X.polished('steel')
  const reach = round ? R - 3.2 : Math.min(W, H) / 2 - 2.5
  const makeHand = (len: number, width: number, z: number, isHour: boolean) => {
    const g = new THREE.Group()
    head.add(g)
    const style = ex.hands.style
    if (style === 'dauphine') {
      const geo = dauphineHand(len, 0, width)
      const m = add(geo, handMat, 'dial', g)
      m.scale.z = -1
      m.position.z = z
    } else {
      const shape: Poly =
        style === 'sword'
          ? [[-width * 0.25, -len * 0.14], [width * 0.25, -len * 0.14], [width, len * 0.34], [0, len], [-width, len * 0.34]]
          : style === 'leaf'
            ? [[-width * 0.2, -len * 0.1], [width * 0.2, -len * 0.1], [width, len * 0.45], [0, len], [-width, len * 0.45]]
            : [[-width * 0.5, -len * 0.12], [width * 0.5, -len * 0.12], [width * 0.5, len], [-width * 0.5, len]]
      add(extrude(toShapes([shape]), z - 0.12, z, { bevel: 0.03 }), handMat, 'dial', g)
      if (ex.hands.lume) {
        const inner = offset([shape], -Math.min(0.28, width * 0.3)).filter((p) => p.length > 2)
        if (inner.length) add(extrude(toShapes(inner), z, z + 0.04, {}), X.lume(), 'dial', g)
      }
    }
    const hub = add(new THREE.CylinderGeometry(isHour ? 0.9 : 0.65, isHour ? 0.9 : 0.65, 0.14, 24).rotateX(Math.PI / 2), handMat, 'dial', g)
    hub.position.z = z - 0.05
    return g
  }
  const hourHand = makeHand(reach * 0.62, ex.hands.style === 'baton' ? 1.3 : 1.25, dialZ + 0.3, true)
  const minuteHand = makeHand(reach * 0.95, ex.hands.style === 'baton' ? 1.0 : 0.95, dialZ + 0.5, false)
  let secondHand: THREE.Group | null = null
  if (ex.hands.seconds === 'center') {
    secondHand = new THREE.Group()
    head.add(secondHand)
    const col = ex.hands.secondsColor ? new THREE.MeshPhysicalMaterial({ color: ex.hands.secondsColor, metalness: 0.4, roughness: 0.3, clearcoat: 1 }) : handMat
    const z = dialZ + 0.7
    add(extrude(toShapes([[[-0.09, -reach * 0.22], [0.09, -reach * 0.22], [0.035, reach * 0.98], [-0.035, reach * 0.98]]]), z - 0.06, z, {}), col, 'dial', secondHand)
    add(extrude(toShapes([circle(0, 0, 0.55, 24)]), z - 0.08, z + 0.02, {}), col, 'dial', secondHand)
    if (ex.hands.lume) {
      const lol = add(extrude(toShapes([circle(0, reach * 0.72, 0.85, 28)]), z - 0.06, z + 0.02, {}), col, 'dial', secondHand)
      void lol
      add(extrude(toShapes([circle(0, reach * 0.72, 0.6, 28)]), z + 0.02, z + 0.06, {}), X.lume(), 'dial', secondHand)
    } else add(extrude(toShapes([circle(0, -reach * 0.2, 0.5, 24)]), z - 0.06, z, {}), col, 'dial', secondHand)
  }

  // ------------------------------------------------------------------ bracelet et coussin
  const lugY = (round ? R : H / 2) + lugLen - 1.2
  const zL = round ? caseTop - 0.7 - 3.2 - 1.2 : zBack + 2.8
  const path = new THREE.CatmullRomCurve3(
    [
      [lugY, zL],
      [lugY + 3.2, zL - 1.6],
      [lugY + 5.8, zL - 8],
      [lugY + 4.2, zL - 17],
      [lugY - 1.5, zL - 24.5],
      [0, zL - 27.5],
      [-lugY + 1.5, zL - 24.5],
      [-lugY - 4.2, zL - 17],
      [-lugY - 5.8, zL - 8],
      [-lugY - 3.2, zL - 1.6],
      [-lugY, zL],
    ].map(([y, z]) => new THREE.Vector3(0, y, z)),
    false,
    'centripetal',
  )
  const strapW = c.lugWidth - 0.4
  const cushion = add(new THREE.SphereGeometry(1, 48, 32), X.velvet(), 'strap', group)
  cushion.scale.set(26, lugY + 2.4, 11.5)
  cushion.position.set(0, 0, zL - 14)
  if (ex.strap.kind === 'bracelet') bracelet(path, strapW, c.metal, reg, group)
  else leatherStrap(path, strapW, ex.strap.kind, ex.strap.color ?? '#2a1a12', reg, group, c.metal)

  // ------------------------------------------------------------------ mise à jour de l'heure
  const vph = entry.caliber.vph
  const regulation = entry.caliber.regulation
  const steps = regulation === 'spring-drive' ? 0 : regulation === 'quartz' ? 1 : vph / 3600
  const chrono = !!c.pushers
  let lastDay = new Date().getDate()
  const update = (date: Date) => {
    const s = date.getSeconds() + date.getMilliseconds() / 1000
    const m = date.getMinutes() + s / 60
    const h = (date.getHours() % 12) + m / 60
    hourHand.rotation.z = (-TAU * h) / 12
    minuteHand.rotation.z = (-TAU * m) / 60
    const stepped = steps > 0 ? Math.floor(s * steps) / steps : s
    // sur un chronographe à l'arrêt, la grande trotteuse est la seconde du chrono : à zéro
    if (secondHand) secondHand.rotation.z = chrono ? 0 : (-TAU * stepped) / 60
    subHands.forEach((sh, i) => {
      const at = d.subdials![i].at
      sh.rotation.z = at === 9 ? (-TAU * stepped) / 60 : at === 3 ? -0.2 : 0
    })
    if (prHand) prHand.rotation.z = 0.9
    if (dateTex && date.getDate() !== lastDay) {
      lastDay = date.getDate()
      redrawDate(dateTex, lastDay)
    }
  }
  update(new Date())

  // ------------------------------------------------------------------ emplacement du mouvement
  const scale = ex.movementScale ?? 1
  const slotZ = dialZ - 0.12 - 1.5 * scale
  const movementSlot = new THREE.Group()
  movementSlot.position.set(0, 0, slotZ)
  movementSlot.scale.set(scale, scale, -scale)
  head.add(movementSlot)

  return {
    group,
    head,
    movementSlot,
    slotZ,
    scale,
    update,
    dims: { width: W, height: H + 2 * lugLen, zBack, zTop },
    setFade(g, o) {
      for (const mesh of fade[g]) {
        mesh.visible = o > 0.01
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const mat of mats) {
          const base = (mat.userData.baseOpacity as number | undefined) ?? 1
          mat.opacity = base * o
          mat.transparent = o < 0.999 || !!mat.userData.baseTransparent
          mat.depthWrite = o >= 0.999 && !mat.userData.baseTransparent
        }
        mesh.castShadow = o > 0.5
      }
    },
    dispose() {
      for (const g of disposables) g.dispose()
      for (const m of matClones.values()) m.dispose()
    },
  }
}

// ---------------------------------------------------------------------------- aides

function fluted(r: number, len: number) {
  const pts: Pt[] = []
  const n = 36
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU
    const rr = i % 2 ? r * 0.93 : r
    pts.push([rr * Math.cos(a), rr * Math.sin(a)])
  }
  const g = extrude(toShapes([pts]), 0, len, { bevel: 0.25 })
  g.rotateY(0) // axe = Z ; tourné plus tard vers +X
  return g
}

function dateSpot(at: 3 | 6, r: number): Pt {
  return at === 3 ? [r * 0.66, 0] : [0, -r * 0.62]
}

function subdialSpot(at: 3 | 6 | 9, r: number): Pt {
  const k = r * 0.46
  return at === 3 ? [k, 0] : at === 9 ? [-k, 0] : [0, -k]
}

function makeCanvas(px: number) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = px
  return [cv, cv.getContext('2d')!] as const
}

function fontsReady(t: THREE.Texture, draw: () => void) {
  if (typeof document !== 'undefined' && document.fonts)
    document.fonts.ready.then(() => {
      draw()
      t.needsUpdate = true
    })
}

const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']

/** Impression du cadran (masque alpha) : minuterie, chiffres, inscriptions. */
function dialPrint(ex: ExteriorDef, radius: number, round: boolean, W: number, H: number) {
  const px = 2048
  const [cv, g] = makeCanvas(px)
  const k = px / (2 * radius)
  const d = ex.dial
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, px, px)
    g.translate(px / 2, px / 2)
    g.fillStyle = '#fff'
    g.strokeStyle = '#fff'
    // point du bord de la minuterie dans la direction a (cercle ou rectangle)
    const edge = (a: number, inset: number) => {
      if (round) return (radius - inset) * k
      const hw = W / 2 - 2.1 - inset
      const hh = H / 2 - 2.3 - inset
      const c = Math.abs(Math.cos(a))
      const s = Math.abs(Math.sin(a))
      return Math.min(hw / (c || 1e-6), hh / (s || 1e-6)) * k
    }
    for (let i = 0; i < 60; i++) {
      const a = Math.PI / 2 - (i / 60) * TAU
      const five = i % 5 === 0
      const r0 = edge(a, d.railway ? 1.2 : 0.35)
      const len = (five ? 0.9 : 0.5) * k
      g.save()
      g.rotate(-a + Math.PI / 2)
      const w = (five ? 0.16 : 0.08) * k
      if (!(d.indices === 'diver' && five)) g.fillRect(-w / 2, -r0, w, d.railway ? 0.55 * k : len)
      g.restore()
    }
    if (d.railway) {
      g.lineWidth = 0.05 * k
      for (const inset of [1.2, 0.65]) {
        g.beginPath()
        for (let i = 0; i <= 240; i++) {
          const a = (i / 240) * TAU
          const r = edge(a, inset)
          const x = r * Math.cos(a)
          const y = -r * Math.sin(a)
          if (i === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        g.stroke()
      }
    }
    if (d.indices === 'roman' || d.indices === 'arabic') {
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      for (let h = 0; h < 12; h++) {
        const a = Math.PI / 2 - (h * TAU) / 12
        const r = edge(a, d.railway ? 3.4 : 2.6)
        const size = (round ? 2.3 : 2.7) * k
        g.save()
        g.translate(r * Math.cos(a), -r * Math.sin(a))
        // chiffres romains rayonnants (la base tournée vers le centre)
        if (d.indices === 'roman') g.rotate(-a + Math.PI / 2)
        g.font = `${d.indices === 'roman' ? 500 : 400} ${size}px "Cormorant Garamond", Georgia, serif`
        g.scale(d.indices === 'roman' ? 0.72 : 1, 1)
        g.fillText(d.indices === 'roman' ? ROMAN[h] : String(h === 0 ? 12 : h), 0, 0)
        g.restore()
      }
    }
    // compteurs : graduations
    for (const sd of d.subdials ?? []) {
      const p = subdialSpot(sd.at, radius)
      const rs = radius * 0.26
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU
        const five = i % 5 === 0
        g.save()
        g.translate(p[0] * k, -p[1] * k)
        g.rotate(a)
        g.fillRect(-0.03 * k, -rs * k, 0.06 * k, (five ? 0.55 : 0.3) * k)
        g.restore()
      }
    }
    // réserve de marche : arc gradué
    if (d.powerReserve) {
      const cx = -radius * 0.42 * k
      const cy = radius * 0.2 * k
      g.lineWidth = 0.06 * k
      g.beginPath()
      g.arc(cx, cy, 3.6 * k, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9)
      g.stroke()
      g.font = `500 ${0.9 * k}px "Inter", sans-serif`
      g.textAlign = 'center'
      g.fillText('0', cx + 3.9 * k * Math.cos(-Math.PI / 2 - 0.95), cy + 3.9 * k * Math.sin(-Math.PI / 2 - 0.95))
      g.fillText('72', cx + 4.2 * k * Math.cos(-Math.PI / 2 + 0.95), cy + 4.2 * k * Math.sin(-Math.PI / 2 + 0.95))
    }
    // inscriptions génériques
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const lines = d.text ?? []
    lines.forEach((t, i) => {
      g.font = `${i === 0 ? 600 : 400} ${(i === 0 ? 0.95 : 0.7) * k}px "Inter", Helvetica, sans-serif`
      g.fillText(t, 0, (radius * 0.42 + i * 1.3) * k)
    })
  }
  draw()
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 8
  fontsReady(t, draw)
  return t
}

/** Lunette : échelle 60 min de plongée ou échelle tachymétrique. */
function bezelPrint(R: number, kind: 'diver' | 'tachymeter') {
  const px = 2048
  const [cv, g] = makeCanvas(px)
  const k = px / (2 * R)
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, px, px)
    g.translate(px / 2, px / 2)
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const rMid = (R - 2.55) * k
    if (kind === 'diver') {
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU
        g.save()
        g.rotate(a)
        if (i % 10 === 0 && i > 0) {
          g.font = `600 ${1.9 * k}px "Inter", sans-serif`
          g.fillText(String(i), 0, -rMid)
        } else if (i % 5 === 0 && i > 0) g.fillRect(-0.28 * k, -rMid - 0.9 * k, 0.56 * k, 1.8 * k)
        else if (i < 15 && i > 0) g.fillRect(-0.09 * k, -rMid - 0.7 * k, 0.18 * k, 1.4 * k)
        g.restore()
      }
      g.beginPath()
      g.moveTo(0, -rMid + 1.2 * k)
      g.lineTo(-1.5 * k, -rMid - 1.1 * k)
      g.lineTo(1.5 * k, -rMid - 1.1 * k)
      g.closePath()
      g.fill()
    } else {
      // échelle tachymétrique : vitesse = 3600 / t
      for (const v of [500, 400, 300, 250, 200, 180, 160, 140, 120, 110, 100, 90, 80, 70, 65, 60]) {
        const t = 3600 / v
        const a = (t / 60) * TAU
        g.save()
        g.rotate(a)
        g.font = `500 ${1.15 * k}px "Inter", sans-serif`
        g.fillText(String(v), 0, -rMid + 0.3 * k)
        g.fillRect(-0.06 * k, -rMid - 1.3 * k, 0.12 * k, 0.6 * k)
        g.restore()
      }
      g.font = `600 ${0.9 * k}px "Inter", sans-serif`
      g.save()
      g.rotate(Math.PI)
      g.fillText('TACHYMÈTRE', 0, rMid)
      g.restore()
    }
  }
  draw()
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 8
  fontsReady(t, draw)
  return t
}

function dateTexture(day: number, bg: string, fg: string, big = false) {
  const [cv] = makeCanvas(256)
  const t = new THREE.CanvasTexture(cv)
  t.userData = { bg, fg, big }
  redrawDate(t, day)
  t.colorSpace = THREE.SRGBColorSpace
  fontsReady(t, () => redrawDate(t, day))
  return t
}

function redrawDate(t: THREE.CanvasTexture, day: number) {
  const cv = t.image as HTMLCanvasElement
  const g = cv.getContext('2d')!
  const { bg, fg, big } = t.userData as { bg: string; fg: string; big: boolean }
  g.fillStyle = bg
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = fg
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `600 ${big ? 150 : 170}px "Inter", Helvetica, sans-serif`
  g.fillText(String(day), 128, 136)
  t.needsUpdate = true
}

type Reg = (mesh: THREE.Mesh, fg: FadeGroup) => THREE.Mesh

/** Bracelet à trois rangs de maillons (instances le long du chemin) et fermoir déployant. */
function bracelet(path: THREE.CatmullRomCurve3, width: number, metal: ExteriorDef['case']['metal'], reg: Reg, parent: THREE.Object3D) {
  const L = path.getLength()
  const pitch = 5.2
  const n = Math.floor(L / pitch)
  const mats = [X.brushed(metal, 0.08), X.polished(metal)]
  const center = extrude(toShapes([roundedRect(width * 0.36, pitch - 0.25, 0.6)]), -1.35, 1.35, { bevel: 0.45 })
  const side = extrude(toShapes([roundedRect(width * 0.3, pitch - 0.25, 0.8)]), -1.25, 1.25, { bevel: 0.5 })
  const iC = new THREE.InstancedMesh(center, mats, n)
  const iS = new THREE.InstancedMesh(side, mats, n * 2)
  const m = new THREE.Matrix4()
  const xAxis = new THREE.Vector3(1, 0, 0)
  const nrm = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n
    const p = path.getPointAt(u)
    const t = path.getTangentAt(u)
    nrm.crossVectors(xAxis, t).normalize()
    // les maillons s'affinent vers le fermoir
    const taper = 1 - 0.14 * Math.sin(Math.PI * u)
    const base = p.clone().addScaledVector(nrm, -1.2)
    m.makeBasis(xAxis.clone().multiplyScalar(taper), t, nrm).setPosition(base)
    iC.setMatrixAt(i, m)
    for (const s of [-1, 1]) {
      const q = m.clone().setPosition(base.clone().addScaledVector(xAxis, s * width * 0.335 * taper))
      iS.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), q)
    }
  }
  parent.add(iC, iS)
  reg(iC, 'strap')
  reg(iS, 'strap')
  const clasp = new THREE.Mesh(extrude(toShapes([roundedRect(width * 0.96, 26, 3)]), -1.6, 1.6, { bevel: 0.5 }), mats)
  clasp.position.copy(path.getPointAt(0.5)).add(new THREE.Vector3(0, 0, -1.5))
  parent.add(clasp)
  reg(clasp, 'strap')
}

/** Bracelet cuir : ruban balayé le long du chemin, surpiqûres et boucle ardillon. */
function leatherStrap(path: THREE.CatmullRomCurve3, width: number, kind: 'leather' | 'alligator', color: string, reg: Reg, parent: THREE.Object3D, metal: ExteriorDef['case']['metal']) {
  const L = path.getLength()
  const n = 220
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const xAxis = new THREE.Vector3(1, 0, 0)
  const ring = (s: number) => {
    const p = path.getPointAt(s)
    const t = path.getTangentAt(s)
    const N = new THREE.Vector3().crossVectors(xAxis, t).normalize()
    const w = (width / 2) * (1 - 0.18 * Math.sin(Math.PI * s))
    const th = 1.7 - 0.5 * Math.sin(Math.PI * s)
    return { p, t, w, th, N }
  }
  // section : 4 faces (dessus, flanc, dessous, flanc), 2 sommets par face et par anneau
  for (let i = 0; i <= n; i++) {
    const s = i / n
    const { p, w, th, N } = ring(s)
    const top = p
    const bot = p.clone().addScaledVector(N, -th)
    const corners = [
      [top.clone().addScaledVector(xAxis, -w), top.clone().addScaledVector(xAxis, w)],
      [top.clone().addScaledVector(xAxis, w), bot.clone().addScaledVector(xAxis, w)],
      [bot.clone().addScaledVector(xAxis, w), bot.clone().addScaledVector(xAxis, -w)],
      [bot.clone().addScaledVector(xAxis, -w), top.clone().addScaledVector(xAxis, -w)],
    ]
    for (let f = 0; f < 4; f++) {
      for (const v of corners[f]) pos.push(v.x, v.y, v.z)
      uv.push(f % 2 ? 0 : -w, s * L, f % 2 ? th : w, s * L)
    }
  }
  for (let i = 0; i < n; i++)
    for (let f = 0; f < 4; f++) {
      const a = i * 8 + f * 2
      const b = a + 1
      const c2 = a + 8
      const d2 = b + 8
      idx.push(a, c2, b, b, c2, d2)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const strap = new THREE.Mesh(geo, X.leather(color, kind))
  strap.material.side = THREE.DoubleSide
  parent.add(strap)
  reg(strap, 'strap')
  // surpiqûres près des cornes, des deux côtés
  const stitch = new THREE.CapsuleGeometry(0.12, 0.7, 2, 6)
  stitch.rotateX(Math.PI / 2)
  const count = Math.floor((L * 0.17) / 1.5)
  const inst = new THREE.InstancedMesh(stitch, X.thread('#d8cdb8'), count * 4)
  const mtx = new THREE.Matrix4()
  let k = 0
  for (const [s0, s1] of [
    [0.005, 0.17],
    [0.83, 0.995],
  ])
    for (let j = 0; j < count; j++) {
      const s = s0 + ((s1 - s0) * j) / count
      const { p, t, w, N } = ring(s)
      for (const side of [-1, 1]) {
        mtx.makeBasis(xAxis, t, N).setPosition(p.clone().addScaledVector(xAxis, side * (w - 1.1)).addScaledVector(N, 0.04))
        inst.setMatrixAt(k++, mtx)
      }
    }
  inst.count = k
  parent.add(inst)
  reg(inst, 'strap')
  // boucle ardillon au dos
  const buckle = new THREE.Mesh(extrude(toShapes(difference([roundedRect(width + 2.2, 7, 2)], [roundedRect(width - 0.6, 4.2, 1.2)])), -0.8, 0.8, { bevel: 0.35 }), X.polished(metal))
  buckle.position.copy(path.getPointAt(0.5)).add(new THREE.Vector3(0, 3, -0.8))
  parent.add(buckle)
  reg(buckle, 'strap')
}
