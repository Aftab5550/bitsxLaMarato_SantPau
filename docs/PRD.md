# PRD · Planificador de visitas de investigación clínica (Sant Pau)

Dec 11, 2026 · NeuroMinds

## Resumen ejecutivo

Construiremos **RutaVisita** (nombre provisional), una herramienta web que genera para cada participante de un estudio de Alzheimer u otra enfermedad neurodegenerativa el calendario de pruebas con menos visitas y menos esperas posibles, respetando duraciones, prerrequisitos, incompatibilidades y disponibilidad. Cuando hay un imprevisto (una máquina que se avería, un participante que cancela), replanifica moviendo lo mínimo.

- **Reto:** "Planifica millor, investiga millor", propuesto por el Hospital de Sant Pau en bitsxLaMarató 2026 (FIB-UPC, 11 a 13 de diciembre). [Ficha del reto](https://www.fib.upc.edu/ca/la-marato#reptes)
- **Entrega:** proyecto en Devpost y demo en persona en la DemoFair del domingo a las 13:30. El hacking termina el domingo a las 12:00.
- **Núcleo técnico:** un solver de restricciones (Google OR-Tools CP-SAT) detrás de una API, con una interfaz para coordinadores y una vista sencilla para el participante.
- **Datos:** el dataset sintético que entrega la organización. No se usan datos reales de pacientes en el hackathon.
- **Motor de planificación:** motor exacto de (re)programación con CP-SAT, agnóstico al protocolo, más un validador independiente de reglas duras, integrados con la web profesional y el portal del paciente mediante la API FastAPI. Detalle en la sección 9.2.

### Cómo usar este PRD en el hackathon

Este documento es la especificación del equipo. Cada requisito tiene un identificador (RF-xx, RNF-xx, SEC-xx) y un criterio de aceptación que el equipo convierte en un test.

1. Copiar las secciones 4 a 9 a `specs/` en el repositorio, para que todo el equipo trabaje contra la misma referencia.
2. Repartir las tareas de la sección 9.1; cada persona cita en su commit los IDs de requisito que cubre.
3. Escribir el test de aceptación antes o a la vez que el código.
4. Dar un requisito por hecho solo cuando su test pasa.

## 1. Contexto y problema

Un participante de un estudio de Alzheimer puede necesitar en cada ronda del protocolo una evaluación neuropsicológica, análisis de sangre, resonancia magnética, PET y punción lumbar. Hoy estas citas se coordinan a mano entre agendas distintas, y el resultado son más desplazamientos, más esperas y más abandonos de los necesarios.

Cada prueba tiene cuatro tipos de restricción, según el enunciado:

| Restricción | Ejemplo típico (a confirmar con el dataset) |
| --- | --- |
| Duración | Neuropsicología 2 h, analítica 15 min |
| Prerrequisitos | Una analítica de coagulación reciente antes de la punción lumbar |
| Incompatibilidades | No hacer dos pruebas exigentes el mismo día, o reposo tras la punción |
| Disponibilidad | Huecos de la máquina, del profesional y del propio participante |

Los ejemplos son ilustrativos; las reglas reales salen del dataset sintético que se publica el viernes y el modelo debe leerlas de los datos, no tenerlas escritas en el código.

**Por qué importa:** los participantes suelen ser personas mayores, a menudo acompañadas por un cuidador. Cada visita extra cuesta un día de trabajo al acompañante y aumenta el riesgo de que abandone el estudio. Menos carga para el participante significa más retención y mejores datos de investigación.

**Lo que pide el reto:** agrupar pruebas en una misma visita, reducir esperas y desplazamientos, anticipar requisitos (ayuno, medicación, acompañante), mejorar la comunicación con el participante y adaptarse a imprevistos.

## 2. Propuesta de valor y usuarios

**Propuesta de valor en una frase:** el coordinador pulsa un botón y obtiene, en segundos, el plan con menos visitas que cumple todas las reglas del protocolo, y lo rehace en segundos cuando algo cambia.

| Usuario | Qué necesita | Qué gana con RutaVisita |
| --- | --- | --- |
| Coordinadora del estudio (usuario principal) | Cuadrar decenas de participantes con agendas de máquinas y personal | Plan automático, alertas de conflictos, replanificación en un clic |
| Participante y cuidador | Saber cuándo ir, cuánto dura y cómo prepararse | Menos visitas, itinerario claro del día, recordatorios de ayuno o medicación |
| Profesional de prueba (neuropsicóloga, radiología, enfermería) | Agenda estable y sin huecos muertos | Vista de su recurso con ocupación y cambios notificados |
| Investigador principal | Cumplir las ventanas del protocolo | Panel de cumplimiento y métricas de carga por participante |

**Diferenciales frente a una agenda tradicional:**

1. Optimiza globalmente (todos los participantes y recursos a la vez), no cita a cita.
2. Explica cada decisión: por qué una prueba está en ese día y qué regla impide moverla.
3. Replanifica con mínima perturbación: solo se mueve lo que es imprescindible.
4. Vista del participante en lenguaje claro, en catalán y castellano, accesible para personas mayores y para personas con daltonismo, y fácil de usar sin formación.

### 2.1 Casos de uso por aplicación

RutaVisita se compone de dos aplicaciones conectadas entre sí a través de la misma API y del mismo motor de planificación: el **portal del paciente** y la **aplicación del hospital**. Ambas siguen los criterios de usabilidad (RNF-11) y de accesibilidad para daltonismo (RNF-12).

**Portal del paciente (conectado con el hospital)**

| ID | Caso de uso | Resultado esperado |
| --- | --- | --- |
| CU-P1 | Consultar mi calendario de visitas | El participante o su cuidador ven las próximas visitas con fecha, hora de llegada, pruebas, duración y lugar |
| CU-P2 | Ver cómo prepararme | Para cada visita se muestran ayuno, medicación y acompañante necesarios, con aviso previo |
| CU-P3 | Recibir avisos de cambios | Si el hospital replanifica una cita, el paciente recibe el aviso con lo que cambia y por qué |
| CU-P4 | Confirmar, pedir cambio o cancelar una visita | La petición llega al hospital y queda registrada como imprevisto (RF-09) |
| CU-P5 | Indicar mis preferencias y disponibilidad | Se guardan como restricciones blandas o bloqueos de agenda (RF-15) |
| CU-P6 | Comunicarme con el equipo del estudio | El paciente envía y recibe mensajes del hospital desde el portal |

**Aplicación del hospital (acceso por roles)**

| ID | Caso de uso | Rol |
| --- | --- | --- |
| CU-H1 | Importar datos, generar y comparar planes | Coordinadora |
| CU-H2 | Registrar imprevistos y replanificar con mínima perturbación | Coordinadora |
| CU-H3 | Atender peticiones y mensajes de pacientes | Coordinadora |
| CU-H4 | Ver la agenda del propio recurso y marcar citas hechas o no hechas | Profesional de prueba |
| CU-H5 | Consultar KPIs y cumplimiento de ventanas del protocolo (solo lectura) | Investigador principal |
| CU-H6 | Gestionar usuarios y roles sin acceso a datos clínicos | Administrador |

**Comunicación con el paciente:** el hospital y el paciente se comunican por tres vías con trazabilidad completa (SEC-05): avisos automáticos generados por el plan (recordatorio de preparación, cambio de cita), mensajes bidireccionales dentro del portal e itinerario imprimible. El contenido de las comunicaciones usa lenguaje claro, en catalán o castellano según la preferencia del participante, y nunca incluye datos clínicos detallados (SEC-04).

### 2.2 Módulos de gestión de la aplicación del hospital

Visión genérica de cada módulo para esta versión inicial del documento. Cada uno se acompaña de su enfoque técnico, para que el equipo sepa cómo se construirá y la especificación detallada (secciones 4 a 8) quede alineada. Los módulos comparten el mismo modelo de datos (sección 6) y pasan siempre por la API y el validador.

| Módulo | Qué cubre (visión genérica) | Cómo se resuelve técnicamente |
| --- | --- | --- |
| Gestión de estudios clínicos | Alta y configuración de cada estudio: protocolo, pruebas requeridas, ventanas temporales, cohortes y participantes. Varios estudios pueden convivir y compartir recursos sin ver los datos de los demás | Entidades `Study` y `Requirement` (sección 6.1); las reglas del protocolo se cargan como datos y no como código (RNF-08); permisos por rol y por estudio en cada endpoint (SEC-02) |
| Gestión de recursos | Salas, máquinas (RM, PET) y profesionales: alta y baja, capacidad, horarios de disponibilidad, bloqueos por mantenimiento o ausencia y vista de ocupación | Entidades `Resource` y `Availability`; los bloqueos se registran como `Disruption` y entran al solver como intervalos fijos; el radar de saturación calcula la ocupación por recurso (RF-12) |
| Gestión de agenda | Agenda unificada por recurso, por participante y por estudio, con el estado de cada cita (planificada, confirmada, hecha, no presentada, cancelada) y conflictos señalados | Entidades `Appointment` y `Visit`; la agenda es una vista de lectura sobre el plan vigente; las citas hechas o confirmadas se marcan `locked` para que el solver no las mueva |
| Reagenda | Cambio de citas por imprevisto del hospital, petición del paciente o edición manual, moviendo lo mínimo y ofreciendo alternativas comparables | Replanificación con mínima perturbación (sección 6.3): pista del plan anterior (`AddHint`), penalización por cita movida, diff antes y después y hasta 3 alternativas; el validador independiente revisa cada propuesta antes de aplicarla |
| Comunicación con el paciente | Avisos, mensajes y confirmaciones entre hospital y portal del paciente | Cada cambio de plan genera un aviso asociado a la cita; los mensajes se guardan con trazabilidad; envíos externos (SMS, email) en la versión ampliada |
| Seguridad y trazabilidad | Roles, seudonimización y auditoría en todos los módulos | Sección 8: RBAC, JWT de vida corta, auditoría de solo inserción, datos seudónimos |

## 3. Alcance: MVP en 40 horas frente a versión ampliada

El MVP es lo mínimo que demuestra valor ante el jurado: cargar el dataset, generar el plan óptimo, verlo, provocar un imprevisto en directo y ver la replanificación con sus métricas. Todo lo demás es ampliación.

| Capacidad | MVP (domingo 12:00) | Ampliada (post-hackathon) |
| --- | --- | --- |
| Ingesta de datos | Importar el dataset sintético (CSV o JSON) con validación | Integración con HIS / agenda del hospital vía HL7 FHIR (`Appointment`, `Schedule`, `Slot`) |
| Planificación | Solver CP-SAT con restricciones duras y objetivo de mínimas visitas y esperas | Planificación multi-ronda (baseline, mes 6, mes 12), escenarios what-if, ajuste de pesos por estudio |
| Imprevistos | Bloquear un recurso o un día del participante y replanificar con mínima perturbación | Cancelaciones en tiempo real, lista de espera, sugerencias proactivas |
| Explicabilidad | Solo si sobra tiempo (RF-08 y RF-14 pasan a deseables) | Consultas de escenarios what-if guiadas sobre el solver ("¿puedo mover la PET de Joan al jueves?") |
| Vista coordinador | Calendario/Gantt por recurso y por participante + KPIs | Edición manual con arrastrar y soltar validada en vivo |
| Vista participante | Itinerario del día imprimible con preparación (ayuno, acompañante) | App o SMS/WhatsApp con recordatorios y confirmación |
| Seguridad | Login con dos roles, datos seudonimizados, registro de auditoría | SSO hospitalario, cifrado por campo, EIPD completa, despliegue on-premise |
| Idiomas | Catalán y castellano en la vista del participante | Inglés y lectura fácil |

**Fuera de alcance en el hackathon:** datos reales, integración con sistemas del hospital, notificaciones reales por SMS o email, y app móvil nativa.

**Plan B si el solver se complica:** una heurística voraz (ordenar pruebas por prerrequisitos y rellenar el primer hueco compatible que agrupe con la visita existente) detrás de la misma interfaz `Planner`, para tener siempre una demo funcional.

## 4. Requisitos funcionales

Prioridad: **M** = MVP obligatorio, **S** = deseable si sobra tiempo, **C** = ampliada. Cada criterio de aceptación se convierte en un test automático.

| ID | Prioridad | Requisito | Criterio de aceptación |
| --- | --- | --- | --- |
| RF-01 | M | Importar el dataset sintético (participantes, pruebas, duraciones, disponibilidades, prerrequisitos, incompatibilidades) | Con el dataset oficial, la importación termina sin errores y muestra el recuento de cada entidad; un fichero con una columna obligatoria vacía devuelve un error que indica fila y campo |
| RF-02 | M | Validar la coherencia de las reglas antes de planificar | Un ciclo de prerrequisitos (A antes que B y B antes que A) se detecta y se nombran las pruebas implicadas |
| RF-03 | M | Generar el plan para todos los participantes | Para el dataset oficial devuelve un plan en menos de 30 s; ninguna restricción dura queda violada (verificado por un validador independiente del solver) |
| RF-04 | M | Minimizar número de visitas por participante y tiempo de espera entre pruebas del mismo día | El plan reporta visitas totales y espera media; ambos son menores o iguales que los de la heurística base en el dataset oficial |
| RF-05 | M | Respetar prerrequisitos con separación mínima y máxima (p. ej. analítica entre 1 y 14 días antes) | Test con una regla de separación: el plan siempre la cumple |
| RF-06 | M | Respetar incompatibilidades (mismo día prohibido, separación mínima, orden obligatorio) | Test por cada tipo de incompatibilidad del dataset |
| RF-07 | M | Respetar disponibilidad de recursos (sala, máquina, profesional) y del participante | Ninguna cita cae fuera de un hueco disponible; ningún recurso tiene dos citas solapadas |
| RF-08 | S | Informar de lo que no se puede planificar y por qué | Si un participante no tiene solución, se lista la prueba y la restricción que lo impide en vez de fallar todo el plan |
| RF-09 | M | Registrar un imprevisto: recurso no disponible en una franja, participante que cancela un día, prueba que hay que repetir | El imprevisto queda guardado con fecha, autor y motivo |
| RF-10 | M | Replanificar tras un imprevisto con mínima perturbación | Solo cambian las citas afectadas o las que es imprescindible mover; la pantalla muestra el diff (antes y después) y el número de citas movidas |
| RF-11 | M | Vista coordinador: calendario por recurso y por participante | Se puede filtrar por participante, recurso y día; los conflictos se marcan en rojo |
| RF-12 | M | Panel de KPIs del plan | Muestra visitas por participante, espera media, ocupación por recurso y % de ventanas de protocolo cumplidas |
| RF-13 | M | Itinerario del participante | Página imprimible por visita: hora de llegada, orden de pruebas, duración, preparación (ayuno, medicación, acompañante), en catalán o castellano |
| RF-14 | S | Explicar cada asignación | Al seleccionar una cita se ven las reglas que la condicionan (prerrequisito, incompatibilidad, disponibilidad) |
| RF-15 | S | Preferencias del participante (mañana o tarde, días preferidos, máximo de horas por visita) | Las preferencias se tratan como restricciones blandas y el plan muestra cuántas se cumplen |
| RF-16 | S | Ajustar pesos del objetivo (visitas frente a esperas frente a ocupación) | Cambiar un peso y replanificar produce un plan distinto y lo compara con el anterior |
| RF-17 | S | Edición manual con validación en vivo | Arrastrar una cita a un hueco inválido muestra la regla violada y no se guarda |
| RF-18 | S | Exportar el plan (CSV e iCal) | El .ics se abre en Google Calendar con las citas del participante |
| RF-19 | C | Simulador de escenarios what-if (consultas guiadas al solver) | Toda respuesta procede de una ejecución real del solver y del validador |
| RF-20 | C | Recordatorios y confirmación al participante por SMS o WhatsApp | Fuera del hackathon |
| RF-21 | C | Planificación multi-ronda del protocolo (baseline, seguimiento) | Fuera del hackathon |
| RF-22 | M | Portal del paciente conectado con el hospital: el paciente ve su plan actualizado en cuanto el hospital lo cambia | Tras replanificar, el portal muestra la nueva cita sin intervención manual y con el aviso de qué ha cambiado |
| RF-23 | M | Aplicación del hospital con acceso diferenciado por rol (coordinadora, profesional de prueba, investigador principal, administrador) | Cada rol ve solo las pantallas y datos de su perfil; un test por rol comprueba que no accede a lo que no debe (SEC-02) |
| RF-24 | M | Avisos al paciente generados por el plan (preparación previa y cambios de cita) | Cada cambio de cita crea un aviso visible en el portal con fecha, motivo y qué debe hacer el paciente |
| RF-25 | S | Mensajería bidireccional paciente-hospital dentro del portal | El paciente y la coordinadora intercambian mensajes; quedan registrados en la auditoría y asociados a la visita |
| RF-26 | S | Confirmar, solicitar cambio o cancelar una visita desde el portal | La petición llega a la coordinadora y se registra como imprevisto (RF-09) |
| RF-27 | C | Envío de avisos por SMS, WhatsApp o email | Fuera del hackathon |
| RF-28 | M | Gestión de estudios clínicos: crear y configurar un estudio con su protocolo (pruebas, ventanas, reglas), cohortes y participantes | Un estudio nuevo se crea y se planifica sin tocar el código; un usuario de un estudio no ve los datos de otro (SEC-02) |
| RF-29 | M | Gestión de recursos: alta, baja y edición de salas, máquinas y profesionales, con su capacidad, horarios y bloqueos | Bloquear un recurso en una franja impide asignarle citas en el siguiente plan y avisa de las citas ya existentes afectadas |
| RF-30 | M | Gestión de agenda: estados de cita (planificada, confirmada, hecha, no presentada, cancelada) y vista unificada por recurso, participante y estudio | Cambiar el estado de una cita queda en la auditoría; las citas hechas o confirmadas no las mueve el solver (`locked`) |
| RF-31 | M | Reagenda genérica: por imprevisto del hospital, petición del paciente o edición manual, con alternativas comparables | Para un mismo cambio se ofrecen hasta 3 alternativas con su diff y citas movidas; solo se aplica la elegida tras pasar el validador |
| RF-32 | S | Recursos compartidos entre varios estudios con visión de su saturación global | Dos estudios con la misma RM se planifican sin solapamientos y el panel muestra la ocupación conjunta |

## 5. Requisitos no funcionales

| ID | Categoría | Requisito | Cómo se verifica |
| --- | --- | --- | --- |
| RNF-01 | Rendimiento | Plan completo del dataset oficial en menos de 30 s; replanificación tras un imprevisto en menos de 10 s | Test de tiempo en CI con límite del solver configurado |
| RNF-02 | Corrección | Un validador independiente del solver comprueba todas las restricciones duras de cualquier plan | Tests con property-based testing (Hypothesis) sobre datasets aleatorios |
| RNF-03 | Determinismo | Misma entrada y misma semilla producen el mismo plan | Test que ejecuta dos veces y compara |
| RNF-04 | Usabilidad | Vista del participante legible por personas mayores: texto de al menos 18 px, contraste WCAG 2.2 AA, sin jerga médica | Auditoría con Lighthouse o axe, puntuación de accesibilidad de 90 o más |
| RNF-05 | Usabilidad | Una coordinadora genera y entiende un plan sin formación en menos de 3 minutos | Prueba con un mentor o compañero el sábado por la tarde |
| RNF-06 | Idiomas | Textos externalizados (i18n) en catalán y castellano | Ningún texto de interfaz escrito a mano en los componentes |
| RNF-07 | Portabilidad | Todo arranca con `docker compose up` | Probado en un portátil limpio antes de la demo |
| RNF-08 | Mantenibilidad | El solver está detrás de una interfaz `Planner`; las reglas vienen de datos | Se puede cambiar CP-SAT por la heurística sin tocar la API |
| RNF-09 | Observabilidad | Cada ejecución del solver registra duración, estado (óptimo, factible, inviable) y valor del objetivo | Visible en el panel y en los logs |
| RNF-10 | Resiliencia demo | Funciona sin internet (sin dependencias externas en tiempo de ejecución) | Demo ensayada en modo avión |
| RNF-11 | Usabilidad (user-friendly) | Ambas aplicaciones son fáciles de usar sin formación: flujos cortos, una acción principal por pantalla, textos en lenguaje claro, mensajes de error que dicen qué hacer, y botones y áreas táctiles grandes | Pruebas con al menos tres personas ajenas al equipo, incluida una persona mayor, que completan sus tareas principales sin ayuda |
| RNF-12 | Accesibilidad (daltonismo) | Cumplir los requisitos para personas con daltonismo: la información nunca se transmite solo con el color (se añaden icono, texto o patrón), paleta validada para protanopia, deuteranopia y tritanopia, y contraste según WCAG 2.2 AA (criterios 1.4.1 y 1.4.11). Los conflictos del calendario y el estado de las citas deben distinguirse sin ver el rojo y el verde | Simulación de las tres variantes de daltonismo sobre capturas de cada pantalla, más auditoría con axe o Lighthouse |

## 6. Modelo de datos y algoritmo de planificación

### 6.1 Entidades

Los nombres de campo son orientativos; el viernes se ajustan al esquema real del dataset con un adaptador en `ingest/`.

| Entidad | Campos principales | Notas |
| --- | --- | --- |
| `Participant` | `id` (seudónimo), `study_id`, `cohort`, `language`, `needs_companion`, `mobility_notes`, `travel_minutes` | Nunca nombre, DNI ni CIP en el hackathon |
| `Study` | `id`, `name`, `protocol_version`, `status`, `rounds` | Estudio clínico; agrupa participantes, requisitos y reglas; aísla datos entre estudios |
| `TestType` | `id`, `name`, `duration_min`, `resource_type`, `prep` (ayuno, medicación), `fatigue_level` | `fatigue_level` permite limitar la carga diaria |
| `Requirement` | `participant_id`, `test_type_id`, `window_start`, `window_end`, `priority` | Qué pruebas necesita cada participante y en qué ventana del protocolo |
| `Precedence` | `before_test`, `after_test`, `min_gap`, `max_gap`, `unit` (horas o días) | Prerrequisitos |
| `Incompatibility` | `test_a`, `test_b`, `kind` (mismo\_dia, gap\_minimo, orden), `gap` | Incompatibilidades |
| `Resource` | `id`, `type` (sala, máquina, profesional), `capacity` | Una RM, dos neuropsicólogas, una sala de extracciones |
| `Availability` | `owner_type` (recurso o participante), `owner_id`, `start`, `end` | Franjas disponibles |
| `Appointment` | `id`, `participant_id`, `test_type_id`, `resource_id`, `start`, `end`, `visit_id`, `plan_version`, `status`, `locked` | `status` (planificada, confirmada, hecha, no presentada, cancelada); `locked` fija citas ya hechas o confirmadas |
| `Visit` | `id`, `participant_id`, `date`, `arrival`, `departure` | Agrupa las citas de un mismo día |
| `Disruption` | `id`, `type`, `target_id`, `start`, `end`, `reason`, `created_by`, `created_at` | Imprevistos |
| `PlanRun` | `id`, `version`, `status`, `objective`, `kpis`, `duration_ms`, `seed` | Trazabilidad de cada ejecución |
| `AuditLog` | `who`, `when`, `action`, `entity`, `before`, `after` | Solo inserción |

### 6.2 Formulación del problema

Es un problema de planificación con recursos limitados y ventanas temporales (de la familia RCPSP con ventanas). Se modela en **OR-Tools CP-SAT**, que maneja bien intervalos, no solapamiento y objetivos con pesos.

**Variables**, para cada par participante y prueba requerida:

- `start` entero en minutos desde el inicio del horizonte, y `day = start // 1440`.
- Un `IntervalVar` opcional por cada recurso compatible, con un booleano `assigned[r]`; exactamente uno es verdadero.
- Un booleano `visit_used[p, d]` que vale 1 si el participante `p` tiene alguna prueba el día `d`.

**Restricciones duras:**

1. Cada prueba dentro de su ventana de protocolo y dentro de una franja de disponibilidad del participante y del recurso (franjas como dominios o como intervalos de bloqueo fijos).
2. `AddNoOverlap` por recurso y por participante (un participante no está en dos pruebas a la vez).
3. Prerrequisitos: `start[after] >= end[before] + min_gap` y, si existe, `start[after] <= end[before] + max_gap`.
4. Incompatibilidades: `day[a] != day[b]` para mismo\_dia, separación mínima, u orden obligatorio.
5. Carga diaria: suma de `fatigue_level` por participante y día menor o igual que un máximo configurable; horas máximas por visita.
6. Pruebas con ayuno colocadas antes de una hora límite de la mañana.
7. Citas con `locked = true` fijas.

**Objetivo** (pesos configurables, RF-16):

```latex
\min \; w_1 \sum_{p,d} \text{visit\_used}_{p,d} + w_2 \sum_{p,d} \text{espera}_{p,d} + w_3 \sum_{p,d} \text{visit\_used}_{p,d} \cdot \text{viaje}_p + w_4 \, \text{preferencias\_incumplidas} + w_5 \, \text{cambios}
```

La espera de un día es el tiempo entre la llegada y la salida menos la suma de duraciones. El término de cambios solo se activa al replanificar.

### 6.3 Replanificación con mínima perturbación

1. Se registra el imprevisto y se bloquea el recurso o la franja.
2. Las citas ya realizadas o no afectadas en las próximas 48 h se marcan `locked`.
3. Se resuelve de nuevo con el plan anterior como pista (`AddHint`) y un término que penaliza cada cita que cambia de día o de recurso.
4. Se devuelve el diff y los KPIs antes y después.

### 6.4 Estrategia de resolución

- Límite de tiempo de 20 s y 8 workers; se devuelve la mejor solución factible y el gap respecto al óptimo.
- Si el problema completo es grande, se descompone: primero recursos escasos (RM, PET, punción), después el resto.
- Si es inviable, se relajan restricciones de una en una para identificar la causa (RF-08) y se resuelve el resto de participantes.
- La heurística voraz del plan B sirve también de solución inicial y de línea base para RF-04.

## 7. Arquitectura y stack

Un monolito modular con tres piezas: frontend web, API en Python y solver en proceso. Es lo más rápido de construir en 40 horas y se despliega con un solo `docker compose up`.

```mermaid
flowchart LR
  VC["Vista coordinadora<br/>React + Vite + i18n"] -- HTTPS --> API
  VP["Vista participante<br/>Itinerario imprimible"] -- HTTPS --> API
  API["API FastAPI<br/>Auth JWT + roles (RBAC)<br/>Planes, imprevistos, KPIs<br/>Registro de auditoría"] --> PL["Planner<br/>CP-SAT, heurística, validador"]
  API --> DB[("PostgreSQL<br/>Datos seudónimos y auditoría")]
```

El navegador solo habla con la API; el solver y la base de datos quedan detrás de ella.

| Capa | Elección | Por qué |
| --- | --- | --- |
| Solver | Python 3.12 + [OR-Tools CP-SAT](https://developers.google.com/optimization/cp/cp_solver) | Intervalos opcionales, no solapamiento y objetivos con pesos de serie; gratuito |
| API | FastAPI + Pydantic + SQLModel | Tipado, OpenAPI automático (sirve de contrato entre backend y frontend) |
| Base de datos | PostgreSQL 16 (SQLite en desarrollo) | Relacional, con filas de auditoría solo de inserción |
| Frontend | React + TypeScript + Vite, Tailwind + shadcn/ui | Rápido de montar y accesible |
| Calendario y Gantt | FullCalendar (vista por recurso) o un Gantt SVG propio | La vista por recurso es la que entiende la coordinadora |
| Gráficas KPI | Recharts | Ligero |
| i18n | i18next con ficheros `ca.json` y `es.json` | RNF-06 |
| Tests | pytest + Hypothesis (backend), Vitest + Playwright (frontend) | Criterios de aceptación ejecutables |
| Despliegue demo | Docker Compose en el portátil; opcional en Render o Fly.io con dataset sintético | Funciona sin internet |

**Endpoints principales:**

- `POST /datasets` importa y valida (RF-01, RF-02).
- `POST /plans` lanza una planificación; `GET /plans/{id}` devuelve citas, KPIs y estado.
- `POST /disruptions` registra un imprevisto; `POST /plans/{id}/replan` replanifica y devuelve el diff (RF-09, RF-10).
- `GET /appointments/{id}/explain` devuelve las reglas que condicionan la cita (RF-14).
- `GET /participants/{id}/itinerary?lang=ca` devuelve el itinerario (RF-13).

**Estructura del repositorio:** `specs/` (este PRD troceado), `backend/app/{api,domain,planner,ingest,security}`, `backend/tests/`, `frontend/src/{pages,components,i18n}`, `data/synthetic/`, `docker-compose.yml`.

## 8. Seguridad, privacidad y RGPD

En el hackathon solo se usa el dataset sintético, pero el diseño debe aguantar datos reales, porque datos de salud de participantes en ensayos son una categoría especial del [RGPD (art. 9)](https://eur-lex.europa.eu/eli/reg/2016/679/oj) y la [LOPDGDD](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673) (disposición adicional 17ª regula la investigación en salud). Mostrar esto en la demo suma puntos ante un jurado hospitalario.

### 8.1 Roles y permisos

| Rol | Puede | No puede |
| --- | --- | --- |
| Coordinadora | Importar datos, planificar, registrar imprevistos, editar citas, ver todo su estudio | Ver otros estudios, borrar auditoría |
| Profesional de prueba | Ver la agenda de su recurso y marcar una cita como hecha o no hecha | Ver datos de participantes más allá de seudónimo, hora y preparación |
| Investigador principal | Ver KPIs y cumplimiento de protocolo, solo lectura | Editar citas |
| Participante (portal del paciente) | Ver su itinerario con un enlace de un solo uso o código | Ver nada de otros participantes |
| Administrador | Gestionar usuarios y roles | Ver datos clínicos |

### 8.2 Requisitos de seguridad

| ID | Requisito | MVP |
| --- | --- | --- |
| SEC-01 | Autenticación con contraseña hasheada (Argon2id) y JWT de vida corta (15 min) con refresh; en la versión ampliada, SSO del hospital (OIDC/SAML) y MFA | Sí |
| SEC-02 | Autorización por rol y por estudio comprobada en el backend en cada endpoint; tests que prueban que cada rol no accede a lo que no debe | Sí |
| SEC-03 | Seudonimización: la app trabaja solo con un código de participante; la tabla que lo une a la identidad real vive fuera de la app, en el sistema del hospital | Sí |
| SEC-04 | Minimización: solo se guardan los campos necesarios para planificar; nada de diagnóstico detallado | Sí |
| SEC-05 | Registro de auditoría de solo inserción: quién vio o cambió qué y cuándo | Sí |
| SEC-06 | Cifrado en tránsito (TLS 1.2+) y en reposo (disco o base de datos cifrada); secretos en variables de entorno, nunca en el repositorio | Sí, TLS en despliegue |
| SEC-07 | Validación de entrada con Pydantic, consultas parametrizadas (ORM), límites de tamaño en la importación, cabeceras de seguridad (CSP, HSTS) y CORS cerrado | Sí |
| SEC-08 | Rate limiting en login y en endpoints de planificación (el solver es costoso) | Sí |
| SEC-09 | Exportaciones (CSV, iCal) y simulaciones what-if registradas en la auditoría; nunca incluyen datos identificativos, solo seudónimos | Sí |
| SEC-10 | Escaneo de dependencias y secretos en CI (pip-audit, npm audit, gitleaks) y revisión de seguridad por pares antes de la entrega | Sí |
| SEC-11 | Copias de seguridad cifradas y plan de retención y borrado al cerrar el estudio | Ampliada |
| SEC-12 | Despliegue en infraestructura del hospital o en nube con región UE y contrato de encargado del tratamiento | Ampliada |

### 8.3 Cumplimiento para la versión real

- **Base jurídica:** consentimiento informado del estudio o interés público en investigación, según defina el comité ético (CEIm) y el delegado de protección de datos del hospital.
- **EIPD (evaluación de impacto):** obligatoria por tratar datos de salud a gran escala; preparar el borrador con el modelo de datos de la sección 6.
- **Derechos ARSULIPO:** exportación y supresión por participante, salvo las limitaciones que permite la normativa de investigación.
- **Buenas prácticas clínicas:** la herramienta planifica, no decide pruebas médicas; cualquier cambio de protocolo lo valida el investigador principal.
- **Esquema Nacional de Seguridad** si se integra en sistemas públicos del hospital.

## 9. Plan de ejecución y herramientas de apoyo

### 9.1 Tareas ordenadas

Las tareas las implementa el equipo. Para llegar a tiempo, el MVP está recortado (RF-08 y RF-14 pasan a deseables) y las tareas marcadas como opcionales solo se empiezan si el bloque anterior está terminado y probado. Las tareas del mismo bloque sin dependencia van en paralelo, una persona cada una.

**Viernes 19:00 a 23:00 (cimientos)**

- [ ] T-01 Repo, `docker-compose.yml`, esqueleto FastAPI + React, CI con lint y tests (RNF-07)
- [ ] T-02 Analizar el dataset oficial y escribir `specs/data-model.md` definitivo + adaptador de importación con validación (RF-01, RF-02)
- [ ] T-03 Validador independiente de restricciones duras (RNF-02). Va antes del solver: es la red de seguridad
- [ ] T-04 Heurística voraz detrás de la interfaz `Planner` (plan B y línea base)

**Sábado 09:00 a 14:00 (núcleo)**

- [ ] T-05 Modelo CP-SAT con restricciones duras (RF-03, RF-05, RF-06, RF-07)
- [ ] T-06 Objetivo con pesos y KPIs (RF-04, RF-12)
- [ ] T-07 (Opcional) Diagnóstico de inviabilidad por participante (RF-08)
- [ ] T-08 Auth, roles y auditoría (SEC-01, SEC-02, SEC-05)
- [ ] T-09 Vista coordinadora: calendario por recurso y participante (RF-11)

**Sábado 14:00 a 23:00 (valor diferencial)**

- [ ] T-10 Imprevistos y replanificación con mínima perturbación + diff (RF-09, RF-10)
- [ ] T-11 (Opcional) Explicación de cada cita (RF-14)
- [ ] T-12 Itinerario del participante en ca/es, imprimible y accesible (RF-13, RNF-04, RNF-06)
- [ ] T-13 Panel de KPIs con comparativa heurística frente a solver (RF-12)
- [ ] T-14 Si hay tiempo: preferencias y pesos ajustables (RF-15, RF-16)

**Domingo 09:00 a 12:00 (cierre)**

- [ ] T-15 Endurecimiento: revisión de seguridad y de código por pares, escaneo de dependencias (SEC-07, SEC-10)
- [ ] T-16 Congelar código a las 11:00, ensayar la demo dos veces en modo avión (RNF-10)
- [ ] T-17 Página de Devpost, vídeo de respaldo de 2 minutos, README con capturas

**Reparto sugerido para 4 personas:** (1) solver y validador, (2) API, seguridad e importación, (3) frontend coordinadora, (4) vista participante, diseño, pitch y Devpost.

### 9.2 Motor de (re)programación y validador: alcance y objetivos

El motor exacto de (re)programación se diseña e implementa con OR-Tools CP-SAT, agnóstico al protocolo (a validar con NEURO-RUTA 02 y dos protocolos adicionales que compartan recursos) y capaz de proponer hasta 3 alternativas comparables en menos de un segundo. Se construye además el validador independiente de las 12 reglas duras (R01–R12), con diagnóstico explicable de inviabilidades y radar de saturación (PET/RM). Ambos se integran en directo con la web profesional y el portal del paciente mediante una API FastAPI (`/engine/replan` y `/engine/validate`), respaldada por una batería de pruebas automáticas (objetivo de partida: 58).

| Componente | Requisitos y tareas con los que se relaciona |
| --- | --- |
| Motor CP-SAT de (re)programación, agnóstico al protocolo | RF-03, RF-10, RNF-08; T-05, T-10 |
| Hasta 3 alternativas comparables en menos de 1 s | RF-10, RF-16, RNF-01 |
| Validador independiente de las 12 reglas duras (R01–R12) | RNF-02; T-03 |
| Diagnóstico explicable de inviabilidades | RF-08 |
| Radar de saturación de recursos (PET/RM) | RF-12 (ocupación por recurso) |
| API FastAPI: `/engine/replan` y `/engine/validate` | Sección 7 (API); integración con la web profesional y el portal del paciente |
| Batería de pruebas automáticas (mínimo 58) | Criterios de aceptación de la sección 4; RNF-02 |

Criterio de validación multi-protocolo: NEURO-RUTA 02 y dos protocolos adicionales comparten recursos y el motor los planifica sin cambios de código, lo que demuestra que las reglas se leen de datos (RNF-08).

### 9.3 Herramientas y prácticas de apoyo

| Herramienta o práctica | Uso | Cuándo |
| --- | --- | --- |
| Documentación oficial (OR-Tools, FastAPI, React, FullCalendar) | Referencia principal; los ejemplos de CP-SAT de Google son el mejor punto de partida | Todo el fin de semana |
| Revisión por pares del modelo CP-SAT | Otra persona del equipo comprueba que cada restricción cumple el requisito RF correspondiente | T-05, T-06 |
| Casos límite de prueba | Lista compartida de casos (participante sin huecos, ciclo de prerrequisitos, recurso saturado) que se programan como tests | T-03 |
| Revisión de código por pares | Una persona distinta de la autora revisa cada tarea grande antes de integrar | Tras cada tarea grande |
| Análisis estático y escaneo | ruff, mypy, bandit, pip-audit, npm audit y gitleaks en CI | T-01, T-15 |
| Revisión de seguridad | Autenticación, autorización e inyección, con la lista de `security.md` | T-08 y T-15 |
| Guía de accesibilidad | Colores y contraste según `accessibility.md` para las gráficas y pantallas | T-09, T-13 |
| Ensayo de demo | Un compañero ajeno al código revisa el guion y plantea las preguntas probables del jurado | T-16, T-17 |

**Perfiles que suman en el equipo:** optimización o investigación operativa, backend Python, frontend React con sensibilidad de accesibilidad, y alguien que haga de "usuario coordinador" y prepare el pitch.

## 10. Riesgos, métricas y plan de demo

### 10.1 Riesgos

| Riesgo | Probabilidad | Mitigación |
| --- | --- | --- |
| El dataset trae reglas que no encajan en el modelo previsto | Alta | Adaptador en `ingest/` y reglas como datos; T-02 el viernes antes de escribir el solver |
| El solver tarda demasiado o no encuentra solución | Media | Límite de tiempo, mejor solución factible, descomposición por recursos escasos, heurística como respaldo |
| Un plan viola una regla sin que nadie lo note | Media | Validador independiente obligatorio en cada respuesta de la API |
| La interfaz no da tiempo | Media | Priorizar la vista por recurso y el itinerario; KPIs en tabla si no hay gráfica |
| La demo falla en directo (wifi, portátil) | Media | Modo sin internet, vídeo de respaldo, datos de escenario fijos con semilla |
| El jurado percibe riesgo de privacidad | Baja | Diapositiva de seguridad con roles, seudonimización y auditoría (sección 8) |

### 10.2 Métricas de éxito

Se muestran en la demo comparando la heurística (aproximación a la planificación manual) con el solver sobre el mismo dataset:

- Visitas por participante (objetivo principal).
- Espera media entre pruebas dentro de una visita, en minutos.
- Horas totales de desplazamiento ahorradas.
- Ocupación de los recursos escasos (RM, PET, punción), en %.
- Citas movidas tras un imprevisto (cuantas menos, mejor).
- Tiempo de cálculo del plan y de la replanificación, en segundos.
- Restricciones violadas: siempre 0, comprobado por el validador.

En producción se añadirían tasa de retención de participantes, % de visitas dentro de ventana de protocolo y tiempo semanal de coordinación.

### 10.3 Guion de demo (5 minutos)

1. **El problema (30 s):** un participante del dataset con 6 pruebas y las reglas que las atan. "Hoy esto se cuadra a mano".
2. **Un clic (60 s):** importar el dataset y generar el plan; mostrar el calendario por recurso y el número de visitas frente a la heurística.
3. **Por qué (45 s):** pulsar una cita y ver la regla que la sitúa ahí (si RF-14 está hecho; si no, mostrar el validador con cero violaciones).
4. **Imprevisto en directo (75 s):** "la resonancia se avería el martes"; replanificar, ver el diff y cuántas citas se han movido.
5. **El participante (45 s):** itinerario en catalán, letra grande, con ayuno y acompañante.
6. **Confianza (30 s):** roles, seudonimización, auditoría y "cero restricciones violadas".
7. **Cierre (15 s):** siguiente paso, piloto con un estudio de Sant Pau.

### 10.4 Preguntas abiertas para los mentores de Sant Pau

- ¿Qué pesa más: menos visitas o visitas más cortas?
- ¿Cuántas horas como máximo aguanta un participante en una visita?
- ¿Qué imprevistos son más frecuentes en la práctica?
- ¿Qué sistema de agenda usa hoy el hospital y en qué formato exporta?
- ¿Qué criterios de evaluación aplicará el jurado? La web no los publica.

## Fuentes

- [Retos de bitsxLaMarató 2026, FIB-UPC](https://www.fib.upc.edu/ca/la-marato#reptes)
- [OR-Tools CP-SAT](https://developers.google.com/optimization/cp/cp_solver)
- [Reglamento General de Protección de Datos](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [LOPDGDD](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673)
