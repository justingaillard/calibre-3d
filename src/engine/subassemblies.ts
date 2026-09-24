import type { Subassembly } from './types'

/** Sous-ensembles fonctionnels : ordre d'affichage, nom et couleur du code couleur. */
export const SUBASSEMBLIES: { id: Subassembly; fr: string; short: string; color: string }[] = [
  { id: 'energie', fr: 'Énergie (barillet)', short: 'Énergie', color: '#e8a33d' },
  { id: 'finissage', fr: 'Rouage de finissage', short: 'Rouage', color: '#e7cf62' },
  { id: 'echappement', fr: 'Échappement', short: 'Échappement', color: '#4fb8e0' },
  { id: 'regulation', fr: 'Régulation (balancier-spiral)', short: 'Régulation', color: '#4fd1a5' },
  { id: 'minuterie', fr: 'Minuterie', short: 'Minuterie', color: '#e27b9a' },
  { id: 'affichage', fr: 'Affichage (cadran, aiguilles)', short: 'Affichage', color: '#d9dee6' },
  { id: 'remontage', fr: 'Remontage et mise à l’heure', short: 'Remontage', color: '#d98452' },
  { id: 'automatique', fr: 'Remontage automatique', short: 'Automatique', color: '#a98cf0' },
  { id: 'bati', fr: 'Ponts et vis', short: 'Ponts', color: '#9aa1aa' },
]

export const SUB_COLOR = Object.fromEntries(SUBASSEMBLIES.map((s) => [s.id, s.color])) as Record<Subassembly, string>
export const SUB_NAME = Object.fromEntries(SUBASSEMBLIES.map((s) => [s.id, s.short])) as Record<Subassembly, string>
