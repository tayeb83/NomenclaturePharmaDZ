'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { useLanguage } from '@/components/i18n/LanguageProvider'
import type { AnalyseOrdonnance } from '@/lib/ordonnance'
import { texteSansEntete, type CandidatClasse, type LigneRapprochee, type Verdict } from '@/lib/ordonnance-core'

const T = {
  fr: {
    retour: '← Outils',
    titre: '📷 Lire une ordonnance',
    intro: 'Photographiez une ordonnance : le texte est lu sur votre appareil (la photo n’est pas envoyée), puis chaque médicament est recherché dans la nomenclature nationale.',
    photo: '📷 Prendre une photo',
    fichier: '📁 Choisir une image',
    saisir: '⌨️ Saisir le texte',
    lire: 'Retrouver les médicaments',
    lecture: 'Lecture sur votre appareil…',
    recherche: 'Recherche dans la nomenclature…',
    relire: 'Texte lu : corrigez-le si besoin (une ligne par médicament), puis lancez la recherche.',
    exemple: 'DOLIPRANE 1000 mg comprimé\n1 cp 3 fois par jour pendant 5 jours\nAUGMENTIN 1 g sachet',
    erreurOcr: 'La photo n’a pas pu être lue. Réessayez avec une photo plus nette, ou saisissez le texte.',
    changer: 'Recommencer',
    lu: 'Lu sur l’ordonnance',
    nomenclature: 'Dans la nomenclature',
    aucune: 'Aucun médicament n’a été lu sur ce document.',
    introuvable: 'Introuvable dans la nomenclature. Vérifiez l’orthographe ou recherchez-le à la main.',
    chercher: 'Rechercher',
    autres: 'Autres présentations possibles',
    viaDci: 'trouvé par la substance (DCI)',
    retire: 'retiré',
    nonRenouvele: 'non renouvelé',
    critique: 'critique',
    dosageDiff: 'dosage différent',
    orthographe: 'orthographe proche',
    formeDiff: 'forme différente',
    verdicts: { identifie: 'Identifié', proche: 'Proche', a_verifier: 'À vérifier', introuvable: 'Introuvable' } as Record<Verdict, string>,
    avert: 'Outil d’aide en test. La lecture automatique fonctionne bien sur une ordonnance imprimée, mal sur une écriture manuscrite : relisez le texte et vérifiez toujours avec l’ordonnance originale et votre pharmacien. La photo reste sur votre appareil ; seul le texte des médicaments est envoyé, et il n’est pas conservé.',
    erreur: 'La lecture a échoué. Réessayez avec une photo plus nette.',
  },
  ar: {
    retour: 'الأدوات →',
    titre: '📷 قراءة وصفة طبية',
    intro: 'صوّر الوصفة: يُقرأ النص على جهازك (لا تُرسل الصورة)، ثم نبحث عن كل دواء في المدونة الوطنية للأدوية.',
    photo: '📷 التقاط صورة',
    fichier: '📁 اختيار صورة',
    saisir: '⌨️ كتابة النص',
    lire: 'البحث عن الأدوية',
    lecture: 'جارٍ القراءة على جهازك…',
    recherche: 'جارٍ البحث في المدونة…',
    relire: 'النص المقروء: صحّحه عند الحاجة (سطر لكل دواء)، ثم ابدأ البحث.',
    exemple: 'DOLIPRANE 1000 mg comprimé\n1 cp 3 fois par jour pendant 5 jours\nAUGMENTIN 1 g sachet',
    erreurOcr: 'تعذرت قراءة الصورة. أعد المحاولة بصورة أوضح أو اكتب النص.',
    changer: 'إعادة البدء',
    lu: 'المقروء في الوصفة',
    nomenclature: 'في المدونة',
    aucune: 'لم تُقرأ أي أدوية في هذه الوثيقة.',
    introuvable: 'غير موجود في المدونة. تحقق من الكتابة أو ابحث عنه يدويًا.',
    chercher: 'بحث',
    autres: 'تقديمات أخرى محتملة',
    viaDci: 'عُثر عليه عبر المادة الفعالة',
    retire: 'مسحوب',
    nonRenouvele: 'غير مجدد',
    critique: 'حيوي',
    dosageDiff: 'جرعة مختلفة',
    orthographe: 'كتابة قريبة',
    formeDiff: 'شكل مختلف',
    verdicts: { identifie: 'تم التعرف عليه', proche: 'قريب', a_verifier: 'للتحقق', introuvable: 'غير موجود' } as Record<Verdict, string>,
    avert: 'أداة مساعدة قيد التجربة. تعمل القراءة الآلية جيدًا مع الوصفة المطبوعة وبشكل ضعيف مع الخط اليدوي: راجع النص وتحقق دائمًا من الوصفة الأصلية ومع الصيدلي. تبقى الصورة على جهازك ولا يُرسل إلا نص الأدوية، ولا يُحفظ.',
    erreur: 'فشلت القراءة. أعد المحاولة بصورة أوضح.',
  },
}

