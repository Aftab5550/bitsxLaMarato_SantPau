# Cambios en el contrato de la API

La copia viva es `src/api/contract.ts`. Aquí se apunta lo que cambia respecto a la propuesta inicial, para acordarlo con backend (Marta) y motor (Aftab).

## Fase 2: imprevistos

| Cambio | Para qué |
|---|---|
| `IncidentSummary.reminder: { by, at } \| null` | Saber si ya se ha enviado el recordatorio (E08) y no repetirlo |
| `Incident.taken_actions: TakenAction[]` | Mostrar qué acción sugerida ha empezado alguien, quién y cuándo |
| `POST /api/incidents/:id/actions` con `{ kind, note }` | Registrar una acción sugerida ("Contactar amb P003", "Derivar el cas", "Buscar un intercanvi"). Antes no había ningún endpoint para esos botones |

La acción solo deja constancia: no cambia la agenda, no cierra el imprevisto y no contacta con nadie. Responde 422 si no está en `suggested_actions` o si `applicable` es `false`.

## Por decidir

- **`AuditEntry.validation`.** Al aprobar o rechazar, la API simulada pasa de `pending` a `approved` o `rejected` las entradas de ese imprevisto. Si el registro es de solo inserción estricta, el backend tendría que calcular ese estado al leer.
- **Quién marca "Revisat".** La web solo se lo permite a coordinación.
