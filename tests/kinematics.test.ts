import { describe, expect, test } from 'vitest'
import { compileWatch, periodOf } from '../src/engine/compile'
import { MovementSim } from '../src/engine/movement'
import { toString } from '../src/engine/rational'
import { deg, dist, toDeg } from '../src/engine/geom2d'
import { watches } from '../src/watches'

/**
 * Ces tests tournent automatiquement sur CHAQUE fichier de montre.
 * Ajouter une montre = ajouter un fichier ; elle est vérifiée ici sans autre code.
 */
for (const def of watches) {
  describe(`${def.id} — ${def.caliber.name}`, () => {
    const cm = compileWatch(def)

    test('compile sans avertissement', () => {
      expect(cm.warnings).toEqual([])
    })

    test('fréquence : alternances par heure', () => {
      // une oscillation = 2 alternances ; la roue avance d'une dent par oscillation
      const e = cm.escapement
      expect(2 * 3600 * e.frequencyHz).toBe(def.caliber.vph)
      expect(e.advancePerOscillation).toBeCloseTo(e.geometry.pitch, 9)
    })

    test('trotteuse : exactement 1 tour en 60 s', () => {
      if (!def.hands.seconds) return
      expect(toString(periodOf(cm, def.hands.seconds.arbor))).toMatch(/^-?60$/)
      // sens horaire vu côté cadran = rotation négative autour de +Z
      expect(cm.byId.get(def.hands.seconds.arbor)!.ratioN).toBeLessThan(0)
    })

    test('minutes : exactement 1 tour en 3600 s', () => {
      expect(toString(periodOf(cm, def.hands.minutes.arbor))).toBe('-3600')
    })

    test('heures : exactement 1 tour en 43 200 s', () => {
      expect(toString(periodOf(cm, def.hands.hours.arbor))).toBe('-43200')
    })

    test('échappement : chute, levée, aucune interpénétration', () => {
      const e = cm.escapement
      const drops = e.dropAngles
      for (const d of [drops.A, drops.B]) {
        expect(toDeg(d)).toBeGreaterThan(0.8)
        expect(toDeg(d)).toBeLessThan(2.5)
      }
      expect(toDeg(e.liftAngle)).toBeCloseTo(def.regulator.liftAngleDeg, 3)
      expect(e.checkPenetration()).toBe(0)
    })

    test('battements : 2 chutes par oscillation', () => {
      const sim = new MovementSim(cm)
      const evs = sim.events(10, 11, 1000).filter((x) => x.kind === 'drop')
      expect(evs.length).toBe(def.caliber.vph / 3600)
    })

    test('aiguilles : 1 h de marche = minutes −360°, heures −30°, trotteuse −60 tours', () => {
      const sim = new MovementSim(cm, { reserveFraction: 1 })
      const T = cm.escapement.period
      // on compare deux instants de repos (milieu d'alternance)
      const t0 = 100 * T
      sim.advance(t0)
      const a = sim.evaluate()
      const a0 = { ...a.hands }
      sim.advance(3600)
      const b = sim.evaluate().hands
      expect(b.minutes - a0.minutes).toBeCloseTo(-2 * Math.PI, 9)
      expect(b.hours - a0.hours).toBeCloseTo(-Math.PI / 6, 9)
      if (def.hands.seconds) expect(b.seconds - a0.seconds).toBeCloseTo(-120 * Math.PI, 7)
    })

    test('réserve de marche : la montre s’arrête quand le ressort est vide', () => {
      const sim = new MovementSim(cm, { reserveFraction: 0.01 })
      sim.advance(def.caliber.powerReserveH * 36 + 5)
      expect(sim.running).toBe(false)
      const frozen = sim.evaluate().esc.alphaRel
      sim.advance(10)
      expect(sim.evaluate().esc.alphaRel).toBe(frozen)
    })

    test('remontage automatique : secouer la montre remonte le ressort', () => {
      const sim = new MovementSim(cm, { reserveFraction: 0.3 })
      if (!sim.hasRotor) return
      sim.wrist = true
      const before = sim.reserveH
      sim.advance(600)
      // 10 min au poignet actif doivent plus que compenser 10 min de marche
      expect(sim.reserveH).toBeGreaterThan(before)
    })

    test('implantation : aucune collision entre mobiles non engrenés', () => {
      type Foot = { id: string; arbor: string; pos: [number, number]; r: number; lv: [number, number] }
      const feet: Foot[] = []
      const tip = (m: number, z: number, k = 1.35) => (m * z) / 2 + k * m
      for (const a of cm.arbors) {
        for (const c of a.components) {
          const d = c.def
          let r = 0
          let lv: [number, number] = d.level
          if (d.kind === 'wheel' || d.kind === 'ratchet' || d.kind === 'crown-wheel' || d.kind === 'hour-wheel') r = tip(c.module, c.teeth)
          else if (d.kind === 'pinion' || d.kind === 'cannon') r = tip(c.module, c.teeth, 0.9)
          else if (d.kind === 'barrel') {
            r = tip(c.module, c.teeth)
            lv = d.drumLevel
          } else if (d.kind === 'escape-wheel') r = def.regulator.escapeRadius
          else continue
          feet.push({ id: c.key, arbor: a.def.id, pos: a.pos as [number, number], r, lv })
        }
        // l'arbre lui-même
        feet.push({ id: `${a.def.id}#arbre`, arbor: a.def.id, pos: a.pos as [number, number], r: 0.1, lv: a.def.span })
      }
      const bal = def.regulator
      feet.push({ id: 'balancier', arbor: '@balance', pos: bal.balanceAt, r: bal.balanceRadius + 0.05, lv: bal.level.balance })
      feet.push({ id: 'balancier#arbre', arbor: '@balance', pos: bal.balanceAt, r: 0.12, lv: [0, bal.level.balance[1] + 0.5] })
      const meshed = new Set<string>()
      for (const l of cm.links) {
        meshed.add(`${l.a.split('.')[0]}|${l.b.split('.')[0]}`)
        meshed.add(`${l.b.split('.')[0]}|${l.a.split('.')[0]}`)
      }
      const coaxial = (x: string, y: string) => dist(cm.byId.get(x)?.pos ?? [99, 99], cm.byId.get(y)?.pos ?? [-99, -99]) < 1e-6
      const clashes: string[] = []
      for (let i = 0; i < feet.length; i++)
        for (let j = i + 1; j < feet.length; j++) {
          const f = feet[i]
          const g = feet[j]
          if (f.arbor === g.arbor || coaxial(f.arbor, g.arbor) || meshed.has(`${f.arbor}|${g.arbor}`)) continue
          const overlapZ = Math.min(f.lv[1], g.lv[1]) - Math.max(f.lv[0], g.lv[0]) > 0.02
          if (overlapZ && dist(f.pos, g.pos) < f.r + g.r + 0.05) clashes.push(`${f.id} ↔ ${g.id} (${dist(f.pos, g.pos).toFixed(2)} < ${(f.r + g.r).toFixed(2)})`)
        }
      expect(clashes).toEqual([])
    })
  })
}

test('au moins une montre déclarée', () => {
  expect(watches.length).toBeGreaterThan(0)
  expect(deg(180)).toBeCloseTo(Math.PI)
})
