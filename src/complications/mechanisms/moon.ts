/**
 * Phase de lune — disque de 59 dents (deux lunes) avancé d'une dent par nuit, ou train
 * « astronomique » : étoile de 7 dents + pignon de 16 → roue intermédiaire → roue de lune de 135
 * dents (16/7 de dent par jour).
 *
 * 59 dents : une lunaison compte 29,5 jours au lieu de 29,530 59 → un jour d'écart tous les
 * 2 ans 8 mois. 135 dents : 135 × 7 / 16 / 2 = 29,531 25 jours → un jour d'écart en 122 ans.
 * Le disque est réglé sur l'âge moyen de la lune à l'ouverture ; l'écart se lit ensuite en accéléré.
 */
import * as THREE from 'three'
import type { MechanismControl, MechanismFactory } from '../types'
import { Builder, TAU, deg, polar, circle, starOutline, flowArrow, clamp01, smooth, meshOffset, wrap } from '../kit'
import { offset, type Pt } from '../../three/geometry/shapes'
import { localTime, durationFr } from '../time'
import { motionWorks, pushCW, solveFinger, vJumper, liftOf, moonDisc, moonWindow, moonAge, phaseName, SYNODIC } from './calendarKit'

const CM: Pt = [0, -7.2]
/** Disque de 59 dents. */
const Z59 = 59
const P59 = TAU / Z59
const R59_TIP = 5.0
const R59_ROOT = 4.62
/** Roue astronomique : 135 dents, pignon 16, intermédiaire 40, étoile 7. */
const Z135 = 135
const M135 = (2 * 4.95) / Z135
const ZPIN = 16
const ZIDL = 40
const Z7 = 7
const P7 = TAU / Z7
const R7_TIP = 1.3
const R7_ROOT = 0.85
const TRACK = 2.75
const MOON_R = 1.7
const JUMP = 0.02

function circleX(c1: Pt, r1: number, c2: Pt, r2: number, side: 1 | -1): Pt {
  const d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1])
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a))
  const ux = (c2[0] - c1[0]) / d
  const uy = (c2[1] - c1[1]) / d
  return [c1[0] + ux * a - uy * h * side, c1[1] + uy * a + ux * h * side]
}

