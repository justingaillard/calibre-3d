/**
 * Textures de finition horlogère, générées procéduralement (aucune image).
 *
 * Chaque finition produit :
 *  - une carte d'anisotropie (RG = direction du brossage dans l'espace UV, B = intensité),
 *    exploitée par MeshPhysicalMaterial.anisotropyMap : c'est elle qui fait « bouger »
 *    la lumière dans les côtes de Genève ou le perlage quand on incline la montre ;
 *  - une carte de normales (relief très faible : bords de bandes, cercles de perlage).
 */
import * as THREE from 'three'

export interface FinishMaps {
  aniso: THREE.DataTexture
  normal: THREE.DataTexture
}

function makeTex(data: Uint8Array, size: number, repeat: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  t.colorSpace = THREE.NoColorSpace
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

// petit bruit déterministe
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

type Field = (u: number, v: number) => { dx: number; dy: number; strength: number; nx: number; ny: number }

function bake(size: number, repeat: boolean, field: Field): FinishMaps {
  const a = new Uint8Array(size * size * 4)
  const n = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size
      const v = (j + 0.5) / size
      const f = field(u, v)
      const k = (j * size + i) * 4
      const l = Math.hypot(f.dx, f.dy) || 1
      a[k] = Math.round((f.dx / l) * 127.5 + 127.5)
      a[k + 1] = Math.round((f.dy / l) * 127.5 + 127.5)
      a[k + 2] = Math.round(Math.max(0, Math.min(1, f.strength)) * 255)
      a[k + 3] = 255
      const nz = Math.sqrt(Math.max(0, 1 - f.nx * f.nx - f.ny * f.ny))
      n[k] = Math.round(f.nx * 127.5 + 127.5)
      n[k + 1] = Math.round(f.ny * 127.5 + 127.5)
      n[k + 2] = Math.round(nz * 127.5 + 127.5)
      n[k + 3] = 255
    }
  }
  return { aniso: makeTex(a, size, repeat), normal: makeTex(n, size, repeat) }
}

/**
 * Côtes de Genève : bandes parallèles faites par une meule qui avance en se
 * chevauchant. Dans chaque bande, le grain suit des arcs de cercle centrés sur
 * la dernière empreinte de la meule. La tuile couvre 4 bandes × 8 empreintes.
 */
export function cotesDeGeneve(size = 1024): FinishMaps {
  const bands = 4
  const W = 1 / bands // largeur de bande en UV
  // la meule (rayon ≈ 0,9 bande) avance le long de la bande : en tout point, le grain
  // est tangent à un arc dont le centre est en retrait d'une distance constante.
  const D = 0.62 * W
  return bake(size, true, (u, v) => {
    const b = Math.floor(v / W)
    const dy = v - (b + 0.5) * W
    const x = dy / (W / 2)
    // profil de la bande : légère cuvette, arête nette entre deux bandes
    const tilt = 0.16 * x + 0.05 * Math.sign(x) * Math.max(0, Math.abs(x) - 0.88) * 10
    const grain = 0.82 + 0.18 * hash(Math.floor(u * size * 0.8), b)
    return { dx: -dy, dy: D, strength: grain, nx: 0, ny: -tilt }
  })
}

/**
 * Perlage (« circular graining ») : empreintes circulaires qui se chevauchent,
 * posées rangée par rangée. Chaque empreinte a un grain concentrique.
 */
export function perlage(size = 1024): FinishMaps {
  const cols = 9
  const s = 1 / cols
  const r = s * 0.9
  const rowStep = s * 0.866
  const rows = Math.round(1 / rowStep)
  const sy = 1 / rows
  return bake(size, true, (u, v) => {
    let best = -1
    let bx = 0
    let by = 0
    const rowMin = Math.floor((v - r) / sy) - 1
    const rowMax = Math.floor((v + r) / sy) + 1
    for (let row = rowMin; row <= rowMax; row++) {
      const off = (((row % 2) + 2) % 2) * 0.5 * s
      const cy = row * sy + sy / 2
      const colMin = Math.floor((u - r - off) / s) - 1
      const colMax = Math.floor((u + r - off) / s) + 1
      for (let col = colMin; col <= colMax; col++) {
        // léger désordre de pose : un perlage fait main n'est pas une grille parfaite
        const jr = hash(row * 7.1 + 3, ((col % cols) + cols) % cols)
        const jc = hash(((col % cols) + cols) % cols, row * 3.3 + 1)
        const cx = col * s + off + s / 2 + (jr - 0.5) * s * 0.18
        const ddx = u - cx
        const ddy = v - (cy + (jc - 0.5) * s * 0.14)
        if (ddx * ddx + ddy * ddy < r * r) {
          const order = row * 1000 + col
          if (order > best) {
            best = order
            bx = cx
            by = cy + (jc - 0.5) * s * 0.14
          }
        }
      }
    }
    const px = u - bx
    const py = v - by
    const d = Math.hypot(px, py) / r
    // bord de l'empreinte légèrement relevé : fait apparaître les écailles
    const rim = Math.max(0, d - 0.88) * 0.3
    return {
      dx: -py,
      dy: px,
      strength: 0.7 + 0.25 * hash(bx * 97, by * 131),
      nx: (px / (Math.hypot(px, py) || 1)) * rim,
      ny: (py / (Math.hypot(px, py) || 1)) * rim,
    }
  })
}

