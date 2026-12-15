'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Structure 2D d'une substance, servie par PubChem à partir de l'InChIKey. Si PubChem ne connaît pas
 * la clé (404) ou ne répond pas, on n'affiche rien plutôt qu'une image cassée.
 */
export function StructureImage({ src, alt }: { src: string; alt: string }) {
  const [etat, setEtat] = useState<'charge' | 'ok' | 'erreur'>('charge')
  const img = useRef<HTMLImageElement>(null)

  // L'image est dans le HTML serveur : elle peut avoir fini (ou échoué) avant l'hydratation,
  // et onLoad / onError ne se déclenchent alors jamais. On relit son état au montage.
  useEffect(() => {
    const i = img.current
    if (i?.complete) setEtat(i.naturalWidth > 0 ? 'ok' : 'erreur')
  }, [])

  if (etat === 'erreur') return null
  return (
    <figure className={`sms-structure${etat === 'ok' ? ' ok' : ''}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- image externe (PubChem), pas d'optimisation Next */}
      <img
        ref={img}
        src={src}
        alt={alt}
        width={150}
        height={150}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setEtat('ok')}
        onError={() => setEtat('erreur')}
      />
    </figure>
  )
}
