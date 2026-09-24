import { useEffect, useState } from 'react'
import { Viewer } from './scene/Viewer'
import { watchById } from './watches'
import { ControlBar } from './ui/ControlBar'
import { SidePanel } from './ui/SidePanel'
import { ToolDock } from './ui/ToolDock'
import { FlowLegend, PartCard, TourCard } from './ui/Cards'
import { useViewer } from './store'
import { ticker } from './audio/ticker'

export function App() {
  const def = watchById('generic-2824')!
  const sound = useViewer((s) => s.sound)
  const [hint, setHint] = useState(true)
  useEffect(() => {
    ticker.enabled = sound
  }, [sound])
  useEffect(() => {
    const unlock = () => {
      ticker.unlock()
      setHint(false)
    }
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
      if (e.target instanceof HTMLInputElement) return
      if (e.code === 'Space') {
        e.preventDefault()
        s.set({ playing: !s.playing })
      } else if (e.key === 'ArrowRight' || e.key === '.') s.set({ stepCount: s.stepCount + 1, playing: false })
      else if (e.key === 'Escape') s.set({ selected: null, isolate: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="relative h-full w-full select-none">
      <Viewer def={def} />
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] sm:p-6">
        <div>
          <div className="font-serif text-2xl tracking-[0.32em] text-gold-soft sm:text-3xl">CALIBRE</div>
          <div className="mt-1 text-[11px] uppercase tracking-[0.2em] text-mute">
            {def.model.name} · {def.caliber.name}
          </div>
        </div>
      </header>
      <div
        className={`pointer-events-none absolute left-1/2 top-[18%] -translate-x-1/2 rounded-full border border-line bg-panel px-4 py-2 text-xs text-mute backdrop-blur transition-opacity duration-700 ${hint ? 'opacity-100' : 'opacity-0'}`}
      >
        Faites tourner la montre en la faisant glisser · pincez ou molette pour zoomer
      </div>
      <SidePanel def={def} />
      <PartCard />
      <FlowLegend />
      <TourCard />
      <ToolDock />
      <ControlBar />
    </div>
  )
}
