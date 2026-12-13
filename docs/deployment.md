# Despliegue y operación · RutaVisita

Cómo se construye, se arranca y se opera la aplicación. Desarrolla RNF-07, RNF-09, RNF-10, SEC-06 y SEC-11 del PRD.

## 1. Arquitectura de despliegue

Monolito modular con tres piezas: frontend web (aplicación del hospital y portal del paciente), API en Python con el motor en proceso, y base de datos.

| Componente | Tecnología | Notas |
| --- | --- | --- |
| Frontend | React, TypeScript y Vite | Dos aplicaciones sobre la misma base de componentes |
| API y motor | FastAPI con OR-Tools CP-SAT en proceso | `/engine/replan` y `/engine/validate` |
| Base de datos | PostgreSQL 16 (SQLite en desarrollo) | Auditoría de solo inserción |
| Proxy | Servidor inverso con TLS | Cabeceras de seguridad y límites de tasa |

## 2. Entornos

| Entorno | Datos | Uso |
| --- | --- | --- |
| Desarrollo | Sintéticos | Trabajo diario del equipo |
| Demostración | Sintéticos con semilla fija | DemoFair; funciona sin internet |
| Preproducción | Sintéticos o anonimizados | Pruebas con el hospital |
| Producción | Reales seudonimizados | Solo tras EIPD y autorización del hospital |

Los datos reales nunca entran en desarrollo ni en demostración.

## 3. Arranque local

Todo arranca con un único comando (RNF-07):

```bash
cp .env.example .env
docker compose up
```

| Servicio | Dirección |
| --- | --- |
| Aplicación del hospital | `http://localhost:5173` |
| Portal del paciente | `http://localhost:5174` |
| API y documentación | `http://localhost:8000/docs` |

Se prueba en un portátil limpio antes de la demostración.

## 4. Configuración

La configuración vive en variables de entorno; el repositorio solo incluye `.env.example` sin valores reales (SEC-06).

| Variable | Descripción |
| --- | --- |
| `DATABASE_URL` | Conexión a la base de datos |
| `JWT_SECRET` | Clave de firma de tokens |
| `JWT_ACCESS_MINUTES` | Vida del token de acceso (15) |
| `ALLOWED_ORIGINS` | Orígenes permitidos por CORS |
| `SOLVER_TIME_LIMIT_S` | Límite de tiempo del solver (20) |
| `SOLVER_WORKERS` | Hilos del solver (8) |
| `DEFAULT_LANG` | Idioma por defecto (`ca`) |
| `ENVIRONMENT` | `dev`, `demo`, `staging` o `prod` |

## 5. Rendimiento y límites

- Plan completo del dataset oficial en menos de 30 s y replanificación en menos de 10 s (RNF-01).
- Alternativas de replanificación en menos de 1 s en los casos de referencia.
- Límite de tiempo del solver configurable; se devuelve la mejor solución factible y el gap.
- Rate limiting en login y en endpoints de planificación (SEC-08).

## 6. Observabilidad (RNF-09)

| Qué se registra | Dónde se ve |
| --- | --- |
| Duración, estado (óptimo, factible, inviable) y valor del objetivo de cada ejecución | Panel de la coordinadora y logs |
| Violaciones del validador (siempre 0 en planes aplicados) | Panel y logs |
| Errores de la API y tiempos de respuesta | Logs estructurados |
| Accesos y cambios | Registro de auditoría |

Los logs no contienen datos personales ni el contenido de los mensajes.

## 7. Copias de seguridad y recuperación (SEC-11)

- Copias de la base de datos cifradas y periódicas.
- Prueba de restauración antes de la puesta en marcha y de forma regular.
- Plazo de retención y borrado definido con el DPD y el CEIm.

## 8. Despliegue de la versión real

- Infraestructura del hospital, o nube con región UE y contrato de encargado del tratamiento (SEC-12).
- TLS 1.2 o superior y base de datos cifrada en reposo (SEC-06).
- SSO hospitalario y segundo factor (SEC-01).
- Integración con el sistema de agenda mediante HL7 FHIR (`Appointment`, `Schedule`, `Slot`).
- Cumplimiento del Esquema Nacional de Seguridad si se integra en sistemas públicos.

## 9. Plan de contingencia de la demostración (RNF-10)

| Riesgo | Mitigación |
| --- | --- |
| Falla internet | La aplicación no depende de servicios externos; demo ensayada en modo avión |
| Falla el portátil | Segundo equipo con el mismo `docker compose up` y vídeo de respaldo de 2 minutos |
| Falla el solver | Heurística voraz detrás de la misma interfaz `Planner` |
| Datos inesperados | Escenario fijo con semilla y datos sintéticos precargados |

## 10. Lista de verificación previa a una entrega

- [ ] `docker compose up` funciona en un equipo limpio.
- [ ] `.env.example` está al día y no hay secretos en el repositorio.
- [ ] Los escaneos de dependencias y secretos pasan.
- [ ] Las pruebas de integración continua pasan.
- [ ] La demostración se ha ensayado sin internet.
- [ ] El vídeo de respaldo está listo.
- [ ] `README.md` y `progress.md` están actualizados.
