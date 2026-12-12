# Plan: completar la app del paciente con todo lo del boceto

**Objetivo:** que la app del paciente tenga todas las funciones del boceto, sin perder la sencillez para una persona mayor.

**Rama:** `app-pacient`, partiendo de `15ec2f7`.

**Base:** React 19, Tailwind 4, TanStack Query y la API simulada de `web/src/mocks/portal.ts`. No hacen falta librerías nuevas.

## Reglas para todas las tareas

- Textos en catalán, de vostè, con frases cortas, en `web/src/portal/text.ts`.
- Letra de 19 px o más, botones de 56 px o más. Estado siempre con icono y texto, nunca solo color.
- Una cosa principal por pantalla. Los formularios se abren con un botón, no salen todos a la vez.
- Nada de desplazamiento horizontal. Debe verse bien a 375 px de ancho y con la letra ampliada al 200 %.
- Solo datos sintéticos. Lo inventado o simulado lo dice en pantalla.
- El familiar nunca ve diario, chat, documentos, medicación ni dispositivos. Lo impide la API (403), no solo la pantalla.
- Las citas no cambian hasta que el equipo lo decide, también al anular.
- Commits sin coautoría.

## Cómo se reparte la app

Barra inferior, siempre visible: **Inici · Visites · Diari · Xat**. El familiar ve **Inici · Visites · Ajuda**.

En Inici, debajo de la próxima visita:

1. **On sóc de l'estudi**: progreso del ensayo.
2. **Què vol fer?**: botones grandes a Material adjunt, Familiars, Dispositius, El meu estudi y Trucar.

El boceto repite en cada página seis botones, la línea del estudio y una tarjeta. Aquí van una sola vez, en Inici, para que cada pantalla empiece por su contenido.

## Tarea 1. Inicio, navegación y progreso

**Archivos:** `layout.tsx`, `home-screen.tsx`, `visits-screen.tsx`, `routes.tsx`; nuevos `study-progress.tsx` y `month-calendar.tsx`; `portal-contract.ts`, `mocks/portal.ts`.

- `PortalAgenda` añade `stages: { position: number; name: string; date: ISODate | null; state: 'done' | 'now' | 'next' }[]`, con las 8 visitas.
- `StudyProgress`: «Visita 2 de 8», barra de 8 tramos y las fases en vertical: Feta, Ara, Després, con nombre y fecha. En Inici se ven la anterior, la actual y la siguiente; «Veure totes les visites de l'estudi» abre el resto. Cada fase con fecha lleva a su día.
- Botones «Què vol fer?» en Inici.
- En Visites, dos botones: **Llista** (por defecto) y **Calendari**. El calendario es mensual, con icono y leyenda por estado. Al tocar un día se abre su visita.

**Comprobar:** P001 ve la fase correcta, y un paciente que aún no ha empezado no ve un progreso vacío o erróneo.

## Tarea 2. Diario y chat

**Archivos:** `diary-screen.tsx`, `help-screen.tsx`; nuevos `chat-screen.tsx` y `dictation.tsx`; `portal-contract.ts`, `mocks/portal.ts`, `portal.json`, `messages-tab.tsx`.

- **Diari:** se mantienen los nueve temas, la gravedad, el texto y el aviso del 112. Se añade la leyenda Pendent de revisió / Revisat per l'equip y la casilla «Enviar-ho també a La Meva Salut», marcada como simulación.
- **Xat:** dos apartados con botones grandes.
  - *Amb l'equip mèdic*: tema (visita o prova, medicació, estudi, malaltia, altres), mensaje y conversación en burbujas con su estado. `Question` añade `topic`.
  - *Preguntes freqüents*: el buscador de ahora con aspecto de conversación, botones de preguntas y las seis del boceto sobre la enfermedad. Son respuestas fijas, marcadas como ejemplo. Lo clínico personal sigue yendo al equipo.
- **Dictado:** botón «Parlar en lloc d'escriure» en diario y chat, con el reconocimiento de voz del navegador en catalán. El texto se puede corregir antes de enviar. Si el navegador no lo permite, el botón no sale y se indica el micrófono del teclado.
- El equipo ve el tema de cada consulta en la ficha del paciente.

**Comprobar:** enviar desde el móvil, responder desde la web y ver la respuesta en el chat.

## Tarea 3. Material adjunt

**Archivos:** nuevo `material-screen.tsx`; `routes.tsx`, `portal-contract.ts`, `contract.ts`, `mocks/portal.ts`, `portal.json`, `messages-tab.tsx`.

