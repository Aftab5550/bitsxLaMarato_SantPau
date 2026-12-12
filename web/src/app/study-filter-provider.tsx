import { useMemo, useState, type ReactNode } from 'react'
import { StudyFilterContext } from './study-filter'

const KEY = 'study-filter'

export function StudyFilterProvider({ children }: { children: ReactNode }) {
  const [studyId, setState] = useState<string | undefined>(() => sessionStorage.getItem(KEY) ?? undefined)
  const value = useMemo(
    () => ({
      studyId,
      setStudyId: (id: string | undefined) => {
        if (id) sessionStorage.setItem(KEY, id)
        else sessionStorage.removeItem(KEY)
        setState(id)
      },
    }),
    [studyId],
  )
  return <StudyFilterContext value={value}>{children}</StudyFilterContext>
}
