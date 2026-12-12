// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { connect, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AgendaResponse, MoveCheck, ParticipantSummary, Session } from '@/api/contract'
import portalData from '@/mocks/data/portal.json'
import { createMockApi } from '@/mocks/state'
import { createDemoServer } from './app'
import type { HttpPlanner } from './planner'

const INDEX = '<!doctype html><title>index de prova</title>'
let parent: string
let server: Server
let base: string

beforeEach(async () => {
  parent = mkdtempSync(join(tmpdir(), 'ruta-demo-'))
  const distDir = join(parent, 'dist')
  mkdirSync(distDir)
  writeFileSync(join(parent, 'secret.txt'), 'fora de la carpeta')
  writeFileSync(join(distDir, 'index.html'), INDEX)
  writeFileSync(join(distDir, 'app.js'), 'console.log(1)')
  server = createDemoServer({ mock: createMockApi(), distDir })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterEach(async () => {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  rmSync(parent, { recursive: true })
})

const send = (path: string, body: string, cookie = '') =>
  fetch(base + path, { method: 'POST', body, headers: { 'content-type': 'application/json', cookie } })
const post = (path: string, body: unknown, cookie?: string) => send(path, JSON.stringify(body), cookie)
const get = async (path: string, cookie: string): Promise<unknown> =>
  (await fetch(base + path, { headers: { cookie } })).json()
const session = (cookie: string) => get('/api/session', cookie) as Promise<Session>
const setCookie = async (userId: string) =>
  (await post('/api/auth/login', { user_id: userId })).headers.get('set-cookie')!
const login = async (userId: string) => (await setCookie(userId)).split(';')[0]!

it('dos navegadors tenen sessions diferents sobre les mateixes dades', async () => {
  const a = await login('coordinacio')
  const b = await login('neu01')
  expect((await session(a)).user.role).toBe('coordinacio')
  expect((await session(b)).user.role).toBe('professional')
  await post('/api/participants/P009/review', {}, a)
  const list = (await get('/api/participants', b)) as ParticipantSummary[]
  expect(list.find((item) => item.id === 'P009')!.reviewed).not.toBeNull()
})

it('canviar de rol al mateix navegador no toca els altres', async () => {
  const a = await login('coordinacio')
  const b = await login('coordinacio')
  await post('/api/auth/login', { user_id: 'direccio' }, a)
  expect((await session(a)).user.role).toBe('direccio')
  expect((await session(b)).user.role).toBe('coordinacio')
})

it('la galeta no es pot llegir des de la pàgina ni porta l’usuari', async () => {
  expect(await setCookie('coordinacio')).toMatch(/^ruta-web=[0-9a-f-]{36}; HttpOnly; SameSite=Lax; Path=\/$/)
})

it('sense galeta, o amb una d’inventada, respon 401', async () => {
  expect((await fetch(`${base}/api/session`)).status).toBe(401)
  expect((await fetch(`${base}/api/session`, { headers: { cookie: 'ruta-web=inventada' } })).status).toBe(401)
})

it('serveix els fitxers amb el seu tipus i la resta d’adreces són l’index', async () => {
  const script = await fetch(`${base}/app.js`)
  expect(script.headers.get('content-type')).toMatch(/javascript/)
  expect(await script.text()).toBe('console.log(1)')
  const page = await fetch(`${base}/pacient/visites`)
  expect(page.status).toBe(200)
  expect(page.headers.get('content-type')).toMatch(/text\/html/)
  expect(await page.text()).toBe(INDEX)
})

/** `fetch` normalitza els «..»: per provar-los tal qual cal escriure la petició a mà. */
const raw = (target: string) =>
  new Promise<string>((resolve, reject) => {
    const socket = connect((server.address() as AddressInfo).port, '127.0.0.1')
    let text = ''
    socket.on('data', (chunk) => (text += chunk)).on('end', () => resolve(text)).on('error', reject)
    socket.write(`GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)
  })

it.each(['/../secret.txt', '/..%2fsecret.txt', '/..%5csecret.txt', '/%2e%2e/secret.txt', '/%00', '/%E0%A4%A', '//'])(
  'no surt de la carpeta ni cau amb %s',
  async (target) => {
    expect(await raw(target)).not.toContain('fora de la carpeta')
    expect((await fetch(`${base}/app.js`)).status).toBe(200)
  },
)

it('un cos que no és JSON respon 422, i un de més d’1 MB, 413', async () => {
  expect((await send('/api/auth/login', '{no')).status).toBe(422)
  expect((await send('/api/auth/login', 'x'.repeat(1024 * 1024 + 1))).status).toBe(413)
})

it('un cos amb una forma inesperada no fa caure el servidor', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  expect((await send('/api/auth/login', 'null')).status).toBe(500)
  expect(logged).toHaveBeenCalledOnce()
  logged.mockRestore()
  expect((await fetch(`${base}/api/changes`)).status).toBe(200)
})

it('el portal té la seva galeta: conviu amb la web professional i s’esborra en sortir', async () => {
  const web = await login('coordinacio')
  const entered = await post('/api/portal/login', { code: 'FAM01', password: portalData.password }, web)
  const cookie = entered.headers.get('set-cookie')!
  expect(cookie).toMatch(/^ruta-portal=/)
  const both = `${web}; ${cookie.split(';')[0]}`
  expect((await session(both)).user.role).toBe('coordinacio')
  expect(await get('/api/portal/session', both)).toMatchObject({ label: 'Filla de P001' })
  const left = await post('/api/portal/logout', {}, both)
  expect(left.headers.get('set-cookie')).toMatch(/^ruta-portal=.*Max-Age=0$/)
  expect((await fetch(`${base}/api/portal/session`, { headers: { cookie: both } })).status).toBe(401)
  expect((await session(both)).user.role).toBe('coordinacio')
})

it('amb motor, moure A08 abans de l’informe de la RM es rebutja amb R04 i un forat vàlid s’accepta', async () => {
  const planner: HttpPlanner = {
    replan: async () => ({ status: 'ok', options: [], reasons: [] }),
    validate: async ({ appointments }) => {
      const a08 = appointments.find((item) => item.participant_id === 'P001' && item.visit_id === 'S' && item.activity_id === 'A08')
      if (a08 && a08.start.startsWith('2027-02-02')) {
        return {
          valid: false,
          violations: [{ rule: 'R04', participant_id: 'P001', resource_id: null, task: 'P001:S:A08' }],
        }
      }
      return { valid: true, violations: [] }
    },
  }
  const distDir = join(parent, 'dist')
  const serverWithEngine = createDemoServer({ mock: createMockApi({ planner }), distDir, planner })
  await new Promise<void>((resolve) => serverWithEngine.listen(0, '127.0.0.1', resolve))
  const engineBase = `http://127.0.0.1:${(serverWithEngine.address() as AddressInfo).port}`

  try {
    const loginRes = await fetch(`${engineBase}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user_id: 'coordinacio' }),
    })
    const cookie = loginRes.headers.get('set-cookie')!.split(';')[0]!
    const agenda = (await (await fetch(`${engineBase}/api/agenda`, { headers: { cookie } })).json()) as AgendaResponse
    const a08 = agenda.appointments.find((item) => item.participant_id === 'P001' && item.visit_id === 'S' && item.activity_id === 'A08')!

    // Posar A08 el 2 de febrer (abans de l'informe de RM) -> R04 rebutjat
    const badMove = {
      appointment_id: a08.id,
      start: '2027-02-02T11:30',
      resource_ids: ['NEU01', 'CON01'],
      agenda_version: agenda.agenda_version,
    }
    const checkBad = (await (
      await fetch(`${engineBase}/api/appointments/check-move`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify(badMove),
      })
    ).json()) as MoveCheck
    expect(checkBad.allowed).toBe(false)
    expect(checkBad.checks.some((item) => item.rule === 'R04' && !item.ok)).toBe(true)

    const moveBad = await fetch(`${engineBase}/api/appointments/move`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ ...badMove, reason: 'Intent invàlid' }),
    })
    expect(moveBad.status).toBe(422)

    // Un forat vàlid s'accepta amb les 12 regles (R01..R12)
    const goodMove = {
      appointment_id: a08.id,
      start: a08.start.slice(0, 11) + '11:30',
      resource_ids: ['NEU02', 'CON02'],
      agenda_version: agenda.agenda_version,
    }
    const checkGood = (await (
      await fetch(`${engineBase}/api/appointments/check-move`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify(goodMove),
      })
    ).json()) as MoveCheck
    expect(checkGood.allowed).toBe(true)
    expect(checkGood.checks).toHaveLength(12)
    expect(checkGood.checks.every((item) => item.ok)).toBe(true)
  } finally {
    serverWithEngine.closeAllConnections()
    await new Promise((resolve) => serverWithEngine.close(resolve))
  }
})

it('amb motor, una cita nova que trenca una regla no es desa', async () => {
  let broken = false
  const planner: HttpPlanner = {
    replan: async () => ({ status: 'ok', options: [], reasons: [] }),
    validate: async ({ appointments }) => {
      const found = broken && appointments.some((item) => item.participant_id === 'P005' && item.visit_id === 'S' && item.activity_id === 'A02')
      return found
        ? { valid: false, violations: [{ rule: 'R02', participant_id: 'P005', resource_id: null, task: 'P005:S:A02' }] }
        : { valid: true, violations: [] }
    },
  }
  const mock = createMockApi({ planner })
  const engineServer = createDemoServer({ mock, distDir: join(parent, 'dist'), planner })
  await new Promise<void>((resolve) => engineServer.listen(0, '127.0.0.1', resolve))
  const engineBase = `http://127.0.0.1:${(engineServer.address() as AddressInfo).port}`
  const send = (path: string, body: unknown, cookie = '') =>
    fetch(`${engineBase}${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body),
    })
  try {
    const cookie = (await send('/api/auth/login', { user_id: 'coordinacio' })).headers.get('set-cookie')!.split(';')[0]!
    const agenda = (await (await fetch(`${engineBase}/api/agenda`, { headers: { cookie } })).json()) as AgendaResponse
    const old = agenda.appointments.find((item) => item.participant_id === 'P005' && item.visit_id === 'S' && item.activity_id === 'A02')!
    expect((await send('/api/appointments/cancel', { appointment_id: old.id, reason: 'No pot venir' }, cookie)).status).toBe(200)
    const body = {
      study_id: old.study_id, participant_id: 'P005', visit_id: 'S', activity_id: 'A02', start: old.start,
      resource_ids: old.resource_ids, modality: 'presencial', reason: 'Torna a poder venir',
    }
    broken = true
    const refused = await send('/api/appointments/create', body, cookie)
    expect(refused.status).toBe(422)
    expect(((await refused.json()) as { message: string }).message).toMatch(/^R02: /)
    broken = false
    expect((await send('/api/appointments/create', body, cookie)).status).toBe(200)
  } finally {
    engineServer.closeAllConnections()
    await new Promise((resolve) => engineServer.close(resolve))
  }
})

it('sense motor, check-move manté la comprovació bàsica R07', async () => {
  const cookie = await login('coordinacio')
  const agenda = (await get('/api/agenda', cookie)) as AgendaResponse
  const a08 = agenda.appointments.find((item) => item.participant_id === 'P001' && item.visit_id === 'S' && item.activity_id === 'A08')!
  const check = (await (
    await post(
      '/api/appointments/check-move',
      {
        appointment_id: a08.id,
        start: '2027-02-02T11:30',
        resource_ids: ['NEU01', 'CON01'],
        agenda_version: agenda.agenda_version,
      },
      cookie,
    )
  ).json()) as MoveCheck
  expect(check.checks.map((item) => item.rule)).toEqual(['R07'])
})
