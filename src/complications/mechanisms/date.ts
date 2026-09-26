/**
 * Date (quantième) — variante semi-instantanée et variante instantanée ; option jour-date.
 *
 * Semi-instantanée : la roue 24 h (menée par la roue des heures, rapport 1:2) porte un doigt qui
 * accroche une dent de l'anneau des quantièmes vers 23 h et le pousse ; à minuit, la pointe de la
 * dent passe le bec du sautoir, qui fait basculer l'anneau d'un coup sur la date suivante.
 * Instantanée : une came de la roue 24 h soulève un levier à ressort pendant toute la journée ; à
 * minuit, le palpeur tombe de la marche de la came et le doigt du levier fait sauter la date en
 * quelques millisecondes.
 * Jour-date : un second doigt de la roue 24 h pousse une étoile de 7 dents, solidaire du disque des
 * jours (ajouré ici pour laisser voir le mécanisme), tenue par son propre sautoir.
 * Le mécanisme compte toujours 31 jours : après un mois de 30 jours (et après février), il faut
 * corriger la date à la main (correcteur rapide).
 */
import * as THREE from 'three'
import type { MechanismControl, MechanismFactory } from '../types'
import { Builder, TAU, deg, polar, internalTeeth, starOutline, printedTexture, textAt, flatRing, printMaterial, flowArrow, circle, clamp01, smooth, meshOffset, wrap } from '../kit'
import { localTime, DAY, durationFr, JOURS, MOIS } from '../time'
import { roundedRect } from '../../three/geometry/shapes'
import * as P from '../../three/geometry/parts'
import type { Pt, Poly } from '../../three/geometry/shapes'

const TEETH = 31
const PITCH = TAU / TEETH
const R_TIP = 8.6
const R_ROOT = 9.05
const R_OUT = 11.0
const C24: Pt = polar(4.8, deg(25))
/** Rayon du doigt de quantième sur la roue 24 h. */
const RF = 4.1
/** Fraction de pas au-delà de laquelle le sautoir fait basculer l'anneau. */
const SNAP = 0.52
/** Durée physique d'un saut (s de montre). */
const JUMP = 0.02
/** Sautoir : pivot, bec au repos (dans le creux à −2 pas). */
const PJ: Pt = polar(6.4, deg(-55))
const NOSE_REST: Pt = polar(R_ROOT - 0.06, -2 * PITCH)

/** Demi-largeur angulaire d'une dent (flanc) au rayon r. */
const flank = (r: number) => PITCH * (0.11 + (0.21 * (Math.min(R_ROOT, Math.max(R_TIP, r)) - R_TIP)) / (R_ROOT - R_TIP))

// ------------------------------------------------------------------ jour de la semaine
const DT = 7
const DP = TAU / DT
const RS_TIP = 3.3
const RS_ROOT = 2.25
/** Pointe de la dent que le doigt des jours poussera, au repos (côté trigonométrique de la ligne O–roue 24 h). */
const TOOTH0 = deg(25) + 0.3 * DP
/** Rayon du doigt des jours sur la roue 24 h. */
const RF2 = 2.4
const D_IN = 6.15
const D_OUT = 7.95
/** Abréviations imprimées, dans l'ordre de getDay() (0 = dimanche). */
const ABBR = ['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM']

export interface DateOptions {
  /** Jour-date : ajoute l'étoile et le disque des jours (guichet à 12 h). */
  day?: boolean
}

