'use client'

import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import type { GardeShiftPlaced } from '@/lib/garde'
import { formatHour, formatLongDate, mapsHref, type Lang } from '@/lib/garde-proximite'

const GardeMap = dynamic(() => import('@/app/garde/GardeMap'), { ssr: false })

export type WilayaCommune = { key: string; name: string; nameFr: string; href: string }

type Day = 'today' | 'friday'

const T = {
  fr: {
    today: 'Aujourd’hui',
    friday: (d: string) => `Vendredi ${d}`,
    nextFriday: (d: string) => `Vendredi prochain (${d})`,
    month: 'Planning du mois',
    all: 'Toutes les communes',
    communes: 'Communes',
    pharmacies: (n: number) => `${n} pharmacie${n > 1 ? 's' : ''}`,
    none: (d: string) => `Aucune garde n’est enregistrée pour le ${d}. Consultez le planning du mois de votre commune.`,
    nowOpen: 'Ouverte maintenant',
    allDay: '24h/24',
    call: 'Appeler',
    route: 'Itinéraire',
    commune: 'Toute la commune →',
    whatsapp: 'Partager sur WhatsApp',
    facebook: 'Facebook',
    print: 'Imprimer la liste',
    others: 'Autres wilayas',
    shareTitle: (w: string, d: string) => `Pharmacies de garde à ${w}, ${d}`,
    more: (n: number) => `+ ${n} autres`,
    source: 'Source : listes officielles des Directions de la Santé et de la Population (DSP).',
    report: 'Une erreur ? Signalez-la depuis la page de la commune.',
    pharmacy: 'Pharmacie',
    dateLocale: 'fr-FR',
  },
  ar: {
    today: 'اليوم',
    friday: (d: string) => `الجمعة ${d}`,
    nextFriday: (d: string) => `الجمعة القادمة (${d})`,
    month: 'برنامج الشهر',
    all: 'كل البلديات',
    communes: 'البلديات',
    pharmacies: (n: number) => `${n} صيدلية`,
    none: (d: string) => `لا توجد مناوبة مسجلة يوم ${d}. راجع برنامج الشهر لبلديتك.`,
    nowOpen: 'مفتوحة الآن',
    allDay: '24/24',
    call: 'اتصال',
    route: 'الاتجاهات',
    commune: '← كل البلدية',
    whatsapp: 'مشاركة على واتساب',
    facebook: 'فيسبوك',
    print: 'طباعة القائمة',
    others: 'ولايات أخرى',
    shareTitle: (w: string, d: string) => `صيدليات المناوبة في ${w}، ${d}`,
    more: (n: number) => `+ ${n} أخرى`,
    source: 'المصدر: القوائم الرسمية لمديريات الصحة والسكان.',
    report: 'خطأ؟ أبلغ عنه من صفحة البلدية.',
    pharmacy: 'صيدلية',
    dateLocale: 'ar-DZ',
  },
}

/** Une officine et ses créneaux du jour (une garde de jour et une de nuit font une seule carte). */
type Card = { key: string; shifts: GardeShiftPlaced[] }

function groupCards(shifts: GardeShiftPlaced[]): Map<string, Card[]> {
  const byCommune = new Map<string, Map<string, Card>>()
  for (const s of shifts) {
    const ck = `${s.wilaya_code}|${s.commune_code}`
    const cards = byCommune.get(ck) || new Map<string, Card>()
    byCommune.set(ck, cards)
    const pk = s.pharmacy_id || s.id
    const card = cards.get(pk)
    if (card) card.shifts.push(s)
    else cards.set(pk, { key: pk, shifts: [s] })
  }
  return new Map([...byCommune].map(([k, v]) => [k, [...v.values()]]))
}

function shortDate(date: string, lang: Lang) {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : 'fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)))
}

