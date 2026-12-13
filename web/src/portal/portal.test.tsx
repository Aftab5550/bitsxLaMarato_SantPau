import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/api/query-client'
import { routes } from '@/app/router'
import w4Json from '@/mocks/data/request-w4.json'
import { createHandlers } from '@/mocks/handlers'
import { withPartialAgenda } from '@/mocks/partial-agenda'
import { createMockApi, type MockApi } from '@/mocks/state'

vi.mock('@/api/config', () => ({ API_MODE: 'mock', API_URL: 'http://api.test' }))

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
afterAll(() => server.close())

function open(path: string, portalId?: string, mock: MockApi = createMockApi({ portalId })) {
  server.resetHandlers(...createHandlers(mock, () => 0))
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { mock, router }
}
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const tabs = () => within(screen.getByRole('navigation')).getAllByRole('link').map((link) => link.textContent)

it('sense sessió, /pacient porta a /pacient/entrar i la web professional segueix a /entrar', async () => {
  const { router } = open('/pacient')
  expect(await button('Entrar')).toBeDefined()
  expect(router.state.location.pathname).toBe('/pacient/entrar')
  cleanup()
  const professional = open('/agenda')
  expect(await button(/Coordinació/)).toBeDefined()
  expect(professional.router.state.location.pathname).toBe('/entrar')
})

it('P001 entra i veu la visita de demà en revisió, sense botó de confirmar', async () => {
  const { router } = open('/pacient/entrar')
  await userEvent.click(await button('P001'))
  expect(await screen.findByText('Demà, dimarts 2 de febrer')).toBeDefined()
  expect(router.state.location.pathname).toBe('/pacient')
  expect(screen.getByText('Arribi a les 8.45')).toBeDefined()
  expect(screen.getByText('Ressonància del cervell')).toBeDefined()
  expect(screen.getByText('L’equip està revisant l’hora d’aquesta cita. L’avisarem.')).toBeDefined()
  expect(screen.queryByRole('button', { name: /Confirmo/ })).toBeNull()
})

it('amb el codi o la contrasenya malament ho diu i no entra', async () => {
  const { router } = open('/pacient/entrar')
  await userEvent.type(await screen.findByLabelText('Codi'), 'P001')
  await userEvent.type(screen.getByLabelText('Contrasenya'), 'res')
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  expect((await screen.findByRole('alert')).textContent).toBe('El codi o la contrasenya no són correctes.')
  expect(router.state.location.pathname).toBe('/pacient/entrar')
})

it('a Inici es confirma la propera visita amb un sol botó', async () => {
  const { mock } = open('/pacient', 'P005')
  await userEvent.click(await button('Confirmo que vindré'))
  expect(await screen.findByText('Ha confirmat que vindrà. L’esperem.')).toBeDefined()
  expect(mock.portal.visits().visits[0]!.state).toBe('confirmed')
})

it('de la llista s’arriba al detall, amb la preparació de cada prova', async () => {
  open('/pacient/visites', 'P001')
  expect(await screen.findByText('Visita 1 de 8 de l’estudi')).toBeDefined()
  expect(screen.getByRole('heading', { name: 'Març de 2027' })).toBeDefined()
  await userEvent.click(screen.getByRole('link', { name: /dijous 11 de març.*Per confirmar/ }))
  expect(await screen.findByRole('heading', { name: 'Dijous 11 de març' })).toBeDefined()
  expect(screen.getByText('Dia 1 d’1')).toBeDefined()
  const step = screen.getByText('Constants i anàlisi de sang').closest('details')!
  expect(step.open).toBe(false)
  await userEvent.click(within(step).getByText('Constants i anàlisi de sang'))
  expect(within(step).getByText('Roba amb mànigues fàcils d’apujar')).toBeDefined()
})

it('a la visita que ja ha començat no li diu a quina hora ha d’arribar', async () => {
  open('/pacient/visites/2027-02-01', 'P001')
  expect(await screen.findByText('Acabarà cap a les 12.45')).toBeDefined()
  expect(screen.queryByText(/Arribi/)).toBeNull()
  cleanup()
  open('/pacient/visites', 'P001')
  expect((await screen.findByRole('link', { name: /dilluns 1 de febrer/ })).textContent).not.toMatch(/Arribi/)
})

