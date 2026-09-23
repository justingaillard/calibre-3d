import type { WatchDefinition } from '../engine/types'

/**
 * Découverte automatique : tout fichier `src/watches/*.ts` (hors index) exportant
 * par défaut une définition est ajouté au catalogue. Aucun code moteur à toucher.
 */
const modules = import.meta.glob<{ default: WatchDefinition }>(['./*.ts', '!./index.ts'], { eager: true })

export const watches: WatchDefinition[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.id.localeCompare(b.id))

export const watchById = (id: string) => watches.find((w) => w.id === id)
