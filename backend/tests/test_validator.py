from copy import deepcopy
from dataclasses import replace

from engine.loader import load_dataset
from engine.models import (
    ActivitySpec,
    CalendarSlot,
    Dataset,
    InitialAppointment,
    Participant,
    PrecedenceRule,
    ProtocolConfig,
    ProtocolRules,
    Resource,
    ScheduledActivity,
    VisitSpec,
    date_to_day,
)
from engine.validator import (
    build_usable_resource_intervals,
    merge_intervals,
    patient_gap,
    validate_schedule,
)


def _make_mini_dataset_and_valid_schedule():
    resources_list = [
        Resource("NEU01", "NEU", "Neurologia 1", "A", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("CON01", "CONS", "Consulta 1", "A", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("INF01", "ENF", "Infermeria 1", "A", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("BOX01", "BOX", "Box 1", "A", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("CAD01", "CADIRA", "Cadira 1", "A", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("NPS01", "NPS", "Neuropsicologia 1", "A", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("NPSALA01", "SALA_NPS", "Sala NPS 1", "A", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("RM01", "RM", "Equip RM", "B", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("RM_SALA", "SALA_RM", "Sala RM", "B", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("PET01", "PET", "Equip PET", "B", 1, (1, 2, 3, 4, 5), 480, 840),
        Resource("PET_SALA", "SALA_PET", "Sala PET", "B", 1, (1, 2, 3, 4, 5), 480, 840),
    ]
    resources = {r.resource_id: r for r in resources_list}
    resources_by_group = {r.group_id: [r.resource_id] for r in resources_list}

    visits = {
        "S": VisitSpec("S", "Seleccio", -28, -1, "D0", 0),
        "B": VisitSpec("B", "Basal", -2, 2, "D0", 1),
        "W8": VisitSpec("W8", "Setmana 8", 52, 60, "D0", 2),
    }
    visit_order = ["S", "B", "W8"]

    activities_list = [
        ActivitySpec("A01", "Consentiment", 30, ("NEU", "CONS"), "Neurologia", ""),
        ActivitySpec("A02", "Neurologia", 45, ("NEU", "CONS"), "Neurologia", ""),
        ActivitySpec("A03", "Constants", 30, ("ENF", "BOX"), "Infermeria", ""),
        ActivitySpec("A04", "Neuropsicologia", 75, ("NPS", "SALA_NPS"), "Neuropsicologia", ""),
        ActivitySpec("A05", "RM", 50, ("RM", "SALA_RM"), "Imatge", ""),
        ActivitySpec("A06", "PET amiloide", 120, ("PET", "SALA_PET"), "Imatge", ""),
        ActivitySpec("A07", "PET tau", 120, ("PET", "SALA_PET"), "Imatge", ""),
        ActivitySpec("A08", "Validacio", 20, ("NEU", "CONS"), "Neurologia", ""),
        ActivitySpec("A09", "Administracio", 120, ("ENF", "CADIRA"), "Infermeria", ""),
        ActivitySpec("A10", "Tancament", 20, ("NEU", "CONS"), "Neurologia", ""),
    ]
    activities = {a.activity_id: a for a in activities_list}

    soa = {
        "S": {
            "A01": "X",
            "A02": "X",
            "A03": "X",
            "A04": "X",
            "A05": "X",
            "A06": "X",
            "A07": "O",
            "A08": "X",
            "A09": "-",
            "A10": "X",
        },
        "B": {
            "A01": "-",
            "A02": "X",
            "A03": "X",
            "A04": "X",
            "A05": "-",
            "A06": "-",
            "A07": "-",
            "A08": "X",
            "A09": "X",
            "A10": "X",
        },
        "W8": {
            "A01": "-",
            "A02": "X",
            "A03": "X",
            "A04": "-",
            "A05": "X",
            "A06": "-",
            "A07": "-",
            "A08": "X",
            "A09": "X",
            "A10": "X",
        },
    }

    rules = ProtocolRules(
        resource_buffer_min=10,
        same_building_transfer_min=5,
        diff_building_transfer_min=15,
        post_activity_rest_min={"A04": 15},
        report_delays={"A03": (2, 480), "A05": (1, 480), "A06": (1, 480)},
        anchor_visit_id="B",
        anchor_activity_id="A09",
        first_activity_in_visit={"S": "A01"},
        last_activity_in_visit={"S": "A10", "B": "A10", "W8": "A10"},
        precedences=[
            PrecedenceRule("S", "A03", "A02", False),
            PrecedenceRule("S", "A02", "A08", False),
            PrecedenceRule("S", "A03", "A08", True),
            PrecedenceRule("S", "A05", "A08", True),
            PrecedenceRule("S", "A06", "A08", True),
            PrecedenceRule("B", "A03", "A02", False),
            PrecedenceRule("B", "A02", "A08", False),
            PrecedenceRule("B", "A03", "A08", False),
            PrecedenceRule("B", "A08", "A09", False),
            PrecedenceRule("W8", "A03", "A02", False),
            PrecedenceRule("W8", "A02", "A08", False),
            PrecedenceRule("W8", "A03", "A08", False),
            PrecedenceRule("W8", "A08", "A09", False),
            PrecedenceRule("W8", "A05", "A08", True),
        ],
        different_day_pairs=[("S", "A06", "A07")],
        optional_conditions={"A07": ("accepts_tau", "eligible_tau")},
    )

    protocol = ProtocolConfig(
        study_id="MINI-01",
        version="1.0",
        visits=visits,
        visit_order=visit_order,
        activities=activities,
        soa=soa,
        rules=rules,
    )

    avail = {wd: [(480, 840)] for wd in (1, 2, 3, 4, 5)}
    p1 = Participant(
        participant_id="P001",
        study_id="MINI-01",
        d0_preferred=45,
        d0_min=43,
        d0_max=48,
        accepts_tau=True,
        eligible_tau=True,
        max_active_min_per_day=240,
        status="SCREENING_PENDING",
        companion_nps=False,
        preference="Concentrar",
        availability=avail,
    )

    ap1 = InitialAppointment(
        appointment_id="AP001",
        participant_id="P001",
        visit_id="S",
        activity_id="A01",
        day=31,
        start_min=540,
        end_min=570,
        resource_ids=("NEU01", "CON01"),
        status="CONFIRMED",
    )

    calendar_slots = []
    open_days = [29, 30, 31, 32, 33, 34, 35, 45, 46, 47, 97, 98, 99]
    for r in resources_list:
        for d in open_days:
            if d == 31 and r.resource_id in ("NEU01", "CON01"):
                calendar_slots.append(CalendarSlot(r.resource_id, r.group_id, d, 480, 540, "FREE", ""))
                calendar_slots.append(CalendarSlot(r.resource_id, r.group_id, d, 540, 580, "RESERVED", "AP001"))
                calendar_slots.append(CalendarSlot(r.resource_id, r.group_id, d, 580, 840, "FREE", ""))
            else:
                calendar_slots.append(CalendarSlot(r.resource_id, r.group_id, d, 480, 840, "FREE", ""))

    dataset = Dataset(
        start_day=30,
        start_min=0,
        protocol=protocol,
        resources=resources,
        resources_by_group=resources_by_group,
        participants={"P001": p1},
        calendar_slots=calendar_slots,
        initial_appointments={"AP001": ap1},
        closures={},
        incidents={},
        clinical_demo=[],
        rule_descriptions={},
    )

    schedule = [
        ScheduledActivity("P001:S:A01", "P001", "MINI-01", "S", "A01", 31, 540, 570, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:S:A03", "P001", "MINI-01", "S", "A03", 31, 580, 610, ("INF01", "BOX01"), "A"),
        ScheduledActivity("P001:S:A02", "P001", "MINI-01", "S", "A02", 31, 620, 665, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:S:A04", "P001", "MINI-01", "S", "A04", 31, 670, 745, ("NPS01", "NPSALA01"), "A"),
        ScheduledActivity("P001:S:A05", "P001", "MINI-01", "S", "A05", 32, 540, 590, ("RM01", "RM_SALA"), "B"),
        ScheduledActivity("P001:S:A06", "P001", "MINI-01", "S", "A06", 33, 480, 600, ("PET01", "PET_SALA"), "B"),
        ScheduledActivity("P001:S:A08", "P001", "MINI-01", "S", "A08", 34, 480, 500, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:S:A07", "P001", "MINI-01", "S", "A07", 34, 515, 635, ("PET01", "PET_SALA"), "B"),
        ScheduledActivity("P001:S:A10", "P001", "MINI-01", "S", "A10", 34, 650, 670, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:B:A03", "P001", "MINI-01", "B", "A03", 45, 480, 510, ("INF01", "BOX01"), "A"),
        ScheduledActivity("P001:B:A02", "P001", "MINI-01", "B", "A02", 45, 515, 560, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:B:A08", "P001", "MINI-01", "B", "A08", 45, 570, 590, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:B:A09", "P001", "MINI-01", "B", "A09", 45, 595, 715, ("INF01", "CAD01"), "A"),
        ScheduledActivity("P001:B:A04", "P001", "MINI-01", "B", "A04", 46, 480, 555, ("NPS01", "NPSALA01"), "A"),
        ScheduledActivity("P001:B:A10", "P001", "MINI-01", "B", "A10", 46, 570, 590, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:W8:A05", "P001", "MINI-01", "W8", "A05", 97, 480, 530, ("RM01", "RM_SALA"), "B"),
        ScheduledActivity("P001:W8:A03", "P001", "MINI-01", "W8", "A03", 98, 480, 510, ("INF01", "BOX01"), "A"),
        ScheduledActivity("P001:W8:A02", "P001", "MINI-01", "W8", "A02", 98, 515, 560, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:W8:A08", "P001", "MINI-01", "W8", "A08", 98, 570, 590, ("NEU01", "CON01"), "A"),
        ScheduledActivity("P001:W8:A09", "P001", "MINI-01", "W8", "A09", 98, 595, 715, ("INF01", "CAD01"), "A"),
        ScheduledActivity("P001:W8:A10", "P001", "MINI-01", "W8", "A10", 98, 720, 740, ("NEU01", "CON01"), "A"),
    ]
    return dataset, {"P001": 45}, schedule


def _replace_task(schedule, task_id, **changes):
    return [replace(sa, **changes) if sa.task_id == task_id else sa for sa in schedule]


def _rule_ids(result):
    return {v.rule_id for v in result.violations}


def test_merge_intervals():
    assert merge_intervals([]) == []
    assert merge_intervals([(600, 660), (480, 540)]) == [(480, 540), (600, 660)]
    assert merge_intervals([(480, 540), (540, 600), (590, 630)]) == [(480, 630)]


def test_build_usable_resource_intervals_on_real_dataset():
    ds = load_dataset("data/neuro_ruta_02")
    feb1 = date_to_day("2027-02-01")
    jan4 = date_to_day("2027-01-04")
    jan6 = date_to_day("2027-01-06")

    usable_default = build_usable_resource_intervals(ds)
    assert usable_default[("NEU01", feb1)] == [(480, 840)]
    assert usable_default[("NEU01", jan4)] == [(480, 540), (570, 840)]
    assert usable_default.get(("NEU01", jan6), []) == []

    usable_locked = build_usable_resource_intervals(ds, releasable_references=set())
    assert usable_locked[("NEU01", feb1)] == [(480, 540), (580, 840)]


def test_patient_gap_rules():
    ds = load_dataset("data/neuro_ruta_02")
    assert patient_gap(ds, "A03", "A", "A") == 5
    assert patient_gap(ds, "A05", "B", "B") == 5
    assert patient_gap(ds, "A03", "A", "B") == 15
    assert patient_gap(ds, "A04", "A", "A") == 15
    assert patient_gap(ds, "A04", "A", "B") == 15


def test_valid_mini_schedule_and_metrics():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()
    res = validate_schedule(ds, d0_map, schedule)

    assert res.is_valid is True
    assert res.violations == []
    assert res.metrics is not None
    assert res.metrics.total_mandatory_tasks == 20
    assert res.metrics.mandatory_in_window == 20
    assert res.metrics.total_visit_days == 8
    assert res.metrics.total_wait_and_transfer_min == 115
    assert res.metrics.total_d0_deviation_days == 0
    assert res.metrics.moved_confirmed_appointments == 0
    assert len(res.metrics.affected_resources) == 11


def test_r01_consent_must_be_first():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()
    bad = _replace_task(schedule, "P001:S:A03", start_min=480, end_min=510)
    res = validate_schedule(ds, d0_map, bad)
    assert not res.is_valid
    assert "R01" in _rule_ids(res)


def test_r02_d0_range_window_anchor_and_horizon():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()

    res_missing_d0 = validate_schedule(ds, {}, schedule)
    assert "R02" in _rule_ids(res_missing_d0)

    res_bad_d0 = validate_schedule(ds, {"P001": 40}, schedule)
    assert "R02" in _rule_ids(res_bad_d0)

    bad_anchor = _replace_task(schedule, "P001:B:A09", day=46, start_min=610, end_min=730)
    bad_anchor = _replace_task(bad_anchor, "P001:B:A10", day=46, start_min=740, end_min=760)
    res_anchor = validate_schedule(ds, d0_map, bad_anchor)
    assert "R02" in _rule_ids(res_anchor)

    bad_window = _replace_task(schedule, "P001:W8:A05", day=96)
    res_window = validate_schedule(ds, d0_map, bad_window)
    assert "R02" in _rule_ids(res_window)

    bad_horizon = _replace_task(schedule, "P001:S:A01", day=29, start_min=480, end_min=510)
    res_horizon = validate_schedule(ds, d0_map, bad_horizon)
    assert "R02" in _rule_ids(res_horizon)


def test_r03_intra_visit_order_and_closing_last():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()

    swapped = _replace_task(schedule, "P001:B:A02", start_min=480, end_min=525)
    swapped = _replace_task(swapped, "P001:B:A03", start_min=530, end_min=560)
    res_order = validate_schedule(ds, d0_map, swapped)
    assert "R03" in _rule_ids(res_order)

    early_close = _replace_task(schedule, "P001:B:A10", day=46, start_min=480, end_min=500)
    early_close = _replace_task(early_close, "P001:B:A04", day=46, start_min=510, end_min=585)
    res_close = validate_schedule(ds, d0_map, early_close)
    assert "R03" in _rule_ids(res_close)


def test_r04_screening_reports_and_delay_override():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()

    early_a08 = _replace_task(schedule, "P001:S:A06", day=32, start_min=610, end_min=730)
    early_a08 = _replace_task(early_a08, "P001:S:A08", day=32, start_min=750, end_min=770)
    res_report = validate_schedule(ds, d0_map, early_a08)
    assert "R04" in _rule_ids(res_report)

    res_e04 = validate_schedule(
        ds,
        d0_map,
        schedule,
        report_delay_overrides={("P001", "S", "A05"): (4, 480)},
    )
    assert not res_e04.is_valid
    assert "R04" in _rule_ids(res_e04)


def test_r05_followup_rm_report():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()
    same_day_rm = _replace_task(schedule, "P001:W8:A05", day=98, start_min=480, end_min=530)
    same_day_rm = _replace_task(same_day_rm, "P001:W8:A03", day=98, start_min=545, end_min=575)
    same_day_rm = _replace_task(same_day_rm, "P001:W8:A02", day=98, start_min=580, end_min=625)
    same_day_rm = _replace_task(same_day_rm, "P001:W8:A08", day=98, start_min=635, end_min=655)
    same_day_rm = _replace_task(same_day_rm, "P001:W8:A09", day=98, start_min=660, end_min=780)
    same_day_rm = _replace_task(same_day_rm, "P001:W8:A10", day=98, start_min=785, end_min=805)
    res = validate_schedule(ds, d0_map, same_day_rm)
    assert "R05" in _rule_ids(res)


def test_r06_optional_tau_and_different_day():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()

    same_day_pet = _replace_task(schedule, "P001:S:A07", day=33, start_min=620, end_min=740)
    res_same_day = validate_schedule(ds, d0_map, same_day_pet)
    assert "R06" in _rule_ids(res_same_day)

    ds_no_tau = deepcopy(ds)
    ds_no_tau.participants["P001"].accepts_tau = False
    res_unexpected = validate_schedule(ds_no_tau, d0_map, schedule)
    assert "R06" in _rule_ids(res_unexpected)


def test_r07_buffer_groups_duplicates_and_resource_overlap():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()

    overflow_buffer = _replace_task(schedule, "P001:S:A05", start_min=790, end_min=840)
    res_buf = validate_schedule(ds, d0_map, overflow_buffer)
    assert "R07" in _rule_ids(res_buf)

    wrong_group = _replace_task(schedule, "P001:S:A01", resource_ids=("NEU01", "BOX01"))
    res_grp = validate_schedule(ds, d0_map, wrong_group)
    assert "R07" in _rule_ids(res_grp)

    wrong_dur = _replace_task(schedule, "P001:S:A01", end_min=565)
    res_dur = validate_schedule(ds, d0_map, wrong_dur)
    assert "R07" in _rule_ids(res_dur)

    dup = schedule + [schedule[0]]
    res_dup = validate_schedule(ds, d0_map, dup)
    assert "R07" in _rule_ids(res_dup)

    buffer_clash = _replace_task(schedule, "P001:B:A08", start_min=565, end_min=585)
    res_clash = validate_schedule(ds, d0_map, buffer_clash)
    assert "R07" in _rule_ids(res_clash)


def test_r08_max_rest_transfer_and_daily_cap():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()

    a04_then_a05_ok = _replace_task(schedule, "P001:S:A04", day=32, start_min=480, end_min=555)
    a04_then_a05_ok = _replace_task(a04_then_a05_ok, "P001:S:A05", day=32, start_min=570, end_min=620)
    res_ok = validate_schedule(ds, d0_map, a04_then_a05_ok)
    assert res_ok.is_valid is True

    a04_then_a05_short = _replace_task(a04_then_a05_ok, "P001:S:A05", start_min=569, end_min=619)
    res_short = validate_schedule(ds, d0_map, a04_then_a05_short)
    assert "R08" in _rule_ids(res_short)

    same_bldg_short = _replace_task(schedule, "P001:B:A02", start_min=514, end_min=559)
    res_same = validate_schedule(ds, d0_map, same_bldg_short)
    assert "R08" in _rule_ids(res_same)

    ds_low_cap = deepcopy(ds)
    ds_low_cap.participants["P001"].max_active_min_per_day = 180
    res_cap = validate_schedule(ds_low_cap, d0_map, schedule)
    assert "R08" in _rule_ids(res_cap)


def test_r09_participant_availability():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()
    ds_limited = deepcopy(ds)
    ds_limited.participants["P001"].availability = {
        wd: [(480, 720)] for wd in (1, 2, 3, 4, 5)
    }
    res = validate_schedule(ds_limited, d0_map, schedule)
    assert "R09" in _rule_ids(res)


def test_r10_completed_lock_forbidden_slot_and_moved_metric():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()
    ap1 = ds.initial_appointments["AP001"]

    moved_a01 = _replace_task(schedule, "P001:S:A01", start_min=480, end_min=510)

    res_locked = validate_schedule(
        ds,
        d0_map,
        moved_a01,
        completed_appointments={"P001:S:A01": ap1},
    )
    assert "R10" in _rule_ids(res_locked)

    res_forbidden = validate_schedule(
        ds,
        d0_map,
        schedule,
        forbidden_slots={"P001:S:A01": [(31, 540, 570)]},
    )
    assert "R10" in _rule_ids(res_forbidden)

    res_moved = validate_schedule(ds, d0_map, moved_a01)
    assert res_moved.is_valid is True
    assert res_moved.metrics.moved_confirmed_appointments == 1

    res_cancelled = validate_schedule(
        ds,
        d0_map,
        moved_a01,
        cancelled_appointment_ids={"AP001"},
    )
    assert res_cancelled.is_valid is True
    assert res_cancelled.metrics.moved_confirmed_appointments == 0


def test_r11_missing_required_task():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()
    missing = [sa for sa in schedule if sa.task_id != "P001:S:A06"]
    res = validate_schedule(ds, d0_map, missing)
    assert not res.is_valid
    assert "R11" in _rule_ids(res)
    assert res.metrics.mandatory_in_window == 19


def test_r12_visit_order():
    ds, d0_map, schedule = _make_mini_dataset_and_valid_schedule()
    early_b = _replace_task(schedule, "P001:S:A10", day=45, start_min=480, end_min=500)
    res = validate_schedule(ds, d0_map, early_b)
    r12 = [v for v in res.violations if v.rule_id == "R12"]
    assert len(r12) == 1
    assert r12[0].task_id == "P001:B:A03"


def test_subset_participant_keeps_other_reserved_slots_blocked():
    ds, _, _ = _make_mini_dataset_and_valid_schedule()
    p2 = Participant(
        participant_id="P002",
        study_id="MINI-01",
        d0_preferred=45,
        d0_min=43,
        d0_max=48,
        accepts_tau=False,
        eligible_tau=True,
        max_active_min_per_day=240,
        status="SCREENING_PENDING",
        companion_nps=False,
        preference="Concentrar",
        availability={wd: [(480, 840)] for wd in (1, 2, 3, 4, 5)},
    )
    ds.participants["P002"] = p2
    p2_a01_in_p1_reserved = [
        ScheduledActivity("P002:S:A01", "P002", "MINI-01", "S", "A01", 31, 540, 570, ("NEU01", "CON01"), "A"),
    ]
    res = validate_schedule(ds, {"P002": 45}, p2_a01_in_p1_reserved, participant_ids=["P002"])
    assert "R07" in _rule_ids(res)