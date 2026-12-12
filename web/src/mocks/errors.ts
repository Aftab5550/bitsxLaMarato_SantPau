import type { ApiError } from '@/api/contract'

export class MockApiError extends Error {
  readonly status: number
  readonly body: ApiError

  constructor(status: number, code: ApiError['code'], message: string, agenda_version?: number) {
    super(message)
    this.status = status
    this.body = agenda_version === undefined ? { code, message } : { code, message, agenda_version }
  }
}

export const invalid = (message: string) => new MockApiError(422, 'invalid', message)
export const notFound = (message: string) => new MockApiError(404, 'not_found', message)
