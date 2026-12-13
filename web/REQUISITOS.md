# Dónde está cada requisito en la web

Recorre los 121 requisitos de «Checklist por usuario NEURO-RUTA» (111 del enunciado y 10 añadidos por el equipo) y dice en qué pantalla y en qué fichero de `web/` está cada uno. Estado a 13-12-2026, en la rama `final`.

**En `npm run demo` con entorno Python (`.venv`), el cálculo de alternativas y la validación de reglas `R01–R12` corren en directo sobre el motor CP-SAT (`backend/app/main.py`).** El estado de la sesión, el portal y los avisos siguen viviendo en memoria en el servidor Node; si no hay Python, se usan las alternativas preparadas como plan B.

## Cómo leerlo

| Estado | Significa |
|---|---|
| Sí | Se puede ver y usar en la web |
| Parcial | Está, pero falta algo que se indica |
| Motor | La web enseña el resultado y lo cumple el motor. Con `npm run demo` y el motor activo, se comprueba en cada alternativa y en cada cita que se mueve o se crea |
| No | No está en la web |

Las rutas son relativas a la dirección de la web, por ejemplo `http://127.0.0.1:5200/agenda` con `npm run demo`. Se entra con el rol Coordinació si no se dice otro. `/el-meu-dia` solo se abre con la entrada Neurologia 1. «Ficha» es `/participants/P001`. En el portal (`/pacient`) se entra como P001 si no se dice otro.

## Resumen

| Parte | Sí | Parcial | Motor | No | Total |
|---|---|---|---|---|---|
| A. Paciente y familia | 11 | 3 | 0 | 0 | 14 |
| B. Equipo médico | 51 | 27 | 10 | 3 | 91 |
| C. Común a toda la plataforma | 10 | 5 | 0 | 1 | 16 |
| **Total** | 72 | 35 | 10 | 4 | 121 |

**Lo que falta y más se nota**

- **Avisos fuera de la web (2.25, 2.32):** no se envía ningún SMS ni correo, y el teléfono es de ejemplo (2.39).
- **Importar Excel o CSV (4.2):** no está.
- **Textos del portal:** preparación, preguntas y documentos son de ejemplo. Los tiene que validar el equipo clínico y, cuando toque, el promotor y el comité ético.
- **Disponibilidad (1.4, 1.8, 1.23):** se puede cerrar una franja, pero no abrirla.
- **Versiones del protocolo (1.35):** no se puede cargar una enmienda.
- **Lo que solo vive en la página (1.5, 1.6, M+2):** las bajas de `/metges`, las averías marcadas en las tarjetas de `/capacitat`, los registros de visita de la ficha y los accesos no se comparten con los otros aparatos ni mueven la agenda. Se pierden al recargar.
- **Sin ver en la demo:** E02, E04 y E06 tienen prueba en el motor, pero no pantalla.

## A. Paciente y familia

