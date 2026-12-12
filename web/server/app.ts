/**
 * Servidor de demo: serveix la web i l'API simulada a més d'un aparell alhora.
 * Se'n va quan hi hagi backend. Les dades viuen en memòria i són sintètiques.
 */
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { dispatchText, isApiPath, type ApiCall } from '@/mocks/routes'
import type { Identity, MockApi } from '@/mocks/state'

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

export function createDemoServer({ mock, distDir }: { mock: MockApi; distDir: string }): Server {
  const root = resolve(distDir)
  const web: Side = { cookie: 'ruta-web', identity: 'userId', sessions: new Map() }
  const portal: Side = { cookie: 'ruta-portal', identity: 'portalId', sessions: new Map() }

  const answerApi = async (request: IncomingMessage, response: ServerResponse, url: URL) => {
    const text = await readBody(request)
    if (text === null) {
      sendJson(response, 413, { code: 'invalid', message: 'La petició és massa gran.' })
      return
    }
    const side = url.pathname.startsWith('/api/portal/') ? portal : web
    const token = readCookie(request, side.cookie)
    const before = (token && side.sessions.get(token)) || null
    const { result, identity } = mock.runAs({ userId: null, portalId: null, [side.identity]: before }, () =>
      dispatchText(mock, { method: request.method as ApiCall['method'], url }, text),
    )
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
