import { type WatchDefinition, withBalance } from '../engine/types'
import { useViewer, type Focus, type Side } from '../store'
import { subassembliesOf } from '../engine/subassemblies'
import { WINDING_FR, frequencyLabel, reserveLabel } from '../showcase/filter'

const hasRotor = (def: WatchDefinition) => def.arbors.some((a) => a.components.some((c) => c.kind === 'rotor'))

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
            onChange={(focus) => set({ focus, viewCount: useViewer.getState().viewCount + 1, ...(focus === 'escapement' ? { side: 'dial' } : {}) })}
            options={[
              ['full', 'Ensemble'],
              ['escapement', 'Échappement'],
              ['balance', 'Balancier'],
            ]}
          />
          <div className={`mt-3 grid gap-2 ${hasRotor(def) ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <Toggle k="dial" label="Cadran" />
            <Toggle k="bridges" label="Ponts" />
            {hasRotor(def) && <Toggle k="rotor" label="Rotor" />}
          </div>
        </Section>
        <Subassemblies def={def} />
        <Energy auto={hasRotor(def)} quartz={def.caliber.winding === 'quartz'} balance={withBalance(def.regulator)} />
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

function Subassemblies({ def }: { def: WatchDefinition }) {
  const hidden = useViewer((s) => s.hidden)
  const isolate = useViewer((s) => s.isolate)
  const xray = useViewer((s) => s.xray)
  const set = useViewer((s) => s.set)
  const toggleHidden = useViewer((s) => s.toggleHidden)
  return (
    <Section title="Sous-ensembles">
      <ul className="space-y-0.5">
        {subassembliesOf(def).map((s) => {
          const off = !!hidden[s.id]
          const iso = isolate === s.id
          return (
            <li key={s.id} className={`flex items-center gap-2 rounded-lg px-1.5 py-1 ${iso ? 'bg-gold/10' : ''}`}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color, opacity: off ? 0.3 : 1 }} />
              <span className={`flex-1 text-xs ${off ? 'text-mute line-through' : 'text-[#e2ddd4]'}`}>{s.fr}</span>
              <button
                aria-label={off ? `Afficher ${s.short}` : `Masquer ${s.short}`}
                title={off ? 'Afficher' : 'Masquer'}
                onClick={() => toggleHidden(s.id)}
                className="rounded-md p-1 text-mute transition hover:bg-white/8 hover:text-white"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
                  {off ? <path d="M4 4l16 16" /> : <circle cx="12" cy="12" r="2.8" />}
                </svg>
              </button>
              <button
                aria-label={iso ? 'Tout afficher' : `Isoler ${s.short}`}
                title={iso ? 'Tout afficher' : 'Isoler'}
                onClick={() => set({ isolate: iso ? null : s.id, selected: null })}
                className={`rounded-md p-1 transition hover:bg-white/8 ${iso ? 'text-gold' : 'text-mute hover:text-white'}`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <circle cx="12" cy="12" r="7" />
                  <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                </svg>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-2 flex gap-2">
        <button onClick={() => set({ xray: !xray })} className={`flex-1 rounded-lg border px-2 py-1.5 text-xs transition ${xray ? 'border-gold/40 bg-gold/10 text-gold-soft' : 'border-line text-mute hover:text-[#ece8e1]'}`}>
          Rayons X
        </button>
        <button onClick={() => set({ hidden: {}, isolate: null, selected: null })} className="flex-1 rounded-lg border border-line px-2 py-1.5 text-xs text-mute transition hover:text-[#ece8e1]">
          Tout réafficher
        </button>
      </div>
    </Section>
  )
}

function Crown({ stopped }: { stopped: string }) {
  const pulled = useViewer((s) => s.crownPulled)
  const set = useViewer((s) => s.set)
  const hold = (dir: -1 | 1) => ({
    onPointerDown: () => set({ setting: dir }),
    onPointerUp: () => set({ setting: 0 }),
    onPointerLeave: () => set({ setting: 0 }),
    onPointerCancel: () => set({ setting: 0 }),
  })
  return (
    <div className="mt-3">
      <div className="mb-1.5 text-xs text-mute">Couronne</div>
      <Segmented<'in' | 'out'>
        value={pulled ? 'out' : 'in'}
        onChange={(v) => set({ crownPulled: v === 'out', setting: 0, winding: false })}
        options={[
          ['in', 'Poussée · remontage'],
          ['out', 'Tirée · mise à l’heure'],
        ]}
      />
      {pulled && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button {...hold(-1)} className="rounded-lg border border-line py-2 text-xs text-[#d9d4cb] transition active:bg-white/10">
              ◀ Reculer
            </button>
            <button {...hold(1)} className="rounded-lg border border-line py-2 text-xs text-[#d9d4cb] transition active:bg-white/10">
              Avancer ▶
            </button>
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-mute">Stop-seconde : {stopped}. Maintenez pour faire glisser la chaussée et tourner les aiguilles.</p>
        </>
      )}
    </div>
  )
}

function Energy({ auto, quartz, balance }: { auto: boolean; quartz: boolean; balance: boolean }) {
  const hud = useViewer((s) => s.hud)
  const wrist = useViewer((s) => s.wrist)
  const winding = useViewer((s) => s.winding)
  const set = useViewer((s) => s.set)
  const f = hud.reserveH / hud.reserveMaxH
  const start = () => set({ winding: true })
  const stop = () => set({ winding: false })
  const years = (h: number) => (h / 8760).toLocaleString('fr-FR', { maximumFractionDigits: 1 })
  return (
    <Section title="Énergie">
      <div className="flex items-baseline justify-between text-xs text-mute">
        <span>{quartz ? 'Pile' : 'Réserve de marche'}</span>
        <span className="font-serif text-lg text-[#f3eee6] tabular-nums">
          {quartz ? years(hud.reserveH) : hud.reserveH.toFixed(1).replace('.', ',')}{' '}
          <span className="text-xs text-mute">/ {quartz ? `${years(hud.reserveMaxH)} ans` : `${hud.reserveMaxH} h`}</span>
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-[#8a6a2e] via-gold to-gold-soft transition-[width] duration-300" style={{ width: `${f * 100}%` }} />
      </div>
      {balance && (
        <div className="mt-2 flex items-baseline justify-between text-xs text-mute">
          <span>Amplitude du balancier</span>
          <span className="tabular-nums text-[#ece8e1]">{Math.round(hud.amplitudeDeg)}°</span>
        </div>
      )}
      {quartz ? (
        <p className="mt-3 text-xs leading-snug text-mute">Rien à remonter : la pile alimente le circuit et le moteur pendant des années. La couronne ne sert qu'à la mise à l'heure.</p>
      ) : (
      <div className={`mt-3 grid gap-2 ${auto ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button
          disabled={useViewer.getState().crownPulled}
          onPointerDown={start}
          onPointerUp={stop}
          onPointerLeave={stop}
          onPointerCancel={stop}
          className={`rounded-lg border px-2 py-2 text-xs transition disabled:opacity-35 ${winding ? 'border-gold bg-gold/25 text-white' : 'border-gold/40 text-gold-soft hover:bg-gold/10'}`}
        >
          Remonter (maintenir)
        </button>
        {auto && (
          <button
            onClick={() => set({ wrist: !wrist })}
            className={`rounded-lg border px-2 py-2 text-xs transition ${wrist ? 'border-gold/40 bg-gold/10 text-gold-soft' : 'border-line text-mute hover:text-[#ece8e1]'}`}
          >
            {wrist ? 'Au poignet ✓' : 'Porter au poignet'}
          </button>
        )}
      </div>
      )}
      {!hud.running && !hud.phase.startsWith('stop') && (
        <p className="mt-2 text-xs text-rose-300">{quartz ? 'Pile vide : la montre est arrêtée.' : 'Ressort vide : la montre est arrêtée. Remontez-la.'}</p>
      )}
      <Crown stopped={quartz ? "le circuit n'envoie plus d'impulsion au moteur" : balance ? 'le balancier est bloqué' : 'la roue glissante est freinée à l’arrêt'} />
    </Section>
  )
}

