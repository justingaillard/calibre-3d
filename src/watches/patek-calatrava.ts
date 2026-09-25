import { defineComing } from '../engine/types'

export default defineComing({
  id: 'patek-calatrava',
  model: {
    name: 'Calatrava',
    brand: 'Patek Philippe',
    family: 'dress-round',
    year: 1932,
    description: 'La montre habillée ronde par excellence : boîte sobre et fine. Son calibre extra-plat loge une masse oscillante décentrée, le micro-rotor.',
  },
  caliber: { name: 'Calibre 240 (micro-rotor)', winding: 'automatic', regulation: 'ancre-suisse', vph: 21600, powerReserveH: 48, jewels: 27, diameterMm: 27.5, heightMm: 2.53, year: 1977 },
  exterior: {
    case: { shape: 'round', width: 39, thickness: 8.2, metal: 'rose-gold', lugWidth: 20 },
    bezel: { kind: 'plain' },
    dial: { color: '#efe9df', finish: 'opaline', indices: 'baton' },
    hands: { style: 'dauphine', color: 'gold', seconds: 'none' },
    strap: { kind: 'alligator', color: '#2a1a12' },
  },
  approximations: ['Mouvement 3D prévu en phase 4.'],
})
