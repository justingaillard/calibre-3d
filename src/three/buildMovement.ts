/**
 * Assemble la scène 3D d'un mouvement compilé.
 * Le groupe racine est en « espace mouvement » (z = niveau) ; son parent doit
 * appliquer scale.z = −1 pour que le cadran soit du côté +Z du monde.
 */
import * as THREE from 'three'
import type { CompiledMovement } from '../engine/compile'
import type { MovementState } from '../engine/movement'
import { type PartInfo, type Subassembly, type WatchDefinition, withBalance } from '../engine/types'
import { type MaterialSet, type Quality, CIRCULAR_UV_RADIUS, getMaterials } from './materials'
import { dialPrint } from './dialPrint'
import { enLettres } from '../engine/fr'
import { plateOutline } from '../engine/plate'
import { escapeBlank, pinionOutline, ratchetOutline, wheelBlank, wheelOutline } from './geometry/gears'
import { buildBridges } from './geometry/bridges'
import * as P from './geometry/parts'
import { type Poly, circle, extrude, lathe, merge, roundedRect, simplify, toShapes } from './geometry/shapes'
import { engravingTexture } from './textures'
import { COAXIAL_LEVER, COMMON_PARTS, SPRING_DRIVE_CIRCUIT, buildChains, buildFlow, regulatorInfo, type Chain, type FlowEdge } from '../engine/flow'
import { type Look, applyLook } from './appearance'
import { buildFlowArrows } from './flowArrows'

export interface PartRef {
  id: string
  info: PartInfo
  subassembly: Subassembly
  objects: THREE.Object3D[]
}

export interface MovementModel {
  root: THREE.Group
  update(state: MovementState, time: number): void
  parts: Map<string, PartRef>
  flow: FlowEdge[]
  chains: Chain[]
  /** Points d'intérêt (repère mouvement, vue éclatée comprise). */
  points: { center: THREE.Vector3; escapement: THREE.Vector3; balance: THREE.Vector3 }
  /** Centre et rayon d'une pièce (repère mouvement, vue éclatée comprise). */
  partBounds(id: string): { center: THREE.Vector3; radius: number } | null
  /** Rendu de chaque pièce : plein, fantôme, teinté, masqué. */
  setLooks(lookOf: (part: PartRef) => Look): void
  /** Vue éclatée 0 → 1 : les pièces s'écartent le long de leurs axes, par couches. */
  setExplode(e: number): void
  explodeHeight(e: number): number
  /** Niveau du milieu de la pile éclatée (pour cadrer). */
  explodeCenter(e: number): number
  showFlow(visible: boolean, highlight?: string | null, partVisible?: (id: string) => boolean): void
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

