import { Search } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAgenda } from '@/api/agenda'
import { useParticipants } from '@/api/participants'
import { useActivityNames } from '@/api/studies'
import { ca } from '@/i18n/ca'
import { cn } from '@/lib/utils'
import { searchAll, type SearchResult } from './search-results'

export function SearchBox() {
  const listId = useId()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  // Les dades només es demanen quan algú comença a cercar.
  const enabled = text.trim() !== ''
  const participants = useParticipants({ enabled })
  const agenda = useAgenda({ enabled })
  const activityName = useActivityNames({ enabled })

  const isReady = participants.data !== undefined && agenda.data !== undefined
  const results = isReady
    ? searchAll(text, {
        participants: participants.data,
        resources: agenda.data.resources,
        appointments: agenda.data.appointments,
        activityName,
      })
    : []
  const visible = open && enabled

  const message = () => {
    if (participants.isError || agenda.isError) return ca.search.error
    if (!isReady) return ca.search.loading
    return results.length === 0 ? ca.search.empty(text.trim()) : null
  }

  const go = (result: SearchResult) => {
    setText('')
    setOpen(false)
    void navigate(result.to)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return setOpen(false)
    if (!visible || results.length === 0) return
    if (event.key === 'ArrowDown') setActive((active + 1) % results.length)
    else if (event.key === 'ArrowUp') setActive((active - 1 + results.length) % results.length)
    else if (event.key === 'Enter') go(results[active] ?? results[0]!)
    else return
    event.preventDefault()
  }

  return (
    <div
      className="relative -ml-2 w-full max-w-90"
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
    >
      <Search className="pointer-events-none absolute top-2.5 left-2 size-4 text-ink-soft" aria-hidden />
      <input
        type="text"
        spellCheck={false}
        autoComplete="off"
        role="combobox"
        aria-label={ca.search.placeholder}
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={visible && results.length > 0 ? `${listId}-${active}` : undefined}
        placeholder={ca.search.placeholder}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-9 w-full rounded-control bg-transparent pr-2 pl-8 placeholder:text-ink-soft"
      />
      {visible && (
        <div className="absolute top-full left-0 z-40 mt-1.5 max-h-[70vh] w-90 overflow-y-auto rounded-control border border-line-strong bg-surface p-1 shadow-lg">
          <p role="status" className={cn(message() && 'px-2 py-2 text-ink-soft')}>
            {message()}
          </p>
          <ul id={listId} role="listbox" aria-label={ca.search.results}>
            {results.map((result, index) => (
              <li key={result.key} role="presentation">
                {result.group !== results[index - 1]?.group && (
                  <p role="presentation" className="px-2 pt-2 pb-1 text-small font-semibold text-ink-soft">
                    {ca.search[result.group]}
                  </p>
                )}
                <div
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  // El clic no ha de treure el focus del camp abans de navegar.
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => go(result)}
                  className="flex min-h-8 cursor-pointer items-center justify-between gap-4 rounded-block px-2 py-1 aria-selected:bg-brand-soft aria-selected:text-brand-strong"
                >
                  {result.label}
                  <span className="shrink-0 text-small text-ink-soft">{result.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
