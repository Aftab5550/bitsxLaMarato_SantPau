# Accesibilidad y usabilidad · RutaVisita

Requisitos de usabilidad (user-friendly) y accesibilidad de las dos aplicaciones: el portal del paciente y la aplicación del hospital. Desarrolla RNF-04, RNF-05, RNF-06, RNF-11 y RNF-12 del PRD.

## 1. Objetivos

- Que una persona mayor, o su cuidador, consulte y prepare su visita sin ayuda.
- Que una coordinadora genere y entienda un plan en menos de 3 minutos sin formación.
- Que ninguna información dependa solo del color, para personas con daltonismo.
- Que ambas aplicaciones cumplan WCAG 2.2 nivel AA.

## 2. Principios de usabilidad (user-friendly)

| Principio | Aplicación |
| --- | --- |
| Una acción principal por pantalla | Cada pantalla tiene un único botón destacado |
| Lenguaje claro | Frases cortas, sin jerga médica ni siglas sin explicar ("análisis de sangre", no "analítica de coagulación" sin contexto) |
| Información en el orden que se necesita | Primero fecha y hora, luego qué hay que hacer, luego dónde |
| Errores que ayudan | El mensaje dice qué ha pasado y qué hacer a continuación |
| Prevención de errores | Confirmación antes de cancelar o cambiar una visita; opción de deshacer cuando sea posible |
| Coherencia | Mismos nombres, iconos y posiciones en todas las pantallas |
| Tamaños generosos | Texto base de 18 px o más; botones y áreas táctiles de al menos 44 x 44 px |
| Sin límites de tiempo ocultos | Las sesiones avisan antes de caducar |
| Idiomas | Catalán y castellano con cambio visible en todas las pantallas; textos externalizados (i18n) |

## 3. Requisitos de daltonismo

| ID | Requisito | Verificación |
| --- | --- | --- |
| AC-01 | El color nunca es el único medio para transmitir información: todo estado lleva además icono y texto (WCAG 1.4.1) | Revisión de cada pantalla en escala de grises |
| AC-02 | Los conflictos del calendario se señalan con icono de aviso, etiqueta "Conflicto" y borde con patrón, además del color | Prueba visual con simulación de daltonismo |
| AC-03 | Los estados de cita (planificada, confirmada, hecha, no presentada, cancelada) se distinguen por icono y texto | Captura de cada estado en las tres simulaciones |
| AC-04 | Paleta validada para protanopia, deuteranopia y tritanopia; se evita depender de rojo frente a verde | Simulación sobre capturas de todas las pantallas |
| AC-05 | Contraste de texto de al menos 4,5:1 (3:1 para texto grande) y de componentes de interfaz y gráficos de al menos 3:1 (WCAG 1.4.3 y 1.4.11) | Auditoría automática y comprobación manual |
| AC-06 | Las series de las gráficas usan colores distinguibles y además marcadores, patrones o etiquetas directas | Revisión de cada gráfica |
| AC-07 | Los enlaces se distinguen del texto por algo más que el color (subrayado) | Revisión visual |
| AC-08 | Los estados de formulario (error, éxito) llevan icono y mensaje de texto | Revisión de formularios |

### 3.1 Paleta de partida

Colores con buena separación para las tres variantes de daltonismo, a confirmar con la simulación antes de fijarlos:

| Uso | Color | Complemento obligatorio |
| --- | --- | --- |
| Acción principal | Azul oscuro `#1F4E9C` | Texto del botón |
| Éxito o confirmado | Azul verdoso `#0B7A75` | Icono de verificación y texto |
| Aviso o conflicto | Naranja `#B35900` | Icono de aviso y texto |
| Error o cancelado | Magenta oscuro `#9C1F5E` | Icono de cruz y texto |
| Neutro | Gris `#4A4A4A` | Texto |

Los valores son orientativos: se validan con el comprobador de contraste y la simulación antes de cerrarlos.

## 4. Accesibilidad general (WCAG 2.2 AA)

- **Teclado:** todo se puede usar solo con teclado, con foco visible y orden lógico.
- **Lector de pantalla:** etiquetas, roles y textos alternativos correctos; avisos dinámicos con regiones activas.
- **Zoom:** la interfaz funciona hasta el 200 % sin pérdida de contenido ni de funciones.
- **Movimiento:** sin animaciones que parpadeen; respeto de la preferencia de reducción de movimiento.
- **Formularios:** etiquetas visibles, ayuda contextual y validación clara.
- **Impresión:** el itinerario imprimible mantiene tamaño de letra, contraste y no depende del color.
- **Móvil:** diseño adaptable (responsive) desde 360 px de ancho.

## 5. Verificación

| Prueba | Herramienta | Criterio de paso |
| --- | --- | --- |
| Auditoría automática | axe y Lighthouse | Puntuación de accesibilidad de 90 o más y cero incidencias graves |
| Simulación de daltonismo | Simuladores de protanopia, deuteranopia y tritanopia sobre capturas | Toda la información sigue siendo comprensible |
| Escala de grises | Captura en grises de cada pantalla | Ningún estado depende del color |
| Teclado | Recorrido manual de los flujos principales | Todos los flujos se completan sin ratón |
| Lector de pantalla | Pruebas con un lector de pantalla | Los flujos principales se entienden al escucharlos |
| Prueba con personas usuarias | Al menos tres personas ajenas al equipo, una de ellas mayor | Completan las tareas principales sin ayuda |
| Tiempo de la coordinadora | Prueba con una persona sin formación | Genera y entiende un plan en menos de 3 minutos |

## 6. Lista de verificación para cada pantalla nueva

- [ ] Una acción principal clara.
- [ ] Texto en lenguaje claro y en catalán y castellano.
- [ ] Texto de 18 px o más y áreas táctiles de 44 px o más.
- [ ] Contraste verificado.
- [ ] Ninguna información depende solo del color.
- [ ] Uso completo con teclado y foco visible.
- [ ] Probada en las tres simulaciones de daltonismo.
- [ ] Puntuación de accesibilidad de 90 o más.
