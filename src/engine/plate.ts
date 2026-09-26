/**
 * Contour de la platine (vue cadran) : cercle pour un calibre rond, tonneau pour un
 * calibre de forme (petites montres rectangulaires). Sert aux ponts (découpés au
 * contour), au rendu de la platine, au cercle d'emboîtage et aux tests d'implantation.
 */
import type { Vec2 } from './geom2d'
import type { WatchDefinition } from './types'

type PlateOf = Pick<WatchDefinition, 'plate' | 'caliber'>

export function plateOutline(def: PlateOf, n = 180): Vec2[] {
  const shape = def.plate.shape
  const pts: Vec2[] = []
  if (!shape) {
    const R = def.plate.radius ?? def.caliber.diameterMm / 2
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 2 * Math.PI
      pts.push([R * Math.cos(t), R * Math.sin(t)])
    }
    return pts
  }
  // tonneau : superellipse dont les grands côtés sont bombés (plus larges au milieu)
  const a = shape.width / 2
  const b = shape.length / 2
  const e = 2 / (shape.squareness ?? 2.6)
  const bulge = shape.bulge ?? 0.14
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI
    const c = Math.cos(t)
    const s = Math.sin(t)
    const y = b * Math.sign(s) * Math.abs(s) ** e
    pts.push([a * Math.sign(c) * Math.abs(c) ** e * (1 - bulge * (y / b) ** 2), y])
  }
  return pts
}

function pointInPolygon(p: Vec2, poly: Vec2[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Un disque de rayon r centré en p tient-il dans la platine, avec une marge ? */
export function insidePlate(def: PlateOf, p: Vec2, r: number, margin = 0.2) {
  const poly = plateOutline(def, 360)
  if (!pointInPolygon(p, poly)) return false
  for (let k = 0; k < 48; k++) {
    const t = (k / 48) * 2 * Math.PI
    if (!pointInPolygon([p[0] + (r + margin) * Math.cos(t), p[1] + (r + margin) * Math.sin(t)], poly)) return false
  }
  return true
}

/** Encombrement à cadrer : le mouvement ou son cadran, le plus grand des deux (mm). */
export function movementExtent(def: Pick<WatchDefinition, 'plate' | 'caliber' | 'dial'>) {
  const dial = def.dial.rect ? Math.max(...def.dial.rect) : 2 * def.dial.radius
  return Math.max(def.caliber.diameterMm, dial)
}
