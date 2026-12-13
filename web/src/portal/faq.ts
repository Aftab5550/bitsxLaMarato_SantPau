import type { FaqEntry } from '@/api/portal-contract'
import { normalize } from '@/lib/text'

export type FaqResult = { kind: 'answers'; entries: FaqEntry[] } | { kind: 'clinical' } | { kind: 'none' }

/** Si la pregunta en conté un, l'app no respon res: ho ha de fer l'equip. Escrits com els deixa `normalize`. */
const CLINICAL = [
  'dolor', 'mal de', 'fa mal', 'mareig', 'mareja', 'marejo', 'febre', 'caigu', 'sagn', 'sang al', 'vomit',
  'medica', 'pastill', 'dosi', 'farmac', 'tractament', 'efecte', 'simptom', 'malament', 'malalt', 'allerg',
  'pitjor', 'dormi', 'respir', 'nause', 'picor', 'pressio', 'insulin', 'embaras', 'marcapas', 'protesi', 'urgenci', 'conduir',
  'resultat', 'diagnos',
  // Què pot menjar o prendre abans d'una prova també ho diu l'equip.
  'prendre', 'prenc', 'deju', 'esmorz', 'menjar', 'beure',
]

/** Les que surten a gairebé qualsevol pregunta. Sense altres paraules en comú, no n'hi ha prou per respondre. */
const IGNORED = new Set(
  ('a al als amb cap com de del dels el els em en es et ha hi ho i la les li lo me meu meva meus meves mes o on per que qui quin quina ' +
    'quins quines quan quant se si soc son te tinc un una uns unes us va vaig vull puc pot cal he hem esta estic the venir vinc visita visites').split(' '),
)

const wordsOf = (text: string) =>
  normalize(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1 && !IGNORED.has(word))

/** "canviar" i "canvi", "acompanyant" i "acompanyar": les cinc primeres lletres. */
const STEM = 5
const sameWord = (a: string, b: string) =>
  a === b || (a.length >= STEM && b.length >= STEM && a.slice(0, STEM) === b.slice(0, STEM))

/** Només tria entre respostes ja escrites i autoritzades. En un dubte, no respon. */
export function searchFaq(entries: readonly FaqEntry[], query: string): FaqResult {
  const normalized = normalize(query).replace(/\s+/g, ' ').trim()
  // La pregunta del catàleg, tal com és: la resposta ja està autoritzada, encara que parli de salut.
  const exact = entries.find((entry) => normalize(entry.question).trim() === normalized)
  if (exact) return { kind: 'answers', entries: [exact] }
  if (CLINICAL.some((term) => normalized.includes(term))) return { kind: 'clinical' }

  const asked = wordsOf(query)
  const scored = entries.map((entry) => {
    const words = wordsOf([entry.question, ...entry.keywords].join(' '))
    return { entry, score: asked.filter((word) => words.some((other) => sameWord(word, other))).length }
  })
  const best = Math.max(0, ...scored.map((item) => item.score))
  if (best === 0) return { kind: 'none' }
  return { kind: 'answers', entries: scored.filter((item) => item.score === best).map((item) => item.entry) }
}
