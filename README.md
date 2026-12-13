# La Meva Ruta

**Planificación y reprogramación de visitas para los ensayos clínicos de la Unitat de Memòria de Sant Pau.**

Proyecto del equipo NeuroMinds para [BitsxLaMarató 2026](https://www.fib.upc.edu/ca/la-marato), reto «Planifica millor, investiga millor» del Hospital de Sant Pau.

La Meva Ruta reúne en un solo sitio la agenda de un ensayo clínico. Cuando algo falla (se avería la resonancia, un participante no puede venir), calcula hasta tres alternativas que cumplen el protocolo, explica qué cambia en cada una y deja la decisión a una persona. El participante lo sigue todo desde el móvil.

> **Es un prototipo de hackathon.** Todos los datos son sintéticos, los nombres son inventados y no está conectado a ningún sistema del hospital. No debe usarse con pacientes reales. Qué falta para eso: [Limitaciones](#limitaciones).

![Centro de control: citas de hoy, conflictos, anulaciones y peticiones pendientes de decidir](Documentacio/captures/01-control-center.png)

## Índice

1. [El problema](#el-problema)
2. [Qué hace](#qué-hace)
3. [Un imprevisto, de principio a fin](#un-imprevisto-de-principio-a-fin)
4. [Stack](#stack)
5. [Arquitectura](#arquitectura)
6. [El motor de planificación](#el-motor-de-planificación)
7. [El protocolo y los datos](#el-protocolo-y-los-datos)
8. [Escenarios de prueba](#escenarios-de-prueba)
9. [Accesibilidad](#accesibilidad)
10. [Puesta en marcha](#puesta-en-marcha)
11. [Pruebas](#pruebas)
12. [Estructura del repositorio](#estructura-del-repositorio)
13. [Seguridad y privacidad](#seguridad-y-privacidad)
14. [Limitaciones](#limitaciones)
15. [Próximos pasos](#próximos-pasos)
16. [Documentación](#documentación)
17. [Equipo](#equipo)

## El problema

La Unitat de Memòria coordina a mano una docena de ensayos clínicos pequeños. La información está repartida entre Outlook, Excel, REDCap, SAP y papel, y cada visita obliga a cuadrar varias cosas a la vez:

- **El protocolo:** qué pruebas tocan, en qué orden y dentro de qué ventana de días.
- **Los recursos:** neurólogos, enfermería, neuropsicología, salas, resonancia (RM) y PET.
- **El participante:** qué días puede venir, cuántos minutos de pruebas aguanta al día y si necesita acompañante.

Un cambio pequeño arrastra a los demás. Si la resonancia se avería una mañana, hay que encontrar otro hueco para cada persona afectada, comprobar que el informe llegará a tiempo para la visita siguiente y avisar a todo el mundo. Un error puede dejar una visita fuera de la ventana que marca el protocolo.

El enunciado completo está en [BitsxLaMarato_Enunciat_del_repte.docx.pdf](Documentacio/BitsxLaMarato_Enunciat_del_repte.docx.pdf).

### Nuestros principios

- **Válido primero, óptimo después.** Las reglas del protocolo nunca se relajan solas para que salga una agenda.
- **La decisión es de una persona.** El motor propone. Coordinación elige, escribe el motivo y aprueba.
- **Decir que no también es una respuesta.** Si no existe ninguna agenda válida, se explica por qué y qué se puede hacer.
- **El protocolo es un dato, no código.** Un estudio nuevo se describe en ficheros, sin reprogramar el motor.
- **La app no da consejo médico.** Las dudas clínicas van siempre al equipo.

## Qué hace

El reto plantea tres vías de trabajo. Nos hemos centrado en las dos prioritarias y hemos hecho una parte de la tercera:

| Vía del reto | Qué hemos hecho |
|---|---|
| 01. Gestión y coordinación | Centro de control, agenda, capacidad, estudios, permisos por rol y registro de cambios |
| 02. (Re)programación y contacto con participantes | Motor con alternativas comparables, app del participante y peticiones de cambio |
| 03. Visita y datos clínicos | Formulario de visita con los datos previos recuperados y validación del profesional |

La interfaz de las dos aplicaciones está en catalán.

### Web del equipo

Se entra por `/entrar` y cada rol ve solo lo que le corresponde.

| Rol | Qué puede hacer |
|---|---|
| **Coordinació** | Lo ve todo, mueve citas, decide sobre los imprevistos, importa estudios y responde mensajes |
| **Responsable Metge** | Ve su sección y cierra franjas de sus recursos |
| **Neurologia 1** | Ve su día, sus pacientes y sus mensajes, y valida sus visitas |
| **Direcció** | Consulta la información general y gestiona el equipo médico |

| Pantalla | Para qué sirve |
|---|---|
| **Centre de control** | Lo que hay que decidir hoy: conflictos, anulaciones y peticiones |
| **Agenda** | Vistas de día y de semana. Se arrastran citas y se añaden en huecos libres; cada movimiento se comprueba contra las reglas |
| **Imprevistos** | Alternativas en columnas, qué cambia para cada persona, motivo obligatorio y aprobar o rechazar |
| **Pacients** | Lista y ficha: visitas, avisos, diario, consultas e historial de cambios |
| **Gestió de metges** | Profesionales, bajas y pacientes afectados |
| **Capacitat** | Ocupación de PET y RM en las próximas ocho semanas, riesgos y cierre de franjas |
| **Estudis** | Protocolo completo de cada estudio e importación de uno nuevo en tres pasos |
| **Registre** | Quién cambió qué, cuándo y por qué, además de los accesos |
| **Xat** | Mensajes con los participantes |

![Capacidad: ocupación semanal de PET y RM](Documentacio/captures/10-capacity.png)

### App del participante

Vive en `/pacient` y está pensada para el móvil y para personas mayores: frases cortas, sin siglas, letra y botones grandes.

- **Dónde estoy del estudio:** una línea con la fase actual y las siguientes.
- **Visitas:** lista o calendario, con hora de llegada, lugar, duración, preparación, qué llevar y qué es cada prueba. El itinerario se puede imprimir.
- **Confirmar, cancelar o pedir un cambio:** la petición se hace paso a paso, y la cita se mantiene hasta que el equipo responde.
- **Diario y chat:** cómo se encuentra cada día y preguntas al equipo, escritas o dictadas.
- **Preguntas frecuentes:** un catálogo cerrado de respuestas. Si la pregunta es clínica o no está en el catálogo, no la contesta: ofrece enviarla al equipo. No hay IA que redacte respuestas.
- **Familiares:** el participante decide quién entra y qué puede hacer (ver la agenda, recibir recordatorios, gestionar citas), y puede retirar el acceso cuando quiera.
- **Además:** recordatorios dentro de la app, documentos, dispositivos y contactos para llamar.

![App del participante: inicio, detalle de la visita, elección de días y petición enviada](Documentacio/captures/05-participant-request.png)

## Un imprevisto, de principio a fin

La resonancia estará averiada mañana de 9.00 a 13.00 y hay tres participantes citados.

1. **Aviso.** El imprevisto aparece en el centro de control y las tres citas se marcan en conflicto en la agenda.
2. **Cálculo.** El motor busca alternativas sobre la agenda actual. En nuestros portátiles tarda alrededor de un segundo.
3. **Comparación.** Cada alternativa enseña cuántas citas cambian de día, la espera añadida, el tiempo de aviso, los días presenciales de más y el recurso más lleno.
4. **Decisión.** Coordinación elige una, escribe el motivo y aprueba. Hasta entonces la agenda no cambia.
5. **Comunicación.** A cada participante le sale el aviso con la hora nueva en su app y confirma que vendrá. La confirmación llega a la agenda del equipo en unos dos segundos.
6. **Registro.** Queda guardado quién decidió, cuándo, por qué y qué había antes.

![Tres alternativas para la avería de la resonancia, con las 12 reglas comprobadas](Documentacio/captures/03-alternatives.png)

**¿Y si no hay solución?** Si P003 solo puede venir martes y viernes de 8.00 a 12.00, la visita basal es imposible: le queda un único día dentro de la ventana, con 310 minutos de pruebas obligatorias y un máximo de 240. La web lo explica así, indica las reglas implicadas y propone qué hacer.

![Caso sin agenda válida, con la causa y las opciones](Documentacio/captures/06-no-valid-schedule.png)

El recorrido completo, con capturas y tiempos, está en el [guion de la demo (PDF)](Documentacio/Guion-demo.pdf).

## Stack

| Capa | Tecnología | Para qué |
|---|---|---|
| **Interfaz** | React 19, TypeScript 6 | Web del equipo y app del participante, en el mismo proyecto |
| | Vite 8 | Desarrollo y compilación |
| | Tailwind CSS 4, Radix UI, lucide | Estilos, componentes accesibles e iconos |
| | React Router 8 | Rutas y protección por rol |
| | TanStack Query y TanStack Table | Datos del servidor, refresco y tablas |
| | jsPDF | Documentos en PDF |
| | Web Speech API | Dictado por voz, si el navegador lo permite |
| **Servidor de la demo** | Node 24, TypeScript | Sirve las dos aplicaciones, guarda el estado en memoria y habla con el motor |
| | MSW | Simula la misma API en el navegador durante el desarrollo |
| **API del motor** | Python 3.12 o superior, FastAPI, Pydantic, Uvicorn | Replanificar y validar agendas |
| **Optimización** | Google OR-Tools 9.15 (CP-SAT) | Cálculo de agendas con restricciones |
| **Datos** | CSV y JSON | Protocolo, recursos, calendarios y participantes |
| **Calidad** | Vitest, Testing Library, pytest, ESLint, comprobación de tipos | Pruebas automáticas y análisis del código |

**Por qué CP-SAT.** Cuadrar esta agenda es un problema de restricciones exactas: un solo solape la invalida. Asignar citas una a una puede acabar en un callejón sin salida aunque exista solución, y un modelo de lenguaje no garantiza que se cumplan las reglas. CP-SAT busca entre las agendas válidas y, cuando no hay ninguna, puede demostrarlo.

## Arquitectura

```mermaid
flowchart LR
    equip["Web del equipo<br/>/"]
    app["App del participante<br/>/pacient"]
    node["Servidor de la demo<br/>Node, puerto 5200<br/>estado en memoria, sesiones y permisos"]
    api["API del motor<br/>FastAPI, puerto 8001"]
    solver["Motor<br/>CP-SAT"]
    validator["Validador<br/>R01 a R12"]
    data[("Protocolo y calendarios<br/>CSV")]

    equip -->|"/api"| node
    app -->|"/api"| node
    node -->|"/engine/replan<br/>/engine/validate"| api
    api --> solver
    api --> validator
    solver --> validator
    data --> api
```

- **Un servidor para todos los aparatos.** El ordenador y el móvil comparten los mismos datos. Cada pantalla pregunta cada dos segundos si ha habido cambios y solo entonces vuelve a pedir lo que enseña.
- **El motor es una pieza aparte.** Recibe una agenda y un imprevisto, y devuelve alternativas. No guarda nada ni decide nada.
- **La demo no se queda parada.** Si el motor no está disponible, la web usa alternativas preparadas y lo indica al arrancar.

La API del motor tiene tres rutas:

| Ruta | Qué hace |
|---|---|
| `GET /api/health` | Comprueba que el servicio está en marcha |
| `POST /engine/replan` | Devuelve hasta tres alternativas, o la causa de que no haya ninguna |
| `POST /engine/validate` | Comprueba una agenda contra las 12 reglas |

## El motor de planificación

Está en [`backend/engine/`](backend/engine/). Este apartado es un resumen: la formulación matemática, un ejemplo paso a paso y los resultados están en [ExplicacionBackend.pdf](ExplicacionBackend.pdf).

### Dos niveles

Meter en un solo modelo 478 citas, 18 recursos y todos los minutos del año sería inmanejable. Lo dividimos en dos:

1. **Nivel de días.** Elige la fecha de la primera administración y el día de cada prueba. Tiene en cuenta ventanas, plazos de los informes, orden de las visitas, máximo de minutos por día y capacidad aproximada.
2. **Nivel de horas.** Para cada día elegido, asigna hora, profesional, sala y máquina, sin solapes y respetando descansos y traslados.

Si un día no cabe, el segundo nivel devuelve al primero la combinación que falla y este deja de proponerla. Es una descomposición de Benders basada en lógica. Si $K$ es el conjunto de asignaciones que no caben juntas, se añade el corte:

$$\sum_{(t,d) \in K} x_{t,d} \le |K| - 1$$

donde $x_{t,d}$ vale 1 si la prueba $t$ se hace el día $d$.

### Qué optimiza

Entre las agendas válidas, el motor busca mover pocas citas confirmadas, pedir pocos días presenciales, reducir esperas y acercarse a la fecha preferida. Hay tres perfiles, según qué pese más:

| Perfil | Prioridad |
|---|---|
| `balanced` | Equilibrio entre días presenciales, esperas y fecha preferida |
| `earliest` | Respetar la fecha preferida y terminar cuanto antes |
| `minimal_disruption` | Tocar lo mínimo de lo ya confirmado |

### Al reprogramar

1. Las citas ya hechas quedan congeladas.
2. Primero intenta mover solo a las personas afectadas, sin tocar a nadie más.
3. Solo si eso es imposible, recalcula el conjunto penalizando cada cita confirmada que se mueve.
4. Si tampoco hay solución, devuelve la causa.

### Un validador independiente

El validador es un módulo separado del optimizador. Revisa cada agenda terminada contra las 12 reglas, tanto si la ha calculado el motor como si alguien ha movido una cita a mano. Es una segunda comprobación antes de que una propuesta llegue a la pantalla.

| Regla | Qué exige |
|---|---|
| R01 | El consentimiento va antes que cualquier otra prueba |
| R02 | Cada visita cae dentro de su ventana de días |
| R03 | Dentro de una visita se respeta el orden de las pruebas, y el cierre es lo último |
| R04 | La selección exige los informes de analítica, RM y PET amiloide antes de autorizar |
| R05 | La administración va después de la autorización, y esta espera la RM de seguridad cuando toca |
| R06 | La PET tau solo se hace si se ha aceptado, y nunca el mismo día que la PET amiloide |
| R07 | Ningún recurso ni participante está en dos sitios a la vez, con 10 minutos de margen por recurso |
| R08 | Se respetan descansos, traslados entre edificios y el máximo de minutos al día |
| R09 | Se respetan la disponibilidad del participante y los plazos de los informes |
| R10 | Al reprogramar, lo ya hecho no se toca y una persona valida los cambios |
| R11 | Si no hay solución, se explica la causa sin saltarse ninguna regla |
| R12 | Una visita no empieza hasta que se ha cerrado la anterior |

### Resultados

Con los 10 participantes de NEURO-RUTA 02:

- **478 citas** planificadas, sin solapes y con las 470 pruebas obligatorias dentro de ventana.
- **De 2 a 6 segundos** para calcular la agenda completa desde cero, en un portátil enchufado y sin otra carga.
- **Dos protocolos más** probados sin cambiar el motor: uno que comparte los 18 recursos con NEURO-RUTA 02 y otro de una especialidad distinta, con recursos propios.

## El protocolo y los datos

Trabajamos con **NEURO-RUTA 02 v2.1**, un ensayo ficticio de 24 semanas que entrega la organización: 10 participantes, 18 recursos en dos edificios y el calendario completo de 2027. La descripción oficial está en el [protocolo (PDF)](Documentacio/NEURO_RUTA_02_protocol.pdf) y los datos, en [`data/neuro_ruta_02/`](data/neuro_ruta_02/).

### Visitas

D0 es el día de la primera administración. Las ventanas se cuentan en días naturales desde D0.

| Visita | Ventana | Pruebas obligatorias |
|---|---|---|
| **S**, selección | −28 a −1 | A01, A02, A03, A04, A05, A06, A08, A10 (A07 opcional) |
| **B**, basal | −2 a +2 | A02, A03, A04, A08, A09, A10 |
| **W4** | +24 a +32 | A02, A03, A08, A09, A10 |
| **W8** | +52 a +60 | A02, A03, A05, A08, A09, A10 |
| **W12** | +77 a +91 | A02, A03, A04, A08, A09, A10 |
| **W16** | +105 a +119 | A02, A03, A05, A08, A09, A10 |
| **W20** | +133 a +147 | A02, A03, A08, A09, A10 |
| **W24** | +158 a +178 | A02, A03, A04, A05, A10 (A07 opcional) |

### Pruebas

| Código | Prueba | Duración | Necesita | Edificio |
|---|---|---|---|---|
| A01 | Consentimiento informado | 30 min | Neurología y consulta | A |
| A02 | Visita neurológica | 45 min | Neurología y consulta | A |
| A03 | Constantes y extracción | 30 min | Enfermería y box | A |
| A04 | Evaluación neuropsicológica | 75 min | Neuropsicología y sala | A |
| A05 | Resonancia cerebral | 50 min | RM y sala | B |
| A06 | PET amiloide | 120 min | PET y sala | B |
| A07 | PET tau (opcional) | 120 min | PET y sala | B |
| A08 | Validación y autorización | 20 min | Neurología y consulta | A |
| A09 | Administración simulada | 120 min | Enfermería y sillón | A |
| A10 | Cierre de visita | 20 min | Neurología y consulta | A |

### Dónde están los cuellos de botella

- **PET:** solo miércoles y viernes, con dos pruebas al día como máximo.
- **RM:** solo martes y jueves.
- **P005** no puede venir los miércoles y necesita dos PET en la selección: tienen que ser dos viernes distintos.
- **P006** admite 180 minutos de pruebas al día, así que ninguna visita con administración le cabe en un solo día.

### Añadir otro estudio

La web importa un estudio en JSON en tres pasos: subirlo, revisarlo y activarlo. Enseña también qué equipos comparte con los estudios que ya hay. Se puede probar con [`web/public/memo-pilot-01.json`](web/public/memo-pilot-01.json). El motor, por su parte, admite un protocolo distinto a partir de una carpeta con sus CSV y un fichero de reglas.

## Escenarios de prueba

El reto define doce situaciones. Esta tabla dice cuáles se pueden ver en la web.

| Escenario | Situación | En la web |
|---|---|---|
| E01 | Avería de la RM | Sí |
| E02 | Un participante cancela el consentimiento | No, solo probado en el motor |
| E03 | PET fuera de servicio un día | Sí, con el cierre de franjas |
| E04 | Retraso del informe de la RM | No, solo probado en el motor |
| E05 | P003 solo puede venir dos mañanas: sin solución | Sí |
| E06 | PET bloqueada dos meses: sin solución | No, solo probado en el motor |
| E07 | Una sección cierra una franja con citas | Sí |
| E08 | Disponibilidad sin actualizar | Parcial: el recordatorio es manual y simulado |
| E09 | La demanda de PET supera la capacidad | Sí |
| E10 | Un participante pide cambiar una cita | Sí |
| E11 | Un estudio nuevo comparte recursos | Sí |
| E12 | Visita con un efecto adverso activo y otro cerrado | Parcial: no genera la plantilla de la visita siguiente |

El detalle de los 121 requisitos que seguimos, con su pantalla y su fichero, está en [web/REQUISITOS.md](web/REQUISITOS.md).

## Accesibilidad

Muchos participantes son personas mayores, y el daltonismo también afecta al equipo que lee la agenda.

- **Tres paletas alternativas**, en el botón «Colors» de las dos aplicaciones: rojo y verde, azul y amarillo, y alto contraste. Una prueba automática comprueba el contraste de los colores.
- **El color nunca va solo.** Los estados llevan también icono o texto.
- **En el móvil**, la pantalla se desplaza sola hasta la sección que se abre, y hay una barra fija para volver al menú.
- **Letra y botones grandes** en la app del participante, que sigue funcionando con la letra al 200 %.
- **Uso con teclado**, con el foco visible.
- **Dictado por voz** en el diario y en los mensajes.

![Las cuatro paletas en la app del participante](Documentacio/captures/08-colour-blind-mobile.png)

Las paletas se han comprobado con simuladores de daltonismo. Falta probarlas con personas daltónicas, y la app con lector de pantalla. Los criterios completos están en [docs/accessibility.md](docs/accessibility.md).

## Puesta en marcha

### Requisitos

- [Node.js](https://nodejs.org/) 24
- [Python](https://www.python.org/) 3.12 o superior, para el motor

### Instalar y arrancar

En Windows (PowerShell), desde la raíz del repositorio:

```powershell
python -m venv .venv
.venv\Scripts\pip install -r backend\requirements.txt
cd web
npm install
npm run demo
```

En macOS o Linux:

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
cd web
npm install
npm run demo
```

`npm run demo` compila la web, arranca el servidor y pone en marcha el motor. Al terminar escribe las direcciones para el ordenador y para el móvil. La primera vez puede tardar un poco más.

| Qué | Dirección |
|---|---|
| Web del equipo | `http://127.0.0.1:5200/` |
| App del participante | `http://127.0.0.1:5200/pacient` |

Para usar otro puerto, `$env:PORT=5201; npm run demo` en PowerShell o `PORT=5201 npm run demo` en macOS y Linux.

### Entrar

- **Web del equipo:** elige un rol en `/entrar`. El acceso es simulado: sirve cualquier correo, una contraseña de 8 caracteres o más y 6 cifras como código.
- **App del participante:** hay botones de demostración para P001, su hija y P002.
- **Volver a empezar:** en `/entrar` están «Restablir les dades de la demo» y «Afegir un cas sense solució».

### Usarlo con el móvil

El móvil y el ordenador tienen que estar en la misma red, y muchas redes públicas no dejan que los aparatos se vean. Lo más fiable es compartir la conexión desde el portátil. Los pasos están en [web/README.md](web/README.md#la-red).

### Solo el motor

Con el entorno de Python instalado, desde la raíz:

```powershell
.venv\Scripts\python backend\run_demo.py
```

Calcula las agendas, pasa el validador, ejecuta los escenarios E01 a E06 y escribe un informe en la terminal. Con `--export-dir output_demo` guarda también los resultados en JSON y CSV.

> El cálculo desde cero tiene un límite de tiempo. Con el portátil en batería o muy cargado puede agotarlo: el perfil sale como `UNKNOWN` y el informe se detiene con un error. Enchufa el ordenador, cierra otros programas y repítelo.

## Pruebas

| Dónde | Orden | Resultado a 13-12-2026 |
|---|---|---|
| Motor y su API, desde la raíz | `.venv\Scripts\python -m pytest` | 60 de 60 |
| Web, app y servidor, desde `web/` | `npm test` | 426 de 426 |
| Tipos, desde `web/` | `npx tsc -b` | Sin errores |
| Estilo, desde `web/` | `npm run lint` | Sin errores |

Las pruebas del motor cubren las 12 reglas una a una, los escenarios oficiales, la reprogramación y los protocolos nuevos. Tienen límites de tiempo, así que alguna puede fallar si el ordenador va en batería o está muy cargado: conviene ejecutarlas enchufado y sin la demo en marcha.

## Estructura del repositorio

```text
backend/
  engine/            Motor: carga de datos, optimizador, validador, capacidad y escenarios
  app/               API del motor (FastAPI)
  tests/             Pruebas del motor y de la API
  run_demo.py        Informe del motor en la terminal
data/
  neuro_ruta_02/     Datos sintéticos oficiales, en CSV
web/
  src/features/      Pantallas de la web del equipo
  src/portal/        App del participante
  src/api/           Cliente y contrato de la API
  src/mocks/         API simulada y datos de la demo
  server/            Servidor de la demo y conexión con el motor
docs/                Especificación de la versión completa
Documentacio/        Material del reto, guion, diseños y capturas
output_demo/         Ejemplo de resultados del motor
ExplicacionBackend.pdf   Informe técnico del motor
```

## Seguridad y privacidad

**Lo que hace el prototipo**

- Solo usa datos sintéticos.
- Comprueba los permisos en cada petición: cada participante ve lo suyo, y cada familiar, lo que se le ha autorizado.
- El familiar no ve el diario ni las consultas del participante.
- Registra los cambios con autor, fecha y motivo, sin copiar el texto del diario ni de los mensajes.
- Al añadir una visita al calendario del móvil, no indica qué pruebas son.

**Lo que haría falta para usarlo de verdad**

Identificación segura, HTTPS, base de datos cifrada, auditoría que no se pueda modificar, evaluación de impacto y acuerdo con el hospital. Lo tenemos planteado en [docs/security.md](docs/security.md), que trata el RGPD y la matriz de permisos.

## Limitaciones

- **No guarda los datos.** El estado vive en memoria y se pierde al parar el servidor.
- **El acceso, los SMS y los correos son simulados.** No se envía nada fuera de la aplicación.
- **No está integrado** con SAP, REDCap ni Outlook. Tampoco importa calendarios en Excel desde la web.
- **No hemos medido el tiempo que ahorra** ni lo hemos probado con profesionales o participantes.
- **No lo hemos probado con doce ensayos a la vez.** La escala comprobada es la de NEURO-RUTA 02 más un segundo estudio.
- **El motor no garantiza el óptimo global.** Planifica a los participantes por orden de dificultad y dentro de un límite de tiempo. Las agendas son válidas, pero podría existir una mejor.
- **El motor depende de la velocidad del ordenador.** Si agota el tiempo al calcular una agenda desde cero, no devuelve ninguna, aunque exista.
- **No admite enmiendas** de un protocolo en marcha.
- **Algunas acciones son solo visuales:** las bajas de «Gestió de metges» y las averías marcadas en «Capacitat» no mueven la agenda. El tablero de Direcció usa cifras de ejemplo, y lo indica.
- **Los textos para participantes son de ejemplo.** Los tendría que validar el equipo clínico.

## Próximos pasos

1. Probarlo con coordinación y con participantes, y medir el tiempo que ahorra.
2. Añadir base de datos, identificación real y auditoría permanente.
3. Importar calendarios desde las herramientas que ya usa la Unitat.
4. Admitir versiones y enmiendas de un protocolo.
5. Comprobar el motor con la carga real de la Unitat.
6. Enviar los avisos por SMS o correo, con el consentimiento de cada persona.

## Documentación

**Para entender el proyecto**

| Documento | Contenido |
|---|---|
| [Guion de la demo (PDF)](Documentacio/Guion-demo.pdf) | Recorrido de la presentación, con capturas |
| [Demo guiada de la web (PDF)](web/DEMO.pdf) | Las pantallas principales, paso a paso |
| [Explicación del motor (PDF)](ExplicacionBackend.pdf) | Modelo matemático, ejemplo y resultados |

**Material del reto**

| Documento | Contenido |
|---|---|
| [Enunciado del reto (PDF)](Documentacio/BitsxLaMarato_Enunciat_del_repte.docx.pdf) | Qué pide el Hospital de Sant Pau |
| [Protocolo NEURO-RUTA 02 (PDF)](Documentacio/NEURO_RUTA_02_protocol.pdf) | Visitas, pruebas y reglas del ensayo ficticio |
| [Calendarios y datos de 2027 (Excel)](Documentacio/NEURO_RUTA_02_calendaris_i_dades_2027.xlsm) | Los datos originales |

**Para desarrollar**

| Documento | Contenido |
|---|---|
| [web/README.md](web/README.md) | Arranque, red y ensayo de la demo |
| [web/REQUISITOS.md](web/REQUISITOS.md) | Estado de cada requisito |
| [web/CONTRATO-CAMBIOS.md](web/CONTRATO-CAMBIOS.md) | Cambios en la API |
| [Diseño de la web](Documentacio/2026-12-12-diseno-web-profesional.md) y [de la app](Documentacio/2026-12-12-diseno-app-paciente.md) | Decisiones de diseño |

**La versión completa**

La carpeta `docs/` describe el producto que construiríamos después del hackathon, con el nombre provisional «RutaVisita». Incluye partes que **este prototipo no tiene**, como la base de datos o la identificación con tokens: [producto](docs/PRD.md), [API](docs/api.md), [modelo de datos](docs/data-model.md), [despliegue](docs/deployment.md), [seguridad](docs/security.md), [pruebas](docs/testing.md) y [accesibilidad](docs/accessibility.md).

## Equipo

Somos **NeuroMinds**.

- **Aftab Ahmed Choudhry.** Ingeniería Informática (Computación) y máster MIRI. Motor de optimización, validador, análisis de capacidad, API del motor y su conexión con la web.
- **Laura Rovira.** Mejoras de la web del equipo (agenda, pacientes, médicos, capacidad, imprevistos y chat) y de la app del participante.
- **Sandra.** Ingeniería en Diseño Industrial, Ingeniería Mecánica y máster en Ingeniería Biomédica. Producto, experiencia de uso y presentación.
- **Víctor Salinas Montanuy.** Estudiante de Ingeniería del Software en la UPC. Web del equipo, app del participante, servidor de la demo y accesibilidad.

Gracias a la Unitat de Memòria del Hospital de Sant Pau por plantear el reto, y a la organización de BitsxLaMarató.
