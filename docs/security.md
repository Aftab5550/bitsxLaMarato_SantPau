# Seguridad y protección de datos (RGPD) · RutaVisita

Documento de referencia de seguridad, privacidad y cumplimiento normativo. Complementa la sección 8 del PRD y se mantiene alineado con `requirements.md` (SEC-01 a SEC-12) y `data-model.md`.

> Este documento recoge requisitos de diseño y una lista de cumplimiento. No sustituye la valoración del delegado de protección de datos (DPD) ni del comité de ética de la investigación con medicamentos (CEIm) del hospital.

## 1. Alcance y principios

- **Datos tratados:** datos de salud de participantes en estudios clínicos (categoría especial, art. 9 RGPD), en forma seudonimizada, más datos de personal del hospital (usuarios y roles).
- **Hackathon y desarrollo:** solo datos sintéticos. No se usan datos reales en ningún entorno de desarrollo, pruebas o demostración.
- **Versión real:** el diseño debe soportar datos reales sin cambios de arquitectura.
- **Principio rector:** la herramienta planifica visitas; no decide pruebas médicas. Cualquier cambio de protocolo lo valida el investigador principal.

## 2. Marco normativo aplicable

| Norma | Qué aporta al proyecto |
| --- | --- |
| Reglamento (UE) 2016/679 (RGPD) | Principios (art. 5), bases jurídicas (art. 6), categorías especiales (art. 9), derechos (arts. 12 a 22), protección desde el diseño (art. 25), encargado (art. 28), registro de actividades (art. 30), seguridad (art. 32), brechas (arts. 33 y 34), EIPD (art. 35), DPD (arts. 37 a 39) |
| Ley Orgánica 3/2018 (LOPDGDD) | Disposición adicional 17ª sobre tratamientos de datos de salud en investigación; derechos digitales |
| Ley 14/2007 de Investigación biomédica | Consentimiento, confidencialidad y uso de datos en investigación biomédica |
| Ley 41/2002 de autonomía del paciente | Información, consentimiento y documentación clínica |
| Real Decreto 1090/2015 | Ensayos clínicos con medicamentos y papel del CEIm |
| Esquema Nacional de Seguridad (RD 311/2022) | Medidas de seguridad si se integra en sistemas de la administración pública sanitaria |

## 3. Principios del RGPD aplicados al diseño (art. 5)

| Principio | Cómo se cumple en RutaVisita |
| --- | --- |
| Licitud, lealtad y transparencia | Base jurídica definida por el CEIm y el DPD; información clara al participante en el portal y en el itinerario |
| Limitación de la finalidad | Los datos solo se usan para planificar visitas; ninguna otra finalidad sin nueva base jurídica |
| Minimización | Solo los campos de `data-model.md`; sin nombre, DNI, CIP ni diagnóstico detallado (SEC-04) |
| Exactitud | El hospital es la fuente de verdad; el portal muestra el plan vigente y las correcciones se propagan al replanificar |
| Limitación del plazo de conservación | Retención definida por estudio y borrado o anonimización al cerrarlo (SEC-11) |
| Integridad y confidencialidad | Cifrado, control de acceso por rol, auditoría y copias cifradas (sección 5) |
| Responsabilidad proactiva | Registro de actividades, EIPD, auditoría de solo inserción y esta documentación |

## 4. Seudonimización y minimización

- La aplicación trabaja solo con un código de participante (`participant.id`). La tabla que lo une a la identidad real vive fuera de la aplicación, en el sistema del hospital (SEC-03).
- Los mensajes y avisos al paciente no incluyen datos clínicos detallados: solo fecha, hora, lugar, duración, preparación y acompañante.
- Las exportaciones (CSV, iCal) usan seudónimos y quedan registradas en la auditoría (SEC-09).
- Los registros técnicos (logs) no contienen datos personales ni contenido de mensajes.
- Los datos sintéticos de prueba se generan con una semilla y no derivan de datos reales.

