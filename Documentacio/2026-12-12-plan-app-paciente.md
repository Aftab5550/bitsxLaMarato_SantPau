# App del paciente: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** una web para el móvil del participante y su familia que intercambia peticiones y respuestas en vivo con la web profesional.

**Architecture:** las pantallas viven en `web/src/portal/`, con su propio tramo del contrato (`/api/portal/*`). La API simulada actual se reutiliza detrás de un servidor Node que atiende a varios aparatos, cada uno con su sesión. `npm run dev` sigue funcionando con MSW y el mismo código de rutas.

**Tech Stack:** lo que ya hay en `web/` (React 19, React Router 8, TanStack Query 5, Tailwind 4, Vite 8, Vitest 5, MSW 3) y `node:http`. Sin dependencias nuevas.

**Spec:** [2026-12-12-diseno-app-paciente.md](2026-12-12-diseno-app-paciente.md)

## Global Constraints

- Rutas relativas a `web/`. Punto de partida comprobado: 121 pruebas pasan y `tsc -b` no da errores.
- Textos del portal en catalán, de «vostè», en `src/portal/text.ts`. Sin siglas ni códigos (A05, RM01, R07).
- Texto base 19 px, botones de 56 px de alto como mínimo, contraste AA, sin desplazamiento horizontal a 360 px. Iconos de `lucide-react`, sin emojis.
- «La cita es manté fins que l’equip li respongui.» se ve antes y después de enviar una petición.
- «Si és urgent, truqui al 112» se ve siempre en Diari y Ajuda. Es texto, no un enlace que llame.
- La app no enseña resultados, diagnósticos, eventos adversos, recursos, reglas ni causas técnicas. No da pautas de medicación.
- `src/portal/` no importa de `src/features/` ni de `src/app/`, ni al revés, salvo el router. Lo comprueba ESLint.
- Todo `/api/portal/*` deduce el participante de la sesión. Nunca acepta un código de participante.
- **Confirmar una visita o enviar una petición no sube `agenda_version`.** Si la subiera, caducarían las alternativas de E01 en plena demo.
- Solo datos sintéticos. Los textos de ejemplo se marcan como tales.
- Antes de cada commit: `npm test`, `npm run lint` y `npx tsc -b`, sin errores. Commits sin atribución ni coautores y solo con los ficheros de la tarea. Rama nueva `app-pacient`, creada desde `web`.

## Backend: qué hay y qué no

- **No hay API.** `backend/app` solo tiene `/api/health`. Todo el plan funciona sin ella, con la API simulada.
- **Sí hay motor**, en `origin/feat/engine`, sin fusionar y sin API delante. Se usa solo para preparar datos (tarea 7), no en ejecución.
- **Frontera:** las pantallas solo conocen `contract.ts` y `portal-contract.ts`. Ninguna importa de `src/mocks/`; lo comprueba ESLint.
- **Lo que tendrá que hacer el backend para sustituir al servidor de demo:** los mismos endpoints y códigos de error, las cookies `ruta-web` y `ruta-portal`, `GET /api/changes`, y servir `dist`. Las pruebas de `server/app.test.ts` y `portal.test.ts` describen ese comportamiento.
- **No se mezclan los dos** en una misma demo: tendrían datos distintos.

## Review Focus

1. **Doble toque en «Enviar» con red lenta:** una sola petición. La segunda recibe 409 y la pantalla enseña la que ya existe. → Tarea 7
2. **El móvil pierde la red al confirmar:** no aparece «Confirmada»; sale el error y se puede reintentar. → Tarea 6
3. **Coordinación mueve la cita mientras el participante rellena «No puc venir»:** se le dice que la visita ha cambiado y se le lleva a Visites. → Tarea 8
4. **El participante quita el permiso al familiar mientras este tiene la app abierta:** los botones desaparecen y, si llega a tocar uno, ve un mensaje claro. → Tarea 12
5. **Texto vacío, larguísimo o con HTML en diario, consulta o motivo:** vacío se rechaza, más de 1.000 caracteres también, y el HTML se pinta como texto. → Tarea 9

## Estructura de ficheros

| Fichero | Responsabilidad |
|---|---|
| `src/api/portal-contract.ts` | Tipos y endpoints del portal |
| `src/api/demo.ts` | `IS_DEMO`: hay menú de demo, con MSW o con el servidor |
| `src/api/live.ts` | `useLiveChanges()` |
| `src/mocks/routes.ts` | Tabla de rutas y `dispatch`, sin MSW |
| `src/mocks/handlers.ts` | Solo el adaptador de MSW |
| `src/mocks/portal.ts` | Estado y reglas del portal |
| `src/mocks/data/portal.json`, `request-w4.json` | Cuentas, preguntas y documentos; alternativas de P001 |
| `server/app.ts`, `server/demo.ts` | Servidor compartido y su arranque |
| `src/portal/` | `routes.tsx`, `layout.tsx`, `api.ts`, `text.ts`, `components.tsx` y una pantalla por fichero |
| `src/features/participants/messages-tab.tsx` | Diario y consultas en la ficha |

---

## Fase 1. Servidor compartido

### Task 1: Rutas sin MSW e identidad por petición

**Files:** Create `src/mocks/routes.ts`, `src/mocks/routes.test.ts`. Modify `src/mocks/handlers.ts`, `src/mocks/state.ts`, `src/api/contract.ts`, `src/api/client.ts`.

**Interfaces — Produces:**

