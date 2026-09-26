/**
 * GMT à heure locale sautante (vue côté cadran).
 *
 * La roue des heures (menée par la minuterie, un tour en 12 h) porte un sautoir qui tient une étoile
 * de 12 pointes : l'aiguille des heures est sur cette étoile. En voyage, la couronne en position
 * intermédiaire fait tourner la roue de réglage, qui avance ou recule l'étoile d'une heure à la fois
 * (le sautoir bascule d'une pointe à l'autre) : ni les minutes ni l'aiguille 24 h ne bougent.
 * L'aiguille 24 h (heure de référence) est menée par la roue des heures via un renvoi :
 * 32/40 × 20/32 = 1/2 → un tour par jour.
 */
import * as THREE from 'three'
import type { MechanismControl, MechanismFactory } from '../types'
import { Builder, TAU, deg, polar, circle, starOutline, flowArrow, clamp01, smooth, meshOffset, printedTexture, flatRing, printMaterial, textAt, union, wrap } from '../kit'
import { simplify, type Poly, type Pt } from '../../three/geometry/shapes'
import * as P from '../../three/geometry/parts'
import { localTime } from '../time'
import { liftOf } from './calendarKit'

const signedArea = (p: Poly) => {
  let s = 0
  for (let i = 0; i < p.length; i++) s += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1]
  return s / 2
}
const solid = (polys: Poly[]) => union(polys.map((p) => (signedArea(p) < 0 ? [...p].reverse() : p))).map((p) => simplify(p))

const A_MIN = deg(215)
const A_GMT = deg(40)
const M_GMT = 0.1385
const Z_RENVOI = 40
const Z_RPIN = 20
const Z_GMT = 32
const Z_STARGEAR = 48
const Z_SET = 12
const M_SET = 0.07
const A_SET = deg(150)
const STAR_TIP = 1.95
const STAR_ROOT = 1.45
const P12 = TAU / 12
const STEP = 0.25 // durée d'un saut d'heure (s réelles)

/** Aiguille bâton effilée (vers +Y), extrudée à la cote z. */
function hand(b: Builder, parent: THREE.Object3D, L: number, w: number, z: number, tail = 0.6, mat?: THREE.Material) {
  const outline: Pt[] = [
    [-w / 2, -tail],
    [-w / 2, 0],
    [-w * 0.18, L],
    [w * 0.18, L],
    [w / 2, 0],
    [w / 2, -tail],
  ]
  const m = b.shape(parent, solid([outline, circle(0, 0, w * 1.1, 32)]), [circle(0, 0, 0.12, 16)], [z, z + 0.07], 'steel', 0.015)
  if (mat) m.material = mat
  return m
}

