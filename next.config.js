/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // App web DwaDZ (PWA, copiée dans public/app/ par `npm run sync:app`).
  // Son adresse est /app/index.html : sous /app/, ses chemins relatifs et la
  // portée de son service worker fonctionnent sans réécriture.
  async redirects() {
    return [{ source: '/app', destination: '/app/index.html', permanent: false }]
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'pharmaveille-dz.com',
      },
    ],
  },
  experimental: {
    serverActions: {
      // Augmenter la limite pour l'upload des fichiers Excel MIPH (peuvent dépasser 4 Mo)
      bodySizeLimit: '50mb',
    },
    // Polices + logo lus via fs par lib/garde-social.tsx (images de garde) —
    // à inclure explicitement dans le bundle des fonctions serverless
    // qui génèrent ces images.
    outputFileTracingIncludes: {
      '/api/garde/social-image': ['./assets/fonts/**', './assets/dwadz-logo.png'],
      '/api/cron/garde-daily': ['./assets/fonts/**', './assets/dwadz-logo.png'],
      '/api/publish': ['./assets/fonts/**', './assets/dwadz-logo.png'],
      // Visuels des publications thématiques (lib/social-visual.tsx).
      '/api/cron/social-publish': ['./assets/fonts/**', './assets/dwadz-logo.png'],
      '/api/admin/social/*': ['./assets/fonts/**', './assets/dwadz-logo.png'],
      '/api/admin/social/*/image': ['./assets/fonts/**', './assets/dwadz-logo.png'],
    },
  },
}

module.exports = nextConfig
