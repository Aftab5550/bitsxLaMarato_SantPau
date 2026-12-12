# Plan Better, Research Better — Reparto del Equipo, Contexto y Hoja de Ruta (BitsxLaMarató 2026)

## Arranque rápido de la demo integrada (Web + Portal + Motor CP-SAT)

Requisitos: **Node 24** y **Python 3.12+**.

```bash
# 1. Entorno Python del motor (una sola vez, desde la raíz del repo)
python -m venv .venv
.venv/bin/pip install -r backend/requirements.txt   # Windows: .venv\Scripts\pip install -r backend\requirements.txt

# 2. Dependencias web y arranque unificado (levanta Node en :5200 y el motor Python en 127.0.0.1:8001)
cd web
npm install
npm run demo
```

- **Web profesional:** `http://127.0.0.1:5200/`
- **Portal móvil:** `http://127.0.0.1:5200/pacient` (o `http://<IP_LOCAL>:5200/pacient` desde el móvil en la misma red)
- **Plan B sin Python / si cae el motor:** la demo arranca igualmente con las alternativas preparadas y lo indica por consola (`Motor: no disponible, es faran servir les alternatives preparades`).
- **Comprobación rápida:** `.venv/bin/pytest` en la raíz, y `npm test && npm run lint && npx tsc -b` dentro de `web/`. Más detalles de red y ensayo en [web/README.md](web/README.md).

---

## 1. Reparto de Roles y Responsabilidades del Equipo

| Miembro | Perfil y rol principal | Responsabilidades concretas y entregables | Escenarios asignados |
| :--- | :--- | :--- | :--- |
| **Aftab** | Grado en Ing. Informática (Computación) + Máster MIRI — **Motor de Optimización y Capacidad** | Implementar el solver exacto (OR-Tools CP-SAT) agnóstico al protocolo (`R01–R12`, `P01`), generar 2–3 alternativas comparables, construir el diagnóstico matemático de inviabilidades (`R11`), calcular el radar preventivo de saturación (`PET`/`RM`) y crear un validador independiente de reglas. | Base 10 pacientes, `E01–E06`, `E09` |
| **Marta** | Software Engineer con experiencia en industria — **Tech Lead, Backend y Gobernanza** | Diseñar el esquema de datos genérico e independiente del protocolo, levantar la API REST (FastAPI), gestionar permisos por rol (RBAC), flujo de validación humana + historial auditable de cambios, alertas de disponibilidad desactualizada, reset de sandbox entre escenarios e integración global. | `E07`, `E08`, `E11` (motor/API), arquitectura global |
| **Víctor** | Estudiante de Ing. del Software (web y móvil) — **Frontend Control Tower + App Participante** | Construir el panel de coordinación (calendario de recursos, timeline prospectivo por paciente, comparador de alternativas y simulador de incidencias) y la vista móvil (PWA) del participante con agenda personal, confirmación/cancelación, solicitud de cambio y FAQ logístico. | `E10`, UI de `E01–E09` |
| **Sandra** | Ing. Diseño Industrial + Ing. Mecánica + Máster Ing. Biomédica — **Producto, UX/UI Biomédico, Visita y Pitch** | Diseñar wireframes y flujos con accesibilidad cognitiva (deterioro cognitivo leve y acompañantes), definir el contenido clínico de un 2.º protocolo ficticio (`E11`), diseñar la plantilla de captura y seguimiento de AE para la Vía 03 (`E12`), redactar instrucciones/FAQs autorizados y liderar la narrativa de la demo. | `E11` (contenido), `E12` (diseño clínico), Pitch[cite: 1] |

### Ventajas competitivas del equipo
* **Accesibilidad cognitiva aplicada:** La interfaz de paciente se diseña específicamente para personas con deterioro cognitivo leve y sus acompañantes (`P002`, `P006`), usando tipografía clara, tarjeta única de próxima cita, opción de compartir con el acompañante y lenguaje sin jerga clínica[cite: 1].
* **Explicabilidad matemática:** Ante escenarios sin solución (`E05`, `E06`), el sistema traduce el núcleo de conflicto del solver a una explicación clínica accionable en lugar de devolver un error genérico.
* **Verificación independiente de reglas:** Un módulo auditor separado comprueba `R01–R12` sobre cualquier propuesta generada, acelerando la depuración interna y reforzando la fiabilidad ante el jurado clínico[cite: 1].

---

## 2. Contexto y Visión Estratégica

