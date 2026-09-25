import { type CatalogEntry, type ExteriorDef, type ShowcaseEntry, type WatchDefinition, hasMovement } from '../engine/types'

/**
 * Découverte automatique : tout fichier `src/watches/*.ts` (hors index) exportant
 * par défaut une définition est ajouté au catalogue. Aucun code moteur à toucher.
 */
const modules = import.meta.glob<{ default: CatalogEntry }>(['./*.ts', '!./index.ts'], { eager: true })

/** Ordre de la vitrine : priorités de l'utilisateur d'abord. */
const ORDER = ['rolex-submariner-date', 'cartier-tank-louis', 'generic-2824']

export const catalog: CatalogEntry[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => {
    const ia = ORDER.indexOf(a.id)
    const ib = ORDER.indexOf(b.id)
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    return a.id.localeCompare(b.id)
  })

/** Montres dont le mouvement est modélisé (celles-ci passent tous les tests cinématiques). */
export const watches: WatchDefinition[] = catalog.filter(hasMovement)

/** Habillage sobre pour une montre dont le fichier ne décrit pas l'extérieur. */
function defaultExterior(e: CatalogEntry): ExteriorDef {
  const c = e.caliber
  return {
    case: { shape: 'round', width: Math.max(36, Math.round(c.diameterMm + 13)), thickness: Math.max(9, c.heightMm + 5.5), metal: 'steel', lugWidth: 20 },
    bezel: { kind: 'plain' },
    dial: { color: '#dfe2e7', finish: 'sunburst', indices: 'baton' },
    hands: { style: 'dauphine', color: 'steel', seconds: hasMovement(e) && !e.hands.seconds ? 'none' : 'center' },
    strap: { kind: 'leather', color: '#1c1512' },
  }
}

/** Montres de la vitrine, dans l'ordre du catalogue. */
export const vitrine: ShowcaseEntry[] = catalog.map((e) => (e.exterior ? (e as ShowcaseEntry) : { ...e, exterior: defaultExterior(e) }))

export const entryById = (id: string) => vitrine.find((w) => w.id === id)
export const watchById = (id: string) => watches.find((w) => w.id === id)