```ts
// state.ts, dentro de MockApi
export interface Identity { userId: string | null; portalId: string | null }
runAs<T>(identity: Identity, work: () => T): { result: T; identity: Identity } // restaura la anterior, también si lanza
touch(): void
changes(): { revision: number }   // no pide sesión

// routes.ts
export interface ApiCall { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; url: URL; body: unknown }
export interface ApiReply { status: number; body: unknown }
export function dispatch(mock: MockApi, call: ApiCall): ApiReply // 404 si no hay ruta; convierte MockApiError en su respuesta
export const isApiPath: (path: string) => boolean
```

- Contrato: `'GET /api/changes': { res: { revision: number } }`. Cliente: `api.delete`, y `'DELETE'` en `Method`.
- `createHandlers(mock, latency)` mantiene su firma.

- [x] **Step 1: Pruebas que fallan** en `routes.test.ts`

```ts
const get = (path: string): ApiCall => ({ method: 'GET', url: new URL(path, 'http://x'), body: {} })

it('dos identitats alternades no es barregen', () => {
  const mock = createMockApi()
  const as = (userId: string) => mock.runAs({ userId, portalId: null }, () => dispatch(mock, get('/api/session')).body as Session).result
  expect(as('coordinacio').user.role).toBe('coordinacio')
  expect(as('neu01').user.role).toBe('professional')
  expect(as('coordinacio').user.role).toBe('coordinacio')
})
it('sense identitat respon 401 i després d’un error no en queda cap', () => {
  const mock = createMockApi()
  expect(() => mock.runAs({ userId: 'coordinacio', portalId: null }, () => { throw new Error('x') })).toThrow('x')
  expect(dispatch(mock, get('/api/session')).status).toBe(401)
})
it('runAs retorna la identitat nova després d’entrar', () => {
  const mock = createMockApi()
  const login: ApiCall = { method: 'POST', url: new URL('http://x/api/auth/login'), body: { user_id: 'direccio' } }
  expect(mock.runAs({ userId: null, portalId: null }, () => dispatch(mock, login)).identity.userId).toBe('direccio')
})
it('la revisió puja amb un canvi correcte, però no en llegir ni si falla', () => {
  const mock = createMockApi({ userId: 'coordinacio' })
  dispatch(mock, get('/api/incidents'))
  expect(mock.changes().revision).toBe(0)
  dispatch(mock, { method: 'POST', url: new URL('http://x/api/participants/P009/review'), body: {} })
  expect(mock.changes().revision).toBe(1)
  dispatch(mock, { method: 'POST', url: new URL('http://x/api/participants/NO/review'), body: {} })
  expect(mock.changes().revision).toBe(1)
})
it('una ruta desconeguda respon 404', () => expect(dispatch(createMockApi(), get('/api/res')).status).toBe(404))
```

- [x] **Step 2:** `npx vitest run src/mocks/routes.test.ts` → FAIL, no existe `./routes`.
- [x] **Step 3:** mover `createRoutes` a `routes.ts` e implementar `dispatch`. `handlers.ts` solo añade la latencia y llama a `dispatch`. `revision` no baja al restablecer: `reset` también cuenta como cambio.
- [x] **Step 4:** `npm test` → las 121 anteriores y las 5 nuevas pasan.
- [x] **Step 5:** commit `Split mock routes from MSW and add per-request identity`.

### Task 2: Servidor de demo

**Files:** Create `server/app.ts`, `server/demo.ts`, `server/app.test.ts`, `src/api/demo.ts`, `.env.demo`. Modify `package.json`, `vite.config.ts`, `tsconfig.app.json`, `eslint.config.js`, `.gitignore`, y los cuatro usos de `API_MODE` que solo deciden si hay demo: `user-menu.tsx`, `agenda-screen.tsx`, `move-dialog.tsx`, `alternatives.tsx`.

**Interfaces — Consumes:** `dispatch`, `isApiPath`, `runAs`. **Produces:**

```ts
export function createDemoServer(options: { mock: MockApi; distDir: string }): http.Server
export const IS_DEMO: boolean // API_MODE === 'mock' || VITE_DEMO === 'true'
```

- Una cookie por lado: `ruta-web` para `/api/*` y `ruta-portal` para `/api/portal/*`. `HttpOnly; SameSite=Lax; Path=/`, con un valor de `randomUUID()` que apunta a la identidad guardada en el servidor.
- Puerto 5200 (o `PORT`), en `0.0.0.0`. Al arrancar escribe una línea por cada IPv4 local: `Mòbil: http://IP:5200/pacient` y `Ordinador: http://IP:5200/`.
- Lo que no es API ni fichero devuelve `index.html`. Nunca sirve nada de fuera de `distDir`. Cuerpos de más de 1 MB: 413.
- `.env.demo`: `VITE_API_MODE=real`, `VITE_API_URL=`, `VITE_DEMO=true`.
- Script: `"demo": "tsc -b && vite build --mode demo && vite build --mode demo --ssr server/demo.ts --outDir dist-server && node dist-server/demo.js"`. `dist-server` se ignora en git y ESLint. Vitest y TypeScript incluyen `server/`.

- [x] **Step 1: Pruebas que fallan** en `server/app.test.ts` (`// @vitest-environment node`, puerto 0 y `fetch`)

```ts
it('dos navegadors tenen sessions diferents sobre les mateixes dades', async () => {
  const a = await login('coordinacio'), b = await login('neu01') // retornen la galeta
  expect((await session(a)).user.role).toBe('coordinacio')
  expect((await session(b)).user.role).toBe('professional')
  await post('/api/participants/P009/review', {}, a)
  expect(((await get('/api/participants', b)) as ParticipantSummary[]).find((p) => p.id === 'P009')!.reviewed).not.toBeNull()
})
it('sense galeta respon 401', async () => expect((await fetch(`${base}/api/session`)).status).toBe(401))
it('una galeta inventada respon 401', …)               // 'ruta-web=inventada' → 401
it('/pacient/visites retorna index.html', …)           // 200 i el contingut de l'index de prova
it('no surt de la carpeta', …)                         // GET /..%2f..%2fpackage.json no conté "la-meva-ruta-web"
it('un cos que no és JSON respon 422', …)
```

