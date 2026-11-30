import Link from 'next/link'
import { pickLang, type Lang } from '@/lib/i18n'
import {
  RCP_PORTAL_URL, feuDe, feuxDe, pdfPageUrl, precisionDe,
  type Feu, type FeuCle, type FeuItem, type Frequence, type Gravite, type InteractionEntrante, type Population, type RcpFait, type RcpLink, type SourceType,
} from '@/lib/rcp-core'

const GRAVITE: Record<Gravite, { fr: string; ar: string; color: string; bg: string }> = {
  contre_indiquee: { fr: 'Contre-indiquée', ar: 'مضادة للاستعمال', color: '#991b1b', bg: '#fee2e2' },
  deconseillee: { fr: 'Déconseillée', ar: 'غير مستحسنة', color: '#9a3412', bg: '#ffedd5' },
  precaution: { fr: 'Précaution d\'emploi', ar: 'احتياطات الاستعمال', color: '#854d0e', bg: '#fef9c3' },
  a_prendre_en_compte: { fr: 'À prendre en compte', ar: 'تؤخذ بعين الاعتبار', color: '#475569', bg: '#f1f5f9' },
  non_precisee: { fr: 'Citée dans le RCP', ar: 'مذكورة في RCP', color: '#475569', bg: '#f1f5f9' },
}
const POPULATION: Record<Population, { fr: string; ar: string }> = {
  adulte: { fr: 'Adulte', ar: 'البالغ' },
  enfant: { fr: 'Enfant', ar: 'الطفل' },
  personne_agee: { fr: 'Personne âgée', ar: 'المسن' },
  non_precisee: { fr: 'Posologie', ar: 'الجرعة' },
}

const BLUE = '#1d4e9e', RED = '#b42323', TEAL = '#16766f', BRASS = '#8a5a00'
const small: React.CSSProperties = { fontSize: 12.5, color: '#64748b' }
const link: React.CSSProperties = { color: 'var(--blue)' }
const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'baseline', justifyContent: 'space-between', fontSize: 14.5 }
const sep: React.CSSProperties = { borderTop: '1px solid #eef2f6', paddingTop: 7 }
const badge = (g: { color: string; bg: string }): React.CSSProperties => ({
  background: g.bg, color: g.color, borderRadius: 5, padding: '0 7px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
})

/** Bouton de page, comme « p.2 ↗ » : ouvre le PDF de l'ANPP à la bonne page. */
function PageLink({ pdfUrl, f, lang }: { pdfUrl: string; f: Pick<RcpFait, 'page'>; lang: Lang }) {
  return (
    <a
      href={pdfPageUrl(pdfUrl, f.page)} target="_blank" rel="noopener noreferrer"
      style={{ border: '1.5px solid #dbe3e8', background: '#f6f8f9', borderRadius: 7, padding: '0 9px', fontSize: 12, fontFamily: 'var(--font-mono, ui-monospace, monospace)', color: BLUE, whiteSpace: 'nowrap', textDecoration: 'none', lineHeight: '22px' }}
    >
      {pickLang(lang, { fr: `p.${f.page} ↗`, ar: `ص.${f.page} ↗` })}
    </a>
  )
}

const rubriques = (fs: RcpFait[]) => {
  const s = [...new Set(fs.map(f => f.section))]
  return s.length ? `RCP ${s.join(' · ')}` : undefined
}

/** Pastille d'entité : ● substance de la base (lien), ◆ classe ATC (lien), tirets si absente de la base. */
function Entite({ f }: { f: RcpFait }) {
  const classe = f.cible_type === 'classe' && f.cible ? f.cible : f.dci_lien ? null : f.classe_lien?.code
  const dci = !classe && f.dci_lien
  const base: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 8px', borderRadius: 6, fontWeight: 700, fontSize: 14, textDecoration: 'none' }
  if (dci) {
    return <Link href={`/dci/${encodeURIComponent(dci.toLowerCase())}`} title={dci} style={{ ...base, background: '#e4edf7', color: BLUE }}><span aria-hidden="true" style={{ fontSize: 9 }}>●</span>{f.libelle}</Link>
  }
  if (classe) {
    return <Link href={`/classes-therapeutiques/${encodeURIComponent(classe)}`} title={f.classe_lien?.label ?? classe} style={{ ...base, background: '#d9f0ee', color: TEAL }}><span aria-hidden="true" style={{ fontSize: 9 }}>◆</span>{f.libelle}</Link>
  }
  return <span style={{ ...base, border: '1px dashed #cbd5e1', color: '#475569', fontWeight: 600 }}>{f.libelle}</span>
}