### Problemática operativa en la Unitat de Memòria (Sant Pau)
La Unitat de Memòria del Institut de Recerca de Sant Pau gestiona aproximadamente **12 ensayos clínicos activos** en enfermedad de Alzheimer y otras enfermedades neurodegeneratives, habitualmente con cohortes pequeñas (10 participantes o menos por estudio) que se encuentran en fases diferentes del protocolo[cite: 1].

* **Heterogeneidad frente a volumen:** El reto principal no es gestionar un ensayo masivo, sino muchos ensayos pequeños y distintos que compiten por los mismos neurólogos, neuropsicólogos, enfermeras, salas y equipos de imagen.
* **Información fragmentada:** Los datos y agendas están repartidos entre Outlook, Excel, REDCap, SAP, plataformas de solicitud de pruebas y documentos en papel, lo que obliga a una coordinación manual constante y dificulta anticipar problemas de capacidad.
* **Potencial de transferencia asistencial:** La autorización de fármacos antiamiloide modificadores de la enfermedad en la UE abre la posibilidad de trasladar estos circuitos (selección de pacientes, confirmación de biomarcadores, infusiones repetidas y RM de seguridad) desde los ensayos a la práctica asistencial habitual a una escala potencialmente mayor[cite: 1].

### Análisis de los paneles actuales de Sant Pau
Las dos capturas de referencia muestran las herramientas existentes y el hueco operativo que debe cubrir el prototipo:

* **Panel de control actual (`dashboard_control_AACC.png`):** Proporciona seguimiento **retrospectivo** sincronizado cada día a las 07:00 desde `REDCap_EECC_PACIENTS` (265 screenings de 230 pacientes en 16 ensayos, 8 activos, 63 pacientes activos en el centro, 121 randomizados [46,0%] y 142 fallos de screening [54,0%]). Destaca por su estética clínica limpia, barra lateral de filtros, tarjetas KPI superiores y pestañas horizontales (`Resumen`, `Actividad`, `Demografía`, `Motivos`, `Tiempos`, `Seguimiento`, `Pacientes`)[cite: 2].
* **Línea temporal del paciente (`dashboard_pacient_AACC.png`):** Presenta el historial pasado (2024–2026) mediante carriles horizontales (`Clinical trial`, `Observational studies`, `Clinical visit`, `Neuropsychology`, `Amyloid PET`, `Tau PET`, `FDG PET`, `MRI`, `Polysomnography`, `CSF`, `Plasma`, `Death`) con conectores verticales para procedimientos coincidentes[cite: 3].
* **Brecha a resolver:** Falta la **capa operativa y prospectiva**: calendarios vivos compartidos, motor de (re)programación bajo protocolo, alertas tempranas de saturación, flujo de aprobación humana y canal de comunicación con los participantes[cite: 1].

---

## 3. Alcance del Reto, Permisos y Criterios de Evaluación

### Las 3 vías de trabajo
No se espera una plataforma integral cerrada; una solución parcial, funcional y reutilizable centrada en las vías 01 y 02 ya aporta valor real[cite: 1].

* **01. Gestión y coordinación (Prioritaria):** Centralizar *inputs* (protocolos y versiones del SoA, participantes y fase, calendarios, profesionales, equipamientos, espacios, disponibilidades e incidencias), *outputs* (agendas por estudio, participante y profesional, actividades pendientes, estado de visitas/resultados, ventanas, alternativas y conflictos) y control de cambios (historial con identificador, actor, fecha/hora, valor anterior y nuevo, motivo, estado de validación e impacto). Incluye permisos diferenciados y alertas internas (disponibilidad desactualizada, colisiones, pruebas pendientes o falta de capacidad).
* **02. (Re)programación y contacto con participantes (Prioritaria):** Combinar reglas del protocol, estado del paciente y disponibilidad simultánea de recursos para proponer citas válidas, comparar alternativas (primera fecha, días presenciales, desplazamientos, esperas, uso de recursos e impacto en otros participantes) y reprogramar ante incidencias conservando pruebas completadas y exigiendo validación humana previa. Incluye un canal para el participante (app, portal, SMS o chatbot logístico con derivación humana para dudas clínicas) para consultar su agenda, confirmar, cancelar o pedir cambios.
* **03. Visita: captura de datos y cursos clínicos (Complementaria):** Convertir el protocol y el SoA en plantillas por visita y rol (`NEU`, `ENF`, `NPS`), recuperar datos previos (medicación concomitant, puntuaciones neuropsicológicas y eventos adversos activos, manteniendo los AE resueltos en el historial), generar un borrador editable de curso clínico para validación profesional y devolver el estado a gestión —sin escribir automáticamente en los sistemas clínicos reales[cite: 1].