- [x] **Step 2:** `npx vitest run server` → FAIL.
- [x] **Step 3:** implementar.
- [x] **Step 4:** `npm test` pasa. `npm run demo` arranca; entrar como coordinación en `http://localhost:5200` y ver el menú de demo.
- [x] **Step 5:** commit `Add shared demo server for phone and laptop`.

### Task 3: Cambios en vivo y prueba con un móvil real

**Files:** Create `src/api/live.ts`, `src/api/live.test.tsx`. Modify `src/app/layout.tsx`.

**Interfaces — Produces:** `useLiveChanges(intervalMs = 2000): void`. Pregunta `GET /api/changes` y, si la revisión cambia, invalida todas las consultas menos la suya. La primera lectura no invalida nada.

- [x] **Step 1: Pruebas que fallan**

```ts
it('un canvi fet des d’un altre aparell apareix sense recarregar', …) // obre '/', mock.reviewParticipant('P009') + mock.touch(), i surt la marca en <3 s
it('no es perd el que s’està escrivint quan arriba un canvi', …)      // /el-meu-dia, escriure a observacions, touch(), el text segueix al camp
```

- [x] **Step 2:** ejecutarlas → FAIL.
- [x] **Step 3:** implementar y llamarlo en `Layout`.
- [x] **Step 4:** `npm test` pasa.
- [x] **Step 5: Comprobación manual con Víctor, obligatoria antes de seguir.** El portátil está ahora en `eduroam` como red pública, que suele aislar los aparatos. Activar «Zona con cobertura inalámbrica móvil» de Windows, conectar el móvil y abrir la dirección que muestra `npm run demo` (normalmente `192.168.137.1:5200`). Si el cortafuegos pregunta, Víctor permite Node en redes públicas. Se da por bueno cuando el móvil entra como coordinación y ve en 3 segundos un «Revisat» marcado en el portátil. Si no funciona, se prueba la zona wifi del móvil; si tampoco, dos ventanas en el portátil.
- [x] **Step 6:** commit `Refresh both screens when another device changes data`.

---

## Fase 2. Entrada, inicio y visitas

### Task 4: Cuentas y sesión del portal

**Files:** Create `src/api/portal-contract.ts`, `src/mocks/portal.ts`, `src/mocks/portal.test.ts`, `src/mocks/data/portal.json`. Modify `src/api/contract.ts` (`Endpoints extends PortalEndpoints`), `src/mocks/state.ts`, `src/mocks/routes.ts`, `src/mocks/browser.ts`.

**Interfaces — Produces:**

```ts
export type PortalPermission = 'view_agenda' | 'receive_reminders' | 'manage_appointments'
export interface PortalSession {
  account_id: string; kind: 'participant' | 'relative'; label: string; participant_id: string
  permissions: PortalPermission[]; now: ISODateTime; logged_in_at: ISODateTime
}
'POST /api/portal/login': { body: { code: string; password: string }; res: PortalSession }
'POST /api/portal/logout': { res: { ok: true } }
'GET /api/portal/session': { res: PortalSession }

// portal.ts. state.ts la crea, le pasa sus ayudas y la expone como mock.portal
export function createPortalApi(context: PortalContext): PortalApi
// dentro: account() → 401 sin sesión; require(permission) → 403; participantOnly() → 403
```

- `portal.json`: una cuenta por participante (código `P001`…`P010`) y un familiar, código `FAM01`, «Filla de P001», con `view_agenda` y `receive_reminders`. Contraseña común de demo, guardada solo en ese fichero y en el acceso rápido.
- El código no distingue mayúsculas ni espacios. Un fallo devuelve 401 con el mismo mensaje para código y contraseña.
- El «ahora» del portal es el de coordinación: `2027-02-01T12:10`.
- Cada entrada queda en `access_log` (la usa la tarea 12). `reset` restaura las cuentas.

- [x] **Step 1: Pruebas que fallan:** P001 entra con los tres permisos; ` p001 ` también; `FAM01` sin `manage_appointments`; contraseña errónea y código inexistente dan el mismo 401; las sesiones profesional y de portal conviven en `Identity`; después de salir, 401.
- [x] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa.
- [x] **Step 5:** commit `Add portal accounts and session`.

### Task 5: Visitas para el participante y confirmación

**Files:** Modify `src/api/portal-contract.ts`, `src/api/contract.ts`, `src/mocks/portal.ts`, `src/mocks/state.ts`, `src/mocks/routes.ts`, `src/mocks/study-file.ts`, `src/mocks/data/studies.json`, `src/features/agenda/appointment-panel.tsx`, `src/i18n/ca.ts`. Test `src/mocks/portal.test.ts`.

**Interfaces — Produces:**

