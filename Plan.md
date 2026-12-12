# Plan Better, Research Better — BitsxLaMarató 2026 (Sant Pau)

Sistema de gestión, coordinación y (re)programación bajo protocolo para ensayos clínicos en enfermedades neurodegenerativas.

## Estructura del repositorio

- `Documentacio/`: Documentación original del reto (enunciado, presentaciones y Excel).
- `data/neuro_ruta_02/`: Dataset CSV oficial de `NEURO-RUTA 02`.
- `data/study_02_demo/`: Dataset del segundo ensayo ficticio (escenario `E11`).
- `docs/`: Wireframes, diseño UX, plantillas clínicas (`E12`) y material de presentación.
- `backend/engine/`: Motor de optimización CP-SAT, cargador, validador de reglas `R01-R12` y análisis de capacidad.
- `backend/app/`: API REST con FastAPI, permisos por rol, historial auditable y gestión de estado.
- `backend/tests/`: Pruebas automatizadas con `pytest`.
- `frontend/`: Aplicación web de coordinación y vista móvil (PWA) para participantes.

## Propiedad por carpetas y ramas

| Miembro | Carpeta principal | Rama sugerida |
| :--- | :--- | :--- |
| Aftab | `backend/engine/` y `backend/tests/` | `feat/engine` |
| Marta | `backend/app/` | `feat/backend` |
| Víctor | `frontend/` | `feat/frontend` |
| Sandra | `docs/` y `data/study_02_demo/` | `feat/ux-data` |

## Arranque rápido (Backend)

1. Crear y activar entorno virtual:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

2. Ejecutar tests:

```bash
pytest
```

3. Levantar API local (documentación interactiva en `http://localhost:8000/docs`):

```bash
uvicorn app.main:app --app-dir backend --reload
```