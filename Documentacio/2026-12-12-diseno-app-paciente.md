# Diseño de la app del paciente

BitsxLaMarató 2026 · NEURO-RUTA 02 · 12-12-2026 · Responsable: Víctor (frontend)

**Estado:** aprobado el 12-12-2026; después se han corregido las alternativas del apartado 6 y se ha añadido el estado del backend (3.1). Decidido por Víctor: la demo se hace con un móvil real y un ordenador, y se cumplen las partes A (paciente y familia) y C (común) del checklist. El resto son propuestas tomadas al redactarlo y se pueden cambiar.

## 1. Qué construimos y por qué

Una web para el móvil, también usable en ordenador, para las personas que participan en un ensayo y sus familiares autorizados. Responde a cuatro preguntas: cuándo tengo que ir, qué me harán, qué hago si no puedo y a quién pregunto.

Muchos participantes tienen deterioro cognitivo leve. La claridad pesa más que el número de funciones.

**Objetivos**

- Ver la próxima visita y confirmarla sin buscar nada.
- Avisar de que no se puede ir y saber en todo momento qué pasa con la petición.
- Que la petición llegue a coordinación en la web profesional y la respuesta vuelva al móvil.
- Que el participante decida qué puede ver y hacer su familia.

**Fuera de alcance**

- Dispositivos, recetas, medicación, adjuntar informes, buscador de ensayos y dictado. El boceto los tiene, pero no están en el checklist.
- Resultados, diagnósticos y eventos adversos: la app no los enseña.
- SMS y notificaciones reales. Los SMS se simulan y se indica en pantalla.

**Lo que sería un fracaso**

- Que el participante crea que su cita ha cambiado cuando nadie lo ha validado.
- Que una respuesta automática parezca un consejo médico.
- Que un familiar vea o haga algo sin permiso.

## 2. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **Dentro de `web/`, con entrada y diseño propios (elegido)** | Comparte contrato, datos y componentes; un solo proyecto que arrancar | Hay que separar bien las dos partes |
| Aplicación web separada | Más aislada | Duplica contrato y datos simulados |
| App nativa | Mejor integración con el móvil | No cabe en el tiempo que hay |

**Separación:** las pantallas del paciente viven en `src/portal/` y se descargan aparte. No importan nada de `src/features/` ni al revés.

## 3. Cómo se conectan móvil y ordenador

Hoy la API simulada vive dentro de cada pestaña. Eso no sirve con dos aparatos, y además la técnica que usa (un service worker) no funciona en un móvil que entra por `http://192.168…`. Hace falta un servidor compartido.

```
móvil      /pacient  ─┐
                      ├─ http://IP-del-portátil ─► servidor de demo (Node)
ordenador  /          ┘                            └─ la misma API simulada de hoy
```

- **Servidor de demo:** un programa pequeño que sirve la web y reutiliza `src/mocks/state.ts`. Se arranca con `npm run demo` y muestra la dirección para el móvil.
- **Sin duplicar reglas:** las rutas de `handlers.ts` se separan de MSW para que las usen los dos. `npm run dev` sigue funcionando como ahora.
- **Un usuario por aparato:** la API simulada solo admite un usuario a la vez. El servidor identificará cada petición con una cookie de sesión, distinta para la web profesional y la del paciente.
- **Cambios en vivo:** las dos webs preguntan cada 2 segundos si hay algo nuevo y solo entonces vuelven a pedir los datos.
- **Datos:** viven en la memoria del servidor. Recargar el móvil no pierde nada. «Restablir les dades» los devuelve al inicio para todos.
- **Cuando exista el backend real,** este servidor se retira (3.1).

**Red.** La wifi de un evento a menudo no deja que los aparatos se vean. Plan: crear la red desde el portátil o el móvil y permitir el programa en el cortafuegos de Windows. Alternativa si falla: dos ventanas en el portátil con el mismo servidor. Se ensaya antes de la presentación.

**Límite:** sin HTTPS no se puede instalar como app ni enviar notificaciones del sistema. Los avisos salen dentro de la app.

### 3.1 Qué hay de backend (12-12-2026)

| Pieza | Estado |
|---|---|
| Motor y validador R01–R12 | Hechos, en la rama `feat/engine`, sin fusionar. 36 pruebas pasan. Son funciones de Python, sin API delante |
| API (`backend/app`) | Solo `/api/health`. Sin sesiones, agenda, imprevistos ni portal |
| API del boceto (`10.5.243.214:8000`) | Existe y responde, con otras rutas y otros datos que nuestro contrato. Su código no está en el repositorio |