it('confirma l’11 de març des del detall i ho pot desfer', async () => {
  open('/pacient/visites/2027-03-11', 'P001')
  await userEvent.click(await button('Confirmo que vindré'))
  expect(await screen.findByText('Ha confirmat que vindrà. L’esperem.')).toBeDefined()
  await userEvent.click(await button('Desfer la confirmació'))
  expect(await button('Confirmo que vindré')).toBeDefined()
  expect(screen.getByText('Per confirmar')).toBeDefined()
})

it('si falla la xarxa, no surt confirmada i es pot reintentar', async () => {
  open('/pacient/visites/2027-03-11', 'P001')
  const confirm = await button('Confirmo que vindré')
  server.use(http.post('*/api/portal/visits/:date/confirm', () => HttpResponse.error(), { once: true }))
  await userEvent.click(confirm)
  expect((await screen.findByRole('alert')).textContent).toMatch(/No s’ha pogut enviar/)
  expect(screen.getByText('Per confirmar')).toBeDefined()
  expect(screen.queryByText(/Ha confirmat/)).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Confirmo que vindré' }))
  expect(await screen.findByText('Ha confirmat que vindrà. L’esperem.')).toBeDefined()
})

it('P009 llegeix que encara no té cap visita programada', async () => {
  withPartialAgenda('P009', () => false, () => open('/pacient', 'P009'))
  expect(await screen.findByText('Encara no té cap visita programada. L’avisarem.')).toBeDefined()
})

it('el familiar no veu Diari ni el botó de confirmar, i sap quina agenda mira', async () => {
  open('/pacient/visites/2027-03-11', 'FAM01')
  expect(await screen.findByText('Per confirmar')).toBeDefined()
  expect(screen.getByText('Està veient l’agenda de P001')).toBeDefined()
  expect(screen.queryByRole('button', { name: /Confirm/ })).toBeNull()
  expect(tabs()).not.toContain('Diari')
})

it('la pestanya actual està marcada i Trucar avisa que el telèfon és d’exemple', async () => {
  open('/pacient', 'P001')
  expect((await screen.findByRole('link', { name: 'Inici' })).getAttribute('aria-current')).toBe('page')
  expect(tabs()).toEqual(['Inici', 'Visites', 'Diari', 'Xat'])
  await userEvent.click(await button('Trucar'))
  const dialog = within(await screen.findByRole('dialog', { name: 'A qui vol trucar?' }))
  expect(dialog.getByText('Els telèfons són d’exemple: la demo no truca.')).toBeDefined()
  expect(await dialog.findByText('Sandra, filla')).toBeDefined()
})

it('en sortir torna a l’entrada i la sessió es tanca', async () => {
  const { mock, router } = open('/pacient', 'P001')
  await userEvent.click(await button('El seu compte, P001'))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Sortir' }))
  expect(await button('Entrar')).toBeDefined()
  expect(router.state.location.pathname).toBe('/pacient/entrar')
  expect(() => mock.portal.session()).toThrow()
})

it('un canvi de l’equip arriba a la pantalla oberta', async () => {
  const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001' })
  const changes = vi.spyOn(mock, 'changes')
  open('/pacient', undefined, mock)
  expect(await screen.findByText('Arribi a les 8.45')).toBeDefined()
  await waitFor(() => expect(changes).toHaveBeenCalled())
  mock.approve('INC-E01', { alternative_id: 'ALT-A', reason: 'Avaria', agenda_version: 1 })
  mock.touch()
  expect(await screen.findByText('Arribi a les 7.45')).toBeDefined()
})

// ---------- No puc venir ----------

const KEPT = 'La cita es manté fins que l’equip li respongui.'
const W4 = '/pacient/no-puc-venir/2027-03-11'
const next = async () => userEvent.click(await button('Continuar'))
const question = (name: string) => screen.findByRole('heading', { level: 2, name })
const choose = async (name: string) => userEvent.click(await screen.findByRole('radio', { name }))

