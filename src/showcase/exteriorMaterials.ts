/**
 * Matériaux de l'habillage : métaux polis et satinés, céramique, saphir,
 * luminescent, cuirs, suède du plateau de présentation.
 */
import * as THREE from 'three'
import type { ExteriorDef } from '../engine/types'

type Metal = ExteriorDef['case']['metal']

const METAL_COLOR: Record<Metal, string> = {
  steel: '#c9ccd0',
  'yellow-gold': '#f0cc82',
  'rose-gold': '#ebb397',
  titanium: '#aeb2b6',
}

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

function dataTex(size: number, fill: (u: number, v: number) => [number, number, number, number], repeat = true) {
  const d = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const [r, g, b, a] = fill(i / size, j / size)
      const k = (j * size + i) * 4
      d[k] = r
      d[k + 1] = g
      d[k + 2] = b
      d[k + 3] = a
    }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat)
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.colorSpace = THREE.NoColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

/** Brossage rectiligne (satiné) : direction constante + stries aléatoires. */
function brushedMaps(size = 512) {
  const aniso = dataTex(size, (_u, v) => {
    const streak = hash(Math.floor(v * size * 1.7), 1)
    return [255, 128, Math.round((0.7 + 0.3 * streak) * 255), 255]
  })
  const normal = dataTex(size, (_u, v) => {
    const n = (hash(Math.floor(v * size * 2.3), 5) - 0.5) * 0.12
    return [128, Math.round(128 + n * 127), 255, 255]
  })
  return { aniso, normal }
}

/** Grain de cuir : petites cellules irrégulières. */
function leatherNormal(size = 512, scaleCells = 36, depth = 0.35, square = false) {
  const h = (i: number, j: number) => {
    // bruit cellulaire (distance au centre de cellule le plus proche)
    const x = i / size
    const y = j / size
    const gx = Math.floor(x * scaleCells)
    const gy = Math.floor(y * scaleCells * (square ? 0.55 : 1))
    let best = 9
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const cx = (gx + a + (square ? 0.5 : hash(gx + a, gy + b))) / scaleCells
        const cy = (gy + b + (square ? 0.5 : hash(gy + b, gx + a + 9))) / (scaleCells * (square ? 0.55 : 1))
        const dx = Math.abs(x - cx) * scaleCells
        const dy = Math.abs(y - cy) * scaleCells * (square ? 0.55 : 1)
        best = Math.min(best, square ? Math.max(dx, dy) : Math.hypot(dx, dy))
      }
    return best
  }
  return dataTex(size, (u, v) => {
    const i = u * size
    const j = v * size
    const dx = (h(i + 1, j) - h(i - 1, j)) * depth * 4
    const dy = (h(i, j + 1) - h(i, j - 1)) * depth * 4
    const nz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy))
    return [Math.round(128 - dx * 127), Math.round(128 - dy * 127), Math.round(nz * 255), 255]
  })
}

/** Texture de cadran « relief » (neige, grain) en carte de normales. */
function texturedDialNormal(size = 512) {
  return dataTex(size, (u, v) => {
    const a = hash(Math.floor(u * 140), Math.floor(v * 140))
    const b = hash(Math.floor(u * 55) + 3, Math.floor(v * 55) + 7)
    const nx = (a - 0.5) * 0.5 + (b - 0.5) * 0.3
    const ny = (hash(Math.floor(u * 140) + 1, Math.floor(v * 140) + 2) - 0.5) * 0.5
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
    return [Math.round(128 + nx * 127), Math.round(128 + ny * 127), Math.round(nz * 255), 255]
  })
}

let brushed: ReturnType<typeof brushedMaps> | null = null
let leather: THREE.DataTexture | null = null
let croco: THREE.DataTexture | null = null
let textured: THREE.DataTexture | null = null

const cache = new Map<string, THREE.Material>()
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined
  if (!m) {
    m = make()
    m.dithering = true
    cache.set(key, m)
  }
  return m
}

