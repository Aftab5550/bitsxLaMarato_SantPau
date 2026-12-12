from collections import defaultdict

import pytest

from engine.loader import load_dataset
from engine.models import Incident, date_to_day, day_to_date
from engine.scenarios import (
    apply_incident,
    commit_schedule,
    detect_conflicts,
    reschedule_after_incident,
)
from engine.serializer import replan_result_to_dict
from engine.solver import solve_schedule
from engine.validator import validate_schedule


@pytest.fixture(scope="module")
def committed_base():
    base_ds = load_dataset("data/neuro_ruta_02")
    base_sol = solve_schedule(base_ds, profile_name="balanced", time_limit_sec=20.0)
    assert base_sol.status in ("OPTIMAL", "FEASIBLE")
    assert len(base_sol.activities) == 478
    committed_ds = commit_schedule(base_ds, base_sol)
    return base_ds, base_sol, committed_ds


def _assert_zero_calendar_overlap(ds):
    by_rd = defaultdict(list)
    for slot in ds.calendar_slots:
        by_rd[(slot.resource_id, slot.day)].append((slot.start_min, slot.end_min, slot.status))
    for key, slots in by_rd.items():
        ordered = sorted(slots)
        for idx in range(len(ordered) - 1):
            s1, e1, st1 = ordered[idx]
            s2, e2, st2 = ordered[idx + 1]
            if st1 != "BUSY" or st2 != "BUSY":
                assert s2 >= e1, f"Overlap on {key}: {ordered[idx]} vs {ordered[idx + 1]}"


def _assert_full_replan_valid(replan_res):
    assert replan_res.is_feasible is True
    for sol in replan_res.solutions:
        assert sol.status in ("OPTIMAL", "FEASIBLE")
        audit = validate_schedule(
            dataset=replan_res.context.dataset,
            d0_by_participant=sol.d0_by_participant,
            activities=sol.activities,
            report_delay_overrides=replan_res.context.report_delay_overrides,
            completed_appointments=replan_res.context.completed_appointments,
            cancelled_appointment_ids=replan_res.context.cancelled_appointment_ids,
            forbidden_slots=replan_res.context.forbidden_slots,
        )
        assert audit.is_valid is True, audit.violations


def test_commit_schedule_clean_and_non_overlapping(committed_base):
    _, base_sol, committed_ds = committed_base
    assert len(committed_ds.initial_appointments) == 478
    assert "AP001" in committed_ds.initial_appointments
    assert "AP002" in committed_ds.initial_appointments
    _assert_zero_calendar_overlap(committed_ds)

    audit = validate_schedule(
        committed_ds, base_sol.d0_by_participant, base_sol.activities
    )
    assert audit.is_valid is True
    assert audit.metrics.moved_confirmed_appointments == 0


def test_replan_patient_cancels_appointment_mid_study_zero_impact(committed_base):
    _, base_sol, committed_ds = committed_base

    target_act = next(
        a for a in base_sol.activities if a.task_id == "P001:W4:A02"
    )
    trigger_day = target_act.day - 5
    inc = Incident(
        scenario_id="LIVE_PAT_CANCEL",
        trigger_at=f"{day_to_date(trigger_day)}T09:00",
        incident_type="CANCEL_APPOINTMENT",
        target_id="P001",
        date_or_period=day_to_date(target_act.day),
        start_min=target_act.start_min,
        end_min=target_act.end_min,
        reference="P001:W4:A02",
        action="P001 cancela su cita de neurologia W4 y solicita reprogramar",
    )

    res = reschedule_after_incident(
        committed_ds,
        base_sol,
        inc,
        profiles=["balanced", "minimal_disruption"],
        time_limit_sec=15.0,
    )
    assert res.conflicts_before.is_valid is False
    assert res.scope == "LOCAL_ZERO_IMPACT"
    assert len(res.context.completed_appointments) > 0
    _assert_full_replan_valid(res)

    sol = res.solutions[0]
    diff = res.diffs_vs_base["balanced"]
    assert diff.affected_participants == ("P001",)
    new_act = next(a for a in sol.activities if a.task_id == "P001:W4:A02")
    assert not (
        new_act.day == target_act.day
        and new_act.start_min < target_act.end_min
        and target_act.start_min < new_act.end_min
    )
    for tid in res.context.completed_appointments:
        orig = next(a for a in base_sol.activities if a.task_id == tid)
        curr = next(a for a in sol.activities if a.task_id == tid)
        assert curr.status == "COMPLETED"
        assert (curr.day, curr.start_min, curr.end_min, set(curr.resource_ids)) == (
            orig.day,
            orig.start_min,
            orig.end_min,
            set(orig.resource_ids),
        )


