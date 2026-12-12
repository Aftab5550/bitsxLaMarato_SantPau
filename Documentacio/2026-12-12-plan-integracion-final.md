# Integración en la rama `final`: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** una sola rama, `final`, donde la web profesional, la app del paciente y el motor funcionan juntos con los mismos datos, lista para pasar a `main`.

**Architecture:** el servidor Node que ya existe guarda el estado, las sesiones y los permisos, y atiende a las dos webs. El motor de Python se publica con FastAPI en `backend/app` y solo calcula y valida: recibe la agenda y devuelve alternativas. Si el motor no responde, la demo sigue con las alternativas preparadas de hoy.

**Tech Stack:** lo que ya hay: Node 24, React, Vitest, FastAPI, OR-Tools y pytest. Sin dependencias nuevas.

**Spec:** este documento y [el diseño de la app del paciente](2026-12-12-diseno-app-paciente.md).

## Punto de partida (comprobado el 12-12-2026)

| Pieza | Dónde | Estado |
|---|---|---|
| Web profesional y app del paciente | `app-pacient` (local, sin subir) | 298 pruebas pasan; tipos y lint, limpios |
| Motor | `origin/main` | 46 pruebas pasan. **No tiene API**: `backend/app` solo responde `/api/health` |
| Mejoras de la web (Laura) | `origin/mejoras-web` | Sale de `web`; no conoce la app del paciente ni las 478 citas |

**Hechos que condicionan el plan**

- `origin/main` se fusiona con `app-pacient` sin conflictos. `mejoras-web` choca en tres ficheros: `permissions.ts`, `agenda-screen.tsx` y `ca.ts`.
- **Hay un choque que git no avisa.** `agenda-extra.json` (Laura) añade 19 citas inventadas. 16 son pruebas que ya están en la agenda del motor, así que saldrían dos veces. No ocupan ningún recurso que ya esté en uso, ni contando el margen de 10 minutos: se pueden conservar si pasan a otros pacientes.
- `.venv` está en git: 8.678 ficheros de un entorno que no sirve en Windows.
- El motor da por válida la agenda de la web (478 citas) y recalcula sobre ella en 0,1–0,2 s por opción si solo se mueven las pruebas afectadas.
- `reschedule_after_incident` devuelve la misma opción en sus tres perfiles para E01. Por eso no se usa directamente: la tarea 3 dice cómo conseguir opciones distintas.

## Qué pasa con cada rama

| Rama | Qué tiene | Qué se hace con ella | ¿Cambia? |
|---|---|---|---|
| `web` | Primera versión de la web profesional | Nada: ya está entera dentro de `app-pacient` | No |
| `app-pacient` | `web` + app del paciente + servidor compartido | Es la base: `final` sale de aquí | Solo el commit de los documentos |
| `feat/engine` | El motor | Nada: ya está fusionada en `main` | No |
| `main` | El motor, sin ninguna web | Se copia su contenido a `final`. Al acabar recibe todo con un PR | Solo al final |
| `mejoras-web` | `web` + pantallas de Laura, sin la app del paciente | Se fusiona en `final` | No |
| `final` | Nueva | Aquí se junta, se conecta y se prueba | Sí |

Fusionar una rama en `final` no modifica la rama de origen. No se borra ninguna hasta después de la entrega: sirven de copia de seguridad.

## Por qué esta arquitectura

| Opción | A favor | En contra |
|---|---|---|
| **Node guarda el estado y el motor calcula (elegida)** | Reutiliza todo lo probado. El motor decide de verdad, en directo | Dos programas en marcha; los datos viven en memoria |
| Reescribir toda la API en FastAPI | Una sola tecnología en el servidor | Unos 59 endpoints y 2.000 líneas de reglas ya probadas, desde cero. Es lo razonable después de la hackathon |
| Dejar el motor aparte | Sin riesgo | Las alternativas seguirían preparadas de antemano |

## Global Constraints

