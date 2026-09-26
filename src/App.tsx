import { useEffect, useState } from 'react'
import { Stage } from './scene/Viewer'
import { vitrine, watchById } from './watches'
import type { WatchDefinition } from './engine/types'
import { ControlBar } from './ui/ControlBar'
import { SidePanel } from './ui/SidePanel'
import { ToolDock } from './ui/ToolDock'
import { FlowLegend, PartCard, TourCard } from './ui/Cards'
import { ShowcaseUI } from './ui/ShowcaseUI'
import { Credits } from './ui/Credits'
import { AtelierUI } from './ui/Atelier'
import { GlbDebugPanel } from './showcase/GlbDebug'
import { filterCatalog } from './showcase/filter'
import { useViewer } from './store'
import { ticker } from './audio/ticker'
import { closeToShowcase, openMovement, startRouting } from './navigation'

export function App() {
  const screen = useViewer((s) => s.screen)
  const watchId = useViewer((s) => s.watchId)
  const credits = useViewer((s) => s.credits)
  const glbSrc = useViewer((s) => s.glbSrc)
  const sound = useViewer((s) => s.sound)
  const def = screen === 'mouvement' ? watchById(watchId) : undefined

  useEffect(() => startRouting(), [])
  useEffect(() => {
    ticker.enabled = sound
  }, [sound])
  useEffect(() => {
    const unlock = () => ticker.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useViewer.getState()
      const t = e.target as HTMLElement | null
      if (t?.closest('input, select, textarea')) return
      // Entrée et Espace appartiennent au bouton qui a le focus
      if ((e.key === 'Enter' || e.code === 'Space') && t?.closest('button, a')) return
      if (s.screen === 'vitrine') {
        if (s.opening || s.closing || s.credits) return
        const list = filterCatalog(vitrine, s.filters)
        if (e.key === 'ArrowRight') s.set({ focusIndex: Math.min(list.length - 1, s.focusIndex + 1), hovered: null })
        else if (e.key === 'ArrowLeft') s.set({ focusIndex: Math.max(0, s.focusIndex - 1), hovered: null })
        else if (e.key === 'Enter' && list[s.focusIndex]) openMovement(list[s.focusIndex].id)
        return
      }
      if (s.screen !== 'mouvement' || s.closing) return
      if (e.code === 'Space') {
        e.preventDefault()
        s.set({ playing: !s.playing })
      } else if (e.key === 'ArrowRight' || e.key === '.') s.set({ stepCount: s.stepCount + 1, playing: false })
      else if (e.key === 'Escape') {
        if (s.selected || s.isolate || s.tour !== null) s.set({ selected: null, isolate: null })
        else closeToShowcase()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="relative h-full w-full select-none">
      <Stage />
      {screen === 'vitrine' && (
        <>
          <ShowcaseUI />
          <Hint key="vitrine" text="Glissez pour parcourir la vitrine · touchez la montre du centre pour l’ouvrir" />
          {credits && <Credits />}
        </>
      )}
      {def && <MovementUI key={def.id} def={def} />}
      {screen === 'glb' && <GlbDebugPanel src={glbSrc ?? ''} />}
      {screen === 'atelier' && <AtelierUI />}
    </div>
  )
}

/** Interface du visualiseur de mouvement. */
function MovementUI({ def }: { def: WatchDefinition }) {
  const closing = useViewer((s) => !!s.closing)
  return (
    <div className={`fade-in transition-opacity duration-500 ${closing ? 'pointer-events-none opacity-0' : ''}`}>
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-3 p-4 pt-[max(1rem,env(safe-area-inset-top))] sm:p-6">
        <button
          onClick={closeToShowcase}
          aria-label="Retour à la vitrine"
          className="pointer-events-auto mt-0.5 flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-panel px-3 text-xs text-[#d9d4cb] backdrop-blur-xl transition hover:border-gold/40 hover:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          <span className="max-sm:hidden">Retour à la vitrine</span>
          <span className="sm:hidden">Vitrine</span>
        </button>
        <div className="min-w-0">
          <div className="font-serif text-2xl tracking-[0.32em] text-gold-soft sm:text-3xl">CALIBRE</div>
          <div className="mt-1 truncate text-[11px] uppercase tracking-[0.2em] text-mute max-sm:max-w-[42vw]">
            {[def.model.brand, def.model.name].filter(Boolean).join(' ')} · {def.caliber.name}
          </div>
        </div>
      </header>
      <Hint text="Faites tourner la montre en la faisant glisser · pincez ou molette pour zoomer" />
      <SidePanel def={def} />
      <PartCard />
      <FlowLegend />
      <TourCard />
      <ToolDock />
      <ControlBar />
    </div>
  )
}

/** Indication d'usage : disparaît au premier geste. */
function Hint({ text }: { text: string }) {
  const [on, setOn] = useState(true)
  useEffect(() => {
    const off = () => setOn(false)
    const t = setTimeout(off, 8000)
    window.addEventListener('pointerdown', off)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointerdown', off)
    }
  }, [])
  return (
    <div
      className={`pointer-events-none absolute left-1/2 top-[22%] w-max max-w-[90vw] -translate-x-1/2 rounded-full border border-line bg-panel px-4 py-2 text-center text-xs text-mute backdrop-blur transition-opacity duration-700 ${on ? 'opacity-100' : 'opacity-0'}`}
    >
      {text}
    </div>
  )
}
