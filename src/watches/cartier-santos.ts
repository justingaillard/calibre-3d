import { defineComing } from '../engine/types'

export default defineComing({
  id: 'cartier-santos',
  model: {
    name: 'Santos de Cartier',
    brand: 'Cartier',
    family: 'square',
    year: 1904,
    description: 'L’une des premières montres-bracelets pensées pour l’aviation : boîte carrée à cornes intégrées, lisible d’un coup d’œil.',
  },
  caliber: { name: 'Calibre 1847 MC', winding: 'automatic', regulation: 'ancre-suisse', vph: 28800, powerReserveH: 40, jewels: 23, diameterMm: 25.6, heightMm: 3.8, year: 2015 },
  exterior: {
    case: { shape: 'square', width: 35.1, height: 41.9, thickness: 8.8, metal: 'steel', lugWidth: 21 },
    bezel: { kind: 'none' },
    dial: { color: '#eeeae2', finish: 'opaline', indices: 'roman', railway: true },
    hands: { style: 'sword', color: 'blued', seconds: 'center', secondsColor: '#2b3d8f' },
    strap: { kind: 'bracelet' },
    crown: 'onion',
  },
  approximations: ['Rubis, hauteur et réserve du 1847 MC à confirmer ; mouvement 3D prévu en phase 4.'],
})
