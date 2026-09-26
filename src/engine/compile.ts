/**
 * Compilation d'un fichier de montre :
 *  1. placement des axes à partir des entraxes (m·(z₁+z₂)/2) ;
 *  2. propagation des rapports exacts dans le graphe de transmission ;
 *  3. calage des dentures (les dents s'imbriquent au lieu de se chevaucher) ;
 *  4. construction de l'échappement à partir de la géométrie placée.
 */
import { type Rational, ONE, mul, neg, rat, toNumber } from './rational'
import { type Vec2, angleOf, dist, deg } from './geom2d'
import { SwissLeverEscapement } from './escapement/swissLever'
import { CoAxialEscapement } from './escapement/coAxial'
import { SpringDriveRegulator } from './escapement/springDrive'
import { QuartzRegulator } from './escapement/quartz'
import type { Regulator } from './regulator'
import type { ArborDef, ComponentDef, LinkDef, WatchDefinition } from './types'

export type RootKind = 'escapement' | 'winding' | 'rotor' | 'static'

export interface CompiledComponent {
  key: string // "arbre.composant"
  def: ComponentDef
  teeth: number
  module: number
  /** Décalage angulaire de la denture par rapport à l'axe (rad). */
  offset: number
}

export interface CompiledArbor {
  def: ArborDef
  index: number
  pos: Vec2
  root: RootKind
  /** Rapport exact à la racine (rotation de l'axe / rotation de la racine). */
  ratio: Rational
  ratioN: number
  components: CompiledComponent[]
  /**
   * Axes situés après un accouplement à friction (chaussée) : ils peuvent glisser
   * pendant la mise à l'heure. `ratio` = rotation / glissement de la chaussée.
   */
  slip?: { base: string; ratio: number }
}

export interface EscapementFrame {
  E: Vec2
  P: Vec2
  B: Vec2
  /** Rotation du repère d'échappement (son +Y pointe de E vers B). */
  gamma: number
}

export interface CompiledMovement {
  def: WatchDefinition
  arbors: CompiledArbor[]
  byId: Map<string, CompiledArbor>
  links: (LinkDef & { resolvedModule?: number })[]
  /** Organe régulateur (ancre suisse, co-axial, Spring Drive, quartz). */
  escapement: Regulator
  /** Géométrie de l'ancre suisse, ou du co-axial (null pour les autres régulateurs). */
  lever: SwissLeverEscapement | null
  coaxial: CoAxialEscapement | null
  frame: EscapementFrame
  /** Tours par seconde de la racine du rouage (exact, signé : négatif = sens horaire). */
  escapeTurnsPerSecond: Rational
  /** Heures de réserve par tour d'arbre de barillet. */
  hoursPerBarrelTurn: number
  warnings: string[]
}

const toothCount = (c: ComponentDef): number => {
  switch (c.kind) {
    case 'pinion':
    case 'cannon':
      return c.leaves
    case 'escape-wheel':
    case 'rotor':
    case 'glide-wheel':
    case 'motor-rotor':
      return 0
    default:
      return c.teeth
  }
}

