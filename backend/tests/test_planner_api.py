import json
import time
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

AGENDA_PATH = (
    Path(__file__).resolve().parent.parent.parent
    / "web"
    / "src"
    / "mocks"
    / "data"
    / "agenda.json"
)


def _load_web_appointments():
    raw = json.loads(AGENDA_PATH.read_text(encoding="utf-8"))
    return [
        {
            "participant_id": a["participant_id"],
            "visit_id": a["visit_id"],
            "activity_id": a["activity_id"],
            "start": a["start"],
            "end": a["end"],
            "resource_ids": a["resource_ids"],
            "status": a["status"],
        }
        for a in raw["appointments"]
    ]


def _apply_changes(appointments, changes):
    by_key = {
        (a["participant_id"], a["visit_id"], a["activity_id"]): dict(a)
        for a in appointments
    }
    for ch in changes:
        key = (ch["participant_id"], ch["visit_id"], ch["activity_id"])
        assert key in by_key, f"Change for unknown appointment {key}"
        by_key[key]["start"] = ch["start"]
        by_key[key]["end"] = ch["end"]
        by_key[key]["resource_ids"] = ch["resource_ids"]
    return list(by_key.values())


def test_agenda_de_la_web_es_valida():
    appointments = _load_web_appointments()
    assert len(appointments) == 478

    # Add an example participant (P011) appointment that must be treated as external booking
    appointments.append(
        {
            "participant_id": "P011",
            "visit_id": "S",
            "activity_id": "A01",
            "start": "2027-02-01T14:00",
            "end": "2027-02-01T14:30",
            "resource_ids": ["NEU02", "CON01"],
            "status": "scheduled",
        }
    )

    resp = client.post(
        "/engine/validate",
        json={
            "now": "2027-02-01T12:00",
            "appointments": appointments,
            "blocks": [],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["valid"] is True, body["violations"]
    assert body["violations"] == []


def test_e01_da_dos_opciones_distintas():
    appointments = _load_web_appointments()
    blocks = [
        {
            "resource_id": "RM01",
            "start": "2027-02-02T09:00",
            "end": "2027-02-02T13:00",
        }
    ]
    move = [
        {"participant_id": "P001", "visit_id": "S", "activity_id": "A05"},
        {"participant_id": "P003", "visit_id": "S", "activity_id": "A05"},
        {"participant_id": "P004", "visit_id": "S", "activity_id": "A05"},
    ]

    resp = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": appointments,
            "blocks": blocks,
            "move": move,
            "limit": 3,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok", body
    assert len(body["options"]) >= 2

    signatures = set()
    for opt in body["options"]:
        moved_pids = {c["participant_id"] for c in opt["changes"]}
        assert moved_pids.issubset({"P001", "P003", "P004"})
        assert len(opt["changes"]) >= 3
        sig = tuple(
            sorted(
                (c["participant_id"], c["visit_id"], c["activity_id"], c["start"], c["end"])
                for c in opt["changes"]
            )
        )
        signatures.add(sig)

        # Verify against /engine/validate with the block applied
        updated = _apply_changes(appointments, opt["changes"])
        vresp = client.post(
            "/engine/validate",
            json={
                "now": "2027-02-01T12:00",
                "appointments": updated,
                "blocks": blocks,
            },
        )
        assert vresp.status_code == 200
        assert vresp.json()["valid"] is True, vresp.json()["violations"]

    assert len(signatures) >= 2


def test_p001_semana_4_da_tres_dias_distintos():
    appointments = _load_web_appointments()
    move = [
        {
            "participant_id": a["participant_id"],
            "visit_id": a["visit_id"],
            "activity_id": a["activity_id"],
        }
        for a in appointments
        if a["participant_id"] == "P001" and a["visit_id"] == "W4"
    ]
    assert len(move) == 5

    resp = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": appointments,
            "blocks": [],
            "move": move,
            "avoid_days": ["2027-03-11"],
            "limit": 3,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok", body
    assert len(body["options"]) == 3

    option_days = set()
    for opt in body["options"]:
        days = {c["start"][:10] for c in opt["changes"]}
        assert "2027-03-11" not in days
        for d in days:
            assert "2027-03-12" <= d <= "2027-03-19", f"Day {d} outside W4 window"
        option_days.add(tuple(sorted(days)))

    assert len(option_days) == 3


def test_solo_martes_da_solo_el_16_de_marzo():
    appointments = _load_web_appointments()
    move = [
        {
            "participant_id": a["participant_id"],
            "visit_id": a["visit_id"],
            "activity_id": a["activity_id"],
        }
        for a in appointments
        if a["participant_id"] == "P001" and a["visit_id"] == "W4"
    ]

    resp = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": appointments,
            "blocks": [],
            "move": move,
            "avoid_days": ["2027-03-11"],
            "weekdays": [2],
            "limit": 3,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok", body
    assert len(body["options"]) >= 1
    for opt in body["options"]:
        for ch in opt["changes"]:
            assert ch["start"].startswith("2027-03-16"), ch


def test_peticion_con_la_averia_abierta_tiene_opciones():
    appointments = _load_web_appointments()
    blocks = [
        {
            "resource_id": "RM01",
            "start": "2027-02-02T09:00",
            "end": "2027-02-02T13:00",
        }
    ]
    move = [
        {
            "participant_id": a["participant_id"],
            "visit_id": a["visit_id"],
            "activity_id": a["activity_id"],
        }
        for a in appointments
        if a["participant_id"] == "P001" and a["visit_id"] == "W4"
    ]

    resp = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": appointments,
            "blocks": blocks,
            "move": move,
            "avoid_days": ["2027-03-11"],
            "limit": 3,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok", body
    assert len(body["options"]) >= 1


def test_p003_martes_y_viernes_es_inviable_con_motivo():
    appointments = _load_web_appointments()
    resp = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": appointments,
            "blocks": [],
            "move": [],
            "availability": {
                "participant_id": "P003",
                "weekdays": [2, 5],
                "from": "08:00",
                "to": "12:00",
            },
            "limit": 3,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "infeasible", body
    assert body["options"] == []
    assert len(body["reasons"]) >= 1
    assert any(
        r["participant_id"] == "P003" and r["visit_id"] == "B"
        for r in body["reasons"]
    ), body["reasons"]


def test_despues_de_anular_una_visita_se_sigue_calculando():
    appointments = _load_web_appointments()

    # Case 1: P002 cancels W4, then P001 asks to move W4
    without_p002_w4 = [
        a
        for a in appointments
        if not (a["participant_id"] == "P002" and a["visit_id"] == "W4")
    ]
    move_p001_w4 = [
        {
            "participant_id": a["participant_id"],
            "visit_id": a["visit_id"],
            "activity_id": a["activity_id"],
        }
        for a in without_p002_w4
        if a["participant_id"] == "P001" and a["visit_id"] == "W4"
    ]
    resp1 = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": without_p002_w4,
            "blocks": [],
            "move": move_p001_w4,
            "avoid_days": ["2027-03-11"],
            "limit": 3,
        },
    )
    assert resp1.status_code == 200
    assert resp1.json()["status"] == "ok", resp1.json()
    assert len(resp1.json()["options"]) >= 1

    # Case 2: P001 cancels W24, then P001 itself asks to move W4
    without_p001_w24 = [
        a
        for a in appointments
        if not (a["participant_id"] == "P001" and a["visit_id"] == "W24")
    ]
    resp2 = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": without_p001_w24,
            "blocks": [],
            "move": move_p001_w4,
            "avoid_days": ["2027-03-11"],
            "limit": 3,
        },
    )
    assert resp2.status_code == 200
    assert resp2.json()["status"] == "ok", resp2.json()
    assert len(resp2.json()["options"]) >= 1


