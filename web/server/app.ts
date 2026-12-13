/**
 * Servidor de demo: serveix la web i l'API simulada a més d'un aparell alhora.
 * Se'n va quan hi hagi backend. Les dades viuen en memòria i són sintètiques.
 */
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import type { CreateAppointmentRequest, MoveCheck, MoveRequest, RuleCheck, RuleId } from '@/api/contract'
import { dispatchText, isApiPath, type ApiCall } from '@/mocks/routes'
import type { Identity, MockApi } from '@/mocks/state'
import type { HttpPlanner, ValidateViolation } from './planner'

const ALL_HARD_RULES: readonly RuleId[] = Array.from({ length: 12 }, (_, i) => `R${String(i + 1).padStart(2, '0')}`)

const RULE_MESSAGES: Record<string, string> = {
  R01: 'El consentiment informat ha d’anar abans que la resta de proves.',
  R02: 'Fora de la finestra de dies permesa pel protocol.',
  R03: 'No respecta l’ordre obligatori de proves dins la visita.',
  R04: 'Falten informes previs de selecció (RM, PET o analítica) abans d’aquesta prova.',
  R05: 'Falta l’informe de la RM de seguretat o l’ordre obligatori de seguiment.',
  R06: 'No compleix les condicions del PET tau (dia diferent del PET amiloide i elegibilitat).',
  R07: 'Conflicte de disponibilitat, solapament o marge de 10 minuts en un recurs.',
  R08: 'No respecta el descans, el trasllat entre edificis o el màxim diari del participant.',
  R09: 'Fora de l’horari disponible del participant o de l’acompanyant.',
  R10: 'No es pot moure una cita ja completada o restringida.',
  R11: 'Falta una prova obligatòria del protocol.',
  R12: 'Una visita no pot començar abans de tancar l’anterior.',
}

const violationKey = (v: ValidateViolation) => `${v.rule}|${v.participant_id ?? ''}|${v.resource_id ?? ''}|${v.task ?? ''}`

const MAX_BODY = 1024 * 1024

const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

/** Cada web té la seva galeta: al mateix navegador poden conviure coordinació i un participant. */
interface Side {
  cookie: string
  identity: keyof Identity
  /** Valor de la galeta → identitat. El navegador no sap mai qui és. */
  sessions: Map<string, string>
}

const readCookie = (request: IncomingMessage, name: string): string | undefined =>
  request.headers.cookie
    ?.split(';')
    .map((part) => part.trim().split('='))
    .find(([key]) => key === name)?.[1]

/** null si el cos passa del límit. La resta es llegeix i es descarta, perquè el client rebi la resposta. */
function readBody(request: IncomingMessage): Promise<string | null> {
  return new Promise((done, fail) => {
    const chunks: Buffer[] = []
    let size = 0
    request.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size <= MAX_BODY) chunks.push(chunk)
      else done(null)
    })
    request.on('end', () => done(Buffer.concat(chunks).toString('utf8')))
    request.on('error', fail)
  })
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': CONTENT_TYPES['.json'], 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}

/** Camí dins de la carpeta, o null si en surt o no es pot llegir. */
function fileIn(distDir: string, pathname: string): string | null {
  try {
    const path = resolve(distDir, `.${decodeURIComponent(pathname)}`)
    return path.startsWith(distDir + sep) && !path.includes('\0') ? path : null
  } catch {
    return null
  }
}