export function GardeWilayaBody({
  lang, wilayaName, communes, monthHref, today, friday, todayIsFriday, shiftsToday, shiftsFriday, basePath,
}: {
  lang: Lang
  wilayaName: string
  communes: WilayaCommune[]
  monthHref: string | null
  today: string
  friday: string
  todayIsFriday: boolean
  shiftsToday: GardeShiftPlaced[]
  shiftsFriday: GardeShiftPlaced[]
  basePath: string
}) {
  const t = T[lang]
  const [day, setDay] = useState<Day>('today')
  const [commune, setCommune] = useState<string>('')
  // L'heure courante n'est connue qu'après le montage : le HTML servi (mis en
  // cache) ne dépend pas de l'instant du rendu.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])

  const shifts = day === 'today' ? shiftsToday : shiftsFriday
  const date = day === 'today' ? today : friday
  const cards = useMemo(() => groupCards(shifts), [shifts])
  const visible = commune ? communes.filter(c => c.key === commune) : communes
  const name = (s: GardeShiftPlaced) => (lang === 'ar' ? s.name_ar || s.name_fr : s.name_fr || s.name_ar) || t.pharmacy
  const address = (s: GardeShiftPlaced) => (lang === 'ar' ? s.address_ar || s.address_fr : s.address_fr || s.address_ar) || ''
  const pins = useMemo(
    () => (commune ? shifts.filter(s => `${s.wilaya_code}|${s.commune_code}` === commune) : shifts),
    [shifts, commune],
  )
  const hasMap = pins.some(s => s.lat != null && s.lng != null)

  const hoursLabel = (s: GardeShiftPlaced) => {
    const span = new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()
    return span >= 23 * 3600_000 ? t.allDay : `${formatHour(s.starts_at)}–${formatHour(s.ends_at)}`
  }
  const isOpen = (s: GardeShiftPlaced) =>
    now != null && new Date(s.starts_at).getTime() <= now && new Date(s.ends_at).getTime() > now

  const share = (target: 'whatsapp' | 'facebook') => {
    const url = window.location.href.split('#')[0]
    if (target === 'facebook') {
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank', 'noopener,noreferrer')
      return
    }
    const names = [...new Set(shiftsToday.map(s => name(s)))]
    const list = names.slice(0, 6).map(n => `• ${n}`).join('\n')
    const extra = names.length > 6 ? `\n${t.more(names.length - 6)}` : ''
    const text = `${t.shareTitle(wilayaName, formatLongDate(today, lang))}\n${list}${extra}\n${url}`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <div className="gx-tabs" role="tablist" aria-label={wilayaName}>
          <button type="button" role="tab" className="gx-tab" aria-selected={day === 'today'} onClick={() => setDay('today')}>{t.today}</button>
          <button type="button" role="tab" className="gx-tab" aria-selected={day === 'friday'} onClick={() => setDay('friday')}>
            {todayIsFriday ? t.nextFriday(shortDate(friday, lang)) : t.friday(shortDate(friday, lang))}
          </button>
          {monthHref && <a className="gx-tab" href={monthHref}>{t.month}</a>}
        </div>
        <div className="gx-actions">
          <button type="button" className="gx-btn gx-btn-wa" onClick={() => share('whatsapp')}>{t.whatsapp}</button>
          <button type="button" className="gx-btn gx-btn-fb" onClick={() => share('facebook')}>{t.facebook}</button>
          <button type="button" className="gx-btn gx-btn-ghost" onClick={() => window.print()}>{t.print}</button>
        </div>
      </div>

      <div className="gx-layout">
        <aside className="gx-side">
          {communes.length > 1 && (
            <nav className="gx-box gx-communes" aria-label={t.communes}>
              <div className="gx-kicker" style={{ padding: '6px 10px' }}>{t.communes}</div>
              <a href="#" className={commune === '' ? 'is-current' : ''} onClick={e => { e.preventDefault(); setCommune('') }}>
                <span>{t.all}</span><span className="gx-count">{cards.size ? [...cards.values()].reduce((n, c) => n + c.length, 0) : 0}</span>
              </a>
              {communes.map(c => (
                <a
                  key={c.key}
                  href={c.href}
                  className={commune === c.key ? 'is-current' : ''}
                  onClick={e => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); setCommune(c.key) } }}
                >
                  <span>{c.name}</span><span className="gx-count">{cards.get(c.key)?.length ?? 0}</span>
                </a>
              ))}
            </nav>
          )}
          <a className="gx-cta" href={basePath} style={{ flex: 'none' }}>
            <span>{t.others}</span><span aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span>
          </a>
        </aside>

        <div className="gx-main">
          {hasMap && (
            <div className="gx-map">
              <GardeMap userPos={null} pins={pins} lang={lang} />
            </div>
          )}

          {shifts.length === 0 && <p className="gx-note">{t.none(formatLongDate(date, lang))}</p>}

          {visible.map(c => {
            const list = cards.get(c.key) || []
            if (!list.length) return null
            return (
              <section key={c.key} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                  <h2 className="gx-h2">{c.name} <small>· {t.pharmacies(list.length)}</small></h2>
                  <a href={c.href} style={{ fontSize: 14, fontWeight: 700 }}>{t.commune}</a>
                </div>
                <ul className="gx-grid">
                  {list.map(card => {
                    const s = card.shifts[0]
                    const open = card.shifts.some(isOpen)
                    return (
                      <li key={card.key} className="gx-card">
                        <div className="gx-card-top">
                          <span className="gx-name">{name(s)}</span>
                          <span style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                            {card.shifts.map(x => <span key={x.id} className="gx-hours" dir="ltr">{hoursLabel(x)}</span>)}
                          </span>
                        </div>
                        {address(s) && <div className="gx-sub">{address(s)}</div>}
                        {open && day === 'today' && <div style={{ fontSize: 13, fontWeight: 700, color: '#065f46' }}>● {t.nowOpen}</div>}
                        <div className="gx-links">
                          {s.phone_e164 && <a href={`tel:${s.phone_e164}`}>{t.call} <span dir="ltr" style={{ fontWeight: 500 }}>{s.phone_e164}</span></a>}
                          <a href={mapsHref(s)} target="_blank" rel="noopener noreferrer">{t.route}</a>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}

          <div className="gx-foot"><span>{t.source}</span><span>{t.report}</span></div>
        </div>
      </div>
    </>
  )
}
