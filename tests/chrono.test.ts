import { describe, expect, test } from 'vitest'
import { CH, chronoLayout, dist, heartSupport, heartRoller, HeartTable, rotAbout, segDist, sub, ang, wrapPi } from '../src/complications/mechanisms/chronoLayout'

/**
 * Implantation du chronographe de l'atelier : les contraintes mécaniques qui rendent le mécanisme
 * crédible (entraxes, courses, verrou de remise à zéro, frappe des marteaux).
 */
const g = chronoLayout(CH)
const deg = (r: number) => (r * 180) / Math.PI

describe('chronographe — rouage et embrayage', () => {
  test('roue d’entraînement et roue de chronographe : même nombre de dents (1 tour par minute)', () => {
    expect(CH.zDrv).toBe(CH.zRun)
  })

  test('roue d’embrayage en prise avec la roue d’entraînement, embrayée ou non', () => {
    const r = g.rDrv + g.rCpl
    expect(dist(g.clutch.Ce, CH.D)).toBeCloseTo(r, 6)
    // pivot aligné : l'entraxe ne varie qu'au second ordre (moins d'un tiers de module)
    expect(Math.abs(dist(g.clutch.Cd, CH.D) - r)).toBeLessThan(CH.m / 3)
  })

  test('embrayée : entraxe exact avec la roue de chronographe ; débrayée : dentures dégagées', () => {
    expect(dist(g.clutch.Ce, g.O)).toBeCloseTo(g.rRun + g.rCpl, 6)
    const tips = g.rRun + g.rCpl + 2 * CH.m
    expect(dist(g.clutch.Cd, g.O)).toBeGreaterThan(tips + 0.03)
  })

  test('roues de même niveau sans chevauchement', () => {
    expect(dist(CH.D, g.O)).toBeGreaterThan(g.rDrv + g.rRun + 2 * CH.m + 0.2)
    expect(dist(g.counter.I, g.O)).toBeGreaterThan(g.rRun + 0.3) // l'axe intermédiaire évite la roue de chronographe
  })
})

describe('chronographe — roue à colonnes', () => {
  const pitch = g.colPitch
  const rel = (a: number) => wrapPi(a - g.thetaClutch)
  const frac = (a: number) => (((rel(a) / pitch) % 1) + 1) % 1

  test('bec de bascule sur une colonne à l’arrêt ; frein et doigt du marteau face à un creux', () => {
    expect(frac(g.thetaClutch)).toBeCloseTo(0, 9)
    expect(Math.abs(frac(ang(sub(g.brake.beak, CH.K))) - 0.5)).toBeLessThan(1e-6)
    expect(Math.abs(frac(g.hammer.finger.theta) - 0.5)).toBeLessThan(1e-6)
  })

  test('les becs tombant dans un creux restent au-dessus du fond', () => {
    expect(CH.rCol - g.clutch.beakStroke).toBeGreaterThan(CH.rFloor + 0.03)
    expect(CH.rCol - g.brake.beakStroke).toBeGreaterThan(CH.rFloor + 0.03)
  })

  test('le cliquet fait avancer la roue d’au moins une dent (demi-pas de colonne)', () => {
    expect(g.opA.pawlTravel).toBeGreaterThan(g.opA.toothArc)
    expect(g.opA.pawlTravel).toBeLessThan(1.6 * g.opA.toothArc)
  })

  test('frein : appui radial et levée de 0,1 à 0,2 mm', () => {
    expect(CH.brakeLift).toBeGreaterThanOrEqual(0.1)
    expect(CH.brakeLift).toBeLessThanOrEqual(0.2)
    expect(Number.isFinite(g.brake.L)).toBe(true)
  })
})