/** Arriba al resum d'un canvi de dia, amb dilluns i dimarts. */
async function fillRequest() {
  await choose('Canviar el dia')
  await next()
  await question('Què vol canviar?')
  await next()
  await choose('Tinc una altra cita')
  await userEvent.type(screen.getByRole('textbox'), 'Metge de capçalera')
  await next()
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Dilluns' }))
  await userEvent.click(screen.getByRole('checkbox', { name: 'Dimarts' }))
  await choose('Abans de les 11.00')
  await next()
  await question('Revisi-ho i enviï-ho')
}

it('demana canviar l’11 de març i llegeix que la cita es manté', async () => {
  const { mock, router } = open('/pacient/visites/2027-03-11', 'P001')
  await userEvent.click(await screen.findByRole('link', { name: 'No puc venir' }))
  await question('Què necessita?')
  expect(router.state.location.pathname).toBe(W4)
  expect(screen.getByText('Dijous 11 de març')).toBeDefined()
  expect(screen.getByText(KEPT)).toBeDefined()
  expect(screen.getByText('Pas 1 de 5')).toBeDefined()

  await fillRequest()
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }))
  for (const line of ['Canviar el dia', 'Tinc una altra cita', 'Metge de capçalera', 'Dilluns i dimarts, abans de les 11.00', KEPT]) {
    expect(screen.getByText(line)).toBeDefined()
  }
  expect(mock.portal.requests()).toEqual([])
  await userEvent.click(await button('Enviar la petició'))

  expect(await screen.findByText('Petició enviada')).toBeDefined()
  expect(screen.getByText(KEPT)).toBeDefined()
  expect(mock.portal.requests()).toMatchObject([{
    visit_date: '2027-03-11', kind: 'change_day', reason: 'other_appointment', note: 'Metge de capçalera',
    preferences: { weekdays: [1, 2], part: 'early' },
  }])
  await userEvent.click(screen.getByRole('link', { name: 'Tornar a la visita' }))
  expect(await screen.findByText('Canvi demanat')).toBeDefined()
  expect(screen.getByText('Petició enviada')).toBeDefined()
  expect(screen.queryByRole('link', { name: 'No puc venir' })).toBeNull()
})

it('no avança sense resposta, i Enrere conserva el que s’ha escrit', async () => {
  open(W4, 'P001')
  await next()
  expect(await screen.findByRole('alert')).toBeDefined()
  await fillRequest()
  for (const title of ['Quins dies li van bé?', 'Per què?']) {
    await userEvent.click(await button('Enrere'))
    await question(title)
  }
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Metge de capçalera')
  expect((screen.getByRole('radio', { name: 'Tinc una altra cita' }) as HTMLInputElement).checked).toBe(true)
})

it('una anul·lació no pregunta quins dies van bé', async () => {
  const { mock } = open(W4, 'P001')
  await choose('Anul·lar la visita')
  await next()
  expect(await screen.findByText('Pas 2 de 4')).toBeDefined()
  await next()
  await choose('No em trobo bé')
  await next()
  await userEvent.click(await button('Enviar la petició'))
  expect(await screen.findByText('Petició enviada')).toBeDefined()
  expect(mock.portal.requests()).toMatchObject([{ kind: 'cancel', reason: 'ill', preferences: null }])
})

it('un doble toc envia una sola petició', async () => {
  let posts = 0
  open(W4, 'P001')
  server.events.on('request:start', ({ request }) => {
    if (request.method === 'POST') posts += 1
  })
  await fillRequest()
  const send = await button('Enviar la petició')
  send.click()
  send.click()
  expect(await screen.findByText('Petició enviada')).toBeDefined()
  expect(posts).toBe(1)
  server.events.removeAllListeners()
})

