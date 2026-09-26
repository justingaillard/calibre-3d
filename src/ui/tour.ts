import type { useViewer } from '../store'
import type { CompiledMovement } from '../engine/compile'
import { toNumber } from '../engine/rational'
import { withBalance } from '../engine/types'

/** Phrase sur le réglage d'un balancier libre (écrous d'inertie), le cas échéant. */
const withNuts = (n?: number) =>
  n ? ` Pas de raquette : on règle la marche en tournant les ${n} écrous d'or de la serge, qui déplacent un peu de masse.` : ''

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
  const reg = def.regulator
  const hz = c.vph / 7200
  const escRpm = Math.abs(toNumber(cm.escapeTurnsPerSecond)) * 60
  const barrelH = cm.hoursPerBarrelTurn
  const amplitude = Math.round(((cm.escapement.amplitudeFor(0.85) * 180) / Math.PI) / 5) * 5
  const ratio = minuterie(cm)
  const show = (rotor: boolean) => ({ dial: true, bridges: true, rotor })
  const quartz = reg.type === 'quartz'
  const springDrive = reg.type === 'spring-drive'

  const intro: TourStep = quartz
    ? {
        title: 'Un mouvement à quartz',
        text: "Voici le mouvement vu du côté du fond de boîte. Ni ressort ni balancier : une pile alimente un circuit, un minuscule quartz donne la cadence et un moteur pas à pas fait avancer le rouage, une seconde à la fois.",
        patch: {},
      }
    : springDrive
      ? {
          title: 'Un mouvement Spring Drive',
          text: `Voici le mouvement vu du côté du fond de boîte. Ressort, ${auto ? 'masse oscillante, ' : ''}rouage : tout commence comme une montre mécanique. Mais au bout du rouage, pas d'échappement : une roue glissante, freinée par un circuit qui la cale sur un quartz.`,
          patch: {},
        }
      : {
          title: auto ? 'Un mouvement automatique' : 'Un mouvement à remontage manuel',
          text: auto
            ? 'Voici le mouvement vu du côté du fond de boîte. La masse oscillante (le rotor en demi-lune) remonte le ressort à chaque geste du poignet. Dessous, des ponts décorés de côtes de Genève tiennent une vingtaine de mobiles qui tournent sur des rubis.'
            : 'Voici le mouvement vu du côté du fond de boîte. Pas de masse oscillante : on remonte le ressort chaque jour par la couronne. Les ponts décorés de côtes de Genève tiennent les mobiles, qui tournent sur des rubis.',
          patch: {},
        }

  const energy: TourStep = quartz
    ? {
        title: "La source d'énergie : la pile",
        text: "Elle remplace le ressort de barillet : une pile bouton à l'oxyde d'argent de 1,55 V. Une fois par seconde, elle fournit une brève impulsion au moteur ; le reste du temps, le circuit ne consomme presque rien. Elle dure plusieurs années.",
        patch: { selected: 'pile', show: show(false) },
      }
    : {
        title: "La source d'énergie : le barillet",
        text: `Tout part de ce tambour. Il contient un ressort spiral en acier, armé par le remontage. En se détendant, il fait tourner le barillet d'un tour toutes les ${fr(barrelH)} heures : ${c.powerReserveH} heures de réserve correspondent à environ ${fr(c.powerReserveH / barrelH)} tours.`,
        patch: { selected: 'barrel', show: show(false) },
      }

  const train: TourStep = quartz
    ? {
        title: 'Le rouage',
        text: `Ici, le rouage démultiplie au lieu de multiplier : le rotor du moteur fait ${fr(escRpm)} tours par minute, la roue de secondes 1 tour par minute, la roue de centre 1 tour par heure. Chaque engrenage est un rapport exact, vérifié par les tests.`,
        patch: { flow: true, flowHighlight: 'marche', show: show(false) },
      }
    : {
        title: 'Le rouage de finissage',
        text: `Les mobiles multiplient la vitesse : la roue de centre fait 1 tour par heure, la roue de secondes 1 tour par minute, ${springDrive ? 'la roue glissante' : "la roue d'échappement"} ${fr(escRpm)} tours par minute. Chaque engrenage roue/pignon est un rapport exact, vérifié par les tests.`,
        patch: { flow: true, flowHighlight: 'marche', show: show(false) },
      }

  const regulating: TourStep[] =
    reg.type === 'co-axial'
      ? [
          {
            title: "L'échappement co-axial, au ralenti ×0,02",
            text: "Vue côté cadran, platine en verre. L'ancre a trois palettes : deux palettes de repos bloquent la grande roue, la troisième, au niveau de la petite roue co-axiale, reçoit l'impulsion. Une alternance sur deux, la grande roue pousse directement la pierre du plateau du balancier (impulsion directe) ; l'autre fois, la petite roue pousse l'ancre (impulsion indirecte). Les dents poussent au lieu de glisser : très peu de frottement, donc presque pas besoin d'huile.",
            patch: { focus: 'escapement', side: 'dial', speed: 0.02, flow: true, flowHighlight: 'directe' },
          },
          {
            title: 'Le balancier et le spiral',
            text: `Le balancier oscille ${fr(hz)} fois par seconde (${c.vph.toLocaleString('fr-FR')} alternances par heure) avec une amplitude d'environ ${amplitude}°.${withNuts(reg.inertiaNuts)} Regardez le spiral « respirer » : c'est le couple balancier-spiral qui fixe la cadence de la montre.`,
            patch: { focus: 'balance', speed: 0.25 },
          },
        ]
      : springDrive
        ? [
            {
              title: 'Le régulateur : la roue glissante',
              text: `Au bout du rouage, la roue glissante tourne à ${fr(reg.glideHz)} tours par seconde. Ses aimants défilent devant les bobines et y induisent un courant : c'est lui qui alimente le circuit, sans pile. En retour, le circuit freine la roue juste ce qu'il faut. Pas d'échappement, donc pas de chocs : la trotteuse glisse sans le moindre à-coup, et la montre est silencieuse.`,
              patch: { focus: 'escapement', speed: 0.25, flow: true, flowHighlight: 'marche' },
            },
            {
              title: 'La référence : le quartz',
              text: `Le quartz vibre ${reg.quartzHz.toLocaleString('fr-FR')} fois par seconde. Le circuit compare sans cesse la vitesse de la roue glissante à cette référence et dose le freinage électromagnétique : la précision d'un quartz, l'énergie d'un ressort.`,
              patch: { selected: 'quartz', flow: true, flowHighlight: 'reference' },
            },
          ]
        : quartz
          ? [
              {
                title: 'Le moteur pas à pas',
                text: "Une fois par seconde, le circuit envoie une brève impulsion dans la bobine. Le stator s'aimante et le rotor aimanté fait un demi-tour, puis s'immobilise, retenu par la forme du stator. L'impulsion suivante est de sens opposé : nouveau demi-tour. Le rouage transforme chaque pas en un saut de trotteuse.",
                patch: { focus: 'escapement', speed: 0.5, flow: true, flowHighlight: 'marche' },
              },
              {
                title: 'Le quartz et le circuit',
                text: `Le diapason de quartz vibre ${reg.quartzHz.toLocaleString('fr-FR')} fois par seconde. Le circuit divise cette fréquence par deux, quinze fois de suite (${reg.quartzHz.toLocaleString('fr-FR')} = 2¹⁵) : il obtient exactement une impulsion par seconde.`,
                patch: { selected: 'quartz', flow: true, flowHighlight: 'reference' },
              },
            ]
          : [
              {
                title: "L'échappement, au ralenti ×0,02",
                text: "Vue côté cadran, platine en verre. La roue d'échappement voudrait tourner librement ; l'ancre la retient. À chaque passage du balancier : dégagement (la palette se lève, la roue recule à peine), impulsion (la dent pousse la palette), chute (la roue saute jusqu'à l'autre palette), puis repos. Surveillez l'étiquette de phase dans la barre du bas.",
                patch: { focus: 'escapement', side: 'dial', speed: 0.02 },
              },
              {
                title: 'Le balancier et le spiral',
                text: `Le balancier oscille ${fr(hz)} fois par seconde (${c.vph.toLocaleString('fr-FR')} alternances par heure) avec une amplitude d'environ ${amplitude}°.${withNuts(withBalance(reg) ? reg.inertiaNuts : undefined)} Regardez le spiral « respirer » : il se resserre puis s'ouvre. C'est ce couple balancier-spiral, et non le ressort, qui fixe la cadence de la montre.`,
                patch: { focus: 'balance', speed: 0.25 },
              },
            ]

  return [
    intro,
    energy,
    train,
    ...regulating,
    {
      title: "L'affichage des heures",
      text: `Côté cadran, la chaussée est montée à friction sur la roue de centre : elle tourne avec elle, mais peut glisser à la mise à l'heure. La minuterie divise ensuite par 12${ratio ? ` (${ratio})` : ''} : 12 tours de l'aiguille des minutes pour un tour de celle des heures.`,
      patch: { side: 'dial', show: { dial: false, bridges: true, rotor: true }, flow: true, flowHighlight: 'affichage' },
    },
    quartz
      ? {
          title: 'La couronne',
          text: "Rien à remonter : la couronne ne sert qu'à la mise à l'heure. Tirée, elle coupe les impulsions du moteur (la trotteuse s'arrête) et fait glisser la chaussée : la minuterie entraîne les aiguilles des heures et des minutes.",
          patch: { flow: true, flowHighlight: 'affichage' },
        }
      : auto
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
