import csv
import json
from copy import deepcopy
from dataclasses import replace

from engine.capacity import analyze_capacity
from engine.loader import load_dataset
from engine.scenarios import apply_external_bookings
from engine.serializer import (
    capacity_report_to_dict,
    diff_to_dict,
    export_schedule_csv,
    export_schedule_json,
    solution_to_dict,
)
from engine.solver import solve_schedule
from engine.validator import compare_schedules, validate_schedule


def test_compare_schedules_and_serializer(tmp_path):
    ds = load_dataset("data/neuro_ruta_02")
    sol_bal = solve_schedule(
        ds, profile_name="balanced", participant_ids=["P001"], time_limit_sec=10.0
    )
    assert sol_bal.status in ("OPTIMAL", "FEASIBLE")

    modified_acts = list(sol_bal.activities)
    first = modified_acts[0]
    modified_acts[0] = replace(first, start_min=first.start_min + 5, end_min=first.end_min + 5)
    sol_mod = replace(sol_bal, activities=modified_acts)

    diff = compare_schedules(sol_bal, sol_mod)
    assert diff.moved_count == 1
    assert diff.affected_participants == (first.participant_id,)
    assert set(diff.affected_resources) == set(first.resource_ids)

    diff_json = diff_to_dict(diff)
    assert diff_json["moved_count"] == 1
    assert len(diff_json["changes"]) == 1

    sol_json = solution_to_dict(sol_bal, dataset=ds)
    assert sol_json["profile_name"] == "balanced"
    assert len(sol_json["activities"]) == 49
    assert "P001" in sol_json["d0_by_participant"]
    assert sol_json["activities"][0]["date"].startswith("2027-")

    json_file = export_schedule_json(sol_bal, tmp_path / "p001.json", dataset=ds)
    loaded_json = json.loads(json_file.read_text(encoding="utf-8"))
    assert len(loaded_json["activities"]) == 49

    csv_file = export_schedule_csv(sol_bal, tmp_path / "p001.csv", dataset=ds)
    with csv_file.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 49
    assert rows[0]["participant_id"] == "P001"

    cap = analyze_capacity(ds, participant_ids=["P001"], solution=sol_bal)
    cap_dict = capacity_report_to_dict(cap)
    assert "weekly_points" in cap_dict
    assert "alerts" in cap_dict


def test_apply_external_bookings_multi_study_e11():
    ds_study1 = load_dataset("data/neuro_ruta_02")
    sol_study1 = solve_schedule(
        ds_study1, profile_name="balanced", participant_ids=["P001"], time_limit_sec=10.0
    )
    assert sol_study1.status in ("OPTIMAL", "FEASIBLE")

    ds_study2 = deepcopy(ds_study1)
    ds_study2.protocol.study_id = "TAU-PROTECT-01"
    ds_study2.initial_appointments = {}
    p2 = ds_study2.participants["P002"]
    p2.study_id = "TAU-PROTECT-01"

    ds_shared = apply_external_bookings(ds_study2, sol_study1.activities)
    sol_study2 = solve_schedule(
        ds_shared, profile_name="balanced", participant_ids=["P002"], time_limit_sec=10.0
    )
    assert sol_study2.status in ("OPTIMAL", "FEASIBLE")
    audit = validate_schedule(
        ds_shared, sol_study2.d0_by_participant, sol_study2.activities, participant_ids=["P002"]
    )
    assert audit.is_valid is True

    buf = ds_study1.protocol.rules.resource_buffer_min
    s1_blocks = [
        (sa.day, sa.start_min, sa.end_min + buf, rid)
        for sa in sol_study1.activities
        for rid in sa.resource_ids
    ]
    for sa2 in sol_study2.activities:
        for rid in sa2.resource_ids:
            for d1, s1, e1, r1 in s1_blocks:
                if d1 == sa2.day and r1 == rid:
                    assert sa2.end_min + buf <= s1 or sa2.start_min >= e1
