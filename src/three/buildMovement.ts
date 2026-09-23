/**
 * Assemble la scène 3D d'un mouvement compilé.
 * Le groupe racine est en « espace mouvement » (z = niveau) ; son parent doit
 * appliquer scale.z = −1 pour que le cadran soit du côté +Z du monde.
 */
import * as THREE from 'three'
import type { CompiledMovement } from '../engine/compile'
import type { MovementState } from '../engine/movement'
import type { PartInfo, Subassembly } from '../engine/types'
import { type Quality, CIRCULAR_UV_RADIUS, getMaterials } from './materials'
import { escapeBlank, pinionOutline, ratchetOutline, wheelBlank, wheelOutline } from './geometry/gears'
import { buildBridges } from './geometry/bridges'
import * as P from './geometry/parts'
import { circle, extrude, lathe, merge, simplify, toShapes } from './geometry/shapes'
import { engravingTexture } from './textures'

export interface PartRef {
  id: string
  info: PartInfo
  subassembly: Subassembly
  objects: THREE.Object3D[]
}

export type VisibilityGroup = 'dial' | 'hands' | 'rotor' | 'bridges' | 'plate'

export interface MovementModel {
  root: THREE.Group
  update(state: MovementState): void
  parts: Map<string, PartRef>
  groups: Record<VisibilityGroup, THREE.Object3D[]>
  /** Points d'intérêt (repère mouvement). */
  points: { center: THREE.Vector3; escapement: THREE.Vector3; balance: THREE.Vector3 }
  /** Rend « fantômes » (verre dépoli) toutes les pièces sauf celles listées ; null = tout plein. */
  setGhost(keep: Set<string> | null): void
  dispose(): void
}

const TAU = Math.PI * 2
const wrap = (a: number) => a - TAU * Math.floor(a / TAU)

