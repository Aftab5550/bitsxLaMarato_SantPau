# API · RutaVisita

Contrato de la API FastAPI entre las aplicaciones (aplicación del hospital y portal del paciente) y el motor de planificación. La documentación interactiva se genera automáticamente en `/docs` (OpenAPI), que es el contrato definitivo; este documento resume la intención.

## 1. Convenciones

- **Base:** `/api/v1`, salvo el motor, que se expone en `/engine`.
- **Formato:** JSON; fechas en ISO 8601 con zona horaria; identificadores seudónimos.
- **Autenticación:** `Authorization: Bearer <JWT>`; vida corta con refresh (SEC-01).
- **Autorización:** rol y estudio comprobados en cada endpoint (SEC-02).
- **Idioma:** parámetro `lang=ca|es` en los endpoints que devuelven texto para el paciente.
- **Errores:** respuesta con `code`, `message` y, en validaciones, `field` y `row`.
- **Límites:** rate limiting en login y planificación (SEC-08); tamaño máximo en importaciones (SEC-07).

| Código | Significado |
| --- | --- |
| 200 / 201 | Correcto / creado |
| 400 | Petición mal formada o regla de dominio incumplida |
| 401 | Sin autenticar o token caducado |
| 403 | Rol o estudio sin permiso |
| 404 | No existe o no es visible para ese rol |
| 409 | Conflicto (por ejemplo, cita bloqueada) |
| 422 | Validación de datos (campo y fila) |
| 429 | Demasiadas peticiones |

## 2. Autenticación

| Método y ruta | Descripción | Rol |
| --- | --- | --- |
| `POST /auth/login` | Usuario y contraseña; devuelve acceso y refresh | Personal |
| `POST /auth/refresh` | Renueva el acceso | Personal |
| `POST /auth/logout` | Invalida el refresh | Personal |
| `POST /patient/access` | Canjea un código o enlace de un solo uso | Participante |

## 3. Motor de planificación

| Método y ruta | Descripción | Req. |
| --- | --- | --- |
| `POST /engine/validate` | Valida un plan frente a las 12 reglas duras (R01 a R12) y devuelve violaciones y diagnóstico de inviabilidades | RNF-02, RF-08 |
| `POST /engine/replan` | Replanifica tras un imprevisto con mínima perturbación y devuelve hasta 3 alternativas comparables con su diff | RF-10, RF-31 |

### Ejemplo: `POST /engine/replan`

Petición:

```json
{
  "plan_id": "plan-001",
  "disruption": { "type": "resource_blocked", "target_id": "RM-1", "start": "2026-12-15T08:00:00+01:00", "end": "2026-12-15T20:00:00+01:00", "reason": "avería" },
  "max_alternatives": 3,
  "seed": 42
}
```

Respuesta:

```json
{
  "alternatives": [
    {
      "id": "alt-1",
      "status": "optimal",
      "moved_appointments": 2,
      "kpis": { "visits_total": 41, "avg_wait_min": 18, "saturation": { "RM": 0.82, "PET": 0.74 } },
      "diff": [ { "appointment_id": "a-17", "from": "2026-12-15T09:00:00+01:00", "to": "2026-12-16T09:00:00+01:00" } ],
      "validation": { "violations": 0 }
    }
  ],
  "duration_ms": 640
}
```

Cada alternativa pasa siempre por el validador antes de ofrecerse. Una alternativa no se aplica hasta que la coordinadora la elige.

## 4. Datos del estudio

| Método y ruta | Descripción | Rol | Req. |
| --- | --- | --- | --- |
| `POST /datasets` | Importa y valida un dataset | Coordinadora | RF-01, RF-02 |
| `GET /studies` / `POST /studies` | Lista y crea estudios | Coordinadora | RF-28 |
| `GET /studies/{id}` | Detalle del estudio y su protocolo | Coordinadora, investigador | RF-28 |
| `GET /resources` / `POST /resources` | Lista y crea recursos | Coordinadora | RF-29 |
| `PATCH /resources/{id}` | Edita capacidad, horario o estado | Coordinadora | RF-29 |
| `POST /resources/{id}/blocks` | Bloquea el recurso en una franja | Coordinadora | RF-29, RF-09 |

