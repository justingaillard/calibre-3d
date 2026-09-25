import { type CatalogEntry, type WatchDefinition, hasMovement } from '../engine/types'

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

export const entryById = (id: string) => catalog.find((w) => w.id === id)
export const watchById = (id: string) => watches.find((w) => w.id === id)