## 5. Medidas técnicas y organizativas (art. 32)

### 5.1 Identidad y acceso

| Medida | Detalle | Req. |
| --- | --- | --- |
| Contraseñas | Hash con Argon2id; política de longitud mínima; sin contraseñas en el repositorio | SEC-01 |
| Sesiones | JWT de vida corta (15 min) con refresh y rotación; cierre de sesión que invalida el refresh | SEC-01 |
| MFA y SSO | Versión ampliada: SSO hospitalario (OIDC o SAML) y segundo factor | SEC-01 |
| Autorización | Control por rol y por estudio en el backend, en cada endpoint; nunca solo en el frontend | SEC-02 |
| Principio de mínimo privilegio | Cada rol accede solo a lo que necesita (matriz de la sección 6) | SEC-02 |
| Acceso del paciente | Enlace de un solo uso o código de caducidad corta; solo ve sus propios datos | SEC-02 |
| Bloqueo por abuso | Limitación de intentos en login y en endpoints costosos (planificación) | SEC-08 |

### 5.2 Datos y comunicaciones

| Medida | Detalle | Req. |
| --- | --- | --- |
| Cifrado en tránsito | TLS 1.2 o superior en todos los servicios expuestos; HSTS | SEC-06 |
| Cifrado en reposo | Disco o base de datos cifrados; cifrado por campo en la versión ampliada | SEC-06 |
| Secretos | Solo en variables de entorno o gestor de secretos; nunca en el repositorio | SEC-06 |
| Validación de entrada | Esquemas Pydantic, consultas parametrizadas, límites de tamaño en importaciones | SEC-07 |
| Cabeceras y CORS | CSP, HSTS, X-Content-Type-Options; CORS cerrado a los orígenes de las aplicaciones | SEC-07 |
| Copias de seguridad | Cifradas, con prueba de restauración y plazo de retención definido | SEC-11 |

### 5.3 Trazabilidad

- Registro de auditoría de solo inserción: quién, cuándo, qué acción, sobre qué entidad, estado antes y después (SEC-05).
- Se registran lecturas de datos de participantes, cambios de plan, imprevistos, mensajes, exportaciones y cambios de roles.
- Ningún rol, administrador incluido, puede modificar ni borrar el registro de auditoría.
- Retención del registro de auditoría definida por el DPD.

### 5.4 Desarrollo seguro

- Escaneo de dependencias y secretos en cada integración: `pip-audit`, `npm audit`, `gitleaks` (SEC-10).
- Análisis estático: `bandit` y `ruff` en backend; reglas de lint de seguridad en frontend.
- Revisión de código por pares obligatoria en cambios que toquen autenticación, autorización o datos.
- Pruebas automáticas de autorización por rol (ver `testing.md`).
- Entornos separados: desarrollo y demostración con datos sintéticos; producción aislada con datos reales.

## 6. Matriz de roles y permisos

| Rol | Puede | No puede |
| --- | --- | --- |
| Coordinadora | Importar datos, planificar, registrar imprevistos, editar y reagendar citas, atender mensajes, ver todo su estudio | Ver otros estudios; borrar o editar la auditoría |
| Profesional de prueba | Ver la agenda de su recurso; marcar una cita como hecha o no hecha | Ver datos de participantes más allá de seudónimo, hora y preparación |
| Investigador principal | Ver KPIs y cumplimiento de protocolo en solo lectura | Editar citas o datos |
| Participante (portal) | Ver su propio itinerario, avisos y mensajes; confirmar o pedir cambio de visita | Ver nada de otros participantes |
| Administrador | Gestionar usuarios y roles | Ver datos clínicos o de participantes |

Cada fila de esta matriz tiene al menos un test automático que verifica el "no puede" (ver `testing.md`).

## 7. Derechos de los interesados (arts. 15 a 22)

