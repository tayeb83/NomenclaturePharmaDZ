'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { estEmplacement, type Action, type Emplacement, type Outil } from '@/lib/outils-suivi-core'

/** Compte un événement (/admin/outils). Jamais bloquant ; ne transmet ni médicament ni allergie. */
export function suivre(outil: Outil, action: Action, emplacement: Emplacement) {
  try {
    const body = JSON.stringify({ outil, action, emplacement })
    if (navigator.sendBeacon?.('/api/analytics/outil', new Blob([body], { type: 'application/json' }))) return
    fetch('/api/analytics/outil', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
  } catch { /* le suivi ne doit jamais gêner la page */ }
}

const CLE = 'dwadz-outil-de'

/** À appeler au clic sur un accès : compte le clic et retient d'où l'on vient, sans alourdir l'adresse de la page. */
export function noterClic(outil: Outil, de: Emplacement) {
  suivre(outil, 'clic', de)
  try { sessionStorage.setItem(CLE, de) } catch { /* navigation privée */ }
}

/** Provenance laissée par le dernier clic, lue une seule fois ; à défaut, celle d'un lien publié sur Facebook. */
export function lireProvenance(): Emplacement {
  try {
    const de = sessionStorage.getItem(CLE)
    sessionStorage.removeItem(CLE)
    if (estEmplacement(de)) return de
  } catch { /* navigation privée */ }
  // lien publié par la Page (lib/social-core.ts, lienTrace)
  return new URLSearchParams(location.search).get('utm_source') === 'facebook' ? 'facebook' : 'direct'
}

/** Lien vers un outil, dont on compte les clics. */
export function LienOutil({ outil, de, onClick, ...p }: { outil: Outil; de: Emplacement } & React.ComponentProps<typeof Link>) {
  return <Link {...p} onClick={e => { noterClic(outil, de); onClick?.(e) }} />
}

/** Compte « vu » une fois, quand au moins la moitié du bloc apparaît à l'écran. */
export function VuOutil({ outil, de, children, ...p }: { outil: Outil; de: Emplacement } & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const o = new IntersectionObserver(l => {
      if (!l.some(x => x.isIntersecting)) return
      o.disconnect()
      suivre(outil, 'vu', de)
    }, { threshold: 0.5 })
    o.observe(el)
    return () => o.disconnect()
  }, [outil, de])
  return <div ref={ref} {...p}>{children}</div>
}
