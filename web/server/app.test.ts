// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { connect, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ParticipantSummary, Session } from '@/api/contract'
import portalData from '@/mocks/data/portal.json'
import { createMockApi } from '@/mocks/state'
import { createDemoServer } from './app'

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
