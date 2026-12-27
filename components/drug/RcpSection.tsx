import { Fragment } from 'react'
import Link from 'next/link'
import { pickLang, type Lang } from '@/lib/i18n'
import { RELATION_SIGNE, lienCim11, type CodeCim11, type Relation } from '@/lib/cim11'
import { DeplierImpression } from '@/components/ui/DeplierImpression'
import {
  FEU_CLES, RCP_PORTAL_URL, bilanFrequences, feuDe, feuxDe, libelleDe, lignesEssentiel, pdfPageUrl, precisionDe, sansDoublons,
  type Feu, type FeuCle, type FeuItem, type Frequence, type Gravite, type InteractionEntrante, type Population, type RcpFait, type RcpLink, type SourceType,
} from '@/lib/rcp-core'

const GRAVITE: Record<Gravite, { fr: string; ar: string; color: string; bg: string }> = {
  contre_indiquee: { fr: 'Contre-indiquée', ar: 'مضادة للاستعمال', color: '#991b1b', bg: '#fee2e2' },
  deconseillee: { fr: 'Déconseillée', ar: 'غير مستحسنة', color: '#9a3412', bg: '#ffedd5' },
  precaution: { fr: 'Précaution d\'emploi', ar: 'احتياطات الاستعمال', color: '#854d0e', bg: '#fef9c3' },
  a_prendre_en_compte: { fr: 'À prendre en compte', ar: 'تؤخذ بعين الاعتبار', color: '#475569', bg: '#f1f5f9' },
  non_precisee: { fr: 'Citée dans le RCP', ar: 'مذكورة في RCP', color: '#475569', bg: '#f1f5f9' },
}

const BLUE = '#1d4e9e', RED = '#b42323', TEAL = '#16766f', BRASS = '#8a5a00'
const small: React.CSSProperties = { fontSize: 12.5, color: '#64748b' }
const link: React.CSSProperties = { color: 'var(--blue)' }
const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'baseline', justifyContent: 'space-between', fontSize: 14.5 }
const badge = (g: { color: string; bg: string }): React.CSSProperties => ({
  background: g.bg, color: g.color, borderRadius: 5, padding: '0 7px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
})

/**
 * Libellé dans la langue d'affichage, isolé (<bdi>) : un libellé resté en français dans
 * la page arabe garde son sens de lecture (« < 6 ans : max 60 mg/kg/j »).
 */
function Txt({ f, lang }: { f: Pick<RcpFait, 'libelle' | 'libelle_ar'>; lang: Lang }) {
  return <bdi>{libelleDe(f, lang)}</bdi>
}

/** Renvois de page discrets : « p.3 » en exposant, un par page distincte. */
function Pages({ pdfUrl, faits, lang }: { pdfUrl: string; faits: Pick<RcpFait, 'page'>[]; lang: Lang }) {
  const pages = [...new Set(faits.map(f => f.page))].sort((a, b) => a - b)
  return (
    <>
      {pages.map(p => (
        <a key={p} href={pdfPageUrl(pdfUrl, p)} target="_blank" rel="noopener noreferrer" title={pickLang(lang, { fr: `Ouvrir le PDF à la page ${p}`, ar: `فتح المستند في الصفحة ${p}` })}
          style={{ font: '600 11px var(--font-mono, ui-monospace, monospace)', color: '#7b8aa0', textDecoration: 'none', verticalAlign: 'super', marginInlineStart: 3, whiteSpace: 'nowrap', textTransform: 'none', letterSpacing: 0 }}>
          {pickLang(lang, { fr: `p.${p}`, ar: `ص.${p}` })}
        </a>
      ))}
    </>
  )
}

/** Substance ou classe citée : ● lien vers la DCI, ◆ lien vers la classe ATC, texte simple sinon. */
function Entite({ f, lang }: { f: RcpFait; lang: Lang }) {
  const classe = f.cible_type === 'classe' && f.cible ? f.cible : f.dci_lien ? null : f.classe_lien?.code
  const dci = !classe && f.dci_lien
  const texte = <bdi>{libelleDe(f, lang)}</bdi>
  if (dci) {
    return <Link href={`/dci/${encodeURIComponent(dci.toLowerCase())}`} title={dci} style={{ color: BLUE, fontWeight: 650, textDecoration: 'none' }}><span aria-hidden="true" style={{ fontSize: 9 }}>● </span>{texte}</Link>
  }
  if (classe) {
    return <Link href={`/classes-therapeutiques/${encodeURIComponent(classe)}`} title={f.classe_lien?.label ?? classe} style={{ color: TEAL, fontWeight: 650, textDecoration: 'none' }}><span aria-hidden="true" style={{ fontSize: 9 }}>◆ </span>{texte}</Link>
  }
  return <span style={{ color: '#12233f' }}>{texte}</span>
}