const chip: React.CSSProperties = {
  background: '#f6f8f9', border: '1px solid #dbe3e8', borderRadius: 999, padding: '1px 11px',
  fontSize: 14.5, fontWeight: 700, color: '#12233f', whiteSpace: 'nowrap',
}

/** Doses : par population puis par page, un seul bouton de page par groupe. */
function Doses({ doses, pdfUrl, lang }: { doses: RcpFait[]; pdfUrl: string; lang: Lang }) {
  const groups: { key: string; population: Population; first: RcpFait; items: RcpFait[] }[] = []
  for (const f of doses) {
    const population = f.population ?? 'non_precisee'
    const key = `${population}|${f.section}|${f.page}`
    const g = groups.find(x => x.key === key)
    if (g) g.items.push(f)
    else groups.push({ key, population, first: f, items: [f] })
  }
  return (
    <>
      {groups.map((g, i) => (
        <div key={g.key} style={{ display: 'grid', gap: 6, ...(i ? sep : null) }}>
          <div style={row}>
            <span style={{ ...small, fontWeight: 700 }}>{POPULATION[g.population][lang]}</span>
            <PageLink pdfUrl={pdfUrl} f={g.first} lang={lang} />
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {g.items.map(f => <li key={f.id} style={chip}>{f.libelle}</li>)}
          </ul>
        </div>
      ))}
    </>
  )
}

const FEU_STYLE: Record<Feu | 'gris', { color: string; bg: string; border: string; dot: string }> = {
  vert: { color: '#166534', bg: '#dcfce7', border: '#bbf7d0', dot: '#16a34a' },
  orange: { color: '#92400e', bg: '#fef3c7', border: '#fde68a', dot: '#d97706' },
  rouge: { color: '#991b1b', bg: '#fee2e2', border: '#fecaca', dot: '#dc2626' },
  gris: { color: '#475569', bg: '#f1f5f9', border: '#e2e8f0', dot: '#94a3b8' },
}
const FEU_TITRE: Record<FeuCle, { fr: string; ar: string }> = {
  grossesse: { fr: 'Grossesse', ar: 'الحمل' },
  allaitement: { fr: 'Allaitement', ar: 'الرضاعة' },
  conduite: { fr: 'Conduite', ar: 'السياقة' },
  rein: { fr: 'Rein', ar: 'الكلى' },
}
/** Grossesse et allaitement : la valeur vient de la gravité, sinon du feu. */
const GROSSESSE_VALEUR: Partial<Record<Gravite, { fr: string; ar: string }>> = {
  contre_indiquee: { fr: 'Contre-indication', ar: 'ممنوع' },
  deconseillee: { fr: 'Déconseillé', ar: 'غير مستحسن' },
  precaution: { fr: 'Avec précaution', ar: 'بحذر' },
  a_prendre_en_compte: { fr: 'À prendre en compte', ar: 'يؤخذ بعين الاعتبار' },
}
const FEU_VALEUR: Record<Feu | 'gris', { fr: string; ar: string }> = {
  vert: { fr: 'Possible', ar: 'ممكن' },
  orange: { fr: 'Avec prudence', ar: 'بحذر' },
  rouge: { fr: 'Contre-indication', ar: 'ممنوع' },
  gris: { fr: 'Voir le RCP', ar: 'راجع RCP' },
}
const FREQUENCE: Record<Frequence, { fr: string; ar: string; w: number }> = {
  tres_frequent: { fr: 'Très fréquents', ar: 'شائعة جدًا', w: 64 },
  frequent: { fr: 'Fréquents', ar: 'شائعة', w: 40 },
  peu_frequent: { fr: 'Peu fréquents', ar: 'غير شائعة', w: 22 },
  rare: { fr: 'Rares', ar: 'نادرة', w: 12 },
  tres_rare: { fr: 'Très rares', ar: 'نادرة جدًا', w: 6 },
  indeterminee: { fr: 'Fréquence indéterminée', ar: 'تواتر غير محدد', w: 6 },
}
const SOURCE_TAG: Record<SourceType, string> = { ansm: 'ANSM', ema: 'EMA', anpp: 'ANPP', laboratoire: 'LABO', autre: 'RÉF.' }
const SOURCE_NOM: Record<SourceType, { fr: string; ar: string }> = {
  ansm: { fr: 'ANSM, France', ar: 'ANSM، فرنسا' },
  ema: { fr: 'EMA, Union européenne', ar: 'EMA، الاتحاد الأوروبي' },
  anpp: { fr: 'ANPP', ar: 'ANPP' },
  laboratoire: { fr: 'laboratoire titulaire', ar: 'المخبر' },
  autre: { fr: 'autre source', ar: 'مصدر آخر' },
}