export function buildMovement(cm: CompiledMovement, quality: Quality): MovementModel {
  const t0 = performance.now()
  const M = getMaterials(quality)
  const t1 = performance.now()
  const def = cm.def
  const root = new THREE.Group()
  root.name = def.id
  const disposables: THREE.BufferGeometry[] = []
  const parts = new Map<string, PartRef>()
  const groups: Record<VisibilityGroup, THREE.Object3D[]> = { dial: [], hands: [], rotor: [], bridges: [], plate: [] }

  const mesh = (g: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], parent: THREE.Object3D = root) => {
    disposables.push(g)
    const m = new THREE.Mesh(g, mat)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  const register = (id: string, info: PartInfo, sub: Subassembly, ...objs: THREE.Object3D[]) => {
    const ref = parts.get(id) ?? { id, info, subassembly: sub, objects: [] }
    ref.objects.push(...objs)
    parts.set(id, ref)
    for (const o of objs) o.traverse((c) => (c.userData.partId = id))
  }

  const R = def.caliber.diameterMm / 2
  const bridges = buildBridges(cm)
  const t2 = performance.now()
  const holderTop = new Map<string, number>()
  for (const b of bridges) for (const p of b.pivots) holderTop.set(p.id, b.def.level[1])

  // ------------------------------------------------------------ platine
  const [pl0, pl1] = def.plate.level
  const plate = mesh(extrude(toShapes([circle(0, 0, R, 256)]), pl0, pl1, { bevel: 0.1 }), [M.rhodiumPerlage, M.rhodiumPolished])
  register('platine', { fr: 'Platine', role: "Plaque de base du mouvement : tous les ponts et mobiles s'y appuient. Côté ponts, elle est décorée de perlage.", material: 'Maillechort rhodié' }, 'bati', plate)
  groups.plate.push(plate)

  // ------------------------------------------------------------ mobiles
  const arborGroups: { g: THREE.Group; index: number }[] = []
  let rotorGroup: THREE.Group | null = null
  let ballsGroup: THREE.Group | null = null
  const jewelGeo = P.jewelGeometry()
  const sinkGeo = P.sinkGeometry()
  disposables.push(jewelGeo, sinkGeo)
  const addJewel = (x: number, y: number, top: number, parent: THREE.Object3D = root, flip = false, withSink = true) => {
    const holder = new THREE.Group()
    holder.position.set(x, y, top)
    if (flip) holder.scale.z = -1
    const j = new THREE.Mesh(jewelGeo, M.ruby)
    j.castShadow = false
    j.receiveShadow = true
    holder.add(j)
    if (withSink) {
      const s = new THREE.Mesh(sinkGeo, M.rhodiumPolished)
      s.position.z = 0.001
      s.receiveShadow = true
      holder.add(s)
    }
    parent.add(holder)
    return holder
  }

  for (const a of cm.arbors) {
    const g = new THREE.Group()
    g.name = a.def.id
    g.position.set(a.pos[0], a.pos[1], 0)
    root.add(g)
    const own: THREE.Object3D[] = []
    const isRotor = a.components.some((c) => c.def.kind === 'rotor')
    for (const c of a.components) {
      const d = c.def
      const m = c.module
      let obj: THREE.Mesh | null = null
      switch (d.kind) {
        case 'wheel': {
          const blank = wheelBlank(c.teeth, m, d.crossings ?? 4, 0.09)
          const mats = d.material === 'brass' ? [M.brass, M.giltPolished] : [M.giltCircular, M.giltPolished]
          obj = mesh(extrude(toShapes([blank.outline], blank.holes), d.level[0], d.level[1], { bevel: 0.018, uv: 'circular', uvRadius: CIRCULAR_UV_RADIUS }), mats, g)
          break
        }
        case 'pinion':
          obj = mesh(extrude(toShapes([pinionOutline(c.teeth, m)], [circle(0, 0, 0.05, 12)]), d.level[0], d.level[1], { bevel: 0.008 }), [M.steelPolished, M.steelPolished], g)
          break
        case 'cannon': {
          const leaves = extrude(toShapes([pinionOutline(c.teeth, m)], [circle(0, 0, 0.3, 24)]), d.level[0], d.level[1], { bevel: 0.01 })
          obj = mesh(merge([leaves, P.tubeGeometry(0.3, 0.44, d.tube[0], d.tube[1]).toNonIndexed()].map(nonIndexedUV)), M.steelPolished, g)
          break
        }
        case 'hour-wheel': {
          const w = extrude(toShapes([wheelOutline(c.teeth, m)], [circle(0, 0, 0.5, 32)]), d.level[0], d.level[1], { bevel: 0.012, uv: 'circular' })
          obj = mesh(merge([w, P.tubeGeometry(0.5, 0.68, d.tube[0], d.tube[1]).toNonIndexed()].map(nonIndexedUV)), M.brass, g)
          break
        }
        case 'barrel': {
          const floor = extrude(toShapes([wheelOutline(c.teeth, m)], [circle(0, 0, 0.35, 24)]), d.level[0], d.level[1], { bevel: 0.02, uv: 'circular' })
          const rf = (m * c.teeth) / 2 - 1.6 * m
          const wall = P.tubeGeometry(rf - 0.3, rf - 0.02, d.level[1] - 0.01, d.drumLevel[1] - 0.08)
          const lid = extrude(toShapes([circle(0, 0, rf - 0.05, 128)], [circle(0, 0, 0.62, 32)]), d.drumLevel[1] - 0.09, d.drumLevel[1], { bevel: 0.03, uv: 'circular' })
          obj = mesh(floor, [M.giltCircular, M.giltPolished], g)
          mesh(lid, [M.giltCircular, M.giltPolished], g)
          mesh(wall, M.giltPolished, g)
          break
        }
        case 'ratchet': {
          const holes = [
            [
              [-0.42, -0.42],
              [0.42, -0.42],
              [0.42, 0.42],
              [-0.42, 0.42],
            ] as [number, number][],
          ]
          obj = mesh(extrude(toShapes([ratchetOutline(c.teeth, m)], holes), d.level[0], d.level[1], { bevel: 0.025, uv: 'circular' }), [M.steelSnail, M.steelPolished], g)
          const screw = mesh(P.screwGeometry(0.95, 0.3, 0.16), M.steelPolished, g)
          screw.position.z = d.level[1] - 0.04
          break
        }
        case 'crown-wheel': {
          obj = mesh(extrude(toShapes([wheelOutline(c.teeth, m)], [circle(0, 0, 0.3, 24)]), d.level[0], d.level[1], { bevel: 0.02, uv: 'circular' }), [M.steelSnail, M.steelPolished], g)
          const screw = mesh(P.screwGeometry(0.7, 0.26, 0.13), M.bluedSteel, g)
          screw.position.z = d.level[1] - 0.03
          screw.rotation.z = 0.7
          break
        }
        case 'escape-wheel': {
          const eg = cm.escapement.geometry
          const blank = escapeBlank(eg.tooth, def.regulator.escapeTeeth, eg.rootRadius)
          obj = mesh(extrude(toShapes([blank.outline], blank.holes), d.level[0], d.level[1], { bevel: 0.012 }), [M.steelPolished, M.steelPolished], g)
          break
        }
        case 'rotor': {
          const rg = P.rotorGeometry(d.radius, d.level)
          obj = mesh(rg.plate, [M.rotor, M.rhodiumPolished], g)
          mesh(rg.rim, [M.rhodiumPolished, M.rhodiumPolished], g)
          const eng = engravingTexture(
            [
              { text: 'VINGT-CINQ RUBIS', radius: 8.4, size: 0.95, startDeg: 0 },
              { text: 'AUTOMATIQUE', radius: 6.6, size: 0.7, startDeg: 0 },
            ],
            d.radius,
          )
          const decal = new THREE.Mesh(new THREE.PlaneGeometry(2 * d.radius, 2 * d.radius), M.engravingGold.clone())
          ;(decal.material as THREE.MeshPhysicalMaterial).alphaMap = eng
          ;(decal.material as THREE.MeshPhysicalMaterial).transparent = false
          // lu depuis le côté ponts : l'image est retournée
          decal.scale.x = -1
          decal.position.z = d.level[1] + 0.003
          decal.receiveShadow = true
          decal.userData.decal = true
          g.add(decal)
          disposables.push(decal.geometry)
          const bearing = P.bearingGeometry(d.level[0] + 0.12)
          mesh(bearing.outer, M.steelPolished, g)
          const inner = mesh(bearing.inner, M.steelPolished, root)
          inner.position.set(a.pos[0], a.pos[1], 0)
          ballsGroup = new THREE.Group()
          ballsGroup.position.set(a.pos[0], a.pos[1], 0)
          mesh(bearing.balls, M.steelPolished, ballsGroup)
          root.add(ballsGroup)
          groups.rotor.push(inner, ballsGroup)
          rotorGroup = g
          break
        }
      }
      if (obj) {
        obj.rotation.z = c.offset
        own.push(obj)
      }
    }
    if (!isRotor) {
      const staff = mesh(P.staffGeometry(a.def.span[0], a.def.span[1]), M.steelPolished, g)
      own.push(staff)
    }
    if (a.def.jeweled) {
      const top = holderTop.get(a.def.id)
      if (top !== undefined) {
        const j = addJewel(a.pos[0], a.pos[1], top)
        groups.bridges.push(j)
      }
      if (a.def.span[0] <= 0.05 && !isRotor) addJewel(a.pos[0], a.pos[1], pl0, root, true)
    }
    register(a.def.id, a.def.info, a.def.subassembly, ...own)
    arborGroups.push({ g, index: a.index })
    if (a.def.subassembly === 'automatique') groups.rotor.push(g)
  }

  // ------------------------------------------------------------ échappement & régulateur
  const eg = cm.escapement.geometry
  const reg = def.regulator
  const { P: pPos, B: bPos, gamma } = cm.frame
  const palletGroup = new THREE.Group()
  palletGroup.position.set(pPos[0], pPos[1], 0)
  root.add(palletGroup)
  const fork = P.palletFork(eg, reg.level.escape)
  const forkBody = mesh(fork.body, [M.steelPolished, M.steelPolished], palletGroup)
  const stones = mesh(fork.stones, M.ruby, palletGroup)
  const palletStaff = mesh(P.staffGeometry(0, 1.3, 0.075), M.steelPolished, palletGroup)
  register('ancre', { fr: 'Ancre', tech: 'Ancre suisse à palettes', role: "Bascule entre deux butées au rythme du balancier. Ses deux palettes en rubis bloquent puis libèrent la roue d'échappement une dent à la fois, et renvoient au balancier une petite impulsion à chaque passage.", material: 'Acier, palettes rubis synthétique' }, 'echappement', forkBody, stones, palletStaff)
  groups.bridges.push(addJewel(pPos[0], pPos[1], holderTop.get('@pallet') ?? 1.75))
  // goupilles de limitation (butées)
  const frameRot = (x: number, y: number): [number, number] => [Math.cos(gamma) * x - Math.sin(gamma) * y, Math.sin(gamma) * x + Math.cos(gamma) * y]
  for (const side of [1, -1]) {
    const psi = side * eg.bankingRad
    const along = 1.35
    const off = 0.14 + 0.07
    const lx = -Math.sin(psi) * along + side * -Math.cos(psi) * off
    const ly = Math.cos(psi) * along + side * -Math.sin(psi) * off
    const [wx, wy] = frameRot(lx, ly)
    const pin = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.25, 16).rotateX(Math.PI / 2).translate(0, 0, 0.62), M.steelPolished)
    pin.position.set(pPos[0] + wx, pPos[1] + wy, 0)
  }

  const balanceGroup = new THREE.Group()
  balanceGroup.position.set(bPos[0], bPos[1], 0)
  root.add(balanceGroup)
  const balWheel = mesh(P.balanceGeometry(reg.balanceRadius, reg.level.balance[0], reg.level.balance[1]), M.glucydur, balanceGroup)
  const roller = mesh(P.rollerGeometry(eg.pinRadius, reg.level.roller), M.steelPolished, balanceGroup)
  const pin = mesh(P.impulsePinGeometry(eg.pinRadius, reg.level.roller), M.ruby, balanceGroup)
  const cockTop = holderTop.get('@balance') ?? 2.95
  const cockDef = def.bridges.find((b) => b.kind === 'cock')
  const cockBottom = cockDef?.level[0] ?? 2.45
  const balStaff = mesh(P.staffGeometry(0.2, cockTop + 0.05, 0.1), M.steelPolished, balanceGroup)
  const hsZ0 = reg.level.balance[1] + 0.05
  const hsZ1 = Math.min(cockBottom - 0.03, hsZ0 + 0.13)
  const collet = mesh(P.tubeGeometry(0.1, 0.4, hsZ0 - 0.02, hsZ1 + 0.01), M.steelPolished, balanceGroup)
  register('balancier', { fr: 'Balancier', tech: 'Balancier annulaire Glucydur', role: "Le cœur de la montre. Il oscille d'avant en arrière 4 fois par seconde (28 800 alternances/heure). La régularité de ces oscillations fait la précision de la montre.", material: 'Glucydur (alliage cuivre-béryllium)' }, 'regulation', balWheel, roller, pin, balStaff, collet)

  const hsFrame = new THREE.Group()
  hsFrame.position.set(bPos[0], bPos[1], 0)
  hsFrame.rotation.z = gamma
  root.add(hsFrame)
  const hairspring = new P.Hairspring(0.42, reg.balanceRadius * 0.56, reg.hairspringTurns, hsZ0, hsZ1)
  const hsMat = reg.variant === 'chronergy' ? M.parachrom : M.nivarox
  const hsMesh = mesh(hairspring.geometry, hsMat, hsFrame)
  const stud = mesh(new THREE.CylinderGeometry(0.16, 0.16, cockBottom - hsZ0 + 0.02, 16).rotateX(Math.PI / 2), M.steelPolished, hsFrame)
  const [sx, sy] = hairspring.studPoint
  stud.position.set(sx, sy, (cockBottom + hsZ0) / 2)
  register('spiral', { fr: 'Spiral', tech: 'Spiral plat', role: "Ressort très fin (quelques centièmes de mm) qui ramène le balancier vers sa position d'équilibre. Il « respire » à chaque oscillation : c'est lui qui fixe la période.", material: 'Alliage Nivarox (auto-compensateur)' }, 'regulation', hsMesh, stud)

  // amortisseur + raquette sur le coq
  const shock = P.shockAbsorber(cockTop)
  const shockGroup = new THREE.Group()
  shockGroup.position.set(bPos[0], bPos[1], 0)
  shockGroup.rotation.z = gamma + 0.4
  root.add(shockGroup)
  const setting = mesh(shock.setting, M.steelPolished, shockGroup)
  const cap = mesh(shock.cap, M.ruby, shockGroup)
  const lyre = mesh(shock.lyre, M.gold, shockGroup)
  const indexArm = mesh(
    extrude(toShapes([...P.union([circle(0, 0, 1.05, 48), ...P.capsule([0, 0], [0, 3.6], 0.3), ...P.capsule([0, 0], [0, -1.6], 0.5)])], [circle(0, 0, 0.74, 48)]), cockTop, cockTop + 0.07, { bevel: 0.02 }),
    [M.steelPolished, M.steelPolished],
    shockGroup,
  )
  const cockFoot = cockDef?.feet[0]
  if (cockFoot) indexArm.rotation.z = Math.atan2(cockFoot[1] - bPos[1], cockFoot[0] - bPos[0]) - Math.PI / 2 - (gamma + 0.4) + 0.12
  register('amortisseur', { fr: 'Amortisseur de chocs', tech: 'Système type Incabloc', role: "Le pivot du balancier est très fin (≈ 0,1 mm). En cas de choc, la pierre montée sur ce ressort en forme de lyre recule puis revient en place, ce qui évite de casser le pivot.", material: 'Ressort en lyre, pierre contre-pivot' }, 'regulation', setting, cap, lyre)
  register('raquette', { fr: 'Raquette', tech: 'Index de réglage', role: "Levier qui déplace deux goupilles le long de la dernière spire du spiral : on raccourcit ou rallonge la longueur active du spiral pour faire avancer ou retarder la montre.", material: 'Acier' }, 'regulation', indexArm)
  groups.bridges.push(shockGroup)

  // ------------------------------------------------------------ ponts
  const screwGeo = P.screwGeometry()
  disposables.push(screwGeo)
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const b of bridges) {
    const [z0, z1] = b.def.level
    const sinkHoles = b.pivots.filter((p) => p.id !== '@balance').map((p) => circle(p.at[0], p.at[1], 0.72, 40))
    const finish = b.def.finish === 'perlage' ? M.rhodiumPerlage : b.def.finish === 'plain' ? M.rhodiumMatte : M.rhodiumCotes
    // trous de pierres soustraits par Clipper (un trou à cheval sur le bord casserait la triangulation)
    const geo = extrude(toShapes(P.difference(b.polys, sinkHoles).map((p) => simplify(p))), z0, z1, { bevel: 0.09 })
    const bm = mesh(geo, [finish, M.rhodiumPolished])
    const objs: THREE.Object3D[] = [bm]
    for (const f of b.def.feet) {
      const pillar = mesh(P.tubeGeometry(0.001, b.def.kind === 'cock' ? 0.9 : 0.6, 0, z0 + 0.01), M.rhodiumMatte)
      pillar.position.set(f[0], f[1], 0)
      objs.push(pillar)
    }
    for (const s of b.def.screws) {
      const sc = new THREE.Mesh(screwGeo, M.bluedSteel)
      sc.castShadow = sc.receiveShadow = true
      sc.position.set(s[0], s[1], z1 - 0.06)
      sc.rotation.z = rnd() * Math.PI
      root.add(sc)
      const ring = mesh(P.sinkGeometry(0.56, 0.72, 0, 0.06), M.rhodiumPolished)
      ring.position.set(s[0], s[1], z1 + 0.001)
      objs.push(sc, ring)
    }
    register(b.def.id, b.def.info, 'bati', ...objs)
    groups.bridges.push(...objs)
    if (b.def.id === 'auto-bridge') groups.rotor.push(...objs)
  }

  // ------------------------------------------------------------ remontoir
  const stemDef = def.winding.stem
  const stemGroup = new THREE.Group()
  stemGroup.position.set(0, 0, stemDef.level)
  root.add(stemGroup)
  const cs = P.crownAndStem(stemDef.from, stemDef.to, 0)
  const stem = mesh(cs.stem, M.steelPolished, stemGroup)
  const crown = mesh(cs.crown, M.steelPolished, stemGroup)
  const wp = mesh(P.windingPinion(def.winding.windingPinionX, 0), M.steelPolished, stemGroup)
  const sp = mesh(P.windingPinion(def.winding.windingPinionX + 1.0, 0, 0.36, 12), M.steelPolished, stemGroup)
  register('tige', { fr: 'Tige de remontoir et couronne', role: 'La couronne tourne la tige ; le pignon de remontoir entraîne la roue de couronne puis le rochet. Tirée, la tige passe en position de mise à l’heure.', material: 'Acier' }, 'remontage', stem, crown, wp, sp)

  // cliquet
  const ratchetArbor = cm.arbors.find((a) => a.components.some((c) => c.def.kind === 'ratchet'))
  let click: THREE.Mesh | null = null
  let clickBase = 0
  let ratchetPitch = 1
  if (ratchetArbor) {
    const rc = ratchetArbor.components.find((c) => c.def.kind === 'ratchet')!
    const rr = (rc.module * rc.teeth) / 2
    ratchetPitch = TAU / rc.teeth
    const dirA = (150 * Math.PI) / 180
    const K: [number, number] = [ratchetArbor.pos[0] + (rr + 1.05) * Math.cos(dirA), ratchetArbor.pos[1] + (rr + 1.05) * Math.sin(dirA)]
    const target: [number, number] = [ratchetArbor.pos[0] + (rr + 0.02) * Math.cos(dirA - 0.3), ratchetArbor.pos[1] + (rr + 0.02) * Math.sin(dirA - 0.3)]
    click = mesh(P.clickGeometry([target[0] - K[0], target[1] - K[1]], rc.def.level), [M.steelPolished, M.steelPolished])
    click.position.set(K[0], K[1], 0)
    clickBase = 0
    const cscrew = mesh(P.screwGeometry(0.42, 0.2, 0.09), M.bluedSteel)
    cscrew.position.set(K[0], K[1], rc.def.level[1] - 0.02)
    register('cliquet', { fr: 'Cliquet', role: "Petit doigt qui retombe dans les dents du rochet : le ressort peut être remonté mais ne peut pas se détendre en arrière. C'est lui qui fait le « cric-cric » du remontage.", material: 'Acier poli' }, 'remontage', click, cscrew)
  }

  // ------------------------------------------------------------ cadran & aiguilles
  const dialDef = def.dial
  const dialGroup = new THREE.Group()
  root.add(dialGroup)
  mesh(
    extrude(toShapes([circle(0, 0, dialDef.radius, 256)], [circle(0, 0, 0.75, 32)]), dialDef.level, dialDef.level + 0.3, { bevel: 0.05, uv: 'circular', uvRadius: dialDef.radius }),
    [M.dialSunburst, M.rhodiumPolished],
    dialGroup,
  )
  const indexGeos: THREE.BufferGeometry[] = []
  for (let h = 0; h < 12; h++) {
    const a = Math.PI / 2 - (h * TAU) / 12
    const bars = h === 0 ? [-0.42, 0.42] : [0]
    for (const off of bars) {
      const w = 0.3
      const r0 = dialDef.radius - 3.3
      const r1 = dialDef.radius - 1.1
      const rect: [number, number][] = [
        [r0, off - w],
        [r1, off - w],
        [r1, off + w],
        [r0, off + w],
      ]
      const rot = rect.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as [number, number])
      indexGeos.push(extrude(toShapes([rot]), dialDef.level - 0.3, dialDef.level + 0.02, { bevel: 0.1 }))
    }
  }
  mesh(merge(indexGeos), M.handPolished, dialGroup)
  const print = new THREE.Mesh(new THREE.PlaneGeometry(2 * dialDef.radius, 2 * dialDef.radius), M.ink.clone())
  const printMat = print.material as THREE.MeshPhysicalMaterial
  printMat.alphaMap = dialPrint(dialDef.radius)
  printMat.side = THREE.DoubleSide
  print.position.z = dialDef.level - 0.004
  print.receiveShadow = true
  print.userData.decal = true
  dialGroup.add(print)
  disposables.push(print.geometry)
  register('cadran', { fr: 'Cadran', tech: 'Cadran soleillé', role: 'Face visible de la montre. Le soleillage (brossage rayonnant) fait tourner un reflet en éventail quand on incline la montre.', material: 'Laiton argenté, vernis' }, 'affichage', dialGroup)
  groups.dial.push(dialGroup)

  const hands = {
    hours: mesh(P.dauphineHand(def.hands.hours.length, def.hands.hours.level, 0.62), M.handPolished),
    minutes: mesh(P.dauphineHand(def.hands.minutes.length, def.hands.minutes.level, 0.46), M.handPolished),
    seconds: def.hands.seconds ? mesh(P.needleHand(def.hands.seconds.length, def.hands.seconds.level), M.handPolished) : null,
  }
  register('aiguilles', { fr: 'Aiguilles', tech: 'Aiguilles dauphine et trotteuse', role: "Montées à force sur les canons de la roue des heures, de la chaussée et sur le pivot de la roue de secondes. La trotteuse avance par petits sauts : 8 par seconde, un par alternance.", material: 'Laiton rhodié, facettes diamantées' }, 'affichage', ...[hands.hours, hands.minutes, hands.seconds].filter(Boolean) as THREE.Object3D[])
  groups.hands.push(...([hands.hours, hands.minutes, hands.seconds].filter(Boolean) as THREE.Object3D[]))

  if (import.meta.env.DEV) console.info(`[calibre] matériaux ${(t1 - t0).toFixed(0)} ms · ponts ${(t2 - t1).toFixed(0)} ms · géométries ${(performance.now() - t2).toFixed(0)} ms`)
  // ------------------------------------------------------------ mise à jour
  const escIdx = cm.byId.get(def.regulator.escapeArbor)!.index
  const update = (s: MovementState) => {
    for (const { g, index } of arborGroups) g.rotation.z = wrap(s.angles[index])
    if (rotorGroup) rotorGroup.rotation.z = wrap(s.rotorAngle)
    if (ballsGroup) ballsGroup.rotation.z = wrap(s.rotorAngle * 0.5)
    palletGroup.rotation.z = gamma + s.esc.psi
    balanceGroup.rotation.z = gamma + s.esc.phi
    hairspring.update(s.esc.phi)
    hands.hours.rotation.z = wrap(s.hands.hours)
    hands.minutes.rotation.z = wrap(s.hands.minutes)
    if (hands.seconds) hands.seconds.rotation.z = wrap(s.hands.seconds)
    stemGroup.rotation.x = wrap(s.crownAngle)
    if (click) {
      const f = ((s.windingAngle / ratchetPitch) % 1 + 1) % 1
      const lift = f < 0.85 ? f / 0.85 : (1 - f) / 0.15
      click.rotation.z = clickBase + 0.09 * lift
    }
    void escIdx
  }

  const toV = (p: readonly [number, number] | readonly number[], z: number) => new THREE.Vector3(p[0], p[1], z)
  return {
    root,
    update,
    parts,
    groups,
    points: {
      center: toV([0, 0], 1.5),
      // barycentre roue d'échappement / ancre / plateau : toute la fonction dans le cadre
      escapement: toV([(cm.frame.E[0] + pPos[0] * 1.4 + bPos[0] * 0.6) / 3, (cm.frame.E[1] + pPos[1] * 1.4 + bPos[1] * 0.6) / 3], 1.0),
      balance: toV(bPos, 2.3),
    },
    setGhost(keep) {
      root.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        const id = m.userData.partId as string | undefined
        const ghost = keep !== null && !(id && keep.has(id))
        if (m.userData.decal) {
          m.visible = !ghost
          return
        }
        if (ghost && !m.userData.origMat) {
          m.userData.origMat = m.material
          m.userData.origCast = m.castShadow
          m.material = Array.isArray(m.material) ? m.material.map(() => ghostMat) : ghostMat
          m.castShadow = false
        } else if (!ghost && m.userData.origMat) {
          m.material = m.userData.origMat
          m.castShadow = m.userData.origCast
          delete m.userData.origMat
        }
      })
    },
    dispose() {
      for (const g of disposables) g.dispose()
    },
  }
}

