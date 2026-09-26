import { describe, expect, test } from 'vitest'
import { nightStep, type CalState } from '../src/complications/mechanisms/calendar'

/**
 * Logique du grand levier : on rejoue le mécanisme nuit après nuit et on le compare au calendrier
 * grégorien. Le perpétuel ne doit se tromper qu'à partir du 1er mars 2100 (année séculaire non
 * bissextile) ; l'annuel, chaque 1er mars (février compté 30 jours).
 */
function run(kind: 'annuel' | 'perpetuel', from: Date, days: number, correctAnnually = false) {
  let st: CalState = { d: from.getDate(), mi: (from.getFullYear() % 4) * 12 + from.getMonth() }
  const errors: string[] = []
  const date = new Date(from)
  for (let i = 0; i < days; i++) {
    const n = nightStep(kind, st)
    st = { d: n.d, mi: n.mi }
    date.setDate(date.getDate() + 1)
    const ok = st.d === date.getDate() && ((st.mi % 12) + 12) % 12 === date.getMonth()
    if (!ok) {
      errors.push(date.toISOString().slice(0, 10))
      if (correctAnnually) st = { d: date.getDate(), mi: (date.getFullYear() % 4) * 12 + date.getMonth() }
    }
  }
  return errors
}

describe('quantième perpétuel', () => {
  test('juste de 2026 au 28 février 2100 inclus', () => {
    const from = new Date(2026, 8, 26, 12)
    const days = Math.round((new Date(2100, 1, 28, 12).getTime() - from.getTime()) / 86400000)
    expect(run('perpetuel', from, days)).toEqual([])
  })

  test('2100 n’est pas bissextile : le mécanisme affiche le 29 février', () => {
    const errors = run('perpetuel', new Date(2100, 1, 27, 12), 3)
    expect(errors[0]).toBe('2100-03-01')
  })

  test('les années bissextiles ordinaires sont suivies (2028, 2032…)', () => {
    let st: CalState = { d: 28, mi: 0 * 12 + 1 } // 28 février d'une année bissextile du cycle
    st = nightStep('perpetuel', st)
    expect(st).toMatchObject({ d: 29, mi: 1 })
    st = nightStep('perpetuel', st)
    expect(st).toMatchObject({ d: 1, mi: 2 })
  })
})

describe('quantième annuel', () => {
  test('ne se trompe qu’à la fin de février (février compté 30 jours)', () => {
    const errors = run('annuel', new Date(2026, 8, 26, 12), 365 * 8, true)
    expect(errors.length).toBe(8)
    for (const e of errors) expect(e.slice(5)).toBe('03-01')
  })

  test('mois de 30 jours : du 30 au 1er en une nuit (le grand levier pousse une dent)', () => {
    const n = nightStep('annuel', { d: 30, mi: 3 }) // avril
    expect(n).toMatchObject({ d: 1, mi: 4, via: 'levier', k: 1 })
  })
})
