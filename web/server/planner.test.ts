// @vitest-environment node
import { createServer, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { createHttpPlanner, type ReplanRequest, type ReplanResponse } from './planner'

const SAMPLE_REQUEST: ReplanRequest = {
  now: '2027-02-01T12:00',
  appointments: [
    {
      participant_id: 'P001',
      visit_id: 'W4',
      activity_id: 'A03',
      start: '2027-03-11T08:00',
      end: '2027-03-11T08:30',
      resource_ids: ['INF02', 'BOX01'],
      status: 'scheduled',
    },
  ],
  blocks: [],
  move: [{ participant_id: 'P001', visit_id: 'W4', activity_id: 'A03' }],
  avoid_days: ['2027-03-11'],
  weekdays: [],
  part: 'any',
  limit: 3,
}

let server: Server | null = null

afterEach(async () => {
  if (!server) return
  server.closeAllConnections()
  await new Promise((resolve) => server!.close(resolve))
  server = null
})

async function startStub(handler: RequestListener): Promise<string> {
  server = createServer(handler)
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

describe('createHttpPlanner', () => {
  it('envia la petició a /engine/replan i torna les opcions', async () => {
    const expected: ReplanResponse = {
      status: 'ok',
      options: [
        {
          changes: [
            {
              participant_id: 'P001',
              visit_id: 'W4',
              activity_id: 'A03',
              start: '2027-03-15T08:30',
              end: '2027-03-15T09:00',
              resource_ids: ['INF01', 'BOX01'],
            },
          ],
          checks: [{ rule: 'R01', ok: true }],
        },
      ],
      reasons: [],
    }
    let receivedPath = ''
    let receivedBody = ''
    const base = await startStub((req, res) => {
      receivedPath = req.url ?? ''
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        receivedBody = Buffer.concat(chunks).toString('utf8')
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(expected))
      })
    })

    const planner = createHttpPlanner(base, 5_000)
    const result = await planner.replan(SAMPLE_REQUEST)
    expect(receivedPath).toBe('/engine/replan')
    expect(JSON.parse(receivedBody)).toEqual(SAMPLE_REQUEST)
    expect(result).toEqual(expected)
  })

  it('rebutja si el motor respon amb error HTTP', async () => {
    const base = await startStub((_req, res) => {
      res.writeHead(500, { 'Content-Type': 'text/plain' })
      res.end('Internal error')
    })

    const planner = createHttpPlanner(base, 5_000)
    await expect(planner.replan(SAMPLE_REQUEST)).rejects.toThrow(/500/)
  })

  it('rebutja si el motor excedeix el temps límit', async () => {
    const base = await startStub(() => {
      // No respon mai per forçar el timeout.
    })

    const planner = createHttpPlanner(base, 60)
    await expect(planner.replan(SAMPLE_REQUEST)).rejects.toThrow()
  })

  it('rebutja si no hi ha cap motor escoltant', async () => {
    const planner = createHttpPlanner('http://127.0.0.1:1', 500)
    await expect(planner.replan(SAMPLE_REQUEST)).rejects.toThrow()
  })
})
