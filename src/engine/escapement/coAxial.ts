/**
 * Échappement co-axial (George Daniels, 1976 ; industrialisé par Omega en 1999).
 *
 * Une roue d'échappement à deux étages (grande roue + petite roue co-axiale) et une ancre à
 * trois palettes : deux palettes de repos, qui bloquent la grande roue, et une palette
 * d'impulsion, poussée par la petite roue. Le verrouillage est séparé de l'impulsion, et
 * l'impulsion est une POUSSÉE plutôt qu'un frottement :
 *  - alternance « directe » : l'ellipse du balancier dégage l'ancre, une dent de la grande roue
 *    rattrape la pierre du plateau d'impulsion et pousse directement le balancier ;
 *  - alternance « indirecte » : l'ellipse dégage l'ancre, une dent de la petite roue pousse la
 *    palette d'impulsion de l'ancre, qui transmet au balancier par la fourchette.
 * La roue avance d'un demi-pas par alternance, d'un pas par oscillation.
 *
 * Publié : ce principe, l'angle de levée (≈ 30° contre ≈ 50° pour l'ancre suisse) et le fait
 * que la roue, moins dentée qu'une roue suisse, tourne plus vite (d'où une roue intermédiaire).
 * Non publié : la forme des dents et des palettes. Elles sont construites ici pour que la
 * séquence fonctionne, et, comme pour l'ancre suisse, un solveur fait avancer la roue « aussi
 * loin que les pierres le permettent » : repos, dégagement, impulsions et chutes émergent de la
 * géométrie. Le test vérifie l'absence d'interpénétration.
 *
 * Tout est calculé dans un repère canonique (E à l'origine, balancier sur +Y, roue tournant en
 * sens trigonométrique), puis reporté dans le repère réel (rotation γ, et symétrie si le
 * rouage fait tourner la roue en sens horaire).
 */
import type { CoAxialRegulatorDef } from '../types'
import type { BeatEvent, Phase, Regulator, RegulatorState } from '../regulator'
import { type Vec2, add, angleOf, deg, dist, polar, polysOverlap, rotate, rotatePoly, scale, sub } from '../geom2d'

const DROP_DURATION = 0.0007 // s
/** Part de la course de l'ancre (2 × butée) parcourue avant que la palette de repos lâche la dent. */
const LOCK_SHARE = 0.18
/** Marge (angle du balancier) : la pierre du plateau entre dans la lentille avant le dégagement. */
const LENS_MARGIN = deg(1.8)
/** Jeu minimal entre une pointe au repos et le passage de la pierre du plateau. */
const REST_MARGIN = deg(0.6)
/** Proportions de la denture (dos de dent, en pas). */
const BACK_LARGE = 0.45
const BACK_SMALL = 0.42

export interface CoAxialGeometry {
  pitch: number
  teeth: number
  largeRadius: number
  smallRadius: number
  /** Contours complets des deux étages, repère local de la roue (la scène applique γ). */
  largeOutline: Vec2[]
  largeRoot: number
  smallOutline: Vec2[]
  smallRoot: number
  bankingRad: number
  leverLength: number
  pinRadius: number
  /** Repère local de l'ancre (rotation γ + ψ), centré sur son axe. */
  lockPlus: Vec2[]
  lockMinus: Vec2[]
  impulsePallet: Vec2[]
  /** Direction de la fourchette dans le repère local de l'ancre. */
  forkAngle: number
  /** Repère local du balancier (rotation γ + φ) : direction de l'ellipse, pierre du plateau. */
  pinAngle: number
  rollerStone: Vec2[]
  /** Rayon du plateau d'impulsion (disque) et du bout de sa pierre. */
  rollerRadius: number
  stoneRadius: number
  lockDepth: number
}

/** Ce qui arrête la roue : rien (roue libre), palette de repos, pierre du plateau, palette d'impulsion. */
const enum Contact {
  None = 0,
  Lock = 1,
  Roller = 2,
  Pallet = 3,
}

interface Table {
  phi0: number
  dPhi: number
  rel: Float64Array
  contact: Uint8Array
  /** Sauts de la roue (chute libre jusqu'au contact suivant). */
  jumps: { i: number; pre: number; post: number }[]
  /** Indice du premier saut : avant, la palette de repos glisse (dégagement) ; après, tirage. */
  firstJump: number
  /** φ du premier contact d'impulsion et de la dernière chute. */
  phiImpulse: number
  phiDrop: number
}