```ts
// contract.ts
export interface ActivityGuide { name: string; what: string; before: string[]; bring: string[]; companion: string; after: string[] }
Study.participant_guide?: Record<ActivityId, ActivityGuide>
Appointment.participant_confirmed?: { by: string; at: ISODateTime } | null

// portal-contract.ts
export type PortalVisitState = 'to_confirm' | 'confirmed' | 'under_review' | 'change_requested' | 'in_progress' | 'done' | 'cancelled'
export interface PortalVisitSummary {
  date: ISODate; visit_name: string; day_number: number; day_count: number
  arrival: ISODateTime; ends_at: ISODateTime; buildings: ('A' | 'B')[]
  state: PortalVisitState; can_confirm: boolean; can_request: boolean
}
export interface PortalStep { start: ISODateTime; end: ISODateTime; building: 'A' | 'B'; guide: ActivityGuide }
export interface PortalVisit extends PortalVisitSummary { steps: PortalStep[]; confirmed: { by: string; at: ISODateTime } | null; request: PortalRequest | null }
export interface PortalAgenda { stage: { position: number; total: number; name: string } | null; visits: PortalVisitSummary[] }
'GET /api/portal/visits': { res: PortalAgenda }
'GET /api/portal/visits/:date': { res: PortalVisit }
'POST /api/portal/visits/:date/confirm' y 'DELETE /api/portal/visits/:date/confirm': { res: PortalVisit }
```

- Una visita del portal son todas las citas del participante en un día. Las anuladas no cuentan, salvo que lo estén todas.
- Estado, por este orden: todas anuladas → `cancelled`; todas hechas → `done`; alguna hecha o en curso → `in_progress`; algún conflicto → `under_review`; `change_requested`; `confirmed`; `to_confirm`.
- `arrival` es 15 minutos antes de la primera prueba. Solo se confirma desde `to_confirm` y con `manage_appointments`; si no, 422 o 403.
- `stage` es la visita del protocolo de la próxima fecha pendiente: `{ position: 1, total: 8, name: 'Selecció' }`.
- `PortalRequest` se define en la tarea 7; aquí `request` es siempre `null`.
- **Guía A01–A10 en `studies.json`.** Nombres: Consentiment informat · Visita de neurologia · Constants i anàlisi de sang · Proves de memòria · Ressonància del cervell · PET amiloide (prova d’imatge) · PET tau (prova d’imatge) · Revisió amb neurologia · Tractament de l’estudi i observació · Tancament de la visita. Donde haría falta una pauta clínica (ayuno, medicación, implantes), el texto es «Segueixi les indicacions que li hagi donat l’equip. Si té dubtes, truqui». Del boceto se toman dos ideas: en `before` se dice siempre si hay que avisar al equipo («Avisi’ns si té febre o es troba malament»), y en A04 se recuerdan las gafas y los audífonos. Sin guía, se usa el nombre de la prueba y «L’equip li explicarà la prova».
- En A04, si `needs_companion_for_memory_tests`: «Ha de venir amb el seu acompanyant.»
- El panel de la cita profesional añade «Confirmada pel participant», con quién y cuándo.

- [x] **Step 1: Pruebas que fallan**

```ts
it('l’agenda de P001 comença amb avui en curs i demà en revisió', () => {
  const { stage, visits } = portalAs('P001').visits()
  expect(stage).toEqual({ position: 1, total: 8, name: 'Selecció' })
  expect(visits.slice(0, 2).map((v) => [v.date, v.state])).toEqual([['2027-02-01', 'in_progress'], ['2027-02-02', 'under_review']])
  expect(visits[1]).toMatchObject({ arrival: '2027-02-02T08:45', buildings: ['B'], day_number: 2, day_count: 4, can_confirm: false })
})
it('confirmar val per a tot el dia, queda al registre i no puja la versió de l’agenda', …) // 5 cites de l’11 de març
it('desfer la confirmació la deixa per confirmar', …)
it('P009 no té cap visita', …)                    // { stage: null, visits: [] }
it('el familiar sense permís no pot confirmar', …) // 403
it('no filtra dades internes', () => {
  expect(JSON.stringify(portalAs('P001').visit('2027-02-02'))).not.toMatch(/RM01|R07|INC-|resource|AE0|result/)
})
it('totes les proves del protocol tenen guia', …)  // A01..A10, incloent-hi A07
```

- [x] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa.
- [x] **Step 5:** commit `Add participant visits with plain guides and confirmation`.

### Task 6: Pantallas Entrar, Inici, Visites y detalle

**Files:** Create `src/portal/{routes,layout,login-screen,home-screen,visits-screen,visit-screen,components}.tsx`, `src/portal/{api,text,ics}.ts`, `src/portal/portal.test.tsx`, `src/portal/ics.test.ts`. Modify `src/app/router.tsx`, `eslint.config.js`, `src/index.css`.

**Interfaces — Consumes:** tareas 3, 4 y 5. **Produces:**

```ts
export const portalRoutes: RouteObject // descarga diferida por pantalla
// /pacient/entrar · /pacient · /pacient/visites · /pacient/visites/:date
export function usePortalSession(): PortalSession
export function usePortalCan(permission: PortalPermission): boolean
export function PortalScreen(props: { title: string; back?: { to: string; label: string }; children: ReactNode })
export function VisitState(props: { state: PortalVisitState }) // icono y texto
export function CallButton(): ReactNode
export function visitCalendar(visit: PortalVisit): string // .ics
```

- Claves de consulta con prefijo `['portal', …]`. El marco llama a `useLiveChanges()`. Sin sesión, va a `/pacient/entrar`.
- Marco: arriba título, «Trucar» y perfil (nombre, «Família» solo para el participante, «Sortir»). Abajo, Inici · Visites · Diari · Ajuda, con `aria-current`. Desde 768 px, pestañas arriba y columna centrada de 640 px. El familiar no ve Diari y lee siempre «Està veient l’agenda de P001».
- Las pestañas de pantallas que aún no existen no se enseñan hasta su tarea.
- Trucar: diálogo «Unitat de Memòria», «Telèfon d’exemple: la demo no truca».
- Inici: próxima visita posterior a hoy y no anulada. Fechas completas, con «Avui» o «Demà» delante. Textos de `under_review` y sin visitas, los del diseño, apartado 4.2.
- Detalle: «Dia 2 de 4», pruebas en `<details>`, esquema de los edificios A y B, Imprimir (la guía sale abierta, con una sola lista de «Què ha de portar» para todo el día, como en el boceto) y «Afegir al calendari».