El recorrido E10 se probó con un móvil real el 12-12-2026, antes de añadir Diari, Xat, Família, Material adjunt, Dispositius y El meu estudi. El resto se ha comprobado con pruebas automáticas y con un navegador a tamaño de móvil: **falta repasarlo en el móvil real**.

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 2.30 | Canal para participantes | Sí | `/pacient`: entrada propia con Inici, Visites, Diari y Xat (un familiar ve Inici, Visites y Ajuda). Pensada para el móvil; también va en ordenador. | [routes.tsx](src/portal/routes.tsx), [layout.tsx](src/portal/layout.tsx) |
| 2.31 | Acceso del participante a su agenda | Sí | `/pacient` y `/pacient/visites`: próxima visita, en qué punto del estudio está, lista por meses o calendario, y detalle de cada día. Se puede imprimir y guardar en el calendario o en Google Calendar (sin decir qué pruebas son). | [home-screen.tsx](src/portal/home-screen.tsx), [visits-screen.tsx](src/portal/visits-screen.tsx), [visit-screen.tsx](src/portal/visit-screen.tsx) |
| 2.32 | Recordatorios de citas | Parcial | `/pacient`, «Recordatoris»: de 2 a 7 días antes y la víspera, dentro de la app. El SMS solo se enseña como ejemplo: no se envía nada fuera. | [notices.tsx](src/portal/notices.tsx) |
| 2.33 | Confirmación de citas | Sí | «Confirmo que vindré», en Inici y en el detalle, para el día entero y se puede deshacer. La cita se pone en verde en la agenda del equipo en unos 2 segundos. | [confirm-visit.tsx](src/portal/confirm-visit.tsx), [appointment-panel.tsx](src/features/agenda/appointment-panel.tsx) |
| 2.34 | Cancelación de citas | Sí | «No puc venir», «Anul·lar la visita»: todo el día o una sola prueba. La cita se mantiene hasta que coordinación confirma la anulación en `/imprevistos`. | [request-screen.tsx](src/portal/request-screen.tsx), [decision-form.tsx](src/features/incidents/decision-form.tsx) |
| 2.35 | Solicitud de reprogramación por el participante | Sí | «No puc venir»: cambiar el día o la hora, de todo el día o de una sola prueba, con motivo y preferencias. El aviso por WhatsApp es simulado. Con `npm run demo` y el motor Python activo, calcula hasta 3 alternativas válidas en directo para cualquier visita de P001–P010. Sin motor, usa las preparadas para W4 de P001. | [request-screen.tsx](src/portal/request-screen.tsx), [request-status.tsx](src/portal/request-status.tsx) |
| 2.36 | Instrucciones logísticas | Sí | Detalle de la visita: hora de llegada, dirección, metro, plano, Google Maps, qué es cada prueba, cuándo avisar antes, ayuno, medicamentos, qué llevar y acompañante. Son textos de ejemplo: los tiene que validar el equipo clínico. | [visit-screen.tsx](src/portal/visit-screen.tsx), [building-map.tsx](src/portal/building-map.tsx) |
| 2.37 | Consultas / chatbot con información autorizada | Sí | `/pacient/xat`, «Preguntes freqüents» (`/pacient/ajuda` para un familiar): buscador sobre un catálogo cerrado de 14 respuestas, cada una con quién la autorizó y cuándo. No hay IA que redacte. Textos de ejemplo. | [help-screen.tsx](src/portal/help-screen.tsx), [faq.ts](src/portal/faq.ts) |
| 2.38 | Derivar dudas clínicas al equipo | Sí | Si la pregunta es clínica o no está en el catálogo, no responde y ofrece enviarla al equipo. También se puede escribir en `/pacient/xat`, «Equip mèdic», con tema y dictado. La respuesta llega a «Els seus missatges». Se reconoce por palabras: puede no detectar alguna. | [chat-screen.tsx](src/portal/chat-screen.tsx), [faq.ts](src/portal/faq.ts), [messages-tab.tsx](src/features/participants/messages-tab.tsx) |
| 2.39 | Vía de contacto humano | Parcial | «Trucar», en todas las pantallas: Unitat, CAP y contacto de emergencia. Los teléfonos del centro son de ejemplo y no llaman. | [components.tsx](src/portal/components.tsx) |
| 2.40 | Compartir solo material autorizado | Sí | `/pacient/material` (`/pacient/ajuda` para un familiar), con versión. Lo no autorizado no sale de la API. Documentos de ejemplo. | [help-screen.tsx](src/portal/help-screen.tsx), [portal.ts](src/mocks/portal.ts) |
| P+1 | Acceso con usuario propio | Parcial | `/pacient/entrar`: código y contraseña, o código por SMS simulado, y cada uno ve solo lo suyo. Es una entrada de demostración, con la misma contraseña para todos: en real hace falta identificación fuerte y HTTPS. | [login-screen.tsx](src/portal/login-screen.tsx), [portal.ts](src/mocks/portal.ts) |
| P+2 | Diario del día a día | Sí | `/pacient/diari`: qué ha cambiado, cuánto le afecta y texto, escrito o dictado. Si es grave, le pide que llame. El equipo lo marca como revisado en la ficha. | [diary-screen.tsx](src/portal/diary-screen.tsx), [messages-tab.tsx](src/features/participants/messages-tab.tsx) |
| P+3 | Acceso para familiares con permisos | Sí | `/pacient/familia`: se añade en tres pasos, con nombre, teléfono y contacto de emergencia. Tres permisos, quitar el acceso e historial. Se cumplen en la API en cada petición. El familiar nunca ve el diario, las consultas, los documentos, la medicación ni los dispositivos. | [family-screen.tsx](src/portal/family-screen.tsx), [portal.ts](src/mocks/portal.ts) |

**Fuera del checklist, también está en el portal:**

- **Material adjunt** (`/pacient/material`): el paciente adjunta informes o pruebas y el equipo los confirma en la ficha. Solo se guarda el nombre del fichero, no el contenido, y la comprobación de seguridad es simulada. La receta electrónica es de ejemplo.
- **Dispositius** (`/pacient/dispositius`): apunta los aparatos que usa y el equipo los acepta. La app no se conecta a ninguno.
- **El meu estudi** (`/pacient/estudi`): tratamiento, equipo, lugares, pruebas, estudios anteriores y buscador con filtros. Datos de ejemplo.
- **Dictado por voz:** solo funciona con HTTPS o en `localhost`, y el navegador puede enviar el audio a su proveedor. Antes de usarlo con pacientes reales hay que revisarlo con protección de datos. Si no está disponible, la app sugiere el micrófono del teclado.

## B. Equipo médico

