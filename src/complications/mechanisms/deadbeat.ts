/**
 * Seconde morte (seconde « foudroyante » d'une seconde), vue côté cadran.
 *
 * La roue de secondes du rouage tourne en continu (un tour par minute) et arme un petit spiral de
 * remontoir ; à l'autre bout du spiral, la roue de seconde morte (aiguille) est retenue : son
 * pignon mène une étoile à 6 bras, 10 fois plus vite, qu'un flirt (levier léger) arrête. Une roue de
 * déclenchement, multipliée depuis le rouage (80/8 × 48/8 = 60), fait un tour par seconde : sa
 * goupille soulève le flirt, l'étoile échappe d'un bras (un sixième de tour = une seconde) et
 * l'aiguille saute de 6° d'un coup, poussée par le spiral qui se détend d'autant.
 */
import * as THREE from 'three'
import type { MechanismControl, MechanismFactory } from '../types'
import { Builder, TAU, deg, polar, circle, flowArrow, clamp01, smooth, union, capsule, printedTexture, flatRing, printMaterial } from '../kit'
import { simplify, type Poly, type Pt } from '../../three/geometry/shapes'
import * as P from '../../three/geometry/parts'

const signedArea = (p: Poly) => {
  let s = 0
  for (let i = 0; i < p.length; i++) s += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1]
  return s / 2
}
const solid = (polys: Poly[]) => union(polys.map((p) => (signedArea(p) < 0 ? [...p].reverse() : p))).map((p) => simplify(p))
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]]
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k]
const ang = (a: Pt) => Math.atan2(a[1], a[0])
const unit = (a: number): Pt => [Math.cos(a), Math.sin(a)]

const M4 = 0.07
const Z4 = 80
const ZIP = 8
const ZI = 48
const ZRP = 8
const MS = 0.08
const ZS = 60
const ZSP = 6
const ARMS = 6
const R_STAR = 1.15
/** Durée de l'échappement de l'étoile (s de montre). */
const JUMP = 0.035

const CI = polar(M4 * ((Z4 + ZIP) / 2), deg(250))
const CR = add(CI, mul(unit(deg(180)), M4 * ((ZI + ZRP) / 2)))
const CS = polar(MS * ((ZS + ZSP) / 2), deg(180))

