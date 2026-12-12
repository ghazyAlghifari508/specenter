import { createFileRoute } from '@tanstack/react-router'
import { LandingPage } from '@/features/landing/landing-page'

export const Route = createFileRoute('/_public/')({
  head: () => ({
    meta: [
      { title: 'Specenter — Plan your app before you write a line of code' },
      {
        name: 'description',
        content:
          'Specenter turns a rough idea into a structured feature breakdown, a product specification, acceptance criteria, and ordered implementation tasks you can hand to your coding agent.',
      },
    ],
  }),
  component: LandingPage,
})
