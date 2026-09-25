import { deriveWatch } from '../engine/derive'
import generic from './generic-2824'

/**
 * Rolex Submariner Date — calibre 3235 (reconstitution provisoire).
 * La phase 4 donnera au 3235 sa propre implantation (échappement Chronergy ajouré,
 * pont de balancier traversant). En attendant : même architecture automatique à
 * ancre suisse 4 Hz que la référence, avec les caractéristiques publiques du 3235.
 */
export default deriveWatch(generic, {
  id: 'rolex-submariner-date',
  model: {
    name: 'Submariner Date',
    brand: 'Rolex',
    family: 'diver',
    year: 1969,
    complications: ['date'],
    description:
      "La montre de plongée de référence : lunette tournante unidirectionnelle graduée sur 60 minutes, étanchéité à 300 m, index luminescents lisibles sous l'eau.",
  },
  caliber: {
    name: 'Calibre 3235',
    winding: 'automatic',
    regulation: 'ancre-suisse',
    vph: 28800,
    powerReserveH: 70,
    jewels: 31,
    diameterMm: 28.5,
    heightMm: 6.0,
    year: 2015,
  },
  regulator: { ...generic.regulator, variant: 'chronergy', amplitudeFullDeg: 300, amplitudeLowDeg: 185 },
  dial: { ...generic.dial, color: 'black-lacquer' },
  exterior: {
    case: { shape: 'round', width: 41, thickness: 12.5, metal: 'steel', lugWidth: 21, crownGuards: true },
    bezel: { kind: 'diver', color: '#0b0c0e' },
    dial: { color: '#08090b', finish: 'lacquer', indices: 'diver', lume: true, date: { at: 3, magnifier: true }, text: ['300 m', 'AUTOMATIQUE'] },
    hands: { style: 'sword', color: 'steel', lume: true, seconds: 'center' },
    strap: { kind: 'bracelet' },
    crown: 'fluted',
    movementScale: 28.5 / 25.6,
  },
  approximations: [
    "Reconstitution provisoire : implantation du mouvement de référence, mise à l'échelle du diamètre réel du 3235 (28,5 mm). L'implantation propre arrive en phase 4.",
    'Spiral bleu type Parachrom (couche d’oxyde) ; roue et ancre Chronergy non encore ajourées.',
    'Caractéristiques publiques : 28 800 alt/h, 70 h de réserve, 31 rubis, introduit en 2015.',
  ],
})
