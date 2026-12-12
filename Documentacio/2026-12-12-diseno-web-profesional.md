# Diseño de la web profesional

BitsxLaMarató 2026 · NEURO-RUTA 02 · 12-12-2026 · Responsable: Víctor (frontend)

**Estado:** enfoque aprobado por Víctor (React y 8 pantallas). Pantallas diseñadas en Figma. Lo marcado con **[propuesta]** es una decisión tomada al redactarlo y se puede cambiar.

## 1. Qué construimos y por qué

Una web de escritorio para el personal de la Unitat de Memòria: coordinación, responsables de sección, profesionales y dirección/investigación. Hoy el panel de Sant Pau mira hacia atrás (REDCap). Falta la capa que mira hacia delante: qué hay que resolver hoy, qué alternativas hay y qué efecto tiene cada cambio.

**Objetivos**

- Que coordinación vea en una pantalla lo que requiere una decisión, en todos los estudios.
- Que un imprevisto acabe en una alternativa válida y validada, o en una explicación de por qué no la hay.
- Que cada rol vea solo lo que le corresponde.
- Que un estudio nuevo se añada cargando su configuración, sin tocar código.

**Fuera de alcance**

- App del participante: se decide aparte. Aquí solo se trata la llegada de sus peticiones.
- Aplicación de escritorio instalable, uso en móvil y escritura en sistemas clínicos reales.
- Dictado (3.12).

**Lo que sería un fracaso**

- Mostrar una propuesta inválida como si fuera una cita.
- Cambiar la agenda sin validación humana.
- Relajar una restricción dura para que "salga" una solución.

## 2. Punto de partida

El boceto (`http://10.5.243.214:8000`) es una app React servida por FastAPI, con motor de planificación (OR-Tools CP-SAT), validador R01–R12 y 35 endpoints. Según su propio validador, planifica a los 10 participantes sin incumplimientos. Código: https://github.com/laurarovira-netizen/LaMevaRuta, solo como referencia.

**Backend nuevo:** la API y el motor se están diseñando de nuevo, con CP-SAT. Mientras tanto, la web se construye con datos simulados según el contrato de `inici-front/contracte-api.ts`.

**Se conserva:** las ideas de la agenda por recurso, la comparación antes/después, el motivo obligatorio y el registro de solo inserción.

**Se rediseña:** todo el frontend profesional.

**Fallos del boceto que no deben heredarse**

| Fallo | Comportamiento correcto |
|---|---|
| Los avisos de propuestas descartadas siguen abiertos | Al cerrar una propuesta se cierran sus avisos |
| Los contadores no coinciden (14 y 19) | Un único contador, calculado en el backend |
| Todos los roles leen "espera la teva validació" | Solo lo ve quien puede validar |
| Una petición del participante solo se puede marcar como revisada | Desde ella se buscan alternativas |
| Simular un imprevisto descarta la propuesta pendiente anterior | Pueden convivir varias propuestas (apartado 5) |
| Se mezclan catalán y castellano | Todos los textos salen de un fichero por idioma |

## 3. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **React + Vite + TypeScript (elegido)** | Coincide con el README y el boceto; se abre en cualquier PC | Otro lenguaje si el móvil acaba en Kotlin |
| Compose Multiplatform | Kotlin en todo | Tablas y calendarios densos son más costosos |
| Next.js | Muy completo | Su parte de servidor sobra teniendo FastAPI |

## 4. Arquitectura

```
web/ (React) ──REST──────────► backend/ (FastAPI)
      ▲                         ├─ permisos por rol
      └──avisos en vivo (SSE)── ├─ propuestas, validación y auditoría
                                ├─ motor OR-Tools + validador R01–R12
app participante (por decidir)─►└─ SQLite
```

- **Repositorio único** con `web/` y `backend/`, desplegables por separado.
- **Web:** React, Vite, TypeScript, Tailwind, shadcn/ui, TanStack Query (datos), TanStack Table (tablas) y React Router.
- **Agenda por recurso propia**, con CSS Grid: las vistas de recursos de las librerías habituales son de pago.
- **Contrato:** los tipos de TypeScript se generan desde el OpenAPI de FastAPI. Hoy ninguno de los 35 endpoints declara su respuesta, así que es lo primero que hay que resolver.
- **Avisos en vivo:** `/api/events` solo comunica qué ha cambiado y la web vuelve a pedirlo. Hasta que exista, la web refresca cada 10 segundos. **[propuesta]**
- **Permisos:** los aplica el backend. La web oculta lo que no toca, pero no es la barrera.
- **Reglas:** la web no calcula validez. Siempre muestra el resultado del motor o del validador.
- **Datos simulados:** mientras falte un endpoint, la web usa una respuesta de ejemplo con la misma forma que el contrato.