- [x] **Step 1: Pruebas que fallan**

```ts
it('P001 entra i veu la visita de demà en revisió, sense botó de confirmar', …)
it('confirma l’11 de març des del detall i ho pot desfer', …)
it('si falla la xarxa, no surt confirmada i es pot reintentar', async () => {
  // HttpResponse.error() un cop: surt «No s’ha pogut enviar», segueix «Per confirmar»; el segon intent la confirma
})
it('P009 llegeix que encara no té cap visita programada', …)
it('el familiar no veu Diari ni el botó de confirmar', …)
it('sense sessió, /pacient porta a /pacient/entrar i la web professional segueix a /entrar', …)
it('el calendari diu 08.45 a 09.50 i no conté codis interns', …) // ics.test.ts, visita del 2 de febrer
```

- [x] **Step 2:** → FAIL. **Step 3:** implementar, leyendo antes la skill `frontend-design`. **Step 4:** `npm test` pasa.
- [x] **Step 5:** revisar en el navegador a 360×640, 390×844 y 1280×800: sin desplazamiento horizontal y con la acción principal visible en Inici sin bajar.
- [x] **Step 6:** commit `Add participant login, home and visits screens`.

---

## Fase 3. Peticiones (caso E10 completo)

### Task 7: Petición, decisión y avisos en la API

**Files:** Create `src/mocks/data/request-w4.json`. Modify `src/api/portal-contract.ts`, `src/api/contract.ts`, `src/mocks/portal.ts`, `src/mocks/state.ts`, `src/mocks/routes.ts`. Test `src/mocks/portal.test.ts`.

**Interfaces — Produces:**

```ts
export type RequestKind = 'change_day' | 'change_time' | 'cancel'
export type RequestReason = 'ill' | 'other_appointment' | 'companion' | 'other'
export interface RequestPreferences { weekdays: number[]; part: 'early' | 'late' | 'any' } // abans o després de les 11.00
export interface NewPortalRequest { visit_date: ISODate; kind: RequestKind; reason: RequestReason; note: string; preferences: RequestPreferences | null }
export interface PortalRequest extends NewPortalRequest {
  id: string; created_at: ISODateTime; created_by: string
  status: 'sent' | 'in_review' | 'moved' | 'cancelled' | 'rejected'
  new_date: ISODate | null; answer: string | null
}
export interface PortalNotice {
  id: string; at: ISODateTime; read: boolean; sms: boolean
  kind: 'reminder' | 'moved' | 'cancelled' | 'request_rejected' | 'question_answered' | 'diary_reviewed'
  visit_date: ISODate | null; previous_date: ISODate | null; detail: string | null
}
'GET /api/portal/requests': { res: PortalRequest[] }
'POST /api/portal/requests': { body: NewPortalRequest; res: PortalRequest } // 409 already_decided si ya hay una abierta
'GET /api/portal/notices': { res: PortalNotice[] }
'POST /api/portal/notices/:id/read': { res: PortalNotice }

// contract.ts
Incident.request?: PortalRequest | null
'POST /api/incidents/:id/confirm-cancellation': { body: { reason: string }; res: Incident }
```

**Reglas**

- Crear una petición marca `change_requested` en las citas pendientes del día, abre un imprevisto `participant_request` (`pending_validation`, título «P001 demana canviar la visita de l’11 de març») y lo registra con `actor_kind: 'participant'`.
- Estado: `in_review` cuando el imprevisto tiene alguna `taken_action`. Los nuevos ofrecen `ask_participant`, «Contactar amb P001».
- **Alternativas** solo para P001, 11 de marzo, `change_day`, con las citas en su hora inicial. Si ha indicado días de la semana, se quitan las que no encajan. `confirmed_moved` y `was_confirmed` salen de `participant_confirmed`. `finishCalculation` debe poder recuperar también estas: hoy solo lee `incidents.json`.
- `request-w4.json`, con las 12 comprobaciones en orden y los recursos del diseño, apartado 6:
  - `ALT-A`, `earliest`, lunes 15 de marzo: A03 08:30, A02 09:05, A08 09:55, A09 10:20, A10 12:40.
  - `ALT-B`, `more_notice`, martes 16 de marzo: A03 08:05, A02 08:40, A08 09:35, A09 10:35, A10 12:40.
  - Las ha calculado el motor y las acepta su validador, también con las agendas completas de los 10. Si cambian las citas de la demo, hay que recalcularlas.
- **Aprobar** cualquier alternativa, o **mover a mano:** borra `participant_confirmed` de las citas movidas y avisa a cada participante (`moved`). Si todas las citas de una petición se han movido, la petición queda `moved`, se quita `change_requested` y el imprevisto, `resolved`.
- **Rechazar:** la petición queda `rejected`, con el motivo en `answer`, y avisa.
- **Confirmar la anulación:** coordinación, motivo obligatorio, solo si `kind` es `cancel` o el imprevisto es `INC-P002`. Las citas pasan a `cancelled`, sus reservas quedan libres, desaparecen de `capacity.used`, la visita vuelve a `partial` o `pending`, sube `agenda_version` y avisa.
- **Recordatorios** calculados al leer, uno por visita futura no anulada: `REM-fecha-1` la víspera y `REM-fecha-7` de 2 a 7 días antes. `sms: true` si está por confirmar. El familiar los recibe con `receive_reminders`; el resto de avisos, con `view_agenda`, salvo consultas y diario, que son solo del participante. Lo leído se guarda por cuenta.

