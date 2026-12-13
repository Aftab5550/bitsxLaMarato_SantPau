# Modelo de datos · RutaVisita

Definición de entidades, relaciones y reglas de datos. Los nombres de campo son orientativos hasta analizar el dataset oficial; el adaptador de `ingest/` traduce el esquema real a este modelo. Desarrolla la sección 6 del PRD.

## 1. Principios

- **Reglas como datos:** prerrequisitos, incompatibilidades y ventanas se leen del dataset, no están escritas en el código.
- **Seudonimización:** nunca se guarda nombre, DNI ni CIP (SEC-03).
- **Minimización:** solo se guardan los campos necesarios para planificar (SEC-04).
- **Trazabilidad:** toda ejecución del motor y todo cambio quedan registrados.
- **Tiempo:** los instantes se guardan en UTC y se muestran en la zona horaria Europe/Madrid.

## 2. Diagrama de relaciones

```mermaid
erDiagram
  STUDY ||--o{ PARTICIPANT : incluye
  STUDY ||--o{ REQUIREMENT : define
  PARTICIPANT ||--o{ REQUIREMENT : necesita
  TESTTYPE ||--o{ REQUIREMENT : es
  TESTTYPE ||--o{ PRECEDENCE : participa
  TESTTYPE ||--o{ INCOMPATIBILITY : participa
  RESOURCE ||--o{ AVAILABILITY : tiene
  PARTICIPANT ||--o{ AVAILABILITY : tiene
  PARTICIPANT ||--o{ VISIT : realiza
  VISIT ||--o{ APPOINTMENT : agrupa
  RESOURCE ||--o{ APPOINTMENT : atiende
  TESTTYPE ||--o{ APPOINTMENT : es
  PLANRUN ||--o{ APPOINTMENT : genera
  DISRUPTION }o--|| PLANRUN : provoca
  PARTICIPANT ||--o{ MESSAGE : intercambia
  PARTICIPANT ||--o{ NOTICE : recibe
```

## 3. Entidades

### 3.1 Dominio de planificación

| Entidad | Campos principales | Notas |
| --- | --- | --- |
| `Study` | `id`, `name`, `protocol_version`, `status`, `rounds` | Agrupa participantes, requisitos y reglas; aísla datos entre estudios |
| `Participant` | `id` (seudónimo), `study_id`, `cohort`, `language`, `needs_companion`, `mobility_notes`, `travel_minutes` | Nunca nombre, DNI ni CIP |
| `TestType` | `id`, `name`, `duration_min`, `resource_type`, `prep` (ayuno, medicación), `fatigue_level` | `fatigue_level` limita la carga diaria |
| `Requirement` | `participant_id`, `test_type_id`, `window_start`, `window_end`, `priority` | Qué pruebas necesita cada participante y en qué ventana |
| `Precedence` | `before_test`, `after_test`, `min_gap`, `max_gap`, `unit` (horas o días) | Prerrequisitos |
| `Incompatibility` | `test_a`, `test_b`, `kind` (mismo_dia, gap_minimo, orden), `gap` | Incompatibilidades |
| `Resource` | `id`, `type` (sala, máquina, profesional), `capacity`, `active` | Una RM, dos neuropsicólogas, una sala de extracciones |
| `Availability` | `owner_type` (recurso o participante), `owner_id`, `start`, `end` | Franjas disponibles |
| `Appointment` | `id`, `participant_id`, `test_type_id`, `resource_id`, `start`, `end`, `visit_id`, `plan_version`, `status`, `locked` | `status`: planificada, confirmada, hecha, no presentada, cancelada; `locked` fija citas hechas o confirmadas |
| `Visit` | `id`, `participant_id`, `date`, `arrival`, `departure` | Agrupa las citas de un mismo día |
| `Disruption` | `id`, `type`, `target_id`, `start`, `end`, `reason`, `created_by`, `created_at` | Imprevistos: recurso, participante o prueba a repetir |
| `PlanRun` | `id`, `version`, `status`, `objective`, `kpis`, `duration_ms`, `seed` | Trazabilidad de cada ejecución del motor |

### 3.2 Comunicación con el paciente

| Entidad | Campos principales | Notas |
| --- | --- | --- |
| `Notice` | `id`, `participant_id`, `appointment_id`, `kind` (preparacion, cambio, recordatorio), `text_key`, `created_at`, `read_at` | Aviso generado por el plan; `text_key` apunta a textos en i18n, sin datos clínicos |
| `Message` | `id`, `participant_id`, `visit_id`, `direction` (hospital, paciente), `body`, `sent_at`, `read_at` | Mensajería bidireccional; solo texto sin datos clínicos detallados |
| `ChangeRequest` | `id`, `participant_id`, `appointment_id`, `kind` (confirmar, cambiar, cancelar), `status`, `created_at` | Petición del paciente; se convierte en `Disruption` al aceptarse |

### 3.3 Seguridad y administración

| Entidad | Campos principales | Notas |
| --- | --- | --- |
| `User` | `id`, `username`, `password_hash`, `role`, `study_ids`, `active` | Personal del hospital; contraseñas con Argon2id |
| `AccessToken` | `id`, `participant_id`, `code_hash`, `expires_at`, `used_at` | Acceso del participante por enlace o código de un solo uso |
| `AuditLog` | `who`, `when`, `action`, `entity`, `before`, `after` | Solo inserción; nadie puede editarla ni borrarla |

## 4. Reglas de integridad

1. Una cita no puede solaparse con otra del mismo recurso ni del mismo participante.
2. Una cita debe caer dentro de una franja de disponibilidad del recurso y del participante.
3. Una cita con `locked = true` no cambia de fecha, hora ni recurso en una replanificación.
4. Un `Appointment` solo referencia entidades del mismo `Study` que su participante.
5. Un `Visit` agrupa citas del mismo participante y de la misma fecha.
6. Los prerrequisitos no pueden formar ciclos; se validan al importar (RF-02).
7. Las claves de texto de `Notice` existen en los ficheros `ca.json` y `es.json`.

## 5. Clasificación de los datos

| Dato | Clasificación | Tratamiento |
| --- | --- | --- |
| `Participant.id` y datos de planificación | Seudonimizado, de salud (art. 9 RGPD) | Acceso por rol y estudio; auditoría de lecturas |
| `mobility_notes`, `needs_companion` | Salud en sentido amplio | Solo lo imprescindible para planificar; texto corto sin diagnóstico |
| `User` | Personal del hospital | Acceso solo del administrador |
| `AuditLog` | Registro técnico | Solo inserción; retención definida por el DPD |
| `Message` | Comunicación con participante | Sin datos clínicos detallados; auditoría de acceso |

## 6. Conservación y borrado

- Los datos de un estudio se conservan durante el plazo que fije el protocolo y el CEIm.
- Al cerrar el estudio se anonimiza o borra, salvo lo que la normativa obligue a conservar.
- Los datos sintéticos de `data/synthetic/` se regeneran con la semilla registrada en `PlanRun.seed`.

## 7. Importación del dataset

| Paso | Descripción | Req. |
| --- | --- | --- |
| Lectura | CSV o JSON con límite de tamaño | RF-01, SEC-07 |
| Adaptación | `ingest/` traduce columnas del dataset al modelo | RF-01 |
| Validación de campos | Obligatorios, tipos, rangos; error con fila y campo | RF-01 |
| Validación de reglas | Detección de ciclos de prerrequisitos y datos incoherentes | RF-02 |
| Recuento | Se muestra el recuento de cada entidad importada | RF-01 |
