// Copie l'app web DwaDZ (dossier www/ du dépôt dwadz-mobile) dans public/app/,
// servie en PWA installable sur https://dzair-pharma.net/app/index.html.
//   node scripts/sync-app-pwa.mjs ../dwadz-mobile
// Le dépôt mobile reste la source unique : ne pas modifier public/app/ à la main.
import { cpSync, existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const mobile = process.argv[2]
if (!mobile) {
  console.error('Usage : node scripts/sync-app-pwa.mjs <chemin du dépôt dwadz-mobile>')
  process.exit(1)
}
const src = resolve(mobile, 'www')
if (!existsSync(resolve(src, 'index.html'))) {
  console.error('www/index.html introuvable dans ' + src)
  process.exit(1)
}
const dest = new URL('../public/app/', import.meta.url)
rmSync(dest, { recursive: true, force: true })
cpSync(src, dest, { recursive: true })
console.log('app web copiée : ' + src + ' → public/app/')