const estReference = (r: RcpLink) => r.origine === 'reference'
const tagDe = (r: RcpLink) => (estReference(r) ? SOURCE_TAG[r.source_type ?? 'autre'] : 'ANPP')

/** Un feu : thème, valeur, précision, page. */
function FeuCase({ item, pdfUrl, lang }: { item: FeuItem; pdfUrl: string; lang: Lang }) {
  const st = FEU_STYLE[item.feu ?? 'gris']
  const f = item.fait
  let valeur: string
  let precision: string | null = null
  if (f.type === 'grossesse') {
    const g = f.gravite ? GROSSESSE_VALEUR[f.gravite] : undefined
    valeur = (g ?? FEU_VALEUR[item.feu ?? 'gris'])[lang]
    precision = precisionDe(f)
  } else {
    valeur = f.libelle
  }
  return (
    <div style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color, borderRadius: 10, padding: '8px 10px', display: 'grid', gap: 2, alignContent: 'start', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'space-between' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em' }}>
          <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 99, background: st.dot }} />
          {FEU_TITRE[item.cle][lang]}
        </span>
        <a href={pdfPageUrl(pdfUrl, f.page)} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11.5, color: st.color, fontFamily: 'var(--font-mono, ui-monospace, monospace)', textDecoration: 'none', opacity: .85 }}>
          {pickLang(lang, { fr: `p.${f.page} ↗`, ar: `ص.${f.page} ↗` })}
        </a>
      </div>
      <b style={{ fontSize: 14.5, lineHeight: 1.3 }}>{valeur}</b>
      {precision && <span style={{ fontSize: 12.5, opacity: .9 }}>{precision}</span>}
      {item.autres > 0 && <span style={{ fontSize: 12, opacity: .85 }}>{pickLang(lang, { fr: `+${item.autres} détail(s) ci-dessous`, ar: `+${item.autres} تفاصيل أدناه` })}</span>}
    </div>
  )
}

/** Ligne de la carte : intitulé à gauche, contenu à droite ; passe sur deux lignes sur mobile. */
function Bloc({ accent, titre, rubriques: rub, children }: { accent: string; titre: string; rubriques?: string; children: React.ReactNode }) {
  return (
    <div style={{ borderTop: '1px solid #eef2f6', padding: '11px 15px', display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'flex-start' }}>
      <h4 style={{ flex: '0 0 150px', margin: 0, fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '.05em', color: '#5b6b80', display: 'flex', gap: 7, alignItems: 'center', paddingTop: 3 }}>
        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: accent, flex: 'none' }} />
        <span>{titre}{rub && <span style={{ display: 'block', fontFamily: 'var(--font-mono, ui-monospace, monospace)', fontSize: 11, textTransform: 'none', letterSpacing: 0, fontWeight: 500, color: '#8391a5' }}>{rub}</span>}</span>
      </h4>
      <div style={{ flex: '1 1 300px', minWidth: 0, display: 'grid', gap: 7 }}>{children}</div>
    </div>
  )
}

/** Faits regroupés par page : une rangée de pastilles et un seul bouton de page par groupe. */
function ParPage({ faits, pdfUrl, lang, render }: { faits: RcpFait[]; pdfUrl: string; lang: Lang; render: (f: RcpFait) => React.ReactNode }) {
  const pages = [...new Set(faits.map(f => f.page))]
  return (
    <>
      {pages.map(p => {
        const list = faits.filter(f => f.page === p)
        return (
          <div key={p} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            {list.map(render)}
            <PageLink pdfUrl={pdfUrl} f={list[0]} lang={lang} />
          </div>
        )
      })}
    </>
  )
}