/** Liste en ligne séparée par « · », suivie des renvois de page. */
function EnLigne({ faits, pdfUrl, lang, render }: { faits: RcpFait[]; pdfUrl: string; lang: Lang; render?: (f: RcpFait) => React.ReactNode }) {
  return (
    <span>
      {faits.map((f, i) => (
        <span key={f.id}>{i > 0 && <span aria-hidden="true" style={{ color: '#94a3b8' }}> · </span>}{render ? render(f) : <Txt f={f} lang={lang} />}</span>
      ))}
      <Pages pdfUrl={pdfUrl} faits={faits} lang={lang} />
    </span>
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
const FREQUENCE: Record<Frequence, { fr: string; ar: string }> = {
  tres_frequent: { fr: 'Très fréquents', ar: 'شائعة جدًا' },
  frequent: { fr: 'Fréquents', ar: 'شائعة' },
  peu_frequent: { fr: 'Peu fréquents', ar: 'غير شائعة' },
  rare: { fr: 'Rares', ar: 'نادرة' },
  tres_rare: { fr: 'Très rares', ar: 'نادرة جدًا' },
  indeterminee: { fr: 'Fréquence indéterminée', ar: 'تواتر غير محدد' },
}
const SOURCE_TAG: Record<SourceType, string> = { ansm: 'ANSM', ema: 'EMA', anpp: 'ANPP', laboratoire: 'LABO', autre: 'RÉF.' }
const SOURCE_NOM: Record<SourceType, { fr: string; ar: string }> = {
  ansm: { fr: 'ANSM, France', ar: 'ANSM، فرنسا' },
  ema: { fr: 'EMA, Union européenne', ar: 'EMA، الاتحاد الأوروبي' },
  anpp: { fr: 'ANPP', ar: 'ANPP' },
  laboratoire: { fr: 'laboratoire titulaire', ar: 'المخبر' },
  autre: { fr: 'autre source', ar: 'مصدر آخر' },
}
const GRAVITE_TITRE: Record<Gravite, { fr: string; ar: string; color: string; bg: string }> = {
  contre_indiquee: { fr: 'Contre-indiquée', ar: 'مضادة للاستعمال', color: '#991b1b', bg: '#fee2e2' },
  deconseillee: { fr: 'Déconseillée', ar: 'غير مستحسنة', color: '#9a3412', bg: '#ffedd5' },
  precaution: { fr: 'Précaution d\'emploi', ar: 'احتياطات الاستعمال', color: '#854d0e', bg: '#fef9c3' },
  a_prendre_en_compte: { fr: 'À prendre en compte', ar: 'تؤخذ بعين الاعتبار', color: '#475569', bg: '#f1f5f9' },
  non_precisee: { fr: 'Citées dans le RCP', ar: 'مذكورة في RCP', color: '#475569', bg: '#f1f5f9' },
}
const ESSENTIEL_ICONE: Record<RcpFait['type'], string> = {
  indication: '🎯', dose: '💊', contre_indication: '⛔', interaction: '⚠️', rein: '🩺', grossesse: '🤰', conduite: '🚗', effet: '❗', conseil: '💬',
}

const estReference = (r: RcpLink) => r.origine === 'reference'
/**
 * RCP déposé dans l'admin avec la source ANPP et rattaché au médicament lui-même : c'est le
 * RCP algérien de ce produit. Il s'affiche comme un RCP officiel, sans l'avertissement « autre produit ».
 */
const estOfficiel = (r: RcpLink) => !estReference(r) || (r.source_type === 'anpp' && r.rattachement === 'fiche')
const tagDe = (r: RcpLink) => (estReference(r) ? SOURCE_TAG[r.source_type ?? 'autre'] : 'ANPP')

/** Valeur et précision d'un fait : « Déconseillé » + « 1er trimestre » ; hors grossesse, le libellé seul. */
function valeurFeu(f: RcpFait, lang: Lang): { valeur: string; precision: string | null } {
  const texte = libelleDe(f, lang)
  if (f.type !== 'grossesse') return { valeur: texte, precision: null }
  const g = f.gravite ? GROSSESSE_VALEUR[f.gravite] : undefined
  return { valeur: (g ?? FEU_VALEUR[feuDe(f) ?? 'gris'])[lang], precision: precisionDe({ libelle: texte }) }
}

/**
 * Un feu : thème, valeur, précision éventuelle, page en exposant. La couleur est celle du fait le plus
 * sévère ; les autres faits du thème suivent, chacun avec sa pastille et sa page. Ceux du rein sont
 * déjà tous dans la posologie.
 */
function FeuCase({ item, pdfUrl, lang }: { item: FeuItem; pdfUrl: string; lang: Lang }) {
  const st = FEU_STYLE[item.feu ?? 'gris']
  const f = item.fait
  const { valeur, precision } = valeurFeu(f, lang)
  const suite = item.cle === 'rein' ? [] : item.suite
  return (
    <div style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color, borderRadius: 10, padding: '7px 10px', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em' }}>
        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 99, background: st.dot, flex: 'none' }} />
        {FEU_TITRE[item.cle][lang]}
        <Pages pdfUrl={pdfUrl} faits={[f]} lang={lang} />
      </div>
      <b style={{ display: 'block', fontSize: 14, lineHeight: 1.3, marginTop: 2 }}><bdi>{valeur}</bdi></b>
      {precision && <span style={{ display: 'block', fontSize: 12, opacity: .85, lineHeight: 1.35, marginTop: 1 }}><bdi>{precision}</bdi></span>}
      {suite.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '5px 0 0', padding: '5px 0 0', borderTop: `1px solid ${st.border}`, display: 'grid', gap: 3, fontSize: 12, lineHeight: 1.35 }}>
          {suite.map(s => {
            const v = valeurFeu(s, lang)
            return (
              <li key={s.id}>
                <span aria-hidden="true" style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 99, background: FEU_STYLE[feuDe(s) ?? 'gris'].dot, marginInlineEnd: 5 }} />
                <b><bdi>{v.valeur}</bdi></b>{v.precision && <> : <bdi>{v.precision}</bdi></>}
                <Pages pdfUrl={pdfUrl} faits={[s]} lang={lang} />
              </li>
            )
          })}
        </ul>
      )}
      {item.cle === 'rein' && item.autres > 0 && (
        <span style={{ display: 'block', fontSize: 12, marginTop: 3 }}>
          {pickLang(lang, { fr: `+ ${item.autres} dans Posologie`, ar: `+ ${item.autres} في الجرعات` })}
        </span>
      )}
    </div>
  )
}

