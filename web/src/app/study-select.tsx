import { ChevronDown } from 'lucide-react'
import { useStudies } from '@/api/studies'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ca } from '@/i18n/ca'
import { useStudyFilter } from './study-filter'

const ALL = 'all'

/** Només estudis actius: els altres encara no tenen participants ni cites. */
export function StudySelect() {
  const { studyId, setStudyId } = useStudyFilter()
  const active = useStudies().data?.filter((study) => study.status === 'active') ?? []
  const current = active.find((study) => study.id === studyId)?.name ?? ca.header.allStudies
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" className="px-3" aria-label={`${ca.header.studyLabel}: ${current}`}>
          {current}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={studyId ?? ALL}
          onValueChange={(value) => setStudyId(value === ALL ? undefined : value)}
        >
          <DropdownMenuRadioItem value={ALL}>{ca.header.allStudies}</DropdownMenuRadioItem>
          {active.map((study) => (
            <DropdownMenuRadioItem key={study.id} value={study.id}>
              {study.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