El frontend no espera a nadie: funciona entero con la API simulada. Para cambiar al backend real, este tiene que cumplir `contract.ts` y `portal-contract.ts`, incluidas las dos cookies y `GET /api/changes`, y servir la web desde la misma dirección. Se puede hacer por partes en el código, pero no mezclar los dos a la vez en la demo: cada uno tendría sus propios datos.

## 4. Pantallas

Marco común: arriba, el nombre de la pantalla, el botón «Trucar» y el perfil. Abajo, cuatro pestañas: **Inici · Visites · Diari · Ajuda**. En ordenador, la misma columna centrada, con las pestañas arriba.

### 4.1 Entrar — 2.30, P+1

- Código de usuario y contraseña de demostración, con accesos rápidos: «P001», «Familiar de P001» y «Un altre participant».
- El familiar entra con su propio usuario, nunca con el del participante.
- Aviso: «Dades sintètiques».

### 4.2 Inici — 2.31, 2.32, 2.33

```
┌────────────────────────────┐
│ Inici         [☎ Trucar] P1│
├────────────────────────────┤
│ LA SEVA PROPERA VISITA     │
│ Demà, dimarts 2 de febrer  │
│ Arribi a les 08:45         │
│ Edifici B                  │
│ Ressonància del cervell    │
│ [ Confirmo que vindré    ] │
│ [ Veure què he de fer    ] │
│   No puc venir             │
├────────────────────────────┤
│ AVISOS                     │
│ Nova data: dilluns 15 març │
├────────────────────────────┤
│ Inici Visites Diari Ajuda  │
└────────────────────────────┘
```

- Una sola visita en primer plano, con fecha completa, hora de llegada (15 minutos antes) y lugar.
- **Confirmar** vale para todas las pruebas de ese día y se puede deshacer. Coordinación lo ve.
- **Recordatorios:** 7 días y 1 día antes. Si no se ha confirmado, el aviso enseña también el SMS que se enviaría, marcado como simulado.
- **Cita en revisión:** si una avería la afecta (E01), dice «L’equip està revisant l’hora d’aquesta cita. L’avisarem». No explica la causa técnica y no deja confirmar.
- **Sin visitas:** «Encara no té cap visita programada. L’avisarem».

### 4.3 Visites — 2.31, 2.36

- Dónde está en el estudio: «Visita 1 de 8», sin barras que haya que desplazar.
- Lista por meses de las visitas próximas y hechas. Estados con icono y texto: per confirmar, confirmada, en revisió, canvi demanat, feta y anul·lada.
- **Detalle del día:** llegada, lugar, hora de salida prevista y pruebas en orden. Cada prueba se abre y dice qué es, cómo prepararse, qué llevar, si hace falta acompañante y qué pasa después.
- Cómo llegar (esquema de los edificios A y B), imprimir y añadir al calendario.
- No aparecen códigos de recursos ni de reglas.

### 4.4 No puc venir — 2.34, 2.35

Un solo recorrido, con una pregunta por pantalla:

1. «Què necessita?» Canviar el dia · Canviar l’hora · Anul·lar la visita.
2. «Per què?» Malalt · Una altra cita · L’acompanyant no pot · Un altre motiu, con texto opcional.
3. Si es un cambio: qué días y horas le van bien.
4. Resumen y enviar.

- Se pide por día de visita entero, no prueba a prueba. Solo salen visitas futuras.
- Antes de enviar y después, siempre visible: **«La cita es manté fins que l’equip li respongui.»**
- **Estados de la petición:** enviada · l’equip ho està mirant · nova data · anul·lada · no s’ha pogut canviar, con el motivo.
- Solo puede haber una petición abierta por visita.

### 4.5 Diari — P+2

- Qué ha cambiado (son, memòria, estat d’ànim, caiguda, mal de cap, mareig, nova medicació, urgències, altres), cuánto le afecta y texto.
- Lista de lo anotado: «Enviat» o «Revisat per l’equip», con fecha.
- Si marca «Greu», la app le pide que llame, además de guardarlo. Siempre visible: «Si és urgent, truqui al 112».

### 4.6 Ajuda — 2.37, 2.38, 2.39, 2.40

- **Preguntas frecuentes** con buscador. Solo devuelve respuestas de un catálogo cerrado, cada una con quién la autorizó y cuándo. No hay IA que redacte.
- **Dudas clínicas:** si la pregunta no está en el catálogo o habla de síntomas o medicación, no responde. Ofrece «Enviar-ho a l’equip» o «Trucar».
- **Mis consultas:** lo enviado y la respuesta de la persona del equipo.
- **Material autorizado:** documentos del estudio aprobados para participantes, con versión. Los no autorizados no salen de la API.
- **Trucar** abre el contacto de la Unitat. En la demo el número es de ejemplo y no llama.