function Specs({ def }: { def: WatchDefinition }) {
  const c = def.caliber
  const rows: [string, string][] = [
    ['Fréquence', frequencyLabel(def)],
    ['Remontage', WINDING_FR[c.winding]],
    [c.winding === 'quartz' ? 'Autonomie' : 'Réserve de marche', reserveLabel(def)],
    ['Rubis', `${c.jewels}`],
    c.sizeMm
      ? ['Dimensions · hauteur', `${c.sizeMm.map((v) => v.toLocaleString('fr-FR')).join(' × ')} · ${c.heightMm.toLocaleString('fr-FR')} mm`]
      : ['Diamètre · hauteur', `${c.diameterMm.toLocaleString('fr-FR')} · ${c.heightMm.toLocaleString('fr-FR')} mm`],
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
  const r = def.regulator
  const n = (x: number, d = 1) => x.toLocaleString('fr-FR', { maximumFractionDigits: d })
  const rows: [string, string][] =
    r.type === 'spring-drive'
      ? [
          ['Roue glissante', `${n(r.glideHz)} tours/s`],
          ['Quartz de référence', `${n(r.quartzHz, 0)} Hz`],
          ['Trotteuse', 'glisse en continu, sans saut'],
          ['Tours de roue glissante', hud.beats.toLocaleString('fr-FR')],
        ]
      : r.type === 'quartz'
        ? [
            ['Moteur pas à pas', `${n(r.stepsPerSecond)} pas/s`],
            ['Quartz', `${n(r.quartzHz, 0)} Hz`],
            ['Trotteuse', def.hands.seconds ? `1 saut par ${r.stepsPerSecond === 1 ? 'seconde' : `${n(1 / r.stepsPerSecond, 2)} s`}` : 'aucune (heures et minutes)'],
            ['Pas comptés', hud.beats.toLocaleString('fr-FR')],
          ]
        : [
            ['Balancier', `${n(hz)} oscillations/s`],
            ["Roue d'échappement", `${n((hz / r.escapeTeeth) * 60)} tr/min`],
            ['Trotteuse', def.hands.seconds ? `1 tour / 60 s · ${n(def.caliber.vph / 3600)} sauts/s` : 'aucune (heures et minutes)'],
            ['Alternances comptées', hud.beats.toLocaleString('fr-FR')],
          ]
  rows.push(['Temps simulé', `${hud.simTime.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s`])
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