- `final` sale de `app-pacient`. Nadie trabaja directamente en `main`. `final` pasa a `main` con un PR al acabar, no antes.
- Los contratos `contract.ts` y `portal-contract.ts` no cambian, salvo lo que diga una tarea.
- Nada se confirma solo: el motor propone y coordinación decide (R10).
- Todo lo que se enseña como válido ha pasado por `validate_schedule`.
- `npm run dev` y las pruebas de la web funcionan sin Python.
- El motor solo escucha en `127.0.0.1`. El móvil nunca habla con él.
- Solo datos sintéticos. Decidido por el equipo: se mantienen los nombres inventados de pacientes y profesionales, siempre junto al código (`P001 · Maria Puig`), con el aviso «Noms i dades ficticis». Los nombres son solo de presentación: no viajan al motor ni al registro de cambios, que usan el código. La app del paciente sigue con el código.
- La web tiene que parecer en uso: pacientes en todas las fases, agenda del día con actividad e histórico. Esos datos de ejemplo no pueden contradecir la agenda.
- Interfaz en catalán. El motor da sus mensajes en castellano: no se enseñan tal cual.
- Antes de cada commit: en `web/`, `npm test`, `npm run lint` y `npx tsc -b`; si se toca `backend/`, también `pytest`. Commits sin atribución ni coautores y solo con los ficheros de la tarea.

## Review Focus

1. **Motor apagado o lento:** el imprevisto no se queda en «calculant». Antes de 15 s salen las alternativas preparadas que aún quepan, o ninguna, con las acciones manuales. → Tarea 4
2. **La agenda cambia mientras el motor calcula:** el resultado viejo se descarta y se vuelve a calcular. → Tarea 4
3. **P001 pide un cambio con la avería de la RM aún abierta:** hay alternativas igualmente. Hecho sin cuidado, el motor responde que no hay solución. → Tarea 3
4. **Cálculo posterior a una visita anulada:** las pruebas sin cita no bloquean los demás cálculos. → Tarea 3
5. **Dos peticiones a la vez:** cada una recibe sus alternativas. Al aprobar una, la otra caduca y se puede recalcular. → Tarea 4

---

## Fase 1. Juntar el código

### Task 1: Crear `final` con el motor y limpiar

**Files:** Modify `.gitignore`, `README.md`. Delete del índice: `.venv/`, `**/__pycache__/`, `Documentacio/~$SantPau_bitsxLaMarato_Xerrada.pptx`.

- [ ] **Step 1:** `git fetch origin`. Si `main` o `mejoras-web` tienen commits nuevos, revisar el punto de partida antes de seguir.
- [ ] **Step 2:** commit en `app-pacient` de los documentos de diseño y de plan que aún no están en git, por su ruta. Preguntar a Víctor por `inici-front/` y el PDF del checklist; no incluirlos sin su respuesta.
- [ ] **Step 3:** `git switch -c final` y `git merge origin/main`. Esperado: sin conflictos.
- [ ] **Step 4:** quitar `.venv` y `__pycache__` de git con `git rm -r --cached`, y el fichero `~$…pptx`. En `.gitignore`: `.venv/`, `__pycache__/`, `~$*`. La carpeta `.venv` local no se borra.
- [ ] **Step 5:** crear `backend/.venv`, instalar `backend/requirements.txt` y ejecutar `pytest` desde la raíz. Esperado: 46 pasan. En `web/`: 298 pasan.
- [ ] **Step 6:** commit `Remove virtual environment and temporary files from git`.

### Task 2: Fusionar las mejoras de Laura

**Files:** los tres con conflicto; `web/src/mocks/state.ts`, `web/src/mocks/data/{agenda-extra,studies,participants}.json`, `web/src/lib/patients.ts`, `web/src/features/doctors/doctors-screen.tsx`, `web/src/features/incidents/incident-history.tsx`, y las pruebas que cambien.

**Decisiones**

