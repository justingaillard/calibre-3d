/**
 * Outils communs aux mécanismes de calendrier (lune, quantième annuel et perpétuel) : minuterie du
 * mouvement de base et roue 24 h, doigt calé pour que la bascule tombe à minuit, sautoirs, disque de
 * lune imprimé et guichet « à bosses ».
 *
 * Vue côté cadran (comme la date) : +X = 3 h, +Y = 12 h ; la roue des heures tourne en sens horaire,
 * la roue 24 h (64 dents, rapport 1:2) en sens trigonométrique, un tour par jour.
 */
import * as THREE from 'three'
import type { MaterialSet } from '../../three/materials'
import { Builder, TAU, deg, polar, circle, meshOffset, clamp01, printedTexture, flatDisc, printMaterial, wrap } from '../kit'
import * as P from '../../three/geometry/parts'
import type { Poly, Pt } from '../../three/geometry/shapes'

export const wrapPi = (a: number) => a - TAU * Math.round(a / TAU)

// ------------------------------------------------------------------ minuterie + roue 24 h
export interface MotionWorks {
  cannon: THREE.Group
  minute: THREE.Group
  hour: THREE.Group
  g24: THREE.Group
  c24: Pt
  off24: number
  /** Angle de la roue 24 h (hors calage) à s secondes après minuit : 0 à minuit, 2π/jour. */
  th24(s: number): number
  /** Roues 24 h supplémentaires. */
  others: { g: THREE.Group; c: Pt; off: number }[]
  update(s: number): void
}

/** Minuterie (chaussée, roue de minuterie, roue des heures) et roue 24 h placée à l'angle `a24`. */
export function motionWorks(b: Builder, M: MaterialSet, a24: number, aMin = deg(215), extra24: number[] = []): MotionWorks {
  const root = b.root
  const cannon = b.group(root)
  b.pinion(cannon, { leaves: 10, module: 0.1, level: [0.05, 0.2] })
  b.mesh(P.tubeGeometry(0.26, 0.38, 0.2, 1.3), M.steelPolished, cannon)
  b.part('chaussee', 'Chaussée (minutes)', cannon)

  const minuteAt = polar(2.0, aMin)
  const minute = b.group(root, minuteAt[0], minuteAt[1])
  b.disc(minute, { teeth: 30, module: 0.1, level: [0.05, 0.15], material: 'brass' })
  b.pinion(minute, { leaves: 8, module: 0.1, level: [0.22, 0.34] })
  b.staff(minute, -0.1, 0.4, 0.07)
  b.part('minuterie', 'Roue de minuterie', minute)

  const hour = b.group(root)
  b.wheel(hour, { teeth: 32, module: 0.1, level: [0.22, 0.34], crossings: 0, material: 'brass' })
  b.mesh(P.tubeGeometry(0.42, 0.56, 0.34, 1.05), M.brass, hour)
  b.part('heures', 'Roue des heures', hour)

  const c24 = polar(4.8, a24)
  const g24 = b.group(root, c24[0], c24[1])
  const w24 = b.wheel(g24, { teeth: 64, module: 0.1, level: [0.22, 0.34], crossings: 5 })
  b.staff(g24, -0.1, 0.62, 0.1)
  b.part('roue24', 'Roue 24 h', w24)

  const offCannon = 0
  const offMinute = meshOffset(offCannon, 10, 30, aMin)
  const offHour = meshOffset(offMinute, 8, 32, aMin - Math.PI)
  const off24 = meshOffset(offHour, 32, 64, a24)
  const th24 = (s: number) => (TAU * s) / 86400
  // roues 24 h supplémentaires (même rapport, autres positions autour de la roue des heures)
  const others = extra24.map((a) => {
    const c = polar(4.8, a)
    const g = b.group(root, c[0], c[1])
    const w = b.wheel(g, { teeth: 64, module: 0.1, level: [0.22, 0.34], crossings: 5 })
    b.staff(g, -0.1, 0.62, 0.1)
    b.part('roue24', 'Roue 24 h', w)
    return { g, c, off: meshOffset(offHour, 32, 64, a) }
  })
  return {
    cannon,
    minute,
    hour,
    g24,
    c24,
    off24,
    th24,
    others,
    update(s: number) {
      const thHour = (-TAU * s) / 43200
      const thMinute = -4 * thHour
      cannon.rotation.z = offCannon - 3 * thMinute
      minute.rotation.z = offMinute + thMinute
      hour.rotation.z = offHour + thHour
      g24.rotation.z = off24 + th24(s)
      for (const o of others) o.g.rotation.z = o.off + th24(s)
    },
  }
}

// ------------------------------------------------------------------ doigt et étoile
/**
 * Avance (rad, dans le sens horaire) qu'un doigt de pointe F impose à une roue à denture extérieure
 * (centre C, pointes rTip, creux rRoot, pas p), dont la dent poussée a sa pointe à l'angle a0 au repos.
 * Le doigt appuie sur le flanc côté trigonométrique de la dent.
 */
