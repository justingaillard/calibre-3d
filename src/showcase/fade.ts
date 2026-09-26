/**
 * Fondu d'un ensemble de maillages pendant la transition.
 *
 * Au repos, chaque maillage garde son matériau opaque : il est dessiné dans la passe
 * opaque, trié par la profondeur (vue de dos, rien ne « transparaît » à tort). Pendant
 * le fondu seulement, il prend un clone transparent. Pourquoi un clone plutôt que
 * `material.transparent = true` à la volée : three.js compile un matériau opaque avec
 * `#define OPAQUE` (alpha forcé à 1) ; changer le drapeau demanderait une recompilation
 * en pleine animation. Les clones sont précompilés à l'avance (`warmup`).
 */
import * as THREE from 'three'

interface Pair {
  solid: THREE.Material[]
  fade: THREE.Material[]
}

export class Fader {
  private readonly meshes: THREE.Mesh[] = []
  private readonly clones = new Map<THREE.Material, THREE.Material>()
  /** Clones utilisés par des maillages instanciés (programme différent à précompiler). */
  private readonly instanced = new Set<THREE.Material>()

  add(mesh: THREE.Mesh) {
    if (mesh.userData.fader) return
    const solid = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const fade = solid.map((m) => this.fadeOf(m))
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) for (const f of fade) this.instanced.add(f)
    mesh.userData.fader = { solid, fade } satisfies Pair
    mesh.userData.castsShadow ??= mesh.castShadow
    this.meshes.push(mesh)
  }

  private fadeOf(m: THREE.Material) {
    m.userData.baseOpacity ??= m.opacity
    // déjà transparent (verre, encre) : le même matériau suffit, seule son opacité varie
    if (m.transparent) return m
    let f = this.clones.get(m)
    if (!f) {
      f = m.clone()
      f.transparent = true
      f.depthWrite = false
      f.userData.baseOpacity = m.opacity
      this.clones.set(m, f)
    }
    return f
  }

  set(o: number) {
    const faded = o < 0.999
    for (const mesh of this.meshes) {
      mesh.visible = o > 0.01
      const { solid, fade } = mesh.userData.fader as Pair
      const mats = faded ? fade : solid
      for (const m of mats) if (m.transparent) m.opacity = (m.userData.baseOpacity as number) * o
      mesh.material = Array.isArray(mesh.material) ? mats : mats[0]
      mesh.castShadow = !!mesh.userData.castsShadow && o > 0.5
    }
  }

  /**
   * Objets à précompiler (un minuscule maillage par clone, instancié si besoin) :
   * la première ouverture ne marque pas d'à-coup.
   */
  warmup(): THREE.Object3D[] {
    const geo = new THREE.PlaneGeometry(1e-3, 1e-3)
    const out: THREE.Object3D[] = []
    for (const m of this.clones.values()) {
      const mesh = this.instanced.has(m) ? new THREE.InstancedMesh(geo, m, 1) : new THREE.Mesh(geo, m)
      mesh.frustumCulled = false
      out.push(mesh)
    }
    return out
  }

  dispose() {
    for (const m of this.clones.values()) m.dispose()
  }
}