const factory: MechanismFactory = ({ M }) => {
  const b = new Builder(M)
  const root = b.root

  const plate = b.plate(root, [circle(0, 0, 10.5, 200)], [], [-0.8, 0], 'perlage')
  b.part('platine', 'Platine', plate)

  // ------------------------------------------------------------ roue de secondes du rouage (continue) + virole du spiral
  const fourth = b.group(root)
  const w4 = b.wheel(fourth, { teeth: Z4, module: M4, level: [0.2, 0.32], crossings: 5 })
  b.mesh(P.tubeGeometry(0.2, 0.3, 0.32, 0.72), M.steelPolished, fourth)
  // bras porte-piton du spiral (solidaire de la roue continue)
  const studArm = b.shape(fourth, solid([circle(0, 0, 0.42, 32), ...capsule([0, 0], polar(2.15, deg(-112)), 0.34), circle(...polar(2.15, deg(-112)), 0.28, 20)]), [circle(0, 0, 0.2, 16)], [0.36, 0.44], 'steel', 0.015)
  const stud = b.mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 16).rotateX(Math.PI / 2), M.steelPolished, fourth)
  stud.position.set(...polar(2.15, deg(-112)), 0.6)
  b.part('rouage', 'Roue de secondes du rouage (tourne en continu)', w4, studArm, stud)

  // ------------------------------------------------------------ spiral de remontoir (entre la roue continue et la roue morte)
  const hs = new P.Hairspring(0.34, 1.95, 7, 0.5, 0.66, 0.04, deg(-112))
  const hsMat = b.own(M.nivarox.clone())
  const hsMesh = new THREE.Mesh(hs.geometry, hsMat)
  hsMesh.castShadow = true
  const hsFrame = b.group(fourth)
  hsFrame.add(hsMesh)
  b.part('spiral', 'Spiral de remontoir (réserve d’une seconde)', hsMesh)

  // ------------------------------------------------------------ roue de seconde morte + aiguille
  const dead = b.group(root)
  const wDead = b.wheel(dead, { teeth: ZS, module: MS, level: [0.8, 0.9], crossings: 4, material: 'gilt' })
  b.staff(dead, -0.2, 1.6, 0.08)
  const collet = b.mesh(P.tubeGeometry(0.08, 0.34, 0.45, 0.72), M.steelPolished, dead)
  const handG = b.group(dead)
  const handOutline: Pt[] = [
    [-0.07, -2.4],
    [-0.08, 0],
    [-0.02, 8.6],
    [0.02, 8.6],
    [0.08, 0],
    [0.07, -2.4],
  ]
  const handMesh = b.shape(handG, solid([handOutline, circle(0, 0, 0.28, 24), circle(0, -2.1, 0.42, 24)]), [circle(0, 0, 0.06, 12)], [1.5, 1.56], 'steel', 0.01)
  handMesh.material = M.bluedSteel
  b.part('seconde-morte', 'Roue de seconde morte et aiguille', wDead, collet, handMesh)

  // ------------------------------------------------------------ pignon et étoile à 6 bras
  const starG = b.group(root, CS[0], CS[1])
  const sp = b.pinion(starG, { leaves: ZSP, module: MS, level: [0.8, 0.9] })
  // bras de l'étoile : un bras est calé contre la palette du flirt au repos
  const armPoly = (a: number): Pt[] => [polar(0.35, a - deg(14)), polar(R_STAR, a - deg(4)), polar(R_STAR, a + deg(2)), polar(0.35, a + deg(10))]
  const flirtAt = deg(-40) // direction (depuis l'étoile) de la palette
  const starMesh = b.shape(starG, solid([circle(0, 0, 0.4, 24), ...Array.from({ length: ARMS }, (_, k) => armPoly(flirtAt + deg(6) + (k * TAU) / ARMS))]), [circle(0, 0, 0.07, 12)], [0.98, 1.08], 'steel', 0.012)
  b.staff(starG, -0.2, 1.2, 0.07)
  b.part('etoile', 'Pignon et étoile à 6 bras (1 bras = 1 seconde)', sp, starMesh)

  // ------------------------------------------------------------ rouage de déclenchement : intermédiaire, roue d'un tour par seconde
  const inter = b.group(root, CI[0], CI[1])
  const ip = b.pinion(inter, { leaves: ZIP, module: M4, level: [0.2, 0.32] })
  const iw = b.wheel(inter, { teeth: ZI, module: M4, level: [0.42, 0.52], crossings: 4, material: 'brass' })
  b.staff(inter, -0.2, 0.7, 0.06)
  const rel = b.group(root, CR[0], CR[1])
  const rp = b.pinion(rel, { leaves: ZRP, module: M4, level: [0.42, 0.52] })
  const tailAng = ang(sub(CS, CR)) + deg(35) // où la goupille rencontre la queue du flirt
  const relDisc = b.shape(rel, solid([circle(0, 0, 0.3, 24), ...capsule([0, 0], polar(0.78, tailAng), 0.3)]), [circle(0, 0, 0.06, 12)], [0.98, 1.06], 'steel', 0.01)
  const pin = b.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 14).rotateX(Math.PI / 2), M.steelPolished, rel)
  pin.position.set(...polar(0.78, tailAng), 1.12)
  b.staff(rel, -0.2, 1.2, 0.06)
  b.part('declenchement', 'Roue de déclenchement (1 tour par seconde) et sa goupille', ip, iw, rp, relDisc, pin)

  // ------------------------------------------------------------ flirt
  const pallet = add(CS, polar(R_STAR + 0.02, flirtAt)) // point d'arrêt du bras
  const tail = add(CR, polar(0.78 + 0.16, tailAng))
  const PF = add(mul(add(pallet, tail), 0.5), mul(unit(ang(sub(tail, pallet)) + Math.PI / 2), -1.2))
  const flirt = b.group(root, PF[0], PF[1])
  const pl = sub(pallet, PF)
  const tl = sub(tail, PF)
  const flirtMesh = b.shape(flirt, solid([circle(0, 0, 0.3, 24), ...capsule([0, 0], pl, 0.22), ...capsule([0, 0], tl, 0.2)]), [circle(0, 0, 0.07, 12)], [1.1, 1.16], 'steel', 0.01)
  const stone = b.mesh(new THREE.BoxGeometry(0.22, 0.18, 0.2), M.ruby, flirt)
  stone.position.set(pl[0], pl[1], 1.05)
  stone.rotation.z = ang(pl)
  b.screw(root, PF[0], PF[1], 1.16, 0.22)
  const fSpring = b.spring(root, [add(PF, [0.9, 1.3]), add(PF, [0.45, 0.8]), add(PF, mul(pl, 0.3))], 0.08, [1.1, 1.15], true)
  b.part('flirt', 'Flirt (arrête l’étoile, levé chaque seconde)', flirtMesh, stone, fSpring)
  // sens de levée : la queue poussée vers l'extérieur par la goupille
  const liftSign = Math.sign(-tl[1] * Math.cos(tailAng) + tl[0] * Math.sin(tailAng)) || 1

  // ------------------------------------------------------------ cadran fantôme gradué
  const R = 9.6
  const tex = printedTexture(R, (g) => {
    g.fillStyle = '#efebe3'
    g.fillRect(-R, -R, 2 * R, 2 * R)
    g.strokeStyle = '#111'
    for (let s = 0; s < 60; s++) {
      const a = deg(90) - (s * TAU) / 60
      const [x0, y0] = polar(8.7, a)
      const [x1, y1] = polar(s % 5 === 0 ? 9.4 : 9.1, a)
      g.lineWidth = s % 5 === 0 ? 0.09 : 0.04
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
    }
  })
  b.own(tex)
  const chapter = b.mesh(flatRing(8.6, 9.55, 1.4, 256), b.own(printMaterial(tex, { roughness: 0.55, clearcoat: 0.1 })))
  chapter.castShadow = false
  b.part('cadran', 'Minuterie graduée en secondes', chapter)

  const arrow = flowArrow(b, [
    [-3.0, 3.2, 0.5],
    [-1.4, 1.6, 0.6],
    [0.3, 0.8, 0.9],
    [CS[0] + 0.8, CS[1] + 0.6, 1.2],
  ])

  // ------------------------------------------------------------ état
  let dead_mode = true
  let showLink = true
  let realClock = 0
  let tension = 0
  let lastSec = 0
  let flirtUp = false
  const PRE = deg(40) // précontrainte du spiral

  const update = (t: number, _dtw: number, dtReal: number) => {
    realClock += dtReal
    // roue continue : un tour par minute, sens horaire (vue cadran)
    const th4 = (-TAU * t) / 60
    fourth.rotation.z = th4
    inter.rotation.z = (-th4 * Z4) / ZIP
    rel.rotation.z = (th4 * Z4 * ZI) / (ZIP * ZRP)
    // seconde morte : saut au début de chaque seconde (étoile échappée pendant JUMP)
    const k = Math.floor(t)
    const f = t - k
    const jf = f < JUMP ? smooth(f / JUMP) : 1
    const thDead = dead_mode ? (-TAU * (k - 1 + jf)) / 60 : th4
    dead.rotation.z = thDead
    starG.rotation.z = (-thDead * ZS) / ZSP
    // spiral : armé de (continue − morte), précontrainte comprise
    tension = th4 - thDead
    hs.update(PRE - tension)
    hsFrame.rotation.z = 0
    // flirt : soulevé par la goupille autour du début de la seconde
    const lift = dead_mode ? (f < 0.06 ? Math.sin((Math.PI * f) / 0.06) : f > 0.97 ? Math.sin((Math.PI * (f - 0.97)) / 0.06) * 0.5 : 0) : 1
    flirtUp = lift > 0.3
    flirt.rotation.z = liftSign * deg(9) * clamp01(lift)
    lastSec = k
    arrow.group.visible = showLink
    arrow.update(realClock)
  }

  const controls: MechanismControl[] = [
    {
      id: 'mode',
      label: 'Seconde morte',
      kind: 'toggle',
      value: () => dead_mode,
      hint: 'Désactiver : trotteuse continue',
      onPress: () => (dead_mode = !dead_mode),
    },
    { id: 'link', label: 'Liaison avec le rouage', kind: 'toggle', value: () => showLink, onPress: () => (showLink = !showLink), hint: 'D’où vient l’énergie' },
  ]
  const readouts = () => [
    { label: 'Aiguille', value: dead_mode ? `saute une fois par seconde (${lastSec % 60} s)` : 'glisse en continu (spiral court-circuité)' },
    { label: 'Spiral de remontoir', value: `armé de ${((Math.abs(tension) * 180) / Math.PI).toFixed(1).replace('.', ',')}° sur 6°` },
    { label: 'Flirt', value: flirtUp ? 'levé : l’étoile échappe d’un bras' : 'au repos : l’étoile est arrêtée' },
  ]

  return { root, update, controls, readouts, parts: b.parts, extent: 22, defaultSpeed: 1, tilt: 0.45, dispose: () => b.dispose() }
}

export default factory