### Matriz orientativa de permisos
* **Responsable de sección:** Edita la disponibilidad de sus propios recursos, revisa propuestas/cambios y recibe avisos.
* **Coordinación:** Visión global, edita todas las agendas, valida propuestas, resuelve conflictos y supervisa alertas.
* **Profesional:** Consulta únicamente la actividad asignada a su rol, recibe avisos y registra la visita según su función.
* **Participante:** Accede solo a su información propia autorizada y envía confirmaciones, cancelaciones o solicitudes de cambio[cite: 1].

### Principios clave y criterios del jurado
* **El protocolo es un *input*, no código fijo:** Incorporar un nuevo estudio o una enmienda debe consistir en cargar o actualizar configuración (protocolo, visitas, actividades, reglas y recursos) sin reconstruir el software.
* **Válido primero, óptimo después:** Las restricciones duras no se relajan automáticamente; detectar con antelación que un caso es inviable y explicar su causa exacta cuenta como un resultado valioso.
* **Criterios orientativos:** Utilidad y practicidad, fiabilidad (respeto de restricciones y validación humana), trazabilidad con permisos, adaptabilidad a nuevos protocolos y demostración clara con datos sintéticos explicando qué resuelve, cómo y qué limitaciones tiene[cite: 1].

---

## 4. Especificación Formal de `NEURO-RUTA 02 v2.1`

### Convenciones del dataset y estado inicial
* **Descripción:** Ensayo ficticio de 24 semanas con un anticuerpo antiamiloide, 10 participantes sintéticos, 18 recursos de capacidad 1 y calendario anual de 2027 (7.105 intervalos)[cite: 1].
* **Punto de partida (`t0`):** `2027-01-31 00:00` (`Europe/Madrid`). No se programan nuevas actividades antes de esa fecha.
* **Formato CSV:** UTF-8 con BOM (cargar con `utf-8-sig`), separador coma, fechas ISO `YYYY-MM-DD`, horas `HH:MM` e intervalos semiabiertos `[inici, fi)`. La ausencia de fila en `calendaris_2027.csv` indica no disponibilidad.
* **Estados del calendario:** `FREE` (utilizable), `BUSY` (`ACTIVITAT_EXTERNA` no movible) y `RESERVED` (citas iniciales confirmadas, ya con su margen posterior de 10 min).
* **Citas iniciales confirmadas y pendientes en `t0` (`cites_inicials.csv`):**
  * `AP001`: `P001` | Visita `S` | `A01` | `2027-02-01` | `09:00–09:30` clínica (`09:00–09:40` en `NEU01` y `CON01`).
  * `AP002`: `P001` | Visita `S` | `A05` | `2027-02-02` | `09:00–09:50` clínica (`09:00–10:00` en `RM01` y `RM_SALA`)[cite: 1].
* **Cierres simulados generales 2027 (`tancaments.csv`):** `01-01`, `01-06`, `03-26`, `03-29`, `06-24`, `09-24`, `12-06`, `12-08`, `12-24`, `12-31`.

### Calendario de visitas y ancla `D0` (`visites.csv` y `schedule_of_activities.csv`)
`D0` es el día real de la primera administración (`A09` en Basal `B`). Las ventanas son días naturales inclusivos respecto a `D0`, las pruebas de una visita pueden repartirse en distintos días y una visita no puede iniciarse hasta cerrar (`A10`) la anterior[cite: 1].

| Código | Visita | Ventana (desde `D0`) | Obligatorias (`X`) | Opcional (`O`) | Reglas clave de la visita |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **S** | Selecció | `-28` a `-1` | A01, A02, A03, A04, A05, A06, A08, A10 | A07 (Tau) | `A01` estrictamente primera; `A08` espera informes de `A03` (`D+2`), `A05` (`D+1`) y `A06` (`D+1`); `A07` en día distinto a `A06` y antes de `A10`; `S` cierra antes de iniciar `B` |
| **B** | Basal | `-2` a `+2` | A02, A03, A04, A08, A09, A10 | — | **Solo `A09` debe ocurrir exactamente en `D0`**; `A03` no requiere informe previo a `A08` |
| **W4** | Setmana 4 | `+24` a `+32` | A02, A03, A08, A09, A10 | — | Orden `A03 -> A02 -> A08 -> A09 -> A10` |
| **W8** | Setmana 8 | `+52` a `+60` | A02, A03, **A05**, A08, A09, A10 | — | RM de seguridad (`A05`, informe `08:00 D+1`) obligatoria antes de `A08` |
| **W12** | Setmana 12 | `+77` a `+91` | A02, A03, **A04**, A08, A09, A10 | — | Incluye neuropsicología (`A04`, 75 min + 15 min descanso) |
| **W16** | Setmana 16 | `+105` a `+119` | A02, A03, **A05**, A08, A09, A10 | — | RM de seguridad (`A05`, informe `08:00 D+1`) obligatoria antes de `A08` |
| **W20** | Setmana 20 | `+133` a `+147` | A02, A03, A08, A09, A10 | — | Misma estructura que `W4` |
| **W24** | Setmana 24 | `+158` a `+178` | A02, A03, **A04**, **A05**, A10 | A07 (Tau) | **Sin `A08` ni `A09`**; ningún informe bloquea `A10`[cite: 1] |