/** Section repliée : pastille de couleur, titre, résumé à droite quand elle est fermée. */
function Section({ accent, titre, resume, children }: { accent: string; titre: string; resume: string; children: React.ReactNode }) {
  return (
    <details className="rcp-section" style={{ borderTop: '1px solid #eef2f6' }}>
      <summary style={{ cursor: 'pointer', padding: '11px 15px', display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 14.5, color: '#12233f', listStyle: 'none' }}>
        <span aria-hidden="true" className="rcp-chevron" style={{ color: '#5b6577', fontSize: 18, width: 10, lineHeight: 1 }}>›</span>
        <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 3, background: accent, flex: 'none' }} />
        {titre}
        <span style={{ marginInlineStart: 'auto', fontWeight: 500, fontSize: 12.5, color: '#5b6577', textAlign: 'end' }}>{resume}</span>
      </summary>
      <div style={{ padding: '0 15px 12px', paddingInlineStart: 35, fontSize: 14.5, lineHeight: 1.55, color: '#12233f', display: 'grid', gap: 6 }}>{children}</div>
    </details>
  )
}

const POP_ORDRE: Population[] = ['adulte', 'enfant', 'personne_agee', 'non_precisee']
const POP_TITRE: Record<Population, { fr: string; ar: string }> = {
  adulte: { fr: 'Adulte', ar: 'البالغ' }, enfant: { fr: 'Enfant', ar: 'الطفل' },
  personne_agee: { fr: 'Personne âgée', ar: 'المسن' }, non_precisee: { fr: 'Autres', ar: 'أخرى' },
}
const MAX_LIGNES = 6

