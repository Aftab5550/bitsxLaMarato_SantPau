from engine.loader import load_dataset
from engine.models import date_to_day, day_to_date, min_to_hhmm
from engine.scenarios import prepare_scenario, run_scenario
from engine.validator import validate_schedule


def _task_map(solution):
    return {sa.task_id: sa for sa in solution.activities}


def _assert_valid_scenario_solution(base_ds, result):
    assert result.is_feasible is True
    assert len(result.solutions) == 1
    sol = result.solutions[0]
    assert sol.status in ("OPTIMAL", "FEASIBLE")
    assert len(sol.activities) == 478
    assert sol.metrics is not None
    assert sol.metrics.mandatory_in_window == sol.metrics.total_mandatory_tasks

    audit = validate_schedule(
        dataset=result.context.dataset,
        d0_by_participant=sol.d0_by_participant,
        activities=sol.activities,
        report_delay_overrides=result.context.report_delay_overrides,
        completed_appointments=result.context.completed_appointments,
        cancelled_appointment_ids=result.context.cancelled_appointment_ids,
        forbidden_slots=result.context.forbidden_slots,
    )
    assert audit.is_valid is True, audit.violations
    return sol


def test_prepare_scenario_does_not_mutate_base_dataset():
    base_ds = load_dataset("data/neuro_ruta_02")
    orig_start_day = base_ds.start_day
    orig_start_min = base_ds.start_min
    orig_p3_avail = dict(base_ds.participants["P003"].availability)
    orig_ap1_status = base_ds.initial_appointments["AP001"].status
    orig_slot_count = len(base_ds.calendar_slots)

    ctx_e01 = prepare_scenario(base_ds, "E01")
    ctx_e05 = prepare_scenario(base_ds, "E05")

    assert ctx_e01.dataset.start_day == date_to_day("2027-02-01")
    assert ctx_e05.dataset.participants["P003"].availability == {
        2: [(480, 720)],
        5: [(480, 720)],
    }
    assert base_ds.start_day == orig_start_day
    assert base_ds.start_min == orig_start_min
    assert base_ds.participants["P003"].availability == orig_p3_avail
    assert base_ds.initial_appointments["AP001"].status == orig_ap1_status
    assert len(base_ds.calendar_slots) == orig_slot_count


def test_scenario_e01_rm01_breakdown():
    base_ds = load_dataset("data/neuro_ruta_02")
    res = run_scenario(base_ds, "E01", profiles=["balanced"], time_limit_sec=20.0)
    sol = _assert_valid_scenario_solution(base_ds, res)

    assert "P001:S:A01" in res.context.completed_appointments
    assert "AP002" in res.context.cancelled_appointment_ids

    tmap = _task_map(sol)
    a01 = tmap["P001:S:A01"]
    assert a01.status == "COMPLETED"
    assert a01.day == date_to_day("2027-02-01")
    assert a01.start_min == 540
    assert a01.end_min == 570

    a05 = tmap["P001:S:A05"]
    feb2 = date_to_day("2027-02-02")
    if a05.day == feb2:
        assert a05.end_min + 10 <= 540 or a05.start_min >= 780

    print(
        f"\n[E01] {sol.status} en {sol.solve_time_sec}s | "
        f"P001:S:A05 -> {day_to_date(a05.day)} {min_to_hhmm(a05.start_min)}-{min_to_hhmm(a05.end_min)} | "
        f"dias={sol.metrics.total_visit_days}"
    )


def test_scenario_e02_cancel_consent():
    base_ds = load_dataset("data/neuro_ruta_02")
    res = run_scenario(base_ds, "E02", profiles=["balanced"], time_limit_sec=20.0)
    sol = _assert_valid_scenario_solution(base_ds, res)

    assert "AP001" in res.context.cancelled_appointment_ids
    assert "P001:S:A01" in res.context.forbidden_slots

    tmap = _task_map(sol)
    a01 = tmap["P001:S:A01"]
    feb1 = date_to_day("2027-02-01")
    if a01.day == feb1:
        assert a01.end_min <= 540 or a01.start_min >= 570

    p1_s_other = [
        sa
        for sa in sol.activities
        if sa.participant_id == "P001" and sa.visit_id == "S" and sa.activity_id != "A01"
    ]
    for other in p1_s_other:
        assert (a01.day, a01.end_min) <= (other.day, other.start_min)

    print(
        f"\n[E02] {sol.status} en {sol.solve_time_sec}s | "
        f"P001:S:A01 -> {day_to_date(a01.day)} {min_to_hhmm(a01.start_min)}-{min_to_hhmm(a01.end_min)} | "
        f"movidas={sol.metrics.moved_confirmed_appointments}"
    )


def test_scenario_e03_pet01_full_day_outage():
    base_ds = load_dataset("data/neuro_ruta_02")
    res = run_scenario(base_ds, "E03", profiles=["balanced"], time_limit_sec=20.0)
    sol = _assert_valid_scenario_solution(base_ds, res)

    feb3 = date_to_day("2027-02-03")
    for sa in sol.activities:
        if sa.day == feb3:
            assert "PET01" not in sa.resource_ids

    print(
        f"\n[E03] {sol.status} en {sol.solve_time_sec}s | "
        f"dias={sol.metrics.total_visit_days} | "
        f"desv_D0={sol.metrics.total_d0_deviation_days}d"
    )


def test_scenario_e04_rm_report_delay():
    base_ds = load_dataset("data/neuro_ruta_02")
    res = run_scenario(base_ds, "E04", profiles=["balanced"], time_limit_sec=20.0)
    sol = _assert_valid_scenario_solution(base_ds, res)

    assert res.context.report_delay_overrides[("P001", "S", "A05")] == (4, 480)

    tmap = _task_map(sol)
    a05 = tmap["P001:S:A05"]
    a08 = tmap["P001:S:A08"]
    assert (a08.day, a08.start_min) >= (a05.day + 4, 480)

    print(
        f"\n[E04] {sol.status} en {sol.solve_time_sec}s | "
        f"P001:S:A05={day_to_date(a05.day)} -> P001:S:A08={day_to_date(a08.day)} "
        f"(salto={a08.day - a05.day}d)"
    )


def test_scenario_e05_p003_infeasible_availability():
    base_ds = load_dataset("data/neuro_ruta_02")
    res = run_scenario(base_ds, "E05", profiles=["balanced"], time_limit_sec=15.0)

    assert res.is_feasible is False
    assert res.solutions[0].status == "INFEASIBLE"
    joined = " ".join(res.infeasibility_reasons)
    assert "P003" in joined
    assert "310" in joined

    print(f"\n[E05] INFEASIBLE en {res.solutions[0].solve_time_sec}s | {res.infeasibility_reasons[0]}")


def test_scenario_e06_pet_group_blocked_infeasible():
    base_ds = load_dataset("data/neuro_ruta_02")
    res = run_scenario(base_ds, "E06", profiles=["balanced"], time_limit_sec=15.0)

    assert res.is_feasible is False
    assert res.solutions[0].status == "INFEASIBLE"
    joined = " ".join(res.infeasibility_reasons)
    assert "PET" in joined

    print(f"\n[E06] INFEASIBLE en {res.solutions[0].solve_time_sec}s | {res.infeasibility_reasons[0]}")