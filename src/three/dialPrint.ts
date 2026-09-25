/**
 * Impressions de cadran générées sur canevas (masques alpha) : minuterie, chemin de
 * fer, chiffres, compteurs, inscriptions. Partagées par l'habillage de la vitrine
 * et par le cadran du mouvement dans le visualiseur.
 */
import * as THREE from 'three'
import type { ExteriorDef } from '../engine/types'
import type { Pt } from './geometry/shapes'

const TAU = Math.PI * 2

export function subdialSpot(at: 3 | 6 | 9, r: number): Pt {
  const k = r * 0.46
  return at === 3 ? [k, 0] : at === 9 ? [-k, 0] : [0, -k]
}

export function makeCanvas(px: number) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = px
  return [cv, cv.getContext('2d')!] as const
}

export function fontsReady(t: THREE.Texture, draw: () => void) {
  if (typeof document !== 'undefined' && document.fonts)
    document.fonts.ready.then(() => {
      draw()
      t.needsUpdate = true
    })
}

const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']

/** Impression du cadran (masque alpha) : minuterie, chiffres, inscriptions. */
export function dialPrint(d: ExteriorDef['dial'], radius: number, round: boolean, W: number, H: number, px = 2048) {
  const [cv, g] = makeCanvas(px)
  const k = px / (2 * radius)
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, px, px)
    g.translate(px / 2, px / 2)
    g.fillStyle = '#fff'
    g.strokeStyle = '#fff'
    // point du bord de la minuterie dans la direction a (cercle ou rectangle)
    const edge = (a: number, inset: number) => {
      if (round) return (radius - inset) * k
      const hw = W / 2 - 2.1 - inset
      const hh = H / 2 - 2.3 - inset
      const c = Math.abs(Math.cos(a))
      const s = Math.abs(Math.sin(a))
      return Math.min(hw / (c || 1e-6), hh / (s || 1e-6)) * k
    }
    for (let i = 0; i < 60; i++) {
      const a = Math.PI / 2 - (i / 60) * TAU
      const five = i % 5 === 0
      const r0 = edge(a, d.railway ? 1.2 : 0.35)
      const len = (five ? 0.9 : 0.5) * k
      g.save()
      g.rotate(-a + Math.PI / 2)
      const w = (five ? 0.16 : 0.08) * k
      if (!(d.indices === 'diver' && five)) g.fillRect(-w / 2, -r0, w, d.railway ? 0.55 * k : len)
      g.restore()
    }
    if (d.railway) {
      g.lineWidth = 0.05 * k
      for (const inset of [1.2, 0.65]) {
        g.beginPath()
        for (let i = 0; i <= 240; i++) {
          const a = (i / 240) * TAU
          const r = edge(a, inset)
          const x = r * Math.cos(a)
          const y = -r * Math.sin(a)
          if (i === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        g.stroke()
      }
    }
    if (d.indices === 'roman' || d.indices === 'arabic') {
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      for (let h = 0; h < 12; h++) {
        const a = Math.PI / 2 - (h * TAU) / 12
        const r = edge(a, d.railway ? 3.4 : 2.6)
        const size = (round ? 2.3 : 2.7) * k
        g.save()
        g.translate(r * Math.cos(a), -r * Math.sin(a))
        // chiffres romains rayonnants (la base tournée vers le centre)
        if (d.indices === 'roman') g.rotate(-a + Math.PI / 2)
        g.font = `${d.indices === 'roman' ? 500 : 400} ${size}px "Cormorant Garamond", Georgia, serif`
        g.scale(d.indices === 'roman' ? 0.72 : 1, 1)
        g.fillText(d.indices === 'roman' ? ROMAN[h] : String(h === 0 ? 12 : h), 0, 0)
        g.restore()
      }
    }
    // compteurs : graduations
    for (const sd of d.subdials ?? []) {
      const p = subdialSpot(sd.at, radius)
      const rs = radius * 0.26
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU
        const five = i % 5 === 0
        g.save()
        g.translate(p[0] * k, -p[1] * k)
        g.rotate(a)
        g.fillRect(-0.03 * k, -rs * k, 0.06 * k, (five ? 0.55 : 0.3) * k)
        g.restore()
      }
    }
    // réserve de marche : arc gradué
    if (d.powerReserve) {
      const cx = -radius * 0.42 * k
      const cy = radius * 0.2 * k
      g.lineWidth = 0.06 * k
      g.beginPath()
      g.arc(cx, cy, 3.6 * k, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9)
      g.stroke()
      g.font = `500 ${0.9 * k}px "Inter", sans-serif`
      g.textAlign = 'center'
      g.fillText('0', cx + 3.9 * k * Math.cos(-Math.PI / 2 - 0.95), cy + 3.9 * k * Math.sin(-Math.PI / 2 - 0.95))
      g.fillText('72', cx + 4.2 * k * Math.cos(-Math.PI / 2 + 0.95), cy + 4.2 * k * Math.sin(-Math.PI / 2 + 0.95))
    }
    // inscriptions génériques
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const lines = d.text ?? []
    lines.forEach((t, i) => {
      g.font = `${i === 0 ? 600 : 400} ${(i === 0 ? 0.95 : 0.7) * k}px "Inter", Helvetica, sans-serif`
      g.fillText(t, 0, (radius * 0.42 + i * 1.3) * k)
    })
  }
  draw()
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 8
  fontsReady(t, draw)
  return t
}