### Panel de control, datos de entrada

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 1.1 | Panel centralizado y compartido de todos los ensayos | Parcial | `/` Centre de control: lo importante de un vistazo, lo que pide acción y los pasos del día de cada perfil. Selector de estudio en la cabecera. Con `npm run demo`, todos los aparatos comparten los datos y se actualizan solos. Faltan el backend real y guardar los datos: se pierden al parar el servidor. | [control-screen.tsx](src/features/control/control-screen.tsx), [coordination-overview.tsx](src/features/control/coordination-overview.tsx) |
| 1.2 | Cargar protocolos y versiones del SoA | Parcial | `/estudis/importar`: petición de inclusión (simulada), o «pugeu-lo i reviseu-ne l'encaix» para subir el protocolo en JSON. No se puede subir otra versión de un estudio activo. | [import-screen.tsx](src/features/studies/import-screen.tsx) |
| 1.3 | Registrar participantes y su fase | Parcial | `/participants` y la ficha enseñan la fase y permiten filtrar. No hay alta de participantes ni cambio de fase. | [participant-list-screen.tsx](src/features/participants/participant-list-screen.tsx), [participant-screen.tsx](src/features/participants/participant-screen.tsx) |
| 1.4 | Gestionar calendarios | Parcial | `/agenda`: se crea una cita en un hueco libre, se mueve arrastrando y se anula. El responsable de sección cierra franjas en `/capacitat`. No se pueden abrir franjas nuevas. | [agenda-screen.tsx](src/features/agenda/agenda-screen.tsx), [new-appointment-dialog.tsx](src/features/agenda/new-appointment-dialog.tsx), [block-dialog.tsx](src/features/capacity/block-dialog.tsx) |
| 1.5 | Gestionar profesionales | Parcial | `/metges`: bajas, volumen de trabajo y reparto de pacientes. Es de demostración: se queda en esa página y **no mueve citas**. Para que una ausencia recalcule la agenda hay que cerrar la franja desde su sección. | [doctors-screen.tsx](src/features/doctors/doctors-screen.tsx), [block-dialog.tsx](src/features/capacity/block-dialog.tsx) |
| 1.6 | Gestionar equipamientos (RM, PET) | Parcial | `/capacitat`: ocupación de PET y RM, por día y por semanas. «Avaria o tancament el dia» solo señala las citas en esa página: la que abre un imprevisto es «Editar franges», del responsable de sección. | [equipment-groups.tsx](src/features/capacity/equipment-groups.tsx), [capacity-radar.tsx](src/features/capacity/capacity-radar.tsx) |
| 1.7 | Gestionar espacios | Parcial | `/capacitat`: ocupación de consultas, salas, boxes y sillas, con mover y anular. `/agenda`, fila «Espais». No se puede cerrar una sala para que la agenda lo tenga en cuenta. | [equipment-groups.tsx](src/features/capacity/equipment-groups.tsx), [day-grid.tsx](src/features/agenda/day-grid.tsx) |
| 1.8 | Registrar disponibilidades de recursos | Parcial | `/capacitat` con el rol Responsable Metge, «Editar franges»: solo cerrar, con motivo. | [block-dialog.tsx](src/features/capacity/block-dialog.tsx) |
| 1.9 | Registrar incidencias | Parcial | Cerrar una franja con citas abre un imprevisto. No hay formulario general (resultado tardío, retirada del consentimiento). E01 ya está en los datos; E05 se añade desde `/entrar`. | [block-dialog.tsx](src/features/capacity/block-dialog.tsx), [login.tsx](src/app/login.tsx) |

### Panel de control, salidas

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 1.10 | Agenda por estudio | Sí | `/agenda?per=study`, o el selector de estudio de la cabecera. | [agenda-screen.tsx](src/features/agenda/agenda-screen.tsx), [rows.ts](src/features/agenda/rows.ts) |
| 1.11 | Agenda por participante | Sí | `/agenda?per=participant`, y la línea temporal de `/participants/P001`. | [rows.ts](src/features/agenda/rows.ts), [timeline.tsx](src/features/participants/timeline.tsx) |
| 1.12 | Agenda por profesional | Sí | `/agenda?per=staff`. El profesional tiene además `/el-meu-dia`. | [rows.ts](src/features/agenda/rows.ts), [my-day-screen.tsx](src/features/my-day/my-day-screen.tsx) |
| 1.13 | Lista de actividades pendientes | Parcial | Ficha: la tabla de pruebas y la de la visita («Pendent», «Per programar» en `/participants/P004`). El Centre de control reúne lo que pide acción, pero no hay una lista global de pruebas. | [visit-tab.tsx](src/features/participants/visit-tab.tsx) |
| 1.14 | Estado de las visitas y sus resultados | Sí | Ficha: tabla de la visita, «Historial de visites» y resultados. | [visit-tab.tsx](src/features/participants/visit-tab.tsx), [participant-tabs.tsx](src/features/participants/participant-tabs.tsx) |
| 1.15 | Ventanas temporales de cada visita | Sí | Ficha, línea temporal. También en el panel de la cita y en la tabla de `/estudis`. | [timeline.tsx](src/features/participants/timeline.tsx), [appointment-panel.tsx](src/features/agenda/appointment-panel.tsx), [soa-table.tsx](src/features/studies/soa-table.tsx) |
| 1.16 | Alternativas de programación | Sí | `/imprevistos/INC-E01`: hasta tres, en columnas. | [alternatives.tsx](src/features/incidents/alternatives.tsx) |
| 1.17 | Conflictos | Sí | `/agenda?dia=2027-02-02`: citas en rojo con icono y aviso arriba. También en Centre de control y en la ficha. | [agenda-screen.tsx](src/features/agenda/agenda-screen.tsx), [rows.ts](src/features/agenda/rows.ts) |