export function pushCW(F: Pt, C: Pt, rTip: number, rRoot: number, a0: number, p: number, tipHalf = 0.02) {
  const dx = F[0] - C[0]
  const dy = F[1] - C[1]
  const r = Math.hypot(dx, dy)
  if (r >= rTip) return 0
  const flank = tipHalf + (p / 2 - tipHalf) * clamp01((rTip - r) / (rTip - rRoot))
  return Math.max(0, wrapPi(a0 + flank - Math.atan2(dy, dx)))
}

/**
 * Angle local d'un doigt de la roue 24 h (rayon rf) tel que l'avance imposée atteigne `snap` à minuit
 * (la pointe de la dent passe alors le bec du sautoir, qui achève le saut).
 */
export function solveFinger(mw: MotionWorks | { c24: Pt; off24: number }, rf: number, adv: (F: Pt) => number, snap: number) {
  const at = (phi: number): Pt => [mw.c24[0] + rf * Math.cos(phi), mw.c24[1] + rf * Math.sin(phi)]
  let prev = adv(at(0))
  const step = deg(0.2)
  for (let k = 1; k <= 1800; k++) {
    const phi = k * step
    const v = adv(at(phi))
    if (prev < snap && v >= snap && v < snap * 3) {
      let lo = phi - step
      let hi = phi
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2
        if (adv(at(m)) < snap) lo = m
        else hi = m
      }
      return (lo + hi) / 2 - mw.off24
    }
    prev = v
  }
  throw new Error('doigt : aucun calage trouvé')
}

/**
 * Sautoir à bec en V sur une roue dentée (centre C, bec dans le creux à l'angle `th`, au rayon r) :
 * pivot sur la tangente (appui radial), bras de longueur `arm`. Renvoie le groupe et une fonction qui
 * l'incline selon le soulèvement du bec (mm).
 */
export function vJumper(b: Builder, C: Pt, th: number, r: number, arm: number, level: [number, number], side: 1 | -1 = 1, w = 0.34) {
  const nose: Pt = [C[0] + r * Math.cos(th), C[1] + r * Math.sin(th)]
  const t = th + side * (Math.PI / 2)
  const pivot: Pt = [nose[0] + arm * Math.cos(t), nose[1] + arm * Math.sin(t)]
  const g = b.group(b.root, pivot[0], pivot[1])
  const nl: Pt = [nose[0] - pivot[0], nose[1] - pivot[1]]
  const u: Pt = [-Math.cos(th), -Math.sin(th)] // vers le centre de la roue
  const n: Pt = [-u[1], u[0]]
  const vee: Pt[] = [
    [nl[0] - u[0] * 0.4 + n[0] * w * 0.8, nl[1] - u[1] * 0.4 + n[1] * w * 0.8],
    [nl[0] + u[0] * 0.05, nl[1] + u[1] * 0.05],
    [nl[0] - u[0] * 0.4 - n[0] * w * 0.8, nl[1] - u[1] * 0.4 - n[1] * w * 0.8],
  ]
  const mesh = b.lever(g, [[0, 0], [nl[0] - u[0] * 0.38, nl[1] - u[1] * 0.38]], w, level, [vee], 'steel', 0.11)
  const screw = b.screw(b.root, pivot[0], pivot[1], level[1], 0.3)
  // sens de rotation qui écarte le bec du centre
  const s = Math.sign(-nl[1] * (nose[0] - C[0]) + nl[0] * (nose[1] - C[1])) || 1
  // ressort : lame parallèle au bras, appuyée sur son dos (côté opposé à la roue)
  const al = Math.hypot(nl[0], nl[1])
  const d: Pt = [nl[0] / al, nl[1] / al]
  const Q: Pt = [pivot[0] + d[0] * 0.55 * arm, pivot[1] + d[1] * 0.55 * arm]
  const tip: Pt = [Q[0] - u[0] * (w / 2 + 0.06), Q[1] - u[1] * (w / 2 + 0.06)]
  const anchor: Pt = [pivot[0] - u[0] * (w / 2 + 0.5) - d[0] * 1.0, pivot[1] - u[1] * (w / 2 + 0.5) - d[1] * 1.0]
  const mid: Pt = [(anchor[0] + tip[0]) / 2 - u[0] * 0.22, (anchor[1] + tip[1]) / 2 - u[1] * 0.22]
  const spring = b.spring(b.root, [anchor, mid, tip], 0.12, [level[0], level[1] - 0.01], true)
  const foot = b.shape(b.root, [circle(anchor[0], anchor[1], 0.3, 24)], [], [level[0], level[1] - 0.01], 'steel', 0.015)
  const footScrew = b.screw(b.root, anchor[0], anchor[1], level[1] - 0.01, 0.22)
  return {
    group: g,
    mesh,
    screw,
    spring,
    foot,
    footScrew,
    pivot,
    /** Incline le sautoir pour un soulèvement du bec de `lift` mm. */
    set(lift: number) {
      g.rotation.z = (s * lift) / arm
    },
  }
}

/** Soulèvement (0 → 1 → 0) d'un bec quand la roue avance d'une fraction `f` de pas. */
export const liftOf = (f: number) => {
  const x = f - Math.floor(f)
  return 2 * Math.min(x, 1 - x)
}