const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Dent « en griffe » : flanc d'attaque radial à l'angle 0, dos creux (fine près de la pointe). */
function clawTooth(tipR: number, rootR: number, backSpan: number, tipW: number, n = 10): Vec2[] {
  const pts: Vec2[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const r = rootR + (tipR - 0.012 - rootR) * t * t
    pts.push(polar(r, -backSpan + t * (backSpan - tipW / tipR)))
  }
  pts.push(polar(tipR, 0), polar(rootR, 0.004))
  return pts
}

/** Rectangle orienté selon la direction `th` issue de `c`, de r0 à r1 (largeur w). */
function radialRect(c: Vec2, th: number, r0: number, r1: number, w: number): Vec2[] {
  const u = polar(1, th)
  const v = polar(1, th + Math.PI / 2)
  const at = (r: number, s: number) => add(c, add(scale(u, r), scale(v, s)))
  // coin 0 : bout intérieur, côté −θ (celui sur lequel la dent s'appuie)
  return [at(r0, -w / 2), at(r1, -w / 2), at(r1, w / 2), at(r0, w / 2)]
}

export class CoAxialEscapement implements Regulator {
  /** Diagnostic : ne pas refuser une géométrie incohérente (mise au point). */
  static lenient = false
  readonly kind = 'co-axial' as const
  readonly hasBalance = true
  readonly frequencyHz: number
  readonly period: number
  readonly geometry: CoAxialGeometry
  readonly alpha0 = 0
  readonly spec: CoAxialRegulatorDef
  /** +1 : la roue tourne en sens trigonométrique (vue cadran) ; −1 : sens horaire. */
  readonly dir: 1 | -1
  /** Axe de l'ancre réellement retenu (calé sur la denture), repère mouvement. */
  readonly P: Vec2
  readonly gamma: number
  private readonly tEven: Table
  private readonly tOdd: Table
  private readonly halfLift: number
  private readonly psiOfPhi: (phi: number) => number
  /** Géométrie canonique (contrôle d'interpénétration). */
  private readonly canon: {
    P: Vec2
    B: Vec2
    a0: number
    sigma: number
    tooth: Vec2[]
    small: Vec2[]
    lockPlus: Vec2[]
    lockMinus: Vec2[]
    pallet: Vec2[]
    roller: Vec2[]
  }