def test_replan_doctor_cancels_full_day(committed_base):
    _, base_sol, committed_ds = committed_base

    neu1_future = [
        a
        for a in base_sol.activities
        if a.visit_id in ("W4", "W8", "W12") and "NEU01" in a.resource_ids
    ]
    assert len(neu1_future) > 0
    sick_day = neu1_future[0].day

    inc = Incident(
        scenario_id="LIVE_DOC_SICK",
        trigger_at=f"{day_to_date(sick_day - 1)}T18:00",
        incident_type="BLOCK_RESOURCE",
        target_id="NEU01",
        date_or_period=day_to_date(sick_day),
        start_min=480,
        end_min=840,
        reference="",
        action="NEU01 causa baja medica toda la jornada",
    )

    res = reschedule_after_incident(
        committed_ds,
        base_sol,
        inc,
        profiles=["balanced"],
        time_limit_sec=20.0,
    )
    assert res.conflicts_before.is_valid is False
    assert any(v.rule_id == "R07" for v in res.conflicts_before.violations)
    assert len(res.context.affected_appointment_ids) >= 1
    assert res.scope in ("LOCAL_ZERO_IMPACT", "GLOBAL_MINIMAL_RIPPLE")
    _assert_full_replan_valid(res)

    sol = res.solutions[0]
    for a in sol.activities:
        if a.day == sick_day:
            assert "NEU01" not in a.resource_ids


def test_replan_patient_absence_multi_day_zero_impact(committed_base):
    _, base_sol, committed_ds = committed_base

    p4_w12 = [a for a in base_sol.activities if a.participant_id == "P004" and a.visit_id == "W12"]
    absent_start = min(a.day for a in p4_w12)
    absent_end = absent_start + 2

    inc = Incident(
        scenario_id="LIVE_PAT_ABSENT",
        trigger_at=f"{day_to_date(absent_start - 5)}T10:00",
        incident_type="PARTICIPANT_ABSENCE",
        target_id="P004",
        date_or_period=f"{day_to_date(absent_start)}/{day_to_date(absent_end)}",
        start_min=None,
        end_min=None,
        reference="",
        action="P004 de viaje durante 3 dias en ventana W12",
    )

    res = reschedule_after_incident(
        committed_ds,
        base_sol,
        inc,
        profiles=["balanced"],
        time_limit_sec=15.0,
    )
    assert res.conflicts_before.is_valid is False
    assert res.scope == "LOCAL_ZERO_IMPACT"
    _assert_full_replan_valid(res)

    sol = res.solutions[0]
    assert res.diffs_vs_base["balanced"].affected_participants == ("P004",)
    for a in sol.activities:
        if a.participant_id == "P004":
            assert not (absent_start <= a.day <= absent_end)


def test_replan_patient_absence_exhausting_window_is_infeasible(committed_base):
    _, base_sol, committed_ds = committed_base

    d0_p4 = base_sol.d0_by_participant["P004"]
    w4_lo = d0_p4 + committed_ds.protocol.visits["W4"].day_min
    w4_hi = d0_p4 + committed_ds.protocol.visits["W4"].day_max

    inc = Incident(
        scenario_id="LIVE_PAT_ABSENT_ALL_W4",
        trigger_at=f"{day_to_date(w4_lo - 2)}T10:00",
        incident_type="PARTICIPANT_ABSENCE",
        target_id="P004",
        date_or_period=f"{day_to_date(w4_lo)}/{day_to_date(w4_hi)}",
        start_min=None,
        end_min=None,
        reference="",
        action="P004 ausente durante toda la ventana W4",
    )

    res = reschedule_after_incident(
        committed_ds,
        base_sol,
        inc,
        profiles=["balanced"],
        time_limit_sec=15.0,
    )
    assert res.is_feasible is False
    assert res.scope == "INFEASIBLE"
    assert len(res.infeasibility_reasons) > 0


