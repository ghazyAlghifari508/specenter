import { createContext, useContext, useState, type ReactNode } from 'react'
import type { ProjectSortOption } from '@/schemas/project'

interface DashboardContextValue {
  searchQuery: string
  setSearchQuery: (query: string) => void
  clearSearch: () => void
  sortBy: ProjectSortOption
  setSortBy: (sort: ProjectSortOption) => void
  mobileMenuOpen: boolean
  setMobileMenuOpen: (open: boolean) => void
}

const DashboardContext = createContext<DashboardContextValue | null>(null)

export function DashboardProvider({ children }: { children: ReactNode }) {
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<ProjectSortOption>('last-modified')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <DashboardContext.Provider
      value={{
        searchQuery,
        setSearchQuery,
        clearSearch: () => setSearchQuery(''),
        sortBy,
        setSortBy,
        mobileMenuOpen,
        setMobileMenuOpen,
      }}
    >
      {children}
    </DashboardContext.Provider>
  )
}

export function useDashboardState(): DashboardContextValue {
  const ctx = useContext(DashboardContext)
  if (!ctx) {
    throw new Error('useDashboardState must be used within DashboardProvider')
  }
  return ctx
}