const factory: MechanismFactory = ({ M }) => {
  const b = new Builder(M)
  const root = b.root

  // ------------------------------------------------------------ platine, minuterie, roue 24 h
  const plate = b.plate(root, [circle(0, 0, 13.2, 256)], [circle(0, 0, 0.62, 32)], [-0.8, 0], 'perlage')
  b.part('platine', 'Platine (côté cadran)', plate)
  const mw = motionWorks(b, M, deg(-27))
  const C24 = mw.c24

  // ------------------------------------------------------------ disque de lune (roue de 59 dents + impression)
  const moon = b.group(root, CM[0], CM[1])
  const beta = Math.atan2(C24[1] - CM[1], C24[0] - CM[0])
  const a0 = beta + 0.3 * P59 // dent poussée, au repos
  const teeth59 = b.shape(moon, [starOutline(Z59, R59_TIP, R59_ROOT, a0, 0.05)], [circle(0, 0, 0.1, 16)], [0.45, 0.62], 'gilt', 0.012)
  const teeth135 = b.disc(moon, { teeth: Z135, module: M135, level: [0.45, 0.62], material: 'gilt' })
  const art = moonDisc(b, moon, 4.6, TRACK, MOON_R, 0.623)
  b.staff(moon, -0.1, 0.9, 0.09)
  b.part('disque-lune', 'Disque de lune (deux lunes)', teeth59, teeth135, art)

  // ------------------------------------------------------------ doigt et sautoir (59 dents)
  const RF = Math.hypot(C24[0] - CM[0], C24[1] - CM[1]) - R59_ROOT - 0.02
  const pushStd = (F: Pt) => pushCW(F, CM, R59_TIP, R59_ROOT, a0, P59, 0.01)
  const fStd = solveFinger(mw, RF, pushStd, 0.5 * P59)
  const fingerStd = b.group(mw.g24)
  const fsMesh = b.lever(fingerStd, [polar(0.8, fStd), polar(RF, fStd)], 0.28, [0.45, 0.55], [circle(0, 0, 0.55, 32)], 'steel', 0.1)
  const thJ = a0 + Math.round((deg(205) - a0) / P59 - 0.5) * P59 + 0.5 * P59
  const jStd = vJumper(b, CM, thJ, R59_ROOT + 0.06, 2.6, [0.45, 0.55], -1, 0.3)
  b.part('doigt', 'Doigt de lune (roue 24 h)', fsMesh)
  b.part('sautoir', 'Sautoir du disque de lune', jStd.mesh, jStd.screw, jStd.spring, jStd.foot, jStd.footScrew)

  // ------------------------------------------------------------ train astronomique
  const S: Pt = [C24[0] + 2.4 * Math.cos(deg(-30)), C24[1] + 2.4 * Math.sin(deg(-30))]
  const rPin = (M135 * ZPIN) / 2
  const rIdl = (M135 * ZIDL) / 2
  const rMoon = (M135 * Z135) / 2
  const I1 = circleX(S, rPin + rIdl, CM, rIdl + rMoon, 1)
  const I2 = circleX(S, rPin + rIdl, CM, rIdl + rMoon, -1)
  const I = Math.hypot(I1[0] - C24[0], I1[1] - C24[1]) > Math.hypot(I2[0] - C24[0], I2[1] - C24[1]) ? I1 : I2
  const astro = b.group(root)
  const star = b.group(astro, S[0], S[1])
  const a0s = Math.atan2(C24[1] - S[1], C24[0] - S[0]) + 0.3 * P7
  const starMesh = b.shape(star, [starOutline(Z7, R7_TIP, R7_ROOT, a0s, 0.12)], [circle(0, 0, 0.08, 12)], [0.36, 0.44], 'steel', 0.012)
  const pinion = b.group(star)
  const pinMesh = b.pinion(pinion, { leaves: ZPIN, module: M135, level: [0.45, 0.62] })
  b.staff(star, -0.1, 0.72, 0.07)
  const idl = b.group(astro, I[0], I[1])
  const idlMesh = b.disc(idl, { teeth: ZIDL, module: M135, level: [0.45, 0.62], material: 'brass' })
  b.staff(idl, -0.1, 0.72, 0.07)
  const RF7 = Math.hypot(C24[0] - S[0], C24[1] - S[1]) - R7_ROOT - 0.02
  const pushAstro = (F: Pt) => pushCW(F, S, R7_TIP, R7_ROOT, a0s, P7, 0.02)
  const f7 = solveFinger(mw, RF7, pushAstro, 0.5 * P7)
  const finger7 = b.group(mw.g24)
  const f7Mesh = b.lever(finger7, [polar(0.8, f7), polar(RF7, f7)], 0.26, [0.36, 0.44], [circle(0, 0, 0.5, 32)], 'steel', 0.1)
  const away = Math.atan2(S[1] - C24[1], S[0] - C24[0])
  const thJ7 = a0s + Math.round((away - a0s) / P7 - 0.5) * P7 + 0.5 * P7
  const j7 = vJumper(b, S, thJ7, R7_ROOT + 0.05, 1.9, [0.36, 0.44], 1, 0.26)
  astro.add(j7.group)
  b.part('train-astro', 'Étoile de 7 dents, pignon de 16 et roue intermédiaire', starMesh, pinMesh, idlMesh, f7Mesh, j7.mesh, j7.screw, j7.spring, j7.foot, j7.footScrew)

  // ------------------------------------------------------------ cadran : guichet à bosses (opaque) + reste fantôme
  const win = moonWindow(4.55, TRACK, MOON_R + 0.03).map(([x, y]) => [x + CM[0], y + CM[1]] as Pt)
  const lacquer = b.own(new THREE.MeshPhysicalMaterial({ color: '#f1ede4', roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.3 }))
  const apPlate = b.shape(root, [circle(CM[0], CM[1], 5.7, 160)], [win], [1.0, 1.06], 'steel', 0.01)
  apPlate.material = [lacquer, lacquer]
  const frameOuter = offset([win], 0.16)
  const frame = b.shape(root, frameOuter, [win], [1.0, 1.1], 'gold', 0.015)
  const ghostMat = b.own(new THREE.MeshPhysicalMaterial({ color: '#f4efe6', roughness: 0.4, transparent: true, opacity: 0.1, depthWrite: false }))
  const ghost = b.shape(root, [circle(0, 0, 13.0, 256)], [circle(CM[0], CM[1], 5.7, 160), circle(0, 0, 0.7, 24)], [1.0, 1.04], 'steel', 0)
  ghost.material = ghostMat
  ghost.castShadow = false
  ghost.renderOrder = 5
  b.part('guichet', 'Guichet de lune « à bosses »', apPlate, frame, ghost)

  // ------------------------------------------------------------ liaison : roue des heures → roue 24 h → lune
  const arrow = flowArrow(b, [
    [0.9, -0.6, 0.9],
    [2.4, -0.4, 1.2],
    [C24[0] - 0.4, C24[1] + 0.9, 1.0],
    [C24[0] - 1.4, C24[1] - 1.6, 0.9],
  ])

  // ------------------------------------------------------------ état
  let astroMode = false
  let showDial = true
  let showLink = true
  let t0: number | null = null
  let day0 = 0
  let n0 = 0 // dents d'avance au réglage (59) ; rotation de réglage (astro)
  let rot0Astro = 0
  let star0 = 0
  let realClock = 0
  let lastT = 0
  let dispRot = 0
  let corrAnim = { t: -10, from: 0 }

  const applyMode = () => {
    const a = astroMode
    astro.visible = a
    teeth135.visible = a
    teeth59.visible = !a
    fingerStd.visible = !a
    finger7.visible = a
    for (const o of [jStd.group, jStd.screw, jStd.spring, jStd.foot, jStd.footScrew]) o.visible = !a
    for (const o of [j7.screw, j7.spring, j7.foot, j7.footScrew]) o.visible = a
  }
  const setMode = (a: boolean, t: number) => {
    astroMode = a
    applyMode()
    regle(t)
  }
  /** Règle le disque sur l'âge moyen de la lune à l'instant t (la dernière nuit comprise). */
  const regle = (t: number) => {
    const lt = localTime(t)
    day0 = lt.day
    const age = moonAge(t)
    const from = dispRot
    if (astroMode) {
      rot0Astro = (-Math.PI * age) / SYNODIC
      star0 = 0
    } else n0 = Math.round((age * Z59) / (2 * SYNODIC))
    corrAnim = { t: realClock, from }
  }

  const update = (t: number, _dtw: number, dtReal: number) => {
    realClock += dtReal
    lastT = t
    if (t0 === null) {
      t0 = t
      regle(t)
    }
    const lt = localTime(t)
    const s = lt.s
    mw.update(s)
    const nights = lt.day - day0
    const th = mw.off24 + mw.th24(s)
    const since = s
    const jf = since < JUMP ? smooth(since / JUMP) : 1
    let rot: number
    if (!astroMode) {
      // une dent par nuit : poussée le soir, bascule du sautoir à minuit
      let adv = s > 12 * 3600 ? Math.min(0.5 * P59, pushStd([C24[0] + RF * Math.cos(th + fStd), C24[1] + RF * Math.sin(th + fStd)])) : 0
      const k = n0 + nights
      let base = -k * P59
      if (jf < 1) {
        base = -(k - 1) * P59 - 0.5 * P59 - 0.5 * P59 * jf
        adv = 0
      }
      rot = base - adv
      moon.rotation.z = rot
      const f = wrap(-rot) / P59
      jStd.set(liftOf(f) * (R59_TIP - R59_ROOT - 0.06))
    } else {
      // étoile de 7 : un cran par nuit ; la roue de lune suit à 16/135 (via la roue intermédiaire)
      let adv = s > 12 * 3600 ? Math.min(0.5 * P7, pushAstro([C24[0] + RF7 * Math.cos(th + f7), C24[1] + RF7 * Math.sin(th + f7)])) : 0
      let base = -(star0 + nights) * P7
      if (jf < 1) {
        base = -(star0 + nights - 1) * P7 - 0.5 * P7 - 0.5 * P7 * jf
        adv = 0
      }
      const sRot = base - adv
      star.rotation.z = sRot
      const pinRot = sRot
      pinion.rotation.z = 0
      idl.rotation.z = meshOffset(pinRot, ZPIN, ZIDL, Math.atan2(I[1] - S[1], I[0] - S[0]))
      rot = rot0Astro + (sRot * ZPIN) / Z135
      moon.rotation.z = rot
      teeth135.rotation.z = meshOffset(idl.rotation.z, ZIDL, Z135, Math.atan2(CM[1] - I[1], CM[0] - I[0])) - rot
      const f = wrap(-sRot) / P7
      j7.set(liftOf(f) * (R7_TIP - R7_ROOT - 0.05))
    }
    // correction : le disque rejoint doucement la nouvelle position
    const ca = clamp01((realClock - corrAnim.t) / 0.35)
    if (ca < 1) moon.rotation.z = rot + (corrAnim.from - rot) * (1 - smooth(ca))
    dispRot = moon.rotation.z
    arrow.group.visible = showLink
    arrow.update(realClock)
  }

  applyMode()

  const shownAge = () => {
    const a = ((-dispRot * SYNODIC) / Math.PI) % SYNODIC
    return a < 0 ? a + SYNODIC : a
  }

  const controls: MechanismControl[] = [
    {
      id: 'astro',
      label: 'Lune astronomique',
      kind: 'toggle',
      value: () => astroMode,
      hint: '135 dents : 1 jour d’écart en 122 ans',
      onPress: () => setMode(!astroMode, lastT),
    },
    { id: 'correct', label: 'Régler sur la vraie lune', kind: 'press', hint: 'Correcteur de lune', onPress: () => regle(lastT) },
    {
      id: 'dial',
      label: 'Guichet',
      kind: 'toggle',
      value: () => showDial,
      hint: 'Masquer pour voir le mécanisme',
      onPress: () => {
        showDial = !showDial
        apPlate.visible = frame.visible = showDial
      },
    },
    { id: 'link', label: 'Liaison avec la minuterie', kind: 'toggle', value: () => showLink, onPress: () => (showLink = !showLink), hint: 'D’où vient l’énergie' },
  ]

  const fmtDays = (d: number) => `${d.toFixed(1).replace('.', ',')} j`
  const readouts = () => {
    const shown = shownAge()
    const real = moonAge(lastT)
    let diff = shown - real
    if (diff > SYNODIC / 2) diff -= SYNODIC
    if (diff < -SYNODIC / 2) diff += SYNODIC
    const toFull = (((SYNODIC / 2 - real) % SYNODIC) + SYNODIC) % SYNODIC
    const full = new Date((lastT + toFull * 86400) * 1000)
    const ecart = Math.abs(diff) < 1 / 24 ? 'moins d’une heure' : Math.abs(diff) < 1 ? `${Math.round(Math.abs(diff) * 24)} h ${diff > 0 ? 'd’avance' : 'de retard'}` : `${fmtDays(Math.abs(diff))} ${diff > 0 ? 'd’avance' : 'de retard'}`
    return [
      { label: 'Lune affichée', value: `${fmtDays(shown)} — ${phaseName(shown)}` },
      { label: 'Lune réelle (moyenne)', value: `${fmtDays(real)} — ${phaseName(real)}` },
      { label: 'Écart', value: ecart, warn: Math.abs(diff) >= 1 },
      { label: 'Précision', value: astroMode ? '1 jour en 122 ans (29,531 25 j)' : '1 jour en 2 ans 8 mois (29,5 j)' },
      { label: 'Prochaine pleine lune', value: `${full.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} (dans ${durationFr(toFull * 86400)})` },
    ]
  }

  return {
    root,
    update,
    controls,
    readouts,
    parts: b.parts,
    extent: 27.5,
    defaultSpeed: 43200,
    tilt: 0.5,
    dispose: () => b.dispose(),
  }
}

export default factory