### Cambios

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 1.18 | Historial de modificaciones | Sí | `/registre`, con filtros y CSV. Ficha, «Historial de canvis». | [audit-screen.tsx](src/features/audit/audit-screen.tsx), [participant-tabs.tsx](src/features/participants/participant-tabs.tsx) |
| 1.19 | Cada cambio guarda responsable, fecha y motivo | Sí | `/registre`, panel de detalle. El motivo es obligatorio al aprobar, rechazar, mover una cita y cerrar una franja. | [audit-detail.tsx](src/features/audit/audit-detail.tsx), [decision-form.tsx](src/features/incidents/decision-form.tsx), [move-dialog.tsx](src/features/agenda/move-dialog.tsx), [block-dialog.tsx](src/features/capacity/block-dialog.tsx) |
| 1.20 | Estado de validación de cada cambio | Sí | `/registre`, «Validació humana». | [audit-detail.tsx](src/features/audit/audit-detail.tsx) |
| 1.21 | Repercusiones sobre citas y recursos | Sí | Antes de decidir: «Què canvia amb…» en el imprevisto y citas afectadas al cerrar una franja. Después: «Impacte» en `/registre`. | [alternatives.tsx](src/features/incidents/alternatives.tsx), [block-dialog.tsx](src/features/capacity/block-dialog.tsx), [audit-detail.tsx](src/features/audit/audit-detail.tsx) |
| 1.22 | Las visitas completadas alimentan el seguimiento | Sí | Al validar en `/el-meu-dia`, la cita pasa a «Feta», los AE van a la ficha y queda en el registro. | [visit-form.tsx](src/features/my-day/visit-form.tsx), [participant-tabs.tsx](src/features/participants/participant-tabs.tsx) |

### Permisos

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 1.23 | Responsable de sección: actualiza sus recursos | Parcial | `/capacitat` con el rol Responsable Metge (neuropsicología): solo puede editar su sección. Está limitado a cerrar franjas. | [permissions.ts](src/app/permissions.ts), [sections-table.tsx](src/features/capacity/sections-table.tsx) |
| 1.24 | Coordinación: consulta y modifica todas las agendas | Sí | `/agenda`: clic en una cita y «Moure a mà», o arrastrarla. | [move-dialog.tsx](src/features/agenda/move-dialog.tsx), [permissions.ts](src/app/permissions.ts) |
| 1.25 | Coordinación: resuelve conflictos y valida propuestas | Sí | `/imprevistos/INC-E01`, barra inferior. Solo aparece con ese rol. | [decision-form.tsx](src/features/incidents/decision-form.tsx) |
| 1.26 | Profesional: consulta solo su actividad | Sí | Entrada «Neurologia 1»: `/el-meu-dia`, `/agenda` y `/participants` enseñan solo lo suyo, y la API lo comprueba. | [permissions.ts](src/app/permissions.ts), [state.ts](src/mocks/state.ts), [my-day-screen.tsx](src/features/my-day/my-day-screen.tsx) |

### Alertas internas

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 1.27 | Recordatorio si falta actualizar la disponibilidad | Parcial | `/imprevistos`: «Enviar recordatori» a Neuropsicologia (E08). Es manual y el envío es simulado. No escala si persiste. | [incident-row.tsx](src/features/incidents/incident-row.tsx), [sections-table.tsx](src/features/capacity/sections-table.tsx) |
| 1.28 | Aviso ante cambios | Sí | La campana y los avisos de la cabecera: imprevistos, bajas y cambios por comprobar. Cada persona marca en `/canvis` los que ha visto. | [notices.tsx](src/app/notices.tsx), [alert-symbols.tsx](src/app/alert-symbols.tsx), [changes-screen.tsx](src/features/control/changes-screen.tsx) |
| 1.29 | Aviso ante colisiones | Sí | Centre de control, la campana y el aviso rojo de `/agenda`. | [control-screen.tsx](src/features/control/control-screen.tsx), [notices.tsx](src/app/notices.tsx), [agenda-screen.tsx](src/features/agenda/agenda-screen.tsx) |
| 1.30 | Aviso de pruebas pendientes | Parcial | La ficha indica «Espera 3 informes» (P001) y lo que falta por programar (P004). No genera un aviso. | [visit-tab.tsx](src/features/participants/visit-tab.tsx) |
| 1.31 | Aviso de problemas de capacidad | Sí | `/capacitat`: huecos de PET y participantes en riesgo. | [capacity-radar.tsx](src/features/capacity/capacity-radar.tsx), [risks.tsx](src/features/capacity/risks.tsx) |
| 1.32 | Priorizar alertas y hacer seguimiento | Parcial | Salen ordenadas por urgencia y se ve quién se encarga de una acción. No se puede cambiar la prioridad ni asignar un responsable. | [incident-list-screen.tsx](src/features/incidents/incident-list-screen.tsx), [suggested-actions.tsx](src/features/incidents/suggested-actions.tsx) |

### Escalabilidad

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 1.33 | Muchos ensayos pequeños a la vez | Parcial | Dos estudios comparten agenda y recursos (NEURO-RUTA 02 y uno de ejemplo, 16 pacientes) y hay un tercero por activar. No se ha probado con 12. La capacidad no distingue aún el estudio. | [study-select.tsx](src/app/study-select.tsx), [rows.ts](src/features/agenda/rows.ts) |
| 1.34 | Añadir un estudio sin reconstruir la herramienta | Sí | `/estudis/importar?fitxer` en tres pasos, con los equipos compartidos (E11). Ejemplo: `public/memo-pilot-01.json`. | [import-screen.tsx](src/features/studies/import-screen.tsx), [shared-resources.tsx](src/features/studies/shared-resources.tsx) |
| 1.35 | Enmiendas y nuevas versiones del protocolo | No | Se ve la versión de cada estudio y de cada participante, pero no se puede cargar una nueva de un estudio activo. | [studies-screen.tsx](src/features/studies/studies-screen.tsx) |
| 1.36 | Protocolo configurable, no fijo en el código | Sí | Visitas, pruebas, ventanas y reglas llegan de la API. `/estudis` las pinta para cualquier estudio. | [soa-table.tsx](src/features/studies/soa-table.tsx), [contract.ts](src/api/contract.ts) |

