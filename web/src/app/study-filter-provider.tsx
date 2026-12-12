import { useMemo, useState, type ReactNode } from 'react'
import { StudyFilterContext } from './study-filter'

const KEY = 'study-filter'

export function StudyFilterProvider({ children }: { children: ReactNode }) {
  const [studyId, setState] = useState<string | undefined>(() => {
    try { return sessionStorage.getItem(KEY) ?? undefined } catch { return undefined }
  })
  const value = useMemo(
    () => ({
      studyId,
      setStudyId: (id: string | undefined) => {
        try {
          if (id) sessionStorage.setItem(KEY, id)
          else sessionStorage.removeItem(KEY)
        } catch { /* sense emmagatzematge */ }
        setState(id)
      },
    }),
    [studyId],
  )
  return <StudyFilterContext value={value}>{children}</StudyFilterContext>
}