## 5. Conceptos que comparten las pantallas

**Reloj de la demo.** Los datos empiezan el 31-01-2027 y cada escenario tiene su propia hora de inicio. "Hoy" es siempre la fecha simulada, visible en la cabecera. La auditoría guarda además la fecha real. **[propuesta]**

**Estados**

| Entidad | Estados |
|---|---|
| Cita | Propuesta · programada · confirmada · realizada · cancelada |
| Visita | Pendiente · parcialmente programada · programada · en curso · completada · cancelada |
| Resultado | Pendiente · disponible · revisado |
| Incidencia | Abierta · pendiente de validación · resuelta |
| Propuesta | Calculando · pendiente · aprobada · rechazada · caducada · sin solución |

Cita y visita muestran dos líneas: **programado** y **validado** (por quién y cuándo) (M+5).

**Recorrido de un cambio**

1. Llega un imprevisto: avería, ausencia, cierre de franja, resultado tardío o petición del participante.
2. Se abre una incidencia. La agenda vigente no cambia.
3. El motor calcula hasta tres alternativas sobre una versión concreta de la agenda.
4. Coordinación elige una, escribe el motivo y la aprueba, o la rechaza.
5. El backend repite la validación R01–R12, actualiza la agenda, cierra los avisos, notifica a los afectados y lo registra.

Si la agenda ha cambiado desde el paso 3, la propuesta pasa a **caducada** y se ofrece recalcular. Así pueden convivir varias propuestas sin pisarse. **[propuesta]**

**Roles**

| | Coordinación | Resp. de sección | Profesional | Dirección / investigación |
|---|---|---|---|---|
| Centro de control | Todo | Su sección | No: entra en Mi día | Solo lectura |
| Agenda | Ver y editar | Ver su sección | Ver la propia | Solo lectura |
| Resolver imprevisto | Aprobar o rechazar | Ver si afecta a su sección | No | Solo lectura |
| Participantes | Todos | Con citas en su sección | Los asignados | Solo lectura |
| Disponibilidad | Todos los recursos | Editar los suyos | Ver la propia | Solo lectura |
| Mi día y plantilla | Solo lectura | Si también atiende | Registrar y validar | No |
| Estudios | Importar y activar | No | No | Solo lectura |
| Registro | Todo | Su sección | No | Todo, incluidos los accesos |

**Tipos de aviso, por urgencia:** crítico (sin agenda válida) · conflicto · pendiente de validar · operativo · preventivo · informativo. Cada aviso tiene prioridad editable, responsable y estado de seguimiento (1.32).

## 6. Pantallas

Marco común: navegación lateral plegable, y arriba el selector de estudio ("Todos" por defecto), la fecha simulada, los avisos y el usuario con su rol y hora de entrada.

### 6.1 Centro de control

Responde a "¿qué tengo que resolver hoy?".

```
┌ Estudio: Todos ▾ ────────── Hoy: lun 1 feb 2027 ─── Avisos 3 ─ Coordinación ┐
│ Requieren decisión 2 │ Visitas hoy 4 │ Resultados pendientes 3 │ Riesgo PET  │
├──────────────────────────────────────────────┬──────────────────────────────┤
│ REQUIERE TU DECISIÓN                         │ HOY                          │
│ ● RM averiada · 3 citas         [Resolver]   │ 08:00 P003 Consentimiento    │
│ ● P002 pide anular 3 feb        [Resolver]   │ 09:00 P001 Consentimiento    │
│ ○ Neuropsicología sin actualizar [Recordar]  ├──────────────────────────────┤
├──────────────────────────────────────────────┤ CAPACIDAD, 8 SEMANAS         │
│ PARTICIPANTES  código·estudio·fase·próxima   │ PET ▂▅█▇▃   RM ▁▂▂▃▁         │
└──────────────────────────────────────────────┴──────────────────────────────┘
```

- Lista única ordenada por urgencia. Cada fila lleva una sola acción principal.
- Tabla de participantes con filtros por estudio y fase, y casilla "Revisado" con nombre y hora (M+3).
- El simulador E01–E06 va en un panel "Demo", separado de la operativa real.
- Vacío: "No hay nada pendiente de decidir", con la próxima visita.
- Requisitos: 1.1, 1.3, 1.9, 1.13, 1.17, 1.28–1.33.

### 6.2 Agenda

- Vista de día o semana, agrupada por recurso, estudio, participante o profesional.
- Distingue libre, ocupado externo, sin disponibilidad, cita y margen de 10 minutos.
- Al pulsar una cita se abre un panel lateral con estado, recursos, ventana y motivo de los cambios.
- Coordinación puede arrastrar una cita. Antes de guardar se ven las reglas incumplidas y los afectados. Si incumple una regla dura no se puede guardar.
- El mismo movimiento se puede hacer con un formulario, sin arrastrar.
- Requisitos: 1.4–1.8, 1.10–1.12, 1.15, 1.24.