| Derecho | Cómo se atiende | Observaciones |
| --- | --- | --- |
| Acceso (art. 15) | Exportación de los datos del participante desde la aplicación del hospital | Respuesta en el plazo legal de un mes |
| Rectificación (art. 16) | La coordinadora corrige el dato; la corrección se registra en auditoría | El dato maestro está en el sistema del hospital |
| Supresión (art. 17) | Borrado del participante en la aplicación | Con las limitaciones que permite la normativa de investigación |
| Limitación (art. 18) | Marca de participante bloqueado: no se planifica ni se contacta | |
| Portabilidad (art. 20) | Exportación estructurada (CSV o JSON) | Aplica según la base jurídica |
| Oposición (art. 21) | Se gestiona con el equipo del estudio y el DPD | |
| Retirada del consentimiento | Se registra y desencadena la baja del participante en la planificación | Sin efecto retroactivo sobre lo ya tratado |

Las comunicaciones que usan decisiones automatizadas se limitan a la propuesta de agenda; toda decisión relevante la valida una persona del equipo (art. 22 no aplica a decisiones con intervención humana).

## 8. Documentación de cumplimiento para la versión real

| Documento | Responsable | Estado en el hackathon |
| --- | --- | --- |
| Evaluación de impacto (EIPD, art. 35), obligatoria por datos de salud a gran escala | Hospital con el DPD; borrador a partir de `data-model.md` | Borrador por preparar |
| Registro de actividades de tratamiento (art. 30) | Hospital | Pendiente |
| Contrato de encargado del tratamiento (art. 28) si hay proveedor | Hospital y proveedor | Pendiente |
| Informe del CEIm y hoja de información al participante | Investigador principal | Pendiente |
| Procedimiento de brechas de seguridad (arts. 33 y 34) | Hospital | Pendiente |
| Plan de retención y borrado al cerrar el estudio | Investigador principal y DPD | Pendiente |

## 9. Gestión de incidentes y brechas

1. Detección: alertas de acceso anómalo, intentos fallidos y errores de autorización registrados en logs y auditoría.
2. Contención: bloqueo de la cuenta o del recurso afectado y rotación de secretos.
3. Evaluación: el responsable de seguridad y el DPD valoran el riesgo para los participantes.
4. Notificación: a la autoridad de control (AEPD o APDCAT, según corresponda) en un máximo de 72 horas si hay riesgo, y a los afectados si el riesgo es alto.
5. Cierre: análisis de causa, medidas correctoras y anotación en el registro de incidentes.

## 10. Lista de verificación antes de cerrar una tarea que toque datos

- [ ] Solo se usan datos seudonimizados y los campos mínimos necesarios.
- [ ] El acceso se comprueba por rol y por estudio en el backend.
- [ ] La acción queda en el registro de auditoría.
- [ ] Hay un test de autorización para el nuevo endpoint o pantalla.
- [ ] La entrada se valida y las consultas están parametrizadas.
- [ ] No hay secretos ni datos reales en el repositorio, ficheros de prueba o logs.
- [ ] Los mensajes al paciente no incluyen datos clínicos detallados.
- [ ] Los escaneos de dependencias y secretos pasan en CI.
- [ ] Si se añade un campo de datos, se actualizan `data-model.md` y la EIPD.

## 11. Fuentes

- [Reglamento General de Protección de Datos](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [LOPDGDD](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673)
- [Ley 14/2007 de Investigación biomédica](https://www.boe.es/buscar/act.php?id=BOE-A-2007-12945)
- [Ley 41/2002 de autonomía del paciente](https://www.boe.es/buscar/act.php?id=BOE-A-2002-22188)
- [Real Decreto 1090/2015 de ensayos clínicos](https://www.boe.es/buscar/act.php?id=BOE-A-2015-14082)
- [Esquema Nacional de Seguridad](https://www.boe.es/buscar/act.php?id=BOE-A-2022-7191)
