import { createContext, useContext } from 'react'

export interface StudyFilter {
  /** undefined = tots els estudis */
  studyId: string | undefined
  setStudyId: (id: string | undefined) => void
}

export const StudyFilterContext = createContext<StudyFilter | null>(null)

/** Estudi triat a la capçalera. Filtra totes les pantalles. */
export function useStudyFilter(): StudyFilter {
  const filter = useContext(StudyFilterContext)
  if (!filter) throw new Error('useStudyFilter només funciona dins de Layout')
  return filter
}
