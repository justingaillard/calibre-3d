import { type Subassembly, type WatchDefinition, withBalance } from './types'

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

/**
 * Sous-ensembles réellement présents dans un mouvement, avec des libellés adaptés à son organe
 * réglant (une montre à quartz n'a ni barillet, ni échappement, ni balancier).
 */
export function subassembliesOf(def: WatchDefinition): { id: Subassembly; fr: string; short: string; color: string }[] {
  const present = new Set<Subassembly>(['bati', 'affichage', 'remontage'])
  for (const a of def.arbors) present.add(a.subassembly)
  const r = def.regulator
  if (withBalance(r)) present.add('echappement').add('regulation')
  else present.add('regulation')
  if (r.type === 'quartz') present.add('energie')
  const fr: Partial<Record<Subassembly, string>> =
    r.type === 'quartz'
      ? { energie: 'Énergie (pile)', regulation: 'Régulation (quartz, circuit, moteur)', remontage: 'Mise à l’heure' }
      : r.type === 'spring-drive'
        ? { regulation: 'Régulation (roue glissante, bobines, quartz)' }
        : {}
  return SUBASSEMBLIES.filter((s) => present.has(s.id)).map((s) => ({ ...s, fr: fr[s.id] ?? s.fr }))
}
