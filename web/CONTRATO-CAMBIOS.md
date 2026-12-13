# Cambios en el contrato de la API

La copia viva es `src/api/contract.ts`. Aquí se apunta lo que cambia respecto a la propuesta inicial, para acordarlo con backend (Marta) y motor (Aftab).

## Fase 2: imprevistos

| Cambio | Para qué |
|---|---|
| `IncidentSummary.reminder: { by, at } \| null` | Saber si ya se ha enviado el recordatorio (E08) y no repetirlo |
| `Incident.taken_actions: TakenAction[]` | Mostrar qué acción sugerida ha empezado alguien, quién y cuándo |
| `POST /api/incidents/:id/actions` con `{ kind, note }` | Registrar una acción sugerida ("Contactar amb P003", "Derivar el cas", "Buscar un intercanvi"). Antes no había ningún endpoint para esos botones |

La acción solo deja constancia: no cambia la agenda, no cierra el imprevisto y no contacta con nadie. Responde 422 si no está en `suggested_actions` o si `applicable` es `false`.

## Por decidir

- **`AuditEntry.validation`.** Al aprobar o rechazar, la API simulada pasa de `pending` a `approved` o `rejected` las entradas de ese imprevisto. Si el registro es de solo inserción estricta, el backend tendría que calcular ese estado al leer.
- **Quién marca "Revisat".** La web solo se lo permite a coordinación.

## Fase 3: agenda

| Cambio | Para qué |
|---|---|
| `Appointment.needed_by: { activity_id, start } \| null`, solo en `GET /api/agenda` | Enseñar "Cal abans de" en el panel de la cita. Sale de las reglas (R04, R05) y la web no las calcula |
| `POST /api/appointments/create` y `POST /api/appointments/cancel` con `{ appointment_id, reason }` | Crear una cita en un hueco libre y anular una existente. Crear pasa por el validador del motor, como mover |

**Por decidir: qué ve cada rol en la agenda.** La API simulada devuelve todas las citas y la web esconde las que no tocan: el responsable ve los recursos de sus grupos y el profesional, solo el suyo. En la API real, ese filtro debe hacerlo el backend.

## Fase 4: capacidad

| Cambio | Para qué |
|---|---|
| `CapacityRisk.incident_id: string \| null` | Los botones "Buscar un intercanvi" y "Proposar franja extra" se registran en el imprevisto, igual que desde Resoldre |
| `SectionAvailability.incident_id: string \| null` | Enviar el recordatorio de E08 desde la tabla de secciones |

La API simulada recalcula `total_slots` al cerrar una franja: suma, por cada tramo libre, cuántas pruebas enteras caben con su margen. Con los datos iniciales da los mismos totales que `capacity.json`.

## Por decidir

- **Reabrir o añadir franjas.** El contrato solo permite cerrarlas (`POST /api/availability/blocks`). Faltan el endpoint para quitar un bloqueo y el de publicar el calendario del mes siguiente.
- **Capacidad y estudios.** `CapacityWeek.used` no dice de qué estudio es cada prueba. Con dos estudios activos hará falta `study_id`.

## Fase 5: estudios

| Cambio | Para qué |
|---|---|
| `POST /api/studies/import/:import_id/draft` → `StudySummary` | El botón "Desar com a esborrany". Deja el estudio en `draft` |
| `GET /api/studies/:id/import` → `StudyImportPreview` | Retomar la revisión de un estudio en `to_review` o `draft`. Sin esto, un borrador no se podría continuar |

- Si `errors` no está vacío, activar y guardar responden 422. Un identificador que ya es de un estudio activo también sale en `errors`.
- `POST /api/studies/import` solo recibe el JSON, así que el nombre del fichero lo pone la web.
- **Formato del fichero.** El ejemplo está en `public/memo-pilot-01.json`: los campos de `Study` sin `status` ni `period`. La API simulada comprueba campos obligatorios, identificadores repetidos, ventanas y referencias. Falta acordarlo con backend.
- **Huecos compartidos.** En la demo solo están preparados para el estudio de ejemplo sin modificar. Con otro fichero, los equipos salen "Per confirmar" y no se propone fecha.
- **Por decidir: enmiendas.** Subir una versión nueva de un estudio activo no está soportado.

## Fase 6: ficha y mi día

| Cambio | Para qué |
|---|---|
| `POST /api/visit-forms/:id/adverse-events` con `{ text }` → `VisitForm` | "Afegir un esdeveniment". El identificador (AE03) lo pone la API |
| `AdverseEventEntry.previous_status` admite `null` | Evento nuevo, añadido en esta visita |
| `Appointment.needed_by` también en `GET /api/participants/:id` | Enseñar "Espera 3 informes" en la ficha |

- **Guardado.** `PUT /api/visit-forms/:id` solo cambia el `current_status` de los eventos que ya existen; no borra los que no vienen. Así, un guardado anterior no elimina un evento recién añadido.
- **Al validar**, los eventos pasan a `clinical_records` del participante. Los resueltos quedan `closed`.
- **`Appointment.validated`.** En una cita sin hacer es quien confirmó la hora; en una hecha, quien validó la prueba. La ficha solo lo enseña en las hechas. Convendría separarlo en dos campos.

