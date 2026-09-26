/**
 * Bibliothèque de matériaux PBR horlogers.
 * Couleurs métalliques = réflectance F0 mesurée (converties en sRGB).
 */
import * as THREE from 'three'
import { finishMaps } from './textures'

export type Quality = 'ultra' | 'high' | 'medium'

/** Rayon de référence (mm) des textures circulaires : UV = xy / (2R) + 0,5. */
export const CIRCULAR_UV_RADIUS = 6.5
/** Période de la tuile de côtes de Genève (mm) : 4 bandes de 2 mm. */
export const COTES_TILE_MM = 8
export const PERLAGE_TILE_MM = 4.4

function withTransform(t: THREE.Texture, repeat: number, rotation = 0) {
  const c = t.clone()
  c.repeat.set(repeat, repeat)
  c.rotation = rotation
  c.center.set(0, 0)
  c.needsUpdate = true
  return c
}

export interface MaterialSet {
  rhodiumCotes: THREE.MeshPhysicalMaterial
  rhodiumPerlage: THREE.MeshPhysicalMaterial
  rhodiumPolished: THREE.MeshPhysicalMaterial
  rhodiumMatte: THREE.MeshPhysicalMaterial
  giltCircular: THREE.MeshPhysicalMaterial
  giltPolished: THREE.MeshPhysicalMaterial
  brass: THREE.MeshPhysicalMaterial
  steelPolished: THREE.MeshPhysicalMaterial
  steelSatin: THREE.MeshPhysicalMaterial
  steelSnail: THREE.MeshPhysicalMaterial
  steelDark: THREE.MeshPhysicalMaterial
  bluedSteel: THREE.MeshPhysicalMaterial
  glucydur: THREE.MeshPhysicalMaterial
  nivarox: THREE.MeshPhysicalMaterial
  parachrom: THREE.MeshPhysicalMaterial
  ruby: THREE.MeshPhysicalMaterial
  rotor: THREE.MeshPhysicalMaterial
  engravingGold: THREE.MeshPhysicalMaterial
  dialSunburst: THREE.MeshPhysicalMaterial
  ink: THREE.MeshPhysicalMaterial
  handPolished: THREE.MeshPhysicalMaterial
  gold: THREE.MeshPhysicalMaterial
  /** Électronique (Spring Drive, quartz) : cuivre des bobines, puce, circuit, aimants. */
  copper: THREE.MeshPhysicalMaterial
  chip: THREE.MeshPhysicalMaterial
  circuit: THREE.MeshPhysicalMaterial
  magnet: THREE.MeshPhysicalMaterial
  /** Silicium (spiral Spiromax / Si14) : gris violacé à reflets d'interférence. */
  silicon: THREE.MeshPhysicalMaterial
}

/** Un jeu par palier : la vitrine et le visualiseur partagent les mêmes matériaux. */
const sets = new Map<Quality, MaterialSet>()