  constructor(spec: CoAxialRegulatorDef, vph: number, E: Vec2, palletAt: Vec2, B: Vec2, dir: 1 | -1 = 1) {
    this.spec = spec
    this.dir = dir
    this.frequencyHz = vph / 7200
    this.period = 1 / this.frequencyHz
    const Z = spec.escapeTeeth
    const p = (2 * Math.PI) / Z
    const R = spec.escapeRadius
    const k = R / 2.1
    const b = deg(spec.bankingDeg ?? 6.5)
    const halfLift = deg(spec.liftAngleDeg) / 2
    this.halfLift = halfLift

    // --- repère canonique ---
    const gamma = angleOf(sub(B, E)) - Math.PI / 2
    this.gamma = gamma
    const mirror = (v: Vec2): Vec2 => (dir === 1 ? v : [-v[0], v[1]])
    const toC = (w: Vec2): Vec2 => mirror(rotate(sub(w, E), -gamma))
    const fromC = (c: Vec2): Vec2 => add(E, rotate(mirror(c), gamma))
    const D = dist(E, B)
    const Bc: Vec2 = [0, D]
    const thB = Math.PI / 2

    // --- dentures ---
    const rootR = R * 0.7
    const tipW = 0.035 * k
    const tooth = clawTooth(R, rootR, BACK_LARGE * p, tipW)
    const rs = R * 0.64
    const smallRoot = rs * 0.72
    const small = clawTooth(rs, smallRoot, BACK_SMALL * p, 0.03 * k)
    const ws = 0.13 * k
    const wr = 0.08 * k
    const lockLen = 0.45 * k

    // --- ellipse : même relation fourchette/cheville que l'ancre suisse ---
    const psiOf = (rp: number, L: number, phi: number) => Math.atan2(-rp * Math.sin(phi), L - rp * Math.cos(phi))
    const pinFor = (L: number) => {
      let lo = 0.05
      let hi = L / 2
      for (let i = 0; i < 60; i++) {
        const m = (lo + hi) / 2
        if (Math.abs(psiOf(m, L, halfLift)) < b) lo = m
        else hi = m
      }
      return (lo + hi) / 2
    }
    const phiOfPsiFor = (rp: number, L: number, psi: number) => {
      // ψ(φ) décroissant
      let a = -Math.PI / 2
      let c = Math.PI / 2
      for (let i = 0; i < 60; i++) {
        const m = (a + c) / 2
        if (psiOf(rp, L, m) > psi) a = m
        else c = m
      }
      return (a + c) / 2
    }
    const psiUnlock = b * (1 - 2 * LOCK_SHARE)
    const Pfile = toC(palletAt)
    const d = Math.hypot(Pfile[0], Pfile[1])
    if (d < R + 0.6) throw new Error(`Co-axial : axe de l'ancre trop près de la roue (${d.toFixed(2)} mm)`)
    const L1 = dist(Pfile, Bc)
    const lensPhi = Math.abs(phiOfPsiFor(pinFor(L1), L1, psiUnlock)) + LENS_MARGIN

    // --- plateau d'impulsion : la « lentille » (arc où la pierre entre dans le cercle des pointes)
    //     doit couvrir tout le trajet du dégagement au verrouillage suivant ; au repos, les dents
    //     doivent l'encadrer sans la toucher, dans les deux positions de repos (écart d'un demi-pas) ---
    const halfStone = Math.asin(wr / 2 / R)
    const lensFor = (DD: number) => {
      const at = (ir: number) => Math.acos(Math.max(-1, Math.min(1, (DD * DD + ir * ir - R * R) / (2 * DD * ir))))
      let u1 = DD - R + 1e-4
      let u2 = DD - 1e-3
      for (let i = 0; i < 60; i++) {
        const m = (u1 + u2) / 2
        if (at(m) < lensPhi) u1 = m
        else u2 = m
      }
      const ir = (u1 + u2) / 2
      const lensE = Math.acos(Math.max(-1, Math.min(1, (DD * DD + R * R - ir * ir) / (2 * DD * R))))
      // largeur de la dent près de sa pointe, à la profondeur où passe la pierre
      const depth = ir - (DD - R)
      const rr = R - depth * 1.3
      const t = Math.sqrt(Math.max(0, Math.min(1, (rr - rootR) / (R - 0.012 - rootR))))
      const bodyW = BACK_LARGE * p - t * (BACK_LARGE * p - tipW / R)
      return { ir, lensE, xMin: lensE + halfStone + bodyW + REST_MARGIN, xMax: p / 2 - lensE - halfStone - REST_MARGIN }
    }
    const lens = lensFor(D)
    if (lens.xMin > lens.xMax) {
      let d1 = R + 0.3
      let d2 = D
      for (let i = 0; i < 50; i++) {
        const m = (d1 + d2) / 2
        const l = lensFor(m)
        if (l.xMin < l.xMax) d1 = m
        else d2 = m
      }
      throw new Error(`Co-axial : balancier trop loin de la roue (${D.toFixed(3)} mm) ; distance roue–balancier ≤ ${d1.toFixed(3)} mm`)
    }
    const ir = lens.ir
    /** Position voulue des pointes au repos « + » : angle après la droite roue–balancier. */
    const xRest = (lens.xMin + lens.xMax) / 2
    // la pierre croise la droite roue–balancier quand le balancier passe au point mort
    const roller = radialRect(Bc, -Math.PI / 2, ir - 0.3 * k, ir, wr)

    // --- palettes de repos, pour un axe d'ancre donné ---
    const lockFor = (thP: number, n: number) => {
      const Pc = polar(d, thP)
      const span = ((n + 0.5) * p) / 2
      const thPlus = thP + span
      const thMinus = thP - span
      let lockDepth = 0.05 * k
      for (let i = 0; i < 6; i++) {
        const q = radialRect([0, 0], thPlus, R - lockDepth, R - lockDepth + lockLen, ws)[0]
        const moved = rotate(q, psiUnlock - b, Pc)
        lockDepth += Math.hypot(moved[0], moved[1]) - R
      }
      if (lockDepth < 0.01 || lockDepth > 0.25) throw new Error(`Co-axial : profondeur de repos incohérente (${lockDepth.toFixed(3)} mm)`)
      return {
        Pc,
        thPlus,
        lockDepth,
        lockPlus: rotatePoly(radialRect([0, 0], thPlus, R - lockDepth, R - lockDepth + lockLen, ws), -b, Pc),
        lockMinus: rotatePoly(radialRect([0, 0], thMinus, R - lockDepth, R - lockDepth + lockLen, ws), b, Pc),
      }
    }
    // l'axe de l'ancre est calé sur la denture, au plus près de celui du fichier : au repos « + »,
    // la dent appuyée sur la palette « + » doit mettre toute la roue à la phase voulue
    const delta0 = Math.asin(ws / 2 / (R - 0.04 * k))
    const j = Math.round(wrapPi(angleOf(Pfile) - (thB + xRest + delta0 - p / 4)) / (p / 2))
    const n = Math.abs(j) % 2 === 1 ? 1 : 2
    let thP = thB + xRest + delta0 - p / 4 + (j * p) / 2
    let lk = lockFor(thP, n)

    // --- solveur : la roue avance aussi loin que les pierres le permettent ---
    let sigma = 0
    let pallet: Vec2[] = []
    const centroidAngle = (poly: Vec2[]) => angleOf([poly.reduce((s, q) => s + q[0], 0), poly.reduce((s, q) => s + q[1], 0)])
    /** L'obstacle (angle `target` autour de E) peut-il toucher la dent dont le flanc d'attaque est en `a` ? */
    const near = (a: number, target: number) => {
      const x = wrapPi(target - a)
      return x > -0.6 * p && x < 0.25 * p
    }
    /** Pierres à une position de l'ancre (ψ) et du balancier (φ), avec leur angle autour de E. */
    const place = (psi: number, phi: number) => {
      const locks: [Vec2[], number, Contact][] = [
        [rotatePoly(lk.lockPlus, psi, lk.Pc), 0, Contact.Lock],
        [rotatePoly(lk.lockMinus, psi, lk.Pc), 0, Contact.Lock],
        [rotatePoly(roller, phi, Bc), 0, Contact.Roller],
      ]
      for (const o of locks) o[1] = centroidAngle(o[0])
      const pa = pallet.length ? rotatePoly(pallet, psi, lk.Pc) : null
      return { locks, pa, paAngle: pa ? centroidAngle(pa) : 0 }
    }
    type Placed = ReturnType<typeof place>
    const hitAt = (a: number, o: Placed): Contact => {
      for (const [poly, t, kind] of o.locks)
        for (let i = 0; i < Z; i++) {
          const ai = a + i * p
          if (near(ai, t) && polysOverlap(rotatePoly(tooth, ai), poly)) return kind
        }
      if (o.pa)
        for (let i = 0; i < Z; i++) {
          const ai = a + sigma + i * p
          if (near(ai, o.paAngle) && polysOverlap(rotatePoly(small, ai), o.pa)) return Contact.Pallet
        }
      return Contact.None
    }
    const settle = (a: number, psi: number, phi: number, limit: number): { a: number; contact: Contact } => {
      const o = place(psi, phi)
      const hit = (x: number) => hitAt(x, o)
      const step = deg(0.1)
      let free = a
      if (!hit(free)) {
        // cas courant : la roue est déjà en appui (rien n'a bougé) — pas de recherche
        const c = hit(free + 1e-6)
        if (c) return { a: free, contact: c }
        while (!hit(free + step)) {
          free += step
          if (free > limit) throw new Error("Co-axial : roue emballée, aucune pierre ne l'arrête")
        }
      } else {
        // recul : une pierre repousse la dent
        let back = 0
        while (hit(free)) {
          free -= step
          if (++back > 300) throw new Error('Co-axial : roue bloquée (recul impossible)')
        }
      }
      let bad = free + step
      for (let i = 0; i < 22; i++) {
        const m = (free + bad) / 2
        if (hit(m)) bad = m
        else free = m
      }
      return { a: free, contact: hit(bad) }
    }

    // repos de départ : ancre en butée +b, dent appuyée sur la palette « + » ; on corrige l'axe
    // de l'ancre jusqu'à ce que les pointes tombent exactement à la phase voulue
    const window = Math.max(halfLift, lensPhi) + deg(2.5)
    const restOf = () => settle(lk.thPlus - p / 2, b, -window, lk.thPlus + p).a
    let a0 = restOf()
    for (let it = 0; it < 4; it++) {
      const x = (((a0 - thB) % p) + p) % p
      const err = (wrapPi(((xRest - x) * 2 * Math.PI) / p) * p) / (2 * Math.PI)
      if (Math.abs(err) < deg(0.02)) break
      thP += err
      lk = lockFor(thP, n)
      a0 = restOf()
    }
    const Pc = lk.Pc
    const L = dist(Pc, Bc)
    const pinRadius = pinFor(L)
    // hors de l'angle de levée, la cheville a quitté la fourchette : l'ancre reste sur sa butée
    const psiOfPhi = (phi: number) => (Math.abs(phi) > halfLift ? -Math.sign(phi) * b : Math.max(-b, Math.min(b, psiOf(pinRadius, L, phi))))
    this.psiOfPhi = psiOfPhi
    if (Math.abs(phiOfPsiFor(pinRadius, L, psiUnlock)) > lensPhi - deg(0.5)) throw new Error('Co-axial : lentille trop courte pour le dégagement')

    // --- palette d'impulsion (petite roue) : la dent la touche juste après le dégagement, glisse
    //     jusqu'à son coin intérieur et s'en échappe juste avant le verrouillage suivant ---
    const gapS = deg(0.8)
    const dropS = deg(2.6)
    const pw = 0.12 * k
    /** Angle (autour de E) où la face de la palette coupe le cercle des pointes de la petite roue. */
    const faceAt = (poly: Vec2[], psi: number) => {
      const c0 = rotate(poly[0], psi, Pc)
      const c1 = rotate(poly[1], psi, Pc)
      let u1 = 0
      let u2 = 1
      for (let i = 0; i < 50; i++) {
        const m = (u1 + u2) / 2
        const q = add(c0, scale(sub(c1, c0), m))
        if (Math.hypot(q[0], q[1]) < rs) u1 = m
        else u2 = m
      }
      return angleOf(add(c0, scale(sub(c1, c0), (u1 + u2) / 2)))
    }
    // contact au dégagement : sur le cercle des pointes, à β après l'axe de l'ancre. La face passe
    // par ce point ; son coin intérieur est placé pour que la dent s'en échappe à un angle de roue
    // donné (chute finale dropS vers la palette de repos « − », déjà rentrée). L'inclinaison de la
    // face est choisie pour que cet échappement tombe après la rentrée de la palette de repos.
    /** ψ où un point du repère de l'ancre atteint le cercle des pointes (il sort quand ψ décroît). */
    const exitPsi = (q: Vec2) => {
      let hi = psiUnlock
      let lo = -b
      if (Math.hypot(...rotate(q, lo, Pc)) < rs) return NaN
      for (let i = 0; i < 50; i++) {
        const m = (hi + lo) / 2
        if (Math.hypot(...rotate(q, m, Pc)) < rs) hi = m
        else lo = m
      }
      return (hi + lo) / 2
    }
    const minPsi = -(psiUnlock + 0.06 * b)
    let best: { aS: number; touch: Vec2; u: Vec2; lam: number; lamB: number; poly: Vec2[] } | null = null
    const palletOf = (aS: number, touch: Vec2, u: Vec2, lam: number, lamB: number) => {
      const corner = add(touch, scale(u, lam))
      const outer = add(touch, scale(u, Math.min(-0.25 * k, lamB - 0.15 * k)))
      // épaisseur du côté où la dent pousse (vers l'avant)
      const fwd = rotate(polar(1, aS + Math.PI / 2), -psiUnlock)
      let nrm: Vec2 = [-u[1], u[0]]
      if (nrm[0] * fwd[0] + nrm[1] * fwd[1] < 0) nrm = [u[1], -u[0]]
      return [corner, outer, add(outer, scale(nrm, pw)), add(corner, scale(nrm, pw))]
    }
    search: for (const betaDeg of [25, 20, 30, 15, 35, 10])
      for (let leanDeg = 26; leanDeg >= 2; leanDeg -= 1) {
        const aS = thP + deg(betaDeg)
        const touch = rotate(polar(rs, aS), -psiUnlock, Pc)
        const u = rotate(polar(1, aS - deg(leanDeg) + Math.PI), -psiUnlock)
        /** Paramètre (le long de la face) du point qui coupe le cercle des pointes quand l'ancre est en ψ. */
        const crossing = (psi: number) => {
          let l1 = -1.5 * k
          let l2 = 1.5 * k
          for (let i = 0; i < 50; i++) {
            const m = (l1 + l2) / 2
            if (Math.hypot(...rotate(add(touch, scale(u, m)), psi, Pc)) > rs) l1 = m
            else l2 = m
          }
          return (l1 + l2) / 2
        }
        // au repos (ancre en +b), la dent attend gapS derrière le point où la face coupe le cercle
        const lamB = crossing(b)
        const restSmall = angleOf(rotate(add(touch, scale(u, lamB)), b, Pc)) - gapS
        const target = restSmall + p / 2 - dropS
        // coin : la dent s'en échappe à l'angle `target` (chute finale dropS)
        let l1 = 0.02 * k
        let l2 = 1.2 * k
        for (let i = 0; i < 40; i++) {
          const m = (l1 + l2) / 2
          const q = add(touch, scale(u, m))
          const ps = exitPsi(q)
          const at = Number.isNaN(ps) ? Infinity : angleOf(rotate(q, ps, Pc))
          if (wrapPi(at - target) < 0) l1 = m
          else l2 = m
        }
        const lam = (l1 + l2) / 2
        const ps = exitPsi(add(touch, scale(u, lam)))
        if (!(ps <= minPsi && ps >= -b * 0.97)) continue
        // jeu au repos : la palette ne doit toucher ni la dent qui attend ni le fond de denture
        const poly = palletOf(aS, touch, u, lam, lamB)
        const atRest = rotatePoly(poly, b, Pc)
        if (Math.min(...atRest.map((q) => Math.hypot(q[0], q[1]))) < smallRoot + 0.04 * k) continue
        if (polysOverlap(rotatePoly(small, restSmall), atRest)) continue
        best = { aS, touch, u, lam, lamB, poly }
        break search
      }
    if (!best) throw new Error("Co-axial : aucune palette d'impulsion ne convient à cette implantation (déplacer l'axe de l'ancre)")
    pallet = best.poly
    sigma = faceAt(pallet, b) - gapS - a0

    // --- tables : roue en fonction de φ pendant chaque alternance ---
    const N = 700
    const sweep = (phiFrom: number, phiTo: number, start: number): Table => {
      const dPhi = (phiTo - phiFrom) / N
      const rel = new Float64Array(N + 1)
      const contact = new Uint8Array(N + 1)
      const jumps: Table['jumps'] = []
      let a = start
      let phiImpulse = NaN
      let phiDrop = NaN
      for (let i = 0; i <= N; i++) {
        const phi = phiFrom + i * dPhi
        const r = settle(a, psiOfPhi(phi), phi, start + p / 2 + deg(4))
        if (i > 0 && r.a - a > deg(0.6)) {
          jumps.push({ i: i - 1, pre: a - start, post: r.a - start })
          phiDrop = phiFrom + (i - 1) * dPhi
        }
        if (Number.isNaN(phiImpulse) && (r.contact === Contact.Roller || r.contact === Contact.Pallet)) phiImpulse = phi
        a = r.a
        rel[i] = a - start
        contact[i] = r.contact
      }
      const end = rel[N]
      if (Math.abs(end - p / 2) > deg(0.1) && !CoAxialEscapement.lenient) throw new Error(`Co-axial : l'alternance avance de ${((end * 180) / Math.PI).toFixed(2)}° au lieu d'un demi-pas`)
      if (!CoAxialEscapement.lenient) rel[N] = p / 2
      if (Number.isNaN(phiImpulse) && !CoAxialEscapement.lenient) throw new Error("Co-axial : aucune impulsion pendant l'alternance")
      if (Number.isNaN(phiDrop)) phiDrop = phiImpulse
      return { phi0: phiFrom, dPhi, rel, contact, jumps, firstJump: jumps[0]?.i ?? N, phiImpulse, phiDrop }
    }
    // alternance paire : φ croissant (ancre de +b à −b), impulsion indirecte par la petite roue
    this.tEven = sweep(-window, window, a0)
    // alternance impaire : φ décroissant (ancre de −b à +b), impulsion directe sur le plateau
    this.tOdd = sweep(window, -window, a0 + p / 2)

    this.canon = { P: Pc, B: Bc, a0, sigma, tooth, small, lockPlus: lk.lockPlus, lockMinus: lk.lockMinus, pallet, roller }
    this.P = fromC(Pc)

    // --- géométrie de rendu (repères locaux réels) ---
    const outline = (proto: Vec2[], phase: number, root: number, back: number) => {
      const pts: Vec2[] = []
      for (let i = 0; i < Z; i++) {
        const a = phase + i * p
        for (const q of proto) pts.push(rotate(q, a))
        // fond de denture jusqu'au dos de la dent suivante
        const from = a + 0.004
        const to = a + p - back * p
        for (const t of [0.25, 0.5, 0.75]) pts.push(polar(root, from + (to - from) * t))
      }
      const m = pts.map(mirror)
      return dir === 1 ? m : m.reverse()
    }
    const localLever = (poly: Vec2[]) => poly.map((q) => mirror(sub(q, Pc)))
    const angleLocal = (a: number) => (dir === 1 ? a : Math.PI - a)
    this.geometry = {
      pitch: p,
      teeth: Z,
      largeRadius: R,
      smallRadius: rs,
      largeOutline: outline(tooth, a0, rootR, BACK_LARGE),
      largeRoot: rootR,
      smallOutline: outline(small, a0 + sigma, smallRoot, BACK_SMALL),
      smallRoot,
      bankingRad: b,
      leverLength: L,
      pinRadius,
      lockPlus: localLever(lk.lockPlus),
      lockMinus: localLever(lk.lockMinus),
      impulsePallet: localLever(pallet),
      forkAngle: angleLocal(angleOf(sub(Bc, Pc))),
      pinAngle: angleLocal(angleOf(sub(Pc, Bc))),
      rollerStone: roller.map((q) => mirror(sub(q, Bc))),
      rollerRadius: ir - 0.1 * k,
      stoneRadius: ir,
      lockDepth: lk.lockDepth,
    }
  }

