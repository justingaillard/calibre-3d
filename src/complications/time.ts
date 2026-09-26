/** Temps de l'atelier : t = secondes depuis l'époque ; tout le calendrier se lit en heure LOCALE. */

export interface LocalTime {
  date: Date
  /** Secondes depuis minuit (heure locale), 0 ≤ s < 86 400. */
  s: number
  /** Numéro du jour local (jours depuis l'époque, en heure locale). */
  day: number
}

export function localTime(t: number): LocalTime {
  const date = new Date(t * 1000)
  const s = date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds() + date.getMilliseconds() / 1000
  const day = Math.floor((t * 1000 - date.getTimezoneOffset() * 60000) / 86400000)
  return { date, s, day }
}

export const DAY = 86400

/** « dans 5 h 12 min » */
export function durationFr(sec: number) {
  if (sec < 60) return `${Math.max(0, Math.round(sec))} s`
  const m = Math.floor(sec / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h} h ${String(m % 60).padStart(2, '0')}`
  return `${Math.floor(h / 24)} j ${h % 24} h`
}

export const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