### Planificación

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 2.1 | Respetar las ventanas del protocolo | Motor | Se ven en el panel de la cita y en la línea temporal. R02 sale en las comprobaciones de cada alternativa. | [appointment-panel.tsx](src/features/agenda/appointment-panel.tsx), [timeline.tsx](src/features/participants/timeline.tsx), [alternatives.tsx](src/features/incidents/alternatives.tsx) |
| 2.2 | Respetar la duración de cada procedimiento | Motor | Al mover una cita, la hora final sale sola y no se puede editar. | [move-dialog.tsx](src/features/agenda/move-dialog.tsx) |
| 2.3 | Respetar el orden de las pruebas | Motor | R03 y R12 en las comprobaciones de cada alternativa. | [alternatives.tsx](src/features/incidents/alternatives.tsx) |
| 2.4 | Respetar los requisitos previos | Motor | Panel de la cita, «Cal abans de». Ficha, «Espera 3 informes». | [appointment-panel.tsx](src/features/agenda/appointment-panel.tsx), [visit-tab.tsx](src/features/participants/visit-tab.tsx) |
| 2.5 | Distinguir obligatorios y opcionales | Sí | `/estudis`: punto lleno o vacío, con leyenda. Ficha, dato «PET tau». | [soa-table.tsx](src/features/studies/soa-table.tsx), [participant-screen.tsx](src/features/participants/participant-screen.tsx) |
| 2.6 | Respetar descansos | Motor | R08 en las comprobaciones. `/agenda` dibuja el margen de 10 minutos tras cada cita. | [alternatives.tsx](src/features/incidents/alternatives.tsx), [day-grid.tsx](src/features/agenda/day-grid.tsx) |
| 2.7 | Disponibilidad del participante | Motor | En E05 se ve qué días puede venir. La ficha aún no enseña su disponibilidad semanal, aunque el contrato la incluye. | [cause-panel.tsx](src/features/incidents/cause-panel.tsx) |
| 2.8 | Disponibilidad del acompañante | Motor | La ficha solo indica si hace falta en las pruebas de memoria. | [participant-screen.tsx](src/features/participants/participant-screen.tsx) |
| 2.9 | Cruzar profesionales, equipos y espacios | Sí | `/agenda` muestra los tres. «Moure a mà» comprueba las 12 reglas (`R01–R12`) contra el motor en `npm run demo` (o `R07` si el motor no está activo). | [move-dialog.tsx](src/features/agenda/move-dialog.tsx), [agenda-screen.tsx](src/features/agenda/agenda-screen.tsx) |
| 2.10 | Estado y fase del participante | Motor | La ficha y la lista enseñan fase y recorrido. | [participant-screen.tsx](src/features/participants/participant-screen.tsx), [participants-table.tsx](src/features/participants/participants-table.tsx) |
| 2.11 | Encontrar citas válidas sin supervisión constante | Sí | El motor CP-SAT calcula alternativas en directo en peticiones de cambio, cierres de franja y «Tornar a calcular» (y mantiene las preparadas como respaldo). | [incident-screen.tsx](src/features/incidents/incident-screen.tsx) |

### Comparación de alternativas

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 2.12 | Primera fecha posible | Sí | `/imprevistos/INC-E01`: alternativa «Primera data possible» y fila «Última ressonància feta». | [metrics.ts](src/features/incidents/metrics.ts) |
| 2.13 | Días presenciales | Sí | «Dies presencials de més». Si coincide en todas, sale en la frase «Igual en totes». | [metrics.ts](src/features/incidents/metrics.ts) |
| 2.14 | Desplazamientos | Sí | «Canvis d'edifici de més»: cuántas veces más cambia de edificio el participante el mismo día. Si coincide en todas, sale en «Igual en totes». Solo con alternativas del motor. | [alternatives.ts](src/mocks/alternatives.ts), [metrics.ts](src/features/incidents/metrics.ts) |
| 2.15 | Tiempos de espera | Sí | Fila «Espera afegida». | [metrics.ts](src/features/incidents/metrics.ts) |
| 2.16 | Uso de recursos | Sí | Fila «Recurs més ple»: qué profesional o equipo queda más lleno el día de las citas nuevas, y cuánto. Solo con alternativas del motor. | [alternatives.ts](src/mocks/alternatives.ts), [metrics.ts](src/features/incidents/metrics.ts) |
| 2.17 | Afectación a otros participantes | Sí | «Altres participants afectats», o la frase «Igual en totes». | [metrics.ts](src/features/incidents/metrics.ts) |