/** Posologie : un tableau, une ligne par fait, groupé par population, puis le rein. Au-delà de 6 lignes par groupe : repli. */
function Posologie({ doses, rein, pdfUrl, lang }: { doses: RcpFait[]; rein: RcpFait[]; pdfUrl: string; lang: Lang }) {
  const groupes = POP_ORDRE
    .map(p => ({ titre: POP_TITRE[p][lang], list: doses.filter(f => (f.population ?? 'non_precisee') === p) }))
    .filter(g => g.list.length)
  if (rein.length) groupes.push({ titre: pickLang(lang, { fr: 'Rein', ar: 'الكلى' }), list: rein })
  const ligne = (titre: string, f: RcpFait) => (
    <tr key={f.id}>
      <td style={{ padding: '5px 8px', paddingInlineStart: 0, color: '#5b6577', fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: '.03em', width: 110, verticalAlign: 'top', borderBottom: '1px solid #eef2f6' }}>{titre}</td>
      <td style={{ padding: '5px 8px', verticalAlign: 'top', borderBottom: '1px solid #eef2f6' }}><Txt f={f} lang={lang} /><Pages pdfUrl={pdfUrl} faits={[f]} lang={lang} /></td>
    </tr>
  )
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
      <tbody>
        {groupes.map(g => (
          <Fragment key={g.titre}>
            {g.list.slice(0, MAX_LIGNES).map((f, i) => ligne(i ? '' : g.titre, f))}
            {g.list.length > MAX_LIGNES && (
              <tr key={`${g.titre}-plus`}><td />
                <td style={{ padding: '5px 8px' }}>
                  <details>
                    <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: BRASS }}>
                      {pickLang(lang, { fr: `+ ${g.list.length - MAX_LIGNES} autre(s)`, ar: `+ ${g.list.length - MAX_LIGNES} أخرى` })}
                    </summary>
                    <ul style={{ margin: '4px 0 0', paddingInlineStart: 18 }}>
                      {g.list.slice(MAX_LIGNES).map(f => <li key={f.id}><Txt f={f} lang={lang} /><Pages pdfUrl={pdfUrl} faits={[f]} lang={lang} /></li>)}
                    </ul>
                  </details>
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}

const RELATION_TITRE: Record<Relation, { fr: string; ar: string }> = {
  exact: { fr: 'même notion', ar: 'المفهوم نفسه' },
  large: { fr: 'code plus large que le RCP', ar: 'رمز أوسع من نص RCP' },
  proche: { fr: 'code voisin', ar: 'رمز قريب' },
}

/**
 * Codes CIM-11 validés, repliés : utiles aux professionnels, discrets pour les patients.
 * Licence OMS (CC BY-ND 3.0 IGO) : code, titre et URI affichés, source citée, titres inchangés.
 */
function CodesCim11({ faits, lang }: { faits: RcpFait[]; lang: Lang }) {
  const codes = new Map<string, CodeCim11>()
  for (const f of faits) for (const c of f.codes ?? []) codes.set(`${c.code}|${c.relation}`, c)
  if (!codes.size) return null
  const liste = [...codes.values()]
  return (
    <details>
      <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: BRASS }}>
        {pickLang(lang, { fr: `Codes CIM-11 (${liste.length})`, ar: `رموز ICD-11 (${liste.length})` })}
      </summary>
      <ul style={{ margin: '6px 0', padding: 0, listStyle: 'none', display: 'grid', gap: 7, fontSize: 13.5, lineHeight: 1.45 }}>
        {liste.map(c => {
          const page = lienCim11(c.uri, c.version)
          const code = <bdi style={{ font: '700 12.5px var(--font-mono, ui-monospace, monospace)' }}>{c.code}</bdi>
          return (
            <li key={`${c.code}|${c.relation}`}>
              <span aria-hidden="true">{RELATION_SIGNE[c.relation]} </span>
              {page ? <a href={page} target="_blank" rel="noopener noreferrer" style={{ color: BLUE }}>{code}</a> : code}{' '}
              <bdi>{(lang === 'ar' && c.titre_ar) || c.titre_fr}</bdi>{' '}
              <span style={small}>({RELATION_TITRE[c.relation][lang]})</span>
              <bdi dir="ltr" style={{ display: 'block', fontSize: 11, color: '#64748b', overflowWrap: 'anywhere' }}>{c.uri}</bdi>
            </li>
          )
        })}
      </ul>
      <span style={{ fontSize: 11.5, color: '#5b6577' }}>
        {pickLang(lang, {
          fr: `Source des codes et titres : CIM-11 MMS, Organisation mondiale de la Santé, version ${liste[0].version}, licence CC BY-ND 3.0 IGO. Le choix des codes est fait par DwaDZ, pas par l'OMS ni par l'ANPP.`,
          ar: `مصدر الرموز والعناوين: ICD-11 MMS، منظمة الصحة العالمية، إصدار ${liste[0].version}، رخصة CC BY-ND 3.0 IGO. اختيار الرموز من DwaDZ وليس من المنظمة ولا من ANPP.`,
        })}
      </span>
    </details>
  )
}

/**
 * Indications (4.1) : toujours visibles, en tête de carte. Au-delà de 5, repli (déplié à l'impression).
 * La population n'est montrée que si le RCP la précise.
 */
function Indications({ faits, pdfUrl, lang }: { faits: RcpFait[]; pdfUrl: string; lang: Lang }) {
  const MAX = 5
  const ligne = (f: RcpFait) => (
    <li key={f.id}>
      <Txt f={f} lang={lang} />
      {f.population && f.population !== 'non_precisee' && (
        <span style={{ marginInlineStart: 6, fontSize: 12, fontWeight: 700, color: '#166534', background: '#dcfce7', borderRadius: 6, padding: '0 7px', whiteSpace: 'nowrap' }}>{POP_TITRE[f.population][lang]}</span>
      )}
      <Pages pdfUrl={pdfUrl} faits={[f]} lang={lang} />
    </li>
  )
  const liste: React.CSSProperties = { margin: 0, paddingInlineStart: 18, display: 'grid', gap: 3, fontSize: 14.5, lineHeight: 1.5, color: '#12233f' }
  const reste = faits.slice(MAX)
  return (
    <div style={{ padding: '11px 15px', borderBottom: '1px solid #eef2f6', borderInlineStart: '4px solid #16a34a', display: 'grid', gap: 5 }}>
      <h4 style={{ margin: 0, fontSize: 14.5, color: '#166534' }}>{pickLang(lang, { fr: 'Indications', ar: 'دواعي الاستعمال' })}</h4>
      <ul style={liste}>{faits.slice(0, MAX).map(ligne)}</ul>
      {reste.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: BRASS }}>
            {pickLang(lang, { fr: `+ ${reste.length} autre${reste.length > 1 ? 's' : ''}`, ar: `+ ${reste.length} أخرى` })}
          </summary>
          <ul style={{ ...liste, marginTop: 4 }}>{reste.map(ligne)}</ul>
        </details>
      )}
      <span style={{ fontSize: 12, color: '#5b6577' }}>
        {pickLang(lang, { fr: 'Selon le RCP. Ce n\'est pas un conseil de prise : demandez à votre médecin ou pharmacien.', ar: 'حسب RCP. ليست نصيحة بتناول الدواء: استشر الطبيب أو الصيدلي.' })}
      </span>
      <CodesCim11 faits={faits} lang={lang} />
    </div>
  )
}

