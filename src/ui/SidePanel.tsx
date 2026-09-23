import type { WatchDefinition } from '../engine/types'
import { useViewer, type Focus, type Side } from '../store'

export function SidePanel({ def }: { def: WatchDefinition }) {
  const open = useViewer((s) => s.panelOpen)
  const set = useViewer((s) => s.set)
  return (
    <>
      <button
        onClick={() => set({ panelOpen: !open })}
        className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-20 flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-2 text-xs uppercase tracking-[0.18em] text-[#d9d4cb] backdrop-blur-xl transition hover:text-white lg:hidden"
      >
        {open ? 'Fermer' : 'Réglages'}
      </button>
      <aside
        className={`absolute z-10 overflow-y-auto border border-line bg-panel backdrop-blur-xl transition-all duration-300
          inset-x-2 bottom-[132px] max-h-[52vh] rounded-2xl p-4 sm:bottom-[92px]
          lg:inset-x-auto lg:bottom-auto lg:right-5 lg:top-5 lg:max-h-[calc(100%-140px)] lg:w-[300px] lg:translate-y-0 lg:opacity-100
          ${open ? 'visible translate-y-0 opacity-100' : 'invisible pointer-events-none translate-y-6 opacity-0 lg:visible lg:pointer-events-auto'}`}
      >
        <Section title="Vue">
          <Segmented<Side>
            value={useViewer((s) => s.side)}
            onChange={(side) => set({ side, viewCount: useViewer.getState().viewCount + 1 })}
            options={[
              ['bridges', 'Côté ponts'],
              ['dial', 'Côté cadran'],
            ]}
          />
          <Segmented<Focus>
            value={useViewer((s) => s.focus)}
            onChange={(focus) => set({ focus, viewCount: useViewer.getState().viewCount + 1, ...(focus === 'escapement' && useViewer.getState().side === 'dial' ? { side: 'bridges' } : {}) })}
            options={[
              ['full', 'Ensemble'],
              ['escapement', 'Échappement'],
              ['balance', 'Balancier'],
            ]}
          />
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Toggle k="dial" label="Cadran" />
            <Toggle k="bridges" label="Ponts" />
            <Toggle k="rotor" label="Rotor" />
          </div>
        </Section>
        <Energy />
        <Specs def={def} />
        <Live def={def} />
      </aside>
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line py-3 first:pt-0 last:border-b-0 last:pb-0">
      <h3 className="mb-2.5 font-serif text-[15px] tracking-[0.22em] text-gold-soft uppercase">{title}</h3>
      {children}
    </section>
  )
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="mb-2 flex rounded-lg bg-black/30 p-0.5">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={`flex-1 rounded-md px-2 py-1.5 text-xs transition ${value === v ? 'bg-white/10 text-white' : 'text-mute hover:text-[#ece8e1]'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function Toggle({ k, label }: { k: 'dial' | 'bridges' | 'rotor'; label: string }) {
  const on = useViewer((s) => s.show[k])
  const toggle = useViewer((s) => s.toggle)
  return (
    <button
      onClick={() => toggle(k)}
      className={`rounded-lg border px-2 py-1.5 text-xs transition ${on ? 'border-gold/40 bg-gold/10 text-gold-soft' : 'border-line text-mute hover:text-[#ece8e1]'}`}
    >
      {label}
    </button>
  )
}

function Energy() {
  const hud = useViewer((s) => s.hud)
  const wrist = useViewer((s) => s.wrist)
  const winding = useViewer((s) => s.winding)
  const set = useViewer((s) => s.set)
  const f = hud.reserveH / hud.reserveMaxH
  const start = () => set({ winding: true })
  const stop = () => set({ winding: false })
  return (
    <Section title="Énergie">
      <div className="flex items-baseline justify-between text-xs text-mute">
        <span>Réserve de marche</span>
        <span className="font-serif text-lg text-[#f3eee6] tabular-nums">
          {hud.reserveH.toFixed(1).replace('.', ',')} <span className="text-xs text-mute">/ {hud.reserveMaxH} h</span>
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-[#8a6a2e] via-gold to-gold-soft transition-[width] duration-300" style={{ width: `${f * 100}%` }} />
      </div>
      <div className="mt-2 flex items-baseline justify-between text-xs text-mute">
        <span>Amplitude du balancier</span>
        <span className="tabular-nums text-[#ece8e1]">{Math.round(hud.amplitudeDeg)}°</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onPointerDown={start}
          onPointerUp={stop}
          onPointerLeave={stop}
          onPointerCancel={stop}
          className={`rounded-lg border px-2 py-2 text-xs transition ${winding ? 'border-gold bg-gold/25 text-white' : 'border-gold/40 text-gold-soft hover:bg-gold/10'}`}
        >
          Remonter (maintenir)
        </button>
        <button
          onClick={() => set({ wrist: !wrist })}
          className={`rounded-lg border px-2 py-2 text-xs transition ${wrist ? 'border-gold/40 bg-gold/10 text-gold-soft' : 'border-line text-mute hover:text-[#ece8e1]'}`}
        >
          {wrist ? 'Au poignet ✓' : 'Porter au poignet'}
        </button>
      </div>
      {!hud.running && <p className="mt-2 text-xs text-rose-300">Ressort vide : la montre est arrêtée. Remontez-la.</p>}
    </Section>
  )
}

function Specs({ def }: { def: WatchDefinition }) {
  const c = def.caliber
  const rows: [string, string][] = [
    ['Fréquence', `${c.vph.toLocaleString('fr-FR')} alt/h · ${(c.vph / 7200).toLocaleString('fr-FR')} Hz`],
    ['Remontage', c.winding === 'automatic' ? 'Automatique' : c.winding === 'manual' ? 'Manuel' : 'Quartz'],
    ['Réserve de marche', `${c.powerReserveH} h`],
    ['Rubis', `${c.jewels}`],
    ['Diamètre · hauteur', `${c.diameterMm.toLocaleString('fr-FR')} · ${c.heightMm.toLocaleString('fr-FR')} mm`],
    ['Introduction', c.year ? `${c.year}` : '—'],
  ]
  return (
    <Section title="Calibre">
      <p className="mb-2.5 text-xs leading-relaxed text-[#bdb8b0]">{def.model.description}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-mute">{k}</dt>
            <dd className="text-right tabular-nums text-[#ece8e1]">{v}</dd>
          </div>
        ))}
      </dl>
      <details className="mt-2.5 text-[11px] text-mute">
        <summary className="cursor-pointer text-[#bdb8b0]">Reconstitution : ce qui est approximatif</summary>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 leading-relaxed">
          {def.approximations.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
    </Section>
  )
}

function Live({ def }: { def: WatchDefinition }) {
  const hud = useViewer((s) => s.hud)
  const hz = def.caliber.vph / 7200
  const escRpm = (hz / def.regulator.escapeTeeth) * 60
  const rows: [string, string][] = [
    ['Balancier', `${hz.toLocaleString('fr-FR')} oscillations/s`],
    ["Roue d'échappement", `${escRpm.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} tr/min`],
    ['Trotteuse', '1 tour / 60 s · 8 sauts/s'],
    ['Alternances comptées', hud.beats.toLocaleString('fr-FR')],
    ['Temps simulé', `${hud.simTime.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s`],
  ]
  return (
    <Section title="En direct">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-mute">{k}</dt>
            <dd className="text-right tabular-nums text-[#ece8e1]">{v}</dd>
          </div>
        ))}
      </dl>
      <button onClick={() => useViewer.getState().set({ resyncCount: useViewer.getState().resyncCount + 1 })} className="mt-3 w-full rounded-lg border border-line py-1.5 text-xs text-mute transition hover:text-[#ece8e1]">
        Remettre à l'heure
      </button>
    </Section>
  )
}
