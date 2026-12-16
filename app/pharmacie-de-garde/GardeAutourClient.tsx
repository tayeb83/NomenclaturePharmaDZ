'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import type { GardeCoverageEntry } from '@/lib/db-types'
import { slugify } from '@/lib/slug'
import { formatDistance, formatHour, mapsHref, type Lang } from '@/lib/garde-proximite'

const GardeMap = dynamic(() => import('@/app/garde/GardeMap'), { ssr: false })

type Item = {
  distanceKm: number
  id: string
  pharmacy_id: string | null
  name_fr: string | null
  name_ar: string | null
  address_fr: string | null
  address_ar: string | null
  phone_e164: string | null
  lat: number | null
  lng: number | null
  starts_at: string
  ends_at: string
  wilaya_code: string
  commune_code: string
}

type ApiResult = { status: 'open' | 'upcoming' | 'none'; items: Item[]; maxKm: number }

type Status = 'idle' | 'locating' | 'denied' | 'unsupported' | 'loading' | 'done' | 'error'

const T = {
  fr: {
    h1: 'La pharmacie de garde la plus proche',
    liveOpen: 'En garde maintenant',
    liveUpcoming: 'Prochaines gardes aujourd’hui',
    intro: 'Autorisez la localisation : DwaDZ classe les pharmacies de garde par distance, d’après les listes officielles des DSP. Votre position n’est pas enregistrée.',
    locate: 'Me localiser',
    relocate: 'Actualiser ma position',
    locating: 'Localisation…',
    loading: 'Recherche des gardes…',
    denied: 'La localisation est refusée ou indisponible. Choisissez votre commune :',
    unsupported: 'Votre navigateur ne permet pas la localisation. Choisissez votre commune :',
    error: 'Impossible de charger les pharmacies de garde. Réessayez dans un instant.',
    orPick: 'Ou choisissez votre commune',
    pick: 'Choisir une commune…',
    see: 'Voir',
    nearest: 'La plus proche',
    nextOne: 'Prochaine garde',
    from: (h: string) => `à partir de ${h}`,
    until: (h: string) => `jusqu’à ${h}`,
    asCrow: 'à vol d’oiseau',
    call: 'Appeler',
    route: 'Itinéraire',
    share: 'Partager',
    copied: 'Lien copié',
    noPhone: 'Téléphone non publié',
    then: 'Ensuite, par distance',
    none: (km: number) => `Aucune pharmacie de garde localisée à moins de ${km} km. DwaDZ ne couvre pas encore votre zone, ou ses pharmacies ne sont pas encore placées sur la carte.`,
    allWilayas: 'Voir les wilayas couvertes',
    commune: 'Toute la garde de la commune',
    generic: 'Besoin d’un médicament précis ?',
    genericCta: 'Vérifier son générique',
    allOf: (w: string) => `Toutes les gardes de ${w}`,
    allOfSub: 'Aujourd’hui, vendredi, le mois',
    source: 'Source : listes officielles des Directions de la Santé et de la Population (DSP).',
    missing: 'Certaines pharmacies ne sont pas encore placées sur la carte : la liste de votre commune reste complète.',
    shareText: (n: string, d: string) => `Pharmacie de garde la plus proche : ${n} (${d}) — DwaDZ`,
    hubPath: '/pharmacie-de-garde',
    pharmacy: 'Pharmacie',
  },
  ar: {
    h1: 'أقرب صيدلية مناوبة',
    liveOpen: 'مناوبة الآن',
    liveUpcoming: 'المناوبات القادمة اليوم',
    intro: 'اسمح بتحديد الموقع: يرتّب DwaDZ صيدليات المناوبة حسب المسافة، اعتمادًا على القوائم الرسمية لمديريات الصحة. لا يُحفظ موقعك.',
    locate: 'حدّد موقعي',
    relocate: 'تحديث موقعي',
    locating: 'جارٍ تحديد الموقع…',
    loading: 'جارٍ البحث عن المناوبات…',
    denied: 'تم رفض تحديد الموقع أو أنه غير متاح. اختر بلديتك:',
    unsupported: 'متصفحك لا يدعم تحديد الموقع. اختر بلديتك:',
    error: 'تعذّر تحميل صيدليات المناوبة. أعد المحاولة بعد قليل.',
    orPick: 'أو اختر بلديتك',
    pick: 'اختر بلدية…',
    see: 'عرض',
    nearest: 'الأقرب',
    nextOne: 'المناوبة القادمة',
    from: (h: string) => `ابتداءً من ${h}`,
    until: (h: string) => `حتى ${h}`,
    asCrow: 'في خط مستقيم',
    call: 'اتصال',
    route: 'الاتجاهات',
    share: 'مشاركة',
    copied: 'تم نسخ الرابط',
    noPhone: 'الهاتف غير منشور',
    then: 'ثم حسب المسافة',
    none: (km: number) => `لا توجد صيدلية مناوبة محددة على الخريطة في حدود ${km} كم. DwaDZ لا يغطي منطقتك بعد، أو أن صيدلياتها لم توضع على الخريطة بعد.`,
    allWilayas: 'عرض الولايات المغطاة',
    commune: 'كل مناوبات البلدية',
    generic: 'تبحث عن دواء معيّن؟',
    genericCta: 'تحقّق من الدواء الجنيس',
    allOf: (w: string) => `كل مناوبات ${w}`,
    allOfSub: 'اليوم، الجمعة، الشهر',
    source: 'المصدر: القوائم الرسمية لمديريات الصحة والسكان.',
    missing: 'بعض الصيدليات لم توضع على الخريطة بعد: قائمة بلديتك تبقى كاملة.',
    shareText: (n: string, d: string) => `أقرب صيدلية مناوبة: ${n} (${d}) — DwaDZ`,
    hubPath: '/ar/pharmacie-de-garde',
    pharmacy: 'صيدلية',
  },
}