it('si ja n’hi havia una, ensenya la que hi ha', async () => {
  const { mock } = open(W4, 'P001')
  await fillRequest()
  mock.portal.createRequest({ visit_date: '2027-03-11', kind: 'cancel', reason: 'ill', note: '', preferences: null })
  await userEvent.click(await button('Enviar la petició'))
  expect(await screen.findByText('Petició enviada')).toBeDefined()
  expect(screen.getByText('Anul·lar la visita')).toBeDefined()
})

it('si coordinació mou la cita mentrestant, ho diu i porta a Visites', async () => {
  const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001' })
  open(W4, undefined, mock)
  await fillRequest()
  for (const change of w4Json[0]!.changes) {
    mock.move({
      appointment_id: `P001-W4-${change.activity_id}`, start: change.after.start, resource_ids: change.after.resource_ids,
      agenda_version: mock.session().agenda_version, reason: 'Motiu',
    })
  }
  await userEvent.click(await button('Enviar la petició'))
  expect(await screen.findByText('Aquesta visita ha canviat mentre omplia la petició.')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Enviar la petició' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Veure les visites' }).getAttribute('href')).toBe('/pacient/visites')
})

it('sense connexió, la petició no es perd i es pot reintentar', async () => {
  const { mock } = open(W4, 'P001')
  await fillRequest()
  server.use(http.post('*/api/portal/requests', () => HttpResponse.error(), { once: true }))
  await userEvent.click(await button('Enviar la petició'))
  expect(await screen.findByText(/No s’ha pogut enviar/)).toBeDefined()
  expect(mock.portal.requests()).toEqual([])
  await userEvent.click(await button('Enviar la petició'))
  expect(await screen.findByText('Petició enviada')).toBeDefined()
})

it('una visita que no es pot canviar ho diu, i el familiar sense permís no hi té botó', async () => {
  open('/pacient/no-puc-venir/2027-02-01', 'P001')
  expect(await screen.findByText(/Aquesta visita no es pot canviar des d’aquí/)).toBeDefined()
  cleanup()
  open('/pacient/visites/2027-03-11', 'FAM01')
  expect(await screen.findByText('Què farem')).toBeDefined()
  expect(screen.queryByRole('link', { name: /venir/ })).toBeNull()
})

it('coordinació veu el motiu i les preferències, aprova dilluns 15 i el mòbil mostra la data nova', async () => {
  const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001' })
  open(W4, undefined, mock)
  await fillRequest()
  await userEvent.click(await button('Enviar la petició'))
  await screen.findByText('Petició enviada')
  cleanup()

  const id = mock.incidents().find((item) => item.title.startsWith('P001'))!.id
  open(`/imprevistos/${id}`, undefined, mock)
  expect(await screen.findByText(/té una altra cita.*dilluns i dimarts, abans de les 11.00/)).toBeDefined()
  expect(screen.getByText(/Metge de capçalera/)).toBeDefined()
  expect(screen.getByText(/El participant llegirà aquest motiu/)).toBeDefined()
  expect(screen.getAllByRole('radio')).toHaveLength(2)
  await userEvent.type(screen.getByRole('textbox'), 'Li va bé dilluns')
  await userEvent.click(await button('Aprovar i avisar 1 participant'))
  expect(await screen.findByText('Alternativa aprovada')).toBeDefined()
  cleanup()

  open('/pacient', undefined, mock)
  expect(await screen.findByText('Nova data: dilluns 15 de març')).toBeDefined()
  expect(screen.getByText(/Abans era dijous 11 de març/)).toBeDefined()
  await userEvent.click(screen.getByRole('link', { name: 'Veure la visita' }))
  await userEvent.click(await button('Confirmo que vindré'))
  expect(await screen.findByText(/Ha confirmat que vindrà/)).toBeDefined()
  await userEvent.click(screen.getByRole('link', { name: 'Inici' }))
  await screen.findByText('Demà, dimarts 2 de febrer')
  expect(screen.queryByText(/Nova data/)).toBeNull()
})

