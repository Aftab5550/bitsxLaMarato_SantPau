"""Completa l'agenda de la demo amb el motor de planificació (branca feat/engine, sense fusionar).

Les cites que ja hi ha a agenda.json queden fixes: el motor només hi afegeix les que falten.
El motor pot donar una altra solució cada cop. Abans de desar res, el seu validador comprova l'agenda
i totes les alternatives que ofereix la demo.

Preparació, des de l'arrel del repositori i en una carpeta de fora:
    git archive origin/feat/engine backend/engine backend/requirements.txt | tar -x -C CARPETA
    python -m venv CARPETA/venv
    CARPETA/venv/bin/python -m pip install -r CARPETA/backend/requirements.txt

Ús, des de web/:
    CARPETA/venv/bin/python scripts/generate-agenda.py CARPETA
"""

import json
import sys
from calendar import monthrange
from collections import defaultdict
from dataclasses import replace
from pathlib import Path

if len(sys.argv) != 2:
    sys.exit(__doc__)
sys.path.insert(0, str(Path(sys.argv[1]) / "backend"))

from engine.loader import build_tasks, load_dataset  # noqa: E402
from engine.models import (  # noqa: E402
    InitialAppointment,
    date_to_day,
    day_to_date,
    iso_datetime_to_day_min,
    min_to_hhmm,
)
from engine.solver import solve_schedule  # noqa: E402
from engine.validator import validate_schedule  # noqa: E402

WEB = Path(__file__).resolve().parent.parent
DATA = WEB / "src" / "mocks" / "data"
WHOLE_DAY = (0, 24 * 60)
MARGIN = 10


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def write(name, content):
    text = json.dumps(content, ensure_ascii=False, indent=1) + "\n"
    (DATA / name).write_text(text, encoding="utf-8", newline="\n")


def key(item):
    return f"{item['participant_id']}:{item['visit_id']}:{item['activity_id']}"


def placement(item):
    day, start = iso_datetime_to_day_min(item["start"])
    return day, start, iso_datetime_to_day_min(item["end"])[1], tuple(item["resource_ids"])


dataset = load_dataset(WEB.parent / "data" / "neuro_ruta_02")
agenda, participants = read("agenda.json"), read("participants.json")
incidents, request = read("incidents.json"), read("request-w4.json")
alternatives = [alt for incident in incidents for alt in incident["alternatives"]] + request
tasks = {task.task_id: task for task in build_tasks(dataset)}

fixed = {}
for item in agenda["appointments"]:
    day, start, end, resources = placement(item)
    fixed[key(item)] = InitialAppointment(
        item["id"], item["participant_id"], item["visit_id"], item["activity_id"], day, start, end, resources, "CONFIRMED"
    )

# ---------- El que la demo ja explica i no pot deixar de ser cert ----------
# `forbidden_slots` va per prova, no per recurs: es repeteix a cada prova que en podria fer servir un.
forbidden = defaultdict(list)
missing = [task for task_id, task in tasks.items() if task_id not in fixed]

# Les setmanes de PET i ressonància de la selecció són les de capacity.json: la PET és plena tot el febrer.
week_of = {
    (used["participant_id"], used["activity_id"]): date_to_day(week["week_start"])
    for resource in read("capacity.json")["resources"]
    for week in resource["weeks"]
    for used in week["used"]
}
for task in missing:
    monday = week_of.get((task.participant_id, task.activity_id)) if task.visit_id == "S" else None
    if monday is not None:
        outside = [day for day in range(dataset.start_day, dataset.start_day + 60) if not monday <= day < monday + 7]
        forbidden[task.task_id] += [(day, *WHOLE_DAY) for day in outside]

# La resta es treu del calendari que veu el motor. El validador fa servir l'original.
calendar = load_dataset(WEB.parent / "data" / "neuro_ruta_02")


def close(resource_id, day, start, end):
    """Treu [start, end) de les franges lliures d'un recurs, tret del que ja ocupen les cites fixes."""
    keep = sorted(
        (item.start_min, item.end_min + MARGIN)
        for item in fixed.values()
        if item.day == day and resource_id in item.resource_ids
    )
    gaps = []
    for kept_start, kept_end in keep:
        gaps.append((start, min(end, kept_start)))
        start = max(start, kept_end)
    gaps.append((start, end))
    for gap_start, gap_end in gaps:
        if gap_start < gap_end:
            cut(resource_id, day, gap_start, gap_end)


def cut(resource_id, day, start, end):
    slots = []
    for slot in calendar.calendar_slots:
        touched = slot.resource_id == resource_id and slot.day == day and slot.status == "FREE"
        if not touched or slot.end_min <= start or end <= slot.start_min:
            slots.append(slot)
            continue
        pieces = [(slot.start_min, min(start, slot.end_min)), (max(end, slot.start_min), slot.end_min)]
        slots += [replace(slot, start_min=piece[0], end_min=piece[1]) for piece in pieces if piece[0] < piece[1]]
    calendar.calendar_slots = slots


