import { useViewer, type Filters } from '../store'
import { vitrine } from '../watches'
import { type ShowcaseEntry, hasMovement } from '../engine/types'
import { ALL_FILTERS, FILTER_OPTIONS, WINDING_FR, filterCatalog, frequencyLabel, matches, reserveLabel } from '../showcase/filter'
import { useShowcaseEntry } from '../showcase/Showcase'
import { openMovement } from '../navigation'

/** Interface de la vitrine : en-tête, filtres, fiche courte, flèches. */
export function ShowcaseUI() {
  const busy = useViewer((s) => !!(s.opening || s.closing))
  const { list, shown, focused, index } = useShowcaseEntry()
  const step = (d: number) => {
    const st = useViewer.getState()
    st.set({ focusIndex: Math.min(list.length - 1, Math.max(0, st.focusIndex + d)), hovered: null })
  }
  return (
    <div className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${busy ? 'opacity-0' : 'opacity-100'}`} aria-hidden={busy}>
      <header className="absolute left-0 top-0 p-4 pt-[max(1rem,env(safe-area-inset-top))] sm:p-6">
        <div className="font-serif text-2xl tracking-[0.32em] text-gold-soft sm:text-3xl">CALIBRE</div>
        <div className="mt-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-mute">
          <span>La vitrine</span>
          <span aria-hidden>·</span>
          <a href="#/atelier" className={`${busy ? '' : 'pointer-events-auto'} transition hover:text-gold-soft`}>
            L’atelier
          </a>
          <span aria-hidden>·</span>
          <a href="#/credits" className={`${busy ? '' : 'pointer-events-auto'} transition hover:text-gold-soft`}>
            Crédits
          </a>
        </div>
      </header>
      <FilterBar busy={busy} />
      {list.length > 1 && (
        <>
          <Arrow dir={-1} disabled={busy || index <= 0} onClick={() => step(-1)} />
          <Arrow dir={1} disabled={busy || index >= list.length - 1} onClick={() => step(1)} />
        </>
      )}
      {shown ? <WatchCard entry={shown} index={list.indexOf(shown)} count={list.length} focused={shown === focused} busy={busy} /> : <Empty busy={busy} />}
    </div>
  )
}

function FilterBar({ busy }: { busy: boolean }) {
  const filters = useViewer((s) => s.filters)
  const active = (Object.keys(filters) as (keyof Filters)[]).some((k) => filters[k] !== 'all')
  return (
    <div
      className={`${busy ? '' : 'pointer-events-auto'} absolute inset-x-0 top-[calc(max(1rem,env(safe-area-inset-top))+62px)] flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:top-[calc(max(1.5rem,env(safe-area-inset-top))+62px)] sm:px-6 lg:inset-x-auto lg:right-6 lg:top-6 lg:px-0`}
    >
      <FilterSelect k="winding" />
      <FilterSelect k="family" />
      <FilterSelect k="complication" />
      {active && (
        <button onClick={() => setFilters(ALL_FILTERS)} className="shrink-0 rounded-full px-3 py-2 text-xs text-mute transition hover:text-white">
          Réinitialiser
        </button>
      )}
    </div>
  )
}

/** Change les filtres en gardant, si possible, la même montre au centre. */
function setFilters(filters: Filters) {
  const st = useViewer.getState()
  const before = filterCatalog(vitrine, st.filters)[st.focusIndex]?.id
  const after = filterCatalog(vitrine, filters)
  st.set({ filters, focusIndex: Math.max(0, after.findIndex((e) => e.id === before)), hovered: null })
}

function FilterSelect<K extends keyof Filters>({ k }: { k: K }) {
  const filters = useViewer((s) => s.filters)
  const { label, options } = FILTER_OPTIONS[k]
  const value = filters[k]
  const count = (v: Filters[K]) => vitrine.filter((e) => matches(e, { ...filters, [k]: v })).length
  const on = value !== 'all'
  return (
    <label
      className={`relative flex shrink-0 items-center rounded-full border backdrop-blur-xl transition ${on ? 'border-gold/50 bg-gold/10 text-gold-soft' : 'border-line bg-panel text-[#d9d4cb] hover:text-white'}`}
    >
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => setFilters({ ...filters, [k]: e.target.value as Filters[K] })}
        className="cursor-pointer appearance-none bg-transparent py-2 pl-3.5 pr-8 text-xs outline-none"
      >
        {options.map(([v, text]) => {
          const n = v === 'all' ? null : count(v)
          return (
            <option key={v} value={v} disabled={n === 0} className="bg-[#16161a] text-[#ece8e1]">
              {n === null ? text : `${text} (${n})`}
            </option>
          )
        })}
      </select>
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3 h-3.5 w-3.5 opacity-70" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </label>
  )
}

function Arrow({ dir, disabled, onClick }: { dir: 1 | -1; disabled: boolean; onClick: () => void }) {
  return (
    <button
      aria-label={dir < 0 ? 'Montre précédente' : 'Montre suivante'}
      onClick={onClick}
      disabled={disabled}
      className={`pointer-events-auto absolute top-[44%] flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-panel text-[#e6e1d8] backdrop-blur-xl transition hover:border-gold/40 hover:text-white disabled:pointer-events-none disabled:opacity-0 lg:h-12 lg:w-12 ${dir < 0 ? 'left-2 lg:left-6' : 'right-2 lg:right-6'}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={dir < 0 ? 'm14.5 6-6 6 6 6' : 'm9.5 6 6 6-6 6'} />
      </svg>
    </button>
  )
}

function WatchCard({ entry, index, count, focused, busy }: { entry: ShowcaseEntry; index: number; count: number; focused: boolean; busy: boolean }) {
  const c = entry.caliber
  const m = entry.model
  const rows: [string, string][] = [
    ['Calibre', `${c.name.replace(/^Calibre /, '')}${c.year ? ` · ${c.year}` : ''}`],
    ['Remontage', WINDING_FR[c.winding]],
    ['Fréquence', frequencyLabel(entry)],
    [c.winding === 'quartz' ? 'Autonomie' : 'Réserve', reserveLabel(entry)],
    ['Année', m.year ? String(m.year) : '—'],
  ]
  const can = hasMovement(entry)
  return (
    <div
      className={`${busy ? '' : 'pointer-events-auto'} absolute inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] mx-auto max-w-[900px] rounded-2xl border border-line bg-panel p-4 shadow-2xl shadow-black/50 backdrop-blur-xl sm:inset-x-4 sm:bottom-4 lg:bottom-6 lg:px-6 lg:py-5`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-7">
        <div className="min-w-0 lg:w-[270px] lg:shrink-0">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate text-[10.5px] uppercase tracking-[0.22em] text-gold">{m.brand ?? 'Calibre'}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-mute">
              {index + 1} / {count}
            </span>
          </div>
          <h2 className="mt-0.5 truncate font-serif text-[26px] leading-tight text-[#f5f0e8] lg:text-[30px]">{m.name}</h2>
          <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-mute max-sm:hidden">
            {m.description}
          </p>
        </div>
        <dl className="grid flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs sm:grid-cols-[auto_1fr_auto_1fr] sm:gap-x-4">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-mute">{k}</dt>
              <dd className="truncate text-[#ece8e1]">{v}</dd>
            </div>
          ))}
        </dl>
        {can ? (
          <button
            onClick={() => openMovement(entry.id)}
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-gold-soft active:scale-[0.98]"
          >
            Explorer le mouvement
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        ) : (
          <div className="shrink-0 rounded-xl border border-line px-4 py-2.5 text-center text-xs text-mute">Mouvement 3D en préparation</div>
        )}
      </div>
      {!focused && <span className="sr-only">Montre survolée</span>}
    </div>
  )
}

function Empty({ busy }: { busy: boolean }) {
  return (
    <div className={`${busy ? '' : 'pointer-events-auto'} absolute left-1/2 top-1/2 w-[min(92vw,380px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-panel p-5 text-center backdrop-blur-xl`}>
      <p className="text-sm text-[#e6e1d8]">Aucune montre ne correspond à ces filtres.</p>
      <button onClick={() => setFilters(ALL_FILTERS)} className="mt-3 rounded-lg border border-line px-3 py-1.5 text-xs text-[#d9d4cb] transition hover:border-gold/40 hover:text-white">
        Réinitialiser les filtres
      </button>
    </div>
  )
}