it('un rebuig es llegeix a Inici amb el motiu, i l’avís es pot tancar', async () => {
  const mock = createMockApi({ userId: 'coordinacio', portalId: 'P002' })
  mock.reject('INC-P002', { reason: 'No queda cap altre dia' })
  open('/pacient', undefined, mock)
  const notice = within(await screen.findByRole('region', { name: 'Avisos' }))
  expect(notice.getByText('No s’ha pogut canviar la visita')).toBeDefined()
  expect(notice.getByText(/dimecres 3 de febrer.*No queda cap altre dia/)).toBeDefined()
  await userEvent.click(notice.getAllByRole('button', { name: 'D’acord' })[0]!)
  await waitFor(() => expect(screen.queryByText('No s’ha pogut canviar la visita')).toBeNull())
})

it('els recordatoris ensenyen l’SMS que s’enviaria, marcat com a simulació', async () => {
  open('/pacient', 'P001')
  const reminders = within(await screen.findByRole('region', { name: 'Recordatoris' }))
  expect(reminders.getByText('Dimecres 3 de febrer')).toBeDefined()
  // La de demà està en revisió: no se li demana que confirmi.
  expect(reminders.getAllByText('Simulació: no s’envia cap SMS')).toHaveLength(2)
})

// ---------- Diari i Ajuda ----------

const URGENT = 'Si és urgent, truqui al 112.'
const asCoordination = <T,>(mock: MockApi, work: () => T): T =>
  mock.runAs({ userId: 'coordinacio', portalId: null }, work).result

it('una caiguda greu queda anotada i demana que truqui', async () => {
  const { mock } = open('/pacient/diari', 'P001')
  expect(await screen.findByText(URGENT)).toBeDefined()
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Una caiguda' }))
  await userEvent.click(screen.getByRole('radio', { name: 'Greu' }))
  await userEvent.type(screen.getByLabelText(/Expliqui-ho/), 'He relliscat')
  await userEvent.click(screen.getByRole('button', { name: 'Enviar a l’equip' }))
  expect(await screen.findByText('Ho hem enviat. Truqui ara a la Unitat.')).toBeDefined()
  expect(screen.getAllByRole('button', { name: 'Trucar' })).toHaveLength(2)
  const list = within(await screen.findByRole('list', { name: 'El que ha anotat' }))
  expect(list.getByText('Una caiguda')).toBeDefined()
  expect(list.getByText('He relliscat')).toBeDefined()
  expect(list.getByText('Pendent de revisió')).toBeDefined()

  const [entry] = mock.portal.diary()
  asCoordination(mock, () => mock.reviewMessage('P001', entry!.id))
  cleanup()
  open('/pacient/diari', 'P001', mock)
  expect(await screen.findByText(/^Revisat per l’equip/)).toBeDefined()
})

