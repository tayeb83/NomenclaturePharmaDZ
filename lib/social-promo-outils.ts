/**
 * DwaDZ — campagne Facebook des deux outils de vérification (interactions, allergie).
 * Quatre brouillons déposés dans la file par le bouton « Promouvoir les outils » de /admin/social : rien ne part sans
 * validation. Le lien est ajouté à la publication, avec ses UTM : les visites reviennent en « Facebook » dans /admin/outils.
 */
import type { PostCandidate } from './facebook-content'
import { hashtagsPour } from './social-core.ts'

const tags = (theme: string) => hashtagsPour('nouveaute', theme)

export const PROMO_OUTILS: PostCandidate[] = [
  {
    rubrique: 'nouveaute',
    titre: 'Outil : vérifier les interactions d’une ordonnance',
    dedupKey: 'outils:interactions',
    lien: '/verifier-ordonnance',
    corps: `💊 Ces médicaments vont-ils ensemble ? Vérifiez en quelques secondes.

Nouveau sur DwaDZ : ajoutez 2 à 6 médicaments, par marque ou par substance.
Vous voyez la gravité, le risque et la conduite à tenir, selon le Thesaurus de l’ANSM.
Gratuit, sans compte, en français et en arabe.

Pensé pour les étudiants et les pharmaciens. Il ne remplace pas l’avis d’un professionnel : n’arrêtez jamais un traitement seul.

👉 Essayez avec une ordonnance :

${tags('Interactions')}`,
    visuel: {
      icon: 'pill', kicker: 'Nouvel outil', headline: 'Ces médicaments vont-ils ensemble ?',
      subtitle: 'De 2 à 6 médicaments à la fois',
      note: { label: 'Vous obtenez', text: 'La gravité, le risque et la conduite à tenir, selon le Thesaurus de l’ANSM.' },
      tags: ['Gratuit', 'Sans compte', 'Français et arabe'], accent: 'teal', cta: 'Vérifier une ordonnance',
    },
  },
  {
    rubrique: 'nouveaute',
    titre: 'Quiz : clarithromycine + simvastatine',
    dedupKey: 'outils:quiz-clarithromycine-simvastatine',
    lien: '/verifier-ordonnance?m=CLARITHROMYCINE&m=SIMVASTATINE',
    corps: `🎓 Quiz : clarithromycine + simvastatine sur la même ordonnance. Vous dispensez ?

A. Oui, sans problème
B. Oui, avec une précaution d’emploi
C. Non, c’est contre-indiqué

Répondez en commentaire et dites pourquoi, avant de regarder la réponse.

👉 La réponse, avec le risque et la source ANSM :

${tags('Quiz')}`,
    visuel: {
      icon: 'pill', kicker: 'Quiz pharmacie', headline: 'Clarithromycine + simvastatine',
      note: { label: 'Sur la même ordonnance', text: 'Vous dispensez ?' },
      tagsLabel: 'Votre réponse', tags: ['A. Oui', 'B. Avec précaution', 'C. Contre-indiqué'],
      accent: 'teal', cta: 'Voir la réponse',
    },
  },
  {
    rubrique: 'nouveaute',
    titre: 'Outil : vérifier une allergie',
    dedupKey: 'outils:allergie',
    lien: '/verifier-allergie',
    corps: `🩺 Un patient allergique aux pénicillines : ce médicament est-il concerné ?

Nouveau sur DwaDZ : choisissez l’allergie (pénicillines, aspirine, sulfamides…), puis les médicaments à vérifier.
L’outil indique si la substance est en cause, ou si elle est de la même classe.

Les excipients ne sont pas vérifiés, et « rien de signalé » ne veut pas dire « sans risque » : l’avis du pharmacien ou du médecin reste indispensable.

👉 Essayez, c’est gratuit et sans compte :

${tags('Allergies')}`,
    visuel: {
      icon: 'alert', kicker: 'Nouvel outil', headline: 'Allergie : médicament concerné ?',
      note: { label: 'En deux étapes', text: 'Choisissez l’allergie connue, puis les médicaments à vérifier.' },
      tagsLabel: 'Par exemple', tags: ['Pénicillines', 'Aspirine', 'Sulfamides', 'Céphalosporines'], accent: 'teal', cta: 'Vérifier une allergie',
    },
  },
  {
    rubrique: 'nouveaute',
    titre: 'Les deux outils (arabe)',
    dedupKey: 'outils:arabe',
    lien: '/verifier-ordonnance',
    corps: `💊 هل يمكن الجمع بين هذه الأدوية؟ تحقق في ثوانٍ على DwaDZ.

جديد: أداتان مجانيتان ودون حساب، للطلبة والصيادلة.
✅ التداخلات: من 2 إلى 6 أدوية، مع درجة الخطورة والسلوك الواجب اتباعه حسب دليل ANSM.
🩺 الحساسية: اختر الحساسية المعروفة ثم الأدوية المراد التحقق منها.

هذه المعلومات لا تغني عن استشارة الطبيب أو الصيدلي، فلا توقف علاجك من تلقاء نفسك.

👈 جرّبها الآن:

${tags('Interactions')}`,
    visuel: {
      icon: 'pill', kicker: 'Nouveaux outils', headline: 'Interactions et allergies',
      note: { label: 'Vérifier avant de dispenser', text: 'Deux outils pour les étudiants et les pharmaciens, en français et en arabe.' },
      tags: ['Gratuit', 'Sans compte'], accent: 'teal', cta: 'Essayer maintenant',
    },
  },
]

/** Un post tous les deux jours à partir de demain, 7 h UTC : avant le passage du cron de publication (8 h UTC). */
export function datesPromo(n: number, maintenant = new Date()): Date[] {
  return Array.from({ length: n }, (_, i) =>
    new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate() + 1 + 2 * i, 7)))
}