  get advancePerPeriod() {
    return this.dir * this.geometry.pitch
  }

  /** Avance de la roue sur une oscillation (canonique : doit valoir un pas). */
  get advancePerOscillation(): number {
    return this.tEven.rel[this.tEven.rel.length - 1] + this.tOdd.rel[this.tOdd.rel.length - 1]
  }

  amplitudeFor(reserveFraction: number): number {
    const f = Math.max(0, Math.min(1, reserveFraction))
    const hi = deg(this.spec.amplitudeFullDeg)
    const lo = deg(this.spec.amplitudeLowDeg)
    const x = 1 - f
    return hi - (hi - lo) * (0.35 * x + 0.65 * x ** 6)
  }

  private lookup(t: Table, phi: number): number {
    const x = Math.max(0, Math.min(t.rel.length - 1, (phi - t.phi0) / t.dPhi))
    const i = Math.min(Math.floor(x), t.rel.length - 2)
    return t.rel[i] + (t.rel[i + 1] - t.rel[i]) * (x - i)
  }

  /** Temps (relatif au point mort de l'alternance) où le balancier passe par φ. */
  private sOf(phi: number, even: boolean, A: number) {
    const w = (2 * Math.PI) / this.period
    const v = (even ? phi : -phi) / Math.max(A, 1e-6)
    return Math.asin(Math.max(-1, Math.min(1, v))) / w
  }

