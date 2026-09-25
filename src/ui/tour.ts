import type { useViewer } from '../store'
import type { CompiledMovement } from '../engine/compile'
import { toNumber } from '../engine/rational'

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

const fr = (x: number, digits = 1) => x.toLocaleString('fr-FR', { maximumFractionDigits: digits })

/** Rapport de la minuterie (chaussée → roue de minuterie → roue des heures), s'il est lisible. */
function minuterie(cm: CompiledMovement) {
  const def = cm.def
  const comp = (ref: string) => {
    const [arbor, id] = ref.split('.')
    return def.arbors.find((a) => a.id === arbor)?.components.find((c) => c.id === id)
  }
  const count = (ref: string) => {
    const c = comp(ref)
    return c && 'teeth' in c ? c.teeth : c && 'leaves' in c ? c.leaves : 0
  }
  const meshes = def.links.filter((l) => l.kind === 'mesh')
  const first = meshes.find((l) => comp(l.a)?.kind === 'cannon' || comp(l.b)?.kind === 'cannon')
  const second = meshes.find((l) => comp(l.a)?.kind === 'hour-wheel' || comp(l.b)?.kind === 'hour-wheel')
  if (!first || !second) return null
  const [cannon, minuteWheel] = comp(first.a)?.kind === 'cannon' ? [first.a, first.b] : [first.b, first.a]
  const [minutePinion, hourWheel] = comp(second.a)?.kind === 'hour-wheel' ? [second.b, second.a] : [second.a, second.b]
  const n = [count(minuteWheel), count(cannon), count(hourWheel), count(minutePinion)]
  if (n.some((x) => !x) || Math.abs((n[0] / n[1]) * (n[2] / n[3]) - 12) > 1e-9) return null
  return `${n[0]}/${n[1]} × ${n[2]}/${n[3]} = 12`
}

/** Visite guidée écrite d'après le calibre affiché (chiffres tirés des rapports réels). */
export function buildTour(cm: CompiledMovement): TourStep[] {
  const def = cm.def
  const c = def.caliber
  const auto = cm.arbors.some((a) => a.components.some((k) => k.def.kind === 'rotor'))
  const hz = c.vph / 7200
  const escRpm = toNumber(cm.escapeTurnsPerSecond) * 60
  const barrelH = cm.hoursPerBarrelTurn
  const amplitude = Math.round(((cm.escapement.amplitudeFor(0.85) * 180) / Math.PI) / 5) * 5
  const ratio = minuterie(cm)
  const show = (rotor: boolean) => ({ dial: true, bridges: true, rotor })

  return [
    {
      title: auto ? 'Un mouvement automatique' : 'Un mouvement à remontage manuel',
      text: auto
        ? 'Voici le mouvement vu du côté du fond de boîte. La masse oscillante (le rotor en demi-lune) remonte le ressort à chaque geste du poignet. Dessous, des ponts décorés de côtes de Genève tiennent une vingtaine de mobiles qui tournent sur des rubis.'
        : 'Voici le mouvement vu du côté du fond de boîte. Pas de masse oscillante : on remonte le ressort chaque jour par la couronne. Les ponts décorés de côtes de Genève tiennent les mobiles, qui tournent sur des rubis.',
      patch: {},
    },
    {
      title: "La source d'énergie : le barillet",
      text: `Tout part de ce tambour. Il contient un ressort spiral en acier, armé par le remontage. En se détendant, il fait tourner le barillet d'un tour toutes les ${fr(barrelH)} heures : ${c.powerReserveH} heures de réserve correspondent à environ ${fr(c.powerReserveH / barrelH)} tours.`,
      patch: { selected: 'barrel', show: show(false) },
    },
    {
      title: 'Le rouage de finissage',
      text: `Quatre mobiles multiplient la vitesse : la roue de centre fait 1 tour par heure, la roue de secondes 1 tour par minute, la roue d'échappement ${fr(escRpm)} tours par minute. Chaque engrenage roue/pignon est un rapport exact, vérifié par les tests.`,
      patch: { flow: true, flowHighlight: 'marche', show: show(false) },
    },
    {
      title: "L'échappement, au ralenti ×0,02",
      text: "Vue côté cadran, platine en verre. La roue d'échappement voudrait tourner librement ; l'ancre la retient. À chaque passage du balancier : dégagement (la palette se lève, la roue recule à peine), impulsion (la dent pousse la palette), chute (la roue saute jusqu'à l'autre palette), puis repos. Surveillez l'étiquette de phase dans la barre du bas.",
      patch: { focus: 'escapement', side: 'dial', speed: 0.02 },
    },
    {
      title: 'Le balancier et le spiral',
      text: `Le balancier oscille ${fr(hz)} fois par seconde (${c.vph.toLocaleString('fr-FR')} alternances par heure) avec une amplitude d'environ ${amplitude}°. Regardez le spiral « respirer » : il se resserre puis s'ouvre. C'est ce couple balancier-spiral, et non le ressort, qui fixe la cadence de la montre.`,
      patch: { focus: 'balance', speed: 0.25 },
    },
    {
      title: "L'affichage des heures",
      text: `Côté cadran, la chaussée est montée à friction sur la roue de centre : elle tourne avec elle, mais peut glisser à la mise à l'heure. La minuterie divise ensuite par 12${ratio ? ` (${ratio})` : ''} : 12 tours de l'aiguille des minutes pour un tour de celle des heures.`,
      patch: { side: 'dial', show: { dial: false, bridges: true, rotor: true }, flow: true, flowHighlight: 'affichage' },
    },
    auto
      ? {
          title: 'Le remontage automatique',
          text: "Portée au poignet, la masse oscillante bascule sous l'effet de la gravité. L'inverseur redresse ses rotations dans les deux sens, puis un train de réduction démultiplie fortement le mouvement jusqu'au rochet. Au plein, une bride glisse dans le barillet pour ne rien casser.",
          patch: { wrist: true, flow: true, flowHighlight: 'automatique' },
        }
      : {
          title: 'Le remontage manuel',
          text: "Couronne poussée, la tige entraîne le pignon de remontoir, puis la roue de couronne et le rochet, qui arme le ressort. Le cliquet, un petit levier à ressort, empêche le rochet de revenir en arrière : c'est le cliquetis qu'on entend en remontant. Maintenez « Remonter » dans le panneau pour l'essayer.",
          patch: { flow: true, flowHighlight: 'manuel' },
        },
    {
      title: 'Vue éclatée',
      text: `Les pièces s'écartent le long de leur axe, couche par couche : platine, rouage, ponts${auto ? ', puis mécanisme automatique' : ''}. C'est l'ordre dans lequel l'horloger assemble le mouvement.`,
      patch: { explode: 0.85 },
    },
    {
      title: 'À vous',
      text: "Touchez une pièce pour ouvrir sa fiche (rôle, dentures, vitesse, ce qui l'entraîne). Les outils du bas donnent la vue éclatée, les rayons X et la chaîne de transmission ; le panneau de réglages permet d'isoler chaque sous-ensemble et de tirer la couronne.",
      patch: {},
    },
  ]
}