- **Conflictos de git:** en `permissions.ts` y `ca.ts` se quedan las dos partes, menos el texto `onlyP001`, que ya no es cierto. En `agenda-screen.tsx`, los cambios de Laura sobre la versión de `app-pacient`, que decide la demo con `IS_DEMO` y no con `API_MODE`. Buscar otros usos nuevos de `API_MODE` con ese fin y cambiarlos igual.
- **Nombres:** se quedan `patients.ts` y los nombres de los profesionales tal como los puso Laura.
- **Pacientes en fases distintas:** P001–P010 son los del reto y todos empiezan el 1 de febrero; su agenda es la del motor. Las fases avanzadas pasan a **seis pacientes nuevos, P011–P016**, de un estudio de ejemplo que ya está en marcha: `NEURO-RUTA-01`, con el mismo protocolo, `status: 'active'` y `example: true`.

| Antes | Ahora | Fase |
|---|---|---|
| P007 | P011 | Basal |
| P005 | P012 | Setmana 4 |
| P009 | P013 | Setmana 8 |
| P006 | P014 | Setmana 12 |
| P008 | P015 | Setmana 20 |
| P010 | P016 | Setmana 24 |

  - Reciben seis nombres inventados nuevos. P001–P010 conservan los suyos.
  - Las 19 citas de `agenda-extra.json` pasan a ellos, con el mismo día, hora y recursos. Hay pruebas repetidas dentro de una misma visita (la A10 de P007 y de P010, y la A03 de P006) y alguna A10 antes de la A09: se corrigen quitando la que sobra.
  - Sus fichas tienen las visitas anteriores cerradas. `DEMO_STAGE` y `PATIENT_STAGE` desaparecen: la fase sale de `progress`, como en los demás.
  - No tienen cuenta en la app del paciente.
- **Metges:** el tablero se queda. Las tarjetas y notas que hablaban de una fase avanzada pasan al paciente nuevo correspondiente; P005–P010 siguen asignados, sin esas notas.
- **Histórico de imprevistos:** se quedan las entradas de enero, asignadas a P011–P016 (en enero los otros aún no habían empezado), seguidas de los imprevistos reales.
- **Centre de control:** se queda el de Laura. La petición del paciente se ve en el contador de imprevistos y en la campana.

- [ ] **Step 1:** `git merge origin/mejoras-web` y resolver según lo anterior.
- [ ] **Step 2: Pruebas nuevas**

```ts
it('cap prova surt dues vegades a l’agenda', …)         // participant + visita + prova, únic a tota l'agenda
it('tots els pacients tenen nom i surt amb el codi', …)  // P001 a P016, a /participants, a la fitxa i a /metges
it('el registre de canvis i les peticions al motor només porten codis', …)
it('hi ha pacients en sis fases i cap recurs amb dues cites alhora', …) // amb els 10 minuts de marge
it('la fase de cada participant surt de la seva agenda', …) // P007 és a Selecció i P011 a Basal
it('coordinació veu a l’històric un imprevist que acaba de tancar', …)
```

- [ ] **Step 3:** ejecutar todas las pruebas. Las que fallen porque la pantalla ha cambiado a propósito se actualizan; las que fallen por otra cosa son un error de la fusión y se arregla el código. Apuntar en el mensaje final cuáles se han cambiado y por qué.
- [ ] **Step 4:** abrir en el navegador todas las pantallas con los cuatro perfiles y la app del paciente. Sin errores en consola.
- [ ] **Step 5:** terminar la fusión con el commit `Merge mejoras-web into final`. Con el permiso de Víctor, subir `final` para que el equipo trabaje sobre ella.

---

## Fase 2. Conectar el motor

### Task 3: API de cálculo en `backend/app`

**Files:** Modify `backend/app/main.py`, `backend/app/schemas.py`. Create `backend/app/planner.py`, `backend/tests/test_planner_api.py`.

**Interfaces — Produces:**

```python
# planner.py: funciones puras sobre backend/engine, sin guardar nada
def replan(request: ReplanRequest) -> ReplanResponse
def validate(request: ValidateRequest) -> ValidateResponse
```

