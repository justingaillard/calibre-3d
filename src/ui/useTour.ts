import { useMemo } from 'react'
import { useViewer } from '../store'
import { buildTour } from './tour'

/** Étapes de la visite guidée du mouvement affiché. */
export function useTour() {
  const movement = useViewer((s) => s.movement)
  return useMemo(() => (movement ? buildTour(movement.cm) : []), [movement])
}
