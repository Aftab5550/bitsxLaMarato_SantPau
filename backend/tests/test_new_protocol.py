import csv
import json
import shutil
from pathlib import Path

from engine.loader import load_dataset
from engine.scenarios import apply_external_bookings, commit_schedule, _block_resource_window
from engine.solver import solve_schedule
from engine.validator import validate_schedule

BASE_DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "neuro_ruta_02"
MEMO_PILOT_WEB_JSON = (
    Path(__file__).resolve().parent.parent.parent / "web" / "public" / "memo-pilot-01.json"
)


def _write_csv(path: Path, fieldnames, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def _create_memo_pilot_dataset(tmp_path: Path) -> Path:
    """Crea una carpeta completa de protocolo para MEMO-PILOT-01 (el 2.º estudio de la web)
    reutilizando exactamente los mismos 18 recursos y calendaris_2027.csv del hospital.
    """
    memo_dir = tmp_path / "memo_pilot_01"
    memo_dir.mkdir(parents=True, exist_ok=True)

    # Mismos 18 recursos y calendario 2027 del hospital
    shutil.copy(BASE_DATA_DIR / "recursos.csv", memo_dir / "recursos.csv")
    shutil.copy(BASE_DATA_DIR / "calendaris_2027.csv", memo_dir / "calendaris_2027.csv")
    shutil.copy(BASE_DATA_DIR / "tancaments.csv", memo_dir / "tancaments.csv")

    spec = json.loads(MEMO_PILOT_WEB_JSON.read_text(encoding="utf-8"))

    # visites.csv (INI, M1, M3 — completamente distinto a S, B, W4..W24)
    _write_csv(
        memo_dir / "visites.csv",
        ["visit_id", "nom", "dia_min", "dia_max", "ancora"],
        [
            {
                "visit_id": v["id"],
                "nom": v["name"],
                "dia_min": v["day_min"],
                "dia_max": v["day_max"],
                "ancora": "D0",
            }
            for v in spec["visits"]
        ],
    )

    # activitats.csv (A01..A06 — sin A07, A08, A09 ni A10)
    _write_csv(
        memo_dir / "activitats.csv",
        ["activity_id", "nom", "durada_min", "grups_simultanis", "servei", "nota"],
        [
            {
                "activity_id": a["id"],
                "nom": a["name"],
                "durada_min": a["duration_min"],
                "grups_simultanis": ";".join(a["groups"]),
                "servei": a["service"],
                "nota": "",
            }
            for a in spec["activities"]
        ],
    )

    # schedule_of_activities.csv
    visit_ids = [v["id"] for v in spec["visits"]]
    soa_rows = []
    for a in spec["activities"]:
        row = {"activity_id": a["id"]}
        for vid in visit_ids:
            row[vid] = spec["soa"][a["id"]][vid]
        soa_rows.append(row)
    _write_csv(memo_dir / "schedule_of_activities.csv", ["activity_id"] + visit_ids, soa_rows)

    # protocol_rules.json propio de MEMO-PILOT-01 (sin actividad de cierre A10, ancla INI:A01)
    rules = {
        "resource_buffer_min": 10,
        "same_building_transfer_min": 5,
        "diff_building_transfer_min": 15,
        "post_activity_rest_min": {"A04": 15},
        "report_delays": {"A05": [1, 480], "A06": [1, 480]},
        "anchor_visit_id": "INI",
        "anchor_activity_id": "A01",
        "first_activity_in_visit": {"INI": "A01"},
        "last_activity_in_visit": {},
        "precedences": [
            {"visit_id": "INI", "before_activity": "A03", "after_activity": "A02", "requires_report": False},
            {"visit_id": "M1", "before_activity": "A03", "after_activity": "A02", "requires_report": False},
            {"visit_id": "M3", "before_activity": "A03", "after_activity": "A02", "requires_report": False},
            {"visit_id": "M3", "before_activity": "A05", "after_activity": "A02", "requires_report": True},
        ],
        "different_day_pairs": [],
        "optional_conditions": {},
    }
    (memo_dir / "protocol_rules.json").write_text(json.dumps(rules, indent=2), encoding="utf-8")

    # 6 participantes nuevos (MP01..MP06) arrancando en abril 2027 (cuando NEURO-RUTA 02 está activo)
    d0_dates = [
        ("2027-04-05", "2027-04-05", "2027-04-09"),
        ("2027-04-07", "2027-04-06", "2027-04-12"),
        ("2027-04-12", "2027-04-12", "2027-04-16"),
        ("2027-04-14", "2027-04-13", "2027-04-19"),
        ("2027-04-19", "2027-04-19", "2027-04-23"),
        ("2027-04-21", "2027-04-20", "2027-04-26"),
    ]
    part_rows = []
    avail_rows = []
    for idx, (pref, lo, hi) in enumerate(d0_dates, start=1):
        pid = f"MP0{idx}"
        part_rows.append(
            {
                "participant_id": pid,
                "study_id": "MEMO-PILOT-01",
                "d0_preferit": pref,
                "d0_min": lo,
                "d0_max": hi,
                "accepta_tau": "NO",
                "elegible_tau": "NO",
                "max_min_actius_dia": "240",
                "estat": "ACTIU",
                "acompanyant_nps": "NO",
                "preferencia": "equilibrat",
            }
        )
        for wd in (1, 2, 3, 4, 5):
            avail_rows.append(
                {
                    "participant_id": pid,
                    "dia_setmana_iso": str(wd),
                    "inici": "08:00",
                    "fi": "15:00",
                }
            )
    _write_csv(
        memo_dir / "participants.csv",
        [
            "participant_id", "study_id", "d0_preferit", "d0_min", "d0_max",
            "accepta_tau", "elegible_tau", "max_min_actius_dia", "estat",
            "acompanyant_nps", "preferencia",
        ],
        part_rows,
    )
    _write_csv(
        memo_dir / "disponibilitat_participants.csv",
        ["participant_id", "dia_setmana_iso", "inici", "fi"],
        avail_rows,
    )
    return memo_dir


def _create_cardio_protocol_dataset(tmp_path: Path) -> Path:
    """Crea un protocolo completamente ajeno a NEURO-RUTA:
    - IDs nuevos: visitas V1, V2, V3; pruebas T01..T05
    - Recursos propios nuevos (CARD01, LAB01, ECO01 en edificios X e Y)
    - Duraciones NO múltiplos de 5 min (23 min, 37 min) -> prueba discretización automática tick=1
    - Buffer de 15 min, descanso post-T03 de 20 min, traslado entre edificios X<->Y de 25 min
    - Informe de T02 disponible a D+3 09:00 antes de T04 en V2
    """
    cardio_dir = tmp_path / "cardio_trial_99"
    cardio_dir.mkdir(parents=True, exist_ok=True)

    _write_csv(
        cardio_dir / "recursos.csv",
        ["resource_id", "group_id", "nom", "edifici", "capacitat", "dies_setmana_iso", "inici_habitual", "fi_habitual"],
        [
            {"resource_id": "CARD01", "group_id": "CARD", "nom": "Cardiologia 1", "edifici": "X", "capacitat": "1", "dies_setmana_iso": "1;2;3;4;5", "inici_habitual": "08:00", "fi_habitual": "15:00"},
            {"resource_id": "CARD02", "group_id": "CARD", "nom": "Cardiologia 2", "edifici": "X", "capacitat": "1", "dies_setmana_iso": "1;2;3;4;5", "inici_habitual": "08:00", "fi_habitual": "15:00"},
            {"resource_id": "LAB01", "group_id": "LAB", "nom": "Laboratori 1", "edifici": "X", "capacitat": "1", "dies_setmana_iso": "1;2;3;4;5", "inici_habitual": "08:00", "fi_habitual": "14:00"},
            {"resource_id": "ECO01", "group_id": "ECO", "nom": "Ecocardiografia 1", "edifici": "Y", "capacitat": "1", "dies_setmana_iso": "1;2;3;4;5", "inici_habitual": "08:00", "fi_habitual": "14:00"},
            {"resource_id": "SALA_C1", "group_id": "SALA_C", "nom": "Sala Cardio 1", "edifici": "X", "capacitat": "1", "dies_setmana_iso": "1;2;3;4;5", "inici_habitual": "08:00", "fi_habitual": "15:00"},
        ],
    )

    # 3 visitas: V1 (-7..0), V2 (14..24), V3 (40..55)
    _write_csv(
        cardio_dir / "visites.csv",
        ["visit_id", "nom", "dia_min", "dia_max", "ancora"],
        [
            {"visit_id": "V1", "nom": "Inclusio", "dia_min": "-7", "dia_max": "0", "ancora": "D0"},
            {"visit_id": "V2", "nom": "Control", "dia_min": "14", "dia_max": "24", "ancora": "D0"},
            {"visit_id": "V3", "nom": "Tancament", "dia_min": "40", "dia_max": "55", "ancora": "D0"},
        ],
    )

    # 5 pruebas con IDs T01..T05 y duraciones no múltiplos de 5 min (23, 37)
    _write_csv(
        cardio_dir / "activitats.csv",
        ["activity_id", "nom", "durada_min", "grups_simultanis", "servei", "nota"],
        [
            {"activity_id": "T01", "nom": "Consentiment Cardio", "durada_min": "23", "grups_simultanis": "CARD;SALA_C", "servei": "Cardio", "nota": ""},
            {"activity_id": "T02", "nom": "Analitica Biomarcadors", "durada_min": "20", "grups_simultanis": "LAB", "servei": "Lab", "nota": ""},
            {"activity_id": "T03", "nom": "Ecocardiograma Esforç", "durada_min": "37", "grups_simultanis": "ECO", "servei": "Imatge", "nota": ""},
            {"activity_id": "T04", "nom": "Consulta Resultats", "durada_min": "30", "grups_simultanis": "CARD;SALA_C", "servei": "Cardio", "nota": ""},
            {"activity_id": "T05", "nom": "Tancament Estudi", "durada_min": "15", "grups_simultanis": "CARD;SALA_C", "servei": "Cardio", "nota": ""},
        ],
    )

    _write_csv(
        cardio_dir / "schedule_of_activities.csv",
        ["activity_id", "V1", "V2", "V3"],
        [
            {"activity_id": "T01", "V1": "X", "V2": "-", "V3": "-"},
            {"activity_id": "T02", "V1": "X", "V2": "X", "V3": "X"},
            {"activity_id": "T03", "V1": "X", "V2": "-", "V3": "X"},
            {"activity_id": "T04", "V1": "-", "V2": "X", "V3": "X"},
            {"activity_id": "T05", "V1": "-", "V2": "-", "V3": "X"},
        ],
    )

    rules = {
        "resource_buffer_min": 15,
        "same_building_transfer_min": 5,
        "diff_building_transfer_min": 25,
        "post_activity_rest_min": {"T03": 20},
        "report_delays": {"T02": [3, 540]},  # D+3 a las 09:00
        "anchor_visit_id": "V1",
        "anchor_activity_id": "T01",
        "first_activity_in_visit": {"V1": "T01"},
        "last_activity_in_visit": {"V3": "T05"},
        "precedences": [
            {"visit_id": "V2", "before_activity": "T02", "after_activity": "T04", "requires_report": True},
            {"visit_id": "V3", "before_activity": "T03", "after_activity": "T04", "requires_report": False},
        ],
        "different_day_pairs": [("V3", "T02", "T03")],
        "optional_conditions": {},
    }
    (cardio_dir / "protocol_rules.json").write_text(json.dumps(rules, indent=2), encoding="utf-8")

    # Calendario para Febrero-Mayo 2027 (lunes a viernes)
    from datetime import date, timedelta

    cal_rows = []
    cur = date(2027, 2, 1)
    end = date(2027, 5, 31)
    res_meta = [
        ("CARD01", "CARD", "08:00", "15:00"),
        ("CARD02", "CARD", "08:00", "15:00"),
        ("LAB01", "LAB", "08:00", "14:00"),
        ("ECO01", "ECO", "08:00", "14:00"),
        ("SALA_C1", "SALA_C", "08:00", "15:00"),
    ]
    while cur <= end:
        if cur.isoweekday() <= 5:
            iso = cur.isoformat()
            for rid, gid, s_t, e_t in res_meta:
                cal_rows.append(
                    {
                        "resource_id": rid,
                        "group_id": gid,
                        "data": iso,
                        "inici": s_t,
                        "fi": e_t,
                        "status": "FREE",
                        "reference": "",
                    }
                )
        cur += timedelta(days=1)
    _write_csv(
        cardio_dir / "calendaris_2027.csv",
        ["resource_id", "group_id", "data", "inici", "fi", "status", "reference"],
        cal_rows,
    )

    _write_csv(
        cardio_dir / "participants.csv",
        [
            "participant_id", "study_id", "d0_preferit", "d0_min", "d0_max",
            "accepta_tau", "elegible_tau", "max_min_actius_dia", "estat",
            "acompanyant_nps", "preferencia",
        ],
        [
            {"participant_id": "C01", "study_id": "CARDIO-TRIAL-99", "d0_preferit": "2027-02-08", "d0_min": "2027-02-08", "d0_max": "2027-02-12", "accepta_tau": "NO", "elegible_tau": "NO", "max_min_actius_dia": "180", "estat": "ACTIU", "acompanyant_nps": "NO", "preferencia": "equilibrat"},
            {"participant_id": "C02", "study_id": "CARDIO-TRIAL-99", "d0_preferit": "2027-02-10", "d0_min": "2027-02-09", "d0_max": "2027-02-15", "accepta_tau": "NO", "elegible_tau": "NO", "max_min_actius_dia": "180", "estat": "ACTIU", "acompanyant_nps": "NO", "preferencia": "equilibrat"},
            {"participant_id": "C03", "study_id": "CARDIO-TRIAL-99", "d0_preferit": "2027-02-15", "d0_min": "2027-02-15", "d0_max": "2027-02-19", "accepta_tau": "NO", "elegible_tau": "NO", "max_min_actius_dia": "180", "estat": "ACTIU", "acompanyant_nps": "NO", "preferencia": "equilibrat"},
        ],
    )
    avail_rows = []
    for pid in ("C01", "C02", "C03"):
        for wd in (1, 2, 3, 4, 5):
            avail_rows.append({"participant_id": pid, "dia_setmana_iso": str(wd), "inici": "08:00", "fi": "15:00"})
    _write_csv(
        cardio_dir / "disponibilitat_participants.csv",
        ["participant_id", "dia_setmana_iso", "inici", "fi"],
        avail_rows,
    )
    return cardio_dir


def test_memo_pilot_01_coexists_with_neuro_ruta_02_on_shared_resources(tmp_path):
    """Experimento 1: planifica NEURO-RUTA 02 (10 pacientes) + MEMO-PILOT-01 (6 pacientes nuevos,
    visitas INI/M1/M3, sin A08/A09/A10) sobre los MISMOS 18 recursos sin tocar código del motor.
    """
    # 1. Planificar los 10 pacientes de NEURO-RUTA 02
    ds_nr = load_dataset(BASE_DATA_DIR)
    sol_nr = solve_schedule(ds_nr, profile_name="balanced", time_limit_sec=15.0)
    assert sol_nr.status in ("OPTIMAL", "FEASIBLE")
    assert validate_schedule(ds_nr, sol_nr.d0_by_participant, sol_nr.activities).is_valid

    # 2. Cargar MEMO-PILOT-01 e inyectar todas las citas de NEURO-RUTA 02 como reservas ocupadas
    memo_dir = _create_memo_pilot_dataset(tmp_path)
    ds_memo = load_dataset(memo_dir, study_id="MEMO-PILOT-01", version="1.0")
    ds_memo_shared = apply_external_bookings(ds_memo, sol_nr.activities, reference_prefix="NR02")

    sol_memo = solve_schedule(ds_memo_shared, profile_name="balanced", time_limit_sec=15.0)
    assert sol_memo.status in ("OPTIMAL", "FEASIBLE"), sol_memo.infeasibility_reasons
    # 6 participantes * (6 en INI + 2 en M1 + 4 en M3) = 72 citas
    assert len(sol_memo.activities) == 72

    audit = validate_schedule(ds_memo_shared, sol_memo.d0_by_participant, sol_memo.activities)
    assert audit.is_valid is True, audit.violations

    # 3. Verificación independiente de 0 solapes (+10 min de buffer) entre ambos estudios
    buf = ds_nr.protocol.rules.resource_buffer_min
    nr_intervals = [
        (sa.day, sa.start_min, sa.end_min + buf, rid)
        for sa in sol_nr.activities
        for rid in sa.resource_ids
    ]
    for sa_m in sol_memo.activities:
        for rid in sa_m.resource_ids:
            for d1, s1, e1, r1 in nr_intervals:
                if d1 == sa_m.day and r1 == rid:
                    assert sa_m.end_min + buf <= s1 or sa_m.start_min >= e1, (
                        f"Overlap between NEURO-RUTA and MEMO-PILOT on {rid} day {d1}"
                    )


def test_completely_custom_protocol_cardio_trial_99_solve_replan_and_infeasible(tmp_path):
    """Experimento 2: protocolo CARDIO-TRIAL-99 creado desde cero con IDs, recursos, duraciones
    (23m, 37m -> tick=1m), buffer (15m), traslado (25m), descanso (20m) e informe (D+3 09:00)
    completamente distintos a NEURO-RUTA 02.
    """
    cardio_dir = _create_cardio_protocol_dataset(tmp_path)
    ds = load_dataset(cardio_dir, study_id="CARDIO-TRIAL-99", version="1.0")

    # 1. Resolución inicial de los 3 participantes
    sol = solve_schedule(ds, profile_name="balanced", time_limit_sec=15.0)
    assert sol.status in ("OPTIMAL", "FEASIBLE"), sol.infeasibility_reasons
    # 3 participantes * (3 en V1 + 2 en V2 + 4 en V3) = 27 tareas
    assert len(sol.activities) == 27

    audit = validate_schedule(ds, sol.d0_by_participant, sol.activities)
    assert audit.is_valid is True, audit.violations

    # Comprobar reglas específicas del protocolo custom:
    by_tid = {a.task_id: a for a in sol.activities}
    for pid in ("C01", "C02", "C03"):
        # Ancla exacta V1:T01 == D0
        assert by_tid[f"{pid}:V1:T01"].day == sol.d0_by_participant[pid]
        # Duraciones no múltiplos de 5 respetadas exactamente
        assert by_tid[f"{pid}:V1:T01"].end_min - by_tid[f"{pid}:V1:T01"].start_min == 23
        assert by_tid[f"{pid}:V1:T03"].end_min - by_tid[f"{pid}:V1:T03"].start_min == 37
        # Informe de T02 (D+3 09:00) antes de T04 en V2
        t02_v2 = by_tid[f"{pid}:V2:T02"]
        t04_v2 = by_tid[f"{pid}:V2:T04"]
        assert (t04_v2.day, t04_v2.start_min) >= (t02_v2.day + 3, 540)
        # T02 y T03 en días distintos en V3
        assert by_tid[f"{pid}:V3:T02"].day != by_tid[f"{pid}:V3:T03"].day
        # T05 última actividad de V3
        t05 = by_tid[f"{pid}:V3:T05"]
        for other in ("T02", "T03", "T04"):
            ot = by_tid[f"{pid}:V3:{other}"]
            assert (ot.day, ot.end_min) <= (t05.day, t05.start_min)

    # 2. Reprogramación ante avería de ECO01 en el día asignado a C01:V1:T03
    ds_live = commit_schedule(ds, sol)
    c01_eco = by_tid["C01:V1:T03"]
    _block_resource_window(ds_live, ["ECO01"], c01_eco.day, c01_eco.day, 8 * 60, 14 * 60, "ECO_DOWN")
    sol_replan = solve_schedule(ds_live, profile_name="minimal_disruption", time_limit_sec=15.0)
    assert sol_replan.status in ("OPTIMAL", "FEASIBLE"), sol_replan.infeasibility_reasons
    replan_audit = validate_schedule(ds_live, sol_replan.d0_by_participant, sol_replan.activities)
    assert replan_audit.is_valid is True, replan_audit.violations

    # 3. Inviabilidad estructural detectada automáticamente (bloquear ECO01 todo el estudio)
    ds_inf = load_dataset(cardio_dir, study_id="CARDIO-TRIAL-99", version="1.0")
    _block_resource_window(ds_inf, ["ECO01"], 0, 200, 0, 24 * 60, "ECO_CLOSED_ALL")
    sol_inf = solve_schedule(ds_inf, profile_name="balanced", time_limit_sec=10.0)
    assert sol_inf.status == "INFEASIBLE"
    assert len(sol_inf.infeasibility_reasons) >= 1