### Catálogo de actividades (`activitats.csv`)
Cada actividad consume simultáneamente un recurso de cada grupo requerido durante toda su duración clínica más el margen posterior de 10 minutos[cite: 1].

| ID | Procedimiento | Duración | Bloque recurso (+10m) | Grupos simultáneos | Edificio | Informe disponible (`R09`) | Nota operativa |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A01** | Consentiment informat | 30 min | **40 min** | `NEU` + `CONS` | A | — | Presencial; antes de cualquier otra actividad |
| **A02** | Visita neurològica | 45 min | **55 min** | `NEU` + `CONS` | A | — | Después de `A03`; revisa AE y ConMed desde `B` |
| **A03** | Constants i extracció | 30 min | **40 min** | `ENF` + `BOX` | A | `08:00` en `D+2` | Antes de `A02`; informe solo bloquea `A08` en `S` |
| **A04** | Avaluació neuropsicològica | 75 min | **85 min** | `NPS` + `SALA_NPS` | A | — | Descanso posterior de 15 min para el paciente |
| **A05** | RM cerebral | 50 min | **60 min** | `RM` + `SALA_RM` | **B** | `08:00` en `D+1` | Informe antes de `A08` en `S`, `W8` y `W16` |
| **A06** | PET amiloide | 120 min | **130 min** | `PET` + `SALA_PET` | **B** | `08:00` en `D+1` | Obligatorio en `S`; informe antes de `A08` |
| **A07** | PET tau | 120 min | **130 min** | `PET` + `SALA_PET` | **B** | *(no bloquea)* | Solo si aceptado y elegible; día distinto a `A06` |
| **A08** | Validació / autorització | 20 min | **30 min** | `NEU` + `CONS` | A | — | Presencial; tras `A02` y resultados exigidos |
| **A09** | Administració simulada | 120 min | **130 min** | `ENF` + `CADIRA` | A | — | Reserva continua 120 min; tras `A08`; en `B` en `D0` |
| **A10** | Tancament de visita | 20 min | **30 min** | `NEU` + `CONS` | A | — | Última actividad obligatoria de cada visita[cite: 1] |

### Reglas del motor (`regles.csv`) y lógica temporal exacta
* **R01 (Dura):** `A01` antes del resto de pruebas de selección; ninguna actividad de investigación antes del consentimiento.
* **R02 (Dura):** Ventanas inclusivas respecto a `D0`; en `B`, `A09` exactamente en `D0`; `D0` dentro del rango `[d0_min, d0_max]` del participante.
* **R03 (Dura):** En cada visita: `A03` antes de `A02`; `A08` después de `A02` y resultados requeridos; `A10` la última tras todas las actividades activadas.
* **R04 (Dura):** En `S`, `A08` tras informes de `A03`, `A05` y `A06`; PET amiloide obligatorio; `A10` cierra `S` antes de la primera actividad de `B`.
* **R05 (Dura):** En `B, W4, W8, W12, W16, W20`: `A08` tras `A02` y `A03`; `A09` tras `A08`; RM de `W8` y `W16` con informe antes de `A08`. `A03` de la misma visita no exige informe salvo en `S`.
* **R06 (Dura):** `A07` solo si elegible y aceptado; si está activado se completa antes de `A10`; PET amiloide (`A06`) y tau (`A07`) en días distintos.
* **R07 (Dura):** Sin solapamiento de participante ni de recurso. Toda nueva reserva exige que `[inicio, inicio + durada + 10]` quepa completamente en una franja `FREE` de cada recurso asignado.
* **R08 (Dura):** Entre dos actividades consecutivas `i -> j` del mismo participante en el mismo día, `inicio(j) >= fin(i) + max(descanso(i), traslado(i, j))`, con `descanso(A04) = 15 min` (0 en el resto) y `traslado = 5 min` dentro de A/A o B/B y `15 min` entre A y B (**tomar el máximo, no sumar**). La suma diaria de duraciones activas debe respetar `max_min_actius_dia`.
* **R09 (Dura):** Respetar la disponibilidad del participante y del acompañante (disponible en las mismas franjas del CSV); todas las actividades son presenciales; informes disponibles a las `08:00` en `D+2` (`A03`) y `D+1` (`A05`, `A06`).
* **R10 (Dura):** En reprogramación, conservar actividades completadas, liberar canceladas pendientes, mantener otras confirmadas si es posible y validar humanamente los cambios antes de aplicarlos.
* **R11 (Dura):** Si no hay solución válida, informar la causa exacta sin ampliar ventanas ni omitir actividades obligatorias automáticamente.
* **R12 (Dura):** Las visitas siguen el orden del SoA; no se inicia una visita hasta el cierre de la anterior.
* **P01 (Flexible):** Minimizar días presenciales, esperas, traslados, cambios sobre citas confirmadas y desviación respecto a `d0_preferit`, permitiendo comparar prioridades[cite: 1].

