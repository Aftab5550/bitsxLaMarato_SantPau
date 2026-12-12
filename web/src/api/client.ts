/**
 * Client HTTP tipat a partir d'`Endpoints`. No sap si respon MSW o el backend.
 *
 *   api.get('/api/incidents/:id', { params: { id } })
 *   api.get('/api/agenda', { query: { from, to } })
 *   api.post('/api/incidents/:id/reject', { params: { id }, body: { reason } })
 */
import { ca } from '@/i18n/ca'
import { API_URL } from './config'
import type { ApiError, Endpoints } from './contract'

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'
type Key = keyof Endpoints

type StripQuery<P extends string> = P extends `${infer Path}?${string}` ? Path : P
type PathsOf<M extends Method> = { [K in Key]: K extends `${M} ${infer P}` ? StripQuery<P> : never }[Key]
type KeyOf<M extends Method, P extends string> = {
  [K in Key]: K extends `${M} ${infer Full}` ? (StripQuery<Full> extends P ? K : never) : never
}[Key]

type ParamNames<P extends string> = P extends `${string}:${infer Rest}`
  ? Rest extends `${infer Name}/${infer Tail}`
    ? Name | ParamNames<`/${Tail}`>
    : Rest
  : never
type Split<S extends string> = S extends `${infer A}&${infer B}` ? A | Split<B> : S
type QueryNames<K> = K extends `${string}?${infer Q}` ? Split<Q> : never

type Options<M extends Method, P extends string> = ([ParamNames<P>] extends [never]
  ? unknown
  : { params: Record<ParamNames<P>, string> }) &
  ([QueryNames<KeyOf<M, P>>] extends [never]
    ? unknown
    : { query?: Partial<Record<QueryNames<KeyOf<M, P>>, string | number>> }) &
  (Endpoints[KeyOf<M, P>] extends { body: infer B } ? { body: B } : unknown)

type Args<M extends Method, P extends string> =
  Record<never, never> extends Options<M, P>
    ? [options?: Options<M, P> & { signal?: AbortSignal }]
    : [options: Options<M, P> & { signal?: AbortSignal }]

type Result<M extends Method, P extends string> = Endpoints[KeyOf<M, P>]['res']

/** Error de l'API amb el codi del contracte. `network` i `unexpected` els posa la web. */
export class ApiRequestError extends Error {
  readonly status: number
  readonly code: ApiError['code'] | 'network' | 'unexpected'
  readonly agendaVersion: number | undefined

  constructor(status: number, code: ApiRequestError['code'], message: string, agendaVersion?: number) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
    this.agendaVersion = agendaVersion
  }
}

interface RawOptions {
  params?: Record<string, string>
  query?: Record<string, string | number | undefined>
  body?: unknown
  signal?: AbortSignal
}

export function buildUrl(path: string, { params = {}, query = {} }: Pick<RawOptions, 'params' | 'query'> = {}): string {
  const filled = path.replace(/:(\w+)/g, (_, name: string) => {
    const value = params[name]
    if (value === undefined) throw new Error(`Falta el paràmetre ${name} a ${path}`)
    return encodeURIComponent(value)
  })
  const search = new URLSearchParams()
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) search.set(name, String(value))
  }
  const suffix = search.size > 0 ? `?${search}` : ''
  return `${API_URL}${filled}${suffix}`
}

function isApiError(value: unknown): value is ApiError {
  return typeof value === 'object' && value !== null && 'code' in value && 'message' in value
}

async function request(method: Method, path: string, options: RawOptions = {}): Promise<unknown> {
  const hasBody = options.body !== undefined
  let response: Response
  try {
    response = await fetch(buildUrl(path, options), {
      method,
      signal: options.signal,
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(options.body) : undefined,
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiRequestError(0, 'network', ca.errors.network)
  }

  const payload: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    if (isApiError(payload)) {
      throw new ApiRequestError(response.status, payload.code, payload.message, payload.agenda_version)
    }
    throw new ApiRequestError(response.status, 'unexpected', ca.errors.unexpected)
  }
  if (payload === undefined) {
    throw new ApiRequestError(response.status, 'unexpected', ca.errors.unexpected)
  }
  return payload
}

export const api = {
  get: <P extends PathsOf<'GET'>>(path: P, ...[options]: Args<'GET', P>) =>
    request('GET', path, options as RawOptions) as Promise<Result<'GET', P>>,
  post: <P extends PathsOf<'POST'>>(path: P, ...[options]: Args<'POST', P>) =>
    request('POST', path, options as RawOptions) as Promise<Result<'POST', P>>,
  put: <P extends PathsOf<'PUT'>>(path: P, ...[options]: Args<'PUT', P>) =>
    request('PUT', path, options as RawOptions) as Promise<Result<'PUT', P>>,
  delete: <P extends PathsOf<'DELETE'>>(path: P, ...[options]: Args<'DELETE', P>) =>
    request('DELETE', path, options as RawOptions) as Promise<Result<'DELETE', P>>,
}