function nowLabel(lang: Lang) {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : 'fr-FR', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers',
  }).format(new Date())
}

export function GardeAutourClient({ lang, coverage }: { lang: Lang; coverage: GardeCoverageEntry[] }) {
  const t = T[lang]
  const [status, setStatus] = useState<Status>('idle')
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null)
  const [result, setResult] = useState<ApiResult | null>(null)
  const [clock, setClock] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setClock(nowLabel(lang))
    const id = setInterval(() => setClock(nowLabel(lang)), 30_000)
    return () => clearInterval(id)
  }, [lang])

  const places = useMemo(() => {
    const map = new Map<string, GardeCoverageEntry>()
    coverage.forEach(c => map.set(`${c.wilaya_code}|${c.commune_code}`, c))
    return map
  }, [coverage])

  const placeOf = (it: Item) => places.get(`${it.wilaya_code}|${it.commune_code}`)
  const placeName = (c: GardeCoverageEntry | undefined) =>
    !c ? '' : lang === 'ar' ? c.commune_name_ar || c.commune_name_fr : c.commune_name_fr
  const wilayaName = (c: GardeCoverageEntry | undefined) =>
    !c ? '' : lang === 'ar' ? c.wilaya_name_ar || c.wilaya_name_fr : c.wilaya_name_fr
  const communeHref = (c: GardeCoverageEntry) => `${t.hubPath}/${slugify(c.wilaya_name_fr)}/${slugify(c.commune_name_fr)}`
  const wilayaHref = (c: GardeCoverageEntry) => `${t.hubPath}/${slugify(c.wilaya_name_fr)}`
  const name = (it: Item) => (lang === 'ar' ? it.name_ar || it.name_fr : it.name_fr || it.name_ar) || t.pharmacy
  const address = (it: Item) => (lang === 'ar' ? it.address_ar || it.address_fr : it.address_fr || it.address_ar) || ''

  const search = useCallback(async (p: { lat: number; lng: number }) => {
    setStatus('loading')
    try {
      const res = await fetch(`/api/garde/autour?lat=${p.lat.toFixed(4)}&lng=${p.lng.toFixed(4)}`)
      if (!res.ok) throw new Error()
      setResult(await res.json())
      setStatus('done')
    } catch {
      setStatus('error')
    }
  }, [])

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) { setStatus('unsupported'); return }
    setStatus('locating')
    navigator.geolocation.getCurrentPosition(
      g => {
        const p = { lat: g.coords.latitude, lng: g.coords.longitude }
        setPos(p)
        search(p)
      },
      () => setStatus('denied'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 },
    )
  }, [search])

  // Localisation déjà autorisée : on lance la recherche sans attendre de clic.
  // Sinon, on attend le bouton (pas de demande d'autorisation au chargement).
  useEffect(() => {
    const perms = (navigator as Navigator & { permissions?: Permissions }).permissions
    perms?.query({ name: 'geolocation' as PermissionName })
      .then(r => { if (r.state === 'granted') locate() })
      .catch(() => {})
  }, [locate])

  const share = async (it: Item) => {
    const c = placeOf(it)
    const url = c ? `${window.location.origin}${communeHref(c)}` : window.location.href
    const text = t.shareText(name(it), placeName(c))
    try {
      if (navigator.share) { await navigator.share({ title: text, text, url }); return }
      await navigator.clipboard.writeText(`${text} ${url}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch { /* partage annulé */ }
  }

  const items = result?.items || []
  const first = items[0]
  const rest = items.slice(1)
  const firstPlace = first ? placeOf(first) : undefined
  const upcoming = result?.status === 'upcoming'
  const busy = status === 'locating' || status === 'loading'

  const communeOptions = useMemo(
    () => [...coverage].sort((a, b) => (wilayaName(a) + placeName(a)).localeCompare(wilayaName(b) + placeName(b), lang)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [coverage, lang],
  )

  const communePicker = (
    <form
      onSubmit={e => {
        e.preventDefault()
        const v = new FormData(e.currentTarget).get('c') as string
        const c = v ? places.get(v) : undefined
        if (c) window.location.href = communeHref(c)
      }}
      style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
    >
      <label style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: 'var(--slate-600)' }}>
        {t.orPick}
        <select name="c" defaultValue="" style={{ minHeight: 44, borderRadius: 10, border: '1px solid var(--slate-200)', padding: '0 10px', fontSize: 15, color: 'var(--navy)', background: '#fff' }}>
          <option value="">{t.pick}</option>
          {communeOptions.map(c => (
            <option key={`${c.wilaya_code}|${c.commune_code}`} value={`${c.wilaya_code}|${c.commune_code}`}>
              {wilayaName(c)} — {placeName(c)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="gx-btn gx-btn-ghost" style={{ alignSelf: 'flex-end' }}>{t.see}</button>
    </form>
  )

  return (
    <div className="gx-layout">
      <div style={{ flex: '1 1 360px', maxWidth: 480, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          {/* Pastille « en garde » seulement quand une garde est affichée ; sinon l'heure seule. */}
          {first ? (
            <span className={`gx-live${upcoming ? ' is-upcoming' : ''}`}>
              {upcoming ? t.liveUpcoming : t.liveOpen}{clock && ` · ${clock}`}
            </span>
          ) : (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--slate-600)' }}>{clock}</span>
          )}
          <h1 className="gx-h1">{t.h1}</h1>
        </div>

        {status !== 'done' && <p style={{ margin: 0, fontSize: 16, color: 'var(--slate-600)', lineHeight: 1.5 }}>{t.intro}</p>}

        <button type="button" className="gx-btn gx-btn-fb gx-btn-big" onClick={locate} disabled={busy} aria-busy={busy}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
          {status === 'locating' ? t.locating : status === 'loading' ? t.loading : pos ? t.relocate : t.locate}
        </button>

        {(status === 'denied' || status === 'unsupported') && (
          <p className="gx-note" role="status">{status === 'denied' ? t.denied : t.unsupported}</p>
        )}
        {status === 'error' && <p className="gx-note" role="alert">{t.error}</p>}

        {status === 'done' && result?.status === 'none' && (
          <div className="gx-note" role="status">
            {t.none(result.maxKm)}{' '}
            <a href={t.hubPath} style={{ fontWeight: 700 }}>{t.allWilayas}</a>
          </div>
        )}

        {first && (
          <section className={`gx-hero${upcoming ? ' is-upcoming' : ''}`} aria-live="polite">
            <div className="gx-card-top">
              <div style={{ minWidth: 0 }}>
                <div className="gx-kicker" style={{ color: upcoming ? '#92400e' : '#065f46' }}>{upcoming ? t.nextOne : t.nearest}</div>
                <div className="gx-hero-name">{name(first)}</div>
                <div className="gx-sub">{[address(first), placeName(firstPlace)].filter(Boolean).join(' — ')}</div>
              </div>
              <div style={{ textAlign: lang === 'ar' ? 'left' : 'right', flexShrink: 0 }}>
                <div className="gx-dist" dir={lang === 'ar' ? 'rtl' : 'ltr'}>{formatDistance(first.distanceKm, lang)}</div>
                <div style={{ fontSize: 13, color: 'var(--slate-600)' }}>{t.asCrow}</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', alignItems: 'center', fontSize: 15 }}>
              <span className={`gx-hours${upcoming ? ' is-later' : ''}`}>
                {upcoming ? t.from(formatHour(first.starts_at)) : t.until(formatHour(first.ends_at))}
              </span>
              {first.phone_e164
                ? <span dir="ltr" style={{ fontFamily: 'var(--font-mono)', fontSize: 16 }}>{first.phone_e164}</span>
                : <span style={{ color: 'var(--slate-500)', fontSize: 14 }}>{t.noPhone}</span>}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              {first.phone_e164 && <a className="gx-btn gx-btn-call gx-btn-big" href={`tel:${first.phone_e164}`}>{t.call}</a>}
              <a className="gx-btn gx-btn-route gx-btn-big" href={mapsHref(first)} target="_blank" rel="noopener noreferrer">{t.route}</a>
              <button type="button" className="gx-btn gx-btn-icon" onClick={() => share(first)} aria-label={copied ? t.copied : t.share} title={copied ? t.copied : t.share}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></svg>
              </button>
            </div>
            {firstPlace && <a href={communeHref(firstPlace)} style={{ fontSize: 14, fontWeight: 700 }}>{t.commune} {placeName(firstPlace)} {lang === 'ar' ? '←' : '→'}</a>}
          </section>
        )}

        {rest.length > 0 && (
          <>
            <div className="gx-kicker">{t.then}</div>
            <ol className="gx-box gx-list">
              {rest.map((it, i) => (
                <li key={it.id}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: 'var(--navy)' }}>{i + 2} · {name(it)}</div>
                    <div className="gx-sub" style={{ fontSize: 13 }}>
                      {placeName(placeOf(it))} · {upcoming ? t.from(formatHour(it.starts_at)) : t.until(formatHour(it.ends_at))}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <span dir={lang === 'ar' ? 'rtl' : 'ltr'} style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--blue)' }}>{formatDistance(it.distanceKm, lang)}</span>
                    {it.phone_e164 && (
                      <a className="gx-btn gx-btn-icon" href={`tel:${it.phone_e164}`} aria-label={`${t.call} ${name(it)}`} style={{ background: 'var(--green-light)', color: '#065f46' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}

        {status !== 'done' || !first ? communePicker : null}
      </div>

      <div className="gx-main">
        {(pos || items.length > 0) && (
          <div className="gx-map gx-map-tall">
            <GardeMap userPos={pos} pins={items} lang={lang} highlightId={first?.id} />
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          <a className="gx-cta" href="/substitution">
            <span>{t.generic}<br /><b>{t.genericCta}</b></span><span aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span>
          </a>
          {firstPlace && (
            <a className="gx-cta" href={wilayaHref(firstPlace)} style={{ background: '#fff', border: '1px solid var(--slate-200)' }}>
              <span>{t.allOf(wilayaName(firstPlace))}<br /><b>{t.allOfSub}</b></span><span aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span>
            </a>
          )}
        </div>
        <div className="gx-foot">
          <span>{t.source}</span>
          {first && <span>{t.missing}</span>}
        </div>
      </div>
    </div>
  )
}
