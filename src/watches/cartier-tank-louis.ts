import { deriveWatch } from '../engine/derive'
import generic from './generic-2824'

/**
 * Cartier Tank Louis Cartier — calibre manuel 1917 MC (reconstitution provisoire).
 * Mouvement à remontage manuel : pas de masse oscillante ni d'inverseur, on remonte
 * par la couronne. Deux aiguilles seulement, comme sur le modèle.
 */
export default deriveWatch(generic, {
  id: 'cartier-tank-louis',
  model: {
    name: 'Tank Louis Cartier',
    brand: 'Cartier',
    family: 'dress-rect',
    year: 1922,
    description:
      "Montre habillée rectangulaire, dessinée d'après la silhouette d'un char vu du dessus. Beaucoup de Tank sont à quartz ; celle-ci est mécanique à remontage manuel : aucun rotor, on remonte chaque jour par la couronne.",
  },
  caliber: {
    name: 'Calibre 1917 MC',
    winding: 'manual',
    regulation: 'ancre-suisse',
    vph: 21600,
    powerReserveH: 38,
    jewels: 20,
    diameterMm: 20,
    heightMm: 2.9,
    year: 2017,
  },
  removeArbors: ['rotor', 'reverser', 'reverser-out', 'reduction'],
  removeLinks: ['m-ratchet-reduction', 'm-rotor-reverser', 'm-reverser-reduction'],
  removeBridges: ['auto-bridge'],
  // 3 Hz : la roue de secondes doit démultiplier 12 fois (84/7) au lieu de 16 (112/7)
  components: { 'fourth.wheel': { teeth: 84 } },
  linkModules: { 'm-fourth-escape': 0.0981 },
  hands: { hours: generic.hands.hours, minutes: generic.hands.minutes },
  dial: { ...generic.dial, color: 'white-enamel' },
  exterior: {
    case: { shape: 'rect', width: 25.5, height: 33.7, thickness: 6.6, metal: 'yellow-gold', lugWidth: 20 },
    bezel: { kind: 'none' },
    dial: { color: '#f1ede4', finish: 'opaline', indices: 'roman', railway: true },
    hands: { style: 'sword', color: 'blued', seconds: 'none' },
    strap: { kind: 'alligator', color: '#3a2415' },
    crown: 'onion',
    movementScale: 20 / 25.6,
  },
  approximations: [
    "Reconstitution provisoire : mouvement de référence privé de son module automatique, passé à 3 Hz et réduit à l'échelle pour tenir dans la boîte. L'implantation propre du 1917 MC arrive en phase 4.",
    'Fréquence, nombre de rubis, dimensions et année du 1917 MC : valeurs plausibles à confirmer.',
    'En phase 4 : module à quartz simplifié en bonus, pour comparer.',
  ],
})