const factory: MechanismFactory = ({ M }) => {
  const b = new Builder(M)
  const root = b.root

  // ------------------------------------------------------------ platine et minuterie
  const plate = b.plate(root, [circle(0, 0, 13.2, 256)], [circle(0, 0, 0.62, 32)], [-0.8, 0], 'perlage')
  b.part('platine', 'Platine (côté cadran)', plate)
  const cannon = b.group(root)
  b.pinion(cannon, { leaves: 10, module: 0.1, level: [0.05, 0.2] })
  b.mesh(P.tubeGeometry(0.2, 0.3, 0.2, 1.45), M.steelPolished, cannon)
  hand(b, cannon, 10.6, 0.34, 1.34, 1.4, M.handPolished)
  b.part('chaussee', 'Chaussée et aiguille des minutes', cannon)
  const minuteAt = polar(2.0, A_MIN)
  const minute = b.group(root, minuteAt[0], minuteAt[1])
  b.disc(minute, { teeth: 30, module: 0.1, level: [0.05, 0.15], material: 'brass' })
  b.pinion(minute, { leaves: 8, module: 0.1, level: [0.22, 0.34] })
  b.staff(minute, -0.1, 0.4, 0.07)
  b.part('minuterie', 'Roue de minuterie', minute)

  // roue des heures (base) + sautoir monté dessus
  const hourBase = b.group(root)
  const hbWheel = b.wheel(hourBase, { teeth: 32, module: 0.1, level: [0.22, 0.34], crossings: 4, material: 'brass' })
  b.mesh(P.tubeGeometry(0.36, 0.46, 0.34, 0.52), M.brass, hourBase)
  // sautoir : pivot sur la roue, bec en V dans un creux de l'étoile
  const jPivot = polar(2.55, deg(-60))
  const noseAng = deg(-15) // creux de l'étoile au repos (pointes à 0°, 30°…)
  const nose = polar(STAR_ROOT + 0.05, noseAng)
  const jumper = b.group(hourBase, jPivot[0], jPivot[1])
  const nl: Pt = [nose[0] - jPivot[0], nose[1] - jPivot[1]]
  const u: Pt = [-Math.cos(noseAng), -Math.sin(noseAng)]
  const n: Pt = [-u[1], u[0]]
  const vee: Pt[] = [
    [nl[0] - u[0] * 0.38 + n[0] * 0.26, nl[1] - u[1] * 0.38 + n[1] * 0.26],
    [nl[0] + u[0] * 0.04, nl[1] + u[1] * 0.04],
    [nl[0] - u[0] * 0.38 - n[0] * 0.26, nl[1] - u[1] * 0.38 - n[1] * 0.26],
  ]
  const jMesh = b.lever(jumper, [[0, 0], [nl[0] - u[0] * 0.35, nl[1] - u[1] * 0.35]], 0.3, [0.52, 0.6], [vee], 'steel', 0.1)
  const jScrew = b.screw(hourBase, jPivot[0], jPivot[1], 0.6, 0.26)
  const jSpring = b.spring(hourBase, [polar(2.9, deg(-95)), polar(2.6, deg(-80)), [jPivot[0] + nl[0] * 0.55 - n[0] * 0.25, jPivot[1] + nl[1] * 0.55 - n[1] * 0.25]], 0.1, [0.52, 0.59], true)
  const jArm = Math.hypot(nl[0], nl[1])
  const jSign = Math.sign(-nl[1] * nose[0] + nl[0] * nose[1]) || 1
  b.part('roue-heures', 'Roue des heures (base) et sautoir d’heure', hbWheel, jMesh, jScrew, jSpring)

  // étoile de 12 (heure locale) + roue dentée de réglage + aiguille des heures
  const star = b.group(root)
  const starMesh = b.shape(star, [starOutline(12, STAR_TIP, STAR_ROOT, 0, 0.16)], [circle(0, 0, 0.5, 32)], [0.52, 0.6], 'steel', 0.012)
  const starGear = b.disc(star, { teeth: Z_STARGEAR, module: M_SET, level: [0.42, 0.5], material: 'brass', bore: 0.5 })
  b.mesh(P.tubeGeometry(0.48, 0.58, 0.42, 1.2), M.steelPolished, star)
  const hourHand = hand(b, star, 6.4, 0.46, 1.14, 1.0, M.handPolished)
  b.part('etoile-heures', 'Étoile de 12 (heure locale) et aiguille des heures', starMesh, starGear, hourHand)

  // roue de réglage (couronne en position intermédiaire)
  const setAt = polar(M_SET * ((Z_STARGEAR + Z_SET) / 2), A_SET)
  const setW = b.group(root, setAt[0], setAt[1])
  const setMesh = b.disc(setW, { teeth: Z_SET, module: M_SET, level: [0.42, 0.5], material: 'steel' })
  b.staff(setW, -0.1, 0.62, 0.06)
  b.part('reglage', 'Roue de réglage de l’heure locale', setMesh)

  // renvoi 24 h et roue 24 h (aiguille GMT)
  const renvoiAt = polar((0.1 * (32 + Z_RENVOI)) / 2, A_GMT)
  const renvoi = b.group(root, renvoiAt[0], renvoiAt[1])
  const rW = b.wheel(renvoi, { teeth: Z_RENVOI, module: 0.1, level: [0.22, 0.34], crossings: 4 })
  const rP = b.pinion(renvoi, { leaves: Z_RPIN, module: M_GMT, level: [0.66, 0.78] })
  b.staff(renvoi, -0.1, 0.9, 0.08)
  const gmt = b.group(root)
  const gWheel = b.wheel(gmt, { teeth: Z_GMT, module: M_GMT, level: [0.66, 0.78], crossings: 4, material: 'gilt' })
  b.mesh(P.tubeGeometry(0.34, 0.44, 0.78, 1.28), M.steelPolished, gmt)
  const gmtHand = new THREE.Group()
  gmt.add(gmtHand)
  const redLacquer = b.own(new THREE.MeshPhysicalMaterial({ color: '#b3261e', roughness: 0.35, clearcoat: 0.6 }))
  const gHandMesh = hand(b, gmtHand, 10.2, 0.2, 1.24, 1.2, redLacquer)
  const arrowTip = b.shape(gmtHand, [[[-0.42, 9.1], [0.42, 9.1], [0, 10.4]]], [], [1.24, 1.31], 'steel', 0.01)
  arrowTip.material = redLacquer
  b.part('gmt', 'Renvoi et roue 24 h (aiguille de référence)', rW, rP, gWheel, gHandMesh, arrowTip)

  // ------------------------------------------------------------ cadran fantôme + rehaut 24 h
  const R24 = 12.9
  const tex24 = printedTexture(R24, (g) => {
    g.fillStyle = '#16181c'
    g.fillRect(-R24, -R24, 2 * R24, 2 * R24)
    for (let h = 0; h < 24; h++) {
      const a = deg(90) - (h * TAU) / 24
      g.fillStyle = h >= 6 && h < 18 ? '#e9e4d8' : '#9aa3b5'
      if (h % 2 === 0) {
        const [x, y] = polar(12.15, a)
        textAt(g, String(h).padStart(2, '0'), x, y, a - Math.PI / 2, 0.62, 'Inter', 700)
      } else {
        const [x, y] = polar(12.15, a)
        g.beginPath()
        g.arc(x, y, 0.1, 0, TAU)
        g.fill()
      }
    }
  })
  b.own(tex24)
  const ring24 = b.mesh(flatRing(11.45, R24 - 0.02, 1.08, 256), b.own(printMaterial(tex24, { roughness: 0.4, clearcoat: 0.5 })))
  ring24.castShadow = false
  const ghostMat = b.own(new THREE.MeshPhysicalMaterial({ color: '#f4efe6', roughness: 0.4, transparent: true, opacity: 0.1, depthWrite: false }))
  const ghost = b.shape(root, [circle(0, 0, 11.45, 256)], [circle(0, 0, 0.7, 24)], [1.0, 1.04], 'steel', 0)
  ghost.material = ghostMat
  ghost.castShadow = false
  ghost.renderOrder = 5
  // index d'heures (appliques)
  const idx: THREE.Object3D[] = []
  for (let h = 0; h < 12; h++) {
    const a = deg(90) - h * P12
    const m = b.shape(root, [[[-0.2, 0], [0.2, 0], [0.2, h % 3 === 0 ? 1.4 : 0.9], [-0.2, h % 3 === 0 ? 1.4 : 0.9]]], [], [1.04, 1.1], 'rhodium', 0.02)
    m.position.set(...polar(9.6, a), 0)
    m.rotation.z = a - Math.PI / 2
    idx.push(m)
  }
  b.part('cadran', 'Cadran et rehaut 24 h', ghost, ring24, ...idx)

  // ------------------------------------------------------------ liaison
  const arrow = flowArrow(b, [
    [minuteAt[0] + 0.5, minuteAt[1] + 1.4, 0.9],
    [0.6, 1.6, 1.0],
    [renvoiAt[0] - 0.6, renvoiAt[1] - 0.8, 0.95],
  ])

  // ------------------------------------------------------------ calages
  const offCannon = 0
  const offMinute = meshOffset(offCannon, 10, 30, A_MIN)
  const offHour = meshOffset(offMinute, 8, 32, A_MIN - Math.PI)
  const offRenvoi = meshOffset(offHour, 32, Z_RENVOI, A_GMT)

  // ------------------------------------------------------------ état
  let offset = 0 // heures d'écart heure locale − référence
  let anim: { t: number; from: number; to: number } | null = null
  let realClock = 0
  let lastT = 0
  let showLink = true

  const update = (t: number, _dtw: number, dtReal: number) => {
    realClock += dtReal
    lastT = t
    const s = localTime(t).s
    const thHour = (-TAU * s) / 43200
    const thMin = -4 * thHour
    cannon.rotation.z = offCannon - 3 * thMin
    minute.rotation.z = offMinute + thMin
    hourBase.rotation.z = offHour + thHour
    // roue 24 h : renvoi 32/40, pignon 20 / roue 32
    const thRenvoi = (-thHour * 32) / Z_RENVOI
    renvoi.rotation.z = offRenvoi + thRenvoi
    gmt.rotation.z = (-thRenvoi * Z_RPIN) / Z_GMT
    // étoile : suit la roue des heures, décalée d'un nombre entier d'heures (sauts animés)
    let rel = -offset * P12
    if (anim) {
      const k = clamp01((realClock - anim.t) / STEP)
      rel = -(anim.from + (anim.to - anim.from) * smooth(k)) * P12
      if (k >= 1) anim = null
    }
    star.rotation.z = thHour + rel
    // l'étoile et le sautoir : le bec se soulève au passage d'une pointe
    jumper.rotation.z = (jSign * liftOf(wrap(-rel) / P12) * (STAR_TIP - STAR_ROOT - 0.08)) / jArm
    setW.rotation.z = (rel * Z_STARGEAR) / Z_SET
    arrow.group.visible = showLink
    arrow.update(realClock)
  }

  const jump = (d: number) => {
    const from = anim ? anim.to : offset
    offset = from + d
    anim = { t: realClock, from, to: offset }
  }
  const controls: MechanismControl[] = [
    { id: 'plus', label: 'Heure locale +1 h', kind: 'press', hint: 'Vers l’est : l’aiguille saute', onPress: () => jump(1) },
    { id: 'minus', label: 'Heure locale −1 h', kind: 'press', hint: 'Vers l’ouest', onPress: () => jump(-1) },
    { id: 'link', label: 'Liaison avec la minuterie', kind: 'toggle', value: () => showLink, onPress: () => (showLink = !showLink), hint: 'D’où vient l’énergie' },
  ]
  const fmt = (sec: number) => {
    const v = ((sec % 86400) + 86400) % 86400
    const h = Math.floor(v / 3600)
    const m = Math.floor((v % 3600) / 60)
    return `${String(h).padStart(2, '0')} h ${String(m).padStart(2, '0')}`
  }
  const readouts = () => {
    const s = localTime(lastT).s
    return [
      { label: 'Heure de référence', value: `${fmt(s)} (aiguille 24 h)` },
      { label: 'Heure locale', value: `${fmt(s + offset * 3600)} (aiguille des heures)` },
      { label: 'Décalage', value: offset === 0 ? 'aucun' : `${offset > 0 ? '+' : '−'}${Math.abs(offset)} h` },
      { label: 'Minutes et 24 h', value: 'intactes pendant le réglage : la montre ne s’arrête pas' },
    ]
  }

  return { root, update, controls, readouts, parts: b.parts, extent: 29, defaultSpeed: 60, tilt: 0.45, dispose: () => b.dispose() }
}

export default factory