export function getMaterials(quality: Quality): MaterialSet {
  const hit = sets.get(quality)
  if (hit) return hit
  const size = quality === 'medium' ? 512 : 1024
  const f = finishMaps(size)

  const cotesA = withTransform(f.cotes.aniso, 1 / COTES_TILE_MM, 0.52)
  const cotesN = withTransform(f.cotes.normal, 1 / COTES_TILE_MM, 0.52)
  const perlA = withTransform(f.perlage.aniso, 1 / PERLAGE_TILE_MM)
  const perlN = withTransform(f.perlage.normal, 1 / PERLAGE_TILE_MM)

  const RHODIUM = new THREE.Color('#d4d7db')
  const GILT = new THREE.Color('#f0cf8e')
  const STEEL = new THREE.Color('#c9ccd0')

  const m = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ metalness: 1, ...p })

  const set: MaterialSet = {
    rhodiumCotes: m({
      color: RHODIUM,
      roughness: 0.3,
      anisotropy: 0.9,
      anisotropyMap: cotesA,
      normalMap: cotesN,
      normalScale: new THREE.Vector2(0.9, 0.9),
    }),
    rhodiumPerlage: m({
      color: RHODIUM.clone().multiplyScalar(0.88),
      roughness: 0.46,
      anisotropy: 0.3,
      anisotropyMap: perlA,
      normalMap: perlN,
      normalScale: new THREE.Vector2(0.25, 0.25),
    }),
    rhodiumPolished: m({ color: RHODIUM, roughness: 0.07 }),
    rhodiumMatte: m({ color: RHODIUM.clone().multiplyScalar(0.92), roughness: 0.42 }),
    giltCircular: m({
      color: GILT,
      roughness: 0.26,
      anisotropy: 0.75,
      anisotropyMap: f.circular.aniso,
    }),
    giltPolished: m({ color: GILT, roughness: 0.1 }),
    brass: m({ color: new THREE.Color('#dcb56f'), roughness: 0.38 }),
    steelPolished: m({ color: STEEL, roughness: 0.09 }),
    // acier des pièces d'échappement : poli moins « miroir », lisible face à l'objectif
    steelSatin: m({ color: STEEL.clone().multiplyScalar(1.02), roughness: 0.24 }),
    steelSnail: m({
      color: STEEL.clone().multiplyScalar(0.96),
      roughness: 0.22,
      anisotropy: 0.9,
      anisotropyMap: f.snail.aniso,
      normalMap: f.snail.normal,
      normalScale: new THREE.Vector2(0.5, 0.5),
    }),
    steelDark: m({ color: new THREE.Color('#8e939a'), roughness: 0.3 }),
    // acier bleui : couche d'oxyde de ~300 nm → interférences (même physique que la réalité)
    bluedSteel: m({
      color: new THREE.Color('#27358a'),
      roughness: 0.1,
      iridescence: 1,
      iridescenceIOR: 2.2,
      iridescenceThicknessRange: [0, 140],
    }),
    glucydur: m({ color: new THREE.Color('#e2bf96'), roughness: 0.22 }),
    nivarox: m({ color: new THREE.Color('#c4c9d2'), roughness: 0.18 }),
    parachrom: m({
      color: new THREE.Color('#5a78c8'),
      roughness: 0.15,
      iridescence: 1,
      iridescenceIOR: 2.0,
      iridescenceThicknessRange: [300, 340],
    }),
    // rubis : pas de passe de transmission (qui re-rendrait toute la scène) ; un
    // diélectrique rouge profond très brillant + légère diffusion interne suffit à
    // l'échelle d'une pierre de 1 mm.
    ruby: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#8e0a22'),
      metalness: 0,
      roughness: 0.04,
      ior: 1.77,
      specularIntensity: 1,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      sheen: 0.6,
      sheenColor: new THREE.Color('#ff3b5c'),
      sheenRoughness: 0.35,
      emissive: new THREE.Color('#6a0014'),
    }),
    rotor: m({
      color: RHODIUM,
      roughness: 0.28,
      anisotropy: 0.9,
      anisotropyMap: f.circular.aniso,
    }),
    engravingGold: m({ color: new THREE.Color('#e8c270'), roughness: 0.35, transparent: false, alphaTest: 0.5 }),
    // cadran argenté : base diffuse claire + brossage rayonnant sous un vernis
    dialSunburst: m({
      color: new THREE.Color('#e4e6ea'),
      metalness: 0.45,
      roughness: 0.3,
      anisotropy: 0.95,
      anisotropyMap: f.sunburst.aniso,
      clearcoat: 0.7,
      clearcoatRoughness: 0.08,
    }),
    ink: new THREE.MeshPhysicalMaterial({ color: '#15171a', roughness: 0.55, metalness: 0, transparent: true, alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
    handPolished: m({ color: new THREE.Color('#eceef2'), roughness: 0.12 }),
    gold: m({ color: new THREE.Color('#f5cf7d'), roughness: 0.12 }),
    copper: m({ color: new THREE.Color('#d98a55'), roughness: 0.32 }),
    chip: new THREE.MeshPhysicalMaterial({ color: '#111214', metalness: 0, roughness: 0.4, clearcoat: 0.4 }),
    circuit: new THREE.MeshPhysicalMaterial({ color: '#c89a3c', metalness: 0.2, roughness: 0.45, clearcoat: 0.6 }),
    magnet: m({ color: new THREE.Color('#4a4d52'), roughness: 0.38 }),
    silicon: new THREE.MeshPhysicalMaterial({ color: '#5d5873', metalness: 0.3, roughness: 0.18, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [200, 320] }),
  }
  for (const mat of Object.values(set)) (mat as THREE.Material).dithering = true
  sets.set(quality, set)
  return set
}
