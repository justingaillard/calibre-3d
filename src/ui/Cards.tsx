import { useMemo } from 'react'
import { useViewer } from '../store'
import { partSheet } from '../engine/flow'
import { SUB_COLOR, SUB_NAME } from '../engine/subassemblies'
import { TOUR_BASE } from './tour'
import { useTour } from './useTour'

/** Emplacement commun des cartes : à gauche sur grand écran, tiroir bas sur mobile. */
const cardClass =
  'absolute z-10 overflow-y-auto rounded-2xl border border-line bg-panel p-4 shadow-2xl shadow-black/50 backdrop-blur-xl ' +
  'inset-x-2 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+196px)] max-h-[38vh] sm:bottom-[168px] ' +
  'lg:inset-x-auto lg:bottom-auto lg:left-5 lg:top-24 lg:max-h-[calc(100%-260px)] lg:w-[330px]'

function useNameOf() {
  const movement = useViewer((s) => s.movement)
  return (id: string) => movement?.model.parts.get(id)?.info.fr ?? id
}

function Close({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Fermer" className="-mr-1 -mt-1 rounded-full p-1.5 text-mute transition hover:bg-white/8 hover:text-white">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  )
}

/** Fiche de la pièce sélectionnée. */
export function PartCard() {
  const selected = useViewer((s) => s.selected)
  const movement = useViewer((s) => s.movement)
  const tour = useViewer((s) => s.tour)
  const set = useViewer((s) => s.set)
  const nameOf = useNameOf()
  const sheet = useMemo(() => {
    if (!selected || !movement) return null
    const p = movement.model.parts.get(selected)
    if (!p) return null
    return partSheet(movement.cm, movement.model.flow, selected, p.info, p.subassembly)
  }, [selected, movement])
  if (!sheet || tour !== null) return null
  const color = SUB_COLOR[sheet.subassembly]
  const chain = movement?.model.chains.find((c) => c.path.includes(sheet.id))
  const teeth = sheet.teeth
    .map((t) => `${t.label} ${t.count} ${t.label.startsWith('Pignon') ? 'ailes' : 'dents'}${t.module ? ` (m ${t.module.toFixed(3).replace('.', ',')})` : ''}`)
    .join(' · ')
  const Chip = ({ id }: { id: string }) => (
    <button onClick={() => set({ selected: id })} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-[#e6e1d8] transition hover:border-gold/50 hover:text-white">
      {nameOf(id)}
    </button>
  )
  return (
    <div className={cardClass}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[10.5px] uppercase tracking-[0.18em]" style={{ color }}>
            <span className="h-2 w-2 rounded-full" style={{ background: color }} />
            {SUB_NAME[sheet.subassembly]}
          </div>
          <h2 className="mt-1 font-serif text-2xl leading-tight text-[#f5f0e8]">{sheet.info.fr}</h2>
          {sheet.info.tech && <div className="text-xs italic text-mute">{sheet.info.tech}</div>}
        </div>
        <Close onClick={() => set({ selected: null })} />
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-[#d6d1c8]">{sheet.info.role}</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
        {sheet.speed && (
          <>
            <dt className="text-mute">Vitesse</dt>
            <dd className="text-right text-[#ece8e1]">{sheet.speed}</dd>
          </>
        )}
        {teeth && (
          <>
            <dt className="text-mute">Denture</dt>
            <dd className="text-right text-[#ece8e1]">{teeth}</dd>
          </>
        )}
        {sheet.info.material && (
          <>
            <dt className="text-mute">Matériau</dt>
            <dd className="text-right text-[#ece8e1]">{sheet.info.material}</dd>
          </>
        )}
      </dl>
      {(sheet.drivenBy.length > 0 || sheet.drives.length > 0) && (
        <div className="mt-3 space-y-1.5 text-xs">
          {sheet.drivenBy.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-mute">Entraînée par</span>
              {sheet.drivenBy.map((id) => (
                <Chip key={id} id={id} />
              ))}
            </div>
          )}
          {sheet.drives.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-mute">Entraîne</span>
              {sheet.drives.map((id) => (
                <Chip key={id} id={id} />
              ))}
            </div>
          )}
        </div>
      )}
      {sheet.info.approximate && <p className="mt-3 rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] text-mute">Reconstitution : {sheet.info.approximate}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => set({ selected: null, isolate: sheet.subassembly })} className="rounded-lg border border-line py-1.5 text-xs text-[#d9d4cb] transition hover:border-gold/40 hover:text-white">
          Isoler le sous-ensemble
        </button>
        <button
          disabled={!chain}
          onClick={() => chain && set({ selected: null, flow: true, flowHighlight: chain.id })}
          className="rounded-lg border border-line py-1.5 text-xs text-[#d9d4cb] transition hover:border-gold/40 hover:text-white disabled:opacity-40"
        >
          Voir la transmission
        </button>
      </div>
    </div>
  )
}

/** Légende de la chaîne de transmission. */
export function FlowLegend() {
  const flow = useViewer((s) => s.flow)
  const selected = useViewer((s) => s.selected)
  const tour = useViewer((s) => s.tour)
  const highlight = useViewer((s) => s.flowHighlight)
  const movement = useViewer((s) => s.movement)
  const set = useViewer((s) => s.set)
  const nameOf = useNameOf()
  if (!flow || selected || tour !== null || !movement) return null
  const subOf = (id: string) => movement.model.parts.get(id)?.subassembly ?? 'finissage'
  return (
    <div className={cardClass}>
      <div className="flex items-start justify-between">
        <h2 className="font-serif text-xl text-[#f5f0e8]">Chaîne de transmission</h2>
        <Close onClick={() => set({ flow: false, flowHighlight: null })} />
      </div>
      <p className="mt-1 text-xs text-mute">Les flèches suivent l’énergie. Couleur = sous-ensemble. Touchez une chaîne pour l’isoler.</p>
      <div className="mt-3 space-y-2">
        {movement.model.chains.map((c) => {
          const on = highlight === c.id
          return (
            <button
              key={c.id}
              onClick={() => set({ flowHighlight: on ? null : c.id })}
              className={`block w-full rounded-xl border p-2.5 text-left transition ${on ? 'border-gold/50 bg-gold/10' : 'border-line hover:border-white/20'}`}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-[13px] text-[#f0ebe3]">{c.title}</span>
                <span className="text-[11px] text-mute">{c.subtitle}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1 text-[11px]">
                {c.path.map((id, i) => (
                  <span key={id} className="flex items-center gap-1">
                    {i > 0 && <span className="text-mute">→</span>}
                    <span className="inline-flex items-center gap-1 text-[#ddd8cf]">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: SUB_COLOR[subOf(id)] }} />
                      {nameOf(id)}
                    </span>
                  </span>
                ))}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Carte de la visite guidée. */
export function TourCard() {
  const tour = useViewer((s) => s.tour)
  const set = useViewer((s) => s.set)
  const TOUR = useTour()
  if (tour === null || !TOUR[tour]) return null
  const step = TOUR[tour]
  const go = (i: number) => set({ ...TOUR_BASE, ...TOUR[i].patch, tour: i, viewCount: useViewer.getState().viewCount + 1 })
  return (
    <div className={cardClass}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[10.5px] uppercase tracking-[0.18em] text-gold">
            Visite guidée · {tour + 1} / {TOUR.length}
          </div>
          <h2 className="mt-1 font-serif text-2xl leading-tight text-[#f5f0e8]">{step.title}</h2>
        </div>
        <Close onClick={() => set({ ...TOUR_BASE, tour: null, viewCount: useViewer.getState().viewCount + 1 })} />
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-[#d6d1c8]">{step.text}</p>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex flex-1 gap-1">
          {TOUR.map((_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= tour ? 'bg-gold' : 'bg-white/12'}`} />
          ))}
        </div>
        <button disabled={tour === 0} onClick={() => go(tour - 1)} className="rounded-lg border border-line px-3 py-1.5 text-xs text-[#d9d4cb] transition hover:text-white disabled:opacity-35">
          Précédent
        </button>
        {tour < TOUR.length - 1 ? (
          <button onClick={() => go(tour + 1)} className="rounded-lg bg-gold px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-gold-soft">
            Suivant
          </button>
        ) : (
          <button onClick={() => set({ ...TOUR_BASE, tour: null, viewCount: useViewer.getState().viewCount + 1 })} className="rounded-lg bg-gold px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-gold-soft">
            Terminer
          </button>
        )}
      </div>
    </div>
  )
}