  /** État canonique (roue, ancre, balancier) au temps de marche τ. */
  private canonical(tau: number, A: number) {
    const T = this.period
    const half = T / 2
    const k = Math.floor(tau / half)
    const s = tau - (T / 4 + k * half)
    const phi = -A * Math.cos(((2 * Math.PI) / T) * tau)
    const even = k % 2 === 0
    const t = even ? this.tEven : this.tOdd
    const p = this.geometry.pitch
    const base = Math.floor(k / 2) * p + (even ? 0 : p / 2)
    let rel = this.lookup(t, phi)
    const x = Math.max(0, Math.min(t.rel.length - 1, (phi - t.phi0) / t.dPhi))
    let dropping = false
    // chute : la roue libérée met un instant à rejoindre le contact suivant
    for (let j = t.jumps.length - 1; j >= 0; j--) {
      const jp = t.jumps[j]
      if (x <= jp.i) continue
      const u = s - this.sOf(t.phi0 + jp.i * t.dPhi, even, A)
      if (u >= 0 && u < DROP_DURATION) {
        const e = u / DROP_DURATION
        rel = Math.min(rel, jp.pre + (rel - jp.pre) * e * e)
        dropping = true
      }
      break
    }
    const psi = this.psiOfPhi(phi)
    const c = t.contact[Math.round(x)] as Contact
    const moving = Math.abs(psi) < this.geometry.bankingRad * 0.999
    let phase: Phase
    if (dropping) phase = 'chute'
    else if (c === Contact.Roller) phase = 'impulsion directe'
    else if (c === Contact.Pallet) phase = 'impulsion indirecte'
    else if (!moving) phase = 'repos'
    else phase = x <= t.firstJump ? 'dégagement' : 'tirage'
    return { phi, psi, rel, base, k, phase }
  }

