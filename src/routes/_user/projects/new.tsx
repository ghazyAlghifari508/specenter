import { createFileRoute } from '@tanstack/react-router'
import { IdeaComposerPage } from '@/features/discovery/idea-composer-page'

export const Route = createFileRoute('/_user/projects/new')({
  head: () => ({
    meta: [
      { title: 'New project — Specenter' },
      {
        name: 'description',
        content:
          'Describe your project idea and prepare tailored discovery questions in Specenter.',
      },
    ],
  }),
  component: NewProjectHandoffPage,
})

export function NewProjectHandoffPage() {
  return <IdeaComposerPage />
}
