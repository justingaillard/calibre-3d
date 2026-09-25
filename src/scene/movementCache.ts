import { compileWatch, type CompiledMovement } from '../engine/compile'
import type { MovementSim } from '../engine/movement'
import type { WatchDefinition } from '../engine/types'
import { buildMovement, type MovementModel } from '../three/buildMovement'
import type { Quality } from '../three/materials'

/**
 * Mouvements construits, partagés entre la vitrine (transition) et le visualiseur :
 * le même objet 3D passe de la boîte au visualiseur, sans reconstruction.
 */
const cache = new Map<string, { cm: CompiledMovement; model: MovementModel }>()
const MAX = 3

export function getMovement(def: WatchDefinition, quality: Quality) {
  const key = `${def.id}:${quality}`
  let hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const t = performance.now()
  const cm = compileWatch(def)
  const model = buildMovement(cm, quality)
  if (import.meta.env.DEV) console.info(`[calibre] mouvement ${def.id} construit en ${(performance.now() - t).toFixed(0)} ms`)
  hit = { cm, model }
  cache.set(key, hit)
  while (cache.size > MAX) {
    const [oldKey, old] = cache.entries().next().value as [string, { model: MovementModel }]
    cache.delete(oldKey)
    old.model.root.removeFromParent()
    old.model.dispose()
  }
  return hit
}

/**
 * Simulation transmise d'un écran à l'autre : la montre qu'on ouvre continue de
 * battre dans le visualiseur (et inversement quand on la referme).
 */
export const handoff: { sim: MovementSim | null } = { sim: null }