### 4.7 Família — P+3

Se abre desde el perfil. Solo la ve el participante.

- Añadir un familiar, con su relación, y darle su código de entrada.
- Tres permisos: veure l’agenda · rebre recordatoris · gestionar cites (confirmar y pedir cambios).
- Quitar un permiso o el acceso tiene efecto al momento.
- Historial: quién entró, qué hizo y qué permisos cambiaron.
- El familiar ve siempre «Està veient l’agenda de P001». Nunca ve el diario ni las consultas.

## 5. Cambios en la web profesional

| Cambio | Para |
|---|---|
| La petición del participante abre un imprevisto, como ya pasa con P002 | 2.34, 2.35 |
| Dos alternativas preparadas para el caso de P001 (apartado 6) | E10 |
| Botón «Confirmar l’anul·lació», con motivo. Las pruebas obligatorias quedan por programar | 2.18 |
| La ficha muestra diario y consultas, para marcarlos como revisados o responder | P+2, 2.38, M+6 |
| La campana avisa de consultas y anotaciones nuevas | P+2, 2.38 |
| La cita indica si el participante la ha confirmado y quién lo hizo | 2.33 |
| Al aprobar, rechazar o mover una cita, el participante recibe un aviso | 2.25 |

Si coordinación mueve a mano todas las citas de una petición, esta se cierra sola. Si una cita cambia, el participante la tiene que volver a confirmar.

Responden a consultas y revisan el diario coordinación y los profesionales. Dirección solo lo ve.

## 6. Recorrido de la demo (E10)

1. En el móvil, P001 confirma la visita de la setmana 4 (jueves 11 de marzo).
2. Pide cambiarla: ese día no puede. La app le dice que la cita se mantiene.
3. En el ordenador, la petición aparece en el Centre de control. Coordinación compara dos alternativas.
4. Elige el lunes 15 de marzo, escribe el motivo y aprueba.
5. En el móvil aparece «Nova data» en segundos y P001 la confirma. Todo queda en el registro.

**Alternativas calculadas con el motor real** (rama `feat/engine`) y aceptadas por su validador, con las citas de la demo fijas y el recorrido completo de los 10 participantes. Ninguna mueve citas de otros:

| | A03 | A02 | A08 | A09 | A10 |
|---|---|---|---|---|---|
| Lun 15 mar | 08:30–09:00 INF01, BOX01 | 09:05–09:50 NEU02, CON01 | 09:55–10:15 NEU01, CON02 | 10:20–12:20 INF01, CAD01 | 12:40–13:00 NEU01, CON01 |
| Mar 16 mar | 08:05–08:35 INF02, BOX02 | 08:40–09:25 NEU01, CON02 | 09:35–09:55 NEU01, CON02 | 10:35–12:35 INF01, CAD02 | 12:40–13:00 NEU01, CON01 |

Las primeras que se prepararon a mano chocaban con P002, P009 y P010 en cuanto estos tenían su recorrido completo. Por eso se han sustituido.

Para cualquier otra visita, la petición también llega, pero sin alternativas calculadas: coordinación mueve la cita a mano, confirma la anulación o la rechaza.

**Segundo ejemplo:** al aprobar una alternativa de E01, el móvil avisa de la nueva hora de la ressonància.

**Familiar:** la demo incluye una hija de P001 que ve la agenda y los recordatorios, pero no puede gestionar citas. P001 activa ese permiso y en la sesión de la hija aparece el botón.

## 7. Contrato

Se añaden a `src/api/contract.ts` y se anotan en `web/CONTRATO-CAMBIOS.md` para acordarlos con Marta.

| Endpoint | Qué hace |
|---|---|
| `POST /api/portal/login`, `POST /api/portal/logout`, `GET /api/portal/session` | Usuario, participante al que accede y permisos |
| `GET /api/portal/visits`, `GET /api/portal/visits/:date` | Visitas con los textos para participantes |
| `POST /api/portal/visits/:date/confirm`, `DELETE` del mismo | Confirmar o deshacer |
| `GET` y `POST /api/portal/requests` | Cambio o anulación. Abre el imprevisto |
| `GET /api/portal/notices`, `POST /api/portal/notices/:id/read` | Avisos y recordatorios |
| `GET` y `POST /api/portal/diary` | Diario |
| `GET /api/portal/faq`, `GET /api/portal/documents` | Solo contenido autorizado |
| `GET` y `POST /api/portal/questions` | Consultas al equipo |
| `GET`, `POST`, `PUT` y `DELETE /api/portal/relatives` | Familiares y permisos |
| `POST /api/incidents/:id/confirm-cancellation` | Coordinación confirma la anulación |
| `GET /api/participants/:id/messages`, `POST …/:message_id/review`, `POST …/:message_id/reply` | Diario y consultas en la web profesional |
| `GET /api/changes` | Número que sube con cada cambio |