export function createDemoServer({
  mock,
  distDir,
  planner,
}: {
  mock: MockApi
  distDir: string
  planner?: HttpPlanner
}): Server {
  const root = resolve(distDir)
  const web: Side = { cookie: 'ruta-web', identity: 'userId', sessions: new Map() }
  const portal: Side = { cookie: 'ruta-portal', identity: 'portalId', sessions: new Map() }

  const validateManualMove = async (identity: Identity, body: MoveRequest, baseCheck: MoveCheck): Promise<MoveCheck> => {
    if (!planner) return baseCheck
    let payload: ReturnType<MockApi['buildMoveValidation']>
    try {
      payload = mock.runAs(identity, () => mock.buildMoveValidation(body)).result
    } catch {
      return baseCheck
    }

    try {
      const [baseline, proposed] = await Promise.all([
        planner.validate(payload.current),
        planner.validate(payload.proposed),
      ])
      const existing = new Set(baseline.violations.map(violationKey))
      const added = proposed.violations.filter((item) => !existing.has(violationKey(item)))

      if (added.length === 0) {
        if (!baseCheck.allowed) return baseCheck
        return {
          ...baseCheck,
          allowed: true,
          checks: ALL_HARD_RULES.map((rule): RuleCheck => ({ rule, ok: true, message: null })),
        }
      }

      const existingChecks = baseCheck.checks.filter((item) => !item.ok)
      const seenRules = new Set(existingChecks.map((item) => item.rule))
      const extraChecks: RuleCheck[] = []
      const extraPeople = new Set(baseCheck.affected_participants)
      for (const violation of added) {
        if (violation.participant_id) extraPeople.add(violation.participant_id)
        if (seenRules.has(violation.rule)) continue
        seenRules.add(violation.rule)
        extraChecks.push({
          rule: violation.rule,
          ok: false,
          message: RULE_MESSAGES[violation.rule] ?? 'Incompleix una regla del protocol.',
        })
      }
      return {
        allowed: false,
        checks: [...existingChecks, ...extraChecks],
        affected_participants: [...extraPeople],
      }
    } catch (error: unknown) {
      console.error('[motor] Error en validar el moviment manual; es mantenen les comprovacions locals.', error)
      return baseCheck
    }
  }

  /** La cita nova passa pel motor com un moviment. Retorna el motiu si no es pot crear, o null. */
  const createProblem = async (identity: Identity, text: string): Promise<string | null> => {
    if (!planner) return null
    let payload: ReturnType<MockApi['buildCreateValidation']>
    try {
      const body = JSON.parse(text) as CreateAppointmentRequest
      payload = mock.runAs(identity, () => mock.buildCreateValidation(body)).result
    } catch {
      // Falta alguna cosa o no hi cap: ja ho diu la ruta normal, amb el seu missatge.
      return null
    }
    try {
      const [baseline, proposed] = await Promise.all([
        planner.validate(payload.current),
        planner.validate(payload.proposed),
      ])
      const existing = new Set(baseline.violations.map(violationKey))
      const added = proposed.violations.find((item) => !existing.has(violationKey(item)))
      return added ? `${added.rule}: ${RULE_MESSAGES[added.rule] ?? 'Incompleix una regla del protocol.'}` : null
    } catch (error: unknown) {
      console.error('[motor] Error en validar la cita nova; es mantenen les comprovacions locals.', error)
      return null
    }
  }

  const answerApi = async (request: IncomingMessage, response: ServerResponse, url: URL) => {
    const text = await readBody(request)
    if (text === null) {
      sendJson(response, 413, { code: 'invalid', message: 'La petició és massa gran.' })
      return
    }
    const side = url.pathname.startsWith('/api/portal/') ? portal : web
    const token = readCookie(request, side.cookie)
    const before = (token && side.sessions.get(token)) || null
    const requestIdentity: Identity = { userId: null, portalId: null, [side.identity]: before }

    if (planner && request.method === 'POST' && url.pathname === '/api/appointments/move') {
      let parsed: (MoveRequest & { reason?: string }) | null
      try {
        parsed = text ? (JSON.parse(text) as MoveRequest & { reason?: string }) : null
      } catch {
        parsed = null
      }
      if (parsed) {
        const precheck = mock.runAs(requestIdentity, () =>
          dispatchText(mock, { method: 'POST', url: new URL('/api/appointments/check-move', url) }, text),
        ).result
        if (precheck.status === 200) {
          const validated = await validateManualMove(requestIdentity, parsed, precheck.body as MoveCheck)
          if (!validated.allowed) {
            const firstFail = validated.checks.find((item) => !item.ok)
            const msg = firstFail ? `${firstFail.rule}: ${firstFail.message}` : 'La cita no compleix les regles del protocol.'
            sendJson(response, 422, { code: 'invalid', message: msg })
            return
          }
        }
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/appointments/create') {
      const message = await createProblem(requestIdentity, text)
      if (message) {
        sendJson(response, 422, { code: 'invalid', message })
        return
      }
    }

    const { result, identity } = mock.runAs(requestIdentity, () =>
      dispatchText(mock, { method: request.method as ApiCall['method'], url }, text),
    )

    if (planner && request.method === 'POST' && url.pathname === '/api/appointments/check-move' && result.status === 200) {
      try {
        const parsed = text ? (JSON.parse(text) as MoveRequest) : null
        if (parsed) {
          result.body = await validateManualMove(requestIdentity, parsed, result.body as MoveCheck)
        }
      } catch {
        // Si no es pot llegir el cos, es manté el resultat base.
      }
    }
    const after = identity[side.identity]
    if (after !== before) {
      const known = token !== undefined && side.sessions.has(token)
      const next = known ? token : randomUUID()
      if (after === null) side.sessions.delete(next)
      else side.sessions.set(next, after)
      const expiry = after === null ? '; Max-Age=0' : ''
      if (!known || after === null) {
        response.setHeader('Set-Cookie', `${side.cookie}=${next}; HttpOnly; SameSite=Lax; Path=/${expiry}`)
      }
    }
    sendJson(response, result.status, result.body)
  }

  const answerFile = async (request: IncomingMessage, response: ServerResponse, url: URL) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end()
      return
    }
    const path = fileIn(root, url.pathname)
    const found = path && (await readFile(path).catch(() => null))
    const type = (found && CONTENT_TYPES[extname(path)]) || (found ? 'application/octet-stream' : CONTENT_TYPES['.html'])
    const content = found || (await readFile(resolve(root, 'index.html')))
    // El nom dels fitxers de /assets porta un resum del contingut: es poden desar per sempre.
    const cache = found && url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache })
    response.end(request.method === 'HEAD' ? undefined : content)
  }

  const answer = async (request: IncomingMessage, response: ServerResponse) => {
    const target = request.url ?? '/'
    const url = URL.canParse(target, 'http://demo') ? new URL(target, 'http://demo') : new URL('http://demo/')
    await (isApiPath(url.pathname) ? answerApi(request, response, url) : answerFile(request, response, url))
  }

  return createServer((request, response) => {
    answer(request, response).catch((error: unknown) => {
      console.error(error)
      if (response.headersSent) response.destroy()
      else sendJson(response, 500, {})
    })
  })
}
