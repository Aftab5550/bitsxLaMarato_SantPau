from engine.loader import build_tasks, load_dataset
from engine.models import date_to_day


def test_load_neuro_ruta_02():
    ds = load_dataset("data/neuro_ruta_02")

    assert len(ds.resources) == 18
    assert len(ds.protocol.visits) == 8
    assert len(ds.protocol.activities) == 10
    assert len(ds.participants) == 10
    assert len(ds.calendar_slots) == 7105
    assert len(ds.initial_appointments) == 2
    assert len(ds.closures) == 10
    assert len(ds.incidents) == 6
    assert len(ds.clinical_demo) == 4
    assert ds.start_day == date_to_day("2027-01-31")

    ap1 = ds.initial_appointments["AP001"]
    assert ap1.participant_id == "P001"
    assert ap1.resource_ids == ("NEU01", "CON01")
    assert ap1.end_min - ap1.start_min == 30

    assert ds.participants["P006"].max_active_min_per_day == 180
    assert 3 not in ds.participants["P005"].availability

    tasks = build_tasks(ds)
    assert len(tasks) == 478

    task_map = {t.task_id: t for t in tasks}
    assert task_map["P001:S:A01"].building == "A"
    assert task_map["P001:S:A05"].building == "B"
    assert "P001:S:A07" in task_map
    assert "P002:S:A07" not in task_map

    p1_tasks = [t for t in tasks if t.participant_id == "P001"]
    p2_tasks = [t for t in tasks if t.participant_id == "P002"]
    assert len(p1_tasks) == 49
    assert len(p2_tasks) == 47