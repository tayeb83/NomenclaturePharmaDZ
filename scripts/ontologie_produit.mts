#!/usr/bin/env node
/**
 * DwaDZ — Ontologie « produit » de la nomenclature (prototype exploratoire)
 * =========================================================================
 *
 * Range chaque spécialité de la nomenclature dans une hiérarchie de concepts de médicament
 * « virtuels », sur le modèle des PhPID d'ISO IDMP (ISO 11616) et des niveaux équivalents de
 * dm+d, RxNorm et du modèle médicament de SNOMED CT :
 *
 *   Niveau                         IDMP (PhPID)   RxNorm   dm+d   SNOMED CT
 *   ─────────────────────────────  ─────────────  ───────  ─────  ──────────────────────────────
 *   C  contient la substance X     —              IN       —      Product containing X
 *   N1 substance(s)                PhPID_SUB_L1   IN/MIN   VTM    Product containing only X
 *   N2 substance(s) + dosage       PhPID_SUB_L2   SCDC     —      (pas de niveau propre)
 *   N3 substance(s) + forme        PhPID_SUB_L3   SCDF     —      X-containing product in <forme>
 *   N4 substance(s)+dosage+forme   PhPID_SUB_L4   SCD      VMP    Clinical drug
 *   S  spécialité (marque, labo)   MPID           SBD      AMP    (extension nationale)
 *
 * Hiérarchie (rdfs:subClassOf) :  C ← N1 ← N2 ← N4 → N3 → N1 ;  une spécialité est une instance de son N4.
 * Une association A + B a un seul N1 « A + B », rangé sous C(A) et sous C(B).
 *
 * Calcul : lib/ontologie-core.ts (partagé avec la page /lab/ontologie). Normalisation : lib/guide-core.ts — DCI, dosage en UCUM, forme EDQM.
 * Choix propres à ce prototype :
 *   - le dosage d'une concentration est ramené à 1 unité de dénominateur (« 250 mg/5 ml » = « 50 mg/ml »),
 *     comme la force « concentration » d'IDMP ; l'écriture d'origine reste en libellé ;
 *   - la forme est la forme normalisée du site (son code EDQM quand il existe), et non la forme
 *     administrable : IDMP distingue les deux, la nomenclature non ;
 *   - un dosage ou une forme non reconnus forment quand même un nœud, marqué `dwo:aRelire true`.
 *   - les identifiants sont des empreintes SHA-1 courtes de la clé canonique : PROVISOIRES, ce ne sont
 *     pas des PhPID officiels (l'algorithme et les dictionnaires de référence ne sont pas ceux d'IDMP).
 *
 * Sorties (dans --out) : ontologie_produit.ttl (OWL/Turtle), arbre_produit.json, arbre_produit.html, stats.json
 *
 * Usage :
 *   node scripts/ontologie_produit.mts --json scripts/fixtures/nomenclature_synthetique.json --out /tmp/onto
 *   DATABASE_URL=... node scripts/ontologie_produit.mts --db --out data/ontologie
 *
 * ⚠️  Avec la fixture synthétique, marques et laboratoires sont FICTIFS.
 */


import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { construire, versArbre, versTurtle, type LigneOntologie } from '../lib/ontologie-core.ts'

// ─── Explorateur HTML autonome ──────────────────────────────────────────────

