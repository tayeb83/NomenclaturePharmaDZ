'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMemo, useState } from 'react'
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher'
import { AvisLien } from '@/components/avis/AvisAcces'
import { noterClic } from '@/components/verifier/suivi'
import type { Outil } from '@/lib/outils-suivi-core'
import { useLanguage } from '@/components/i18n/LanguageProvider'

type NavLink = {
  type: 'link'
  href: string
  label: string
  /** Additional path prefixes that should also mark this link as active. */
  match?: string[]
  /** Path prefixes that must NOT mark this link as active (owned by another link). */
  exclude?: string[]
  /** outil dont on compte les clics (/admin/outils) */
  outil?: Outil
}
type NavDropdown = {
  type: 'dropdown'
  id: string
  label: string
  /** liens rangés par groupe (titre affiché au-dessus de chaque groupe) */
  groups: { title: string; links: { href: string; label: string; outil?: Outil }[] }[]
}
type NavItem = NavLink | NavDropdown

function isActiveHref(pathname: string, href: string, match?: string[], exclude?: string[]) {
  if (pathname === href) return true
  if ((exclude || []).some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))) return false
  return (match || []).some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

export function Nav({ currentVersion, isAdmin }: { currentVersion?: string | null; isAdmin?: boolean }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [openDropdown, setOpenDropdown] = useState<string | null>(null)
  const { lang } = useLanguage()

  const navItems = useMemo<NavItem[]>(() => {
    const fr = lang !== 'ar'
    // Barre : les 4 tâches les plus fréquentes. Tout le reste est rangé dans « Plus », par groupe.
    return [
      {
        type: 'link',
        href: '/recherche',
        label: fr ? 'Médicaments' : 'الأدوية',
      },
      {
        type: 'link',
        href: '/pharmacie-de-garde',
        label: fr ? 'Pharmacies de garde' : 'صيدليات المناوبة',
        match: ['/pharmacie-de-garde', '/garde', '/ar/pharmacie-de-garde'],
      },
      {
        type: 'link',
        href: '/verifier-ordonnance',
        label: fr ? 'Interactions' : 'التداخلات',
        outil: 'interactions',
      },
      {
        type: 'link',
        href: '/alertes',
        label: fr ? 'Alertes' : 'التنبيهات',
        match: ['/alertes', '/retraits'],
      },
      {
        type: 'dropdown',
        id: 'plus',
        label: fr ? 'Plus' : 'المزيد',
        groups: [
          {
            title: fr ? 'Données' : 'البيانات',
            links: [
              { href: '/observatoire', label: fr ? '📊 Observatoire' : '📊 المرصد' },
              { href: '/diff', label: fr ? '🆕 Nouveautés' : '🆕 المستجدات' },
              { href: '/classes-therapeutiques', label: fr ? '🧬 Classes ATC' : '🧬 الأصناف العلاجية' },
              { href: '/specialites', label: fr ? '🗂️ Spécialités' : '🗂️ التخصصات' },
            ],
          },
          {
            title: fr ? 'Services' : 'الخدمات',
            links: [
              { href: '/verifier-allergie', label: fr ? '🩺 Vérifier une allergie' : '🩺 التحقق من حساسية', outil: 'allergie' },
              { href: '/outils/comparateur-medicaments', label: fr ? '⚖️ Comparateur de médicaments' : '⚖️ مقارنة دواءين', outil: 'comparateur' },
              { href: '/substitution', label: fr ? '♻️ Substitution générique' : '♻️ الاستبدال الجنيس' },
              { href: '/pharmacies', label: fr ? '📍 Annuaire des pharmacies' : '📍 دليل الصيدليات' },
              { href: '/outils', label: fr ? '🧰 Outils' : '🧰 الأدوات' },
              { href: '/application', label: fr ? '📲 Application' : '📲 التطبيق' },
              { href: '/pro', label: fr ? '💼 Espace Pro' : '💼 الفضاء المهني' },
            ],
          },
          {
            title: fr ? 'Apprendre' : 'التعلّم',
            links: [
              { href: '/articles', label: fr ? '📰 Articles' : '📰 المقالات' },
              { href: '/videos', label: fr ? '🎬 Vidéos' : '🎬 فيديوهات' },
              { href: '/training', label: fr ? '✍️ Training QCM' : '✍️ تدريب QCM' },
              { href: '/graphe', label: fr ? '🕸️ Graphes' : '🕸️ الرسوم البيانية' },
            ],
          },
          {
            title: 'DwaDZ',
            links: [
              { href: '/a-propos', label: fr ? 'ℹ️ À propos' : 'ℹ️ حول المنصة' },
              { href: '/contact', label: fr ? '✉️ Contact' : '✉️ اتصل بنا' },
              // Fonctions en cours d'essai et administration : réservées à l'admin
              ...(isAdmin ? [
                { href: '/lab', label: fr ? '🧪 Lab' : '🧪 المختبر' },
                { href: '/admin', label: fr ? '🛠 Admin' : '🛠 الإدارة' },
              ] : []),
            ],
          },
        ],
      },
    ]
  }, [isAdmin, lang])

  const close = () => { setOpen(false); setOpenDropdown(null) }
  const surClic = (outil?: Outil) => { if (outil) noterClic(outil, 'menu'); close() }

  return (
    <nav className="site-nav">
      <div className="site-nav-inner">
        {/* Logo */}
        <Link href="/" className="site-nav-logo" onClick={close}>
          <Image src="/dwadz-logo.svg" alt="Logo DwaDZ" width={42} height={42} className="site-nav-logo-icon" />
          <div>
            <div className="site-nav-logo-text">DwaDZ</div>
            <div className="site-nav-logo-sub">DwaDZ… كلش على دوا البلاد</div>
          </div>
        </Link>

        {/* Mobile toggle */}
        <button
          className="site-nav-mobile-toggle"
          onClick={() => setOpen(p => !p)}
          aria-label="Menu"
        >
          {open ? '✕' : '☰'}
        </button>

        {/* Nav items */}
        <ul className={`site-nav-tabs${open ? ' open' : ''}`} role="tablist">
          {navItems.map(item => {
            if (item.type === 'link') {
              const isActive = isActiveHref(pathname, item.href, item.match, item.exclude)
              return (
                <li key={item.href} className="site-nav-item">
                  <Link
                    href={item.href}
                    className={`site-nav-link${isActive ? ' active' : ''}`}
                    onClick={() => surClic(item.outil)}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              )
            }

            const isGroupActive = item.groups.some(g => g.links.some(l => isActiveHref(pathname, l.href)))
            const isOpen = openDropdown === item.id

            return (
              <li key={item.id} className={`site-nav-item site-nav-dropdown${isOpen ? ' open' : ''}`}>
                <button
                  type="button"
                  className={`site-nav-link${isGroupActive ? ' active' : ''}`}
                  onClick={() => setOpenDropdown(p => p === item.id ? null : item.id)}
                  aria-expanded={isOpen}
                >
                  {item.label} <span className="site-nav-caret">▾</span>
                </button>
                <div className="site-nav-dropdown-menu site-nav-mega">
                  {item.groups.map(g => (
                    <div key={g.title} className="site-nav-group">
                      <div className="site-nav-group-title">{g.title}</div>
                      {g.links.map(l => {
                        const isActive = isActiveHref(pathname, l.href)
                        // L'admin a son propre layout : rechargement complet (voir app/layout.tsx).
                        const Lien = l.href === '/admin' ? 'a' : Link
                        return (
                          <Lien
                            key={l.href}
                            href={l.href}
                            className={`site-nav-dropdown-item${isActive ? ' active' : ''}`}
                            onClick={() => surClic(l.outil)}
                            aria-current={isActive ? 'page' : undefined}
                          >
                            {l.label}
                          </Lien>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </li>
            )
          })}
          <li className="site-nav-item av-menu">
            <AvisLien className="av-or" onOuvrir={close}>💬 {lang === 'ar' ? 'رأيكم' : 'Votre avis'}</AvisLien>
          </li>
        </ul>

        {/* Right side */}
        <div className="site-nav-right">
          <AvisLien className="av-or av-nav">💬 {lang === 'ar' ? 'رأيكم' : 'Votre avis'}</AvisLien>
          <LanguageSwitcher />
        </div>
      </div>
    </nav>
  )
}
