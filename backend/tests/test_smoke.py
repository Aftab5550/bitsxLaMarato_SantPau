from fastapi.testclient import TestClient
from ortools.sat.python import cp_model
from app.main import app

client = TestClient(app)


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_cpsat_ready():
    model = cp_model.CpModel()
    x = model.NewIntVar(0, 10, "x")
    model.Maximize(x)
    solver = cp_model.CpSolver()
    status = solver.Solve(model)
    assert status == cp_model.OPTIMAL
    assert solver.Value(x) == 10