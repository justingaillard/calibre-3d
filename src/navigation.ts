/**
 * Navigation entre les écrans et adresse (hash) de la page.
 *
 *   #/                    vitrine
 *   #/credits             vitrine + écran des crédits
 *   #/montre/<id>         visualiseur du mouvement (lien direct, sans transition)
 *   #/debug/glb?src=…     inspecteur d'un modèle importé
 *   #/atelier             atelier des complications (catalogue)
 *   #/atelier/<id>        une complication : mécanisme animé et fiche
 *
 * Entrer dans un mouvement crée une entrée d'historique : le bouton « Retour » du
 * navigateur referme la montre comme le bouton « Retour à la vitrine ».
 */
import { useViewer, type Screen } from './store'
import { vitrine, watchById } from './watches'
import { ALL_FILTERS, filterCatalog } from './showcase/filter'
import { complicationById } from './complications/catalog'

interface Route {
  screen: Screen
  watchId?: string
  credits?: boolean
  glbSrc?: string
  complicationId?: string | null
}

export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
  if (parts[0] === 'montre' && parts[1] && watchById(parts[1])) return { screen: 'mouvement', watchId: parts[1] }
  if (parts[0] === 'credits') return { screen: 'vitrine', credits: true }
  if (parts[0] === 'debug' && parts[1] === 'glb') return { screen: 'glb', glbSrc: new URLSearchParams(query).get('src') ?? '' }
  if (parts[0] === 'atelier') return { screen: 'atelier', complicationId: parts[1] && complicationById(parts[1]) ? parts[1] : null }
  return { screen: 'vitrine' }
}

function hashOf(st: ReturnType<typeof useViewer.getState>) {
  if (st.screen === 'mouvement') return `#/montre/${encodeURIComponent(st.watchId)}`
  if (st.screen === 'glb') return `#/debug/glb?src=${encodeURIComponent(st.glbSrc ?? '')}`
  if (st.screen === 'atelier') return st.complicationId ? `#/atelier/${encodeURIComponent(st.complicationId)}` : '#/atelier'
  return st.credits ? '#/credits' : '#/'
}

/** Ouvre le mouvement d'une montre de la vitrine (transition animée). */
export function openMovement(id: string) {
  const st = useViewer.getState()
  if (st.screen !== 'vitrine' || st.opening || st.closing || !watchById(id)) return
  st.set({
    opening: id,
    hovered: null,
    credits: false,
    // montre neuve : tout est visible, rien n'est isolé
    selected: null,
    explode: 0,
    xray: false,
    flow: false,
    flowHighlight: null,
    isolate: null,
    hidden: {},
    show: { dial: true, bridges: true, rotor: true },
    tour: null,
    panelOpen: false,
    crownPulled: false,
    setting: 0,
    winding: false,
    wrist: false,
  })
}

/** Referme la montre et revient à la vitrine (transition inverse). */
export function closeToShowcase() {
  const st = useViewer.getState()
  if (st.screen !== 'mouvement' || st.closing) return
  const id = st.watchId
  // la montre doit figurer dans la vitrine filtrée : sinon on élargit les filtres
  let filters = st.filters
  let list = filterCatalog(vitrine, filters)
  if (!list.some((e) => e.id === id)) {
    filters = ALL_FILTERS
    list = filterCatalog(vitrine, filters)
  }
  st.set({
    closing: id,
    filters,
    focusIndex: Math.max(0, list.findIndex((e) => e.id === id)),
    selected: null,
    explode: 0,
    xray: false,
    flow: false,
    flowHighlight: null,
    isolate: null,
    hidden: {},
    show: { dial: true, bridges: true, rotor: true },
    tour: null,
    focus: 'full',
    side: 'bridges',
    panelOpen: false,
    crownPulled: false,
    setting: 0,
    winding: false,
    viewCount: st.viewCount + 1,
  })
}

/** Ouvre l'atelier (catalogue, ou une complication). */
export function openAtelier(id: string | null = null) {
  const st = useViewer.getState()
  if (st.opening || st.closing) return
  st.set({ screen: 'atelier', complicationId: id, credits: false, atelierTab: 'mecanisme', atelierHover: null, panelOpen: false })
}

/** Quitte l'atelier vers la vitrine. */
export function leaveAtelier() {
  useViewer.getState().set({ screen: 'vitrine', complicationId: null, atelierMech: null })
}

/** Synchronise l'état et l'adresse ; renvoie la fonction de nettoyage. */
export function startRouting() {
  const apply = () => {
    const r = parseHash(location.hash)
    const st = useViewer.getState()
    if (r.screen === 'mouvement') {
      if (st.screen !== 'mouvement' || st.watchId !== r.watchId) st.set({ screen: 'mouvement', watchId: r.watchId!, credits: false, opening: null, closing: null })
    } else if (r.screen === 'glb') {
      st.set({ screen: 'glb', glbSrc: r.glbSrc ?? '', credits: false })
    } else if (r.screen === 'atelier') {
      if (st.screen === 'mouvement') st.set({ opening: null, closing: null })
      st.set({ screen: 'atelier', complicationId: r.complicationId ?? null, credits: false })
    } else if (st.screen === 'mouvement') {
      // retour arrière du navigateur depuis le mouvement : la montre se referme
      closeToShowcase()
    } else {
      st.set({ screen: 'vitrine', credits: !!r.credits })
    }
  }
  apply()
  window.addEventListener('hashchange', apply)
  const unsub = useViewer.subscribe((st, prev) => {
    if (st.screen === prev.screen && st.watchId === prev.watchId && st.credits === prev.credits && st.glbSrc === prev.glbSrc && st.complicationId === prev.complicationId) return
    const h = hashOf(st)
    if (location.hash === h) return
    const entering = (st.screen === 'mouvement' && prev.screen !== 'mouvement') || (st.screen === 'atelier' && (prev.screen !== 'atelier' || (!!st.complicationId && st.complicationId !== prev.complicationId)))
    if (entering) history.pushState(null, '', h)
    else history.replaceState(null, '', h)
  })
  return () => {
    window.removeEventListener('hashchange', apply)
    unsub()
  }
}