- [x] **Step 1: Pruebas que fallan**

```ts
it('les dues alternatives caben a l’agenda i compleixen finestra, ordre, trasllat, marge i màxim diari', …) // sobre request-w4.json i data/neuro_ruta_02
it('E10 sencer: confirma, demana, coordinació aprova i P001 rep la data nova', () => {
  // després d’aprovar ALT-A: visita el 2027-03-15 per confirmar, petició 'moved' amb new_date, avís 'moved', cap change_requested, imprevist tancat
})
it('demanar un canvi no mou res ni fa caducar E01', …)     // agenda_version igual i approve('INC-E01') funciona
it('la segona petició de la mateixa visita rep 409', …)
it('aprovar E01 abans fa caducar la petició, i recalcular recupera les dues alternatives', …)
it('si només pot dimarts, queda una alternativa; si només pot divendres, cap', …)
it('confirmar l’anul·lació allibera els recursos i deixa les proves per programar', …)
it('INC-P002 també es pot confirmar com a anul·lada', …)
it('només coordinació pot confirmar una anul·lació, i amb motiu', …) // 403 i 422
it('aprovar E01 avisa P001, P003 i P004', …)
it('el recordatori de demà no porta SMS si la cita està en revisió, i el del dia 3 sí', …)
it('una visita passada, anul·lada o inexistent no es pot canviar', …) // 422 o 404
```

- [x] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa.
- [x] **Step 5:** commit `Add participant requests, cancellation and notices to the mock API`.

### Task 8: «No puc venir», avisos y decisión en la web profesional

**Files:** Create `src/portal/request-screen.tsx`, `src/portal/notices.tsx`. Modify `src/portal/{routes,home-screen,visit-screen,api,text}`, `src/api/incidents.ts`, `src/features/incidents/{incident-screen,decision-form}.tsx`, `src/i18n/ca.ts`. Test `src/portal/portal.test.tsx`, `src/features/phase2.test.tsx`.

**Interfaces — Consumes:** tarea 7. **Produces:** ruta `/pacient/no-puc-venir/:date`; `useConfirmCancellation(id)`.

- Cuatro pasos: qué necesita · por qué · qué días le van bien (solo si es un cambio) · resumen. «Enrere» conserva lo escrito. El foco va al título de cada paso.
- El botón de enviar se bloquea mientras envía. Con 409 se enseña la petición existente. Con 404 o 422: «Aquesta visita ha canviat mentre omplia la petició», con enlace a Visites.
- Inici y el detalle enseñan el estado de la petición. Los avisos no leídos salen en Inici, y el SMS con la etiqueta «Simulació: no s’envia cap SMS».
- Web profesional: el imprevisto enseña motivo, nota y preferencias. Si no hay alternativas, además de las acciones hay un enlace a la agenda. En las peticiones, el campo de motivo avisa «El participant llegirà aquest motiu si rebutja la petició». Botón «Confirmar l’anul·lació» donde toca.

- [x] **Step 1: Pruebas que fallan**

```ts
it('demana canviar l’11 de març i llegeix que la cita es manté', …)
it('un doble toc envia una sola petició', …)
it('si coordinació mou la cita mentrestant, ho diu i porta a Visites', …)
it('coordinació veu el motiu i les preferències, aprova dilluns 15 i el mòbil mostra la data nova', …) // mateix mock, dues rutes
it('coordinació confirma l’anul·lació de P002 amb un motiu', …)
```

- [x] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa.
- [x] **Step 5:** con `npm run demo` y el móvil, repetir el apartado 6 del diseño de principio a fin.
- [x] **Step 6:** commit `Add change request flow from phone to coordination`.

**Aquí la demo E10 ya se puede enseñar.**

### Task 8b: Agendas completas de los 10 participantes

Se hace después de la 8 para no arriesgar la demo principal. Hoy la demo tiene 76 citas: P001 completo, P002–P006 solo la selección y P007–P010 ninguna.

**Files:** Create `web/scripts/generate-agenda.py`. Modify `src/mocks/data/agenda.json`, `src/mocks/data/participants.json` y las pruebas que cuenten citas.

**Cómo se generan**

- El motor está en `origin/feat/engine`, sin fusionar. Se extrae con `git archive` a una carpeta temporal fuera del repositorio, con un entorno virtual y `backend/requirements.txt`. No se fusiona la rama ni se toca `backend/`. El script recibe esa carpeta como argumento.
- `solve_schedule(dataset, 'balanced', completed_appointments=fixed, time_limit_sec=60)`, donde `fixed` son las 76 citas actuales como `InitialAppointment`, con el `task_id` de `build_tasks` como clave. Ya probado: 478 citas en unos 4 segundos, ninguna de las 76 se mueve y `validate_schedule` da el resultado por válido.
- `forbidden_slots` va por `task_id`, no por recurso. Si se le pasan recursos, los ignora sin avisar.
- Las citas actuales conservan id, estado y todos sus campos. Las nuevas siguen el mismo formato. Se rellena el `d0` de cada participante con el del motor.
- El motor puede dar otra solución cada vez. Se guarda una y se comprueban contra ella, con `validate_schedule`, las alternativas de E01 y las dos de `request-w4.json`. Si alguna choca, se recalcula. INC-E08 no se ha comprobado: hay que hacerlo.

- [x] **Step 1: Pruebas que fallan:** hay 478 citas; los 10 participantes tienen visitas; las 76 originales no cambian; ningún recurso tiene dos citas a la vez, contando los 10 minutos de margen; E10 y E01 siguen funcionando.
- [x] **Step 2:** → FAIL. **Step 3:** generar los datos. Las pruebas que usan un participante sin visitas (P009) pasan a vaciar sus citas en la propia prueba.
- [x] **Step 4:** `npm test` pasa. Revisar en el navegador que la agenda, la lista de participantes y la capacidad se leen bien y van fluidas con 478 citas.
- [x] **Step 5:** commit `Load full engine-generated agenda for all ten participants`.