### Reprogramación

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 2.18 | Gestionar cancelaciones | Sí | `/imprevistos`, petición de anulación: coordinación la confirma o la rechaza con un motivo (E10 con P002). Los huecos quedan libres y las pruebas, por programar. | [incident-screen.tsx](src/features/incidents/incident-screen.tsx), [decision-form.tsx](src/features/incidents/decision-form.tsx) |
| 2.19 | Gestionar averías de equipos | Sí | `/imprevistos/INC-E01`, de principio a fin. | [incident-screen.tsx](src/features/incidents/incident-screen.tsx), [decision-form.tsx](src/features/incidents/decision-form.tsx) |
| 2.20 | Gestionar ausencias | Sí | El responsable de sección cierra la franja en `/capacitat`: marca las citas, abre un imprevisto y el motor calcula alternativas. La baja de `/metges` es solo informativa (1.5). | [block-dialog.tsx](src/features/capacity/block-dialog.tsx), [move-dialog.tsx](src/features/agenda/move-dialog.tsx) |
| 2.21 | Conservar las actividades completadas | Motor | «Moure a mà» no aparece en citas hechas. En las alternativas lo garantiza el motor (R10). | [appointment-panel.tsx](src/features/agenda/appointment-panel.tsx) |
| 2.22 | Minimizar cambios en citas confirmadas | Motor | La alternativa «Menys canvis» y las confirmadas que se mueven se ven al comparar. | [metrics.ts](src/features/incidents/metrics.ts) |
| 2.23 | Proponer alternativas | Sí | `/imprevistos/INC-E01`, hasta tres. | [alternatives.tsx](src/features/incidents/alternatives.tsx) |
| 2.24 | Validación humana antes de actualizar agendas | Sí | La agenda no cambia hasta que coordinación aprueba con un motivo. Si ha cambiado entretanto, obliga a recalcular. | [decision-form.tsx](src/features/incidents/decision-form.tsx), [incident-screen.tsx](src/features/incidents/incident-screen.tsx) |
| 2.25 | Comunicar los cambios una vez validados | Parcial | Al aprobar, mover, anular o rechazar, el participante recibe el aviso en su portal en segundos. No sale ningún SMS ni correo, y los profesionales no reciben aviso. | [decision-form.tsx](src/features/incidents/decision-form.tsx), [notices.tsx](src/portal/notices.tsx) |

### Capacidad y saturación

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 2.26 | Anticipar cuándo la demanda supera la oferta | Sí | `/capacitat`: ocho semanas de PET y RM, en huecos donde cabe la prueba entera (E09). | [capacity-radar.tsx](src/features/capacity/capacity-radar.tsx) |
| 2.27 | Detectar que no existe agenda válida | Sí | `/entrar`, «Afegir un cas sense solució», y después `/imprevistos/INC-E05`. Es un caso preparado a partir del escenario oficial. El motor también devuelve «sin solución» en directo, con un texto general. | [cause-panel.tsx](src/features/incidents/cause-panel.tsx) |
| 2.28 | Alertar con opciones | Parcial | E05 y `/capacitat`: franja extra, intercambio, contactar o derivar. Encargarse queda registrado, pero no aplica la opción. Repartir en más días no está entre ellas. | [suggested-actions.tsx](src/features/incidents/suggested-actions.tsx), [risks.tsx](src/features/capacity/risks.tsx) |
| 2.29 | Explicar la causa de lo que no tiene solución | Sí | `/imprevistos/INC-E05`: días posibles, minutos necesarios y disponibles, y reglas implicadas. | [cause-panel.tsx](src/features/incidents/cause-panel.tsx) |

### Visita (bloque opcional)

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 3.1 | Plantillas por visita a partir del SoA | Parcial | `/el-meu-dia` pinta los campos que envía la API. La demo solo tiene la de la visita basal de P001. | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.2 | Plantillas por profesional | Parcial | La pantalla admite las tres especialidades. Solo hay datos de neurología. | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.3 | Campos obligatorios y condicionales | Parcial | Marca «Opcional» y dice qué falta para validar. Solo es condicional la revisión de los AE activos. | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.4 | Revisar la plantilla | Sí | `/el-meu-dia`: se revisa y corrige hasta que se valida. | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.5 | Imprimir el documento | Sí | `/el-meu-dia`, «Imprimir». En la ficha, el registro de la visita se descarga en PDF. Comprobado en simulación, no en papel. | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.6 | Recuperar datos de visitas previas | Sí | `/el-meu-dia`, «Resultats de la visita de selecció». | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.7 | Medicación concomitante | Sí | `/el-meu-dia`, «Medicació», y ficha, «Registre clínic». | [visit-form.tsx](src/features/my-day/visit-form.tsx), [participant-tabs.tsx](src/features/participants/participant-tabs.tsx) |
| 3.8 | AE activos | Sí | `/el-meu-dia`: AE01 destacado, hay que revisarlo para validar (E12). | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.9 | AE resueltos en el historial, no como pendientes | Sí | `/el-meu-dia`: AE02 sale «Tancat, a l’historial». | [visit-form.tsx](src/features/my-day/visit-form.tsx), [participant-tabs.tsx](src/features/participants/participant-tabs.tsx) |
| 3.10 | Puntuaciones neuropsicológicas previas | Sí | `/el-meu-dia`, resultados previos («Proves de memòria»), y ficha, «Registre clínic». | [visit-form.tsx](src/features/my-day/visit-form.tsx), [participant-tabs.tsx](src/features/participants/participant-tabs.tsx) |
| 3.11 | Formularios y campos estructurados | Parcial | AE y medicación sí. Constantes y puntuaciones serían texto libre hasta acordar unidades. | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.12 | Dictado u otras opciones | No | Fuera de alcance según el documento de diseño. |  |
| 3.13 | Borrador editable del curso clínico | Parcial | La plantilla es un borrador que se guarda solo. No se redacta un texto de curso clínico. | [visit-form.tsx](src/features/my-day/visit-form.tsx), [use-autosave.ts](src/features/my-day/use-autosave.ts) |
| 3.14 | Revisión y validación profesional | Sí | `/el-meu-dia`, «Validar la visita». Queda con nombre y hora. | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.15 | Actualizar el estado tras la visita | Sí | Al validar, la cita pasa a «Feta» en la agenda y en la ficha. | [visit-form.tsx](src/features/my-day/visit-form.tsx), [my-day.ts](src/api/my-day.ts) |
| 3.16 | Resultados pendientes y tareas de seguimiento | Parcial | Ficha, «Resultats i tasques»: informes sí. Las tareas no existen en el contrato. | [participant-tabs.tsx](src/features/participants/participant-tabs.tsx) |
| 3.17 | Trazabilidad | Sí | La validación queda en `/registre`. | [audit-screen.tsx](src/features/audit/audit-screen.tsx) |
| 3.18 | Preparar visitas posteriores | Parcial | Observaciones para la visita siguiente y AE activos que se recuperan. No se genera la plantilla siguiente. | [visit-form.tsx](src/features/my-day/visit-form.tsx) |
| 3.19 | No tocar los sistemas clínicos | Sí | La web solo llama a su propia API. | [client.ts](src/api/client.ts) |