it('el diari diu què falta i no demana trucar si és lleu', async () => {
  const { mock } = open('/pacient/diari', 'P001')
  await userEvent.click(await button('Enviar a l’equip'))
  expect((await screen.findByRole('alert')).textContent).toBe('Triï què ha canviat i quant l’afecta.')
  await userEvent.click(screen.getByRole('checkbox', { name: 'Altres' }))
  await userEvent.click(screen.getByRole('radio', { name: 'Lleu' }))
  await userEvent.click(screen.getByRole('button', { name: 'Enviar a l’equip' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Expliqui què ha canviat.')
  expect(mock.portal.diary()).toEqual([])
  await userEvent.type(screen.getByLabelText(/Expliqui-ho/), '<b>hola</b>')
  await userEvent.click(screen.getByRole('button', { name: 'Enviar a l’equip' }))
  expect(await screen.findByText('Ho hem enviat. L’equip ho llegirà.')).toBeDefined()
  // Es veu tal com ho ha escrit: no és HTML.
  expect(await screen.findByText('<b>hola</b>')).toBeDefined()
  expect(screen.getAllByRole('button', { name: 'Trucar' })).toHaveLength(1)
})

it('un doble toc envia una sola anotació', async () => {
  const { mock } = open('/pacient/diari', 'P001')
  await userEvent.click(await screen.findByRole('checkbox', { name: 'El son' }))
  await userEvent.click(screen.getByRole('radio', { name: 'Moderat' }))
  await userEvent.dblClick(screen.getByRole('button', { name: 'Enviar a l’equip' }))
  await screen.findByText('Ho hem enviat. L’equip ho llegirà.')
  expect(mock.portal.diary()).toHaveLength(1)
})

it('una pregunta logística ensenya la resposta i qui l’ha autoritzat', async () => {
  open('/pacient/xat?vista=preguntes', 'P001')
  expect(await screen.findByText(URGENT)).toBeDefined()
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Què vol saber?' }), 'On és l’edifici B?')
  await userEvent.click(screen.getByRole('button', { name: 'Buscar' }))
  const result = within(await screen.findByRole('region', { name: 'Resultat' }))
  expect(result.getByRole('heading', { name: 'On és l’edifici B?' })).toBeDefined()
  expect(result.getByText(/comparteixen l’entrada principal/)).toBeDefined()
  expect(result.getByText('Autoritzat per la Unitat de Memòria el 15 de gener.')).toBeDefined()
})

it('una pregunta clínica no ensenya cap resposta i s’envia a l’equip amb un toc', async () => {
  const { mock } = open('/pacient/xat?vista=preguntes', 'P001')
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Què vol saber?' }), 'Puc prendre la pastilla abans?')
  await userEvent.click(screen.getByRole('button', { name: 'Buscar' }))
  const result = within(await screen.findByRole('region', { name: 'Resultat' }))
  expect(result.getByText('Això li ha de respondre l’equip.')).toBeDefined()
  expect(result.queryByText(/Text d’exemple/)).toBeNull()
  expect(result.getByRole('button', { name: 'Trucar' })).toBeDefined()
  await userEvent.click(result.getByRole('button', { name: 'Enviar-ho a l’equip' }))
  expect(await screen.findByText('Ho hem enviat. La resposta sortirà aquí.')).toBeDefined()
  await userEvent.click(await button('Equip mèdic'))
  const list = within(await screen.findByRole('list', { name: 'Els seus missatges' }))
  expect(list.getByText('Puc prendre la pastilla abans?')).toBeDefined()
  expect(list.getByText('Pendent de resposta')).toBeDefined()

  const [question] = mock.portal.questions()
  asCoordination(mock, () => mock.replyMessage('P001', question!.id, { text: 'Truqui’ns i en parlem.' }))
  cleanup()
  const { router } = open('/pacient', 'P001', mock)
  await userEvent.click(await screen.findByRole('link', { name: 'Veure la resposta' }))
  expect(router.state.location.pathname).toBe('/pacient/xat')
  expect(await screen.findByText('Truqui’ns i en parlem.')).toBeDefined()
  expect(screen.getByText(/^Coordinació, /)).toBeDefined()
})

it('sense cap resposta ofereix l’equip, i el material autoritzat diu la versió', async () => {
  open('/pacient/xat?vista=preguntes', 'P001')
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Què vol saber?' }), 'Quin temps farà?{Enter}')
  expect(await screen.findByText('No tenim cap resposta preparada per a això.')).toBeDefined()
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'La seva consulta' }).value).toBe('Quin temps farà?')
  cleanup()
  open('/pacient/material', 'P001')
  expect(await screen.findByText(/Guia de les visites/)).toBeDefined()
  expect(screen.getByText('Versió 1.2. Autoritzat per la Unitat de Memòria el 15 de gener.')).toBeDefined()
  expect(screen.queryByText(/Esborrany/)).toBeNull()
})