  evaluate(tau: number, A: number): RegulatorState {
    const c = this.canonical(tau, A)
    const d = this.dir
    const alphaRel = d * (c.base + c.rel)
    return { phi: d * c.phi, psi: d * c.psi, alpha: this.alpha0 + alphaRel, alphaRel, beat: c.k, phase: c.phase }
  }

  beatEvents(k: number, A: number): BeatEvent[] {
    const T = this.period
    const tk = T / 4 + (k * T) / 2
    const even = k % 2 === 0
    const t = even ? this.tEven : this.tOdd
    const landing = even ? 'entry' : 'exit'
    const enter = this.sOf(even ? -this.halfLift : this.halfLift, even, A)
    return [
      { kind: 'unlock', tau: tk + enter, pallet: landing },
      { kind: 'impulse', tau: tk + this.sOf(t.phiImpulse, even, A), pallet: landing },
      { kind: 'drop', tau: tk + this.sOf(t.phiDrop, even, A) + DROP_DURATION, pallet: landing },
    ]
  }

  /** Contrôle géométrique (tests) : nombre d'échantillons où une dent pénètre une pierre. */
  checkPenetration(samples = 600, A = deg(270)): number {
    const g = this.canon
    const p = this.geometry.pitch
    let worst = 0
    for (let i = 0; i < samples; i++) {
      const tau = (i / samples) * this.period * 2
      const c = this.canonical(tau, A)
      // tolérance : la roue reculée de 0,05° ne doit toucher aucune pierre
      const a = g.a0 + c.base + c.rel - deg(0.05)
      const lp = rotatePoly(g.lockPlus, c.psi, g.P)
      const lm = rotatePoly(g.lockMinus, c.psi, g.P)
      const pa = rotatePoly(g.pallet, c.psi, g.P)
      const ro = rotatePoly(g.roller, c.phi, g.B)
      let bad = false
      for (let j = 0; j < this.geometry.teeth && !bad; j++) {
        const t = rotatePoly(g.tooth, a + j * p)
        if (polysOverlap(t, lp) || polysOverlap(t, lm) || polysOverlap(t, ro)) bad = true
        if (polysOverlap(rotatePoly(g.small, a + g.sigma + j * p), pa)) bad = true
      }
      if (bad) worst++
    }
    return worst
  }

  /** Suite des phases sur une oscillation (diagnostic). */
  phaseTrace(samples = 400, A = deg(270)): string[] {
    const out: string[] = []
    for (let i = 0; i < samples; i++) {
      const c = this.canonical((i / samples) * this.period, A)
      if (out[out.length - 1] !== c.phase) out.push(c.phase)
    }
    return out
  }
}
