import { Mic, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BigButton } from './components'
import { text } from './text'

type Results = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>
interface Recognition {
  lang: string
  continuous: boolean
  onresult: ((event: { resultIndex: number; results: Results }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

/** Els navegadors només deixen fer servir el micròfon amb HTTPS o a `localhost`. */
function recognizer(): (new () => Recognition) | undefined {
  if (!window.isSecureContext) return undefined
  const names = window as unknown as Record<string, (new () => Recognition) | undefined>
  return names.SpeechRecognition ?? names.webkitSpeechRecognition
}

/** Afegeix el que diu al que ja hi havia escrit. No envia res: ho ha de repassar i enviar la persona. */
export function Dictate({ value, max, onChange }: { value: string; max: number; onChange: (value: string) => void }) {
  const [listening, setListening] = useState(false)
  const [outcome, setOutcome] = useState<'heard' | 'failed' | null>(null)
  const recognition = useRef<Recognition | null>(null)
  const latest = useRef({ value, onChange })
  useEffect(() => {
    latest.current = { value, onChange }
  })
  useEffect(() => () => recognition.current?.abort(), [])

  const Recognizer = recognizer()
  if (!Recognizer) return <p className="text-ink-soft">{text.dictate.keyboard}</p>

  const start = () => {
    const session = new Recognizer()
    session.lang = 'ca-ES'
    session.continuous = true
    session.onresult = ({ resultIndex, results }) => {
      const heard = Array.from(results)
        .slice(resultIndex)
        .filter((item) => item.isFinal)
        .map((item) => item[0]!.transcript.trim())
      if (heard.length === 0) return
      const written = [latest.current.value.trim(), ...heard].filter(Boolean).join(' ').slice(0, max)
      latest.current.value = written
      latest.current.onChange(written)
      setOutcome('heard')
    }
    session.onerror = () => setOutcome('failed')
    session.onend = () => setListening(false)
    recognition.current = session
    setOutcome(null)
    setListening(true)
    session.start()
  }
  const message = outcome === 'failed' ? text.dictate.failed
    : listening ? text.dictate.listening
    : outcome === 'heard' ? text.dictate.check : ''
  return (
    <div>
      <BigButton variant="secondary" onClick={() => (listening ? recognition.current?.stop() : start())}>
        {listening ? <Square aria-hidden /> : <Mic aria-hidden />}
        {listening ? text.dictate.stop : text.dictate.start}
      </BigButton>
      <p role="status" className="mt-2 text-ink-soft empty:hidden">{message}</p>
    </div>
  )
}