/** Interactions groupées par gravité ; « à prendre en compte » et non précisées repliées. */
function Interactions({ inter, pdfUrl, lang }: { inter: RcpFait[]; pdfUrl: string; lang: Lang }) {
  const ordre: Gravite[] = ['contre_indiquee', 'deconseillee', 'precaution', 'a_prendre_en_compte', 'non_precisee']
  const groupes = ordre.map(g => ({ g, list: inter.filter(f => (f.gravite ?? 'non_precisee') === g) })).filter(x => x.list.length)
  const bloc = ({ g, list }: { g: Gravite; list: RcpFait[] }) => (
    <div key={g}>
      <span style={{ display: 'inline-block', fontSize: 12.5, fontWeight: 800, borderRadius: 6, padding: '0 8px', margin: '2px 0 3px', color: GRAVITE_TITRE[g].color, background: GRAVITE_TITRE[g].bg }}>
        {GRAVITE_TITRE[g][lang]}
      </span>
      <div><EnLigne faits={list} pdfUrl={pdfUrl} lang={lang} render={f => <Entite f={f} lang={lang} />} /></div>
    </div>
  )
  const majeurs = groupes.filter(x => x.g === 'contre_indiquee' || x.g === 'deconseillee' || x.g === 'precaution')
  const mineurs = groupes.filter(x => !majeurs.includes(x))
  const nbMineurs = mineurs.reduce((n, x) => n + x.list.length, 0)
  return (
    <>
      {majeurs.map(bloc)}
      {mineurs.length > 0 && (majeurs.length ? (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: BRASS }}>
            {pickLang(lang, { fr: `Moins importantes (${nbMineurs})`, ar: `أقل أهمية (${nbMineurs})` })}
          </summary>
          <div style={{ display: 'grid', gap: 6, marginTop: 4 }}>{mineurs.map(bloc)}</div>
        </details>
      ) : mineurs.map(bloc))}
    </>
  )
}

export type RcpPartage = { titre: string; url: string }

function whatsappConseils(rcp: RcpLink, conseils: RcpFait[], partage: RcpPartage, lang: Lang): string {
  const source = estReference(rcp) ? SOURCE_NOM[rcp.source_type ?? 'autre'][lang] : 'ANPP'
  const lignes = [
    `💊 *${partage.titre}*`,
    ...conseils.map(c => `• ${libelleDe(c, lang)}`),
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
 * Carte « l'essentiel + sections repliées » : source et version, indications, feux (grossesse,
 * allaitement, conduite, rein), encadré « L'essentiel » (faits épinglés, sinon choix
 * automatique), puis posologie, contre-indications, interactions et effets repliés,
 * et les conseils au comptoir. Chaque information renvoie à sa page dans le PDF.
 */
