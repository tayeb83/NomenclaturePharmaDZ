import { BarChart3, Cross, GraduationCap, Home, MessageSquare, MousePointerClick, Pill, Search, Settings, TrendingUp, type LucideIcon } from 'lucide-react'
import type { SidebarCounts } from '@/lib/admin-dashboard'

export type NavItem = { label: string; href: string; badge?: keyof SidebarCounts; adminOnly?: boolean; exact?: boolean; mots?: string }
export type NavGroup = { title: string; icon: LucideIcon; items: NavItem[] }

/** `mots` : termes sous lesquels la recherche rapide doit aussi trouver la page. */
export const DIRECTS: (NavItem & { icon: LucideIcon })[] = [
  { label: 'Tableau de bord', href: '/admin', icon: Home, exact: true, mots: 'accueil' },
  { label: 'Audience', href: '/admin/analytics', icon: BarChart3, mots: 'visites visiteurs statistiques' },
  { label: 'Recherches', href: '/admin/recherches', icon: Search, badge: 'recherches', mots: 'sans résultat synonymes' },
  { label: 'Usage des outils', href: '/admin/outils', icon: MousePointerClick, mots: 'clics interactions allergie comparateur vérifier ordonnance' },
  { label: 'Agent SEO', href: '/admin/seo', icon: TrendingUp, mots: 'google search console référencement titres' },
]

export const GROUPES: NavGroup[] = [
  {
    title: 'Médicaments', icon: Pill,
    items: [
      { label: 'Import et archive', href: '/admin/import', adminOnly: true, mots: 'importer nomenclature version' },
      { label: 'PPA (prix)', href: '/admin/ppa' },
      { label: 'Spécialités', href: '/admin/specialites' },
      { label: 'Monographies DCI', href: '/admin/monographies' },
      { label: 'RCP', href: '/admin/rcp', mots: 'anpp cim-11' },
      { label: 'NAQESS (accès)', href: '/admin/acces' },
      { label: 'Interactions', href: '/admin/interactions', exact: true, mots: 'ansm' },
      { label: 'Interactions à relire', href: '/admin/interactions/veille', mots: 'veille' },
    ],
  },
  {
    title: 'Gardes', icon: Cross,
    items: [
      { label: 'Géocodage', href: '/admin/garde', exact: true, mots: 'pharmacies gps carte' },
      { label: 'Signalements', href: '/admin/garde/signalements', badge: 'gardeReports', mots: 'gardes' },
      { label: 'Publier les gardes', href: '/admin/garde/publication', mots: 'facebook planning' },
      { label: 'Export imprimable', href: '/admin/garde/export', mots: 'gardes pdf' },
    ],
  },
  {
    title: 'Training QCM', icon: GraduationCap,
    items: [
      { label: 'Demandes d’accès', href: '/admin/training', exact: true, badge: 'trainingPending', mots: 'training' },
      { label: 'Relecture des questions', href: '/admin/training/questions', mots: 'qcm' },
      { label: 'Statistiques', href: '/admin/training/stats', mots: 'training suivi' },
    ],
  },
  {
    title: 'Communication', icon: MessageSquare,
    items: [
      { label: 'Messages des visiteurs', href: '/admin/avis', badge: 'avisNouveaux', mots: 'avis' },
      { label: 'Demandes de médicaments', href: '/admin/demandes' },
      { label: 'Articles', href: '/admin/articles' },
      { label: 'Publications Facebook', href: '/admin/social' },
      { label: 'Vidéos', href: '/admin/videos' },
    ],
  },
  {
    title: 'Réglages', icon: Settings,
    items: [
      { label: 'Comptes admin', href: '/admin/comptes', adminOnly: true },
      { label: 'Graphes et PDF', href: '/admin/graphe', adminOnly: true, mots: 'abonnements' },
    ],
  },
]

export const estActif = (i: NavItem, pathname: string) => pathname === i.href || (!i.exact && pathname.startsWith(`${i.href}/`))