it('el familiar té Ajuda sense consultes ni enviament, i no entra al Diari', async () => {
  open('/pacient/ajuda', 'FAM01')
  await userEvent.type(await screen.findByRole('searchbox', { name: 'Què vol saber?' }), 'Es mareja')
  await userEvent.click(screen.getByRole('button', { name: 'Buscar' }))
  expect(await screen.findByText('Això li ha de respondre l’equip.')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Enviar-ho a l’equip' })).toBeNull()
  expect(screen.queryByText('Els seus missatges')).toBeNull()
  expect(tabs()).toEqual(['Inici', 'Visites', 'Ajuda'])
  cleanup()
  const diary = open('/pacient/diari', 'FAM01')
  await waitFor(() => expect(diary.router.state.location.pathname).toBe('/pacient'))
})

// ---------- Família ----------

const openMenu = async (item: string) => {
  await userEvent.click(await button(/^El seu compte/))
  await userEvent.click(await screen.findByRole('menuitem', { name: item }))
}

it('P001 dona i treu permisos a la seva filla, i li treu l’accés amb confirmació', async () => {
  const { mock, router } = open('/pacient', 'P001')
  await openMenu('Família')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pacient/familia'))
  const daughter = within(await screen.findByRole('region', { name: 'Sandra, filla' }))
  expect(daughter.getByText('FAM01')).toBeDefined()
  expect(daughter.getByText('Encara no ha entrat mai.')).toBeDefined()
  const box = (name: string) => daughter.getByRole<HTMLInputElement>('checkbox', { name })
  expect(box('Veure l’agenda').checked).toBe(true)
  expect(box('Confirmar les cites i demanar canvis').checked).toBe(false)

  await userEvent.click(box('Confirmar les cites i demanar canvis'))
  expect(await daughter.findByText('Canvi desat.')).toBeDefined()
  expect(mock.portal.family().relatives[0]!.permissions).toHaveLength(3)
  // Sense veure l'agenda tampoc no la pot gestionar.
  await userEvent.click(box('Veure l’agenda'))
  await waitFor(() => expect(mock.portal.family().relatives[0]!.permissions).toEqual(['receive_reminders']))
  await waitFor(() => expect(box('Confirmar les cites i demanar canvis').checked).toBe(false))

  await userEvent.click(daughter.getByRole('button', { name: 'Treure l’accés' }))
  const dialog = within(await screen.findByRole('dialog', { name: 'Vol treure l’accés a Sandra, filla?' }))
  await userEvent.click(dialog.getByRole('button', { name: 'No, deixar-ho com està' }))
  expect(mock.portal.family().relatives).toHaveLength(1)
  await userEvent.click(daughter.getByRole('button', { name: 'Treure l’accés' }))
  await userEvent.click(await button('Sí, treure l’accés'))
  expect(await screen.findByText('Encara no ha donat accés a ningú.')).toBeDefined()
  expect(mock.portal.family().relatives).toEqual([])
})

it('s’afegeix un familiar i es veu el seu codi i l’historial', async () => {
  const { mock } = open('/pacient/familia', 'P001')
  await userEvent.click(await button('Afegir una persona'))
  await next()
  expect((await screen.findByRole('alert')).textContent).toBe('Triï qui és aquesta persona.')
  await userEvent.click(screen.getByRole('radio', { name: 'Parella' }))
  await next()
  await userEvent.type(await screen.findByLabelText('Nom'), 'Joan')
  await next()
  await userEvent.click(screen.getByRole('button', { name: 'Donar accés' }))
  expect(await screen.findByText(/El codi per entrar de Joan, parella és FAM02/)).toBeDefined()
  expect(mock.portal.family().relatives[1]!.permissions).toEqual(['view_agenda', 'receive_reminders'])
  const history = within(await screen.findByRole('list', { name: 'Historial' }))
  expect(history.getByText('P001 ha donat accés a Parella de P001: veure l’agenda i rebre recordatoris')).toBeDefined()
})

it('el familiar no pot obrir /pacient/familia ni té l’opció al menú', async () => {
  const { router } = open('/pacient/familia', 'FAM01')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pacient'))
  await userEvent.click(await button(/^El seu compte/))
  expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual(['Sortir'])
})

it('si perd el permís amb la pantalla oberta, el botó desapareix i un 403 es llegeix clar', async () => {
  const mock = createMockApi({ portalId: 'P001' })
  const set = (permissions: ('view_agenda' | 'manage_appointments')[]) =>
    mock.runAs({ userId: null, portalId: 'P001' }, () => mock.portal.setPermissions('FAM01', { permissions }))
  set(['manage_appointments'])
  mock.portal.login({ code: 'FAM01', password: 'demo-2027' })
  open('/pacient/visites/2027-03-11', undefined, mock)
  const confirm = await button('Confirmar la visita')
  set(['view_agenda'])
  await userEvent.click(confirm)
  expect((await screen.findByRole('alert')).textContent).toBe('P001 no li ha donat permís per fer això.')
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Confirmar la visita' })).toBeNull())
  expect(screen.getByRole('alert')).toBeDefined()
})

it('sense permís per veure l’agenda ho diu, i sense accés torna a l’entrada', async () => {
  const mock = createMockApi({ portalId: 'P001' })
  mock.portal.setPermissions('FAM01', { permissions: ['receive_reminders'] })
  mock.portal.login({ code: 'FAM01', password: 'demo-2027' })
  open('/pacient/visites', undefined, mock)
  expect(await screen.findByText('P001 encara no li ha donat permís per veure l’agenda.')).toBeDefined()
  // Els recordatoris sí que els ha de rebre.
  expect(await screen.findByRole('heading', { name: 'Recordatoris' })).toBeDefined()
  expect(screen.queryByText('Està veient l’agenda de P001')).toBeNull()
  cleanup()
  mock.runAs({ userId: null, portalId: 'P001' }, () => mock.portal.removeRelative('FAM01'))
  const { router } = open('/pacient', undefined, mock)
  expect(await button('Entrar')).toBeDefined()
  expect(router.state.location.pathname).toBe('/pacient/entrar')
})

it('s’adjunta un document pas a pas i l’equip el confirma des de la fitxa', async () => {
  const mock = createMockApi({ userId: 'coordinacio', portalId: 'P001' })
  open('/pacient/material', undefined, mock)
  expect(await screen.findByText('Donepezil 5 mg')).toBeDefined()
  await userEvent.click(await button('Adjuntar un document'))
  await userEvent.click(await screen.findByRole('radio', { name: 'Informe mèdic' }))
  await next()
  await userEvent.type(await screen.findByLabelText('Centre mèdic'), 'CAP Guinardó')
  await userEvent.type(screen.getByLabelText('Dia de la prova o de l’informe'), '2027-01-20')
  await next()
  await userEvent.upload(await screen.findByLabelText('Triar un PDF o una foto'), new File(['x'], 'informe.pdf', { type: 'application/pdf' }))
  await next()
  await userEvent.click(await button('Enviar el document'))
  const list = within(await screen.findByRole('list', { name: 'Els seus documents' }))
  expect(list.getByText('Pendent de revisió')).toBeDefined()
  cleanup()
  open('/participants/P001?vista=missatges', undefined, mock)
  await userEvent.click(await button('Confirmar el document'))
  await waitFor(() => expect(mock.portal.patientDocuments()[0]!.reviewed).not.toBeNull())
})

it('el progrés diu on és de l’estudi, i el calendari porta a la visita', async () => {
  open('/pacient', 'P001')
  const progress = within(await screen.findByRole('region', { name: 'On soc de l’estudi' }))
  expect(progress.getByText('Visita 1 de 8')).toBeDefined()
  await userEvent.click(progress.getByRole('button', { name: /Veure totes/ }))
  expect(progress.getAllByRole('listitem')).toHaveLength(8)
  cleanup()
  const { router } = open('/pacient/visites', 'P001')
  await userEvent.click(await button('Calendari'))
  await userEvent.click(await button('Mes següent'))
  await userEvent.click(await screen.findByRole('link', { name: 'dijous 11 de març, Per confirmar' }))
  expect(router.state.location.pathname).toBe('/pacient/visites/2027-03-11')
})

it('un familiar no pot obrir material, dispositius, estudi ni xat', async () => {
  for (const path of ['material', 'dispositius', 'estudi', 'xat']) {
    const { router } = open(`/pacient/${path}`, 'FAM01')
    await waitFor(() => expect(router.state.location.pathname).toBe(path === 'xat' ? '/pacient/ajuda' : '/pacient'))
    cleanup()
  }
})
