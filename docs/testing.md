# Estrategia de pruebas · RutaVisita

Cómo se verifica cada requisito. El criterio de aceptación de cada RF, RNF y SEC se convierte en un test automático; un requisito solo se da por hecho cuando su test pasa.

## 1. Principios

- Escribir el test antes o a la vez que el código.
- Cada commit cita los identificadores de requisito que cubre (RF-xx, RNF-xx, SEC-xx).
- El validador independiente es la red de seguridad del motor: ningún plan sale de la API sin pasar por él.
- Los datos de prueba son sintéticos y reproducibles con semilla.
- La integración continua bloquea la integración si falla un test, el lint o un escaneo.

## 2. Niveles de prueba

| Nivel | Qué comprueba | Herramientas |
| --- | --- | --- |
| Unitarias | Funciones del dominio, validador de reglas, adaptador de importación | pytest |
| Basadas en propiedades | El validador y el motor frente a datasets aleatorios | pytest con Hypothesis |
| Motor | Restricciones duras, objetivo, tiempos, determinismo | pytest |
| API | Endpoints, códigos de error, autenticación y autorización | pytest con cliente de FastAPI |
| Frontend | Componentes y lógica de pantallas | Vitest |
| Extremo a extremo | Flujos completos en las dos aplicaciones | Playwright |
| Accesibilidad | Auditoría automática y simulación de daltonismo | axe, Lighthouse |
| Seguridad | Autorización por rol, inyección, dependencias y secretos | pytest, bandit, pip-audit, npm audit, gitleaks |
| Rendimiento | Tiempos de plan y replanificación | pytest con límite de tiempo |

## 3. Pruebas del motor y el validador

| Prueba | Criterio de paso | Req. |
| --- | --- | --- |
| Plan del dataset oficial | Menos de 30 s y cero violaciones | RF-03, RNF-01 |
| Replanificación tras imprevisto | Menos de 10 s; solo cambian citas afectadas o imprescindibles | RF-10, RNF-01 |
| Alternativas | Hasta 3 alternativas comparables, cada una con su diff y validada | RF-31 |
| Prerrequisitos con separación mínima y máxima | El plan siempre la cumple | RF-05 |
| Cada tipo de incompatibilidad (mismo día, separación, orden) | Un test por tipo | RF-06 |
| Disponibilidad y solapamientos | Ninguna cita fuera de hueco ni recurso con dos citas a la vez | RF-07 |
| Reglas duras R01 a R12 | Al menos un caso que cumple y otro que viola cada regla | RNF-02 |
| Ciclo de prerrequisitos | Se detecta y se nombran las pruebas implicadas | RF-02 |
| Inviabilidad | Se informa de la prueba y la restricción causante sin fallar todo el plan | RF-08 |
| Determinismo | Misma entrada y misma semilla producen el mismo plan | RNF-03 |
| Multiprotocolo | Varios protocolos comparten recursos sin solapamientos | RF-32 |
| Comparación con heurística | Visitas y espera menores o iguales que la base | RF-04 |
| Citas `locked` | Nunca se mueven al replanificar | RF-30 |

### 3.1 Casos límite a cubrir

- Participante sin ningún hueco disponible.
- Recurso saturado (RM o PET) con varios participantes compitiendo.
- Ciclo de prerrequisitos.
- Imprevisto que bloquea un recurso durante todo el horizonte.
- Participante que cancela y deja huecos reutilizables.
- Ventana de protocolo que se cierra antes del primer hueco posible.
- Prueba con ayuno que no cabe antes de la hora límite.
- Dos estudios que comparten recurso con reglas distintas.
- Dataset con columna obligatoria vacía.

## 4. Pruebas de la API y de seguridad