export const X = {
  polished: (metal: Metal) =>
    cached(`pol-${metal}`, () => new THREE.MeshPhysicalMaterial({ color: METAL_COLOR[metal], metalness: 1, roughness: metal === 'titanium' ? 0.14 : 0.07 })),
  /** Satiné : UV « longueur » le long du brossage. */
  brushed: (metal: Metal, repeat = 0.08) =>
    cached(`bru-${metal}-${repeat}`, () => {
      brushed ??= brushedMaps()
      const a = brushed.aniso.clone()
      const n = brushed.normal.clone()
      a.repeat.set(repeat, repeat)
      n.repeat.set(repeat, repeat)
      return new THREE.MeshPhysicalMaterial({
        color: METAL_COLOR[metal],
        metalness: 1,
        roughness: metal === 'titanium' ? 0.34 : 0.26,
        anisotropy: 0.9,
        anisotropyMap: a,
        normalMap: n,
        normalScale: new THREE.Vector2(0.35, 0.35),
      })
    }),
  ceramic: (color: string) =>
    cached(`cer-${color}`, () => new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1 })),
  anodized: (color: string) => cached(`ano-${color}`, () => new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.38 })),
  /** Saphir : quasi invisible, seulement les reflets (traitement antireflet légèrement bleuté). */
  sapphire: () =>
    cached('sapphire', () => {
      const m = new THREE.MeshPhysicalMaterial({
        color: '#f4f7ff',
        metalness: 0,
        roughness: 0.02,
        transparent: true,
        opacity: 0.16,
        ior: 1.77,
        specularIntensity: 1,
        specularColor: new THREE.Color('#dce6ff'),
        envMapIntensity: 2.4,
        depthWrite: false,
      })
      return m
    }),
  lume: () => cached('lume', () => new THREE.MeshStandardMaterial({ color: '#e9efdd', roughness: 0.65, emissive: new THREE.Color('#a7e3a4'), emissiveIntensity: 0.08 })),
  dial: (d: ExteriorDef['dial']) =>
    cached(`dial-${d.color}-${d.finish}`, () => {
      const base = { color: new THREE.Color(d.color) }
      switch (d.finish) {
        case 'lacquer':
          // laque : couleur profonde sous une seule couche brillante (le vernis)
          return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0, roughness: 0.55, specularIntensity: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 })
        case 'matte':
          return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0, roughness: 0.78 })
        case 'opaline':
          return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.15, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#ffffff') })
        case 'textured':
          textured ??= texturedDialNormal()
          return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.2, roughness: 0.35, normalMap: textured, normalScale: new THREE.Vector2(0.9, 0.9), clearcoat: 0.6 })
        default:
          // soleillé : même carte d'anisotropie rayonnante que le cadran du mouvement
          return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.5, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.08 })
      }
    }),
  // encre posée sur une surface : décalage de profondeur pour ne jamais « se battre » avec elle ;
  // face avant seulement (vue de dos pendant la transition, l'impression ne doit pas transparaître)
  ink: (color: string) =>
    cached(`ink-${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.55, transparent: true, alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })),
  leather: (color: string, kind: 'leather' | 'alligator') =>
    cached(`lea-${color}-${kind}`, () => {
      const map = kind === 'alligator' ? (croco ??= leatherNormal(512, 9, 0.9, true)) : (leather ??= leatherNormal(512, 42, 0.3))
      const n = map.clone()
      n.repeat.set(kind === 'alligator' ? 0.06 : 0.12, kind === 'alligator' ? 0.12 : 0.12)
      return new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: kind === 'alligator' ? 0.42 : 0.6, normalMap: n, normalScale: new THREE.Vector2(0.6, 0.6), clearcoat: kind === 'alligator' ? 0.15 : 0.08, clearcoatRoughness: 0.25, sheen: 0.3, sheenColor: new THREE.Color(color).multiplyScalar(2) })
    }),
  thread: (color: string) => cached(`thr-${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.8 })),
  /** Plateau de vitrine en suède : mat, reflets de velours rasants, flaque de lumière au centre. */
  floor: () =>
    cached('floor', () => {
      const px = 512
      const cv = document.createElement('canvas')
      cv.width = cv.height = px
      const g = cv.getContext('2d')!
      // UV du disque de 900 mm : la flaque (≈ 260 mm) occupe le centre
      const grad = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px * 0.2)
      grad.addColorStop(0, '#3b3834')
      grad.addColorStop(0.5, '#232221')
      grad.addColorStop(1, '#0f0f11')
      g.fillStyle = '#0f0f11'
      g.fillRect(0, 0, px, px)
      g.fillStyle = grad
      g.fillRect(0, 0, px, px)
      const map = new THREE.CanvasTexture(cv)
      map.colorSpace = THREE.SRGBColorSpace
      return new THREE.MeshPhysicalMaterial({ map, metalness: 0, roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color('#6d655c'), sheenRoughness: 0.6 })
    }),
}
