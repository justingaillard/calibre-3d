import { useViewer } from '../store'
import { TOUR_BASE } from './tour'
import { useTour } from './useTour'

/** Outils de visualisation, juste au-dessus de la barre de temps. */
export function ToolDock() {
  const explode = useViewer((s) => s.explode)
  const xray = useViewer((s) => s.xray)
  const flow = useViewer((s) => s.flow)
  const tour = useViewer((s) => s.tour)
  const set = useViewer((s) => s.set)
  const steps = useTour()
  const exploded = explode > 0.001

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+118px)] flex justify-center px-3 sm:bottom-[92px]">
      <div className="pointer-events-auto flex flex-col items-stretch gap-2 rounded-2xl border border-line bg-panel p-1.5 shadow-xl shadow-black/50 backdrop-blur-xl">
        <div className="flex gap-1">
          <Tool label="Éclatée" active={exploded} onClick={() => set({ explode: exploded ? 0 : 0.7, selected: null })}>
            <path d="M12 3v4M12 17v4M7 8h10M7 16h10M9 12h6" />
          </Tool>
          <Tool label="Rayons X" active={xray} onClick={() => set({ xray: !xray })}>
            <circle cx="12" cy="12" r="7.5" />
            <path d="M12 4.5v15M4.5 12h15" strokeDasharray="1.5 2" />
          </Tool>
          <Tool label="Transmission" active={flow} onClick={() => set({ flow: !flow, flowHighlight: null })}>
            <path d="M4 17c3 0 3-10 6-10s3 10 6 10 2-4 4-4" />
            <path d="M17.5 10.5 20 13l-2.5 2.5" />
          </Tool>
          <Tool
            label="Visite"
            active={tour !== null}
            onClick={() => set(tour === null ? { ...TOUR_BASE, ...steps[0]?.patch, tour: 0, panelOpen: false, viewCount: useViewer.getState().viewCount + 1 } : { ...TOUR_BASE, tour: null })}
          >
            <path d="M5 19V5l7 4 7-4v14l-7-4z" />
          </Tool>
        </div>
        {exploded && (
          <label className="flex items-center gap-2 px-2 pb-1 text-[11px] text-mute">
            <span className="w-14">Écart</span>
            <input
              type="range"
              min={0.02}
              max={1}
              step={0.01}
              value={explode}
              aria-label="Écartement de la vue éclatée"
              style={{ ['--fill' as string]: `${explode * 100}%` }}
              onChange={(e) => set({ explode: Number(e.target.value) })}
              className="flex-1"
            />
          </label>
        )}
      </div>
    </div>
  )
}

function Tool({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-[76px] flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[10.5px] tracking-wide transition sm:w-[84px] ${active ? 'bg-gold/20 text-gold-soft' : 'text-[#cfcac2] hover:bg-white/6'}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
      {label}
    </button>
  )
}