### 6.3 Resolver imprevisto

La pantalla clave de la demo.

```
RM averiada · mar 2 feb 09:00–13:00 · afecta a 3 citas
┌──────────────────┬──────────────────┬──────────────────┐
│ Menos cambios    │ Primera fecha    │ Menos días       │
│ 3 cambios        │ 5 cambios        │ 6 cambios        │
│ +0 días          │ +1 día           │ −1 día           │
│ [Ver detalle]    │ [Ver detalle]    │ [Ver detalle]    │
└──────────────────┴──────────────────┴──────────────────┘
Antes → después, cita a cita · R01–R12 comprobadas
Motivo (obligatorio) [________]      [Rechazar] [Aprobar]
```

(Cifras de ejemplo.)

- Compara: primera fecha, días presenciales, desplazamientos, esperas, uso de recursos, otros participantes afectados y citas confirmadas que se mueven.
- No se marca ninguna como "la mejor": cada tarjeta dice qué prioriza. Si dos alternativas coinciden, se muestra una.
- **Sin solución:** sustituye las tarjetas por la causa en lenguaje claro, la regla y las ventanas afectadas, y opciones para valorar: franja extraordinaria, reorganizar recursos o repartir en más días. Nunca se aplican solas. Ejemplo (E05): "P003 solo puede venir un día dentro de la visita basal. Las pruebas suman 310 minutos y su máximo diario es 240."
- Una petición del participante entra por aquí. Su cita se mantiene hasta que se valide el cambio (E10).
- Estados: calculando, error con reintento, caducada y ya decidida por otra persona.
- Requisitos: 1.16, 1.19–1.21, 1.25, 2.12–2.25, 2.27–2.29.

### 6.4 Ficha del participante

- Cabecera: código, estudio y versión, fase, D0, acompañante, PET tau y máximo diario.
- Línea temporal por tipo de prueba, como la del panel de Sant Pau, pero con las ventanas futuras de cada visita y la fecha de los informes pendientes.
- Pestañas: visitas, resultados y tareas, avisos y peticiones (M+6), registro clínico e historial de cambios.
- Requisitos: 1.3, 1.11, 1.13–1.15, 1.22, 2.10.

### 6.5 Capacidad y disponibilidad

- **Radar:** por semana y recurso, minutos necesarios frente a minutos libres, con los participantes en riesgo. PET y RM por defecto.
- Se muestran las cifras, no solo el color. Cuenta los huecos donde cabe la prueba entera, porque los minutos sueltos no sirven.
- **Disponibilidad:** calendario editable por recurso, para abrir o cerrar franjas con motivo. Antes de guardar se ven las citas afectadas.
- Cada sección muestra cuándo se actualizó por última vez. Si falta el mes siguiente, se envía un recordatorio y, si persiste, se escala a coordinación (E08).
- Requisitos: 1.8, 1.23, 1.27, 1.31, 2.26, 2.28, E07–E09.

### 6.6 Mi día

- Agenda del día del profesional, con sala, participante y estado.
- Al abrir una visita aparece la plantilla de su especialidad, generada desde el protocolo:
  - Neurología: situación clínica, AE, medicación, resultados y observaciones.
  - Enfermería: constantes, extracción, administración e incidencias.
  - Neuropsicología: puntuaciones y observaciones.
- Recupera los AE activos, la medicación y las puntuaciones previas. Los AE cerrados quedan en el historial.
- El borrador es editable e imprimible, y solo se guarda como definitivo cuando el profesional lo valida. Entonces se actualiza el estado de la visita.
- Caso de demo: visita basal de P001, con AE01 pendiente de revisar y AE02 en el historial (E12).
- Requisitos: 1.12, 1.22, 1.26, 3.1–3.11, 3.13–3.19.

### 6.7 Estudios y protocolos

- Lista de estudios con versión activa, participantes y estado.
- Importar en tres pasos: subir configuración, revisar (visitas, ventanas, pruebas, reglas, recursos compartidos y errores) y activar.
- Una enmienda crea una versión nueva y muestra las diferencias. Los participantes siguen en su versión hasta que coordinación los pase a la nueva. **[propuesta]**
- Versión para la demo: importar un fichero JSON, ver el resumen y los conflictos con el estudio actual, y activarlo. Sin editor visual.
- Requisitos: 1.2, 1.33–1.36, E11.

### 6.8 Registro y auditoría

- Tabla de solo lectura: quién, cuándo, qué, antes, después, motivo, validación e impacto. Filtros y exportación a CSV.
- Para dirección: accesos (M+2), revisados por día (M+4) y carga de recursos (M+7).
- Requisitos: 1.18–1.21.

