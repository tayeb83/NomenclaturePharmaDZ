'use client'

import { useEffect } from 'react'

/**
 * Déplie les <details> visés pendant l'impression (bouton « Imprimer » ou Ctrl+P), puis
 * referme ceux qu'il a ouverts. Le CSS seul ne suffit pas : les navigateurs n'impriment pas
 * le contenu d'un <details> fermé.
 */
export function DeplierImpression({ selecteur }: { selecteur: string }) {
  useEffect(() => {
    let ouverts: HTMLDetailsElement[] = []
    const avant = () => {
      const fermes = [...document.querySelectorAll<HTMLDetailsElement>(selecteur)].filter(d => !d.open)
      fermes.forEach(d => { d.open = true })
      ouverts = [...ouverts, ...fermes] // beforeprint peut arriver deux fois avant afterprint
    }
    const apres = () => {
      ouverts.forEach(d => { d.open = false })
      ouverts = []
    }
    window.addEventListener('beforeprint', avant)
    window.addEventListener('afterprint', apres)
    return () => {
      window.removeEventListener('beforeprint', avant)
      window.removeEventListener('afterprint', apres)
    }
  }, [selecteur])
  return null
}
