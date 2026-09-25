import { useEffect, useRef } from 'react'
import { useViewer } from '../store'
import { vitrine } from '../watches'

const LIBRARIES: [string, string, string][] = [
  ['three.js', 'auteurs de three.js', 'MIT'],
  ['React', 'Meta Platforms', 'MIT'],
  ['React Three Fiber, Drei, React Postprocessing', 'Poimandres', 'MIT'],
  ['postprocessing', 'Raoul van Rüschen', 'Zlib'],
  ['N8AO (occlusion ambiante)', 'N8python', 'ISC'],
  ['Zustand', 'Poimandres', 'MIT'],
  ['Clipper (opérations sur les contours), portage JavaScript', 'Angus Johnson, Timo', 'Boost Software License 1.0'],
  ['Tailwind CSS', 'Tailwind Labs', 'MIT'],
  ['Vite', 'Evan You et contributeurs', 'MIT'],
]

/** Écran des crédits : modèles importés (obligatoire pour les licences CC BY), marques, logiciels. */
export function Credits() {
  const close = () => useViewer.getState().set({ credits: false })
  const models = vitrine.filter((e) => e.exterior.glb)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div className="fade-in absolute inset-0 z-30 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-6" onClick={close}>
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="credits-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-[#111114]/95 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none sm:max-w-[640px] sm:rounded-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="credits-title" className="font-serif text-3xl text-[#f5f0e8]">
            Crédits
          </h2>
          <button onClick={close} aria-label="Fermer" className="-mr-1 -mt-1 rounded-full p-2 text-mute transition hover:bg-white/8 hover:text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <Block title="Modèles 3D">
          {models.length ? (
            <ul className="space-y-2">
              {models.map((e) => {
                const c = e.exterior.glb!.credits
                return (
                  <li key={e.id}>
                    <span className="text-[#ece8e1]">{[e.model.brand, e.model.name].filter(Boolean).join(' ')}</span> — modèle de{' '}
                    <a href={c.source} target="_blank" rel="noreferrer" className="text-gold-soft underline-offset-2 hover:underline">
                      {c.author}
                    </a>
                    , licence {c.license}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p>
              Aucun modèle importé pour l’instant. Toutes les montres (boîtes, cadrans, bracelets) et tous les mouvements sont générés par le code, pièce par pièce, sans logo ni
              reproduction d’un design existant : seules les familles de montres sont évoquées.
            </p>
          )}
        </Block>

        <Block title="Marques et calibres">
          <p>
            Les noms de marques, de modèles et de calibres sont cités à titre descriptif et pédagogique ; Calibre n’est affilié à aucune de ces maisons. Les caractéristiques
            viennent des données publiques des fabricants. Les valeurs non publiées sont des reconstitutions plausibles qui respectent les rapports réels : elles sont signalées
            dans chaque fiche.
          </p>
        </Block>

        <Block title="Logiciels libres">
          <ul className="space-y-1">
            {LIBRARIES.map(([name, author, license]) => (
              <li key={name} className="flex justify-between gap-4">
                <span>
                  <span className="text-[#ece8e1]">{name}</span> <span className="text-mute">— {author}</span>
                </span>
                <span className="shrink-0 text-mute">{license}</span>
              </li>
            ))}
          </ul>
        </Block>

        <Block title="Polices">
          <p>Cormorant Garamond (Christian Thalmann) et Inter (Rasmus Andersson), sous SIL Open Font License 1.1, servies par Google Fonts.</p>
        </Block>
      </div>
    </div>
  )
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 border-t border-line pt-4 text-[13px] leading-relaxed text-[#cfcac2]">
      <h3 className="mb-2 font-serif text-[15px] uppercase tracking-[0.22em] text-gold-soft">{title}</h3>
      {children}
    </section>
  )
}