def test_cada_opcion_pasa_el_validador_y_responde_en_menos_de_5_s():
    appointments = _load_web_appointments()
    move = [
        {
            "participant_id": a["participant_id"],
            "visit_id": a["visit_id"],
            "activity_id": a["activity_id"],
        }
        for a in appointments
        if a["participant_id"] == "P001" and a["visit_id"] == "W4"
    ]

    t0 = time.perf_counter()
    resp = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": appointments,
            "blocks": [],
            "move": move,
            "avoid_days": ["2027-03-11"],
            "limit": 3,
        },
    )
    elapsed = time.perf_counter() - t0

    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert elapsed < 5.0, f"Replan took {elapsed:.2f}s (>= 5s)"
    assert len(body["options"]) >= 1

    for opt in body["options"]:
        assert all(c["ok"] for c in opt["checks"])
        updated = _apply_changes(appointments, opt["changes"])
        vresp = client.post(
            "/engine/validate",
            json={
                "now": "2027-02-01T12:00",
                "appointments": updated,
                "blocks": [],
            },
        )
        assert vresp.status_code == 200
        assert vresp.json()["valid"] is True, vresp.json()["violations"]


def test_cerrar_franja_neu01_sin_p001_da_opciones():
    appointments = _load_web_appointments()
    blocks = [
        {
            "resource_id": "NEU01",
            "start": "2027-02-03T08:00",
            "end": "2027-02-03T15:00",
        }
    ]
    move = [
        {
            "participant_id": a["participant_id"],
            "visit_id": a["visit_id"],
            "activity_id": a["activity_id"],
        }
        for a in appointments
        if "NEU01" in a["resource_ids"] and a["start"].startswith("2027-02-03")
    ]
    assert len(move) >= 1

    resp = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:00",
            "appointments": appointments,
            "blocks": blocks,
            "move": move,
            "limit": 3,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok", body
    assert len(body["options"]) >= 1

    for opt in body["options"]:
        updated = _apply_changes(appointments, opt["changes"])
        vresp = client.post(
            "/engine/validate",
            json={
                "now": "2027-02-01T12:00",
                "appointments": updated,
                "blocks": blocks,
            },
        )
        assert vresp.status_code == 200
        assert vresp.json()["valid"] is True, vresp.json()["violations"]


