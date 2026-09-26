import type { CatalogEntry } from '../engine/types'
import type { Filters } from '../store'

export const ALL_FILTERS: Filters = { winding: 'all', family: 'all', complication: 'all' }

const FAMILY: Record<Exclude<Filters['family'], 'all'>, string[]> = {
  diver: ['diver'],
  dress: ['dress-rect', 'dress-round'],
  chrono: ['chrono-sport'],
  sport: ['sport', 'generic'],
  square: ['square'],
}

export function matches(e: CatalogEntry, f: Filters) {
  return (
    (f.winding === 'all' || e.caliber.winding === f.winding) &&
    (f.family === 'all' || FAMILY[f.family].includes(e.model.family)) &&
    (f.complication === 'all' || (e.model.complications ?? []).includes(f.complication))
  )
}

export function filterCatalog<T extends CatalogEntry>(list: T[], f: Filters): T[] {
  return list.filter((e) => matches(e, f))
}

export const FILTER_OPTIONS: { [K in keyof Filters]: { label: string; options: [Filters[K], string][] } } = {
  winding: {
    label: 'Remontage',
    options: [
      ['all', 'Tous remontages'],
      ['automatic', 'Automatique'],
      ['manual', 'Manuel'],
      ['quartz', 'Quartz'],
    ],
  },
  family: {
    label: 'Famille',
    options: [
      ['all', 'Toutes familles'],
      ['diver', 'Plongée'],
      ['dress', 'Habillée'],
      ['chrono', 'Chronographe'],
      ['sport', 'Sport'],
      ['square', 'Carrée'],
    ],
  },
  complication: {
    label: 'Complication',
    options: [
      ['all', 'Toutes complications'],
      ['date', 'Date'],
      ['chronographe', 'Chronographe'],
      ['reserve-de-marche', 'Réserve de marche'],
    ],
  },
}

export function frequencyLabel(e: CatalogEntry) {
  const c = e.caliber
  if (c.regulation === 'spring-drive') return 'Spring Drive · régulateur 8 Hz'
  if (c.regulation === 'quartz') return 'Quartz · 32 768 Hz'
  return `${c.vph.toLocaleString('fr-FR')} alt/h · ${(c.vph / 7200).toLocaleString('fr-FR')} Hz`
}

export const WINDING_FR = { manual: 'Manuel', automatic: 'Automatique', quartz: 'Quartz' } as const

/** Réserve de marche, ou autonomie de la pile pour une montre à quartz (en années). */
export function reserveLabel(e: CatalogEntry) {
  const c = e.caliber
  if (c.winding === 'quartz') return `≈ ${Math.round(c.powerReserveH / 8760).toLocaleString('fr-FR')} ans (pile)`
  return `${c.powerReserveH} h`
}