// ------------------------------------------------------------------ lune
/** Lunaison moyenne (jours) et nouvelle lune de référence (6 janvier 2000, 18 h 14 TU). */
export const SYNODIC = 29.530588853
const NEW_MOON_2000 = 947182440 / 86400
/** Âge moyen de la lune (jours depuis la dernière nouvelle lune moyenne). */
export const moonAge = (t: number) => {
  const a = (t / 86400 - NEW_MOON_2000) % SYNODIC
  return a < 0 ? a + SYNODIC : a
}
export function phaseName(age: number) {
  const f = age / SYNODIC
  if (f < 0.034 || f > 0.966) return 'nouvelle lune'
  if (f < 0.216) return 'premier croissant'
  if (f < 0.284) return 'premier quartier'
  if (f < 0.466) return 'gibbeuse croissante'
  if (f < 0.534) return 'pleine lune'
  if (f < 0.716) return 'gibbeuse décroissante'
  if (f < 0.784) return 'dernier quartier'
  return 'dernier croissant'
}

/**
 * Disque de lune imprimé (laque bleu nuit, deux lunes dorées diamétralement opposées sur l'axe X
 * local, étoiles) : à la rotation 0, les lunes sont à 3 h et 9 h du disque (nouvelle lune).
 */
export function moonDisc(b: Builder, parent: THREE.Object3D, R: number, track: number, moonR: number, z: number) {
  const tex = printedTexture(R, (g) => {
    const grad = g.createRadialGradient(0, 0, 0.5, 0, 0, R)
    grad.addColorStop(0, '#16307a')
    grad.addColorStop(1, '#0b1a44')
    g.fillStyle = grad
    g.fillRect(-R, -R, 2 * R, 2 * R)
    // lunes : or satiné, cratères discrets
    for (const s of [1, -1]) {
      const cx = s * track
      const mg = g.createRadialGradient(cx - moonR * 0.3, moonR * 0.3, moonR * 0.1, cx, 0, moonR)
      mg.addColorStop(0, '#f6dc97')
      mg.addColorStop(1, '#c49a45')
      g.fillStyle = mg
      g.beginPath()
      g.arc(cx, 0, moonR, 0, TAU)
      g.fill()
      g.fillStyle = 'rgba(120, 84, 30, 0.22)'
      for (const [dx, dy, rr] of [
        [0.35, 0.25, 0.28],
        [-0.3, -0.35, 0.22],
        [-0.15, 0.45, 0.14],
        [0.42, -0.4, 0.16],
      ]) {
        g.beginPath()
        g.arc(cx + dx * moonR, dy * moonR, rr * moonR, 0, TAU)
        g.fill()
      }
    }
    // étoiles dorées (positions fixes, hors du trajet des lunes)
    g.fillStyle = '#e7c878'
    const star = (x: number, y: number, r: number) => {
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = Math.PI / 2 + (i * Math.PI) / 5
        const rr = i % 2 === 0 ? r : r * 0.42
        g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a))
      }
      g.closePath()
      g.fill()
    }
    for (const [a, rr, s] of [
      [80, 0.62, 0.16],
      [100, 0.86, 0.11],
      [70, 0.9, 0.09],
      [115, 0.55, 0.12],
      [260, 0.62, 0.16],
      [280, 0.86, 0.11],
      [250, 0.9, 0.09],
      [295, 0.55, 0.12],
      [90, 0.3, 0.1],
      [270, 0.3, 0.1],
    ]) {
      const [x, y] = polar(rr * R, deg(a))
      star(x, y, s * 1.6)
    }
  })
  b.own(tex)
  const mat = b.own(printMaterial(tex, { roughness: 0.3, clearcoat: 0.6 }))
  const disc = b.mesh(flatDisc(R, z, 160), mat, parent)
  disc.castShadow = false
  return disc
}

/**
 * Guichet de lune « à bosses » (repère centré sur le disque) : demi-disque supérieur de rayon Rw,
 * moins deux bosses du rayon de la lune centrées sur le diamètre horizontal, à ±track.
 */
export function moonWindow(Rw: number, track: number, humpR: number, n = 48): Poly {
  const pts: Pt[] = []
  for (let i = 0; i <= n; i++) pts.push(polar(Rw, (Math.PI * i) / n)) // de 3 h à 9 h par le haut
  // bord inférieur de gauche à droite, avec les bosses
  pts.push([-track - humpR, 0])
  for (let i = 0; i <= n / 2; i++) pts.push([-track - humpR * Math.cos((Math.PI * i) / (n / 2)), humpR * Math.sin((Math.PI * i) / (n / 2))])
  for (let i = 0; i <= n / 2; i++) pts.push([track - humpR * Math.cos((Math.PI * i) / (n / 2)), humpR * Math.sin((Math.PI * i) / (n / 2))])
  pts.push([Rw, 0])
  return pts
}

/** Angle ramené dans [0, 2π[. */
export const wrap2 = wrap
export { circle }