/** Effets indésirables par fréquence ; les moins fréquents sont repliés. */
function Effets({ effets, pdfUrl, lang }: { effets: RcpFait[]; pdfUrl: string; lang: Lang }) {
  const groupes = (Object.keys(FREQUENCE) as Frequence[])
    .map(fr => ({ fr, list: effets.filter(f => (f.frequence ?? 'indeterminee') === fr) }))
    .filter(g => g.list.length)
  const ligne = (g: { fr: Frequence; list: RcpFait[] }) => (
    <div key={g.fr} style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center', fontSize: 14.5 }}>
      <span style={{ ...small, fontWeight: 700, minWidth: 118 }}>{FREQUENCE[g.fr][lang]}</span>
      <span aria-hidden="true" style={{ width: FREQUENCE[g.fr].w, height: 7, borderRadius: 4, background: BRASS, opacity: .85, flex: 'none' }} />
      <span style={{ color: '#12233f', fontWeight: g.fr === 'tres_frequent' || g.fr === 'frequent' ? 700 : 500 }}>{g.list.map(f => f.libelle).join(' · ')}</span>
      <PageLink pdfUrl={pdfUrl} f={g.list[0]} lang={lang} />
    </div>
  )
  const visibles = groupes.filter(g => g.fr === 'tres_frequent' || g.fr === 'frequent')
  const replies = groupes.filter(g => !visibles.includes(g))
  return (
    <>
      {visibles.map(ligne)}
      {replies.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: '#8a5a00' }}>
            {pickLang(lang, {
              fr: `${visibles.length ? 'Moins fréquents' : 'Effets indésirables'} (${replies.reduce((n, g) => n + g.list.length, 0)})`,
              ar: `${visibles.length ? 'أقل شيوعًا' : 'الآثار الجانبية'} (${replies.reduce((n, g) => n + g.list.length, 0)})`,
            })}
          </summary>
          <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>{replies.map(ligne)}</div>
        </details>
      )}
    </>
  )
}

export type RcpPartage = { titre: string; url: string }

function whatsappConseils(rcp: RcpLink, conseils: RcpFait[], partage: RcpPartage, lang: Lang): string {
  const source = estReference(rcp) ? SOURCE_NOM[rcp.source_type ?? 'autre'][lang] : 'ANPP'
  const lignes = [
    `💊 *${partage.titre}*`,
    ...conseils.map(c => `• ${c.libelle}`),
    '',
    pickLang(lang, {
      fr: `Source : RCP ${rcp.nom_commercial} (${source}${rcp.version_texte ? `, ${rcp.version_texte}` : ''}). Ne remplace pas l'avis du médecin ou du pharmacien.`,
      ar: `المصدر: RCP ${rcp.nom_commercial} (${source}${rcp.version_texte ? `، ${rcp.version_texte}` : ''}). لا يغني عن رأي الطبيب أو الصيدلي.`,
    }),
    partage.url,
  ]
  return `https://wa.me/?text=${encodeURIComponent(lignes.join('\n'))}`
}

/**
 * « Le RCP en 30 secondes » : source et version en tête, feux (grossesse, allaitement,
 * conduite, rein), puis posologie, contre-indications, interactions, effets et conseils
 * au comptoir. Chaque information renvoie à sa page dans le PDF.
 */