# Els forats de les alternatives han de quedar lliures, marge inclòs.
for alternative in alternatives:
    for change in alternative["changes"]:
        day, start, end, resources = placement(change["after"])
        for resource in resources:
            close(resource, day, start, end + MARGIN)

# El meu dia de Neurologia 1 (my-day.json) ja està escrit: ni avui ni demà s'hi afegeix cap visita.
my_day = read("my-day.json")
for day in (date_to_day(my_day["date"]), date_to_day(my_day["date"]) + 1):
    close(my_day["resource_id"], day, *WHOLE_DAY)

# ---------- Motor ----------
solution = solve_schedule(
    calendar, "balanced", completed_appointments=fixed, forbidden_slots=dict(forbidden), time_limit_sec=120
)
if not solution.activities:
    sys.exit(f"El motor no ha trobat cap agenda: {solution.status}. {solution.infeasibility_reasons}")


def check(name, activities, anchors):
    result = validate_schedule(dataset, solution.d0_by_participant, activities, completed_appointments=anchors)
    if not result.is_valid:
        sys.exit(f"{name} no és vàlida: {[violation.message for violation in result.violations[:5]]}")
    print(f"{name}: vàlida")


check("Agenda", solution.activities, fixed)
for task_id, item in fixed.items():
    found = next(activity for activity in solution.activities if activity.task_id == task_id)
    assert (found.day, found.start_min, found.resource_ids) == (item.day, item.start_min, item.resource_ids), task_id

for alternative in alternatives:
    moves = {key(change): placement(change["after"]) for change in alternative["changes"]}
    moved = [
        replace(item, day=moves[item.task_id][0], start_min=moves[item.task_id][1], end_min=moves[item.task_id][2],
                resource_ids=moves[item.task_id][3])
        if item.task_id in moves else item
        for item in solution.activities
    ]
    check(f"Alternativa {alternative['summary']}", moved, {k: v for k, v in fixed.items() if k not in moves})

# ---------- Dades ----------
for item in sorted(solution.activities, key=lambda activity: (activity.day, activity.start_min, activity.task_id)):
    if item.task_id in fixed:
        continue
    delay = dataset.protocol.rules.report_delays.get("A06" if item.activity_id == "A07" else item.activity_id)
    has_result = delay is not None or item.activity_id == "A04"
    expected = f"{day_to_date(item.day + delay[0])}T{min_to_hhmm(delay[1])}" if delay else None
    agenda["appointments"].append({
        "id": item.task_id.replace(":", "-"),
        "study_id": item.study_id,
        "participant_id": item.participant_id,
        "visit_id": item.visit_id,
        "activity_id": item.activity_id,
        "start": f"{day_to_date(item.day)}T{min_to_hhmm(item.start_min)}",
        "end": f"{day_to_date(item.day)}T{min_to_hhmm(item.end_min)}",
        "resource_ids": list(item.resource_ids),
        "status": "scheduled",
        "validated": None,
        "conflict": None,
        "change_requested": False,
        "result": {"status": "pending" if has_result else "none", "expected_at": expected},
    })
agenda["appointments"].sort(key=lambda item: item["start"])

# L'agenda i el calendari dels recursos arriben fins a final del mes de la darrera cita.
first = agenda["from"]
year, month = map(int, agenda["appointments"][-1]["start"][:7].split("-"))
agenda["to"] = f"{year}-{month:02d}-{monthrange(year, month)[1]}"
agenda["slots"] = [
    {
        "resource_id": slot.resource_id,
        "start": f"{day_to_date(slot.day)}T{min_to_hhmm(slot.start_min)}",
        "end": f"{day_to_date(slot.day)}T{min_to_hhmm(slot.end_min)}",
        "status": slot.status,
    }
    for slot in dataset.calendar_slots
    if first <= day_to_date(slot.day) <= agenda["to"]
]

for participant in participants:
    own = [item for item in agenda["appointments"] if item["participant_id"] == participant["id"]]
    d0 = solution.d0_by_participant[participant["id"]]
    participant["appointments"] = own
    participant["d0"] = day_to_date(d0)
    for visit in participant["visits"]:
        spec = dataset.protocol.visits[visit["visit_id"]]
        visit["window"] = {"from": day_to_date(d0 + spec.day_min), "to": day_to_date(d0 + spec.day_max)}
        if visit["status"] != "in_progress":
            visit["status"] = "scheduled"
    following = next(item for item in own if item["status"] in ("scheduled", "confirmed"))
    participant["next_appointment"] = {"start": following["start"], "activity_id": following["activity_id"]}

write("agenda.json", agenda)
write("participants.json", participants)
print(f"{len(agenda['appointments'])} cites desades, {len(fixed)} de les quals ja hi eren.")