  const mesh = (g: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], parent: THREE.Object3D = root) => {
    disposables.push(g)
    const m = new THREE.Mesh(g, mat)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  const register = (id: string, info: PartInfo | null, sub: Subassembly | null, ...objs: THREE.Object3D[]) => {
    const common = COMMON_PARTS[id]
    const ref = parts.get(id) ?? { id, info: info ?? common.info, subassembly: sub ?? common.subassembly, objects: [] }
    ref.objects.push(...objs)
    parts.set(id, ref)
    for (const o of objs) o.traverse((c) => (c.userData.partId = id))
  }

  const outline = plateOutline(def, 256).map(([x, y]) => [x, y] as [number, number])
  const bridges = buildBridges(cm)
  const t2 = performance.now()
  const holderTop = new Map<string, number>()
  const holderBridge = new Map<string, string>()
  for (const b of bridges)
    for (const p of b.pivots) {
      holderTop.set(p.id, b.def.level[1])
      holderBridge.set(p.id, b.def.id)
    }
  /** Objets à rattacher à un pont (pierres serties) une fois celui-ci enregistré. */
  const bridgeExtras = new Map<string, THREE.Object3D[]>()
  const attachToBridge = (pivot: string, obj: THREE.Object3D) => {
    const b = holderBridge.get(pivot)
    if (!b) return
    bridgeExtras.set(b, [...(bridgeExtras.get(b) ?? []), obj])
  }

  // ------------------------------------------------------------ platine
  const [pl0, pl1] = def.plate.level
  const plate = mesh(extrude(toShapes([outline]), pl0, pl1, { bevel: 0.1 }), [M.rhodiumPerlage, M.rhodiumPolished])
  register('platine', null, null, plate)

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
          const r = def.regulator
          if (cm.coaxial) {
            // co-axial : grande roue et petite roue co-axiale sur le même axe
            const w = P.coAxialWheels(cm.coaxial.geometry, d.level)
            obj = mesh(w.large, [M.steelSatin, M.steelPolished], g)
            const upper = mesh(w.small, [M.steelSatin, M.steelPolished], g)
            upper.rotation.z = c.offset
            mesh(w.hub, M.steelPolished, g)
          } else if (cm.lever && r.type === 'swiss-lever') {
            const eg = cm.lever.geometry
            // Chronergy : roue ajourée (moins d'inertie), en nickel-phosphore
            const blank = escapeBlank(eg.tooth, r.escapeTeeth, eg.rootRadius, 0.08, r.variant === 'chronergy' || r.variant === 'silicium')
            // silicium : pièce gravée (flancs vifs, reflets irisés)
            const si = r.variant === 'silicium'
            obj = mesh(extrude(toShapes([blank.outline], blank.holes), d.level[0], d.level[1], { bevel: si ? 0.004 : 0.012 }), si ? [M.silicon, M.silicon] : [M.steelSatin, M.steelPolished], g)
          }
          break
        }
        case 'glide-wheel': {
          // Spring Drive : rotor aimanté de la génératrice (bras fins en acier, aimants en couronne)
          obj = mesh(P.balanceGeometry(d.radius, d.level[1] - 0.12, d.level[1], 6), M.steelPolished, g)
          mesh(extrude(toShapes([circle(0, 0, d.radius * 0.62, 64)], [circle(0, 0, d.radius * 0.3, 48)]), d.level[0], d.level[1] - 0.12, { bevel: 0.02 }), M.magnet, g)
          break
        }
        case 'motor-rotor': {
          // quartz : petit aimant cylindrique (bipolaire) sur son pignon
          obj = mesh(extrude(toShapes([circle(0, 0, d.radius, 48)], [circle(0, 0, 0.1, 16)]), d.level[0], d.level[1], { bevel: 0.03 }), M.magnet, g)
          break
        }
        case 'rotor': {
          const rg = P.rotorGeometry(d.radius, d.level)
          // masse en or massif (micro-rotor) ou en métal lourd rhodié
          const gold = d.material === 'gold'
          obj = mesh(rg.plate, gold ? [M.gold, M.gold] : [M.rotor, M.rhodiumPolished], g)
          mesh(rg.rim, gold ? [M.gold, M.gold] : [M.rhodiumPolished, M.rhodiumPolished], g)
          // gravure proportionnée à la masse (un micro-rotor n'a de place que pour une ligne)
          const k = d.radius / 13.5
          const eng = engravingTexture(
            k > 0.6
              ? [
                  { text: `${enLettres(def.caliber.jewels).toUpperCase()} RUBIS`, radius: 8.4 * k, size: 0.95 * k, startDeg: 0 },
                  { text: 'AUTOMATIQUE', radius: 6.6 * k, size: 0.7 * k, startDeg: 0 },
                ]
              : [{ text: `${enLettres(def.caliber.jewels).toUpperCase()} RUBIS`, radius: 0.66 * d.radius, size: 0.1 * d.radius, startDeg: 0 }],
            d.radius,
          )
          const decal = new THREE.Mesh(new THREE.PlaneGeometry(2 * d.radius, 2 * d.radius), M.engravingGold.clone())
          ;(decal.material as THREE.MeshPhysicalMaterial).alphaMap = eng
          ;(decal.material as THREE.MeshPhysicalMaterial).transparent = false
          // lu depuis le côté ponts : l'image est retournée
          decal.scale.x = -1
          // le texte doit tomber sur la masse (côté +X du rotor), lisible quand elle pend
          decal.rotation.z = Math.PI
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
          own.push(inner, ballsGroup)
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
      if (top !== undefined) attachToBridge(a.def.id, addJewel(a.pos[0], a.pos[1], top))
      if (a.def.span[0] <= 0.05 && !isRotor) register('platine', null, null, addJewel(a.pos[0], a.pos[1], pl0, root, true))
    }
    // toutes les pièces créées dans le groupe du mobile lui appartiennent (vis, couvercle, masse…)
    for (const ch of g.children) if (!own.includes(ch)) own.push(ch)
    register(a.def.id, a.def.info, a.def.subassembly, ...own)
    arborGroups.push({ g, index: a.index })
  }

  // ------------------------------------------------------------ régulateur
  const reg = def.regulator
  const { E: ePos, P: pPos, B: bPos, gamma } = cm.frame
  /** Mise à jour des pièces du régulateur à chaque image. */
  let updateRegulator: (s: MovementState) => void = () => {}
  /** Points de cadrage « échappement » / « balancier » et pièces qui les portent en vue éclatée. */
  let escFocus: [number, number, number]
  let balFocus: [number, number, number]
  let escPart = 'ancre'
  let balPart = 'balancier'
  if (withBalance(reg)) {
    // ---- balancier-spiral (ancre suisse et co-axial)
    const lever = cm.lever?.geometry
    const coax = cm.coaxial?.geometry
    const pinRadius = lever?.pinRadius ?? coax!.pinRadius
    const balanceGroup = new THREE.Group()
    balanceGroup.position.set(bPos[0], bPos[1], 0)
    root.add(balanceGroup)
    const balWheel = mesh(P.balanceGeometry(reg.balanceRadius, reg.level.balance[0], reg.level.balance[1], reg.balanceArms ?? 3), M.glucydur, balanceGroup)
    // balancier à inertie variable : écrous d'or vissés dans la serge (pas de raquette)
    const nuts: THREE.Object3D[] = []
    for (let i = 0; i < (reg.inertiaNuts ?? 0); i++) {
      const a = Math.PI / 4 + (i / (reg.inertiaNuts ?? 1)) * TAU
      const rimW = Math.max(0.36, reg.balanceRadius * 0.085)
      const r = reg.balanceRadius - rimW - 0.2
      const nut = mesh(P.inertiaNutGeometry(reg.level.balance[0] + 0.01, reg.level.balance[1] - 0.01), M.gold, balanceGroup)
      nut.position.set(r * Math.cos(a), r * Math.sin(a), 0)
      nut.rotation.z = a
      nuts.push(nut)
    }
    const roller = mesh(coax ? P.slimRollerGeometry(pinRadius, reg.level.roller) : P.rollerGeometry(pinRadius, reg.level.roller), M.steelSatin, balanceGroup)
    const pin = mesh(P.impulsePinGeometry(pinRadius, reg.level.roller), M.ruby, balanceGroup)
    const rollerParts: THREE.Object3D[] = [roller, pin]
    if (coax) {
      // l'ellipse regarde l'ancre (hors de l'axe roue–balancier) au point mort
      roller.rotation.z = pin.rotation.z = coax.pinAngle + Math.PI / 2
      // plateau d'impulsion : sa pierre reçoit directement les dents de la grande roue
      const ir = P.coAxialRoller(coax, reg.level.escape)
      rollerParts.push(mesh(ir.disc, M.steelSatin, balanceGroup), mesh(ir.stone, M.ruby, balanceGroup))
    }
    const cockTop = holderTop.get('@balance') ?? 2.95
    // support du balancier : coq (un pied) ou pont traversant (deux pieds)
    const cockDef = def.bridges.find((b) => b.holds.includes('@balance'))
    const cockBottom = cockDef?.level[0] ?? 2.45
    const balStaff = mesh(P.staffGeometry(0.2, cockTop + 0.05, 0.1), M.steelPolished, balanceGroup)
    const hsZ0 = reg.level.balance[1] + 0.05
    const hsZ1 = Math.min(cockBottom - 0.03, hsZ0 + 0.13)
    const collet = mesh(P.tubeGeometry(0.1, 0.4, hsZ0 - 0.02, hsZ1 + 0.01), M.steelPolished, balanceGroup)
    const extraInfo = regulatorInfo(reg)
    register('balancier', extraInfo.balancier ?? null, null, balWheel, balStaff, collet, ...rollerParts, ...nuts)

    const hsFrame = new THREE.Group()
    hsFrame.position.set(bPos[0], bPos[1], 0)
    hsFrame.rotation.z = gamma
    root.add(hsFrame)
    const hairspring = new P.Hairspring(0.42, reg.balanceRadius * 0.56, reg.hairspringTurns, hsZ0, hsZ1)
    const hsMat = reg.hairspring === 'parachrom' ? M.parachrom : reg.hairspring === 'silicium' ? M.silicon : M.nivarox
    const hsMesh = mesh(hairspring.geometry, hsMat, hsFrame)
    const stud = mesh(new THREE.CylinderGeometry(0.16, 0.16, cockBottom - hsZ0 + 0.02, 16).rotateX(Math.PI / 2), M.steelPolished, hsFrame)
    const [sx, sy] = hairspring.studPoint
    stud.position.set(sx, sy, (cockBottom + hsZ0) / 2)
    register('spiral', extraInfo.spiral ?? null, null, hsMesh, stud)

    // amortisseur (+ raquette pour un balancier réglé par la longueur active du spiral)
    const shock = P.shockAbsorber(cockTop)
    const shockGroup = new THREE.Group()
    shockGroup.position.set(bPos[0], bPos[1], 0)
    shockGroup.rotation.z = gamma + 0.4
    root.add(shockGroup)
    const setting = mesh(shock.setting, M.steelPolished, shockGroup)
    const cap = mesh(shock.cap, M.ruby, shockGroup)
    const lyre = mesh(shock.lyre, M.gold, shockGroup)
    register('amortisseur', null, null, setting, cap, lyre)
    if (!reg.inertiaNuts) {
      const indexArm = mesh(
        extrude(toShapes([...P.union([circle(0, 0, 1.05, 48), ...P.capsule([0, 0], [0, 3.6], 0.3), ...P.capsule([0, 0], [0, -1.6], 0.5)])], [circle(0, 0, 0.74, 48)]), cockTop, cockTop + 0.07, { bevel: 0.02 }),
        [M.steelPolished, M.steelPolished],
        shockGroup,
      )
      const cockFoot = cockDef?.feet[0]
      if (cockFoot) indexArm.rotation.z = Math.atan2(cockFoot[1] - bPos[1], cockFoot[0] - bPos[0]) - Math.PI / 2 - (gamma + 0.4) + 0.12
      register('raquette', null, null, indexArm)
    }

    // ---- ancre
    const palletGroup = new THREE.Group()
    palletGroup.position.set(pPos[0], pPos[1], 0)
    root.add(palletGroup)
    let leverRot = gamma
    if (lever) {
      const fork = P.palletFork(lever, reg.level.escape)
      const si = reg.type === 'swiss-lever' && reg.variant === 'silicium'
      const forkBody = mesh(fork.body, si ? [M.silicon, M.silicon] : [M.steelSatin, M.steelPolished], palletGroup)
      const stones = mesh(fork.stones, M.ruby, palletGroup)
      const palletStaff = mesh(P.staffGeometry(0, 1.3, 0.075), M.steelPolished, palletGroup)
      register('ancre', null, null, forkBody, stones, palletStaff)
      // goupilles de limitation (butées)
      const frameRot = (x: number, y: number): [number, number] => [Math.cos(gamma) * x - Math.sin(gamma) * y, Math.sin(gamma) * x + Math.cos(gamma) * y]
      for (const side of [1, -1]) {
        const psi = side * lever.bankingRad
        const along = 1.35
        const off = 0.14 + 0.07
        const lx = -Math.sin(psi) * along + side * -Math.cos(psi) * off
        const ly = Math.cos(psi) * along + side * -Math.sin(psi) * off
        const [wx, wy] = frameRot(lx, ly)
        const bank = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.25, 16).rotateX(Math.PI / 2).translate(0, 0, 0.62), M.steelPolished)
        bank.position.set(pPos[0] + wx, pPos[1] + wy, 0)
        register('ancre', null, null, bank)
      }
    } else if (coax) {
      // ancre co-axiale : deux palettes de repos sur la grande roue, une palette d'impulsion
      // au niveau de la petite roue, fourchette vers le balancier
      leverRot = gamma
      const g = P.coAxialLever(coax, reg.level.escape)
      const body = mesh(g.body, [M.steelSatin, M.steelPolished], palletGroup)
      const stones = mesh(g.stones, M.ruby, palletGroup)
      const palletStaff = mesh(P.staffGeometry(0, 1.3, 0.075), M.steelPolished, palletGroup)
      register('ancre', COAXIAL_LEVER, null, body, stones, palletStaff)
    }
    attachToBridge('@pallet', addJewel(pPos[0], pPos[1], holderTop.get('@pallet') ?? 1.75))
    updateRegulator = (s) => {
      palletGroup.rotation.z = leverRot + s.esc.psi
      balanceGroup.rotation.z = gamma + s.esc.phi
      hairspring.update(s.esc.phi)
    }
    escFocus = [ePos[0] * 0.45 + pPos[0] * 0.45 + bPos[0] * 0.1, ePos[1] * 0.45 + pPos[1] * 0.45 + bPos[1] * 0.1, 1.0]
    balFocus = [bPos[0], bPos[1], 2.3]
  } else if (reg.type === 'spring-drive') {
    // ---- Spring Drive : stator autour de l'aimant de la roue glissante, bobines sur ses bras,
    //      bloc électronique (circuit intégré + quartz)
    const [z0, z1] = reg.level
    const gA = cm.byId.get(reg.escapeArbor)!
    const gc = gA.components.find((c) => c.def.kind === 'glide-wheel')?.def
    const gR = gc && gc.kind === 'glide-wheel' ? gc.radius : 2
    const gz = gc ? gc.level[0] : z0
    const coilZ = gz + 0.16
    const stator = statorWith(gA.pos, gR * 0.62, reg.coils, [gz + 0.06, gz + 0.26])
    const coils = reg.coils.map((c) => bobbin(c, Math.atan2(c[1] - gA.pos[1], c[0] - gA.pos[0]), coilZ, 2.0, 0.55))
    register('bobines', null, null, stator, ...coils)
    const chip = electronics(reg.chipAt, reg.quartzAt, z0)
    register('circuit', SPRING_DRIVE_CIRCUIT, null, ...chip.circuit)
    register('quartz', null, null, ...chip.quartz)
    escFocus = [gA.pos[0], gA.pos[1], z1]
    balFocus = [gA.pos[0], gA.pos[1], z1]
    escPart = balPart = reg.escapeArbor
  } else {
    // ---- quartz : pile, moteur pas à pas (stator + bobine), bloc électronique
    const [z0, z1] = reg.level
    // boîtier inox satiné (un poli miroir renverrait toute la tente lumineuse : pile blanche)
    const cell = mesh(lathe([[0.001, z0], [reg.batteryRadius - 0.15, z0], [reg.batteryRadius, z0 + 0.15], [reg.batteryRadius, z1 - 0.15], [reg.batteryRadius - 0.15, z1], [0.001, z1]], 96), M.steelSatin)
    cell.position.set(reg.batteryAt[0], reg.batteryAt[1], 0)
    // pôle + : disque légèrement en relief
    const cap = mesh(extrude(toShapes([circle(0, 0, reg.batteryRadius * 0.72, 64)]), z1 - 0.02, z1 + 0.03, { bevel: 0.02 }), M.rhodiumMatte)
    cap.position.set(reg.batteryAt[0], reg.batteryAt[1], 0)
    register('pile', null, null, cell, cap)
    const mA = cm.byId.get(reg.escapeArbor)!
    const mc = mA.components.find((c) => c.def.kind === 'motor-rotor')?.def
    const mR = mc && mc.kind === 'motor-rotor' ? mc.radius : 0.7
    const mz = mc ? mc.level[0] : z0
    const stator = statorWith(mA.pos, mR, [reg.coilAt], [mz + 0.02, mz + 0.22], 1.9)
    const coil = bobbin(reg.coilAt, Math.atan2(reg.coilAt[1] - mA.pos[1], reg.coilAt[0] - mA.pos[0]), mz + 0.12, 3.0, 0.55)
    register('bobine', null, null, stator, coil)
    const chip = electronics(reg.chipAt, reg.quartzAt, z0)
    register('circuit', null, null, ...chip.circuit)
    register('quartz', null, null, ...chip.quartz)
    escFocus = [mA.pos[0], mA.pos[1], z0 + 0.7]
    balFocus = [mA.pos[0], mA.pos[1], z0 + 0.7]
    escPart = balPart = reg.escapeArbor
  }

  /**
   * Stator en alliage magnétique doux : une couronne autour de l'aimant du rotor et un bras vers
   * chaque bobine (le flux passe dans le bras, à travers la bobine).
   */
  function statorWith(at: readonly [number, number], magnetR: number, coils: readonly (readonly [number, number])[], lv: [number, number], armExtra = 1.2) {
    const [gx, gy] = at
    const polys: Poly[] = [circle(gx, gy, magnetR + 0.7, 96)]
    for (const c of coils) {
      const a = Math.atan2(c[1] - gy, c[0] - gx)
      const d = Math.hypot(c[0] - gx, c[1] - gy)
      polys.push(...P.capsule([gx + (magnetR + 0.4) * Math.cos(a), gy + (magnetR + 0.4) * Math.sin(a)], [gx + (d + armExtra) * Math.cos(a), gy + (d + armExtra) * Math.sin(a)], 0.3))
    }
    return mesh(extrude(toShapes(P.union(polys), [circle(gx, gy, magnetR + 0.08, 96)]), lv[0], lv[1], { bevel: 0.03 }), M.magnet)
  }

  /** Bobine : fil de cuivre sur une carcasse à joues noires, couchée le long de son bras. */
  function bobbin(at: readonly [number, number], axis: number, z: number, length: number, radius: number) {
    const g = new THREE.Group()
    g.position.set(at[0], at[1], z)
    g.rotation.z = axis
    root.add(g)
    mesh(new THREE.CylinderGeometry(radius, radius, length, 40, 1, true).rotateZ(Math.PI / 2), M.copper, g)
    for (const s of [-1, 1]) {
      const flange = mesh(new THREE.CylinderGeometry(radius + 0.12, radius + 0.12, 0.09, 40).rotateZ(Math.PI / 2), M.chip, g)
      flange.position.x = (s * (length + 0.09)) / 2
    }
    return g
  }

  /** Bloc électronique : circuit imprimé portant la puce, ses pistes dorées et le quartz couché. */
  function electronics(chipAt: [number, number], quartzAt: [number, number], z: number) {
    const dx = quartzAt[0] - chipAt[0]
    const dy = quartzAt[1] - chipAt[1]
    const len = Math.hypot(dx, dy)
    const g = new THREE.Group()
    g.position.set((chipAt[0] + quartzAt[0]) / 2, (chipAt[1] + quartzAt[1]) / 2, 0)
    g.rotation.z = Math.atan2(dy, dx)
    root.add(g)
    const board = mesh(extrude(toShapes([roundedRect(len + 3.4, 2.7, 0.5)]), z, z + 0.14, { bevel: 0.03 }), M.circuit, g)
    const ic = mesh(extrude(toShapes([roundedRect(1.5, 1.5, 0.12)]), z + 0.14, z + 0.46, { bevel: 0.04 }), M.chip, g)
    ic.position.x = -len / 2
    // pistes : de la puce vers le quartz et vers les bords du circuit
    const traces: THREE.BufferGeometry[] = []
    const strip = (x0: number, y0: number, x1: number, y1: number) => {
      const a = Math.atan2(y1 - y0, x1 - x0)
      const nx = -Math.sin(a) * 0.035
      const ny = Math.cos(a) * 0.035
      traces.push(extrude(toShapes([[[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]]]), z + 0.14, z + 0.155, {}))
    }
    for (const y of [-0.45, -0.15, 0.15, 0.45]) strip(-len / 2 + 0.8, y, len / 2 - 1.4, y * 0.5)
    for (const y of [-0.5, 0, 0.5]) strip(-len / 2 - 0.8, y, -len / 2 - 1.5, y * 1.8)
    const tr = traces.length ? mesh(merge(traces), M.gold, g) : null
    const capsule = mesh(new THREE.CapsuleGeometry(0.48, 2.3, 6, 24).rotateZ(Math.PI / 2), M.steelPolished, g)
    capsule.position.set(len / 2, 0, z + 0.14 + 0.48)
    return { circuit: [board, ic, ...(tr ? [tr] : [])], quartz: [capsule] }
  }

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
      const pillar = mesh(P.tubeGeometry(0.001, b.def.kind === 'cock' ? 0.9 : b.def.kind === 'balance-bridge' ? 0.75 : 0.6, 0, z0 + 0.01), M.rhodiumMatte)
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
    objs.push(...(bridgeExtras.get(b.def.id) ?? []))
    // le pont d'automatique appartient au module automatique (masqué avec lui)
    register(b.def.id, b.def.info, b.def.holds.includes('rotor') ? 'automatique' : 'bati', ...objs)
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
  register('tige', null, null, stem, crown, wp, sp)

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
    register('cliquet', null, null, click, cscrew)
  }

  // ------------------------------------------------------------ cadran & aiguilles
  const dialDef = def.dial
  const dialGroup = new THREE.Group()
  root.add(dialGroup)
  // cadran rond, ou rectangulaire pour une montre de forme (même dessin que la montre)
  const rect = dialDef.rect
  const half = rect ? Math.max(...rect) / 2 : dialDef.radius
  const dialShape = rect ? roundedRect(rect[0], rect[1], Math.min(...rect) * 0.06) : circle(0, 0, dialDef.radius, 256)
  mesh(
    extrude(toShapes([dialShape], [circle(0, 0, 0.75, 32)]), dialDef.level, dialDef.level + 0.3, { bevel: 0.05, uv: 'circular', uvRadius: half }),
    [dialMaterial(M, dialDef.color), M.rhodiumPolished],
    dialGroup,
  )
  // même cadran que la montre de la vitrine : chiffres, minuterie et inscriptions
  const face = def.exterior?.dial
  const applied = !rect && (!face || face.indices === 'baton' || face.indices === 'diver')
  const indexGeos: THREE.BufferGeometry[] = []
  for (let h = 0; h < 12 && applied; h++) {
    const a = Math.PI / 2 - (h * TAU) / 12
    const bars = h === 0 ? [-0.42, 0.42] : [0]
    for (const off of bars) {
      const w = 0.3
      const r0 = dialDef.radius - 3.3
      const r1 = dialDef.radius - 1.1
      const bar: [number, number][] = [
        [r0, off - w],
        [r1, off - w],
        [r1, off + w],
        [r0, off + w],
      ]
      const rot = bar.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as [number, number])
      indexGeos.push(extrude(toShapes([rot]), dialDef.level - 0.3, dialDef.level + 0.02, { bevel: 0.1 }))
    }
  }
  if (indexGeos.length) mesh(merge(indexGeos), M.handPolished, dialGroup)
  const print = new THREE.Mesh(new THREE.PlaneGeometry(2 * half, 2 * half), M.ink.clone())
  const printMat = print.material as THREE.MeshPhysicalMaterial
  const c = def.caliber
  // petite seconde décentrée : on garde son compteur (les autres complications viendront en phase 5)
  const secArbor = def.hands.seconds ? cm.byId.get(def.hands.seconds.arbor) : undefined
  const secPos = secArbor?.pos ?? [0, 0]
  const secAt: 3 | 6 | 9 | null = Math.hypot(secPos[0], secPos[1]) < 1 ? null : Math.abs(secPos[1]) > Math.abs(secPos[0]) ? 6 : secPos[0] > 0 ? 3 : 9
  const keep = face?.subdials?.filter((sd) => sd.at === secAt)
  // l'impression d'un cadran rectangulaire se cale sur la boîte correspondante (cadran + marges)
  printMat.alphaMap = face
    ? dialPrint({ ...face, subdials: keep?.length ? keep : undefined, powerReserve: undefined, date: undefined }, half, !rect, rect ? rect[0] + 3.8 : 0, rect ? rect[1] + 4.2 : 0, quality === 'medium' ? 1024 : 2048)
    : plainDialPrint(dialDef.radius, [c.winding === 'automatic' ? 'AUTOMATIQUE' : c.winding === 'manual' ? 'REMONTAGE MANUEL' : 'QUARTZ', `${c.jewels} RUBIS`])
  printMat.color.set(DARK_DIALS.has(dialDef.color) ? '#e9ecef' : '#15171a')
  printMat.side = THREE.DoubleSide
  print.position.z = dialDef.level - 0.004
  print.receiveShadow = true
  print.userData.decal = true
  dialGroup.add(print)
  disposables.push(print.geometry)
  register('cadran', null, null, dialGroup)

  // aiguilles de la couleur de celles de la montre (acier bleui, or ou acier poli)
  const handColor = def.exterior?.hands.color
  const handMat = handColor === 'blued' ? M.bluedSteel : handColor === 'gold' ? M.gold : M.handPolished
  const hands = {
    hours: mesh(P.dauphineHand(def.hands.hours.length, def.hands.hours.level, 0.62), handMat),
    minutes: mesh(P.dauphineHand(def.hands.minutes.length, def.hands.minutes.level, 0.46), handMat),
    seconds: def.hands.seconds ? mesh(P.needleHand(def.hands.seconds.length, def.hands.seconds.level), handMat) : null,
  }
  // chaque aiguille sur son axe (petite seconde décentrée)
  for (const [h, hd] of [
    [hands.hours, def.hands.hours],
    [hands.minutes, def.hands.minutes],
    [hands.seconds, def.hands.seconds],
  ] as const) {
    const a = hd ? cm.byId.get(hd.arbor) : undefined
    if (h && a) h.position.set(a.pos[0], a.pos[1], 0)
  }
  register('aiguilles', null, null, ...([hands.hours, hands.minutes, hands.seconds].filter(Boolean) as THREE.Object3D[]))

  if (import.meta.env.DEV) console.info(`[calibre] matériaux ${(t1 - t0).toFixed(0)} ms · ponts ${(t2 - t1).toFixed(0)} ms · géométries ${(performance.now() - t2).toFixed(0)} ms`)
  // ------------------------------------------------------------ vue éclatée : couches
  // clé de niveau de chaque pièce : moyenne des composants pour un mobile, boîte englobante sinon
  const keyLevel = new Map<string, number>()
  const box = new THREE.Box3()
  const tmpBox = new THREE.Box3()
  root.updateMatrixWorld(true)
  for (const [id, p] of parts) {
    const a = cm.byId.get(id)
    const bdef = def.bridges.find((b) => b.id === id)
    if (a) {
      const lv = a.components.map((c) => (c.def.kind === 'barrel' ? (c.def.drumLevel[0] + c.def.drumLevel[1]) / 2 : (c.def.level[0] + c.def.level[1]) / 2))
      keyLevel.set(id, lv.reduce((x, y) => x + y, 0) / lv.length)
    } else if (bdef) keyLevel.set(id, (bdef.level[0] + bdef.level[1]) / 2)
    else {
      box.makeEmpty()
      for (const o of p.objects) box.union(tmpBox.setFromObject(o))
      keyLevel.set(id, (box.min.z + box.max.z) / 2)
    }
  }
  const sorted = [...keyLevel.entries()].sort((x, y) => x[1] - y[1])
  const layerOf = new Map<string, number>()
  let layer = 0
  let prev = -Infinity
  for (const [id, z] of sorted) {
    if (z - prev > 0.2) layer++
    layerOf.set(id, layer)
    prev = z
  }
  const plateLayer = layerOf.get('platine') ?? 0
  const LAYER_GAP = 2.6
  let explode = 0
  const offsetOf = (id: string) => explode * LAYER_GAP * ((layerOf.get(id) ?? plateLayer) - plateLayer)
  for (const p of parts.values()) for (const o of p.objects) o.userData.z0 = o.position.z
  const maxLayer = Math.max(...layerOf.values())
  const minLayer = Math.min(...layerOf.values())

  // bornes de chaque pièce (sans éclaté)
  const bounds = new Map<string, { center: THREE.Vector3; radius: number }>()
  for (const [id, p] of parts) {
    box.makeEmpty()
    for (const o of p.objects) box.union(tmpBox.setFromObject(o))
    if (box.isEmpty()) continue
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    bounds.set(id, { center: sphere.center.clone(), radius: sphere.radius })
  }

  // ------------------------------------------------------------ chaîne de transmission
  const flow = buildFlow(cm)
  const chains = buildChains(cm, flow)
  const arrows = buildFlowArrows(cm, flow, chains, (id) => parts.get(id)?.subassembly ?? 'finissage')
  arrows.group.visible = false
  root.add(arrows.group)

  if (import.meta.env.DEV) console.info(`[calibre] matériaux ${(t1 - t0).toFixed(0)} ms · ponts ${(t2 - t1).toFixed(0)} ms · géométries ${(performance.now() - t2).toFixed(0)} ms`)
  // ------------------------------------------------------------ mise à jour
  const stemRest = stemGroup.position.x
  const update = (s: MovementState, time: number) => {
    for (const { g, index } of arborGroups) g.rotation.z = wrap(s.angles[index])
    if (rotorGroup) rotorGroup.rotation.z = wrap(s.rotorAngle)
    if (ballsGroup) ballsGroup.rotation.z = wrap(s.rotorAngle * 0.5)
    updateRegulator(s)
    hands.hours.rotation.z = wrap(s.hands.hours)
    hands.minutes.rotation.z = wrap(s.hands.minutes)
    if (hands.seconds) hands.seconds.rotation.z = wrap(s.hands.seconds)
    stemGroup.rotation.x = wrap(s.crownAngle)
    // couronne tirée : la tige sort d'un cran (position de mise à l'heure)
    const target = stemRest + (s.hacked ? 1.1 : 0)
    stemGroup.position.x += (target - stemGroup.position.x) * 0.25
    if (click) {
      const f = ((s.windingAngle / ratchetPitch) % 1 + 1) % 1
      const lift = f < 0.85 ? f / 0.85 : (1 - f) / 0.15
      click.rotation.z = clickBase + 0.09 * lift
    }
    if (arrows.group.visible) arrows.update(time)
  }

  const toV = (p: readonly [number, number] | readonly number[], z: number) => new THREE.Vector3(p[0], p[1], z)
  // cadrage « échappement » : entre la roue et l'ancre, légèrement vers le plateau
  const escPoint = new THREE.Vector3(...escFocus)
  const balPoint = new THREE.Vector3(...balFocus)
  const points = { center: toV([0, 0], 1.5), escapement: escPoint.clone(), balance: balPoint.clone() }
  return {
    root,
    update,
    parts,
    flow,
    chains,
    points,
    partBounds(id) {
      const b = bounds.get(id)
      if (!b) return null
      return { center: b.center.clone().setZ(b.center.z + offsetOf(id)), radius: b.radius }
    },
    setLooks(lookOf) {
      for (const p of parts.values()) applyLook(p.objects, lookOf(p), p.subassembly)
    },
    setExplode(e) {
      explode = Math.max(0, Math.min(1, e))
      for (const [id, p] of parts) {
        const dz = offsetOf(id)
        for (const o of p.objects) o.position.z = (o.userData.z0 as number) + dz
      }
      points.escapement.z = escPoint.z + offsetOf(escPart)
      points.balance.z = balPoint.z + offsetOf(balPart)
      if (arrows.group.visible) arrows.rebuild(offsetOf)
    },
    explodeHeight(e) {
      return e * LAYER_GAP * (maxLayer - minLayer)
    },
    explodeCenter(e) {
      return 1.0 + e * LAYER_GAP * ((maxLayer + minLayer) / 2 - plateLayer)
    },
    showFlow(visible, highlight = null, partVisible = () => true) {
      const was = arrows.group.visible
      arrows.group.visible = visible
      if (visible && !was) arrows.rebuild(offsetOf)
      arrows.setHighlight(highlight, partVisible)
    },
    dispose() {
      for (const g of disposables) g.dispose()
      arrows.dispose()
    },
  }
}

