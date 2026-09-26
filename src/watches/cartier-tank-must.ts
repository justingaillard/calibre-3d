import { defineWatch } from '../engine/types'

/**
 * Cartier Tank Must (relancée en 2021) — mouvement à quartz « haute autonomie ».
 * Ni ressort ni balancier : une pile alimente un circuit intégré ; un diapason de quartz vibre
 * 32 768 fois par seconde ; le circuit divise cette fréquence par 2¹⁵ et envoie une impulsion par
 * seconde à la bobine d'un moteur pas à pas, dont le rotor aimanté fait un demi-tour à chaque
 * impulsion. Le rouage démultiplie ensuite jusqu'aux aiguilles. Pile d'environ 8 ans annoncée.
 * Le calibre n'est pas publié par Cartier : mouvement reconstitué, typique d'un quartz de qualité.
 */
export default defineWatch({
  id: 'cartier-tank-must',
  model: {
    name: 'Tank Must',
    brand: 'Cartier',
    family: 'dress-rect',
    year: 1977,
    description:
      "La Tank en acier, réinterprétée en 2021 : même silhouette de char vu du dessus, animée cette fois par un mouvement à quartz haute autonomie. À comparer avec la Tank Louis mécanique : même boîte, tout autre moteur.",
  },
  caliber: {
    name: 'Quartz haute autonomie',
    winding: 'quartz',
    regulation: 'quartz',
    vph: 0,
    powerReserveH: 70080,
    jewels: 5,
    diameterMm: 17,
    heightMm: 2.5,
    year: 2021,
  },
  exterior: {
    case: { shape: 'rect', width: 25.5, height: 33.7, thickness: 6.6, metal: 'steel', lugWidth: 20 },
    bezel: { kind: 'none' },
    dial: { color: '#f1ede4', finish: 'opaline', indices: 'roman', railway: true },
    hands: { style: 'sword', color: 'blued', seconds: 'none' },
    strap: { kind: 'leather', color: '#17181b' },
    crown: 'onion',
  },
  regulator: {
    type: 'quartz',
    escapeArbor: 'motor',
    stepsPerSecond: 1,
    stepDeg: 180,
    quartzHz: 32768,
    coilAt: [0.74, 5.79],
    chipAt: [3.0, -3.3],
    quartzAt: [5.4, -2.2],
    batteryAt: [-3.2, -3.3],
    batteryRadius: 3.4,
    level: [0.1, 2.2],
  },
  plate: { level: [-0.6, 0], radius: 8.5 },
  arbors: [
    {
      id: 'center',
      subassembly: 'finissage',
      info: {
        fr: 'Roue de centre',
        tech: 'Roue des minutes',
        role: "Dernier mobile du rouage : elle fait exactement un tour par heure et porte, côté cadran, la chaussée qui entraîne l'aiguille des minutes.",
        material: 'Laiton',
      },
      place: { at: [0, 0] },
      span: [-1.0, 0.9],
      components: [{ id: 'wheel', kind: 'wheel', teeth: 60, level: [0.2, 0.3], crossings: 4 }],
    },
    {
      id: 'third',
      subassembly: 'finissage',
      jeweled: true,
      info: {
        fr: 'Roue moyenne',
        tech: 'Troisième roue',
        role: 'Réduit la vitesse entre la roue de secondes (1 tour/min) et la roue de centre (1 tour/h) : 64/8 × 60/8 = 60.',
        material: 'Laiton, pignon acier',
        approximate: 'Nombres de dents plausibles, non publiés',
      },
      place: { from: 'center', link: 'm-center-third', angleDeg: 110 },
      span: [0, 1.3],
      components: [
        { id: 'pinion', kind: 'pinion', leaves: 8, level: [0.2, 0.3] },
        { id: 'wheel', kind: 'wheel', teeth: 64, level: [0.45, 0.55], crossings: 4 },
      ],
    },
    {
      id: 'fourth',
      subassembly: 'finissage',
      jeweled: true,
      info: {
        fr: 'Roue de secondes',
        tech: 'Quatrième roue',
        role: "Elle avance d'un soixantième de tour à chaque impulsion du moteur, soit un tour par minute, même si la Tank Must n'a pas de trotteuse.",
        material: 'Laiton, pignon acier',
        approximate: 'Nombres de dents plausibles, non publiés',
      },
      place: { from: 'third', link: 'm-third-fourth', angleDeg: 40 },
      span: [0, 1.3],
      components: [
        { id: 'pinion', kind: 'pinion', leaves: 8, level: [0.45, 0.55] },
        { id: 'wheel', kind: 'wheel', teeth: 24, level: [0.7, 0.8], crossings: 0 },
      ],
    },
    {
      id: 'fifth',
      subassembly: 'finissage',
      jeweled: true,
      info: {
        fr: 'Roue intermédiaire',
        tech: 'Roue de moteur',
        role: 'Première réduction après le moteur : le rotor fait 30 demi-tours pour un tour de la roue de secondes.',
        material: 'Laiton, pignon acier',
        approximate: 'Nombres de dents plausibles, non publiés',
      },
      place: { from: 'fourth', link: 'm-fourth-fifth', angleDeg: 0 },
      span: [0, 1.3],
      components: [
        { id: 'pinion', kind: 'pinion', leaves: 8, level: [0.7, 0.8] },
        { id: 'wheel', kind: 'wheel', teeth: 60, level: [0.95, 1.05], crossings: 5 },
      ],
    },
    {
      id: 'motor',
      subassembly: 'regulation',
      jeweled: true,
      info: {
        fr: 'Rotor du moteur',
        tech: 'Moteur pas à pas de type Lavet',
        role: "Un petit aimant permanent bipolaire, logé dans le trou du stator. À chaque impulsion de la bobine, il fait un demi-tour et s'arrête, retenu par la forme du stator ; l'impulsion suivante, de sens opposé, lui fait faire le demi-tour suivant. Il tourne en sens horaire, par saccades d'une seconde.",
        material: 'Aimant samarium-cobalt, pignon acier',
        approximate: 'Forme simplifiée',
      },
      place: { from: 'fifth', link: 'm-fifth-motor', angleDeg: 20 },
      span: [0, 1.3],
      components: [
        { id: 'pinion', kind: 'pinion', leaves: 6, level: [0.95, 1.05] },
        { id: 'magnet', kind: 'motor-rotor', level: [0.55, 0.93], radius: 0.65 },
      ],
    },
    {
      id: 'cannon',
      subassembly: 'minuterie',
      info: {
        fr: 'Chaussée',
        tech: 'Pignon de chaussée',
        role: "Montée à friction sur l'axe de la roue de centre : elle tourne avec lui, mais peut glisser quand on met la montre à l'heure. Elle porte l'aiguille des minutes.",
        material: 'Acier',
      },
      place: { coaxial: 'center' },
      span: [-1.7, -0.7],
      components: [{ id: 'pinion', kind: 'cannon', leaves: 10, level: [-1.0, -0.88], tube: [-1.7, -0.7] }],
    },
    {
      id: 'minute',
      subassembly: 'minuterie',
      info: {
        fr: 'Roue de minuterie',
        tech: 'Renvoi de minuterie',
        role: 'Réduit la rotation de la chaussée pour entraîner la roue des heures : 30/10 × 32/8 = 12 tours de minutes pour 1 tour des heures.',
        material: 'Laiton',
      },
      place: { from: 'cannon', link: 'm-cannon-minute', angleDeg: 215 },
      span: [-1.25, -0.7],
      components: [
        { id: 'wheel', kind: 'wheel', teeth: 30, level: [-1.0, -0.9], crossings: 0, material: 'brass' },
        { id: 'pinion', kind: 'pinion', leaves: 8, level: [-1.2, -1.08] },
      ],
    },
    {
      id: 'hour',
      subassembly: 'minuterie',
      info: {
        fr: 'Roue des heures',
        tech: 'Roue à canon',
        role: "Tourne librement autour de la chaussée et fait un tour en 12 heures. Son canon porte l'aiguille des heures.",
        material: 'Laiton',
      },
      place: { coaxial: 'center' },
      span: [-1.6, -1.1],
      components: [{ id: 'wheel', kind: 'hour-wheel', teeth: 32, level: [-1.2, -1.1], tube: [-1.6, -1.1] }],
    },
  ],
  links: [
    { id: 'm-center-third', kind: 'mesh', a: 'center.wheel', b: 'third.pinion', module: 0.07 },
    { id: 'm-third-fourth', kind: 'mesh', a: 'third.wheel', b: 'fourth.pinion', module: 0.06 },
    { id: 'm-fourth-fifth', kind: 'mesh', a: 'fourth.wheel', b: 'fifth.pinion', module: 0.07 },
    { id: 'm-fifth-motor', kind: 'mesh', a: 'fifth.wheel', b: 'motor.pinion', module: 0.05 },
    { id: 'f-center-cannon', kind: 'friction', a: 'center.wheel', b: 'cannon.pinion' },
    { id: 'm-cannon-minute', kind: 'mesh', a: 'cannon.pinion', b: 'minute.wheel', module: 0.08 },
    { id: 'm-minute-hour', kind: 'mesh', a: 'minute.pinion', b: 'hour.wheel', module: 'fit' },
  ],
  hands: {
    hours: { arbor: 'hour', style: 'sword', length: 6.2, level: -1.62 },
    minutes: { arbor: 'cannon', style: 'sword', length: 8.8, level: -1.72 },
  },
  dial: { level: -1.5, radius: 11.7, rect: [18.4, 23.4], color: 'white-enamel' },
  bridges: [
    {
      id: 'train-bridge',
      info: {
        fr: 'Pont de rouage',
        role: 'Tient les pivots supérieurs du rouage et du rotor du moteur. Sur un quartz, pas besoin de décoration : il est souvent en laiton ou en plastique technique.',
        material: 'Laiton rhodié',
      },
      holds: ['third', 'fourth', 'fifth', 'motor'],
      feet: [
        [-3.6, 4.4],
        [5.6, 3.0],
      ],
      screws: [
        [-3.3, 4.2],
        [5.2, 2.9],
      ],
      level: [1.3, 1.65],
      width: 2.4,
      finish: 'plain',
    },
  ],
  winding: {
    stem: { level: 1.0, from: 6.1, to: 9.9 },
    windingPinionX: 6.6,
  },
  approximations: [
    "Caractéristiques publiques : quartz « haute autonomie » (pile d'environ 8 ans annoncée) ; le calibre, ses dimensions et son nombre de rubis ne sont pas publiés.",
    'Mouvement reconstitué, typique d’un quartz de qualité : pile bouton à l’oxyde d’argent, moteur pas à pas de type Lavet (un demi-tour par seconde), circuit intégré et quartz de 32 768 Hz, rouage de réduction à rapports exacts (30 puis 60).',
    'Taille de la pile plausible : une autonomie de 8 ans suppose une pile plus grosse ou un circuit très économe.',
  ],
})
