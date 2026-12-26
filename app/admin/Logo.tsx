/** Étoile à huit branches du bandeau de zellige du site public. */
const ETOILE = '28,3 33.2,15.4 45.7,10.3 40.6,22.8 53,28 40.6,33.2 45.7,45.7 33.2,40.6 28,53 22.8,40.6 10.3,45.7 15.4,33.2 3,28 15.4,22.8 10.3,10.3 22.8,15.4'

export default function Logo() {
  return (
    <svg width="36" height="36" viewBox="0 0 56 56" aria-hidden>
      <polygon points={ETOILE} fill="#1d4e9e" stroke="#d9a441" strokeWidth="2" />
      <text x="28" y="33.5" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">Dz</text>
    </svg>
  )
}