function CarteRcp({ rcp, lang, partage }: { rcp: RcpLink; lang: Lang; partage?: RcpPartage }) {
  // `?? []` : une fiche déjà en cache avant l'ajout des faits n'a pas ce champ
  const faits = rcp.faits ?? []
  const de = (t: RcpFait['type']) => faits.filter(f => f.type === t)
  const doses = de('dose'), rein = de('rein'), ci = de('contre_indication'), inter = de('interaction'), effets = de('effet'), conseils = de('conseil')
  const feux = feuxDe(faits)
  const ref = estReference(rcp)
  const source = ref ? SOURCE_NOM[rcp.source_type ?? 'autre'] : null

  return (
    <article style={{ background: 'white', border: '1px solid #dbe3e8', borderRadius: 14, overflow: 'hidden', boxShadow: '0 3px 12px rgba(18,35,63,.06)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', alignItems: 'center', background: '#fbf7ec', borderBottom: '1px solid #efe4c8', padding: '10px 15px', fontSize: 13, color: '#5b6b80' }}>
        <span style={{ background: '#12233f', color: 'white', borderRadius: 6, padding: '1px 8px', fontWeight: 800, fontSize: 11.5, letterSpacing: '.04em' }}>{tagDe(rcp)}</span>
        <b style={{ color: '#12233f', fontSize: 15 }}>
          {ref ? pickLang(lang, { fr: 'RCP de référence : ', ar: 'RCP مرجعي: ' }) : pickLang(lang, { fr: 'RCP officiel : ', ar: 'RCP الرسمي: ' })}
          {rcp.nom_commercial}
        </b>
        {rcp.version_texte && <span>{pickLang(lang, { fr: `rév. ${rcp.version_texte}`, ar: `مراجعة ${rcp.version_texte}` })}</span>}
        {rcp.laboratoire_anpp && <span>· {rcp.laboratoire_anpp}</span>}
        <span style={{ marginInlineStart: 'auto', display: 'inline-flex', gap: 12 }}>
          {rcp.source_url && (
            <a href={rcp.source_url} target="_blank" rel="noopener noreferrer" style={{ color: BLUE, fontWeight: 700, textDecoration: 'none' }}>
              {pickLang(lang, { fr: 'Source ↗', ar: 'المصدر ↗' })}
            </a>
          )}
          <a href={rcp.pdf_url} target="_blank" rel="noopener noreferrer" style={{ color: BLUE, fontWeight: 800, textDecoration: 'none' }}>PDF ↗</a>
        </span>
      </header>

      {ref && (
        <div role="note" style={{ display: 'flex', gap: 8, background: '#fff7ed', borderBottom: '1px solid #fed7aa', color: '#9a3412', fontSize: 13, padding: '7px 15px', lineHeight: 1.5 }}>
          <span aria-hidden="true">⚠️</span>
          <span>
            {rcp.rattachement === 'dci'
              ? pickLang(lang, {
                  fr: `RCP d'un autre produit contenant la même substance (${source!.fr}). Vérifiez le dosage, la forme et les indications de votre produit : ils peuvent différer de l'AMM algérienne.`,
                  ar: `RCP لمنتوج آخر يحتوي على المادة نفسها (${source!.ar}). تحقق من الجرعة والشكل ودواعي الاستعمال لمنتوجك: قد تختلف عن الرخصة الجزائرية.`,
                })
              : pickLang(lang, {
                  fr: `RCP de référence (${source!.fr}) : il peut différer du RCP algérien de ce produit.`,
                  ar: `RCP مرجعي (${source!.ar}): قد يختلف عن RCP الجزائري لهذا المنتوج.`,
                })}{' '}
            <a href={RCP_PORTAL_URL} target="_blank" rel="noopener noreferrer" style={{ color: '#9a3412', fontWeight: 700 }}>
              {pickLang(lang, { fr: 'Chercher le RCP ANPP', ar: 'البحث في ANPP' })}
            </a>
          </span>
        </div>
      )}

      {faits.length === 0 ? (
        <div style={{ padding: '12px 15px', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={small}>
            {ref
              ? pickLang(lang, { fr: 'Synthèse en cours de relecture : ouvrez le document.', ar: 'الملخص قيد المراجعة: افتح المستند.' })
              : pickLang(lang, { fr: 'Le document s\'ouvre sur le portail officiel de l\'ANPP.', ar: 'يُفتح المستند على الموقع الرسمي للوكالة.' })}
          </span>
          <a href={rcp.pdf_url} target="_blank" rel="noopener noreferrer" className="fiche-btn" style={{ margin: 0, padding: '7px 16px' }}>
            {pickLang(lang, { fr: 'Ouvrir le RCP (PDF) ↗', ar: 'فتح RCP (PDF) ↗' })}
          </a>
        </div>
      ) : (
        <>
          {feux.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: 8, padding: '12px 15px' }}>
              {feux.map(it => <FeuCase key={it.cle} item={it} pdfUrl={rcp.pdf_url} lang={lang} />)}
            </div>
          )}

          {(doses.length > 0 || rein.length > 1) && (
            <Bloc accent={BLUE} titre={pickLang(lang, { fr: 'Posologie', ar: 'الجرعات' })} rubriques={rubriques([...doses, ...rein])}>
              {doses.length > 0 && <Doses doses={doses} pdfUrl={rcp.pdf_url} lang={lang} />}
              {rein.length > 1 && (
                <div style={{ display: 'grid', gap: 5, ...(doses.length ? sep : null) }}>
                  <span style={{ ...small, fontWeight: 700 }}>{pickLang(lang, { fr: 'Insuffisance rénale', ar: 'القصور الكلوي' })}</span>
                  {rein.map(f => {
                    const st = FEU_STYLE[feuDe(f) ?? 'gris']
                    return (
                      <div key={f.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ ...chip, borderColor: st.border, background: st.bg, color: st.color }}>{f.libelle}</span>
                        <PageLink pdfUrl={rcp.pdf_url} f={f} lang={lang} />
                      </div>
                    )
                  })}
                </div>
              )}
            </Bloc>
          )}

          {ci.length > 0 && (
            <Bloc accent={RED} titre={pickLang(lang, { fr: 'Contre-indications', ar: 'موانع الاستعمال' })} rubriques={rubriques(ci)}>
              <ParPage faits={ci} pdfUrl={rcp.pdf_url} lang={lang} render={f => <span key={f.id} style={chip}>{f.libelle}</span>} />
            </Bloc>
          )}

          {inter.length > 0 && (
            <Bloc accent={TEAL} titre={pickLang(lang, { fr: 'Interactions', ar: 'التداخلات' })} rubriques={rubriques(inter)}>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 7 }}>
                {inter.map((f, i) => {
                  const g = GRAVITE[f.gravite ?? 'non_precisee']
                  return (
                    <li key={f.id} style={{ ...row, alignItems: 'center', ...(i ? sep : null) }}>
                      <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Entite f={f} />
                        <span style={badge(g)}>{g[lang]}</span>
                      </span>
                      <PageLink pdfUrl={rcp.pdf_url} f={f} lang={lang} />
                    </li>
                  )
                })}
              </ul>
              <p style={{ ...small, margin: 0 }}>
                {pickLang(lang, {
                  fr: '● substance de la base DwaDZ · ◆ classe thérapeutique · pointillés : non reliée à une fiche.',
                  ar: '● مادة في قاعدة DwaDZ · ◆ صنف علاجي · نقاط: غير مرتبطة ببطاقة.',
                })}
              </p>
            </Bloc>
          )}

          {effets.length > 0 && (
            <Bloc accent="#7e22ce" titre={pickLang(lang, { fr: 'Effets indésirables', ar: 'الآثار الجانبية' })} rubriques={rubriques(effets)}>
              <Effets effets={effets} pdfUrl={rcp.pdf_url} lang={lang} />
            </Bloc>
          )}

          {conseils.length > 0 && (
            <div style={{ background: '#e2f1ef', borderTop: '1px solid #bfe1dc', padding: '11px 15px', display: 'grid', gap: 7 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                <h4 style={{ margin: 0, color: TEAL, fontSize: 15 }}>💬 {pickLang(lang, { fr: 'Conseils au comptoir', ar: 'نصائح عند الصرف' })}</h4>
                {partage && (
                  <a href={whatsappConseils(rcp, conseils, partage, lang)} target="_blank" rel="noopener noreferrer"
                    style={{ background: TEAL, color: 'white', borderRadius: 8, padding: '5px 12px', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}>
                    {pickLang(lang, { fr: 'Envoyer au patient (WhatsApp)', ar: 'إرسال للمريض (واتساب)' })}
                  </a>
                )}
              </div>
              <ul style={{ margin: 0, paddingInlineStart: 18, display: 'grid', gap: 4, fontSize: 14.5, color: '#12233f' }}>
                {conseils.map(f => (
                  <li key={f.id}>
                    {f.libelle}{' '}
                    <a href={pdfPageUrl(rcp.pdf_url, f.page)} target="_blank" rel="noopener noreferrer" style={{ ...small, color: TEAL, textDecoration: 'none', fontFamily: 'var(--font-mono, ui-monospace, monospace)' }}>
                      {pickLang(lang, { fr: `p.${f.page}`, ar: `ص.${f.page}` })}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <footer style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', justifyContent: 'space-between', padding: '9px 15px', borderTop: '1px solid #eef2f6', fontSize: 12.5, color: '#64748b', background: '#fafbfc', lineHeight: 1.55 }}>
        <span>
          {faits.length > 0 && (rcp.relecture
            ? pickLang(lang, {
                fr: `Synthèse DwaDZ relue par ${rcp.relecture.par}${rcp.relecture.le ? ` le ${rcp.relecture.le.split('-').reverse().join('/')}` : ''} · ${faits.length} repère(s). `,
                ar: `ملخص DwaDZ راجعه ${rcp.relecture.par}${rcp.relecture.le ? ` بتاريخ ${rcp.relecture.le.split('-').reverse().join('/')}` : ''} · ${faits.length} معلم. `,
              })
            : pickLang(lang, { fr: `Synthèse DwaDZ relue · ${faits.length} repère(s). `, ar: `ملخص DwaDZ مُراجَع · ${faits.length} معلم. ` }))}
          {pickLang(lang, {
            fr: `Source : RCP ${rcp.nom_commercial}${source ? ` (${source.fr})` : ', publié sur rcp.anpp.dz'}. À titre indicatif : seul le RCP complet fait foi.`,
            ar: `المصدر: RCP ${rcp.nom_commercial}${source ? ` (${source.ar})` : '، منشور على rcp.anpp.dz'}. على سبيل الإرشاد: المرجع هو RCP الكامل.`,
          })}
        </span>
      </footer>
    </article>
  )
}

/**
 * RCP de la fiche, en « carte 30 secondes ». RCP de l'ANPP : le document s'ouvre sur
 * le portail officiel. RCP de référence (ANSM, EMA…) : déposé dans l'admin, source
 * citée, avec un avertissement quand il décrit un autre produit de la même substance.
 * Les faits courts ne s'affichent qu'une fois relus.
 */
export function RcpSection({ rcps, lang, partage }: { rcps: RcpLink[]; lang: Lang; partage?: RcpPartage }) {
  if (rcps.length === 0) return null
  const anpp = rcps.some(r => !estReference(r))
  return (
    <section id="rcp" style={{ marginTop: 40, scrollMarginTop: 16 }}>
      <h2 className="section-title">
        {anpp
          ? pickLang(lang, { fr: '📄 RCP officiel, l\'essentiel', ar: '📄 أهم ما في RCP الرسمي' })
          : pickLang(lang, { fr: '📄 Le RCP en 30 secondes', ar: '📄 RCP في 30 ثانية' })}
      </h2>
      <div className="section-sub">
        {anpp
          ? pickLang(lang, {
              fr: 'Résumé des caractéristiques du produit publié par l\'ANPP. Repères courts relus, chacun avec sa page dans le PDF officiel : DwaDZ n\'en conserve pas de copie.',
              ar: 'ملخص خصائص المنتوج كما نشرته الوكالة الوطنية للمنتجات الصيدلانية. معالم قصيرة مُراجَعة، لكل منها صفحتها في المستند الرسمي.',
            })
          : pickLang(lang, {
              fr: 'Repères courts tirés d\'un RCP de référence, relus par DwaDZ, chacun avec sa page dans le PDF source.',
              ar: 'معالم قصيرة من RCP مرجعي، راجعها فريق DwaDZ، لكل منها صفحتها في المستند المصدر.',
            })}
      </div>
      <div style={{ marginTop: 12, display: 'grid', gap: 14 }}>
        {rcps.map(r => <CarteRcp key={r.rcp_id} rcp={r} lang={lang} partage={partage} />)}
      </div>
      <p style={{ fontSize: 12.5, color: '#64748b', marginTop: 10, lineHeight: 1.6 }}>
        {anpp
          ? pickLang(lang, {
              fr: 'Rattachement à la fiche établi automatiquement à partir de la marque, de la substance et du laboratoire. Une erreur ? ',
              ar: 'تم ربط المستند بالبطاقة آليًا انطلاقًا من الاسم التجاري والمادة الفعالة والمخبر. هل من خطأ؟ ',
            })
          : pickLang(lang, { fr: 'Une erreur ou un RCP algérien disponible ? ', ar: 'هل من خطأ أو RCP جزائري متوفر؟ ' })}
        <Link href="/contact" style={link}>
          {pickLang(lang, { fr: 'Écrivez-nous', ar: 'راسلنا' })}
        </Link>
        {' · '}
        <a href={RCP_PORTAL_URL} target="_blank" rel="noopener noreferrer" style={link}>
          {pickLang(lang, { fr: 'Chercher un autre RCP sur rcp.anpp.dz', ar: 'البحث عن RCP آخر في rcp.anpp.dz' })}
        </a>
      </p>
    </section>
  )
}

const GRAVITE_RANK: Record<Gravite, number> = { contre_indiquee: 0, deconseillee: 1, precaution: 2, a_prendre_en_compte: 3, non_precisee: 4 }

/**
 * Interactions vues de l'autre côté : les RCP d'autres substances qui citent celle-ci.
 * S'affiche même si la substance n'a aucun RCP.
 */
export function InteractionsEntrantes({ items, dci, lang }: { items: InteractionEntrante[]; dci: string; lang: Lang }) {
  if (items.length === 0) return null
  const parSource = new Map<string, InteractionEntrante[]>()
  for (const it of items) parSource.set(it.source_dci, [...(parSource.get(it.source_dci) ?? []), it])
  const groupes = [...parSource.entries()]
    .map(([source, list]) => ({ source, list, rank: Math.min(...list.map(i => GRAVITE_RANK[i.gravite ?? 'non_precisee'])) }))
    .sort((a, b) => a.rank - b.rank || a.source.localeCompare(b.source, 'fr'))

  return (
    <section id="interactions-rcp" style={{ marginTop: 40, scrollMarginTop: 16 }}>
      <h2 className="section-title">
        {pickLang(lang, { fr: '⚠️ Interactions citées par d\'autres RCP', ar: '⚠️ تداخلات مذكورة في RCP أخرى' })}
      </h2>
      <div className="section-sub">
        {pickLang(lang, {
          fr: `Des RCP publiés par l'ANPP citent ${dci.toUpperCase()} parmi les associations à surveiller. Le lien existe donc dans les deux sens, même sans RCP pour ${dci.toUpperCase()}.`,
          ar: `تذكر RCP منشورة من الوكالة ${dci.toUpperCase()} ضمن الاقترانات الواجب مراقبتها. فالعلاقة قائمة في الاتجاهين حتى دون RCP لـ ${dci.toUpperCase()}.`,
        })}
      </div>
      <div style={{ marginTop: 12, background: 'white', border: '1px solid #dbe3e8', borderRadius: 12, padding: '6px 15px', display: 'grid' }}>
        {groupes.map(({ source, list }, i) => {
          const g = GRAVITE[list.map(l => l.gravite ?? 'non_precisee').sort((a, b) => GRAVITE_RANK[a] - GRAVITE_RANK[b])[0]]
          return (
            <div key={source} style={{ ...row, alignItems: 'center', padding: '9px 0', ...(i ? { borderTop: '1px solid #eef2f6' } : null) }}>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Link href={`/dci/${encodeURIComponent(source.toLowerCase())}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 8px', borderRadius: 6, fontWeight: 700, background: '#e4edf7', color: BLUE, textDecoration: 'none' }}>
                  <span aria-hidden="true" style={{ fontSize: 9 }}>●</span>{source}
                </Link>
                <span style={badge(g)}>{g[lang]}</span>
              </span>
              <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {list.some(it => it.via_classe) && (
                  <span style={{ ...small, fontStyle: 'italic' }}>
                    {pickLang(lang, { fr: `via la classe ${list.find(it => it.via_classe)!.via_classe}`, ar: `عبر الصنف ${list.find(it => it.via_classe)!.via_classe}` })}
                  </span>
                )}
                {list.map(it => (
                  <a key={it.id} href={pdfPageUrl(it.pdf_url, it.page)} target="_blank" rel="noopener noreferrer" style={{ ...small, color: BLUE, textDecoration: 'none' }}>
                    {pickLang(lang, { fr: `RCP ${it.nom_commercial} · ${it.section} · p.${it.page} ↗`, ar: `RCP ${it.nom_commercial} · ${it.section} · ص.${it.page} ↗` })}
                  </a>
                ))}
              </span>
            </div>
          )
        })}
      </div>
      <p style={{ ...small, marginTop: 8, lineHeight: 1.6 }}>
        {pickLang(lang, {
          fr: 'Repères relus par DwaDZ, à titre indicatif : seul le RCP complet fait foi. Consultez-le et un professionnel de santé.',
          ar: 'معالم راجعها فريق DwaDZ على سبيل الإرشاد فقط: المرجع الوحيد هو RCP الكامل. يُرجى الرجوع إليه واستشارة مختص صحي.',
        })}
      </p>
    </section>
  )
}