describe('chronographe — remise à zéro', () => {
  test('cœur : appui minimal au creux, croissant jusqu’à la pointe', () => {
    const t = new HeartTable((phi) => heartSupport(CH.heartRun, phi))
    expect(t.at(0)).toBeCloseTo(heartSupport(CH.heartRun, 0), 6)
    expect(t.at(Math.PI)).toBeCloseTo(CH.heartRun, 2)
    for (let i = 1; i < t.vals.length; i++) expect(t.vals[i]).toBeGreaterThanOrEqual(t.vals[i - 1])
    // la frappe ramène toujours au zéro : appui complet ⇒ angle nul
    expect(t.maxPhi(t.at(0))).toBe(0)
  })

  test('au repos, les faces du marteau laissent tourner les cœurs (pointe comprise)', () => {
    const h = g.hammer
    const dO = h.supO + h.armO * h.dH
    const dM = h.supM + h.armM * h.dH
    expect(dO).toBeGreaterThan(CH.heartRun + 0.05)
    expect(dM).toBeGreaterThan(CH.heartMin + 0.05)
  })

  test('en marche, le doigt du marteau bute sur une colonne avant que les faces touchent les cœurs', () => {
    const h = g.hammer
    const rRest = dist(h.fingerRest, CH.K)
    const rStrike = dist(rotAbout(h.fingerRest, CH.H, CH.sH * h.dH), CH.K)
    // fraction de frappe permise par une colonne (sommet au rayon rCol)
    const f = (rRest - CH.rCol) / (rRest - rStrike)
    expect(f).toBeGreaterThan(0)
    expect(h.supO + h.armO * h.dH * (1 - f)).toBeGreaterThan(CH.heartRun)
    expect(h.supM + h.armM * h.dH * (1 - f)).toBeGreaterThan(CH.heartMin)
    // à l'arrêt, le creux laisse passer toute la frappe
    expect(rStrike).toBeGreaterThan(CH.rFloor + 0.05)
    expect(h.finger.align).toBeGreaterThan(0.9)
  })

  test('les bras du marteau ne passent pas sur l’autre cœur', () => {
    const h = g.hammer
    expect(segDist(CH.M, CH.H, h.faceORest)).toBeGreaterThan(CH.heartMin + 0.3)
    expect(segDist(g.O, CH.H, h.faceMRest)).toBeGreaterThan(CH.heartRun + 0.3)
  })

  test('levier de remise à zéro : poussée alignée sur la goupille, course de poussoir réaliste', () => {
    expect(g.reset.tailAlign).toBeGreaterThan(0.9)
    expect(g.reset.pusherTravel).toBeGreaterThan(0.3)
    expect(g.reset.pusherTravel).toBeLessThan(1.0)
  })
})

describe('chronographe — rattrapante', () => {
  test('mâchoires : appui radial (pivot sur les tangentes), queues sur la roue à colonnes', () => {
    const s = g.split
    for (const T of [s.jawT1, s.jawT2]) {
      const radial = ang(T)
      const arm = ang(sub(T, s.scissor))
      expect(Math.abs(Math.cos(arm - radial))).toBeLessThan(1e-6)
    }
    expect(s.jawStroke * dist(s.tail1, s.scissor)).toBeLessThan(CH.rCol2 + 0.02 - CH.rFloor2 - 0.05)
    expect(s.pawlTravel).toBeGreaterThan(s.toothArc)
  })

  test('galet : creux du cœur = position d’équilibre', () => {
    const r0 = heartRoller(CH.splitHeart, CH.roller, 0)
    expect(heartRoller(CH.splitHeart, CH.roller, 0.5)).toBeGreaterThan(r0)
    expect(heartRoller(CH.splitHeart, CH.roller, -0.5)).toBeGreaterThan(r0)
  })

  test('tout tient dans la platine', () => {
    const inside = (p: [number, number], m = 0.4) => Math.hypot(p[0], p[1]) < CH.plateR - m
    for (const p of [g.clutch.Pc, g.brake.P, CH.H, CH.K, CH.PA, CH.PR, CH.hammerTail, g.split.K2, CH.PC, g.split.scissor]) expect(inside(p)).toBe(true)
    expect(deg(CH.pusherA)).toBeCloseTo(150, 9)
  })
})
