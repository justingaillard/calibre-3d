import type { useViewer } from '../store'

type State = ReturnType<typeof useViewer.getState>
type Patch = Partial<Omit<State, 'set' | 'toggle' | 'toggleHidden'>>

export interface TourStep {
  title: string
  text: string
  patch: Patch
}

/** État neutre appliqué avant chaque étape, pour que les étapes soient indépendantes. */
export const TOUR_BASE: Patch = {
  selected: null,
  isolate: null,
  flow: false,
  flowHighlight: null,
  xray: false,
  explode: 0,
  focus: 'full',
  side: 'bridges',
  show: { dial: true, bridges: true, rotor: true },
  hidden: {},
  wrist: false,
  speed: 1,
  playing: true,
  crownPulled: false,
}

export const TOUR: TourStep[] = [
  {
    title: 'Un mouvement automatique',
    text: "Voici le mouvement vu du côté du fond de boîte. La masse oscillante (le rotor en demi-lune) remonte le ressort à chaque geste du poignet. Dessous, des ponts décorés de côtes de Genève tiennent une vingtaine de mobiles qui tournent sur des rubis.",
    patch: {},
  },
  {
    title: "La source d'énergie : le barillet",
    text: "Tout part de ce tambour. Il contient un ressort spiral en acier, armé par le remontage. En se détendant, il fait tourner le barillet d'un tour toutes les 6 heures ; 38 heures de réserve correspondent à un peu plus de six tours.",
    patch: { selected: 'barrel', show: { dial: true, bridges: true, rotor: false } },
  },
  {
    title: 'Le rouage de finissage',
    text: "Quatre mobiles multiplient la vitesse : la roue de centre fait 1 tour par heure, la roue de secondes 1 tour par minute, la roue d'échappement 16 tours par minute. Chaque engrenage roue/pignon est un rapport exact, vérifié par les tests.",
    patch: { flow: true, flowHighlight: 'marche', show: { dial: true, bridges: true, rotor: false } },
  },
  {
    title: "L'échappement, au ralenti ×0,02",
    text: "Vue côté cadran, platine en verre. La roue d'échappement voudrait tourner librement ; l'ancre la retient. À chaque passage du balancier : dégagement (la palette se lève, la roue recule à peine), impulsion (la dent pousse la palette), chute (la roue saute jusqu'à l'autre palette), puis repos. Surveillez l'étiquette de phase dans la barre du bas.",
    patch: { focus: 'escapement', side: 'dial', speed: 0.02 },
  },
  {
    title: 'Le balancier et le spiral',
    text: "Le balancier oscille 4 fois par seconde avec une amplitude d'environ 290°. Regardez le spiral « respirer » : il se resserre puis s'ouvre. C'est ce couple balancier-spiral, et non le ressort, qui fixe la cadence de la montre.",
    patch: { focus: 'balance', speed: 0.25 },
  },
  {
    title: "L'affichage des heures",
    text: "Côté cadran, la chaussée est montée à friction sur la roue de centre : elle tourne avec elle, mais peut glisser à la mise à l'heure. La minuterie divise ensuite par 12 : 30/10 × 32/8 = 12 tours de minutes pour un tour des heures.",
    patch: { side: 'dial', show: { dial: false, bridges: true, rotor: true }, flow: true, flowHighlight: 'affichage' },
  },
  {
    title: 'Le remontage automatique',
    text: "Portée au poignet, la masse oscillante bascule sous l'effet de la gravité. L'inverseur redresse ses rotations dans les deux sens, puis la réduction démultiplie environ 130 fois jusqu'au rochet. Au plein, une bride glisse dans le barillet pour ne rien casser.",
    patch: { wrist: true, flow: true, flowHighlight: 'automatique' },
  },
  {
    title: 'Vue éclatée',
    text: "Les pièces s'écartent le long de leur axe, couche par couche : platine, rouage, ponts, puis mécanisme automatique. C'est l'ordre dans lequel l'horloger assemble le mouvement.",
    patch: { explode: 0.85 },
  },
  {
    title: 'À vous',
    text: "Touchez une pièce pour ouvrir sa fiche (rôle, dentures, vitesse, ce qui l'entraîne). Les outils du bas donnent la vue éclatée, les rayons X et la chaîne de transmission ; le panneau de réglages permet d'isoler chaque sous-ensemble et de tirer la couronne.",
    patch: {},
  },
]