## Por decidir

- **"Veure com el participant".** Sale en la captura de la ficha, pero ningún documento dice qué abre. El botón no está puesto.
- **Tareas.** La pestaña "Resultats i tasques" solo tiene informes: el contrato no tiene tareas.
- **Constantes y puntuaciones** (`vitals`, `scores`). Se pintan como texto libre hasta que el contrato diga unidades y rangos.

## Fase 7: portal del participante

Los tipos y endpoints de `/api/portal/*` están en `src/api/portal-contract.ts`. La API simulada que los cumple es `src/mocks/portal.ts`.

### Cambios en `contract.ts`

| Cambio | Para qué |
|---|---|
| `GET /api/changes` → `{ revision }`, sin sesión | Refrescar cuando el cambio viene de otro aparato. Sube con cada cambio y no baja nunca. La web pregunta cada 2 segundos. No da ningún dato |
| `Appointment.participant_confirmed: { by, at } \| null` | Saber si el participante ha dicho que vendrá. Al confirmar, la cita pasa a `confirmed`; si se deshace o se mueve, vuelve a `scheduled` |
| `Incident.calculated: { ms } \| null` | Lo que ha tardado el motor en calcular y validar. Sin valor, las alternativas son las preparadas |
| `AlternativeMetrics.extra_building_changes` y `peak_use: { resource, date, percent } \| null`, opcionales | Comparar desplazamientos y uso de recursos |
| `PortalNotice.tests` | Qué pruebas cambian cuando el resto de la visita se mantiene |
| `GET /api/participants` y `/api/participants/:id` | Un profesional solo recibe los pacientes con quien tiene citas por hacer. Con otro, 403 |
| `Study.participant_guide` | Cómo se explica cada prueba al participante. Es un dato del estudio, no código |
| `Incident.request: PortalRequest \| null` | Enseñar a coordinación lo que ha pedido el participante |
| `POST /api/incidents/:id/confirm-cancellation` con `{ reason }` | Anular las citas que el participante ha pedido anular. 422 si no lo ha pedido |
| `GET /api/participants/:id/messages` | Diario y consultas en la ficha, lo más nuevo primero |
| `POST /api/participants/:id/messages/:message_id/review` | Marcar una anotación como revisada |
| `POST /api/participants/:id/messages/:message_id/reply` con `{ text }` | Contestar una consulta |
| `GET /api/messages/pending` → `PendingMessages[]` | La campana: quién tiene mensajes pendientes, los graves primero |

Permisos nuevos: `messages:view` (coordinación, profesional y dirección) y `messages:answer` (coordinación y profesional). La responsable de sección no ve los mensajes.

### Endpoints del portal

| Endpoint | Notas |
|---|---|
| `POST /api/portal/login`, `POST /api/portal/logout`, `GET /api/portal/session` | El 401 no dice si ha fallado el código o la contraseña |
| `GET /api/portal/visits`, `GET /api/portal/visits/:date` | Una visita son todas las pruebas de un día. Sin recursos, reglas, resultados ni causas |
| `POST` y `DELETE /api/portal/visits/:date/confirm` | Confirmar o deshacerlo, para el día entero |
| `GET` y `POST /api/portal/requests` | Una petición abierta por visita como máximo (409). Abre un imprevisto |
| `GET /api/portal/notices`, `POST /api/portal/notices/:id/read` | Los leídos son de cada cuenta |
| `GET` y `POST /api/portal/diary`, `GET` y `POST /api/portal/questions` | Solo el participante. 403 para cualquier familiar |
| `GET /api/portal/faq`, `GET /api/portal/documents` | Solo lo que tiene `authorized` |
| `GET` y `POST /api/portal/relatives`, `PUT` y `DELETE /api/portal/relatives/:id` | Solo el participante. Se pide la relación, nunca el nombre |

### Reglas que el backend tiene que mantener

- **El participante sale siempre de la sesión.** Ningún endpoint del portal acepta un código de participante. Con el identificador de un familiar de otro, 404.
- **Los permisos se leen en cada petición**, no de la sesión guardada. Al quitar un permiso, 403; al quitar el acceso, 401.
- **Confirmar o pedir un cambio no sube `agenda_version`.** Si lo hiciera, caducarían las alternativas que coordinación está comparando.
- **Si una cita cambia**, `participant_confirmed` vuelve a `null`.
- **El texto del participante se guarda tal cual** y se pinta como texto, nunca como HTML. Máximo, 1.000 caracteres; la nota de una petición, 500.
- **El registro no copia** el texto, el tema ni la gravedad del diario: son datos de salud.
- **Contestar o revisar dos veces** da 409 `already_decided`.
- `manage_appointments` añade `view_agenda`.

## Por decidir

- **Identificación real.** La entrada es de demostración, con la misma contraseña para todos.
- **SMS y correo.** `PortalNotice.sms` solo dice si se enviaría. Falta decidir el proveedor y quién lo paga.
- **Qué mensajes ve cada profesional.** Ahora, los de todos los participantes. Convendría limitarlo a los suyos.
- **Quién valida los textos** y cómo se publica una versión nueva.
