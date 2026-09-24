/**
 * Flux d'énergie et fiches de pièces.
 *
 * Le graphe de transmission (compile.ts) est non orienté : il donne les rapports.
 * Ici on l'oriente dans le sens où l'énergie circule réellement :
 *  - marche : barillet → rouage → échappement → ancre → balancier, et
 *    roue de centre → chaussée (friction) → minuterie → aiguilles ;
 *  - remontage manuel : couronne → tige → roue de couronne → rochet → ressort ;
 *  - remontage automatique : rotor → inverseur → (sens unique) → réduction → rochet.
 */
import type { CompiledMovement } from './compile'
import type { PartInfo, Subassembly } from './types'
import { toNumber, mul } from './rational'

export type FlowKind = 'engrenage' | 'friction' | 'sens-unique' | 'ressort' | 'échappement' | 'impulsion' | 'contrate' | 'aiguille'

export interface FlowEdge {
  from: string
  to: string
  kind: FlowKind
  /** Lien d'engrènement d'origine (pour placer le point de contact). */
  link?: string
}

export interface Chain {
  id: string
  title: string
  subtitle: string
  /** Suite de pièces dans l'ordre du flux. */
  path: string[]
}

/** Pièces communes à tout mouvement à ancre suisse (non décrites comme « axes »). */
export const COMMON_PARTS: Record<string, { info: PartInfo; subassembly: Subassembly }> = {
  platine: {
    subassembly: 'bati',
    info: { fr: 'Platine', role: "Plaque de base du mouvement : tous les ponts et mobiles s'y appuient. Côté ponts, elle est décorée de perlage.", material: 'Maillechort rhodié' },
  },
  ancre: {
    subassembly: 'echappement',
    info: {
      fr: 'Ancre',
      tech: 'Ancre suisse à palettes',
      role: "Bascule entre deux butées au rythme du balancier. Ses deux palettes en rubis bloquent puis libèrent la roue d'échappement une dent à la fois, et renvoient au balancier une petite impulsion à chaque passage.",
      material: 'Acier, palettes en rubis synthétique',
    },
  },
  balancier: {
    subassembly: 'regulation',
    info: {
      fr: 'Balancier',
      tech: 'Balancier annulaire',
      role: "Le cœur de la montre : il oscille à fréquence fixe. La régularité de ces oscillations fait la précision de la montre ; son plateau porte la cheville qui actionne l'ancre.",
      material: 'Glucydur (alliage cuivre-béryllium)',
    },
  },
  spiral: {
    subassembly: 'regulation',
    info: {
      fr: 'Spiral',
      tech: 'Spiral plat',
      role: "Ressort très fin (quelques centièmes de mm) qui ramène le balancier vers sa position d'équilibre. Il « respire » à chaque oscillation : avec l'inertie du balancier, c'est lui qui fixe la période.",
      material: 'Alliage auto-compensateur (type Nivarox)',
    },
  },
  amortisseur: {
    subassembly: 'regulation',
    info: {
      fr: 'Amortisseur de chocs',
      tech: 'Système type Incabloc',
      role: 'Le pivot du balancier ne fait que ~0,1 mm. En cas de choc, la pierre montée sur ce ressort en lyre recule puis revient en place, ce qui évite de casser le pivot.',
      material: 'Ressort en lyre, pierre contre-pivot',
    },
  },
  raquette: {
    subassembly: 'regulation',
    info: {
      fr: 'Raquette',
      tech: 'Index de réglage',
      role: "Levier qui déplace deux goupilles le long de la dernière spire du spiral : on raccourcit ou rallonge sa longueur active pour faire avancer ou retarder la montre.",
      material: 'Acier',
    },
  },
  tige: {
    subassembly: 'remontage',
    info: {
      fr: 'Tige de remontoir et couronne',
      role: "La couronne tourne la tige. Poussée : le pignon de remontoir entraîne la roue de couronne puis le rochet. Tirée : elle arrête le balancier (stop-seconde) et fait glisser la chaussée pour la mise à l'heure.",
      material: 'Acier',
    },
  },
  cliquet: {
    subassembly: 'remontage',
    info: {
      fr: 'Cliquet',
      role: "Petit doigt qui retombe dans les dents du rochet : le ressort peut être remonté mais ne peut pas se détendre en arrière. C'est lui qui fait le « cric-cric » du remontage.",
      material: 'Acier poli',
    },
  },
  cadran: {
    subassembly: 'affichage',
    info: { fr: 'Cadran', tech: 'Cadran soleillé', role: 'Face visible de la montre. Le soleillage (brossage rayonnant) fait tourner un reflet en éventail quand on incline la montre.', material: 'Laiton argenté, vernis' },
  },
  aiguilles: {
    subassembly: 'affichage',
    info: {
      fr: 'Aiguilles',
      tech: 'Aiguilles dauphine et trotteuse',
      role: 'Chassées sur les canons de la roue des heures et de la chaussée, et sur le pivot de la roue de secondes. La trotteuse avance par petits sauts : un par alternance.',
      material: 'Laiton rhodié, facettes diamantées',
    },
  },
}