def test_datos_incompletos_responde_422():
    resp1 = client.post("/engine/replan", json={"appointments": []})
    assert resp1.status_code == 422

    resp2 = client.post("/engine/validate", json={"now": "bad"})
    assert resp2.status_code == 422


def _load_example_study():
    path = AGENDA_PATH.with_name("agenda-extra.json")
    keys = ("participant_id", "visit_id", "activity_id", "start", "end", "resource_ids", "status")
    return [{k: a[k] for k in keys} for a in json.loads(path.read_text(encoding="utf-8"))]


def test_no_propone_citas_para_hoy():
    """P005 tiene su primera visita el 4 de febrero; pedir otro día no puede traerlo hoy mismo."""
    appointments = _load_web_appointments() + _load_example_study()
    move = [
        {k: a[k] for k in ("participant_id", "visit_id", "activity_id")}
        for a in appointments
        if a["participant_id"] == "P005" and a["start"].startswith("2027-02-04")
    ]
    assert move

    resp = client.post(
        "/engine/replan",
        json={
            "now": "2027-02-01T12:10",
            "appointments": appointments,
            "blocks": [],
            "move": move,
            "avoid_days": ["2027-02-04"],
            "limit": 3,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok", body
    assert body["options"]
    for opt in body["options"]:
        for ch in opt["changes"]:
            assert ch["start"] >= "2027-02-02", ch


def test_los_pacientes_del_otro_estudio_no_incumplen_nada():
    resp = client.post(
        "/engine/validate",
        json={
            "now": "2027-02-01T12:10",
            "appointments": _load_web_appointments() + _load_example_study(),
            "blocks": [],
        },
    )
    assert resp.status_code == 200
    assert resp.json() == {"valid": True, "violations": []}
