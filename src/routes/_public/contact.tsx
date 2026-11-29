import { createFileRoute } from '@tanstack/react-router'
import { ContactPage } from '@/features/contact/contact-page'
import { parseContactTopicParam, type ContactTopic } from '@/features/contact/contact-schema'

interface ContactRouteSearch {
  topic?: ContactTopic
}

export const Route = createFileRoute('/_public/contact')({
  validateSearch: (search: Record<string, unknown>): ContactRouteSearch => {
    const parsedTopic = parseContactTopicParam(search.topic)
    return parsedTopic ? { topic: parsedTopic } : {}
  },
  head: () => ({
    meta: [
      { title: 'Contact — Specenter' },
      {
        name: 'description',
        content: 'Get help with Specenter or share your feedback.',
      },
    ],
  }),
  component: ContactRouteComponent,
})

function ContactRouteComponent() {
  const { topic } = Route.useSearch()
  return <ContactPage initialTopic={topic ?? ''} />
}