---

## 5. Análisis de Capacidad, Participantes y Cuellos de Botella

### Los 18 recursos hospitalarios (`recursos.csv` y `calendaris_2027.csv`)

| Grupo | Recursos | Días ISO habituales | Horario | Edif. | Capacidad efectiva y cuellos de botella |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NEU` | `NEU01`, `NEU02` | `NEU01`: 1–4; `NEU02`: 1, 3–5 | 08–14 / 09–15 | A | Solo 1 neurólogo martes y viernes; **`NEU02` ausente 2–13 ago** (sin neurólogos los viernes 6 y 13 ago) |
| `NPS` | `NPS01`, `NPS02` | `NPS01`: 1–3, 5; `NPS02`: 2–5 | 09–14 / 08–13 | A | **`NPS01` ausente 12–23 jul** (sin NPS los lunes 12 y 19 jul) |
| `ENF` | `INF01`, `INF02` | `INF01`: 1–5; `INF02`: 1–2, 4–5 | 08–14 | A | Solo 1 enfermera los miércoles (`INF01`) |
| `PET` + `SALA_PET` | `PET01`, `PET_SALA` | **Miércoles (3) y Viernes (5)** | 08–14 | **B** | **Cuello de botella #1:** 130 min/prueba -> máx. 2/día en jornadas completas, pero **solo 1/día** cuando `12:00–14:00` está `BUSY` (240 < 260 min) |
| `RM` + `SALA_RM` | `RM01`, `RM_SALA` | **Martes (2) y Jueves (4)** | 08–14 | **B** | **Cuello de botella #2:** 60 min/prueba -> máx. 6/día (4/día si `12:00–14:00` está `BUSY`); **cerrada 17 y 19 ago** |
| Salas Edificio A | `CON01–02`, `NPSALA01–02`, `BOX01–02`, `CAD01–02` | Lunes a Viernes (1–5) | 08–16 / 08–15 | A | 2 salas por grupo; fragmentación puntual por bloques `ACTIVITAT_EXTERNA`[cite: 1] |

### Los 10 participantes y trampas estructurales (`participants.csv` y `disponibilitat_participants.csv`)
El horizonte máximo de `NEURO-RUTA 02` termina el `2027-09-14` (`P010` con `d0_max = 2027-03-20` + 178 días). Siete participantes tienen algún extremo `d0_min` o `d0_max` en sábado, día en que no hay servicio de `ENF`/`CADIRA`[cite: 1].

| ID | `D0` pref (`min..max`) | Tau (`A07`) | Máx min/día | Días disponibles | Horario | Trampas y restricciones clave |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **P001** | Feb 15 (`Feb 13–18`) | **YES** | 240 | Lun–Vie | 08–15 | Tiene `AP001` (Feb 1) y `AP002` (Feb 2). Necesita 2 PET en `S` en días distintos (Feb 3–12) |
| **P002** | Feb 17 (`Feb 15–20`) | NO | 240 | Lun, Mié, Jue, Vie | 08–15 | Sin martes -> RM **solo jueves**. `acompanyant_nps = YES` |
| **P003** | Feb 22 (`Feb 20–25`) | **YES** | 240 | Mar–Vie | 08–14 | Sin lunes, hasta 14:00. 2 PET en `S` + 1 en `W24`. `W24` solapa cierre RM (17–19 ago) |
| **P004** | Feb 24 (`Feb 22–27`) | NO | 240 | Lun, Mar, Mié, Vie | 08–15 | Sin jueves -> RM **solo martes**. `W24` solapa cierre RM (17–19 ago) |
| **P005** | Mar 01 (`Feb 27–Mar 4`) | **YES** | 240 | Lun, Mar, Jue, Vie | 08–15 | **Trampa PET crítica:** sin miércoles + Tau -> debe encajar `A06` y `A07` de `S` **solo en viernes distintos** |
| **P006** | Mar 03 (`Mar 1–6`) | NO | **180** | Lun–Vie | 08–14 | **Trampa límite diario:** `180 min/día` impide hacer ninguna visita de administración (`235 min`) ni `W24` (`220 min`) en 1 día. `acompanyant_nps = YES` |
| **P007** | Mar 08 (`Mar 6–11`) | NO | 240 | Lun, Mié, Jue, Vie | 08–15 | Sin martes -> RM **solo jueves** |
| **P008** | Mar 10 (`Mar 8–13`) | **YES** | 240 | Mar–Vie | 08–15 | Sin lunes. 2 PET en `S` + 1 en `W24` |
| **P009** | Mar 15 (`Mar 13–18`) | NO | 240 | Lun, Mar, Mié, Vie | 08–14 | Sin jueves -> RM **solo martes**, hasta 14:00 |
| **P010** | Mar 17 (`Mar 15–20`) | NO | 240 | Lun, Mar, Jue, Vie | 08–15 | Sin miércoles -> PET `A06` **solo viernes**[cite: 1] |

### Mínimos estructurales de días presenciales por visita
* **S (Selección):** Mínimo **3 días** para todos (RM mar/jue + PET mié/vie + espera de informes `D+1`/`D+2` antes de `A08 -> A10`).
* **B (Basal) y W12:** Suman `310 min` activos (> `240 min`) -> mínimo **2 días** para los 10 participantes (ventana de `B` muy estrecha: 5 días naturales).
* **W8 y W16:** Exigen informe de RM (`D+1`) antes de `A08 -> A09 -> A10` -> mínimo **2 días** para todos.
* **W4 y W20:** Suman `235 min` activos -> **1 día** posible para 9 participantes; mínimo **2 días** para `P006`.
* **W24:** `220 min` sin Tau (`340 min` con Tau) -> **1 día** posible sin Tau (salvo `P006`); mínimo **2 días** para `P006` y para los 4 participantes con Tau (RM mar/jue frente a PET mié/vie)[cite: 1].

---

## 6. Escenarios de Validación (`E01`–`E12`) y Datos de Visita

### Escenarios codificados (`incidencies.csv` — aplicar de forma independiente sobre la base)

| ID | `trigger_at` | Acción exacta | Caso límite / Resultado esperado |
| :--- | :--- | :--- | :--- |
| **E01** | `2027-02-01 12:00` | Bloquear `RM01` el `2027-02-02` `09:00–13:00`; cancelar y liberar `AP002` (`RM01` + `RM_SALA`) | `AP001` (`Feb 1 09:00`) ya está **completada** y no puede modificarse (`R10`). Como el bloqueo no es de día completo, `Feb 2 08:00–08:50` y `13:00–13:50` siguen siendo opciones válidas además de `Feb 4` |
| **E02** | `2027-01-31 12:00` | `P001` cancela `AP001` (`Feb 1 09:00–09:30`); liberar y reprogramar `A01` antes de cualquier otra prueba | Replanificar `A01` en otro hueco de `Feb 1` (evitando la franja cancelada) o `Feb 2 08:00–08:30` (fin + 15 min traslado A->B = `08:45 <= 09:00`) permite mantener `AP002` intacta (`R01 + R10`) |
| **E03** | `2027-02-01 08:00` | Bloquear `PET01` toda la jornada del `2027-02-03` (`08:00–14:00`) | Elimina 2 franjas de PET al inicio de febrero, tensionando el screening de `P001–P004` |
| **E04** | `2027-02-01 08:00` | Añadir `+3` días naturales a la disponibilidad del informe de RM de selección de `P001` | Informe pasa de `D+1` a **`D+4 08:00`** (si `AP002` sigue en `Feb 2`, el informe llega `Feb 6 08:00`, retrasando `A08`) |
| **E05** | `2027-02-01 08:00` | Sustituir disponibilidad de `P003` por **martes y viernes `08:00–12:00`** | **Inviable matemáticamente en Basal (`B`):** el único mar/vie dentro de `[Feb 20..25]` es `Feb 23` -> fuerza `D0 = Feb 23` -> la ventana `B` `[Feb 21..25]` solo tiene 1 día hábil para `P003` (`240 min`) frente a `310 min` obligatorios (`R08`, `R09`, `R11`) |
| **E06** | `2027-02-01 08:00` | Bloquear todo el grupo `PET` del `2027-02-01` al `2027-03-31` (`08:00–14:00`) | **Inviable matemáticamente para los 10 participantes:** bloquea todas las ventanas de selección para el PET amiloide obligatorio (`A06`), disparando alerta de saturación obligatoria (`R11`)[cite: 1] |

### Escenarios conceptuales de gestión, modularidad y visita (`E07`–`E12`)

| ID | Situación simulada | Respuesta esperada del sistema |
| :--- | :--- | :--- |
| **E07** | Un responsable de neuropsicología modifica una franja futura que afecta a una cita propuesta | Verificar permisos, actualizar disponibilidad, registrar cambio en auditoría y marcar conflicto sin permitir confirmar |
| **E08** | No se ha actualizado la disponibilidad del mes siguiente | Mostrar estado de información desactualizada, enviar recordatorio al responsable y escalar a coordinación si persiste |
| **E09** | Las necesidades previstas de PET obligatorio superan la capacidad disponible en las ventanas | Alerta preventiva con recurso limitante, periodo, participantes/ventanas en riesgo y capacidad adicional estimada |
| **E10** | `P001` solicita cambiar una cita confirmada mediante el canal de contacto simulado | Mostrar alternativas válidas; mantener la cita confirmada hasta validación humana o cancelación confirmada; actualizar y notificar |
| **E11** | Se incorpora un nuevo estudio ficticio con otras visitas y requisitos compartiendo los mismos 18 recursos | Añadir protocolo como configuración independiente (ID y versión) y detectar conflictos cruzados entre estudios |
| **E12** | Se completa una visita de demostración con `AE01` activo y `AE02` cerrado | Recuperar `AE01` como pendiente de revisión, conservar `AE02` en historial y generar la plantilla para la visita siguiente[cite: 1] |

### Datos clínicos de demostración (`registre_clinic_demo.csv` para `E12`)
* **`AE01`** (`Cefalea simulada`, `ACTIU`): se recupera como pendiente de revisión en la visita siguiente (`B`).
* **`AE02`** (`Molèstia simulada`, `TANCAT`): permanece archivado en el historial sin mostrarse como pendiente.
* **`CM01`** (`Medicament fictici A`, `VIGENT`): se recupera para revisión de medicación concomitante.
* **`NPS01`** (`Puntuació sintètica 23`, `REGISTRAT`): se recupera como referencia cognitiva previa.

---

## 7. Arquitectura Técnica Recomendada

### Motor de planificación exacto (Python + Google OR-Tools CP-SAT)
* **Discretización:** Bloques de 5 minutos (todas las duraciones `20/30/45/50/75/120`, márgenes `10`, traslados `5/15` y descansos `15` son múltiplos exactos de 5).
* **Formulación:** Variables `D0[p]`, día e inicio por `(p, v, a)`, intervalos opcionales por par de recursos compatibles y franja `FREE` (`durada + 10` dentro de `FREE` + `AddNoOverlap` por recurso), dependencias de informes (`day[A08] >= day[A03]+2`, `day[A05]+1`, `day[A06]+1`), ordenación intradía con `max(descanso, traslado)` y límite diario `max_min_actius_dia[p]`.
* **Comparativa multiobjetivo (`P01`):** Ejecutar 3 perfiles seleccionables (*Primera fecha posible*, *Mínimo días presenciales y esperas*, *Mínimo impacto en citas confirmadas*) para que coordinación compare métricas antes de aprobar.
* **Diagnóstico automático de inviabilidad (`R11`):** Usar literales de suposición (`AddAssumptions` + `SufficientAssumptionsForInfeasibility`) para identificar la causa exacta de bloqueo y traducirla a lenguaje clínico claro.
* **Validador independiente:** Script separado que verifica `R01–R12` sobre cualquier JSON de agenda antes de mostrarla o aprobarla.

### Stack unificado de aplicación
* **Backend + Solver:** **Python + FastAPI + OR-Tools CP-SAT**, con persistencia ligera en **SQLite** o estado en memoria respaldado por snapshots JSON de los CSV base para reiniciar escenarios en un clic.
* **Frontend + App Móvil:** **React (Vite) + Tailwind CSS** en un único repositorio con dos vistas principales:
  * `/coordinator`: Panel de Control (estética clara inspirada en `dashboard_control_AACC.png`[cite: 2]), selector de rol (`Coordinación`, `Resp. NPS`, `NEU01`, `P001`), radar semanal de saturación `PET`/`RM`, simulador 1-clic de `E01–E06`, log de auditoría, importador de protocolos (`E11`) y timeline prospectivo por paciente (inspirado en `dashboard_pacient_AACC.png`[cite: 3]).
  * `/patient`: **PWA móvil** accesible desde un teléfono real durante la demo, con diseño cognitivamente accesible, confirmación/cancelación, solicitud de cambio y espacio de preguntas frecuentes con derivación humana[cite: 1].

---

## 8. Hoja de Ruta por Fases (Plan de Ejecución Orientativo)

### Fase 1 — Cimientos y contrato JSON (horas 0–3, estimación orientativa)
* **Marta + Aftab:** Parsear todos los CSV (`utf-8-sig`) hacia un esquema genérico independiente de `NEURO-RUTA 02`, validar el estado base (`2027-01-31 00:00`, `AP001`, `AP002`) y congelar los contratos JSON compartidos (`ProtocolConfig`, `ScheduleProposal`, `ConflictReport`, `CapacityAlert`).
* **Sandra:** Bocetar los flujos y wireframes de las 4 pantallas críticas (Panel de Coordinación, Timeline Prospectivo del Paciente, Simulador de Incidencias/Alternativas y Vista Móvil del Participante).
* **Víctor:** Montar la base React + Tailwind con datos *mock* y el selector de roles (`Coordinación`, `Resp. Neuropsicología`, `NEU01`, `P001`)[cite: 1].

### Fase 2 — Núcleo prioritario: Vías 01 y 02 (horas 3–10, estimación orientativa)
* **Aftab:** Generar agendas válidas para los 10 participantes respetando `R01–R12` (incluyendo los casos límite `P005` y `P006`), implementar los 3 perfiles de optimización (`P01`) y validar `E01–E06` con pruebas automatizadas.
* **Marta:** Integrar el solver en FastAPI junto al control de permisos RBAC (`E07`), flujo *Propuesta -> Validación humana -> Commit + Auditoría*, reset de sandbox y alertas de calendario desactualizado (`E08`).
* **Víctor:** Conectar el Control Tower, el Timeline prospectivo y la PWA móvil `/patient` (`E10`) a los endpoints reales de FastAPI.
* **Sandra:** Crear los archivos de un **2.º ensayo ficticio** (p. ej., `TAU-PROTECT-01`, compartiendo los mismos 18 recursos) para `E11`, redactar avisos/FAQs logísticos y especificar los campos de la visita `E12`[cite: 1].

### Fase 3 — Diferenciadores de alto impacto (horas 10–18, estimación orientativa)
* **Radar preventivo de saturación (`E09`):** Gráfico semanal de demanda prevista frente a franjas `FREE` de `PET` y `RM`, indicando ventanas en riesgo y capacidad adicional estimada.
* **Carga en vivo de nuevo protocolo (`E11`):** Funcionalidad de importación para subir el 2.º ensayo en directo y visualizar al instante conflictos y consumo compartido de recursos.
* **Módulo ligero de Visita (`E12` — Vía 03):** Al abrir la visita Basal de `P001`, generar el formulario dinámico desde el SoA recuperando `AE01` (`ACTIU`), `CM01` (`VIGENT`) y `NPS01`, dejando `AE02` (`TANCAT`) en el historial desplegable y generando un borrador editable de curso clínico[cite: 1].

### Fase 4 — Congelación, validación y ensayo de demo (últimas 3–4 horas, estimación orientativa)
* **Congelar nuevas funcionalidades** y ejecutar el validador independiente de Aftab sobre todos los escenarios para verificar cumplimiento íntegro de `R01–R12`.
* **Guion recomendado de demo (3–5 minutos, conducido por Sandra con soporte técnico):**
  1. Mostrar el Control Tower con los 10 participantes y el radar preventivo de saturación `PET` (`E09`).
  2. Disparar `E01` (avería RM) -> comparar alternativas -> aprobar como Coordinación -> mostrar el registro en auditoría.
  3. Disparar `E05` o `E06` -> enseñar el diagnóstico claro de inviabilidad sin relajar restricciones duras (`R11`).
  4. Enseñar en un móvil real la vista `/patient` de `P001` solicitando un cambio (`E10`) y su llegada a la cola de validación de Coordinación.
  5. Importar el 2.º protocolo (`E11`) para demostrar adaptabilidad y cerrar enseñando la plantilla clínica de visita con `AE01`/`AE02` (`E12`)[cite: 1].