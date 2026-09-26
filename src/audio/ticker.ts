/**
 * Son synthétisé du mouvement (Web Audio, aucun fichier).
 *
 * Un « tic » réel est fait de trois chocs en ~7 ms : le dégagement (cheville
 * contre la fourchette), l'impulsion, puis la chute de la dent sur la palette
 * (le plus fort). Au ralenti, on les entend séparés — exactement ce que mesure
 * un chronocomparateur.
 */
import type { BeatEvent } from '../engine/escapement/swissLever'

type Kind = BeatEvent['kind'] | 'ratchet'

export class Ticker {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private buffers = new Map<string, AudioBuffer>()
  enabled = true

  /** À appeler dans un geste utilisateur (politique d'autoplay). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx({ latencyHint: 'interactive' })
    this.ctx = ctx
    const master = ctx.createGain()
    master.gain.value = 0.9
    // petite résonance de boîte
    const body = ctx.createBiquadFilter()
    body.type = 'peaking'
    body.frequency.value = 2400
    body.Q.value = 1.4
    body.gain.value = 5
    master.connect(body).connect(ctx.destination)
    this.master = master
    const make = (name: string, parts: { f: number; a: number; tau: number }[], noise: number, len = 0.012) => {
      const sr = ctx.sampleRate
      const n = Math.round(sr * len)
      const b = ctx.createBuffer(1, n, sr)
      const d = b.getChannelData(0)
      let seed = 12345 + name.length * 77
      for (let i = 0; i < n; i++) {
        const t = i / sr
        let v = 0
        for (const p of parts) v += p.a * Math.sin(2 * Math.PI * p.f * t) * Math.exp(-t / p.tau)
        seed = (seed * 16807) % 2147483647
        v += noise * ((seed / 2147483647) * 2 - 1) * Math.exp(-t / 0.00035)
        d[i] = v
      }
      this.buffers.set(name, b)
    }
    for (const [pallet, k] of [
      ['entry', 1],
      ['exit', 0.93],
    ] as const) {
      make(`drop-${pallet}`, [
        { f: 3150 * k, a: 0.5, tau: 0.0011 },
        { f: 5900 * k, a: 0.35, tau: 0.0007 },
        { f: 9100 * k, a: 0.2, tau: 0.0004 },
        { f: 1850, a: 0.18, tau: 0.0028 },
      ], 0.55)
      make(`unlock-${pallet}`, [
        { f: 6800 * k, a: 0.12, tau: 0.0004 },
        { f: 4200 * k, a: 0.08, tau: 0.0006 },
      ], 0.12, 0.004)
      make(`impulse-${pallet}`, [
        { f: 4700 * k, a: 0.16, tau: 0.0006 },
        { f: 2600 * k, a: 0.1, tau: 0.0012 },
      ], 0.22, 0.006)
    }
    // quartz : « tic » sec et discret du rotor du moteur et de la trotteuse
    make('step-entry', [
      { f: 1650, a: 0.32, tau: 0.0016 },
      { f: 3300, a: 0.2, tau: 0.0009 },
      { f: 620, a: 0.12, tau: 0.004 },
    ], 0.3, 0.016)
    make('ratchet', [
      { f: 2300, a: 0.45, tau: 0.0018 },
      { f: 4400, a: 0.3, tau: 0.0009 },
      { f: 900, a: 0.15, tau: 0.004 },
    ], 0.6, 0.02)
  }

  /**
   * Joue une liste d'événements décalés (s, temps réel) à partir de maintenant.
   * `speed` atténue le son en accéléré, où les chocs se fondent en bourdonnement.
   */
  play(events: { kind: Kind; pallet?: 'entry' | 'exit'; delay: number }[], speed: number) {
    const ctx = this.ctx
    if (!ctx || !this.master || !this.enabled || ctx.state !== 'running') return
    const base = ctx.currentTime + 0.035
    const fade = speed > 3 ? Math.min(1, 1.8 / Math.sqrt(speed)) : 1
    let played = 0
    for (const e of events) {
      if (played > 48) break
      const name = e.kind === 'ratchet' ? 'ratchet' : `${e.kind}-${e.pallet ?? 'entry'}`
      const buf = this.buffers.get(name)
      if (!buf) continue
      if (speed > 6 && e.kind !== 'drop' && e.kind !== 'ratchet' && e.kind !== 'step') continue
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = 0.97 + Math.random() * 0.06
      const g = ctx.createGain()
      g.gain.value = (e.kind === 'ratchet' ? 0.6 : 0.85) * fade
      src.connect(g).connect(this.master)
      src.start(base + Math.max(0, e.delay))
      played++
    }
  }
}

export const ticker = new Ticker()