export function dateFactory(opts: DateOptions = {}): MechanismFactory {
  return ({ M }) => {
    const b = new Builder(M)
    const root = b.root
    const withDay = !!opts.day

    // ------------------------------------------------------------ platine (côté cadran)
    const plate = b.plate(root, [circle(0, 0, 13.2, 256)], [circle(0, 0, 0.62, 32)], [-0.8, 0], 'perlage')
    b.part('platine', 'Platine (côté cadran)', plate)

    // ------------------------------------------------------------ minuterie du mouvement de base
    const cannon = b.group(root)
    const cannonMesh = b.pinion(cannon, { leaves: 10, module: 0.1, level: [0.05, 0.2] })
    b.mesh(P.tubeGeometry(0.26, 0.38, 0.2, 1.3), M.steelPolished, cannon)
    b.part('chaussee', 'Chaussée (minutes)', cannon)

    const minuteAt = polar(2.0, deg(215))
    const minute = b.group(root, minuteAt[0], minuteAt[1])
    const minuteWheel = b.disc(minute, { teeth: 30, module: 0.1, level: [0.05, 0.15], material: 'brass' })
    b.pinion(minute, { leaves: 8, module: 0.1, level: [0.22, 0.34] })
    b.staff(minute, -0.1, 0.4, 0.07)
    b.part('minuterie', 'Roue de minuterie', minute)

    const hour = b.group(root)
    const hourWheel = b.wheel(hour, { teeth: 32, module: 0.1, level: [0.22, 0.34], crossings: 0, material: 'brass' })
    b.mesh(P.tubeGeometry(0.42, 0.56, 0.34, 1.05), M.brass, hour)
    b.part('heures', 'Roue des heures', hour)

    // ------------------------------------------------------------ roue 24 h + doigt
    const g24 = b.group(root, C24[0], C24[1])
    const w24 = b.wheel(g24, { teeth: 64, module: 0.1, level: [0.22, 0.34], crossings: 5 })
    b.staff(g24, -0.1, 0.7, 0.1)
    b.part('roue24', 'Roue 24 h', w24)

    // calage des dentures (même règle que le compilateur)
    const offCannon = 0
    const offMinuteW = meshOffset(offCannon, 10, 30, deg(215))
    const offMinuteP = offMinuteW // pignon et roue solidaires : leur phase relative n'importe pas
    const offHour = meshOffset(offMinuteP, 8, 32, deg(35))
    const off24 = meshOffset(offHour, 32, 64, deg(25))

    // ------------------------------------------------------------ anneau des quantièmes
    const teeth = internalTeeth(TEETH, R_TIP, R_ROOT, 0.22).map(([x, y]) => {
      const c = Math.cos(PITCH / 2)
      const s = Math.sin(PITCH / 2)
      return [x * c - y * s, x * s + y * c] as Pt
    })
    const ringGroup = b.group(root)
    const lacquer = b.own(new THREE.MeshPhysicalMaterial({ color: '#efebe3', roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.25 }))
    const ringBody = b.shape(ringGroup, [circle(0, 0, R_OUT, 256)], [teeth], [0.45, 0.6], 'steel', 0.015)
    ringBody.material = [lacquer, lacquer]
    const print = printedTexture(R_OUT - 0.05, (g) => {
      g.fillStyle = '#efebe3'
      g.fillRect(-R_OUT, -R_OUT, 2 * R_OUT, 2 * R_OUT)
      g.fillStyle = '#050607'
      for (let n = 1; n <= TEETH; n++) {
        const a = -(n - 1) * PITCH
        const [x, y] = polar(10.02, a)
        textAt(g, String(n), x, y, a, 1.3, 'Inter', 700)
      }
    })
    b.own(print)
    const ringPrint = b.mesh(flatRing(R_ROOT + 0.06, R_OUT - 0.05, 0.602), b.own(printMaterial(print, { roughness: 0.55, clearcoat: 0.1 })), ringGroup)
    ringPrint.castShadow = false
    b.part('anneau', 'Anneau des quantièmes (31 dents)', ringGroup)

    // semelles de maintien de l'anneau (vis bleuies)
    const shoes: THREE.Object3D[] = []
    for (const a of [deg(100), deg(220), deg(320)]) {
      const shoe = b.shape(root, [roundedRect(1.6, 1.0, 0.3).map(([x, y]) => [x + 11.1, y] as Pt)], [], [0.62, 0.72], 'rhodium', 0.03)
      shoe.rotation.z = a
      const [sx, sy] = polar(11.55, a)
      shoes.push(shoe, b.screw(root, sx, sy, 0.72, 0.34))
    }
    b.part('semelles', 'Semelles de maintien', ...shoes)

    // ------------------------------------------------------------ doigt semi-instantané
    // calage du doigt : la bascule du sautoir tombe à minuit pile (roue 24 h à l'angle 0)
    /** Avance de l'anneau (rad) imposée par le doigt placé à l'angle φ (repère monde), dent visée j. */
    const pushOf = (phi: number, j: number) => {
      const F: Pt = [C24[0] + RF * Math.cos(phi), C24[1] + RF * Math.sin(phi)]
      const rF = Math.hypot(F[0], F[1])
      if (rF <= R_TIP + 0.02) return -1
      const aF = Math.atan2(F[1], F[0])
      // flanc arrière de la dent j (anneau au repos) : j·p + p/2 − demi-largeur
      return aF - (j * PITCH + PITCH / 2 - flank(rF))
    }
    const J = Math.round((deg(25) - PITCH / 2) / PITCH)
    let lo = deg(-60)
    let hi = deg(25)
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2
      if (pushOf(m, J) < SNAP * PITCH) lo = m
      else hi = m
    }
    const phiSnap = (lo + hi) / 2
    // local : φ = off24 + θ24 + fingerLocal, avec θ24 = 0 à minuit
    const fingerLocal = phiSnap - off24
    const finger = b.group(g24)
    const fingerTip = polar(RF, fingerLocal)
    const fingerMesh = b.lever(finger, [polar(0.9, fingerLocal), fingerTip], 0.3, [0.45, 0.58], [circle(0, 0, 0.62, 32)], 'steel', 0.1)
    b.part('doigt', 'Doigt de quantième', fingerMesh)

    // ------------------------------------------------------------ sautoir et son ressort
    const jumperGroup = b.group(root, PJ[0], PJ[1])
    const noseRel: Pt = [NOSE_REST[0] - PJ[0], NOSE_REST[1] - PJ[1]]
    const noseAngle = Math.atan2(noseRel[1], noseRel[0])
    const L = Math.hypot(noseRel[0], noseRel[1])
    // bec en V qui s'engage entre deux dents
    const along = polar(1, noseAngle)
    const side = polar(1, noseAngle + Math.PI / 2)
    const tipPt: Pt = [noseRel[0] + along[0] * 0.05, noseRel[1] + along[1] * 0.05]
    const wedge: Pt[] = [
      [noseRel[0] - along[0] * 0.55 + side[0] * 0.34, noseRel[1] - along[1] * 0.55 + side[1] * 0.34],
      tipPt,
      [noseRel[0] - along[0] * 0.55 - side[0] * 0.34, noseRel[1] - along[1] * 0.55 - side[1] * 0.34],
    ]
    const jumper = b.lever(jumperGroup, [[0, 0], [noseRel[0] - along[0] * 0.5, noseRel[1] - along[1] * 0.5]], 0.36, [0.45, 0.58], [wedge], 'steel', 0.12)
    const jumperScrew = b.screw(root, PJ[0], PJ[1], 0.58, 0.36)
    b.part('sautoir', 'Sautoir', jumper, jumperScrew)
    // ressort : lame fixée par une goupille, appuyée sur le dos du sautoir
    const springAnchor = polar(7.2, deg(-78))
    const springTouch: Pt = [PJ[0] + noseRel[0] * 0.55 - side[0] * 0.3, PJ[1] + noseRel[1] * 0.55 - side[1] * 0.3]
    const springPts: Pt[] = [springAnchor]
    for (let i = 1; i <= 8; i++) {
      const u = i / 8
      const bow = Math.sin(u * Math.PI) * 0.6
      springPts.push([springAnchor[0] + (springTouch[0] - springAnchor[0]) * u + bow * -0.5, springAnchor[1] + (springTouch[1] - springAnchor[1]) * u + bow * 0.4])
    }
    const spring = b.spring(root, springPts, 0.16, [0.45, 0.55], true)
    const springPin = b.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 16).rotateX(Math.PI / 2), M.steelPolished)
    springPin.position.set(springAnchor[0], springAnchor[1], 0.55)
    b.part('ressort', 'Ressort de sautoir', spring, springPin)

    /** Angle du sautoir (rad, autour de son pivot) pour une phase δ de l'anneau dans le pas. */
    const jumperAngle = (phase: number) => {
      const x = ((phase / PITCH) % 1 + 1) % 1
      const lift = 2 * Math.min(x, 1 - x) // 0 dans le creux, 1 sur la pointe
      const target = R_ROOT - 0.06 - (R_ROOT - R_TIP - 0.02) * lift
      let a = -0.3
      let c = 0.3
      for (let i = 0; i < 30; i++) {
        const m = (a + c) / 2
        const n = polar(L, noseAngle + m)
        const r = Math.hypot(PJ[0] + n[0], PJ[1] + n[1])
        if (r > target) a = m
        else c = m
      }
      return (a + c) / 2
    }

    // ------------------------------------------------------------ variante instantanée : came + levier
    const instant = b.group(root)
    const PL: Pt = polar(7.7, deg(78))
    const FEELER_R = 2.6 // distance pivot → palpeur
    const armedAngle = deg(-9)
    /** Levier : angle (autour de PL) en fonction du « soulèvement » u ∈ [0, 1]. */
    const leverDir0 = Math.atan2(C24[1] - PL[1], C24[0] - PL[0]) + deg(8)
    const leverAngle = (u: number) => armedAngle * u
    const leverFinger: Pt = polar(5.2, leverDir0 + deg(-40))
    const leverGroup = b.group(instant, PL[0], PL[1])
    const feelerLocal: Pt = polar(FEELER_R, leverDir0)
    const instLever = b.lever(leverGroup, [[0, 0], feelerLocal, leverFinger], 0.34, [0.45, 0.57], [circle(leverFinger[0], leverFinger[1], 0.3, 20)], 'steel', 0.12)
    const feeler = b.mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 16).rotateX(Math.PI / 2), M.ruby, leverGroup)
    feeler.position.set(feelerLocal[0], feelerLocal[1], 0.32)
    const leverScrew = b.screw(instant, PL[0], PL[1], 0.57, 0.36)
    // came en spirale sur la roue 24 h : profil calculé d'après le palpeur (cohérence exacte)
    const camPts: Pt[] = []
    const N = 180
    for (let i = 0; i <= N; i++) {
      const u = i / N // 0 juste après minuit → 1 juste avant minuit
      const la = leverAngle(u)
      const fw = polar(FEELER_R, leverDir0 + la)
      const Fw: Pt = [PL[0] + fw[0] - C24[0], PL[1] + fw[1] - C24[1]]
      const r = Math.hypot(Fw[0], Fw[1]) - 0.16
      const theta24 = u * TAU
      const local = Math.atan2(Fw[1], Fw[0]) - off24 - theta24
      camPts.push(polar(r, local))
    }
    const camMesh = b.shape(g24, [camPts], [circle(0, 0, 0.12, 16)], [0.3, 0.44], 'steel', 0.012)
    const instSpring = b.spring(
      instant,
      [polar(9.6, deg(96)), polar(9.3, deg(90)), [PL[0] + leverFinger[0] * 0.35, PL[1] + leverFinger[1] * 0.35 + 0.4]],
      0.15,
      [0.45, 0.55],
      true,
    )
    b.part('instantane', 'Came et levier instantané', instLever, feeler, leverScrew, camMesh, instSpring)

    // ------------------------------------------------------------ jour de la semaine (jour-date)
    let day: {
      star: THREE.Group
      jumper: THREE.Group
      jSign: number
      jArm: number
      advOf: (phi: number) => number
      fingerLocal: number
    } | null = null
    if (withDay) {
      const w = 0.18 / RS_TIP / 2
      const flankOff = (r: number) => w + (DP / 2 - w) * clamp01((RS_TIP - r) / (RS_TIP - RS_ROOT))
      /** Avance (rad, sens horaire) imposée à l'étoile par le doigt à l'angle φ (monde). */
      const advOf = (phi: number) => {
        const F: Pt = [C24[0] + RF2 * Math.cos(phi), C24[1] + RF2 * Math.sin(phi)]
        const rF = Math.hypot(F[0], F[1])
        if (rF >= RS_TIP) return 0
        return Math.max(0, wrapPiLocal(TOOTH0 + flankOff(rF) - Math.atan2(F[1], F[0])))
      }
      // calage du doigt des jours : la pointe passe le sautoir (demi-pas) à minuit
      let phi0 = deg(205) - deg(100)
      let prev = advOf(phi0)
      let found = deg(205)
      for (let a = phi0; a <= deg(215); a += deg(0.1)) {
        const v = advOf(a)
        if (prev < 0.5 * DP && v >= 0.5 * DP) {
          let l2 = a - deg(0.1)
          let h2 = a
          for (let i = 0; i < 40; i++) {
            const m2 = (l2 + h2) / 2
            if (advOf(m2) < 0.5 * DP) l2 = m2
            else h2 = m2
          }
          found = (l2 + h2) / 2
          break
        }
        prev = v
        phi0 = a
      }
      const dayFingerLocal = found - off24
      const dayFinger = b.group(g24)
      const dfMesh = b.lever(dayFinger, [polar(0.8, dayFingerLocal), polar(RF2, dayFingerLocal)], 0.3, [0.36, 0.44], [circle(0, 0, 0.58, 32)], 'steel', 0.1)
      // étoile + disque des jours ajouré, solidaires, autour du canon de la roue des heures
      const star = b.group(root)
      const starMesh = b.shape(star, [starOutline(DT, RS_TIP, RS_ROOT, TOOTH0, 0.18)], [circle(0, 0, 0.72, 32)], [0.36, 0.44], 'steel', 0.012)
      const starTube = b.mesh(P.tubeGeometry(0.62, 0.74, 0.36, 0.88), M.steelPolished, star)
      const spokes = 3
      const windows: Poly[] = []
      for (let k = 0; k < spokes; k++) {
        const a0 = deg(-90) + (k * TAU) / spokes + deg(9)
        const a1 = deg(-90) + ((k + 1) * TAU) / spokes - deg(9)
        const win: Pt[] = []
        for (let i = 0; i <= 24; i++) win.push(polar(D_IN, a0 + ((a1 - a0) * i) / 24))
        for (let i = 24; i >= 0; i--) win.push(polar(1.05, a0 + ((a1 - a0) * i) / 24))
        windows.push(win)
      }
      const dayDisc = b.shape(star, [circle(0, 0, D_OUT, 256)], [...windows, circle(0, 0, 0.74, 32)], [0.8, 0.88], 'steel', 0.015)
      dayDisc.material = [lacquer, lacquer]
      const dayPrintTex = printedTexture(D_OUT, (g) => {
        g.fillStyle = '#efebe3'
        g.fillRect(-D_OUT, -D_OUT, 2 * D_OUT, 2 * D_OUT)
        g.fillStyle = '#050607'
        for (let j = 0; j < DT; j++) {
          const a = deg(90) + j * DP
          const [x, y] = polar(7.05, a)
          textAt(g, ABBR[j], x, y, a - Math.PI / 2, 1.18, 'Inter', 700)
        }
      })
      b.own(dayPrintTex)
      const dayPrint = b.mesh(flatRing(D_IN + 0.05, D_OUT - 0.05, 0.882), b.own(printMaterial(dayPrintTex, { roughness: 0.55, clearcoat: 0.1 })), star)
      dayPrint.castShadow = false
      // sautoir des jours : bec dans un creux de l'étoile, pivot sur la tangente (appui radial)
      const thN = TOOTH0 + 2.5 * DP
      const nose: Pt = polar(RS_ROOT + 0.12, thN)
      const PJd: Pt = [nose[0] + 3.2 * Math.cos(thN - Math.PI / 2), nose[1] + 3.2 * Math.sin(thN - Math.PI / 2)]
      const jd = b.group(root, PJd[0], PJd[1])
      const nl: Pt = [nose[0] - PJd[0], nose[1] - PJd[1]]
      const toward: Pt = [-PJd[0] - nl[0], -PJd[1] - nl[1]]
      const tl = Math.hypot(toward[0], toward[1])
      const u: Pt = [toward[0] / tl, toward[1] / tl]
      const n: Pt = [-u[1], u[0]]
      const vee: Pt[] = [
        [nl[0] - u[0] * 0.42 + n[0] * 0.3, nl[1] - u[1] * 0.42 + n[1] * 0.3],
        [nl[0] + u[0] * 0.04, nl[1] + u[1] * 0.04],
        [nl[0] - u[0] * 0.42 - n[0] * 0.3, nl[1] - u[1] * 0.42 - n[1] * 0.3],
      ]
      const jdMesh = b.lever(jd, [[0, 0], [nl[0] - u[0] * 0.4, nl[1] - u[1] * 0.4]], 0.34, [0.36, 0.44], [vee], 'steel', 0.12)
      const jdScrew = b.screw(root, PJd[0], PJd[1], 0.44, 0.32)
      const jdSign = Math.sign(-nl[1] * nose[0] + nl[0] * nose[1]) || 1
      const jdSpringA: Pt = [PJd[0] + nl[0] * 0.5 - n[0] * 1.2, PJd[1] + nl[1] * 0.5 - n[1] * 1.2]
      const jdSpringB: Pt = [PJd[0] + nl[0] * 0.62 - n[0] * 0.3, PJd[1] + nl[1] * 0.62 - n[1] * 0.3]
      const jdSpring = b.spring(root, [polar(Math.hypot(...jdSpringA) + 1.2, Math.atan2(jdSpringA[1], jdSpringA[0]) - deg(10)), jdSpringA, jdSpringB], 0.13, [0.36, 0.43], true)
      b.part('etoile-jours', 'Étoile des jours (7 dents) et disque des jours', starMesh, starTube, dayDisc, dayPrint)
      b.part('doigt-jours', 'Doigt des jours (roue 24 h)', dfMesh)
      b.part('sautoir-jours', 'Sautoir des jours', jdMesh, jdScrew, jdSpring)
      day = { star, jumper: jd, jSign: jdSign, jArm: 3.2, advOf, fingerLocal: dayFingerLocal }
    }

    // ------------------------------------------------------------ cadran fantôme et guichets
    const dialMat = b.own(new THREE.MeshPhysicalMaterial({ color: '#f4efe6', roughness: 0.4, transparent: true, opacity: 0.1, depthWrite: false }))
    const windowPoly = roundedRect(2.2, 1.9, 0.25).map(([x, y]) => [x + 10.02, y] as Pt)
    const dialHoles: Poly[] = [windowPoly, circle(0, 0, 0.7, 24)]
    const frames: Poly[] = [roundedRect(2.6, 2.3, 0.35).map(([x, y]) => [x + 10.02, y] as Pt)]
    const frameHoles: Poly[] = [windowPoly]
    if (withDay) {
      const arc = (r0: number, r1: number, half: number) => {
        const pts: Pt[] = []
        for (let i = 0; i <= 20; i++) pts.push(polar(r1, deg(90) - half + (2 * half * i) / 20))
        for (let i = 20; i >= 0; i--) pts.push(polar(r0, deg(90) - half + (2 * half * i) / 20))
        return pts
      }
      const dayWin = arc(6.45, 7.65, deg(14))
      dialHoles.push(dayWin)
      frames.push(arc(6.25, 7.85, deg(15.5)))
      frameHoles.push(dayWin)
    }
    const dial = b.shape(root, [circle(0, 0, 13.0, 256)], dialHoles, [1.0, 1.04], 'steel', 0)
    dial.material = dialMat
    dial.castShadow = false
    dial.renderOrder = 5
    const frame = b.shape(root, frames, frameHoles, [1.0, 1.12], 'gold', 0.02)
    b.part('guichet', withDay ? 'Cadran et guichets (jour, date)' : 'Cadran et guichet de date', dial, frame)

    // ------------------------------------------------------------ liaison : roue des heures → roue 24 h
    const arrow = flowArrow(b, [
      [0.9, 0.9, 0.9],
      [2.6, 1.9, 1.3],
      [C24[0] - 1.0, C24[1] + 0.4, 0.9],
    ])

    // ------------------------------------------------------------ état
    let instantMode = false
    let showLink = true
    let corrections = 0
    let dayCorr = 0
    let t0: number | null = null
    let d0 = 1
    let day0 = 0
    let wd0 = 0
    let corrAnim = { t: 1, from: 0, to: 0 }
    let dayAnim = { t: -10 }
    let realClock = 0
    let last = { mech: 1, civil: 1, s: 0, t: 0, weekday: 0, dayShown: 0 }
    instant.visible = false
    camMesh.visible = false

    const update = (t: number, _dtw: number, dtReal: number) => {
      realClock += dtReal
      const lt = localTime(t)
      if (t0 === null) {
        t0 = t
        d0 = lt.date.getDate()
        day0 = lt.day
        wd0 = lt.date.getDay()
      }
      const s = lt.s
      // minuterie : roue des heures en sens horaire, 1 tour / 12 h ; tout en découle exactement
      const thHour = (-TAU * s) / 43200
      const thMinute = -4 * thHour // pignon 8 / roue des heures 32
      const thCannon = -3 * thMinute // roue 30 / pignon de chaussée 10
      const th24 = -thHour / 2 // roue 24 h : 64 dents, 1 tour / jour
      cannon.rotation.z = offCannon + thCannon
      minute.rotation.z = offMinuteW + thMinute
      hour.rotation.z = offHour + thHour
      g24.rotation.z = off24 + th24
      void minuteWheel
      void hourWheel
      void cannonMesh

      // date mécanique : un cran par nuit + corrections (le mécanisme compte toujours 31 jours)
      const nights = lt.day - day0
      const index = (((d0 - 1 + nights + corrections) % TEETH) + TEETH) % TEETH
      let adv = 0
      if (!instantMode) {
        // poussée du doigt pendant la soirée (avant la bascule de minuit)
        const phi = off24 + th24 + fingerLocal
        const p = pushOf(phi, J)
        adv = Math.max(0, Math.min(p, SNAP * PITCH))
        if (s < 3 * 3600) adv = 0 // après minuit : le doigt s'éloigne
      }
      // saut de minuit animé sur sa durée physique
      const sinceMidnight = s
      const jumpFrac = sinceMidnight < JUMP ? smooth(sinceMidnight / JUMP) : 1
      let base = index * PITCH
      if (jumpFrac < 1) {
        const from = instantMode ? 0 : SNAP * PITCH
        base = (index - 1) * PITCH + from + (PITCH - from) * jumpFrac
        adv = 0
      }
      // correcteur : saut animé en temps réel
      const ca = clamp01((realClock - corrAnim.t) / 0.22)
      const corrExtra = corrAnim.to !== corrAnim.from ? (corrAnim.from - corrAnim.to) * (1 - smooth(ca)) : 0
      const rho = base + adv + corrExtra
      ringGroup.rotation.z = rho

      // sautoir : suit la phase de l'anneau dans son pas
      jumperGroup.rotation.z = jumperAngle(rho - Math.round(rho / PITCH) * PITCH)

      // levier instantané : armé toute la journée, retombe à minuit
      if (instantMode) {
        const u = s / DAY
        const lift = sinceMidnight < JUMP ? 1 - smooth(sinceMidnight / JUMP) : u
        leverGroup.rotation.z = leverAngle(lift)
      }

      // jour de la semaine : étoile poussée le soir, bascule du sautoir à minuit
      let dayShown = 0
      if (day) {
        const di = (((wd0 + nights + dayCorr) % DT) + DT) % DT
        dayShown = di
        let dAdv = 0
        if (s > 12 * 3600) dAdv = Math.min(0.5 * DP, day.advOf(off24 + th24 + day.fingerLocal))
        let dBase = -di * DP
        if (jumpFrac < 1) {
          dBase = -(di - 1) * DP - 0.5 * DP - 0.5 * DP * jumpFrac
          dAdv = 0
        }
        const da = clamp01((realClock - dayAnim.t) / 0.22)
        const dCorr = da < 1 ? DP * (1 - smooth(da)) : 0
        const rot = dBase - dAdv + dCorr
        day.star.rotation.z = rot
        const f = wrap(-rot) / DP
        const x = f - Math.floor(f)
        const lift = 2 * Math.min(x, 1 - x)
        day.jumper.rotation.z = (day.jSign * lift * (RS_TIP - RS_ROOT - 0.1)) / day.jArm
      }

      arrow.group.visible = showLink
      arrow.update(realClock)
      const civil = lt.date.getDate()
      last = { mech: index + 1, civil, s, t, weekday: lt.date.getDay(), dayShown }
    }

    const controls: MechanismControl[] = []
    if (!withDay)
      controls.push({
        id: 'instant',
        label: 'Saut instantané',
        kind: 'toggle',
        value: () => instantMode,
        hint: 'Came et levier à ressort',
        onPress: () => {
          instantMode = !instantMode
          instant.visible = instantMode
          camMesh.visible = instantMode
          finger.visible = !instantMode
        },
      })
    controls.push({
      id: 'correct',
      label: 'Correction +1 jour',
      kind: 'press',
      hint: withDay ? 'Correcteur de la date' : 'Couronne en position de correction',
      onPress: () => {
        corrections++
        corrAnim = { t: realClock, from: 0, to: 1 }
      },
    })
    if (withDay)
      controls.push({
        id: 'correct-day',
        label: 'Jour +1',
        kind: 'press',
        hint: 'Correcteur du jour',
        onPress: () => {
          dayCorr++
          dayAnim = { t: realClock }
        },
      })
    controls.push({
      id: 'link',
      label: 'Liaison avec la minuterie',
      kind: 'toggle',
      value: () => showLink,
      hint: 'D’où vient l’énergie',
      onPress: () => {
        showLink = !showLink
      },
    })

    return {
      root,
      update,
      parts: b.parts,
      extent: 27.5,
      defaultSpeed: 3600,
      tilt: 0.5,
      controls,
      readouts: () => {
        const lt = localTime(last.t)
        const next = DAY - last.s
        const mismatch = last.mech !== last.civil
        const out: { label: string; value: string; warn?: boolean }[] = [{ label: 'Date affichée', value: String(last.mech) }]
        if (withDay) out.push({ label: 'Jour affiché', value: JOURS[last.dayShown] })
        out.push({ label: 'Date civile', value: `${JOURS[lt.date.getDay()]} ${lt.date.getDate()} ${MOIS[lt.date.getMonth()]}` })
        out.push(
          mismatch
            ? { label: 'À corriger', value: `${(((last.civil - last.mech) % 31) + 31) % 31} cran(s) — mois de moins de 31 jours`, warn: true }
            : { label: 'Concordance', value: 'la date est juste' },
        )
        if (withDay && last.dayShown !== last.weekday) out.push({ label: 'Jour à corriger', value: `${(((last.weekday - last.dayShown) % 7) + 7) % 7} cran(s)`, warn: true })
        out.push({ label: 'Prochain changement', value: `dans ${durationFr(next)}` })
        if (!withDay) out.push({ label: 'Mode', value: instantMode ? 'instantané (ressort armé)' : 'semi-instantané (doigt + sautoir)' })
        return out
      },
      dispose: () => b.dispose(),
    }
  }
}

/** Angle ramené dans ]−π, π]. */
function wrapPiLocal(a: number) {
  return a - TAU * Math.round(a / TAU)
}

export default dateFactory()
