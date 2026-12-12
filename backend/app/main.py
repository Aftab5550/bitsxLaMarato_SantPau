from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.planner import replan, validate
from app.schemas import (
    ReplanRequest,
    ReplanResponse,
    ValidateRequest,
    ValidateResponse,
)

app = FastAPI(title="Plan Better, Research Better API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "neuro-ruta-backend"}


@app.post("/engine/replan", response_model=ReplanResponse)
def engine_replan(request: ReplanRequest) -> ReplanResponse:
    return replan(request)


@app.post("/engine/validate", response_model=ValidateResponse)
def engine_validate(request: ValidateRequest) -> ValidateResponse:
    return validate(request)