export function buildFlow(cm: CompiledMovement): FlowEdge[] {
  const edges: FlowEdge[] = []
  const arborOf = (key: string) => key.split('.')[0]
  const neighbours = (id: string) =>
    cm.links.flatMap((l) => {
      const a = arborOf(l.a)
      const b = arborOf(l.b)
      const kind: FlowKind = l.kind === 'friction' ? 'friction' : 'engrenage'
      if (a === id) return [{ to: b, kind, link: l.id }]
      if (b === id) return [{ to: a, kind, link: l.id }]
      return []
    })
  const bfs = (start: string, stop: Set<string>, seen = new Set<string>()) => {
    const q = [start]
    seen.add(start)
    while (q.length) {
      const cur = q.shift()!
      if (stop.has(cur)) continue
      for (const n of neighbours(cur)) {
        if (seen.has(n.to)) continue
        seen.add(n.to)
        edges.push({ from: cur, to: n.to, kind: n.kind, link: n.link })
        q.push(n.to)
      }
    }
  }
  const byKind = (k: string) => cm.arbors.find((a) => a.components.some((c) => c.def.kind === k))?.def.id
  const barrel = byKind('barrel')
  const ratchet = byKind('ratchet')
  const crown = byKind('crown-wheel')
  const rotor = byKind('rotor')

  if (barrel) bfs(barrel, new Set())
  const esc = cm.def.regulator.escapeArbor
  edges.push({ from: esc, to: 'ancre', kind: 'échappement' }, { from: 'ancre', to: 'balancier', kind: 'impulsion' }, { from: 'balancier', to: 'spiral', kind: 'ressort' })
  for (const h of Object.values(cm.def.hands)) if (h) edges.push({ from: h.arbor, to: 'aiguilles', kind: 'aiguille' })

  const stop = new Set(ratchet ? [ratchet] : [])
  if (crown) {
    edges.push({ from: 'tige', to: crown, kind: 'contrate' })
    bfs(crown, stop)
  }
  if (rotor) {
    bfs(rotor, new Set())
    for (const a of cm.arbors) {
      if (!a.def.oneWayFrom) continue
      edges.push({ from: a.def.oneWayFrom, to: a.def.id, kind: 'sens-unique' })
      bfs(a.def.id, stop, new Set([a.def.oneWayFrom]))
    }
  }
  if (ratchet && barrel) edges.push({ from: ratchet, to: barrel, kind: 'ressort' })
  // dédoublonnage (un même lien peut être atteint par deux sources)
  const seen = new Set<string>()
  return edges.filter((e) => {
    const k = `${e.from}>${e.to}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Chaînes pédagogiques (chemins lisibles) pour le mode « transmission ». */
export function buildChains(cm: CompiledMovement, flow: FlowEdge[]): Chain[] {
  const next = (id: string, filter: (e: FlowEdge) => boolean) => flow.find((e) => e.from === id && filter(e))?.to
  const walk = (start: string, until: (id: string) => boolean, filter: (e: FlowEdge) => boolean = () => true) => {
    const path = [start]
    let cur: string | undefined = start
    while (cur && !until(cur) && path.length < 20) {
      cur = next(cur, filter)
      if (cur && !path.includes(cur)) path.push(cur)
      else break
    }
    return path
  }
  const byKind = (k: string) => cm.arbors.find((a) => a.components.some((c) => c.def.kind === k))?.def.id
  const chains: Chain[] = []
  const barrel = byKind('barrel')
  const esc = cm.def.regulator.escapeArbor
  if (barrel) {
    // rouage : on suit la branche qui mène à l'échappement
    const toEsc = (id: string): string[] | null => {
      if (id === esc) return [id]
      for (const e of flow.filter((f) => f.from === id && f.kind === 'engrenage')) {
        const rest = toEsc(e.to)
        if (rest) return [id, ...rest]
      }
      return null
    }
    const going = toEsc(barrel)
    if (going) chains.push({ id: 'marche', title: 'Marche', subtitle: 'Du ressort au balancier', path: [...going, 'ancre', 'balancier'] })
    const cannon = flow.find((e) => e.kind === 'friction')
    if (cannon) {
      const motion = walk(cannon.to, (id) => id === 'aiguilles')
      const hourArbor = cm.def.hands.hours.arbor
      const path = [cannon.from, ...motion.filter((x) => x !== 'aiguilles')]
      if (!path.includes(hourArbor)) path.push(hourArbor)
      chains.push({ id: 'affichage', title: 'Affichage', subtitle: 'Du rouage aux aiguilles', path: [...path, 'aiguilles'] })
    }
  }
  const ratchet = byKind('ratchet')
  const crown = byKind('crown-wheel')
  if (crown && ratchet && barrel) chains.push({ id: 'manuel', title: 'Remontage manuel', subtitle: 'De la couronne au ressort', path: ['tige', crown, ratchet, barrel] })
  const rotor = byKind('rotor')
  if (rotor && ratchet && barrel) {
    const rev = cm.arbors.find((a) => a.def.oneWayFrom)
    if (rev) {
      const tail = walk(rev.def.id, (id) => id === ratchet, (e) => e.kind === 'engrenage')
      chains.push({ id: 'automatique', title: 'Remontage automatique', subtitle: 'Du poignet au ressort', path: [rotor, rev.def.oneWayFrom!, ...tail, barrel] })
    }
  }
  return chains
}

export interface PartSheet {
  id: string
  info: PartInfo
  subassembly: Subassembly
  teeth: { label: string; count: number; module?: number }[]
  speed?: string
  drivenBy: string[]
  drives: string[]
}

const fmtPeriod = (s: number) => {
  if (s < 1) return `${(1 / s).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} tours/s`
  if (s < 90) return `1 tour en ${s.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} s`
  if (s < 5400) return `1 tour en ${(s / 60).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} min`
  return `1 tour en ${(s / 3600).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h`
}

const COMPONENT_LABEL: Record<string, string> = {
  wheel: 'Roue',
  pinion: 'Pignon',
  barrel: 'Denture du barillet',
  ratchet: 'Rochet',
  'crown-wheel': 'Roue',
  cannon: 'Pignon de chaussée',
  'hour-wheel': 'Roue',
}

export function partSheet(cm: CompiledMovement, flow: FlowEdge[], id: string, info: PartInfo, subassembly: Subassembly): PartSheet {
  const a = cm.byId.get(id)
  const teeth: PartSheet['teeth'] = []
  let speed: string | undefined
  if (a) {
    for (const c of a.components) {
      if (c.def.kind === 'escape-wheel') teeth.push({ label: 'Dents en massue', count: cm.def.regulator.escapeTeeth })
      else if (c.teeth > 0) teeth.push({ label: COMPONENT_LABEL[c.def.kind] ?? c.def.kind, count: c.teeth, module: c.module || undefined })
    }
    if (a.root === 'escapement') {
      const tps = Math.abs(toNumber(mul(a.ratio, cm.escapeTurnsPerSecond)))
      speed = fmtPeriod(1 / tps)
    } else if (a.root === 'winding') speed = 'Tourne seulement pendant le remontage'
    else if (a.root === 'rotor') speed = 'Suit les mouvements du poignet'
  } else if (id === 'balancier') {
    const hz = cm.def.caliber.vph / 7200
    speed = `${hz.toLocaleString('fr-FR')} oscillations/s · ${cm.def.caliber.vph.toLocaleString('fr-FR')} alternances/h`
  } else if (id === 'ancre') {
    speed = `Bascule ${(cm.def.caliber.vph / 3600).toLocaleString('fr-FR')} fois par seconde`
  } else if (id === 'spiral') {
    speed = `${cm.def.regulator.hairspringTurns} spires`
  }
  return {
    id,
    info,
    subassembly,
    teeth,
    speed,
    drivenBy: flow.filter((e) => e.to === id).map((e) => e.from),
    drives: flow.filter((e) => e.from === id).map((e) => e.to),
  }
}
