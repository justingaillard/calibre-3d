import type { WatchDefinition } from './types'

/**
 * Variante d'un mouvement existant : on part d'une base et on retire / remplace
 * des éléments (mobiles, liaisons, ponts). Sert aux reconstitutions provisoires
 * avant qu'un calibre ait sa propre implantation.
 */
export function deriveWatch(
  base: WatchDefinition,
  patch: Partial<WatchDefinition> & {
    removeArbors?: string[]
    removeLinks?: string[]
    removeBridges?: string[]
    /** Remplacements de composants : « axe.composant » → propriétés. */
    components?: Record<string, Record<string, unknown>>
    /** Modules de liaisons à remplacer. */
    linkModules?: Record<string, number | 'fit'>
  },
): WatchDefinition {
  const { removeArbors = [], removeLinks = [], removeBridges = [], components = {}, linkModules = {}, ...rest } = patch
  const arbors = base.arbors
    .filter((a) => !removeArbors.includes(a.id))
    .map((a) => ({
      ...a,
      components: a.components.map((c) => (components[`${a.id}.${c.id}`] ? ({ ...c, ...components[`${a.id}.${c.id}`] } as typeof c) : c)),
    }))
  const links = base.links
    .filter((l) => !removeLinks.includes(l.id))
    .map((l) => (l.kind === 'mesh' && linkModules[l.id] !== undefined ? { ...l, module: linkModules[l.id] } : l))
  const bridges = base.bridges
    .filter((b) => !removeBridges.includes(b.id))
    .map((b) => ({ ...b, holds: b.holds.filter((h) => !removeArbors.includes(h)) }))
  return { ...base, arbors, links, bridges, ...rest }
}
