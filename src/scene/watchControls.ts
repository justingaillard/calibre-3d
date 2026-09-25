/**
 * Contrôles « montre en main » : on fait tourner la MONTRE (pas la caméra),
 * comme quand on incline une vraie montre sous une lampe. Les reflets balaient
 * les surfaces polies et la gravité agit sur le rotor.
 *
 *  - glisser (1 doigt / clic gauche) : rotation avec inertie
 *  - pincer / molette : zoom
 *  - 2 doigts / clic droit / Maj+glisser : déplacement
 */
import * as THREE from 'three'

export class WatchControls {
  readonly quat = new THREE.Quaternion()
  private readonly target = new THREE.Quaternion()
  private animating = false
  private vel = new THREE.Vector2()
  dist = 90
  distTarget = 90
  pan = new THREE.Vector2()
  panTarget = new THREE.Vector2()
  /** Point du mouvement à garder au centre (repère monde), ou null. */
  focusWorld: THREE.Vector3 | null = null
  /** L'utilisateur a déplacé le cadrage à la main : on ne recentre plus automatiquement. */
  userPanned = false
  interacting = false
  private pointers = new Map<number, { x: number; y: number; button: number; shift: boolean }>()
  private lastPinch = 0
  private lastMid = new THREE.Vector2()
  private readonly el: HTMLElement
  minDist = 12
  maxDist = 260
  onUserInput: () => void = () => {}
  /** Toucher bref sans déplacement (sélection d'une pièce). */
  onTap: (clientX: number, clientY: number) => void = () => {}
  private downAt = { x: 0, y: 0, t: 0, moved: 0 }

  constructor(el: HTMLElement) {
    this.el = el
  }

  /** Branche les écouteurs (à appeler dans un effet, avec `dispose` au nettoyage). */
  attach() {
    const el = this.el
    el.style.touchAction = 'none'
    el.addEventListener('pointerdown', this.down)
    el.addEventListener('pointermove', this.move)
    el.addEventListener('pointerup', this.up)
    el.addEventListener('pointercancel', this.up)
    el.addEventListener('wheel', this.wheel, { passive: false })
    el.addEventListener('contextmenu', this.ctx)
  }

  dispose() {
    this.pointers.clear()
    this.interacting = false
    const el = this.el
    el.removeEventListener('pointerdown', this.down)
    el.removeEventListener('pointermove', this.move)
    el.removeEventListener('pointerup', this.up)
    el.removeEventListener('pointercancel', this.up)
    el.removeEventListener('wheel', this.wheel)
    el.removeEventListener('contextmenu', this.ctx)
  }

  /** Oriente la montre en douceur vers une orientation cible. */
  animateTo(q: THREE.Quaternion) {
    this.target.copy(q)
    this.animating = true
    this.vel.set(0, 0)
  }

  private ctx = (e: Event) => e.preventDefault()

  private down = (e: PointerEvent) => {
    this.el.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey })
    if (this.pointers.size === 1) this.downAt = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }
    else this.downAt.moved = Infinity
    this.interacting = true
    this.animating = false
    this.vel.set(0, 0)
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      this.lastPinch = Math.hypot(a.x - b.x, a.y - b.y)
      this.lastMid.set((a.x + b.x) / 2, (a.y + b.y) / 2)
    }
    this.onUserInput()
  }

  private move = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    this.downAt.moved += Math.abs(dx) + Math.abs(dy)
    p.x = e.clientX
    p.y = e.clientY
    const h = this.el.clientHeight || 1
    const worldPerPx = (2 * this.dist * Math.tan(THREE.MathUtils.degToRad(14))) / h
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (this.lastPinch > 0) this.distTarget = THREE.MathUtils.clamp(this.distTarget * (this.lastPinch / d), this.minDist, this.maxDist)
      this.lastPinch = d
      const mid = new THREE.Vector2((a.x + b.x) / 2, (a.y + b.y) / 2)
      this.panTarget.x -= (mid.x - this.lastMid.x) * worldPerPx
      this.panTarget.y += (mid.y - this.lastMid.y) * worldPerPx
      this.lastMid.copy(mid)
      this.focusWorld = null
      this.userPanned = true
      return
    }
    if (p.button === 2 || p.shift) {
      this.panTarget.x -= dx * worldPerPx
      this.panTarget.y += dy * worldPerPx
      this.focusWorld = null
      this.userPanned = true
      return
    }
    const k = 0.0065
    this.rotateBy(dx * k, dy * k)
    this.vel.set(dx * k, dy * k)
  }

  private up = (e: PointerEvent) => {
    const was = this.pointers.has(e.pointerId)
    this.pointers.delete(e.pointerId)
    if (was && this.pointers.size === 0 && this.downAt.moved < 6 && performance.now() - this.downAt.t < 450) {
      this.vel.set(0, 0)
      this.onTap(e.clientX, e.clientY)
    }
    if (this.pointers.size < 2) this.lastPinch = 0
    if (this.pointers.size === 0) this.interacting = false
  }

  private wheel = (e: WheelEvent) => {
    e.preventDefault()
    this.distTarget = THREE.MathUtils.clamp(this.distTarget * Math.exp(e.deltaY * 0.0012), this.minDist, this.maxDist)
    this.onUserInput()
  }

  private rotateBy(ax: number, ay: number) {
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ax)
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ay)
    this.quat.premultiply(qy).premultiply(qx).normalize()
  }

  update(dt: number) {
    if (this.animating) {
      const k = 1 - Math.exp(-dt * 5)
      this.quat.slerp(this.target, k)
      if (this.quat.angleTo(this.target) < 0.001) this.animating = false
    } else if (!this.interacting && this.vel.lengthSq() > 1e-8) {
      this.rotateBy(this.vel.x, this.vel.y)
      this.vel.multiplyScalar(Math.exp(-dt * 4.5))
    }
    const kz = 1 - Math.exp(-dt * 8)
    this.dist += (this.distTarget - this.dist) * kz
    if (this.focusWorld) this.panTarget.set(this.focusWorld.x, this.focusWorld.y)
    this.pan.lerp(this.panTarget, kz)
  }
}

/** Orientations prédéfinies (montre vue de trois-quarts, légèrement inclinée). */
export function presetQuat(side: 'bridges' | 'dial', tilt = 0.32, turn = 0.18) {
  const q = new THREE.Quaternion()
  const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (side === 'bridges' ? Math.PI : 0) + turn)
  const pitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -tilt)
  return q.multiply(pitch).multiply(yaw)
}
