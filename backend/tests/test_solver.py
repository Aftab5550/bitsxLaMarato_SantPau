from copy import deepcopy

from engine.loader import load_dataset
from engine.models import date_to_day, day_to_date
from engine.solver import solve_alternatives, solve_schedule
from engine.validator import validate_schedule


def test_solve_single_participant_p001():
    ds = load_dataset("data/neuro_ruta_02")
    sol = solve_schedule(ds, profile_name="balanced", participant_ids=["P001"], time_limit_sec=10.0)

    assert sol.status in ("OPTIMAL", "FEASIBLE")
    assert len(sol.activities) == 49
    assert sol.metrics is not None
    assert sol.metrics.moved_confirmed_appointments == 0
    assert sol.metrics.mandatory_in_window == sol.metrics.total_mandatory_tasks

    audit = validate_schedule(ds, sol.d0_by_participant, sol.activities, participant_ids=["P001"])
    assert audit.is_valid is True


def test_solve_tricky_participants_p005_and_p006():
    ds = load_dataset("data/neuro_ruta_02")
    sol = solve_schedule(
        ds,
        profile_name="balanced",
        participant_ids=["P005", "P006"],
        time_limit_sec=10.0,
    )

    assert sol.status in ("OPTIMAL", "FEASIBLE")
    assert len(sol.activities) == 96
    assert sol.metrics is not None
    assert sol.metrics.mandatory_in_window == sol.metrics.total_mandatory_tasks

    audit = validate_schedule(
        ds,
        sol.d0_by_participant,
        sol.activities,
        participant_ids=["P005", "P006"],
    )
    assert audit.is_valid is True


def test_solve_all_ten_participants_real_dataset():
    ds = load_dataset("data/neuro_ruta_02")
    sol = solve_schedule(ds, profile_name="balanced", time_limit_sec=20.0)

    print("\n--- RESULTADO 10 PARTICIPANTES (NEURO-RUTA 02) ---")
    print("Estado:", sol.status, "| Tiempo:", f"{sol.solve_time_sec}s")

    if sol.status in ("OPTIMAL", "FEASIBLE"):
        assert len(sol.activities) == 478
        assert sol.metrics is not None
        assert sol.metrics.mandatory_in_window == sol.metrics.total_mandatory_tasks
        audit = validate_schedule(ds, sol.d0_by_participant, sol.activities)
        assert audit.is_valid is True
        for pid, d0 in sorted(sol.d0_by_participant.items()):
            pref = ds.participants[pid].d0_preferred
            print(f"  {pid}: D0={day_to_date(d0)} (pref={day_to_date(pref)}, dev={abs(d0 - pref)}d)")
        print(
            f"Metricas -> dias={sol.metrics.total_visit_days}, "
            f"espera+traslado={sol.metrics.total_wait_and_transfer_min}m, "
            f"desv_D0={sol.metrics.total_d0_deviation_days}d, "
            f"movidas={sol.metrics.moved_confirmed_appointments}"
        )
    else:
        print("Causas de inviabilidad:")
        for reason in sol.infeasibility_reasons:
            print("  -", reason)
        assert sol.status == "INFEASIBLE"
        assert len(sol.infeasibility_reasons) > 0


def test_solve_alternatives_profiles():
    ds = load_dataset("data/neuro_ruta_02")
    solutions = solve_alternatives(
        ds,
        profiles=["balanced", "earliest", "minimal_disruption"],
        participant_ids=["P001", "P002"],
        time_limit_sec=8.0,
    )

    assert len(solutions) == 3
    for sol in solutions:
        assert sol.status in ("OPTIMAL", "FEASIBLE")
        assert sol.metrics is not None
        audit = validate_schedule(
            ds,
            sol.d0_by_participant,
            sol.activities,
            participant_ids=["P001", "P002"],
        )
        assert audit.is_valid is True


def test_infeasibility_diagnosis_p003_basal_cap():
    ds = deepcopy(load_dataset("data/neuro_ruta_02"))
    ds.participants["P003"].availability = {
        2: [(480, 720)],
        5: [(480, 720)],
    }
    sol = solve_schedule(ds, profile_name="balanced", participant_ids=["P003"], time_limit_sec=5.0)

    assert sol.status == "INFEASIBLE"
    assert len(sol.infeasibility_reasons) > 0
    joined = " ".join(sol.infeasibility_reasons)
    assert "P003" in joined
    assert "310" in joined


def test_infeasibility_diagnosis_blocked_pet():
    ds = deepcopy(load_dataset("data/neuro_ruta_02"))
    d_start = date_to_day("2027-02-01")
    d_end = date_to_day("2027-03-31")
    for slot in ds.calendar_slots:
        if slot.group_id == "PET" and d_start <= slot.day <= d_end:
            slot.status = "BUSY"

    sol = solve_schedule(ds, profile_name="balanced", participant_ids=["P001"], time_limit_sec=5.0)

    assert sol.status == "INFEASIBLE"
    assert len(sol.infeasibility_reasons) > 0
    joined = " ".join(sol.infeasibility_reasons)
    assert "PET" in joined