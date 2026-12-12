import { useStudies } from '@/api/studies'
import { FilterSelect } from '@/components/filter-select'
import { ca } from '@/i18n/ca'
import { useStudyFilter } from './study-filter'

const ALL = 'all'

/** Només estudis actius: els altres encara no tenen participants ni cites. */
export function StudySelect({ className }: { className?: string }) {
  const { studyId, setStudyId } = useStudyFilter()
  const active = useStudies().data?.filter((study) => study.status === 'active') ?? []
  return (
    <FilterSelect
      label={ca.header.studyLabel}
      value={studyId ?? ALL}
      options={[
        { value: ALL, label: ca.header.allStudies },
        ...active.map((study) => ({ value: study.id, label: study.name })),
      ]}
      onChange={(value) => setStudyId(value === ALL ? undefined : value)}
      className={className}
    />
  )
}
