/**
 * Fractions exactes pour les rapports d'engrenage.
 * Les rapports d'un rouage sont des produits de nombres de dents : on les garde
 * exacts pour que « la trotteuse fait exactement 1 tour en 60 s » soit vérifiable
 * sans tolérance flottante.
 */
export interface Rational {
  readonly n: number
  readonly d: number
}

function gcd(a: number, b: number): number {
  a = Math.abs(a)
  b = Math.abs(b)
  while (b) [a, b] = [b, a % b]
  return a || 1
}

export function rat(n: number, d = 1): Rational {
  if (!Number.isInteger(n) || !Number.isInteger(d)) throw new Error(`Fraction non entière : ${n}/${d}`)
  if (d === 0) throw new Error('Dénominateur nul')
  const s = d < 0 ? -1 : 1
  const g = gcd(n, d)
  return { n: (s * n) / g, d: (s * d) / g }
}

export const ONE = rat(1)

export function mul(a: Rational, b: Rational): Rational {
  return rat(a.n * b.n, a.d * b.d)
}

export function div(a: Rational, b: Rational): Rational {
  return rat(a.n * b.d, a.d * b.n)
}

export function neg(a: Rational): Rational {
  return rat(-a.n, a.d)
}

export function eq(a: Rational, b: Rational): boolean {
  return a.n === b.n && a.d === b.d
}

export function toNumber(a: Rational): number {
  return a.n / a.d
}

export function toString(a: Rational): string {
  return a.d === 1 ? `${a.n}` : `${a.n}/${a.d}`
}