## 5. Planes y agenda

| Método y ruta | Descripción | Rol | Req. |
| --- | --- | --- | --- |
| `POST /plans` | Lanza una planificación | Coordinadora | RF-03 |
| `GET /plans/{id}` | Citas, KPIs y estado del plan | Coordinadora, investigador | RF-03, RF-12 |
| `GET /plans/{id}/kpis` | KPIs y radar de saturación | Coordinadora, investigador | RF-12 |
| `POST /disruptions` | Registra un imprevisto | Coordinadora | RF-09 |
| `POST /plans/{id}/replan` | Replanifica y devuelve el diff | Coordinadora | RF-10, RF-31 |
| `POST /plans/{id}/alternatives/{alt}/apply` | Aplica la alternativa elegida | Coordinadora | RF-31 |
| `GET /appointments` | Agenda con filtros por participante, recurso, estudio y día | Coordinadora | RF-11, RF-30 |
| `PATCH /appointments/{id}` | Cambia el estado o edita la cita (validada) | Coordinadora, profesional (solo estado) | RF-30, RF-17 |
| `GET /appointments/{id}/explain` | Reglas que condicionan la cita | Coordinadora | RF-14 |
| `GET /resources/{id}/agenda` | Agenda del recurso | Profesional | CU-H4 |

## 6. Portal del paciente

| Método y ruta | Descripción | Req. |
| --- | --- | --- |
| `GET /patient/itinerary?lang=ca` | Itinerario con fecha, orden de pruebas, duración y preparación | RF-13 |
| `GET /patient/notices` | Avisos de preparación y cambios | RF-24 |
| `POST /patient/change-requests` | Confirmar, pedir cambio o cancelar una visita | RF-26 |
| `GET /patient/messages` / `POST /patient/messages` | Mensajería con el equipo | RF-25 |

El participante solo accede a sus propios datos; cualquier otro identificador devuelve 404.

## 7. Comunicación hospital y paciente

| Método y ruta | Descripción | Rol | Req. |
| --- | --- | --- | --- |
| `GET /messages` | Bandeja de mensajes del estudio | Coordinadora | RF-25 |
| `POST /messages` | Envía un mensaje a un participante | Coordinadora | RF-25 |
| `GET /change-requests` | Peticiones pendientes de pacientes | Coordinadora | RF-26 |
| `POST /change-requests/{id}/resolve` | Acepta o rechaza; al aceptar crea el imprevisto | Coordinadora | RF-26, RF-09 |

## 8. Administración y auditoría

| Método y ruta | Descripción | Rol |
| --- | --- | --- |
| `GET /users` / `POST /users` | Gestión de usuarios y roles | Administrador |
| `GET /audit` | Consulta del registro de auditoría | Administrador (sin datos clínicos), coordinadora (su estudio) |

## 9. Exportación

| Método y ruta | Descripción | Req. |
| --- | --- | --- |
| `GET /plans/{id}/export?format=csv\|ics` | Exporta el plan con seudónimos; queda en la auditoría | RF-18, SEC-09 |

## 10. Matriz de acceso resumida

| Grupo de endpoints | Coord. | Profesional | Investigador | Participante | Admin |
| --- | --- | --- | --- | --- | --- |
| `/engine/*` | Sí | No | No | No | No |
| Estudios y recursos | Sí | No | Lectura | No | No |
| Planes y KPIs | Sí | No | Lectura | No | No |
| Agenda y citas | Sí | Su recurso | Lectura | No | No |
| Portal del paciente | No | No | No | Solo lo suyo | No |
| Usuarios y auditoría | Auditoría de su estudio | No | No | No | Sí |

Cada celda "No" tiene un test automático de autorización (ver `testing.md`).
