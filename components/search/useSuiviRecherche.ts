import { useEffect } from 'react'

/** Attente après la dernière frappe : « parac » n'est pas une recherche, « paracetamol » oui. */
const PAUSE_MS = 2000
/** Une saisie n'est comptée qu'une fois par visite. */
const envoyees = new Set<string>()

/** Signale une recherche terminée à /api/analytics/recherche, qui juge si elle a abouti. Jamais bloquant. */
export function useSuiviRecherche(saisie: string, prete: boolean): void {
  const q = saisie.trim().toLowerCase()
  useEffect(() => {
    if (!prete || q.length < 3 || envoyees.has(q)) return
    const t = setTimeout(() => {
      envoyees.add(q)
      const body = JSON.stringify({ q })
      try {
        if (navigator.sendBeacon?.('/api/analytics/recherche', new Blob([body], { type: 'application/json' }))) return
        fetch('/api/analytics/recherche', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
      } catch { /* statistiques facultatives */ }
    }, PAUSE_MS)
    return () => clearTimeout(t)
  }, [q, prete])
}
