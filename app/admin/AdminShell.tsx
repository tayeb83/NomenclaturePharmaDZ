'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight, Cross, Home, Menu, MessageSquare, Pill, Search } from 'lucide-react'
import type { SidebarCounts } from '@/lib/admin-dashboard'
import Logo from './Logo'
import RechercheRapide from './RechercheRapide'
import { DIRECTS, GROUPES, estActif, type NavItem } from './nav'

const ROLE_LABEL = { owner: 'Propriétaire', admin: 'Administrateur', editor: 'Éditeur' }
export default function AdminShell({
  user,
  counts,
  children,
}: {
  user: { name: string; email: string; role: 'owner' | 'admin' | 'editor' }
  counts: SidebarCounts
  children: React.ReactNode
}) {
  const pathname = usePathname() || ''
  const [menu, setMenu] = useState(false)
  const [pal, setPal] = useState(false)
  const editeur = user.role === 'editor'
  const groupeActif = GROUPES.find(g => g.items.some(i => estActif(i, pathname)))?.title ?? ''
  const [groupe, setGroupe] = useState(groupeActif)
  const initials = (user.name || user.email || 'A').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join('') || 'A'
  const fermerPal = useCallback(() => setPal(false), [])

  // À chaque changement de page : le groupe de la page est ouvert, le menu du téléphone refermé.
  useEffect(() => { setGroupe(groupeActif); setMenu(false) }, [pathname, groupeActif])

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(true) }
      if (e.key === 'Escape') setMenu(false)
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  async function logout() {
    await fetch('/api/admin/logout', { method: 'POST' })
    window.location.href = '/admin'
  }

  const pastille = (n: number) => (n > 0 ? <em>{n}</em> : null)
  const compte = (i: NavItem) => (i.badge ? counts[i.badge] : 0)
  const ouvrirGroupe = (t: string) => { setGroupe(t); setMenu(true) }

  return (
    <div className={`adm-app${menu ? ' open' : ''}`}>
      <header className="adm-topbar">
        <Logo /><b>DwaDZ</b>
        <button type="button" onClick={() => setPal(true)} aria-label="Rechercher"><Search size={20} aria-hidden /></button>
      </header>
      <div className="adm-voile" onClick={() => setMenu(false)} />
      <nav className="adm-side" id="adm-menu" aria-label="Administration" onClick={e => { if ((e.target as HTMLElement).closest('a')) setMenu(false) }}>
        <div className="adm-brand"><Logo /><div><b>DwaDZ</b><small>Administration</small></div></div>
        <button type="button" className="adm-chercher" onClick={() => setPal(true)}><Search size={16} aria-hidden /><span>Rechercher</span><kbd>Ctrl K</kbd></button>
        {DIRECTS.map(i => {
          const on = estActif(i, pathname)
          return <Link key={i.href} href={i.href} className={`adm-nav${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}><i.icon size={18} aria-hidden /><span>{i.label}</span>{pastille(compte(i))}</Link>
        })}
        <hr />
        {GROUPES.map((g, k) => {
          const items = g.items.filter(i => !i.adminOnly || !editeur)
          if (!items.length) return null
          const ouvert = groupe === g.title
          return (
            <div key={g.title}>
              <button type="button" className={`adm-nav${g.title === groupeActif && !ouvert ? ' on' : ''}`} aria-expanded={ouvert} aria-controls={`adm-g${k}`} onClick={() => setGroupe(ouvert ? '' : g.title)}>
                <g.icon size={18} aria-hidden /><span>{g.title}</span>{!ouvert && pastille(items.reduce((s, i) => s + compte(i), 0))}<ChevronRight size={15} aria-hidden className="adm-chev" />
              </button>
              <div className="adm-sous" id={`adm-g${k}`} hidden={!ouvert}>
                {items.map(i => {
                  const on = estActif(i, pathname)
                  return <Link key={i.href} href={i.href} className={`adm-nav${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}><span>{i.label}</span>{pastille(compte(i))}</Link>
                })}
              </div>
            </div>
          )
        })}
        <div className="adm-foot">
          <div className="adm-me">
            <div className="adm-av" aria-hidden>{initials}</div>
            <div>{user.name || ROLE_LABEL[user.role]}<small>{user.email || ROLE_LABEL[user.role]}</small></div>
          </div>
          <div className="adm-foot-l"><a href="/">Site public</a><button type="button" onClick={logout}>Déconnexion</button></div>
        </div>
      </nav>
      <main className="adm-content">{children}</main>
      <nav className="adm-tabs" aria-label="Accès rapide">
        <Link href="/admin" aria-current={pathname === '/admin' ? 'page' : undefined}><Home size={21} aria-hidden />Accueil</Link>
        <button type="button" onClick={() => ouvrirGroupe('Médicaments')}><Pill size={21} aria-hidden />Médicaments</button>
        <button type="button" onClick={() => ouvrirGroupe('Gardes')}><Cross size={21} aria-hidden />Gardes</button>
        <Link href="/admin/avis" aria-current={pathname === '/admin/avis' ? 'page' : undefined}><MessageSquare size={21} aria-hidden />Messages</Link>
        <button type="button" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-controls="adm-menu"><Menu size={21} aria-hidden />Menu</button>
      </nav>
      <RechercheRapide ouverte={pal} fermer={fermerPal} editeur={editeur} />
    </div>
  )
}