```ts
// POST /engine/replan
{ now: string
  appointments: { participant_id, visit_id, activity_id, start, end, resource_ids, status }[]   // sin las anuladas
  blocks: { resource_id, start, end }[]                       // todas las franjas cerradas
  move: { participant_id, visit_id, activity_id }[]           // lo único que se puede mover
  avoid_days: string[]                                        // el día que el paciente no puede
  weekdays: number[]; part: 'early' | 'late' | 'any'          // preferencias; vacío = cualquiera
  limit: number }                                             // 3
→ { status: 'ok' | 'infeasible'
    options: { changes: { participant_id, visit_id, activity_id, start, end, resource_ids }[], checks: { rule, ok }[] }[]
    reasons: { rules: string[]; participant_id: string | null; visit_id: string | null }[] }

// POST /engine/validate
{ now, appointments, blocks } → { valid: boolean; violations: { rule, participant_id, resource_id, task }[] }
```

**Cómo se calcula** (probado con la agenda de la web)

1. Se carga `data/neuro_ruta_02` una vez y se copia en cada cálculo. Solo planifica a P001–P010. Las citas de los pacientes de ejemplo (P011–P016) entran como ocupadas con `apply_external_bookings`: el motor no las mueve ni da sus huecos a otros. Si un imprevisto las afecta, se mueven a mano. La agenda recibida se confirma con `commit_schedule`. El `D0` de cada participante es el día de su `B:A09`.
2. `solve_schedule(..., 'balanced', participant_ids=los de move, completed_appointments=todas sus demás citas, forbidden_slots=…)`. Así solo se mueve lo que está en `move`.
3. `forbidden_slots` va por `task_id` (`P001:W4:A02`), no por recurso. Ahí van `avoid_days`, los días que no encajan con `weekdays` y las horas que no encajan con `part` (antes o después de las 11:00).
4. **Opciones distintas:** tras cada opción, se prohíben a cada prueba el día que acaba de recibir y se vuelve a calcular, hasta `limit` o hasta que no haya más.
5. **Franjas cerradas:** se bloquea el recurso con `_block_resource_window`, menos lo que ocupan las citas que no se mueven, con su margen de 10 minutos. Sin ese recorte, una avería abierta hace inviable cualquier otra petición.
6. Si moviendo solo `move` no hay ninguna opción, se prueba otra vez soltando las demás citas futuras de esos mismos participantes. Nunca las de otros.
7. A un participante con pruebas sin cita se le saca del cálculo y sus citas entran como ocupadas con `apply_external_bookings`. Si es él quien pide el cambio, se comprueba solo lo que tiene cita.
8. Cada opción pasa por `validate_schedule` con la agenda de todos. Si no es válida, no se devuelve.

- [ ] **Step 1: Pruebas que fallan** (con `web/src/mocks/data/agenda.json` como agenda)

```python
def test_agenda_de_la_web_es_valida(): ...            # valid True: 478 citas de P001-P010 y las de ejemplo como ocupadas
def test_e01_da_dos_opciones_distintas(): ...         # RM01 cerrada el 2-feb 09:00-13:00; mueve P001, P003 y P004; nadie más cambia
def test_p001_semana_4_da_tres_dias_distintos(): ...  # evita el 11-mar; todas entre el 12 y el 19 de marzo
def test_solo_martes_da_solo_el_16_de_marzo(): ...
def test_peticion_con_la_averia_abierta_tiene_opciones(): ...
def test_p003_martes_y_viernes_es_inviable_con_motivo(): ...  # E05: visita B
def test_despues_de_anular_una_visita_se_sigue_calculando(): ...
def test_cada_opcion_pasa_el_validador_y_responde_en_menos_de_5_s(): ...
def test_datos_incompletos_responde_422(): ...
```

- [ ] **Step 2:** `pytest backend/tests/test_planner_api.py` → FAIL. **Step 3:** implementar. E05 necesita además la disponibilidad nueva del participante: campo opcional `availability: { participant_id, weekdays, from, to }`.
- [ ] **Step 4:** todas las pruebas de `backend/` pasan.
- [ ] **Step 5:** commit `Add planning API on top of the scheduling engine`.

### Task 4: Alternativas calculadas en directo

**Files:** Create `web/server/planner.ts`, `web/server/planner.test.ts`, `web/src/mocks/alternatives.ts`, `web/src/mocks/alternatives.test.ts`. Modify `web/src/mocks/state.ts`, `web/src/mocks/portal.ts`, `web/server/demo.ts`.

