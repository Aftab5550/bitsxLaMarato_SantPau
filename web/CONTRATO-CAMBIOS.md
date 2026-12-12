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
