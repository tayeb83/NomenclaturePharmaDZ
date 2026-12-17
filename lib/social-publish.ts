/**
 * Publication d'un post thématique de la file (social_content_queue) sur la
 * Page Facebook : une photo — le visuel « Casbah » de lib/social-visual.tsx —
 * accompagnée de la légende (accroche, appel à l'action, lien, hashtags).
 *
 * Le lien porte des paramètres UTM (trafic mesurable par post). Avec
 * `lien_commentaire`, il part en premier commentaire de la Page plutôt que
 * dans la légende. Si la génération ou l'envoi de l'image échoue, on retombe
 * sur le post texte (lien dans la légende) pour ne pas perdre la
 * publication. SOCIAL_POST_IMAGES=0 désactive les images.
 */
import { fetchFacebookPostStats, postFacebookComment, postFacebookPhoto, postToFacebook } from '@/lib/social'
import { composeMessage, lienDuPost, postsARelever, saveStats, type SocialPost } from '@/lib/facebook-content'
import { texteCommentaireLien } from '@/lib/social-core'
import { renderPostImagePng } from '@/lib/social-visual'

type PublishInput = Pick<SocialPost, 'rubrique' | 'titre' | 'corps' | 'lien' | 'visuel'> &
  Partial<Pick<SocialPost, 'id' | 'lien_commentaire'>>

export async function publishPostToFacebook(
  post: PublishInput
): Promise<{ success: boolean; postId?: string; error?: string; warning?: string }> {
  const lien = lienDuPost(post)

  if (process.env.SOCIAL_POST_IMAGES !== '0') {
    try {
      const png = await renderPostImagePng(post)
      const res = await postFacebookPhoto(png, composeMessage(post))
      if (res.success) {
        if (post.lien_commentaire && lien && res.postId) {
          const c = await postFacebookComment(res.postId, texteCommentaireLien(lien, post.rubrique))
          if (!c.success) {
            console.error('[social-publish] Commentaire du lien refusé:', c.error)
            return { ...res, warning: `Publié, mais le lien n’a pas pu être ajouté en commentaire : ${c.error}` }
          }
        }
        return res
      }
      console.error('[social-publish] Photo refusée, repli sur post texte:', res.error)
    } catch (err: any) {
      console.error('[social-publish] Image impossible, repli sur post texte:', err?.message || err)
    }
  }

  // Repli texte : le lien va toujours dans la légende (l'aperçu de lien remplace l'image).
  return postToFacebook(composeMessage({ ...post, lien_commentaire: false }))
}

/**
 * Relève les statistiques Facebook des posts publiés ces 30 derniers jours
 * (les moins récemment relevés d'abord). Appelé par le cron de publication et
 * par le bouton de l'admin. Ne lève pas d'exception : renvoie un bilan.
 */
export async function refreshPostStats(limite = 15): Promise<{ updated: number; errors: string[] }> {
  let posts: SocialPost[]
  try {
    posts = await postsARelever(30, limite)
  } catch (err: any) {
    // Colonnes de sql/48_social_qualite.sql absentes.
    if (err?.code === '42703') return { updated: 0, errors: ['Appliquez sql/48_social_qualite.sql pour suivre les statistiques.'] }
    throw err
  }
  let updated = 0
  const errors: string[] = []
  for (const p of posts) {
    const { stats, error } = await fetchFacebookPostStats(p.fb_post_id!)
    if (stats) {
      await saveStats(p.id, stats)
      updated++
    } else if (error) {
      errors.push(`#${p.id} : ${error}`)
    }
  }
  return { updated, errors }
}
