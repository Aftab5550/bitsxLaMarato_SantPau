import { delay, http, HttpResponse, type JsonBodyType } from 'msw'
import { dispatchText, isApiPath, type ApiCall } from './routes'
import type { MockApi } from './state'

/** Entre 300 i 600 ms, perquè es vegin els estats de càrrega. */
const randomLatency = () => 300 + Math.random() * 300

/** Adaptador de MSW: les rutes són a `routes.ts`. */
export function createHandlers(mock: MockApi, latency: () => number = randomLatency) {
  return [
    http.all(
      ({ request }) => isApiPath(new URL(request.url).pathname),
      async ({ request }) => {
        const text = await request.text()
        const wait = latency()
        if (wait > 0) await delay(wait)
        const call = { method: request.method as ApiCall['method'], url: new URL(request.url) }
        const { status, body } = dispatchText(mock, call, text)
        return HttpResponse.json(body as JsonBodyType, { status })
      },
    ),
  ]
}
