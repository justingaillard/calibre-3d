/**
 * Interface de l'atelier des complications : catalogue par catégories, puis pour chaque
 * complication un panneau « Mécanisme » (poussoirs, lectures) et « Fiche » (principe, pièces,
 * histoire, montres célèbres, liaison avec le mouvement de base), et une barre de temps.
 */
import { useEffect, useState } from 'react'
import { useViewer } from '../store'
import { COMPLICATIONS, complicationById } from '../complications/catalog'
import { CATEGORY_FR, type ComplicationCategory, type ComplicationDef, type MechanismControl } from '../complications/types'
import { leaveAtelier, openAtelier } from '../navigation'
import { entryById } from '../watches'

const CATEGORIES: ComplicationCategory[] = ['temps', 'calendriers', 'chronographes', 'sonneries', 'regulation', 'autres']

export function AtelierUI() {
  const id = useViewer((s) => s.complicationId)
  const def = id ? complicationById(id) : undefined
  return def ? <Detail key={def.id} def={def} /> : <Catalog />
}

// ------------------------------------------------------------------ catalogue
function Catalog() {
  const animated = COMPLICATIONS.filter((c) => c.mechanism).length
  return (
    <div className="fade-in absolute inset-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top,#17171b_0%,#070708_65%)]">
      <div className="mx-auto max-w-[1180px] px-4 pb-16 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8">
        <header className="flex items-start gap-3 py-4 sm:py-6">
          <BackButton label="Vitrine" long="Retour à la vitrine" onClick={leaveAtelier} />
          <div className="min-w-0">
            <div className="font-serif text-2xl tracking-[0.32em] text-gold-soft sm:text-3xl">CALIBRE</div>
            <div className="mt-1 text-[11px] uppercase tracking-[0.2em] text-mute">L’atelier des complications</div>
          </div>
        </header>
        <p className="max-w-[720px] text-sm leading-relaxed text-[#cfc9bf]">
          Chaque complication a sa fiche : principe, pièces clés, histoire, montres célèbres, et la façon dont elle se branche sur le mouvement de base.{' '}
          <span className="text-gold-soft">
            {animated} mécanisme{animated > 1 ? 's' : ''}
          </span>{' '}
          {animated > 1 ? 'sont déjà animés' : 'est déjà animé'} en 3D ; les autres le seront dans la vague suivante.
        </p>
        {CATEGORIES.map((cat) => (
          <section key={cat} className="mt-9">
            <h2 className="mb-3 font-serif text-xl tracking-[0.12em] text-[#efe9df]">{CATEGORY_FR[cat]}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COMPLICATIONS.filter((c) => c.category === cat).map((c) => (
                <Card key={c.id} c={c} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

function Card({ c }: { c: ComplicationDef }) {
  return (
    <button
      onClick={() => openAtelier(c.id)}
      className="group flex h-full flex-col rounded-2xl border border-line bg-panel p-4 text-left backdrop-blur-xl transition hover:border-gold/40 hover:bg-white/[0.04]"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="font-serif text-lg leading-tight text-[#f3eee6] group-hover:text-white">{c.name}</span>
        {c.mechanism ? (
          <span className="shrink-0 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-gold-soft">Animée</span>
        ) : (
          <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-mute">Fiche</span>
        )}
      </div>
      <span className="mt-2 text-xs leading-relaxed text-mute">{c.short}</span>
      {c.inVitrine?.length ? <span className="mt-auto pt-3 text-[11px] text-[#bdb8b0]">Dans la vitrine : {c.inVitrine.length} montre{c.inVitrine.length > 1 ? 's' : ''}</span> : null}
    </button>
  )
}

function BackButton({ label, long, onClick }: { label: string; long: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={long}
      className="pointer-events-auto mt-0.5 flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-panel px-3 text-xs text-[#d9d4cb] backdrop-blur-xl transition hover:border-gold/40 hover:text-white"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
      <span className="max-sm:hidden">{long}</span>
      <span className="sm:hidden">{label}</span>
    </button>
  )
}

// ------------------------------------------------------------------ détail
function Detail({ def }: { def: ComplicationDef }) {
  const animated = !!def.mechanism
  const mech = useViewer((s) => s.atelierMech)
  const tab = useViewer((s) => s.atelierTab)
  const set = useViewer((s) => s.set)
  const showTab = animated ? tab : 'fiche'
  return (
    <div className="fade-in pointer-events-none absolute inset-0">
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-3 p-4 pt-[max(1rem,env(safe-area-inset-top))] sm:p-6">
        <BackButton label="Atelier" long="L’atelier" onClick={() => openAtelier(null)} />
        <div className="min-w-0">
          <div className="font-serif text-2xl tracking-[0.32em] text-gold-soft sm:text-3xl">CALIBRE</div>
          <div className="mt-1 truncate text-[11px] uppercase tracking-[0.2em] text-mute max-sm:max-w-[60vw]">
            L’atelier · {CATEGORY_FR[def.category]} · {def.name}
          </div>
        </div>
      </header>
      {animated && !mech && <div className="absolute left-[calc((100%-440px)/2)] top-1/2 -translate-x-1/2 text-xs uppercase tracking-[0.2em] text-mute max-lg:left-1/2 max-lg:top-[30%]">Assemblage du mécanisme…</div>}
      <aside
        className={`pointer-events-auto absolute flex flex-col overflow-hidden border-line bg-panel backdrop-blur-xl ${
          animated
            ? 'bottom-0 left-0 right-0 max-h-[48%] rounded-t-2xl border-t lg:bottom-4 lg:left-auto lg:right-4 lg:top-20 lg:max-h-none lg:w-[420px] lg:rounded-2xl lg:border'
            : 'inset-x-3 bottom-3 top-24 mx-auto max-w-[760px] rounded-2xl border'
        }`}
      >
        <div className="flex items-center gap-1 border-b border-line px-3 pt-3">
          <h1 className="mr-auto truncate pb-2.5 pl-1 font-serif text-xl text-[#f3eee6]">{def.name}</h1>
          {animated && (
            <>
              <TabButton on={showTab === 'mecanisme'} onClick={() => set({ atelierTab: 'mecanisme' })}>
                Mécanisme
              </TabButton>
              <TabButton on={showTab === 'fiche'} onClick={() => set({ atelierTab: 'fiche' })}>
                Fiche
              </TabButton>
            </>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{showTab === 'mecanisme' ? <MechanismPanel def={def} /> : <Fiche def={def} />}</div>
      </aside>
      {animated && <TimeBar def={def} />}
    </div>
  )
}

function TabButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`rounded-t-lg px-3 pb-2.5 pt-1 text-xs uppercase tracking-[0.14em] transition ${on ? 'border-b-2 border-gold text-gold-soft' : 'text-mute hover:text-[#ece8e1]'}`}>
      {children}
    </button>
  )
}

function MechanismPanel({ def }: { def: ComplicationDef }) {
  const mech = useViewer((s) => s.atelierMech)
  useViewer((s) => s.atelierClock) // relit les lectures à 10 Hz
  const [, force] = useState(0)
  if (!mech) return <p className="text-xs text-mute">Chargement…</p>
  const readouts = mech.readouts()
  return (
    <div>
      <p className="text-xs leading-relaxed text-[#bdb8b0]">{def.short}</p>
      {readouts.length > 0 && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-xl border border-line bg-black/20 p-3 text-xs">
          {readouts.map((r) => (
            <div key={r.label} className="contents">
              <dt className="text-mute">{r.label}</dt>
              <dd className={`text-right tabular-nums ${r.warn ? 'text-amber-300' : 'text-[#ece8e1]'}`}>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {mech.controls.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {mech.controls.map((c) => (
            <ControlButton key={c.id} c={c} onChange={() => force((x) => x + 1)} />
          ))}
        </div>
      )}
      <PartsList />
      <p className="mt-4 text-[11px] leading-relaxed text-mute">
        Faites tourner le mécanisme en le faisant glisser, zoomez à la molette ou en pinçant. La fiche détaille le principe et l’histoire.
      </p>
    </div>
  )
}

function ControlButton({ c, onChange }: { c: MechanismControl; onChange: () => void }) {
  const on = c.kind === 'toggle' && c.value?.()
  const disabled = c.disabled?.() ?? false
  const down = () => {
    if (c.kind === 'seek' && c.seekTo) {
      const st = useViewer.getState()
      st.set({ atelierSeek: c.seekTo(), atelierPlaying: true, ...(c.speed ? { atelierSpeed: c.speed } : {}) })
    }
    c.onPress?.()
    onChange()
  }
  const up = () => {
    if (c.kind === 'hold') {
      c.onRelease?.()
      onChange()
    }
  }
  return (
    <button
      disabled={disabled}
      onPointerDown={c.kind === 'hold' ? down : undefined}
      onPointerUp={up}
      onPointerLeave={c.kind === 'hold' ? up : undefined}
      onClick={c.kind === 'hold' ? undefined : down}
      className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left text-xs transition disabled:opacity-35 ${
        on ? 'border-gold bg-gold/20 text-white' : 'border-gold/35 text-gold-soft hover:bg-gold/10'
      }`}
    >
      <span>{c.label}</span>
      {c.hint && <span className="mt-0.5 text-[10px] leading-snug text-mute">{c.hint}</span>}
    </button>
  )
}

function PartsList() {
  const mech = useViewer((s) => s.atelierMech)
  const hover = useViewer((s) => s.atelierHover)
  const set = useViewer((s) => s.set)
  if (!mech || mech.parts.length === 0) return null
  return (
    <div className="mt-4">
      <div className="mb-1.5 text-[11px] uppercase tracking-[0.16em] text-mute">Pièces (survolez pour les repérer)</div>
      <ul className="flex flex-wrap gap-1.5">
        {mech.parts.map((p) => (
          <li key={p.id}>
            <button
              onPointerEnter={() => set({ atelierHover: p.id })}
              onPointerLeave={() => set({ atelierHover: null })}
              onFocus={() => set({ atelierHover: p.id })}
              onBlur={() => set({ atelierHover: null })}
              onClick={() => set({ atelierHover: hover === p.id ? null : p.id })}
              className={`rounded-full border px-2.5 py-1 text-[11px] transition ${hover === p.id ? 'border-gold bg-gold/20 text-white' : 'border-line text-[#d9d4cb] hover:border-gold/40'}`}
            >
              {p.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Fiche({ def }: { def: ComplicationDef }) {
  const f = def.fiche
  return (
    <div className="space-y-4 text-sm leading-relaxed text-[#d9d4cb]">
      {!def.mechanism && (
        <p className="rounded-xl border border-line bg-black/20 p-3 text-xs text-mute">
          Fiche complète ; le mécanisme animé en 3D arrive avec la prochaine vague de l’atelier.
        </p>
      )}
      <Block title="Principe">
        <p>{f.principe}</p>
      </Block>
      <Block title="Pièces clés">
        <ul className="space-y-1.5">
          {f.pieces.map((p) => (
            <li key={p.nom}>
              <span className="text-[#f3eee6]">{p.nom}</span> — <span className="text-[#bdb8b0]">{p.role}</span>
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Liaison avec le mouvement de base">
        <p>{f.liaison}</p>
      </Block>
      <Block title="Histoire">
        <p>{f.histoire}</p>
      </Block>
      <Block title="Montres célèbres">
        <ul className="list-disc space-y-1 pl-5">
          {f.montres.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </Block>
      {def.inVitrine?.length ? (
        <Block title="Dans la vitrine">
          <div className="flex flex-wrap gap-2">
            {def.inVitrine.map((id) => {
              const e = entryById(id)
              if (!e) return null
              return (
                <a key={id} href={`#/montre/${id}`} className="rounded-full border border-gold/35 px-3 py-1 text-xs text-gold-soft transition hover:bg-gold/10">
                  {[e.model.brand, e.model.name].filter(Boolean).join(' ')}
                </a>
              )
            })}
          </div>
        </Block>
      ) : null}
    </div>
  )
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-[11px] uppercase tracking-[0.16em] text-gold-soft">{title}</h3>
      {children}
    </section>
  )
}

// ------------------------------------------------------------------ temps
const SPEEDS: { v: number; label: string }[] = [
  { v: 0.1, label: '×0,1' },
  { v: 1, label: '×1' },
  { v: 60, label: '1 min/s' },
  { v: 3600, label: '1 h/s' },
  { v: 86400, label: '1 j/s' },
  { v: 2629800, label: '1 mois/s' },
]

export function speedLabel(v: number) {
  if (v >= 2629800 * 0.9) return `${(v / 2629800).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} mois/s`
  if (v >= 86400 * 0.9) return `${(v / 86400).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} j/s`
  if (v >= 3600 * 0.9) return `${(v / 3600).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h/s`
  if (v >= 60 * 0.9) return `${(v / 60).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} min/s`
  return `×${v.toLocaleString('fr-FR', { maximumFractionDigits: v < 1 ? 2 : 1 })}`
}

function TimeBar({ def }: { def: ComplicationDef }) {
  const clock = useViewer((s) => s.atelierClock)
  const speed = useViewer((s) => s.atelierSpeed)
  const playing = useViewer((s) => s.atelierPlaying)
  const set = useViewer((s) => s.set)
  const calendar = def.category === 'calendriers' || def.id === 'reserve-de-marche' || def.id === 'gmt'
  const d = new Date(clock * 1000)
  const date = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const logV = Math.log10(speed)
  const midnightSoon = () => {
    const n = new Date(clock * 1000)
    n.setHours(24, 0, 0, 0)
    set({ atelierSeek: n.getTime() / 1000 - 10, atelierPlaying: true, atelierSpeed: Math.min(speed, 1) })
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t?.closest('input, select, textarea, button')) return
      if (e.code === 'Space') {
        e.preventDefault()
        useViewer.getState().set({ atelierPlaying: !useViewer.getState().atelierPlaying })
      } else if (e.key === 'Escape') openAtelier(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div className="pointer-events-auto absolute bottom-[calc(48%+0.5rem)] left-3 right-3 rounded-2xl border border-line bg-panel p-3 backdrop-blur-xl lg:bottom-4 lg:left-4 lg:right-[452px]">
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => set({ atelierPlaying: !playing })}
          aria-label={playing ? 'Pause' : 'Lecture'}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/40 text-gold-soft transition hover:bg-gold/10"
        >
          {playing ? (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <path d="M7 5l12 7-12 7z" />
            </svg>
          )}
        </button>
        <div className="min-w-0">
          <div className="font-serif text-lg leading-none tabular-nums text-[#f3eee6]">{time}</div>
          <div className="mt-1 truncate text-[11px] capitalize text-mute">{date}</div>
        </div>
        <span className="ml-auto w-[5.5rem] text-right font-serif text-lg tabular-nums text-gold-soft">{speedLabel(speed)}</span>
      </div>
      <input
        aria-label="Vitesse"
        type="range"
        min={-2}
        max={6.42}
        step={0.01}
        value={logV}
        onChange={(e) => set({ atelierSpeed: 10 ** Number(e.target.value) })}
        className="mt-2 w-full accent-[#c9a45c]"
      />
      <div className="mt-1 flex flex-wrap gap-1.5">
        {SPEEDS.map((s) => (
          <button
            key={s.v}
            onClick={() => set({ atelierSpeed: s.v, atelierPlaying: true })}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] transition ${Math.abs(Math.log10(speed) - Math.log10(s.v)) < 0.02 ? 'border-gold bg-gold/20 text-white' : 'border-line text-mute hover:text-[#ece8e1]'}`}
          >
            {s.label}
          </button>
        ))}
        <span className="mx-1 w-px self-stretch bg-line" aria-hidden />
        <button onClick={() => set({ atelierSeek: Date.now() / 1000 })} className="rounded-full border border-line px-2.5 py-0.5 text-[11px] text-mute transition hover:text-[#ece8e1]">
          Maintenant
        </button>
        {calendar && (
          <button onClick={midnightSoon} className="rounded-full border border-gold/35 px-2.5 py-0.5 text-[11px] text-gold-soft transition hover:bg-gold/10">
            Minuit dans 10 s
          </button>
        )}
      </div>
    </div>
  )
}