export function versHtml(arbre: ReturnType<typeof versArbre>, stats: unknown, version: string): string {
  const data = JSON.stringify(arbre).replace(/</g, '\\u003c')
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ontologie produit — explorateur</title>
<style>
:root{--fg:#1d2330;--mut:#667085;--bd:#e4e7ec;--bg:#fff;--acc:#0b6e4f;--warn:#b54708}
@media (prefers-color-scheme:dark){:root{--fg:#e6e8ec;--mut:#98a2b3;--bd:#344054;--bg:#101418;--acc:#4fd1a5;--warn:#f79009}}
body{font:14px/1.45 system-ui,sans-serif;color:var(--fg);background:var(--bg);margin:0;padding:20px;max-width:1100px}
h1{font-size:20px;margin:0 0 4px} .mut{color:var(--mut)} .bar{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:14px 0}
#q{padding:7px 10px;border:1px solid var(--bd);border-radius:6px;background:var(--bg);color:var(--fg);min-width:260px}
label{cursor:pointer} ul{list-style:none;margin:0;padding-left:18px} #arbre>ul{padding-left:0}
li{margin:2px 0} .n{cursor:pointer;user-select:none} .n:hover .lb{text-decoration:underline}
.tag{display:inline-block;font:600 10px/1 ui-monospace,monospace;padding:3px 5px;border-radius:4px;margin-right:6px;border:1px solid var(--bd);color:var(--mut);min-width:20px;text-align:center}
.C .tag{color:var(--acc);border-color:var(--acc)} .rel{color:var(--warn);font-size:12px;margin-left:6px}
.cnt{color:var(--mut);font-size:12px;margin-left:6px} .spe{color:var(--mut);font-size:13px} .spe b{color:var(--fg);font-weight:600}
.edqm{font:11px ui-monospace,monospace;color:var(--mut);margin-left:6px} .car{display:inline-block;width:12px;color:var(--mut)}
table{border-collapse:collapse;font-size:12px;margin-top:6px} td,th{border:1px solid var(--bd);padding:3px 8px;text-align:left}
</style></head><body>
<h1>Ontologie produit de la nomenclature — prototype</h1>
<div class="mut">Hiérarchie inspirée des PhPID d'ISO IDMP. Source : ${version.replace(/</g, '')}. Identifiants provisoires (empreintes), non officiels.</div>
<table><tr><th>C</th><td>contient la substance</td><th>N1</th><td>substance(s)</td><th>N2</th><td>+ dosage</td><th>N3</th><td>+ forme</td><th>N4</th><td>+ dosage + forme</td><th>●</th><td>spécialité</td></tr></table>
<div class="bar">
 <input id="q" placeholder="Filtrer : substance, marque, dosage…" autofocus>
 <label><input type="radio" name="v" value="dosage" checked> Substance → dosage → forme</label>
 <label><input type="radio" name="v" value="forme"> Substance → forme → dosage</label>
</div>
<div id="stats" class="mut"></div>
<div id="arbre"></div>
<script>
const A = ${data};
const S = ${JSON.stringify(stats)};
const N = A.noeuds;
document.getElementById('stats').textContent =
  'Nœuds : ' + Object.entries(S.noeuds).map(([k, v]) => k + ' ' + v).join(' · ') + ' — spécialités : ' + S.lignes +
  ' — dosages à relire : ' + (S.dosageNonReconnu + S.dosageIncoherent) + ' — formes non reconnues : ' + S.formeNonReconnue;
const fold = s => (s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase();
// vue : C → N1 → (N2 → N4) ou (N3 → N4)
function enfantsVue(n, vue) {
  const e = n.enfants.map(id => N[id]);
  if (n.niveau === 'C') return e.filter(x => x.niveau === 'N1');
  if (n.niveau === 'N1') return e.filter(x => x.niveau === (vue === 'dosage' ? 'N2' : 'N3'));
  return e.filter(x => x.niveau === 'N4');
}
function nbSpe(n, vue) { return n.niveau === 'N4' ? n.specialites.length : enfantsVue(n, vue).reduce((a, x) => a + nbSpe(x, vue), 0); }
function texte(n, vue) {
  if (n._t && n._t[vue]) return n._t[vue];
  const t = fold(n.label) + ' ' + n.specialites.map(s => fold(s.nom + ' ' + s.labo + ' ' + s.dosage)).join(' ') + ' ' + enfantsVue(n, vue).map(x => texte(x, vue)).join(' ');
  (n._t = n._t || {})[vue] = t; return t;
}
function libelleN4(n, vue) {
  // sous N2 on montre la forme, sous N3 le dosage
  if (vue === 'dosage') return n.forme ? n.forme.fr : n.label;
  return n.label.split(', ').slice(0, -1).join(', ') || n.label;
}
function rendre(n, vue, q, ouvert) {
  const li = document.createElement('li'); li.className = n.niveau;
  const enf = enfantsVue(n, vue).filter(x => !q || texte(x, vue).includes(q)).sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }));
  const head = document.createElement('div'); head.className = 'n';
  const lb = n.niveau === 'N4' ? libelleN4(n, vue) : n.label;
  head.innerHTML = '<span class="car"></span><span class="tag"></span><span class="lb"></span><span class="cnt"></span>';
  head.querySelector('.tag').textContent = n.niveau;
  head.querySelector('.lb').textContent = n.niveau === 'C' ? n.label.replace(/^Médicament contenant /, '') : lb;
  head.querySelector('.cnt').textContent = nbSpe(n, vue) + ' spéc.';
  if (n.forme && n.forme.edqm && n.niveau !== 'N2') { const e = document.createElement('span'); e.className = 'edqm'; e.textContent = 'EDQM ' + n.forme.edqm; head.appendChild(e); }
  if (n.aRelire) { const r = document.createElement('span'); r.className = 'rel'; r.textContent = 'à relire'; head.appendChild(r); }
  li.appendChild(head);
  const ul = document.createElement('ul'); li.appendChild(ul);
  const car = head.querySelector('.car');
  let rempli = false;
  const remplir = () => {
    if (rempli) return; rempli = true;
    for (const x of enf) ul.appendChild(rendre(x, vue, q, !!q));
    if (n.niveau === 'N4') for (const s of n.specialites) {
      const l = document.createElement('li'); l.className = 'spe';
      l.innerHTML = '● <b></b> <span></span>';
      l.querySelector('b').textContent = s.nom;
      l.querySelector('span').textContent = '— ' + [s.labo, s.pays, s.n_enreg, '« ' + (s.dosage || '') + ' / ' + (s.forme || '') + ' »'].filter(Boolean).join(' · ');
      ul.appendChild(l);
    }
  };
  const basculer = o => { if (o) remplir(); ul.style.display = o ? '' : 'none'; car.textContent = o ? '▾' : '▸'; };
  head.onclick = () => basculer(ul.style.display === 'none');
  basculer(ouvert);
  return li;
}
function dessiner() {
  const q = fold(document.getElementById('q').value.trim());
  const vue = document.querySelector('input[name=v]:checked').value;
  const racine = document.getElementById('arbre'); racine.innerHTML = '';
  const ul = document.createElement('ul');
  const rs = A.racines.map(id => N[id]).filter(n => !q || texte(n, vue).includes(q));
  for (const n of rs.slice(0, 300)) ul.appendChild(rendre(n, vue, q, q.length > 2 && rs.length < 15));
  racine.appendChild(ul);
}
let t; document.getElementById('q').oninput = () => { clearTimeout(t); t = setTimeout(dessiner, 150); };
document.querySelectorAll('input[name=v]').forEach(r => r.onchange = dessiner);
dessiner();
</script></body></html>
`
}

// ─── Lecture des données et point d'entrée ─────────────────────────────────

async function lire(args: string[]): Promise<{ lignes: LigneOntologie[]; version: string }> {
  const i = args.indexOf('--json')
  if (i >= 0) {
    const d = JSON.parse(readFileSync(args[i + 1], 'utf-8'))
    return { lignes: d.enregistrements ?? d, version: d.version ?? args[i + 1] }
  }
  if (args.includes('--db')) {
    const { getPool } = await import('../lib/db.ts')
    const pool = getPool()
    const { rows } = await pool.query('SELECT id, n_enreg, dci, nom_marque, forme, dosage, labo, pays, statut FROM enregistrements ORDER BY id')
    const v = await pool.query('SELECT version_label FROM nomenclature_versions ORDER BY id DESC LIMIT 1')
    await pool.end?.()
    return { lignes: rows, version: v.rows[0]?.version_label ?? 'inconnue' }
  }
  throw new Error('Préciser --json <fichier> ou --db')
}

async function main() {
  const args = process.argv.slice(2)
  const iOut = args.indexOf('--out')
  const out = iOut >= 0 ? args[iOut + 1] : 'data/ontologie'
  const { lignes, version } = await lire(args)
  const { noeuds, stats } = construire(lignes)
  const arbre = versArbre(noeuds)
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'ontologie_produit.ttl'), versTurtle(noeuds, version))
  writeFileSync(join(out, 'arbre_produit.json'), JSON.stringify(arbre))
  writeFileSync(join(out, 'arbre_produit.html'), versHtml(arbre, stats, version))
  writeFileSync(join(out, 'stats.json'), JSON.stringify(stats, null, 2))
  console.log(JSON.stringify(stats, null, 2))
  console.log(`→ ${out}/ontologie_produit.ttl, arbre_produit.json, arbre_produit.html`)
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1) })