### Añadidos por el equipo

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| M+1 | Acceso y cabecera con usuario, fecha y hora de entrada | Parcial | `/entrar`: rol, correo, contraseña y código, todo simulado (vale cualquier correo, una contraseña de 8 caracteres y 6 cifras). La cabecera enseña nombre, rol y hora de entrada. | [login.tsx](src/app/login.tsx), [header.tsx](src/app/header.tsx), [user-menu.tsx](src/app/user-menu.tsx) |
| M+2 | Historial de accesos | Parcial | `/registre`, «Accessos», y «Traçabilitat» en Direcció: quién, cuándo y cuánto rato. Los anteriores son de ejemplo y los nuevos solo se ven en el navegador donde se ha entrado. | [access-table.tsx](src/features/audit/access-table.tsx), [access-log.ts](src/lib/access-log.ts) |
| M+3 | Casilla «Revisado» por participante y día | Sí | `/participants`, columna «Revisat». Solo la marca coordinación. La hora está a la vista y el nombre, al pasar el ratón. | [participants-table.tsx](src/features/participants/participants-table.tsx) |
| M+4 | Gráfico de revisados por día y profesional | No | Solo hay un recuento de los que faltan por revisar en `/`. | [control-screen.tsx](src/features/control/control-screen.tsx) |
| M+5 | Programado y validado, con quién y cuándo | Sí | Panel de la cita en `/agenda` y columnas de la ficha. | [appointment-panel.tsx](src/features/agenda/appointment-panel.tsx), [visit-tab.tsx](src/features/participants/visit-tab.tsx) |
| M+6 | Alertas por paciente con su histórico | Parcial | Ficha: «Avisos i peticions» (solo abiertos), diario y consultas, e «Historial de canvis». El histórico de imprevistos cerrados está en `/imprevistos`, con buscador, no en la ficha. | [participant-tabs.tsx](src/features/participants/participant-tabs.tsx), [messages-tab.tsx](src/features/participants/messages-tab.tsx), [notices.tsx](src/app/notices.tsx) |
| M+7 | Auditoría para dirección | Sí | `/registre`: cambios, validaciones, accesos y carga de recursos de las cuatro semanas siguientes. El tablero de Direcció en `/` usa cifras de ejemplo, y lo dice. | [audit-screen.tsx](src/features/audit/audit-screen.tsx), [load-tab.tsx](src/features/audit/load-tab.tsx) |

## C. Común a toda la plataforma