**Interfaces — Consumes:** `POST /engine/replan`. **Produces:**

```ts
export interface Planner { replan(request: ReplanRequest): Promise<ReplanResponse> } // rechaza si no hay motor o pasan 15 s
createMockApi({ …, planner?: Planner })                                             // sin planner, todo como hoy
export function toAlternative(option: ReplanOption, appointments: readonly Appointment[], now: ISODateTime): Alternative
```

- `toAlternative` calcula las métricas del contrato y el texto en catalán. Entre las opciones, `earliest` es la que acaba antes; `fewer_changes`, la que mueve a menos gente de día; `more_notice`, la que avisa con más tiempo. Cada opción tiene una prioridad distinta.
- Con motor, calculan: las peticiones de cambio de cualquier visita (no solo la del 11 de marzo), «Recalcular», y cerrar una franja con citas (`createBlock`).
- Mientras calcula, `status: 'calculating'`. Al terminar, se guarda el resultado y se llama a `touch()` para que las dos webs se actualicen.
- El resultado solo se guarda si el imprevisto sigue abierto y `agenda_version` no ha cambiado desde que empezó. Si ha cambiado, se calcula otra vez.
- **E01:** sus tres alternativas preparadas se quedan al arrancar, para que la demo empiece sin esperas. «Recalcular» usa el motor.
- **Sin opciones:** `no_solution` con la causa si el motor la da; para una petición del paciente, `pending_decision` con las acciones manuales, como ahora.
- **Si el motor falla:** se usan las preparadas (`finishCalculation` actual) y queda escrito en la consola del servidor. La web no enseña un error técnico.

- [ ] **Step 1: Pruebas que fallan** (con un `Planner` de mentira)

```ts
it('la petició passa per «calculant» i acaba amb les opcions del motor', …)
it('si el motor falla, surten les alternatives preparades', …)
it('si l’agenda canvia mentre calcula, descarta el resultat i torna a calcular', …)
it('si coordinació rebutja mentre calcula, el resultat no la reobre', …)
it('dues peticions alhora reben cadascuna les seves opcions', …)
it('tancar una franja de NEU01 amb cites dona alternatives', …)
it('aprovar una opció del motor mou les cites i avisa el participant', …)
it('les prioritats de les opcions són diferents i les mètriques quadren', …)
```

- [ ] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** todas las pruebas pasan, también sin Python.
- [ ] **Step 5:** commit `Calculate alternatives live with the scheduling engine`.

### Task 5: Arrancar todo con una orden

**Files:** Modify `web/server/demo.ts`, `web/README.md`, `README.md`. Create `web/server/engine-process.ts`.

- `npm run demo` arranca también el motor: `backend/.venv/Scripts/python` (o `bin/python`) con `uvicorn app.main:app --host 127.0.0.1 --port 8001`, en `backend/`. Si ya hay un motor en `ENGINE_URL`, usa ese. Al cerrar la demo, cierra solo el motor que ha arrancado ella.
- Escribe una línea clara: `Motor: en marxa` o `Motor: no disponible, es faran servir les alternatives preparades`, con la orden para instalarlo.

- [ ] **Step 1: Prueba que falla:** sin `.venv`, la demo arranca igual y avisa.
- [ ] **Step 2:** implementar. **Step 3:** con el motor: cerrar NEU01 desde Capacitat y ver alternativas calculadas. Matar el proceso del motor a mitad: la demo sigue.
- [ ] **Step 4:** los README explican instalación, arranque, red para el móvil y plan B, en un equipo limpio.
- [ ] **Step 5:** commit `Start the engine together with the demo`.

**Aquí ya está integrado. Lo siguiente mejora, pero se puede dejar fuera.**

---

## Fase 3. Mejorar si hay tiempo

### Task 6: Mover citas con las 12 reglas

**Files:** Modify `web/server/app.ts`, `web/server/planner.ts`, `web/src/mocks/state.ts`, `web/src/features/agenda/move-dialog.tsx`. Test `web/server/app.test.ts`.

