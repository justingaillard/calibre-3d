import { defineComing } from '../engine/types'

export default defineComing({
  id: 'omega-speedmaster',
  model: {
    name: 'Speedmaster Moonwatch',
    brand: 'Omega',
    family: 'chrono-sport',
    year: 1957,
    complications: ['chronographe'],
    description: 'Chronographe à remontage manuel, lunette tachymétrique. Son calibre actuel utilise l’échappement Co-Axial, à comparer avec l’ancre suisse.',
  },
  caliber: { name: 'Calibre 3861 Co-Axial', winding: 'manual', regulation: 'co-axial', vph: 21600, powerReserveH: 50, jewels: 26, diameterMm: 27, heightMm: 6.9, year: 2021 },
  exterior: {
    case: { shape: 'round', width: 42, thickness: 13.2, metal: 'steel', lugWidth: 20, pushers: true },
    bezel: { kind: 'tachymeter', color: '#0c0d10' },
    dial: { color: '#0d0e10', finish: 'matte', indices: 'baton', lume: true, subdials: [{ at: 3 }, { at: 6 }, { at: 9 }] },
    hands: { style: 'baton', color: 'steel', lume: true, seconds: 'center' },
    strap: { kind: 'bracelet' },
  },
  approximations: ['Hauteur et diamètre du 3861 approximatifs ; mouvement 3D prévu en phase 4.'],
})