function nonIndexedUV(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2))
  // les groupes de matériaux sont perdus à la fusion non indexée : on les recrée
  if (!n.groups.length) n.addGroup(0, n.getAttribute('position').count, 0)
  return n
}

const DARK_DIALS = new Set<WatchDefinition['dial']['color']>(['black-lacquer', 'black-matte', 'blue-sunburst'])
const dialMats = new Map<string, THREE.MeshPhysicalMaterial>()

/** Cadran du mouvement : soleillé argenté (jeu de matériaux), laqué, émaillé ou soleillé bleu. */
function dialMaterial(M: MaterialSet, color: WatchDefinition['dial']['color']) {
  if (color === 'silver-sunburst') return M.dialSunburst
  const key = `${color}:${M.dialSunburst.uuid}`
  let m = dialMats.get(key)
  if (!m) {
    if (color === 'blue-sunburst') {
      m = M.dialSunburst.clone()
      m.color.set('#1d3a78')
    } else if (color === 'black-lacquer') m = new THREE.MeshPhysicalMaterial({ color: '#08090b', metalness: 0, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.02 })
    else if (color === 'black-matte') m = new THREE.MeshPhysicalMaterial({ color: '#0c0d0f', metalness: 0, roughness: 0.78 })
    else m = new THREE.MeshPhysicalMaterial({ color: '#f1ede4', metalness: 0, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.05 })
    m.dithering = true
    dialMats.set(key, m)
  }
  return m
}

/** Impression d'un cadran sans habillage décrit : minuterie chemin de fer + inscriptions. */
function plainDialPrint(radius: number, lines: string[]) {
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
    g.fillText(lines[0] ?? '', 0, 5.2 * k)
    g.font = `400 ${0.42 * k}px "Inter", Helvetica, sans-serif`
    g.fillText(lines[1] ?? '', 0, 6.1 * k)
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