- **Permisos en la API:** cada petición sale de la sesión, nunca de un código que envíe el móvil. Sin permiso, 403.
- **Datos mínimos:** el portal tiene sus propios tipos. No recibe recursos, reglas, resultados ni registros clínicos.
- **Textos de cada prueba:** nombre claro, preparación y acompañante son datos del estudio, no código. Así un estudio nuevo trae los suyos (5.8).
- **Confirmación:** es un campo nuevo de la cita, con quién y cuándo, separado del estado que pone el equipo.
- **Registro:** cada acción del participante o familiar queda con autor y hora.

## 8. Aspecto y accesibilidad

- Misma identidad que la web profesional: blanco, verde Sant Pau y Source Sans 3. Iconos de la misma familia, sin emojis.
- Texto base de 19 px, botones de 56 px de alto como mínimo y contraste AA. Se puede ampliar al 200 %.
- Una acción principal por pantalla. Sin gestos ocultos ni desplazamiento horizontal.
- Frases cortas, sin siglas ni jerga, y tratamiento de «vostè». Fechas completas: «dilluns 15 de març».
- Cada acción dice qué ha pasado y qué viene después.
- Comprobado en 360×640, 390×844 y ordenador, también con teclado.
- Catalán, con los textos en un fichero propio.

## 9. Requisitos comunes

| ID | Qué aporta esta parte | Quedará |
|---|---|---|
| 4.1 | Visitas y pruebas salen del protocolo cargado | Parcial, como hoy |
| 4.2 | Nada: importar Excel/CSV es de la web profesional y el backend | **No** |
| 4.3 | Pueden entrar los 10. En los datos de la demo, P001 tiene el recorrido completo; P002–P006, solo el inicio; P007–P010, ninguna cita | Parcial, hasta tener el motor |
| 4.4 | Texto claro y preparación para A01–A10, PET tau incluida | Sí |
| 4.5 | E10 de principio a fin, y el aviso de E01 | Parcial |
| 4.6 | Aviso en la entrada; sin nombres reales | Sí |
| 5.1 | Confirmaciones y peticiones sin llamadas | Parcial: no se ha medido |
| 5.2 | Apartado 8 | Sí |
| 5.3, 5.4 | No deja confirmar una cita en conflicto | Depende del motor |
| 5.5 | Nada cambia sin coordinación | Sí |
| 5.6 | Estado visible de cada petición y todo en el registro | Sí |
| 5.7 | Participante y familiar, con permisos en la API | Sí, en la demo |
| 5.8 | Textos por estudio | Parcial |
| 5.9 | Apartado 6 | Sí |
| 5.10 | Límites del apartado 10 | Va en la presentación |

## 10. Límites que hay que contar

- La entrada es de demostración. En real haría falta identificación fuerte y HTTPS.
- Preparación, preguntas y documentos son textos de ejemplo. Los tiene que validar el equipo clínico, y el promotor y el comité ético cuando corresponda.
- No se ha probado con participantes.
- Las alternativas de P001 las ha calculado el motor, pero antes de la demo: la web las enseña guardadas, no las calcula al momento.

## 11. Orden de trabajo

1. **Servidor compartido:** `npm run demo`, sesiones por aparato y cambios en vivo. Probado con un móvil real antes de seguir.
2. **Base del portal:** entrada, marco, Inici y Visites con detalle y confirmación.
3. **Peticiones:** «No puc venir», alternativas de P001, anulación y avisos de vuelta.
4. **Ajuda y Diari,** con su parte en la web profesional.
5. **Família** y permisos.
6. **Repaso:** accesibilidad, ensayo en la red del evento, y actualizar `REQUISITOS.md` y `CONTRATO-CAMBIOS.md`.

Al acabar la fase 3 ya se puede enseñar el caso E10 completo.

**Está listo cuando** los 14 requisitos de la parte A se pueden demostrar en el móvil, el apartado 6 funciona de seguido entre móvil y ordenador, y un familiar sin permiso recibe un 403 aunque llame directamente a la API.

## 12. Pendiente

- Textos de preparación, preguntas y documentos (Sandra, según el reparto). Mientras tanto, ejemplos marcados como tales.
- Acordar los endpoints nuevos con Marta.
- Decidir quién hace la importación de Excel/CSV (4.2).
