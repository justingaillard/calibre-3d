/** Petite boîte à outils 2D (mm, radians). */
export type Vec2 = readonly [number, number]

export const polar = (r: number, a: number): Vec2 => [r * Math.cos(a), r * Math.sin(a)]
export const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]]
export const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]]
export const scale = (a: Vec2, s: number): Vec2 => [a[0] * s, a[1] * s]
export const len = (a: Vec2) => Math.hypot(a[0], a[1])
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const angleOf = (a: Vec2) => Math.atan2(a[1], a[0])
export const norm = (a: Vec2): Vec2 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l]
}

export function rotate(p: Vec2, a: number, c: Vec2 = [0, 0]): Vec2 {
  const s = Math.sin(a)
  const k = Math.cos(a)
  const x = p[0] - c[0]
  const y = p[1] - c[1]
  return [c[0] + x * k - y * s, c[1] + x * s + y * k]
}

export const rotatePoly = (poly: readonly Vec2[], a: number, c: Vec2 = [0, 0]) => poly.map((p) => rotate(p, a, c))

function segIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross3(c, d, a)
  const d2 = cross3(c, d, b)
  const d3 = cross3(a, b, c)
  const d4 = cross3(a, b, d)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

const cross3 = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

export function pointInPoly(p: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Intersection de deux polygones simples (convexes ou non). */
export function polysOverlap(a: readonly Vec2[], b: readonly Vec2[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i]
    const a2 = a[(i + 1) % a.length]
    for (let j = 0; j < b.length; j++) {
      if (segIntersect(a1, a2, b[j], b[(j + 1) % b.length])) return true
    }
  }
  return pointInPoly(a[0], b) || pointInPoly(b[0], a)
}

export const deg = (d: number) => (d * Math.PI) / 180
export const toDeg = (r: number) => (r * 180) / Math.PI