/** Grain circulaire concentrique (roues du rouage, masse oscillante). Centre en (0,5 ; 0,5). */
export function circularGrain(size = 1024): FinishMaps {
  return bake(size, false, (u, v) => {
    const x = u - 0.5
    const y = v - 0.5
    const rr = Math.hypot(x, y)
    const ring = hash(Math.floor(rr * size * 0.9), 3)
    return { dx: -y, dy: x, strength: 0.8 + 0.2 * ring, nx: 0, ny: 0 }
  })
}

/** Colimaçonnage : grain en spirale (rochet, roue de couronne). */
export function snailing(size = 1024): FinishMaps {
  return bake(size, false, (u, v) => {
    const x = u - 0.5
    const y = v - 0.5
    const rr = Math.hypot(x, y)
    const th = Math.atan2(y, x)
    // direction tangente à une spirale logarithmique
    const a = th + Math.PI / 2 + 0.55
    const phase = rr * 90 - (th / (2 * Math.PI)) * 6
    const ridge = 0.06 * Math.sin(phase * 2 * Math.PI)
    return { dx: Math.cos(a), dy: Math.sin(a), strength: 0.9, nx: ridge * Math.cos(th), ny: ridge * Math.sin(th) }
  })
}

/** Soleillage : brossage radial (cadran soleillé). */
export function sunburst(size = 1024): FinishMaps {
  return bake(size, false, (u, v) => {
    const x = u - 0.5
    const y = v - 0.5
    const th = Math.atan2(y, x)
    const streak = hash(Math.floor(th * 900), 7)
    return { dx: x, dy: y, strength: 0.75 + 0.25 * streak, nx: 0, ny: 0 }
  })
}

let cache: Record<string, FinishMaps> | null = null

export function finishMaps(size: number) {
  if (!cache) {
    cache = {
      cotes: cotesDeGeneve(size),
      perlage: perlage(size),
      circular: circularGrain(size),
      snail: snailing(size),
      sunburst: sunburst(size),
    }
  }
  return cache
}

/** Texte gravé en arc (masse oscillante) : masque alpha. */
export function engravingTexture(lines: { text: string; radius: number; size: number; startDeg: number }[], worldRadius: number) {
  const px = 1024
  const c = document.createElement('canvas')
  c.width = c.height = px
  const g = c.getContext('2d')!
  g.clearRect(0, 0, px, px)
  g.fillStyle = '#fff'
  g.textBaseline = 'middle'
  const k = px / (2 * worldRadius)
  for (const l of lines) {
    g.font = `600 ${l.size * k}px "Cormorant Garamond", Georgia, serif`
    const chars = [...l.text]
    const widths = chars.map((ch) => g.measureText(ch).width + l.size * k * 0.18)
    const total = widths.reduce((a, b) => a + b, 0)
    let ang = (l.startDeg * Math.PI) / 180 + total / (2 * l.radius * k)
    for (let i = 0; i < chars.length; i++) {
      const w = widths[i]
      const a = ang - w / 2 / (l.radius * k)
      g.save()
      g.translate(px / 2 + Math.cos(a) * l.radius * k, px / 2 - Math.sin(a) * l.radius * k)
      g.rotate(-a + Math.PI / 2)
      g.fillText(chars[i], -g.measureText(chars[i]).width / 2, 0)
      g.restore()
      ang -= w / (l.radius * k)
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 8
  return t
}