/** Feu sans donnée : gris et écrit en toutes lettres, pour qu'une absence ne se lise jamais comme « sans risque ». */
function FeuAbsent({ cle, lang }: { cle: FeuCle; lang: Lang }) {
  return (
    <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', color: '#64748b', borderRadius: 10, padding: '7px 10px', minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em' }}>{FEU_TITRE[cle][lang]}</div>
      <span style={{ display: 'block', fontSize: 13.5, marginTop: 2 }}>{pickLang(lang, { fr: 'Non renseigné', ar: 'غير مذكور' })}</span>
    </div>
  )
}

function CarteRcp({ rcp, lang, partage, quatreFeux }: { rcp: RcpLink; lang: Lang; partage?: RcpPartage; quatreFeux?: boolean }) {
  // `?? []` : une fiche déjà en cache avant l'ajout des faits n'a pas ce champ
  const faits = sansDoublons(rcp.faits ?? [])
  const de = (t: RcpFait['type']) => faits.filter(f => f.type === t)
  const indications = de('indication'), doses = de('dose'), rein = de('rein'), ci = de('contre_indication'), inter = de('interaction'), effets = de('effet'), conseils = de('conseil')
  const feux = feuxDe(faits)
  const essentiel = lignesEssentiel(faits)
  const ref = !estOfficiel(rcp)
  const source = estReference(rcp) ? SOURCE_NOM[rcp.source_type ?? 'autre'] : null
  const pdf = rcp.pdf_url
  /** Un seul lien : le site de l'éditeur (page officielle si connue, sinon le document lui-même). */
  const lienSource = rcp.source_url || pdf

  const pops = POP_ORDRE.filter(p => doses.some(f => (f.population ?? 'non_precisee') === p)).map(p => POP_TITRE[p][lang].toLowerCase())
  if (rein.length) pops.push(pickLang(lang, { fr: 'rein', ar: 'الكلى' }))
  const graves = inter.filter(f => f.gravite === 'contre_indiquee' || f.gravite === 'deconseillee').length
  const bilan = bilanFrequences(effets)

  return (
    <article style={{ background: 'white', border: '1px solid #dbe3e8', borderRadius: 14, overflow: 'hidden', boxShadow: '0 3px 12px rgba(18,35,63,.06)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center', background: '#fbf7ec', borderBottom: '1px solid #efe4c8', padding: '10px 15px', fontSize: 13, color: '#5b6b80' }}>
        <span style={{ background: '#12233f', color: 'white', borderRadius: 6, padding: '1px 8px', fontWeight: 800, fontSize: 11.5, letterSpacing: '.04em' }}>{tagDe(rcp)}</span>
        <b style={{ color: '#12233f', fontSize: 15 }}>
          {ref ? pickLang(lang, { fr: 'RCP de référence : ', ar: 'RCP مرجعي: ' }) : pickLang(lang, { fr: 'RCP officiel : ', ar: 'RCP الرسمي: ' })}
          {rcp.nom_commercial}
        </b>
        {rcp.version_texte && <span>{pickLang(lang, { fr: `rév. ${rcp.version_texte}`, ar: `مراجعة ${rcp.version_texte}` })}</span>}
        {rcp.laboratoire_anpp && <span>· {rcp.laboratoire_anpp}</span>}
        <span style={{ marginInlineStart: 'auto', display: 'inline-flex', gap: 12 }}>
          <a href={lienSource} target="_blank" rel="noopener noreferrer" style={{ color: BLUE, fontWeight: 800, textDecoration: 'none' }}>
            {pickLang(lang, { fr: 'Source ↗', ar: 'المصدر ↗' })}
          </a>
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
            {estReference(rcp)
              ? pickLang(lang, { fr: 'Synthèse en cours de relecture : ouvrez le document.', ar: 'الملخص قيد المراجعة: افتح المستند.' })
              : pickLang(lang, { fr: 'Le document s\'ouvre sur le portail officiel de l\'ANPP.', ar: 'يُفتح المستند على الموقع الرسمي للوكالة.' })}
          </span>
          <a href={lienSource} target="_blank" rel="noopener noreferrer" className="fiche-btn" style={{ margin: 0, padding: '7px 16px' }}>
            {pickLang(lang, { fr: 'Ouvrir la source ↗', ar: 'فتح المصدر ↗' })}
          </a>
        </div>
      ) : (
        <>
          {indications.length > 0 && <Indications faits={indications} pdfUrl={pdf} lang={lang} />}
          {feux.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 135px), 1fr))', gap: 8, padding: '12px 15px' }}>
              {feux.map(it => <FeuCase key={it.cle} item={it} pdfUrl={pdf} lang={lang} />)}
              {quatreFeux && FEU_CLES.filter(c => !feux.some(f => f.cle === c)).map(c => <FeuAbsent key={c} cle={c} lang={lang} />)}
            </div>
          )}

          {essentiel.length > 0 && (
            <div style={{ margin: feux.length ? '0 15px 12px' : '12px 15px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 14px' }}>
              <h4 style={{ margin: '0 0 6px', fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '.05em', color: '#12233f' }}>
                {pickLang(lang, { fr: 'L\'essentiel', ar: 'الأهم' })}
              </h4>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 5, fontSize: 14.5, lineHeight: 1.45, color: '#12233f' }}>
                {essentiel.map((l, i) => (
                  <li key={i} style={{ display: 'grid', gridTemplateColumns: '22px minmax(0, 1fr)', gap: 4 }}>
                    <span aria-hidden="true">{ESSENTIEL_ICONE[l.type]}</span>
                    <span>
                      <EnLigne faits={l.faits} pdfUrl={pdf} lang={lang}
                        render={l.type === 'interaction' ? f => <Entite f={f} lang={lang} /> : undefined} />
                      {l.reste > 0 && (
                        <span style={{ color: BRASS, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {' '}{pickLang(lang, { fr: `+ ${l.reste} autre${l.reste > 1 ? 's' : ''} ci-dessous`, ar: `+ ${l.reste} أخرى أدناه` })}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(doses.length > 0 || rein.length > 0) && (
            <Section accent={BLUE} titre={pickLang(lang, { fr: 'Posologie', ar: 'الجرعات' })} resume={pops.join(lang === 'ar' ? '، ' : ', ')}>
              <Posologie doses={doses} rein={rein} pdfUrl={pdf} lang={lang} />
            </Section>
          )}
          {ci.length > 0 && (
            <Section accent={RED} titre={pickLang(lang, { fr: 'Contre-indications', ar: 'موانع الاستعمال' })} resume={String(ci.length)}>
              <div><EnLigne faits={ci} pdfUrl={pdf} lang={lang} /></div>
              <CodesCim11 faits={ci} lang={lang} />
            </Section>
          )}
          {inter.length > 0 && (
            <Section accent={TEAL} titre={pickLang(lang, { fr: 'Interactions', ar: 'التداخلات' })}
              resume={graves
                ? pickLang(lang, { fr: `${inter.length}, dont ${graves} déconseillée(s) ou contre-indiquée(s)`, ar: `${inter.length}، منها ${graves} غير مستحسنة أو ممنوعة` })
                : String(inter.length)}>
              <Interactions inter={inter} pdfUrl={pdf} lang={lang} />
              <p style={{ ...small, margin: 0 }}>
                {pickLang(lang, { fr: '● substance de la base DwaDZ · ◆ classe thérapeutique', ar: '● مادة في قاعدة DwaDZ · ◆ صنف علاجي' })}
              </p>
            </Section>
          )}
          {effets.length > 0 && (
            <Section accent="#7e22ce" titre={pickLang(lang, { fr: 'Effets indésirables', ar: 'الآثار الجانبية' })}
              resume={bilan === 'frequents' ? String(effets.length)
                : bilan === 'non_precisee' ? pickLang(lang, { fr: `${effets.length} · fréquence non précisée pour certains`, ar: `${effets.length} · تواتر بعضها غير محدد` })
                  : pickLang(lang, { fr: `${effets.length} · peu fréquents ou rares`, ar: `${effets.length} · غير شائعة أو نادرة` })}>
              {(Object.keys(FREQUENCE) as Frequence[]).map(fr => {
                const list = effets.filter(f => (f.frequence ?? 'indeterminee') === fr)
                if (!list.length) return null
                return (
                  <div key={fr}>
                    <div style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em', color: '#5b6577' }}>{FREQUENCE[fr][lang]}</div>
                    <EnLigne faits={list} pdfUrl={pdf} lang={lang} />
                  </div>
                )
              })}
            </Section>
          )}

          {conseils.length > 0 && (
            <div style={{ background: '#e2f1ef', borderTop: '1px solid #bfe1dc', padding: '11px 15px', display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                <h4 style={{ margin: 0, color: TEAL, fontSize: 14.5 }}>💬 {pickLang(lang, { fr: 'Conseils au comptoir', ar: 'نصائح عند الصرف' })}</h4>
                {partage && (
                  <a href={whatsappConseils(rcp, conseils, partage, lang)} target="_blank" rel="noopener noreferrer"
                    style={{ background: TEAL, color: 'white', borderRadius: 8, padding: '4px 10px', fontSize: 12.5, fontWeight: 700, textDecoration: 'none' }}>
                    {pickLang(lang, { fr: 'Envoyer au patient (WhatsApp)', ar: 'إرسال للمريض (واتساب)' })}
                  </a>
                )}
              </div>
              <ul style={{ margin: 0, paddingInlineStart: 18, display: 'grid', gap: 3, fontSize: 14, lineHeight: 1.5, color: '#12233f' }}>
                {conseils.map(f => <li key={f.id}><Txt f={f} lang={lang} /><Pages pdfUrl={pdf} faits={[f]} lang={lang} /></li>)}
              </ul>
            </div>
          )}
        </>
      )}

      <footer style={{ padding: '9px 15px', borderTop: '1px solid #eef2f6', fontSize: 12, color: '#64748b', background: '#fafbfc', lineHeight: 1.55 }}>
        {faits.length > 0 && (rcp.relecture
          ? pickLang(lang, {
              fr: `Relu par ${rcp.relecture.par}${rcp.relecture.le ? ` le ${rcp.relecture.le.split('-').reverse().join('/')}` : ''} · `,
              ar: `راجعه ${rcp.relecture.par}${rcp.relecture.le ? ` بتاريخ ${rcp.relecture.le.split('-').reverse().join('/')}` : ''} · `,
            })
          : pickLang(lang, { fr: 'Synthèse relue par DwaDZ · ', ar: 'ملخص راجعه DwaDZ · ' }))}
        {pickLang(lang, {
          fr: `source : RCP ${rcp.nom_commercial}${source ? ` (${source.fr})` : ', rcp.anpp.dz'}. Seul le RCP complet fait foi.`,
          ar: `المصدر: RCP ${rcp.nom_commercial}${source ? ` (${source.ar})` : '، rcp.anpp.dz'}. المرجع هو RCP الكامل.`,
        })}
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
export function RcpSection({ rcps, lang, partage, quatreFeux }: {
  rcps: RcpLink[]
  lang: Lang
  partage?: RcpPartage
  /** page d'une substance : toujours quatre feux, « Non renseigné » pour ceux qui manquent */
  quatreFeux?: boolean
}) {
  if (rcps.length === 0) return null
  const anpp = rcps.some(estOfficiel)
  // documents du portail de l'ANPP, rattachés automatiquement (et non déposés dans l'admin)
  const portail = rcps.some(r => !estReference(r))
  return (
    <section id="rcp" style={{ marginTop: 40, scrollMarginTop: 16 }}>
      <DeplierImpression selecteur="#rcp details" />
      <h2 className="section-title">
        {anpp
          ? pickLang(lang, { fr: '📄 RCP officiel, l\'essentiel', ar: '📄 أهم ما في RCP الرسمي' })
          : pickLang(lang, { fr: '📄 Le RCP en 30 secondes', ar: '📄 RCP في 30 ثانية' })}
      </h2>
      <div className="section-sub">
        {anpp
          ? pickLang(lang, {
              fr: `Résumé des caractéristiques du produit publié par l'ANPP. Repères courts relus, chacun avec sa page dans le PDF officiel${portail ? ' : DwaDZ n\'en conserve pas de copie' : ''}.`,
              ar: 'ملخص خصائص المنتوج كما نشرته الوكالة الوطنية للمنتجات الصيدلانية. معالم قصيرة مُراجَعة، لكل منها صفحتها في المستند الرسمي.',
            })
          : pickLang(lang, {
              fr: 'Repères courts tirés d\'un RCP de référence, relus par DwaDZ, chacun avec sa page dans le PDF source.',
              ar: 'معالم قصيرة من RCP مرجعي، راجعها فريق DwaDZ، لكل منها صفحتها في المستند المصدر.',
            })}
      </div>
      <div style={{ marginTop: 12, display: 'grid', gap: 14 }}>
        {rcps.map(r => <CarteRcp key={r.rcp_id} rcp={r} lang={lang} partage={partage} quatreFeux={quatreFeux} />)}
      </div>
      <p style={{ fontSize: 12.5, color: '#64748b', marginTop: 10, lineHeight: 1.6 }}>
        {portail
          ? pickLang(lang, {
              fr: 'Rattachement à la fiche établi automatiquement à partir de la marque, de la substance et du laboratoire. Une erreur ? ',
              ar: 'تم ربط المستند بالبطاقة آليًا انطلاقًا من الاسم التجاري والمادة الفعالة والمخبر. هل من خطأ؟ ',
            })
          : anpp
            ? pickLang(lang, { fr: 'Une erreur ? ', ar: 'هل من خطأ؟ ' })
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
