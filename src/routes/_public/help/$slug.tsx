import { createFileRoute, notFound } from '@tanstack/react-router'
import { findHelpArticleBySlug } from '@/features/help/content/article-catalog'
import { HelpArticlePage } from '@/features/help/help-article-page'

export const Route = createFileRoute('/_public/help/$slug')({
  loader: ({ params }) => {
    const article = findHelpArticleBySlug(params.slug)
    if (!article) {
      throw notFound()
    }
    return { slug: article.slug }
  },
  head: ({ params }) => {
    const article = findHelpArticleBySlug(params.slug)
    return {
      meta: [
        {
          title: article
            ? `${article.title} — Help center — Specenter`
            : 'Page not found — Specenter',
        },
        ...(article ? [{ name: 'description', content: article.description }] : []),
      ],
    }
  },
  component: HelpArticleRouteComponent,
})

function HelpArticleRouteComponent() {
  const { slug } = Route.useParams()
  return <HelpArticlePage slug={slug} />
}
