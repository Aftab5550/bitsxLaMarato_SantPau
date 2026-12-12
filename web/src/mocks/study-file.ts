/** Lectura d'un estudi en JSON a la demo. El format definitiu i la validació completa són del backend. */
import type { Study } from '@/api/contract'

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isWhole = (value: unknown): value is number => Number.isInteger(value)

type StudyFile = Pick<Study, 'id' | 'name' | 'version' | 'participants' | 'visits' | 'activities' | 'soa' | 'rules' | 'participant_guide'>

/** null si no s'assembla a un estudi. Si s'hi assembla, l'estudi i tots els errors alhora. */
export function readStudyFile(body: unknown): { study: Study; errors: { path: string; message: string }[] } | null {
  if (!isObject(body)) return null
  const { visits, activities, soa, rules, participant_guide: guides } = body
  const lists = [visits, activities, rules]
  if (!lists.every((list) => Array.isArray(list) && list.every(isObject))) return null
  if (!isObject(soa) || !Object.values(soa).every(isObject)) return null

  const errors: { path: string; message: string }[] = []
  const check = (ok: boolean, path: string, message: string) => {
    if (!ok) errors.push({ path, message })
  }
  for (const key of ['id', 'name', 'version']) check(isText(body[key]), key, 'Falta aquest camp.')
  check(isWhole(body.participants) && body.participants > 0, 'participants', 'Ha de ser un nombre enter més gran que 0.')

  const readIds = (name: string, list: Json[]) => {
    check(list.length > 0, name, 'La llista és buida.')
    const ids = new Set<string>()
    list.forEach((item, index) => {
      const id = item.id
      if (!isText(id)) return check(false, `${name}[${index}].id`, 'Falta aquest camp.')
      check(!ids.has(id), `${name}[${index}].id`, `L’identificador ${id} està repetit.`)
      ids.add(id)
    })
    return ids
  }
  const visitIds = readIds('visits', visits as Json[])
  const activityIds = readIds('activities', activities as Json[])
  readIds('rules', rules as Json[])

  for (const [index, visit] of (visits as Json[]).entries()) {
    const path = `visits[${index}]`
    check(isText(visit.name), `${path}.name`, 'Falta aquest camp.')
    check(isWhole(visit.order), `${path}.order`, 'Ha de ser un nombre enter.')
    if (!isWhole(visit.day_min) || !isWhole(visit.day_max)) check(false, path, 'Falten els dies de la finestra.')
    else check(visit.day_min <= visit.day_max, path, 'La finestra acaba abans de començar.')
  }
  for (const [index, activity] of (activities as Json[]).entries()) {
    const path = `activities[${index}]`
    const { duration_min: duration, groups } = activity
    for (const key of ['name', 'short_name']) check(isText(activity[key]), `${path}.${key}`, 'Falta aquest camp.')
    check(isWhole(duration) && duration > 0, `${path}.duration_min`, 'Ha de ser més gran que 0.')
    check(Array.isArray(groups) && groups.every(isText), `${path}.groups`, 'Ha de ser una llista de recursos.')
  }
  for (const [index, rule] of (rules as Json[]).entries()) {
    check(rule.type === 'HARD' || rule.type === 'SOFT', `rules[${index}].type`, 'Ha de ser HARD o SOFT.')
    check(isText(rule.description), `rules[${index}].description`, 'Falta aquest camp.')
  }
  for (const [activityId, marks] of Object.entries(soa as Record<string, Json>)) {
    check(activityIds.has(activityId), `soa.${activityId}`, 'Aquesta prova no existeix.')
    for (const [visitId, mark] of Object.entries(marks)) {
      const path = `soa.${activityId}.${visitId}`
      if (!visitIds.has(visitId)) check(false, path, 'Aquesta visita no existeix.')
      else check(mark === 'X' || mark === 'O' || mark === '-', path, 'Ha de ser X, O o -.')
    }
  }
  for (const id of activityIds) check(Object.hasOwn(soa, id), `soa.${id}`, 'Falta dir a quines visites es fa.')

  // Opcional: sense guia, el portal del participant només diu el nom de la prova.
  if (guides !== undefined) {
    check(isObject(guides), 'participant_guide', 'Ha de ser un objecte amb una guia per prova.')
    for (const [activityId, guide] of Object.entries(isObject(guides) ? guides : {})) {
      const path = `participant_guide.${activityId}`
      check(activityIds.has(activityId), path, 'Aquesta prova no existeix.')
      const complete =
        isObject(guide) &&
        ['name', 'what', 'companion'].every((key) => isText(guide[key])) &&
        ['before', 'bring', 'after'].every((key) => Array.isArray(guide[key]) && guide[key].every(isText))
      check(complete, path, 'La guia no està completa.')
    }
  }

  const file = body as unknown as StudyFile
  const text = (value: unknown) => (isText(value) ? value : '')
  return structuredClone({
    study: {
      id: text(file.id),
      name: text(file.name),
      version: text(file.version),
      status: 'to_review' as const,
      participants: isWhole(file.participants) ? file.participants : 0,
      period: null,
      example: body.example === true,
      visits: file.visits,
      activities: file.activities,
      soa: file.soa,
      rules: file.rules,
      ...(isObject(guides) && { participant_guide: file.participant_guide }),
    },
    errors,
  })
}

/** Els forats que necessita un estudi depenen de tot això. */
export const sameProtocol = (a: Study, b: Study): boolean => {
  const key = ({ id, participants, visits, activities, soa }: Study) =>
    JSON.stringify([id, participants, visits, activities, soa])
  return key(a) === key(b)
}