- **Recepta electrònica activa:** Donepezil 5 mg, Vitamina D3 800 UI y Enalapril 10 mg, con cuándo, desde cuándo y quién lo recetó. Solo lectura: «Dades d'exemple. No canviï cap medicament sense parlar amb l'equip».
- **Adjuntar un document**, en pasos cortos: qué es (los siete tipos del boceto), centro y día, fichero PDF o foto con explicación opcional, y resumen antes de enviar.
- El fichero no sale del dispositivo: solo se guarda el nombre, y se avisa. Es lo mismo que hace el boceto y evita subir informes reales en la demo.
- **Els seus documents:** historial con dos marcas, «Revisat per l'equip mèdic» y «Revisat per ciberseguretat». El documento queda «Registrat» cuando tiene las dos. La de ciberseguridad está simulada.
- **Documents de l'hospital:** el material autorizado que hoy está en Ajuda.
- Contrato: `PatientDocument { id, at, type, center, test_date, note, file_name, team_review, security_review }`, `GET/POST /api/portal/patient-documents`. El equipo los ve en la ficha, junto a los mensajes, y los confirma con el permiso `messages:answer`.

**Comprobar:** adjuntar, confirmar desde la web y ver «Registrat» en el móvil.

## Tarea 4. Familiares

**Archivos:** `family-screen.tsx`, `portal-contract.ts`, `mocks/portal.ts`.

- El formulario añade nombre, teléfono y «És el meu contacte d'emergència», además de la relación y los tres permisos. Solo puede haber un contacto de emergencia.
- La tarjeta del familiar muestra nombre, teléfono y la marca de emergencia.
- El historial indica quién, cuándo y con qué permisos.
- Cambia la decisión anterior de no pedir el nombre. En la demo se usan nombres inventados.

**Comprobar:** añadir un familiar, entrar con su código y quitarle el acceso.

## Tarea 5. Dispositivos y El meu estudi

**Archivos:** nuevos `devices-screen.tsx` y `study-screen.tsx`; `routes.tsx`, `portal-contract.ts`, `mocks/portal.ts`, `portal.json`.

- **Dispositius:** añadir (tipo, marca y modelo, quién lo propuso, desde cuándo), lista y quitar. Estado «Pendent de l'equip» o «Acceptat». El equipo lo acepta en la ficha. No se conecta a ningún aparato.
- **El meu estudi:** de qué trata, equipo, lugares, pruebas y tratamiento («fàrmac de l'estudi o placebo»); debajo, los dos ensayos anteriores de ejemplo.
- **Buscar:** un campo con dictado y cuatro filtros plegados (assaig, medicació, lloc, prova). El resultado son las fechas que coinciden.

**Comprobar:** buscar «ressonància» y registrar una pulsera.

## Tarea 6. La visita, los cambios y Trucar

**Archivos:** `visit-screen.tsx`, `building-map.tsx`, `request-screen.tsx`, `components.tsx`, `login-screen.tsx`, `notices.tsx`, `studies.json`, `mocks/portal.ts`.

- **Com arribar-hi:** dirección, metro L4 y L5, entrada, silla de ruedas y «Obrir a Google Maps».
- **Cada prueba:** ayuno, medicación y «Avisi'ns abans si…» (al·lèrgies, febre, es troba malament, anticoagulants, problemes de vista o oïda). `ActivityGuide` añade `fasting`, `medication` y `warn`. Textos de ejemplo que debe validar el equipo clínico.
- **Calendari:** además del fichero actual, «Afegir a Google Calendar», sin datos clínicos en el enlace.
- **Imprimir:** la hoja incluye dirección, preparación y qué llevar.
- **No puc venir:** pregunta si es todo el día o una sola prueba. `NewPortalRequest` añade `appointment_id: string | null`. También permite elegir a quién avisar por WhatsApp, simulado.
- **Trucar:** hospital, CAP y contacto de emergencia. Números de ejemplo.
- **Entrada:** opción «Entrar amb un codi per SMS», simulada y con el código en pantalla, y el aviso «Ha entrat avui a les…».

**Comprobar:** pedir el cambio de una sola prueba y ver en Imprevistos de cuál se trata.

## Tarea 7. Repaso final

- Recorrer todas las pantallas a 375 px, en ordenador y con la letra al 200 %. Corregir lo que se corte o sea confuso.
- Recorrer la app como participante y como familiar, con una petición directa a la API para confirmar que el familiar recibe 403 en lo privado.
- Pasar `npm test`, `npm run lint` y `npm run build`. Se ajustan las pruebas que cambien y se añaden solo las de permisos y las de envío de documentos y familiares.
- Actualizar `web/REQUISITOS.md`.

## Orden y conflictos

Orden: 1, 2, 3, 4, 6, 5 y 7. Si falta tiempo, la 5 es la que menos aporta a la demo. Un commit por tarea.

De los archivos que también cambia `mejoras-web`, solo habrá que tocar, como mucho, `web/src/i18n/ca.ts` y `web/src/mocks/state.ts`. Si `final` ya se ha creado, basta con volver a fusionar `app-pacient` en ella.
