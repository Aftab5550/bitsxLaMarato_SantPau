from engine.capacity import analyze_capacity
from engine.loader import load_dataset
from engine.scenarios import prepare_scenario
from engine.solver import solve_schedule


def test_capacity_base_dataset_pet_and_rm():
    ds = load_dataset("data/neuro_ruta_02")
    report = analyze_capacity(ds)

    assert report.groups_analyzed == ("PET", "RM")
    assert len(report.weekly_points) > 0

    pet_points = [p for p in report.weekly_points if p.group_id == "PET"]
    rm_points = [p for p in report.weekly_points if p.group_id == "RM"]
    assert len(pet_points) > 0
    assert len(rm_points) > 0
    assert all(p.block_min == 130 for p in pet_points)
    assert all(p.block_min == 60 for p in rm_points)
    assert all(p.available_slots >= 0 for p in report.weekly_points)
    assert not any(
        p.week_start_date == "2027-01-25" for p in report.weekly_points
    )
    for alert in report.alerts:
        assert len(alert.participants_at_risk) > 0


def test_capacity_with_solved_schedule():
    ds = load_dataset("data/neuro_ruta_02")
    sol = solve_schedule(
        ds,
        profile_name="balanced",
        participant_ids=["P001", "P002"],
        time_limit_sec=10.0,
    )
    assert sol.status in ("OPTIMAL", "FEASIBLE")

    report = analyze_capacity(
        ds,
        groups=["PET", "RM"],
        participant_ids=["P001", "P002"],
        solution=sol,
    )

    total_pet_sched = sum(
        p.scheduled_slots for p in report.weekly_points if p.group_id == "PET"
    )
    total_rm_sched = sum(
        p.scheduled_slots for p in report.weekly_points if p.group_id == "RM"
    )

    expected_pet = sum(
        1 for sa in sol.activities if any(r.startswith("PET") for r in sa.resource_ids)
    )
    expected_rm = sum(
        1 for sa in sol.activities if any(r.startswith("RM") for r in sa.resource_ids)
    )

    assert total_pet_sched == expected_pet
    assert total_rm_sched == expected_rm


def test_capacity_detects_critical_saturation_in_e06():
    base_ds = load_dataset("data/neuro_ruta_02")
    ctx_e06 = prepare_scenario(base_ds, "E06")

    report = analyze_capacity(ctx_e06.dataset, groups=["PET"])

    assert report.has_critical_alerts is True
    critical_pet = [
        a for a in report.alerts if a.group_id == "PET" and a.severity == "CRITICAL"
    ]
    assert len(critical_pet) > 0
    assert any(a.deficit_slots > 0 for a in critical_pet)