## 7. Cambios que necesita el backend

| Necesidad | Para | Responsable |
|---|---|---|
| Respuestas tipadas en todos los endpoints | Todo | Marta |
| Filtrado por rol en el backend | 5 | Marta |
| Estudio y versión en participantes, planes y citas | 6.1, 6.7 | Marta |
| Incidencia con varias alternativas y versión de agenda | 6.3 | Marta y Aftab |
| Métricas: desplazamientos, recursos y otros afectados | 6.3 | Aftab |
| Causa estructurada cuando no hay solución | 6.3 | Aftab |
| Convertir una petición en incidencia | 6.3 | Marta |
| Capacidad por semana y recurso | 6.5 | Aftab |
| Abrir franjas y fecha de última actualización | 6.5 | Marta |
| Importar, validar y activar un protocolo | 6.7 | Marta |
| Estado de visitas, plantillas y borradores | 6.6 | Marta; contenido de Sandra |
| Avisos en vivo | Todo | Marta |

El reparto sigue el README y está pendiente de confirmar con cada persona.

## 8. Base visual para Figma

Fichero: https://www.figma.com/design/tqGaNEYwkbNzoHixixKgtN

- **Tono:** clínico y sobrio. Blanco como color principal y verde Sant Pau `#41A773` como color de marca.
- **Solo modo claro.** No hay modo oscuro ni selector de tema.
- **Sin cabeceras decorativas grandes.** El espacio superior es para lo que requiere decisión.
- **Rojo** reservado a conflictos y situaciones críticas. El color de una prueba nunca se confunde con el de un estado.
- **Nunca solo color:** cada estado lleva también icono o texto. Contraste mínimo AA y uso completo con teclado.
- **Tamaño:** diseño a 1440×900, usable desde 1280. Tipografía Source Sans 3, texto base de 15 px. **[propuesta]**
- **Idioma:** interfaz en catalán, con textos preparados para castellano. **[propuesta]**

**Paleta.** El blanco y el verde de marca están decididos. El resto de tonos es **[propuesta]**.

| Uso | Color | Contraste |
|---|---|---|
| Fondo principal y tarjetas | `#FFFFFF` | |
| Fondo de página | `#F6F9F7` | |
| **Verde de marca:** logo, elemento activo, barras, iconos grandes, bordes | `#41A773` | 3,0 sobre blanco |
| Verde de acción: botones con texto blanco, enlaces | `#2E7D54` | 5,0 con blanco |
| Verde oscuro: botón pulsado, texto sobre verde claro | `#1F5A3C` | 7,3 sobre verde claro |
| Verde claro: selección y fondos suaves | `#EAF6F0` | |
| Texto principal / secundario | `#1C2B24` / `#5A6B62` | 14,8 / 5,7 sobre blanco |
| Crítico y conflicto | `#B3261E` sobre `#FCEDEB` | 5,7 |
| Preventivo y operativo | `#8A5200` sobre `#FDF3E0` | 5,8 |
| Informativo | `#1F5FA8` sobre `#E8F1FB` | 5,7 |
| Pendiente de validar | `#6B3FA0` sobre `#F3EDF9` | 6,4 |

- El verde de marca no se usa para texto ni con texto blanco encima: AA exige 4,5 en texto normal. Para eso está el verde de acción, del mismo tono.
- Como el verde es la marca, no basta para decir "correcto". Confirmada, realizada y validada llevan siempre icono y texto.

**Componentes:** navegación, selector de estudio, etiqueta de estado, fila de aviso, indicador, tabla con filtros, bloque de cita, rejilla de agenda, tarjeta de alternativa, comparación antes/después, lista de reglas, causa de inviabilidad, línea temporal, barra de capacidad, panel lateral, diálogo con motivo, plantilla de visita, y estados vacío, cargando y error.

## 9. Orden de trabajo

1. Figma: base visual, componentes y pantallas 1, 2, 3 y 5.
2. Web con datos de ejemplo para esas cuatro pantallas, y conexión a la API según esté disponible.
3. Versión sencilla de la 7.
4. Pantallas 4, 6 y 8.

**La demo está lista cuando se puede:**

- resolver E01 comparando al menos dos alternativas distintas y ver el cambio en el registro
- mostrar en E05 o E06 la causa, sin ninguna cita inválida
- editar como neuropsicología solo sus recursos (E07)
- ver el radar de PET con participantes en riesgo (E09)
- convertir una petición en un cambio validado (E10)
- importar un segundo estudio y ver sus conflictos (E11)

## 10. Pendiente

- Acordar el contrato de la API (`inici-front/contracte-api.ts`) con Marta y Aftab.
- Decidir la app del participante. No bloquea nada de lo anterior.
