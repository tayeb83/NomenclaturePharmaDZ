// Copie les fichiers de Tesseract.js (OCR open source, Apache 2.0) dans public/tesseract/,
// pour que la lecture d'ordonnance ne dépende d'aucun CDN extérieur.
// Lancé automatiquement avant `npm run dev` et `npm run build`. Dossier ignoré par git.
import { cpSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const dest = new URL('../public/tesseract/', import.meta.url).pathname
mkdirSync(join(dest, 'lang'), { recursive: true })

const dist = join(dirname(require.resolve('tesseract.js/package.json')), 'dist')
cpSync(join(dist, 'worker.min.js'), join(dest, 'worker.min.js'))

// Seules les variantes « lstm » servent (moteur par défaut de Tesseract.js).
const core = dirname(require.resolve('tesseract.js-core/package.json'))
for (const f of readdirSync(core)) {
  if (/^tesseract-core.*lstm\.(js|wasm|wasm\.js)$/.test(f)) cpSync(join(core, f), join(dest, f))
}

// Français, modèle compact « best_int » (≈ 0,7 Mo).
const fra = dirname(require.resolve('@tesseract.js-data/fra/package.json'))
cpSync(join(fra, '4.0.0_best_int', 'fra.traineddata.gz'), join(dest, 'lang', 'fra.traineddata.gz'))
console.log('tesseract : fichiers copiés dans public/tesseract/')
