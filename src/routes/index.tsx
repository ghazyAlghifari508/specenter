import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: IndexPage,
})

function IndexPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-normal tracking-tight">Specenter</h1>
      <p className="mt-2 text-sm text-neutral-600">Application foundation initialized.</p>
      <p className="mt-4 font-mono text-xs text-neutral-500">F01 · Full-Stack Foundation</p>
    </main>
  )
}
