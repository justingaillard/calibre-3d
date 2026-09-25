import { defineComing } from '../engine/types'

export default defineComing({
  id: 'grand-seiko-spring-drive',
  model: {
    name: 'Grand Seiko Spring Drive',
    brand: 'Grand Seiko',
    family: 'sport',
    year: 2004,
    complications: ['date', 'reserve-de-marche'],
    description: 'Un ressort mécanique entraîne le rouage, mais la cadence est tenue par un régulateur électromagnétique piloté par quartz : la trotteuse glisse sans aucun à-coup.',
  },
  caliber: { name: 'Calibre 9R65 Spring Drive', winding: 'automatic', regulation: 'spring-drive', vph: 0, powerReserveH: 72, jewels: 30, diameterMm: 30, heightMm: 5.1, year: 2004 },
  exterior: {
    case: { shape: 'round', width: 41, thickness: 12.5, metal: 'titanium', lugWidth: 21 },
    bezel: { kind: 'plain' },
    dial: { color: '#f3f4f5', finish: 'textured', indices: 'baton', date: { at: 3 }, powerReserve: true },
    hands: { style: 'dauphine', color: 'steel', seconds: 'center', secondsColor: '#2d4fa8' },
    strap: { kind: 'bracelet' },
  },
  approximations: ['Dimensions du 9R65 approximatives ; mouvement 3D prévu en phase 4.'],
})