def test_e07_nps_section_head_edits_future_availability_and_serializes(committed_base):
    _, base_sol, committed_ds = committed_base

    march_15 = date_to_day("2027-03-15")
    nps_future = [
        a for a in base_sol.activities if a.day >= march_15 and "NPS01" in a.resource_ids
    ]
    assert len(nps_future) > 0
    hit = nps_future[0]

    inc = Incident(
        scenario_id="E07",
        trigger_at=f"{day_to_date(hit.day - 7)}T10:00",
        incident_type="BLOCK_RESOURCE",
        target_id="NPS01",
        date_or_period=day_to_date(hit.day),
        start_min=hit.start_min,
        end_min=hit.end_min + 10,
        reference="",
        action="Responsable NPS modifica disponibilidad futura de NPS01",
    )

    ctx = apply_incident(committed_ds, inc)
    conflicts = detect_conflicts(ctx, base_sol)
    assert conflicts.is_valid is False
    assert any(v.resource_id == "NPS01" for v in conflicts.violations)

    res = reschedule_after_incident(
        committed_ds, base_sol, inc, profiles=["balanced"], time_limit_sec=15.0
    )
    _assert_full_replan_valid(res)

    payload = replan_result_to_dict(res)
    assert payload["scenario_id"] == "E07"
    assert payload["is_feasible"] is True
    assert len(payload["conflicts_before"]) >= 1
    assert "balanced" in payload["diffs_vs_base"]


def test_update_tau_consent_withdraw_releases_pet(committed_base):
    _, base_sol, committed_ds = committed_base

    inc = Incident(
        scenario_id="LIVE_TAU_NO",
        trigger_at="2027-02-01T08:00",
        incident_type="UPDATE_TAU_CONSENT",
        target_id="P008",
        date_or_period="",
        start_min=None,
        end_min=None,
        reference="NO",
        action="P008 retira consentimiento subestudio PET tau",
    )

    res = reschedule_after_incident(
        committed_ds, base_sol, inc, profiles=["balanced"], time_limit_sec=15.0
    )
    assert res.scope == "LOCAL_ZERO_IMPACT"
    _assert_full_replan_valid(res)

    sol = res.solutions[0]
    assert len(sol.activities) == 476
    assert not any(
        a.participant_id == "P008" and a.activity_id == "A07" for a in sol.activities
    )


def test_add_extra_slot_and_no_replan_needed(committed_base):
    _, base_sol, committed_ds = committed_base

    inc = Incident(
        scenario_id="EXTRA_PET",
        trigger_at="2027-02-01T08:00",
        incident_type="ADD_EXTRA_SLOT",
        target_id="PET01;PET_SALA",
        date_or_period="2027-02-11",
        start_min=480,
        end_min=840,
        reference="",
        action="Coordinacion habilita jornada extraordinaria de PET el jueves 11 feb",
    )

    res = reschedule_after_incident(committed_ds, base_sol, inc)
    assert res.scope == "NO_REPLAN_NEEDED"
    assert res.diffs_vs_base["balanced"].moved_count == 0
    feb11 = date_to_day("2027-02-11")
    pet_free = [
        s
        for s in res.context.dataset.calendar_slots
        if s.resource_id == "PET01" and s.day == feb11 and s.status == "FREE"
    ]
    assert len(pet_free) == 1
    assert (pet_free[0].start_min, pet_free[0].end_min) == (480, 840)
    _assert_zero_calendar_overlap(res.context.dataset)