| ID | Requisito | Estado | Dónde está | Código |
|---|---|---|---|---|
| 4.1 | Cargar el protocolo NEURO-RUTA 02 v2.1 | Parcial | `/estudis` lo muestra entero. Viene en los datos de ejemplo, no se carga desde la web. | [studies-screen.tsx](src/features/studies/studies-screen.tsx), [soa-table.tsx](src/features/studies/soa-table.tsx) |
| 4.2 | Importar calendarios y bases de datos (Excel/CSV) | No | La web solo importa el protocolo, en JSON. La carga de CSV corresponde al backend. |  |
| 4.3 | Funcionar con los 10 participantes | Sí | `/agenda` y `/participants`: 478 citas, con el recorrido completo de los 10. Las calculó el motor y las aceptó su validador, pero antes de la demo: la web las enseña guardadas. | [generate-agenda.py](scripts/generate-agenda.py), [participants-table.tsx](src/features/participants/participants-table.tsx) |
| 4.4 | Cubrir todos los procedimientos | Sí | `/estudis`: las 10 pruebas, A01 a A10, con PET tau como opcional. En el portal, cada una con su explicación sin siglas. | [soa-table.tsx](src/features/studies/soa-table.tsx), [visit-screen.tsx](src/portal/visit-screen.tsx) |
| 4.5 | Validar con los escenarios de prueba | Parcial | Ver la tabla de escenarios. | [user-menu.tsx](src/app/user-menu.tsx) |
| 4.6 | Usar solo datos sintéticos | Sí | Se avisa en `/entrar` y en `/pacient/entrar`. Los nombres de los pacientes son inventados y acompañan al código; ninguno es de una persona real. | [login.tsx](src/app/login.tsx), [header.tsx](src/app/header.tsx), [login-screen.tsx](src/portal/login-screen.tsx) |
| 5.1 | Utilidad: reduce el trabajo manual | Parcial | Centre de control reúne lo que pide una decisión, y confirmaciones y peticiones llegan sin llamadas. No se ha medido el ahorro ni se ha probado con usuarios. | [control-screen.tsx](src/features/control/control-screen.tsx), [request-screen.tsx](src/portal/request-screen.tsx) |
| 5.2 | Experiencia de uso clara | Sí | Toda la web: teclado, contraste AA y estados de carga, vacío y error. El portal, además: texto de 19 px, botones de 56 px y letra al 200 %. Falta probarlo con lector de pantalla y con participantes. | [data-states.tsx](src/components/data-states.tsx), [components.tsx](src/portal/components.tsx) |
| 5.3 | Fiabilidad: respeta las restricciones | Sí | La web pinta R01 a R12 y no deja aprobar si alguna falla. En `npm run demo` con el motor activo, tanto las alternativas como «Moure a mà» pasan por el validador independiente (`validate_schedule`). | [metrics.ts](src/features/incidents/metrics.ts), [decision-form.tsx](src/features/incidents/decision-form.tsx) |
| 5.4 | Fiabilidad: detecta conflictos | Sí | Los muestra en agenda, Centre de control y ficha (1.17). Detectarlos es cosa de la API; la simulada solo mira R07. | [rows.ts](src/features/agenda/rows.ts) |
| 5.5 | Una persona valida las decisiones | Sí | Ver 2.24. Lo que pide un participante tampoco cambia nada hasta que coordinación decide. | [decision-form.tsx](src/features/incidents/decision-form.tsx) |
| 5.6 | Trazabilidad | Sí | Ver 1.18 a 1.21. También queda lo que hacen participantes y familiares, sin copiar el texto del diario ni de las consultas. | [audit-screen.tsx](src/features/audit/audit-screen.tsx), [audit-detail.tsx](src/features/audit/audit-detail.tsx) |
| 5.7 | Permisos por rol | Sí | Cuatro roles en la web profesional, y participante y familiar en el portal. La API simulada comprueba los permisos; la barrera real debe ponerla el backend. | [permissions.ts](src/app/permissions.ts), [guards.tsx](src/app/guards.tsx), [portal.ts](src/mocks/portal.ts) |
| 5.8 | Adaptabilidad | Parcial | Estudios nuevos sí (1.34), con sus textos para participantes (`participant_guide`). Versiones no (1.35) y recursos nuevos tampoco. | [import-screen.tsx](src/features/studies/import-screen.tsx) |
| 5.9 | Prototipo demostrable | Sí | `npm run demo` en `web/`: ordenador y móvil a la vez, ver [README.md](README.md). En `/entrar` se restablecen los datos y se añade E05. | [login.tsx](src/app/login.tsx) |
| 5.10 | Explicar qué resuelve, cómo y sus limitaciones | Parcial | No es una pantalla: va en la presentación. Este documento sirve para la parte de limitaciones. |  |

## Escenarios de prueba

| ID | Situación | Estado | Dónde probarlo |
|---|---|---|---|
| E01 | Avería de la RM | Sí | `/imprevistos/INC-E01`: las alternativas las calcula el motor al arrancar. Comparar, aprobar y verlo en `/registre`. El portal de P001, P003 y P004 avisa de la nueva hora. |
| E02 | Un participante cancela el consentimiento | No | No está preparado en la demo. |
| E03 | PET fuera de servicio un día | Sí | No hay un responsable de PET entre las entradas de la demo: el cierre se prueba con Neuropsicologia (E07), que es el mismo camino. |
| E04 | Retraso del informe de RM | No | No está preparado en la demo. |
| E05 | P003 solo puede dos mañanas | Sí | `/entrar`, «Afegir un cas sense solució», y `/imprevistos/INC-E05`. |
| E06 | PET bloqueada todo un periodo | No | No está preparado en la demo. |
| E07 | Neuropsicología modifica una franja | Sí | `/capacitat` con el rol Responsable Metge. Abre un imprevisto y el motor calcula alternativas. |
| E08 | Disponibilidad sin actualizar | Parcial | `/imprevistos`, «Enviar recordatori». No escala. |
| E09 | Saturación de la PET | Sí | `/capacitat`. |
| E10 | Un participante pide un cambio | Sí | `/pacient` con P001 y `/imprevistos` con coordinación: pasos en [README.md](README.md). Probado con un móvil real el 12-12-2026. |
| E11 | Estudio nuevo con recursos compartidos | Sí | `/estudis/importar` con el fichero de ejemplo. |
| E12 | Visita con AE01 activo y AE02 cerrado | Parcial | `/el-meu-dia` con el rol Neurologia 1. No genera la plantilla de la visita siguiente. |
