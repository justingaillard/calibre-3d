import type { CatalogEntry } from '../engine/types'
import type { Filters } from '../store'

const FAMILY: Record<Exclude<Filters['family'], 'all'>, string[]> = {
  diver: ['diver'],
  dress: ['dress-rect', 'dress-round'],
  chrono: ['chrono-sport'],
  sport: ['sport', 'generic'],
  square: ['square'],
}

export function filterCatalog(list: CatalogEntry[], f: Filters): CatalogEntry[] {
  return list.filter(
    (e) =>
      (f.winding === 'all' || e.caliber.winding === f.winding) &&
      (f.family === 'all' || FAMILY[f.family].includes(e.model.family)) &&
      (f.complication === 'all' || (e.model.complications ?? []).includes(f.complication)),
  )
}

export function frequencyLabel(e: CatalogEntry) {
  const c = e.caliber
  if (c.regulation === 'spring-drive') return 'Spring Drive · régulateur 8 Hz'
  if (c.regulation === 'quartz') return 'Quartz · 32 768 Hz'
  return `${c.vph.toLocaleString('fr-FR')} alt/h · ${(c.vph / 7200).toLocaleString('fr-FR')} Hz`
}

export const WINDING_FR = { manual: 'Manuel', automatic: 'Automatique', quartz: 'Quartz' } as const