export function compileWatch(def: WatchDefinition): CompiledMovement {
  const warnings: string[] = []
  const byId = new Map<string, CompiledArbor>()
  def.arbors.forEach((a, index) => {
    if (byId.has(a.id)) throw new Error(`Axe dupliqué : ${a.id}`)
    byId.set(a.id, {
      def: a,
      index,
      pos: [NaN, NaN],
      root: 'static',
      ratio: ONE,
      ratioN: 1,
      components: a.components.map((c) => ({ key: `${a.id}.${c.id}`, def: c, teeth: toothCount(c), module: 0, offset: 0 })),
    })
  })
  const comp = (key: string): CompiledComponent => {
    const [a, c] = key.split('.')
    const arbor = byId.get(a)
    const found = arbor?.components.find((x) => x.def.id === c)
    if (!found) throw new Error(`Composant introuvable : ${key}`)
    return found
  }
  const arborOf = (key: string) => byId.get(key.split('.')[0])!
  const links = def.links.map((l) => ({ ...l })) as CompiledMovement['links']
  const linkById = new Map(links.map((l) => [l.id, l]))

  // --- 1. Placement ---
  const placed = (a: CompiledArbor) => !Number.isNaN(a.pos[0])
  let progress = true
  while (progress) {
    progress = false
    for (const a of byId.values()) {
      if (placed(a)) continue
      const p = a.def.place
      if ('at' in p) {
        a.pos = p.at
        progress = true
      } else if ('coaxial' in p) {
        const t = byId.get(p.coaxial)
        if (!t) throw new Error(`Axe coaxial inconnu : ${p.coaxial}`)
        if (placed(t)) {
          a.pos = t.pos
          progress = true
        }
      } else if ('between' in p) {
        const [f1, f2] = p.between.map((id) => byId.get(id))
        const [l1, l2] = p.links.map((id) => linkById.get(id))
        if (!f1 || !f2 || !l1 || !l2 || l1.kind !== 'mesh' || l2.kind !== 'mesh' || l1.module === 'fit' || l2.module === 'fit')
          throw new Error(`Placement « between » invalide pour ${a.def.id}`)
        if (placed(f1) && placed(f2)) {
          const r1 = (l1.module * (comp(l1.a).teeth + comp(l1.b).teeth)) / 2
          const r2 = (l2.module * (comp(l2.a).teeth + comp(l2.b).teeth)) / 2
          const dx = f2.pos[0] - f1.pos[0]
          const dy = f2.pos[1] - f1.pos[1]
          const dd = Math.hypot(dx, dy)
          const aa = (r1 * r1 - r2 * r2 + dd * dd) / (2 * dd)
          const h2 = r1 * r1 - aa * aa
          if (h2 < 0) throw new Error(`${a.def.id} : les deux entraxes ne se coupent pas`)
          const h = Math.sqrt(h2) * p.side
          a.pos = [f1.pos[0] + (aa * dx) / dd - (h * dy) / dd, f1.pos[1] + (aa * dy) / dd + (h * dx) / dd]
          progress = true
        }
      } else {
        const from = byId.get(p.from)
        const link = linkById.get(p.link)
        if (!from || !link || link.kind !== 'mesh') throw new Error(`Placement invalide pour ${a.def.id}`)
        if (link.module === 'fit') throw new Error(`Le lien ${link.id} sert au placement : module explicite requis`)
        if (placed(from)) {
          const ca = comp(link.a)
          const cb = comp(link.b)
          const r = (link.module * (ca.teeth + cb.teeth)) / 2
          const ang = deg(p.angleDeg)
          a.pos = [from.pos[0] + r * Math.cos(ang), from.pos[1] + r * Math.sin(ang)]
          progress = true
        }
      }
    }
  }
  for (const a of byId.values()) if (!placed(a)) throw new Error(`Axe non placé (dépendance circulaire ?) : ${a.def.id}`)

  // --- Modules & contrôle des entraxes ---
  for (const l of links) {
    if (l.kind !== 'mesh') continue
    const ca = comp(l.a)
    const cb = comp(l.b)
    const dAB = dist(arborOf(l.a).pos, arborOf(l.b).pos)
    const m = l.module === 'fit' ? (2 * dAB) / (ca.teeth + cb.teeth) : l.module
    const expected = (m * (ca.teeth + cb.teeth)) / 2
    if (Math.abs(expected - dAB) > 0.003)
      throw new Error(`Entraxe incohérent sur ${l.id} : ${dAB.toFixed(4)} mm au lieu de ${expected.toFixed(4)} mm`)
    l.resolvedModule = m
    for (const c of [ca, cb]) {
      if (c.module && Math.abs(c.module - m) > 1e-9) warnings.push(`${c.key} engrène avec deux modules différents`)
      c.module = m
    }
  }

  // --- 2. Rapports ---
  const reg = def.regulator
  const escapeArbor = byId.get(reg.escapeArbor)
  if (!escapeArbor) throw new Error(`Axe d'échappement inconnu : ${reg.escapeArbor}`)
  const roots: [CompiledArbor | undefined, RootKind][] = [
    [escapeArbor, 'escapement'],
    [def.arbors.find((a) => a.components.some((c) => c.kind === 'ratchet')) && byId.get(def.arbors.find((a) => a.components.some((c) => c.kind === 'ratchet'))!.id), 'winding'],
    [def.arbors.find((a) => a.components.some((c) => c.kind === 'rotor')) && byId.get(def.arbors.find((a) => a.components.some((c) => c.kind === 'rotor'))!.id), 'rotor'],
  ]
  const visited = new Set<string>()
  const slipBase = new Map<string, string>()
  for (const [root, kind] of roots) {
    if (!root) continue
    root.root = kind
    root.ratio = ONE
    visited.add(root.def.id)
    const queue = [root]
    while (queue.length) {
      const cur = queue.shift()!
      for (const l of links) {
        const ends = [arborOf(l.a), arborOf(l.b)]
        const i = ends.indexOf(cur)
        if (i < 0) continue
        const other = ends[1 - i]
        if (visited.has(other.def.id)) continue
        let r: Rational
        if (l.kind === 'friction') r = ONE
        else {
          const zc = comp(i === 0 ? l.a : l.b).teeth
          const zo = comp(i === 0 ? l.b : l.a).teeth
          r = neg(rat(zc, zo))
        }
        other.ratio = mul(cur.ratio, r)
        other.root = kind
        const base = l.kind === 'friction' ? other.def.id : slipBase.get(cur.def.id)
        if (base) slipBase.set(other.def.id, base)
        visited.add(other.def.id)
        queue.push(other)
      }
    }
  }
  for (const a of byId.values()) a.ratioN = toNumber(a.ratio)
  for (const [id, base] of slipBase) {
    const a = byId.get(id)!
    a.slip = { base, ratio: a.ratioN / byId.get(base)!.ratioN }
  }

  // --- 4. Régulateur (avant le calage : la roue impose sa phase) ---
  const E = escapeArbor.pos
  let escapement: Regulator
  let lever: SwissLeverEscapement | null = null
  let coaxial: CoAxialEscapement | null = null
  let frame: EscapementFrame
  let escapeTurnsPerSecond: Rational
  if (reg.type === 'swiss-lever') {
    const B = reg.balanceAt
    const dEP = SwissLeverEscapement.pivotDistance(reg.escapeRadius, reg.escapeTeeth, reg.toothLift)
    const leverLength = dist(E, B) - dEP
    if (leverLength < 1.5 || leverLength > 5) throw new Error(`Distance ancre–balancier invalide : ${leverLength.toFixed(2)} mm`)
    escapement = lever = new SwissLeverEscapement(reg, def.caliber.vph, leverLength)
    const gamma = angleOf([B[0] - E[0], B[1] - E[1]]) - Math.PI / 2
    const P: Vec2 = [E[0] - dEP * Math.sin(gamma), E[1] + dEP * Math.cos(gamma)]
    frame = { E, P, B, gamma }
    escapeTurnsPerSecond = rat(def.caliber.vph, 7200 * reg.escapeTeeth)
  } else if (reg.type === 'co-axial') {
    // sens de la roue imposé par le rouage : la trotteuse (ou les minutes) doit tourner en sens horaire
    const hand = byId.get(def.hands.seconds?.arbor ?? def.hands.minutes.arbor)
    if (!hand) throw new Error('Co-axial : axe des aiguilles introuvable')
    const dir = hand.ratioN < 0 ? 1 : -1
    escapement = coaxial = new CoAxialEscapement(reg, def.caliber.vph, E, reg.palletAt, reg.balanceAt, dir)
    const leverLength = coaxial.geometry.leverLength
    if (leverLength < 1.2 || leverLength > 5) throw new Error(`Distance ancre–balancier invalide : ${leverLength.toFixed(2)} mm`)
    frame = { E, P: coaxial.P, B: reg.balanceAt, gamma: coaxial.gamma }
    escapeTurnsPerSecond = rat(dir * def.caliber.vph, 7200 * reg.escapeTeeth)
  } else if (reg.type === 'spring-drive') {
    escapement = new SpringDriveRegulator(reg)
    frame = { E, P: E, B: E, gamma: 0 }
    escapeTurnsPerSecond = rat(reg.glideHz, 1)
  } else {
    escapement = new QuartzRegulator(reg)
    frame = { E, P: E, B: E, gamma: 0 }
    // le rotor du moteur tourne en sens horaire : vitesse négative
    escapeTurnsPerSecond = rat(-reg.stepsPerSecond * reg.stepDeg, 360)
  }
  const { gamma } = frame

  // --- 3. Calage des dentures (parcours depuis chaque racine) ---
  const escWheel = escapeArbor.components.find((c) => c.def.kind === 'escape-wheel')
  if (escWheel) escWheel.offset = gamma + (lever?.alpha0 ?? coaxial?.alpha0 ?? 0)
  const phased = new Set<string>(escWheel ? [escWheel.key] : [])
  // chaque composant non encore calé d'un axe racine est pris comme référence
  for (const a of byId.values()) for (const c of a.components) if (a.root !== 'static' && a.ratio === ONE && !phased.has(c.key)) phased.add(c.key)
  let changed = true
  while (changed) {
    changed = false
    for (const l of links) {
      if (l.kind !== 'mesh') continue
      const ca = comp(l.a)
      const cb = comp(l.b)
      const [src, dst, srcArbor, dstArbor] = phased.has(ca.key) && !phased.has(cb.key)
        ? [ca, cb, arborOf(l.a), arborOf(l.b)]
        : phased.has(cb.key) && !phased.has(ca.key)
          ? [cb, ca, arborOf(l.b), arborOf(l.a)]
          : [null, null, null, null]
      if (!src || !dst || !srcArbor || !dstArbor) continue
      const beta = angleOf([dstArbor.pos[0] - srcArbor.pos[0], dstArbor.pos[1] - srcArbor.pos[1]])
      const pa = (2 * Math.PI) / src.teeth
      const pb = (2 * Math.PI) / dst.teeth
      const fa = mod((beta - src.offset) / pa, 1)
      const fb = mod(0.5 - fa, 1)
      dst.offset = beta + Math.PI - fb * pb
      phased.add(dst.key)
      // les autres composants du même axe peuvent servir de référence ensuite
      for (const c of dstArbor.components) phased.add(c.key)
      changed = true
    }
  }

  const barrelDrum = [...byId.values()].find((a) => a.components.some((c) => c.def.kind === 'barrel'))
  const hoursPerBarrelTurn = barrelDrum ? 1 / (Math.abs(barrelDrum.ratioN) * toNumber(escapeTurnsPerSecond) * 3600) : 6

  return {
    def,
    arbors: [...byId.values()],
    byId,
    links,
    escapement,
    lever,
    coaxial,
    frame,
    escapeTurnsPerSecond,
    hoursPerBarrelTurn,
    warnings,
  }
}

const mod = (x: number, m: number) => ((x % m) + m) % m

/** Période exacte (s) d'un tour complet d'un axe entraîné par l'échappement. */
export function periodOf(cm: CompiledMovement, arborId: string): Rational {
  const a = cm.byId.get(arborId)
  if (!a || a.root !== 'escapement') throw new Error(`${arborId} n'est pas entraîné par l'échappement`)
  const turnsPerSecond = mul(a.ratio, cm.escapeTurnsPerSecond)
  return rat(turnsPerSecond.d * Math.sign(turnsPerSecond.n), Math.abs(turnsPerSecond.n))
}
