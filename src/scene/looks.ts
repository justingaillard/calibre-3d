import type { Look } from '../three/appearance'
import type { PartRef } from '../three/buildMovement'
import type { useViewer } from '../store'

type State = ReturnType<typeof useViewer.getState>

/**
 * Pièces laissées pleines dans la vue « échappement ». Elle se regarde côté cadran,
 * platine en verre : roue et ancre passent alors devant la serge du balancier.
 */
export const ESCAPEMENT_PARTS = new Set(['escape', 'ancre', 'balancier', 'spiral', 'glide', 'motor', 'bobines', 'bobine', 'circuit', 'quartz'])

/**
 * Rendu d'une pièce selon l'état de l'interface. Ordre de priorité :
 * masquage > sélection > isolement > vue échappement > transmission > rayons X.
 */
export function lookOf(p: PartRef, st: State): Look {
  const sub = p.subassembly
  const structure = sub === 'bati' || p.id === 'cadran'
  if (p.id === 'cadran' && !st.show.dial) return 'hidden'
  if (sub === 'bati' && p.id !== 'platine' && !st.show.bridges) return 'hidden'
  if (sub === 'automatique' && !st.show.rotor) return 'hidden'
  if (st.hidden[sub] && p.id !== 'platine') return 'hidden'
  if (st.selected) return p.id === st.selected ? 'solid' : 'ghost'
  if (st.isolate) return sub === st.isolate ? (st.flow ? 'tint' : 'solid') : 'ghost'
  if (st.focus === 'escapement') {
    // le cadran et les aiguilles voileraient la vue côté cadran
    if (sub === 'affichage') return 'hidden'
    return ESCAPEMENT_PARTS.has(p.id) ? 'solid' : 'ghost'
  }
  if (st.flow) return structure ? 'ghost' : 'tint'
  if (st.xray) return structure ? 'ghost' : 'solid'
  return 'solid'
}