| Prueba | Criterio de paso | Req. |
| --- | --- | --- |
| Login | Contraseña incorrecta devuelve 401; límite de intentos devuelve 429 | SEC-01, SEC-08 |
| Caducidad del token | Un token caducado devuelve 401 | SEC-01 |
| Autorización por rol | Para cada fila "No" de la matriz de `api.md` hay un test que devuelve 403 o 404 | SEC-02 |
| Aislamiento entre estudios | Un usuario de un estudio no ve datos de otro | SEC-02, RF-28 |
| Acceso del participante | Solo ve sus propios datos; el resto devuelve 404 | SEC-02 |
| Auditoría | Cada cambio y lectura relevante crea una fila; la tabla no admite edición ni borrado | SEC-05 |
| Validación de entrada | Campos erróneos devuelven 422 con campo y fila | SEC-07 |
| Inyección | Entradas con caracteres de inyección no alteran consultas | SEC-07 |
| Límite de tamaño | Un fichero de importación demasiado grande se rechaza | SEC-07 |
| Dependencias y secretos | Los escaneos pasan en CI | SEC-10 |
| Exportaciones | Solo contienen seudónimos y quedan registradas | SEC-09 |
| Mensajes | No se guardan ni se muestran datos clínicos detallados | SEC-04 |

## 5. Pruebas de las aplicaciones

| Prueba | Criterio de paso | Req. |
| --- | --- | --- |
| Importar y planificar | Flujo completo de la coordinadora hasta ver el calendario | RF-01, RF-03, RF-11 |
| Imprevisto y diff | Tras bloquear un recurso se ve el diff y el número de citas movidas | RF-09, RF-10 |
| Conflictos visibles | Los conflictos se marcan con color, icono y texto | RF-11, AC-02 |
| Itinerario del paciente | Se muestra y se imprime en catalán y castellano | RF-13, RNF-06 |
| Aviso de cambio | Tras replanificar, el portal muestra el aviso y la nueva cita | RF-22, RF-24 |
| Petición del paciente | Una petición llega a la coordinadora y se registra como imprevisto | RF-26 |
| Mensajería | Mensajes de ida y vuelta entre paciente y coordinadora | RF-25 |
| Vistas por rol | Cada rol solo ve sus pantallas | RF-23 |
| Textos externalizados | Ningún texto de interfaz escrito a mano en los componentes | RNF-06 |

## 6. Accesibilidad y usabilidad

Se aplican las verificaciones de `accessibility.md`:

- Auditoría con axe y Lighthouse con puntuación de 90 o más.
- Simulación de protanopia, deuteranopia y tritanopia sobre capturas de cada pantalla.
- Revisión en escala de grises.
- Recorrido completo con teclado.
- Prueba con al menos tres personas ajenas al equipo, una de ellas mayor.
- Prueba de la coordinadora: plan generado y entendido en menos de 3 minutos.

## 7. Integración continua

Cada integración ejecuta, en este orden:

1. Lint y formato: `ruff` y reglas de ESLint.
2. Tipos: `mypy` y TypeScript estricto.
3. Pruebas unitarias, de propiedades, del motor y de la API.
4. Pruebas de frontend.
5. Escaneos: `bandit`, `pip-audit`, `npm audit` y `gitleaks`.
6. Pruebas de extremo a extremo en la rama principal.
7. Auditoría de accesibilidad en la rama principal.

Un fallo en cualquier paso impide integrar.

## 8. Cobertura mínima orientativa

| Área | Objetivo |
| --- | --- |
| Validador de reglas R01 a R12 | 100 % de las reglas con caso positivo y negativo |
| Motor | Todos los tipos de restricción y objetivo |
| Autorización | Todas las combinaciones rol y endpoint de `api.md` |
| Resto del backend | 80 % de líneas |
| Frontend | Flujos principales cubiertos de extremo a extremo |

## 9. Lista de verificación antes de dar una tarea por terminada

- [ ] El test del criterio de aceptación existe y pasa.
- [ ] Los casos límite relevantes están cubiertos.
- [ ] El plan pasa por el validador con cero violaciones.
- [ ] Hay test de autorización si se añade un endpoint o pantalla.
- [ ] La integración continua pasa entera.
- [ ] El commit cita los requisitos cubiertos.
- [ ] Se actualiza `progress.md`.