---

## Fase 4. Ayuda y diario

### Task 9: Diario, consultas y contenido autorizado en la API

**Files:** Modify `src/api/portal-contract.ts`, `src/api/contract.ts`, `src/app/permissions.ts`, `src/mocks/portal.ts`, `src/mocks/routes.ts`, `src/mocks/data/portal.json`. Create `src/portal/faq.ts`, `src/portal/faq.test.ts`. Test `src/mocks/portal.test.ts`, `src/app/permissions.test.ts`.

**Interfaces — Produces:**

```ts
export type DiaryTopic = 'sleep' | 'memory' | 'mood' | 'fall' | 'headache' | 'dizziness' | 'new_medication' | 'emergency' | 'other'
export type Severity = 'mild' | 'moderate' | 'severe'
export interface DiaryEntry { id: string; at: ISODateTime; topics: DiaryTopic[]; severity: Severity; text: string; reviewed: { by: string; at: ISODateTime } | null }
export interface Question { id: string; at: ISODateTime; text: string; answer: { by: string; at: ISODateTime; text: string } | null }
export interface FaqEntry { id: string; question: string; answer: string; keywords: string[]; authorized: { by: string; at: ISODate } }
export interface PortalDocument { id: string; title: string; version: string; body: string[]; authorized: { by: string; at: ISODate } }
'GET /api/portal/diary' · 'POST /api/portal/diary': { body: Pick<DiaryEntry, 'topics' | 'severity' | 'text'>; res: DiaryEntry }
'GET /api/portal/questions' · 'POST /api/portal/questions': { body: { text: string }; res: Question }
'GET /api/portal/faq': { res: FaqEntry[] } · 'GET /api/portal/documents': { res: PortalDocument[] }

// contract.ts, web profesional
export type ParticipantMessage = { kind: 'diary'; entry: DiaryEntry } | { kind: 'question'; question: Question }
export interface PendingMessages { participant_id: string; diary: number; questions: number; severe: boolean }
'GET /api/participants/:id/messages': { res: ParticipantMessage[] }                    // más recientes primero
'POST /api/participants/:id/messages/:message_id/review': { res: ParticipantMessage }   // diario
'POST /api/participants/:id/messages/:message_id/reply': { body: { text: string }; res: ParticipantMessage }
'GET /api/messages/pending': { res: PendingMessages[] }
// permisos: 'messages:view' coordinació, professional, direcció; 'messages:answer' coordinació, professional

// faq.ts
export type FaqResult = { kind: 'answers'; entries: FaqEntry[] } | { kind: 'clinical' } | { kind: 'none' }
export function searchFaq(entries: readonly FaqEntry[], query: string): FaqResult
```

- Diario y consultas son solo del participante. Al menos un tema; texto obligatorio si el tema es `other`. Las consultas exigen texto. Límite: 1.000 caracteres.
- Contestar o revisar avisa al participante y queda en el registro, sin copiar el texto de salud.
- `portal.json`: 8 preguntas logísticas y 2 documentos con «Text d’exemple», más **una pregunta y un documento sin autorizar** que nunca salen de la API.
- `searchFaq` mira primero los términos clínicos, con `normalize`: dolor, mal de, mareig, febre, caigud, sagn, sang al, medica, pastill, dosi, farmac, efecte, simptom, trobo malament, al·lerg. Después, coincidencias por palabra en pregunta y `keywords`, sin artículos ni preposiciones.

- [x] **Step 1: Pruebas que fallan**

```ts
it('el que no està autoritzat no surt mai de l’API', …)
it.each(['Em fa mal el cap', 'Puc prendre la pastilla abans?', 'Tinc MAREIG'])('%s és clínica', …)
it('«On és l’edifici B?» troba la resposta; «Quin temps farà?» no', …)
it('rebutja text buit i de més de 1.000 caràcters, i desa l’HTML tal com és', …) // '<b>hola</b>' es conserva com a text
it('el familiar rep 403 a diari i consultes', …)
it('direcció veu els missatges però no els pot contestar, i la responsable de secció no els veu', …)
it('contestar treu la consulta de pendents i avisa P001', …)
it('el registre no copia el text del diari', …)
```

- [x] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa.
- [x] **Step 5:** commit `Add diary, questions and authorised content to the mock API`.

### Task 10: Pantallas Diari y Ajuda

**Files:** Create `src/portal/diary-screen.tsx`, `src/portal/help-screen.tsx`. Modify `src/portal/{routes,layout,api,text}`. Test `src/portal/portal.test.tsx`.

**Interfaces — Consumes:** tarea 9. Rutas `/pacient/diari` y `/pacient/ajuda`.

- Diari: temas como casillas grandes, tres niveles (Lleu · Moderat · Greu), texto y lista con «Enviat» o «Revisat per l’equip». Con «Greu», tras guardar: «Ho hem enviat. Truqui ara a la Unitat», con el botón.
- Ajuda: buscador, preguntas frecuentes con «Autoritzat per … el …», «Les meves consultes», material autorizado y Trucar. `clinical` y `none` nunca enseñan una respuesta: ofrecen «Enviar-ho a l’equip», con el texto ya escrito, y «Trucar». El familiar no ve las consultas ni el botón de enviar.

