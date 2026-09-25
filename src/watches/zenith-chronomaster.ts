import { defineComing } from '../engine/types'

export default defineComing({
  id: 'zenith-chronomaster',
  model: {
    name: 'Chronomaster',
    brand: 'Zenith',
    family: 'chrono-sport',
    year: 1969,
    complications: ['chronographe', 'date'],
    description: 'Chronographe automatique à haute fréquence : 5 Hz, soit une mesure au dixième de seconde. Roue à colonnes et embrayage horizontal.',
  },
  caliber: { name: 'El Primero', winding: 'automatic', regulation: 'ancre-suisse', vph: 36000, powerReserveH: 50, jewels: 31, diameterMm: 30, heightMm: 6.5, year: 1969 },
  exterior: {
    case: { shape: 'round', width: 38, thickness: 12.6, metal: 'steel', lugWidth: 20, pushers: true },
    bezel: { kind: 'plain' },
    dial: { color: '#e9eaec', finish: 'sunburst', indices: 'baton', subdials: [{ at: 3, color: '#3d4b63' }, { at: 6, color: '#8d939c' }, { at: 9, color: '#2b2f36' }], date: { at: 6 } },
    hands: { style: 'baton', color: 'steel', lume: true, seconds: 'center', secondsColor: '#b3261e' },
    strap: { kind: 'bracelet' },
  },
  approximations: ['Données de l’El Primero 400 (1969) ; mouvement 3D prévu en phase 4.'],
})
