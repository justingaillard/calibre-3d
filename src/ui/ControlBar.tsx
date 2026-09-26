import { useViewer } from '../store'
import { fmtSpeed, fmtTime } from './format'

const PRESETS = [0.01, 0.1, 1, 10, 100]

const PHASE_COLOR: Record<string, string> = {
  repos: 'text-mute',
  dégagement: 'text-sky-300',
  impulsion: 'text-gold',
  'impulsion directe': 'text-gold',
  'impulsion indirecte': 'text-amber-200',
  glissement: 'text-emerald-300',
  pas: 'text-gold',
  chute: 'text-rose-300',
  tirage: 'text-emerald-300',
  arrêt: 'text-rose-400',
  'stop-seconde': 'text-amber-300',
}

export function ControlBar() {
  const playing = useViewer((s) => s.playing)
  const speed = useViewer((s) => s.speed)
  const hud = useViewer((s) => s.hud)
  const sound = useViewer((s) => s.sound)
  const set = useViewer((s) => s.set)
  const logV = Math.log10(speed)
  const fill = `${((logV + 2) / 4) * 100}%`

  return (
    <div className="absolute inset-x-0 bottom-0 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5">
      <div className="flex w-full max-w-[720px] flex-col gap-2 rounded-2xl border border-line bg-panel px-3 py-2.5 shadow-2xl shadow-black/60 backdrop-blur-xl sm:flex-row sm:items-center sm:gap-4 sm:px-4">
        <div className="flex items-center gap-2">
          <IconButton label={playing ? 'Pause' : 'Lecture'} onClick={() => set({ playing: !playing })} primary>
            {playing ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>
            )}
          </IconButton>
          <IconButton label="Pas à pas" onClick={() => set({ playing: false, stepCount: useViewer.getState().stepCount + 1 })}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M6 6v12l8.5-6z" /><rect x="16" y="6" width="2.5" height="12" rx="1" /></svg>
          </IconButton>
          <div className="ml-1 min-w-[88px] font-serif text-xl tabular-nums tracking-wide text-[#f3eee6]">{fmtTime(hud.displayedTime)}</div>
          <div className={`ml-auto text-[11px] uppercase tracking-[0.16em] sm:hidden ${PHASE_COLOR[hud.phase] ?? 'text-mute'}`}>{speed <= 0.2 || !hud.running || hud.phase === 'stop-seconde' ? hud.phase : ''}</div>
          <IconButton label={sound ? 'Couper le son' : 'Activer le son'} onClick={() => set({ sound: !sound })} className="sm:hidden">
            <SoundIcon on={sound} />
          </IconButton>
        </div>
        <div className="flex flex-1 items-center gap-3">
          <span className="w-12 text-right font-serif text-lg tabular-nums text-gold-soft">{fmtSpeed(speed)}</span>
          <input
            aria-label="Vitesse"
            type="range"
            min={-2}
            max={2}
            step={0.01}
            value={logV}
            style={{ ['--fill' as string]: fill }}
            onChange={(e) => {
              let v = Number(e.target.value)
              for (const p of PRESETS) if (Math.abs(v - Math.log10(p)) < 0.06) v = Math.log10(p)
              set({ speed: 10 ** v })
            }}
            className="flex-1"
          />
          <div className="hidden gap-1 md:flex">
            {PRESETS.map((p) => (
              <button
                key={p}
                onClick={() => set({ speed: p })}
                className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums transition ${Math.abs(speed - p) < 1e-6 ? 'bg-gold/20 text-gold-soft' : 'text-mute hover:text-[#ece8e1]'}`}
              >
                {fmtSpeed(p)}
              </button>
            ))}
          </div>
        </div>
        <div className={`hidden w-24 text-center text-[11px] uppercase tracking-[0.16em] sm:block ${PHASE_COLOR[hud.phase] ?? 'text-mute'}`}>
          {speed <= 0.2 || !hud.running || hud.phase === 'stop-seconde' ? hud.phase : `${hud.beats.toLocaleString('fr-FR')} alt.`}
        </div>
        <IconButton label={sound ? 'Couper le son' : 'Activer le son'} onClick={() => set({ sound: !sound })} className="hidden sm:flex">
          <SoundIcon on={sound} />
        </IconButton>
      </div>
    </div>
  )
}

export function IconButton({
  children,
  label,
  onClick,
  primary,
  className = '',
}: {
  children: React.ReactNode
  label: string
  onClick: () => void
  primary?: boolean
  className?: string
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${primary ? 'bg-gold text-ink hover:bg-gold-soft' : 'text-[#d9d4cb] hover:bg-white/8'} ${className}`}
    >
      {children}
    </button>
  )
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor" />
      {on ? (
        <>
          <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" />
          <path d="M18 7a7 7 0 0 1 0 10" />
        </>
      ) : (
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      )}
    </svg>
  )
}