- Al comprobar o mover una cita a mano, el servidor pregunta a `/engine/validate` con el cambio ya puesto y añade a las comprobaciones las reglas que fallan. Solo cuentan las infracciones nuevas respecto a la agenda actual. Sin motor, quedan las comprobaciones de hoy y la pantalla dice cuáles no se han podido hacer.

- [ ] **Step 1: Pruebas que fallan:** poner la A08 de P001 antes de tener el informe de la RM se rechaza (R04); un hueco válido se acepta; sin motor se mantiene el comportamiento actual.
- [ ] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** pasan. **Step 5:** commit `Validate manual moves against all protocol rules`.

### Task 7: Metges y registro de visitas, compartidos

**Files:** Modify `web/src/api/contract.ts`, `web/src/mocks/{state,routes}.ts`, `web/src/features/doctors/doctors-screen.tsx`, `web/src/features/participants/documents-and-visits.tsx`. Create `web/src/api/doctors.ts`.

- Hoy lo que se hace en esas pantallas vive en la pestaña: se pierde al recargar y no lo ve nadie más. Pasa al servidor: `GET /api/doctors`, `POST /api/doctors/:id/leave`, `DELETE` del mismo, `PUT /api/doctors/assignments`, y `GET` y `PUT /api/participants/:id/registrations`.
- Dar de baja a un profesional cierra sus franjas de esos días con `createBlock`, y así el motor propone alternativas.

- [ ] **Step 1: Pruebas que fallan:** una baja se ve desde otro navegador; la baja de NEU01 abre un imprevisto con sus citas; un rol sin permiso recibe 403.
- [ ] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** pasan. **Step 5:** commit `Share doctors and visit records between devices`.

---

## Fase 4. Cerrar

### Task 8: Comprobación final y paso a `main`

**Files:** Modify `web/REQUISITOS.md`, `web/CONTRATO-CAMBIOS.md`, `README.md`.

- [ ] **Step 1:** en una carpeta nueva, `git clone`, seguir el README al pie de la letra y arrancar. Es la prueba de que funciona en el ordenador de otra persona.
- [ ] **Step 2:** recorrido completo con `npm run demo`: petición de P001 y aprobación (E10); avería de la RM y recalcular (E01); baja de un neurólogo; P003 sin solución (E05); consulta y respuesta; permiso del familiar; restablecer los datos.
- [ ] **Step 3:** repetir la petición con el motor apagado.
- [ ] **Step 4:** actualizar `REQUISITOS.md`: lo que estaba en «Motor» y ahora calcula de verdad, y lo que sigue parcial. Corregir la frase que dice que las alternativas están preparadas.
- [ ] **Step 5:** todas las pruebas, tipos, lint y `npm run build`. Commit `Document the integrated demo`.
- [ ] **Step 6:** traer lo nuevo de `origin/main` a `final`, repetir las pruebas y, **con el permiso de Víctor**, abrir el PR de `final` a `main`. Sin cambios en `final` después de probarla, salvo errores graves.

## Reparto posible

| Quién | Qué | Cuándo |
|---|---|---|
| Víctor | Tareas 1 y 2 | Ya. Los demás no tocan `web/` hasta que suba `final` |
| Aftab o Marta | Tarea 3, solo en `backend/` | A la vez que la 2 |
| Víctor | Tareas 4 y 5 | Cuando estén la 2 y la 3 |
| Laura | Tarea 7 | Desde `final`, después de la 2 |
| Todos | Tarea 8 | Al final |

Cada uno trabaja en una rama que sale de `final` y vuelve a `final`. Si lo hace una sola persona, el orden es el de las tareas.

## Si falta tiempo

Las tareas 1, 2 y 8 son obligatorias. Con la 3, la 4 y la 5 el motor calcula en directo, que es lo que más valor añade. Se recorta primero la 7 y después la 6.

## Límites que hay que contar

- Los datos viven en memoria: al parar el servidor se pierden los cambios.
- Los nombres son inventados y P011–P016 son pacientes de ejemplo, añadidos para enseñar todas las fases. En real, la web usaría solo el código.
- La entrada es de demostración, sin HTTPS.
- La capacidad que enseña la web sigue saliendo de los datos de ejemplo, no del radar del motor.