const COULEUR: Record<Verdict, string> = {
  identifie: 'badge-green',
  proche: 'badge-blue',
  a_verifier: 'badge-amber',
  introuvable: 'badge-red',
}

/** Prépare la photo pour l'OCR : 2000 px de côté au plus, en niveaux de gris. */
async function photoPreparee(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = ko
      i.src = url
    })
    const echelle = Math.min(1, 2000 / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * echelle)
    canvas.height = Math.round(img.height * echelle)
    const ctx = canvas.getContext('2d')!
    ctx.filter = 'grayscale(1) contrast(1.3)'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Lecture sur l'appareil avec Tesseract.js (open source) : la photo ne quitte pas le téléphone. */
async function ocr(image: string, progression: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  // Fichiers servis par le site lui-même (scripts/copy-tesseract.mjs) : aucun CDN extérieur.
  const worker = await createWorker('fra', 1, {
    workerPath: '/tesseract/worker.min.js',
    corePath: '/tesseract',
    langPath: '/tesseract/lang',
    gzip: true,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') progression(m.progress)
    },
  })
  try {
    const { data } = await worker.recognize(image)
    return data.text
  } finally {
    await worker.terminate()
  }
}

export function LecteurOrdonnance() {
  const { lang } = useLanguage()
  const ar = lang === 'ar'
  const t = ar ? T.ar : T.fr
  const photoRef = useRef<HTMLInputElement>(null)
  const fichierRef = useRef<HTMLInputElement>(null)
  const [image, setImage] = useState<string | null>(null)
  const [texte, setTexte] = useState('')
  const [etat, setEtat] = useState<'vide' | 'ocr' | 'texte' | 'recherche' | 'fini'>('vide')
  const [progres, setProgres] = useState(0)
  const [resultat, setResultat] = useState<AnalyseOrdonnance | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  async function choisir(file: File | undefined) {
    if (!file) return
    setErreur(null)
    setResultat(null)
    setProgres(0)
    try {
      const img = await photoPreparee(file)
      setImage(img)
      setEtat('ocr')
      const lu = await ocr(img, setProgres)
      setTexte(lu.trim())
      setEtat('texte')
    } catch {
      setErreur(t.erreurOcr)
      setEtat(texte ? 'texte' : 'vide')
    }
  }

  async function chercher() {
    if (!texte.trim()) return
    setEtat('recherche')
    setErreur(null)
    try {
      const res = await fetch('/api/outils/ordonnance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texte: texteSansEntete(texte) }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        setErreur(json?.message || t.erreur)
        setEtat('texte')
        return
      }
      setResultat(json)
      setEtat('fini')
    } catch {
      setErreur(t.erreur)
      setEtat('texte')
    }
  }

  function recommencer() {
    setImage(null)
    setTexte('')
    setResultat(null)
    setErreur(null)
    setEtat('vide')
  }

  return (
    <div dir={ar ? 'rtl' : 'ltr'}>
      <div className="page-header">
        <div className="container">
          <Link href="/outils" style={{ color: 'var(--slate-600)', fontSize: 13 }}>{t.retour}</Link>
          <h1>{t.titre}</h1>
          <p style={{ color: 'var(--slate-600)', marginTop: 6 }}>{t.intro}</p>
        </div>
      </div>

      <div className="page-body">
        <div className="container" style={{ maxWidth: 860 }}>
          <div className="detail-card" style={{ padding: 20 }}>
            <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden
              onChange={(e) => { choisir(e.target.files?.[0]); e.target.value = '' }} />
            <input ref={fichierRef} type="file" accept="image/jpeg,image/png,image/webp" hidden
              data-testid="ordonnance-fichier"
              onChange={(e) => { choisir(e.target.files?.[0]); e.target.value = '' }} />

            {etat === 'vide' && (
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button type="button" className="fiche-btn" onClick={() => photoRef.current?.click()}>{t.photo}</button>
                <button type="button" className="fiche-btn fiche-btn-outline" onClick={() => fichierRef.current?.click()}>{t.fichier}</button>
                <button type="button" className="fiche-btn fiche-btn-outline" onClick={() => setEtat('texte')}>{t.saisir}</button>
              </div>
            )}

            {etat !== 'vide' && (
              <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                {image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image} alt="" style={{ maxWidth: 200, maxHeight: 260, borderRadius: 8, border: '1px solid var(--slate-200)' }} />
                )}
                <div style={{ flex: 1, minWidth: 260, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {etat === 'ocr' ? (
                    <p>{t.lecture} {Math.round(progres * 100)} %</p>
                  ) : (
                    <>
                      <label style={{ fontSize: 13, color: 'var(--slate-600)' }}>{t.relire}</label>
                      <textarea value={texte} onChange={(e) => setTexte(e.target.value)} rows={8} dir="ltr"
                        data-testid="ordonnance-texte" placeholder={t.exemple}
                        style={{ width: '100%', fontFamily: 'monospace', fontSize: 14, padding: 10, borderRadius: 8, border: '1px solid var(--slate-300)' }} />
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button type="button" className="fiche-btn" onClick={chercher} disabled={etat === 'recherche' || !texte.trim()}>
                          {etat === 'recherche' ? t.recherche : t.lire}
                        </button>
                        <button type="button" className="fiche-btn fiche-btn-outline" onClick={recommencer} disabled={etat === 'recherche'}>{t.changer}</button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {erreur && <p className="badge badge-red" style={{ marginTop: 14, display: 'inline-block' }}>{erreur}</p>}
          </div>

          {resultat && (
            <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {resultat.lignes.length === 0 && <p>{t.aucune}</p>}
              {resultat.lignes.map((l, i) => <CarteLigne key={i} ligne={l} t={t} ar={ar} />)}
            </div>
          )}

          <p style={{ marginTop: 24, fontSize: 13, color: 'var(--slate-600)' }}>⚠️ {t.avert}</p>
        </div>
      </div>
    </div>
  )
}

function CarteLigne({ ligne, t, ar }: { ligne: LigneRapprochee; t: typeof T.fr; ar: boolean }) {
  const { lue, verdict, candidats } = ligne
  const [top, ...autres] = candidats
  const recherche = `/recherche?q=${encodeURIComponent(lue.nom)}`
  return (
    <div className="detail-card" style={{ padding: 16 }} data-testid="ordonnance-ligne">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <div>
          <div style={{ fontSize: 12, color: 'var(--slate-500)', textTransform: 'uppercase' }}>{t.lu}</div>
          <div style={{ fontWeight: 600, fontSize: 17 }}>
            {lue.nom}{lue.dosage ? ` ${lue.dosage}` : ''}{lue.forme ? ` · ${lue.forme}` : ''}
          </div>
          {lue.posologie && <div style={{ fontSize: 14, color: 'var(--slate-600)' }}>{lue.posologie}</div>}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span className={`badge ${COULEUR[verdict]}`}>{t.verdicts[verdict]}</span>
          {ligne.via_dci && <span className="badge badge-slate">{t.viaDci}</span>}
        </div>
      </div>

      <div style={{ marginTop: 12, borderTop: '1px solid var(--slate-200)', paddingTop: 10 }}>
        <div style={{ fontSize: 12, color: 'var(--slate-500)', textTransform: 'uppercase' }}>{t.nomenclature}</div>
        {top ? <Candidat c={top} t={t} ar={ar} principal /> : (
          <p style={{ fontSize: 14 }}>{t.introuvable} <Link href={recherche}>{t.chercher} →</Link></p>
        )}
        {autres.length > 0 && (
          <details style={{ marginTop: 8 }}>
            <summary style={{ cursor: 'pointer', fontSize: 14 }}>{t.autres} ({autres.length})</summary>
            {autres.map((c) => <Candidat key={`${c.source}:${c.id}`} c={c} t={t} ar={ar} />)}
          </details>
        )}
      </div>
    </div>
  )
}

function Candidat({ c, t, ar, principal }: { c: CandidatClasse; t: typeof T.fr; ar: boolean; principal?: boolean }) {
  const href = ar ? `/ar${c.url}` : c.url
  return (
    <div style={{ padding: '6px 0', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
      <Link href={href} style={{ fontWeight: principal ? 600 : 500 }}>{c.nom_marque}</Link>
      <span style={{ fontSize: 14, color: 'var(--slate-600)' }}>
        {[c.dci, c.dosage, c.forme, c.labo].filter(Boolean).join(' · ')}
      </span>
      {c.source === 'retrait' && <span className="badge badge-red">{t.retire}</span>}
      {c.source === 'non_renouvele' && <span className="badge badge-gray">{t.nonRenouvele}</span>}
      {c.is_critical && <span className="badge badge-purple">🚨 {t.critique}</span>}
      {c.nom_approche && <span className="badge badge-amber">{t.orthographe}</span>}
      {c.dosage_ok === false && <span className="badge badge-amber">{t.dosageDiff}</span>}
      {c.forme_ok === false && <span className="badge badge-amber">{t.formeDiff}</span>}
    </div>
  )
}