/** Verre dépoli pour isoler une fonction (vue « rayons X » partielle). */
const ghostMat = new THREE.MeshPhysicalMaterial({
  color: '#dfe4ea',
  metalness: 0.1,
  roughness: 0.35,
  transparent: true,
  opacity: 0.1,
  depthWrite: false,
})

function nonIndexedUV(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2))
  // les groupes de matériaux sont perdus à la fusion non indexée : on les recrée
  if (!n.groups.length) n.addGroup(0, n.getAttribute('position').count, 0)
  return n
}

/** Impression du cadran : minuterie chemin de fer + inscriptions. */
function dialPrint(radius: number) {
  const px = 2048
  const c = document.createElement('canvas')
  c.width = c.height = px
  const g = c.getContext('2d')!
  const k = px / (2 * radius)
  g.translate(px / 2, px / 2)
  g.fillStyle = '#fff'
  g.strokeStyle = '#fff'
  const draw = () => {
    g.clearRect(-px / 2, -px / 2, px, px)
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU
      const five = i % 5 === 0
      g.save()
      g.rotate(a)
      g.fillRect(-(five ? 0.07 : 0.035) * k, -(radius - 0.35) * k, (five ? 0.14 : 0.07) * k, (five ? 0.75 : 0.5) * k)
      g.restore()
    }
    g.lineWidth = 0.03 * k
    g.beginPath()
    g.arc(0, 0, (radius - 0.95) * k, 0, TAU)
    g.stroke()
    g.textAlign = 'center'
    g.font = `500 ${0.62 * k}px "Cormorant Garamond", Georgia, serif`
    g.fillText('AUTOMATIQUE', 0, 5.2 * k)
    g.font = `400 ${0.42 * k}px "Inter", Helvetica, sans-serif`
    g.fillText('25 RUBIS', 0, 6.1 * k)
  }
  draw()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 8
  if (typeof document !== 'undefined' && document.fonts) {
    document.fonts.ready.then(() => {
      draw()
      t.needsUpdate = true
    })
  }
  return t
}

export { lathe }
