import { useStudies } from '@/api/studies'
import { FilterSelect } from '@/components/filter-select'
import { ca } from '@/i18n/ca'
import { useStudyFilter } from './study-filter'

const ALL = 'all'

/** Els altres estudis del tauler de Direcció: a la demo no tenen cites ni pacients. */
const DASHBOARD_STUDIES = [
  { value: 'ONC-024', label: 'ONC-024 · Oncologia' },
  { value: 'CARD-012', label: 'CARD-012 · Cardiologia' },
  { value: 'DERM-016', label: 'DERM-016 · Dermatologia' },
]

/** Els estudis actius, amb dades, i després els del tauler de Direcció. */
export function StudySelect({ className }: { className?: string }) {
  const { studyId, setStudyId } = useStudyFilter()
  const active = useStudies().data?.filter((study) => study.status === 'active') ?? []
  return (
    <FilterSelect
      label={ca.header.studyLabel}
      value={studyId ?? ALL}
      options={[
        { value: ALL, label: ca.header.allStudies },
        ...active.map((study) => ({ value: study.id, label: `${study.name} · Neurologia` })),
        ...DASHBOARD_STUDIES,
      ]}
      onChange={(value) => setStudyId(value === ALL ? undefined : value)}
      className={className}
    />
  )
}