- [x] **Step 1: Pruebas que fallan:** anota una caída grave, ve el aviso de llamar y sale en la lista; una pregunta clínica no enseña respuesta y se envía al equipo con un toque; la respuesta del profesional aparece; el 112 está en las dos pantallas; `<b>hola</b>` se ve literal.
- [x] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa.
- [x] **Step 5:** commit `Add diary and help screens`.

### Task 11: Diario y consultas en la web profesional

**Files:** Create `src/api/messages.ts`, `src/features/participants/messages-tab.tsx`. Modify `src/features/participants/participant-screen.tsx`, `src/app/notices.tsx`, `src/i18n/ca.ts`. Test `src/features/phase6.test.tsx`, `src/app/app.test.tsx`.

**Interfaces — Consumes:** tarea 9. **Produces:** `usePendingMessages({ enabled })`, `useParticipantMessages(id)`, `useReviewMessage(id)`, `useReplyMessage(id)`.

- Pestaña «Diari i consultes» con `vista=missatges`, solo con `messages:view`. «Marcar com a revisat» y «Respondre» solo con `messages:answer`.
- La campana suma a los imprevistos una fila por participante con pendientes («P001: 1 anotació i 1 consulta noves»), las graves primero. También para el profesional, que hoy la ve vacía. Enlaza a la pestaña.

- [x] **Step 1: Pruebas que fallan:** la campana de coordinación y la de Neurologia 1 enseñan a P001; responder vacía la campana; Direcció lee sin botones; la responsable de sección no tiene la pestaña.
- [x] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa.
- [x] **Step 5:** commit `Show participant diary and questions to the team`.

---

## Fase 5. Familia

### Task 12: Familiares y permisos

**Files:** Create `src/portal/family-screen.tsx`. Modify `src/api/portal-contract.ts`, `src/mocks/{portal,routes}.ts`, `src/portal/{routes,layout,api,text}`. Test `src/mocks/portal.test.ts`, `src/portal/portal.test.tsx`.

**Interfaces — Produces:**

```ts
export type Relation = 'daughter' | 'son' | 'partner' | 'sibling' | 'carer' | 'other'
export interface Relative { id: string; label: string; relation: Relation; code: string; permissions: PortalPermission[]; last_login: ISODateTime | null }
export interface AccessEvent { at: ISODateTime; actor: string; kind: 'login' | 'relative_added' | 'relative_removed' | 'permissions_changed' | 'visit_confirmed' | 'request_sent'; detail: string | null }
export interface Family { relatives: Relative[]; history: AccessEvent[] }
'GET /api/portal/relatives': { res: Family }
'POST /api/portal/relatives': { body: Pick<Relative, 'relation' | 'permissions'>; res: Family }
'PUT /api/portal/relatives/:id': { body: { permissions: PortalPermission[] }; res: Family }
'DELETE /api/portal/relatives/:id': { res: Family }
```

- Ruta `/pacient/familia`, solo para el participante. Se pide la relación, no el nombre: así no entran datos personales. `label` sale de ella («Filla de P001»).
- `manage_appointments` incluye `view_agenda`: la API lo añade. Los códigos nuevos siguen a `FAM01`.
- Quitar el acceso pide confirmación y echa al familiar en la siguiente petición (401). Los permisos se leen en cada petición, nunca de la sesión guardada.
- Un familiar sin `view_agenda` ve «P001 encara no li ha donat permís per veure l’agenda».

- [x] **Step 1: Pruebas que fallan**

```ts
it('en donar el permís, la filla pot confirmar; en treure’l, rep 403 encara que cridi l’API', …)
it('no es pot tocar un familiar d’un altre participant', …)       // P002 amb l’id de FAM01 → 404
it('en treure l’accés, la sessió oberta rep 401', …)
it('després de restablir la demo, un familiar afegit ha de tornar a entrar', …)
it('el familiar no pot obrir /pacient/familia ni cridar la seva API', …) // 403
it('si perd el permís amb la pantalla oberta, el botó desapareix i un 403 es llegeix clar', …)
it('l’historial diu qui ha entrat, confirmat i canviat permisos', …)
```

- [x] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** `npm test` pasa.
- [x] **Step 5:** commit `Add relatives with permissions controlled by the participant`.

---

## Fase 6. Repaso

### Task 13: Accesibilidad, documentación y ensayo

**Files:** Modify `REQUISITOS.md`, `CONTRATO-CAMBIOS.md`, y lo que salga del repaso. Create `README.md` en `web/` con cómo arrancar la demo, la red y el plan B.

- [x] **Step 1:** revisar cada pantalla del portal a 360×640, 390×844 y 1280×800, con letra al 200 % y solo con teclado. Medir contraste y altura de botones. Corregir lo que no cumpla el apartado 8 del diseño.
- [ ] **Step 2:** recorrer los 14 requisitos de la parte A en el móvil real y apuntar en `REQUISITOS.md` estado, pantalla y fichero. Actualizar también los comunes según el apartado 9 del diseño, los que cambian en la parte B (2.18, 2.25, M+6), los escenarios y los totales.
- [x] **Step 3:** anotar en `CONTRATO-CAMBIOS.md` los endpoints y campos nuevos, incluidos `GET /api/changes` y `GET /api/messages/pending`.
- [ ] **Step 4:** ensayo completo en la red prevista: demo E10, aviso de E01, consulta con respuesta y permiso del familiar. Repetirlo con el plan B.
- [x] **Step 5:** `npm test`, `npm run lint`, `npx tsc -b` y `npm run build`, sin errores. Commit `Document participant app and review accessibility`.

## Si falta tiempo

Recortar en este orden, sin romper lo anterior: impresión y calendario (tarea 6) → material autorizado (tarea 10) → historial de familia (tarea 12). Las fases 1 a 3 no se recortan. La tarea 8b se puede dejar fuera sin afectar a las demás.
