import { FilterSelect } from '@/components/filter-select'
import { ca } from '@/i18n/ca'
import { useStudyFilter } from './study-filter'

const ALL = 'all'

/** Els quatre estudis del tauler de Direcció. Només NEURO-RUTA 02 té dades d'exemple a la demo. */
const STUDIES = [
  { value: 'NEURO-RUTA-02', label: 'NEURO-RUTA 02 · Neurologia' },
  { value: 'ONC-024', label: 'ONC-024 · Oncologia' },
  { value: 'CARD-012', label: 'CARD-012 · Cardiologia' },
  { value: 'DERM-016', label: 'DERM-016 · Dermatologia' },
]

export function StudySelect({ className }: { className?: string }) {
  const { studyId, setStudyId } = useStudyFilter()
  return (
    <FilterSelect
      label={ca.header.studyLabel}
      value={studyId ?? ALL}
      options={[
        { value: ALL, label: ca.header.allStudies },
        ...STUDIES,
      ]}
      onChange={(value) => setStudyId(value === ALL ? undefined : value)}
      className={className}
    />
  )
}
