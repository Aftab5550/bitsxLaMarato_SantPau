"""Pacients d'exemple P011-P016 (NEURO-RUTA 01), cadascun en una fase diferent de l'estudi.

No toca la planificació del repte (P001-P010): fa servir els espais que queden lliures.
Executar des de `web/`, després de `generate-agenda.py`:  python scripts/generate-example-study.py
"""
import json
from datetime import date, datetime, timedelta
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "src" / "mocks" / "data"
STUDY = "NEURO-RUTA-01"
NOW = "2027-02-01T12:10"


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


agenda = read("agenda.json")
protocol = next(item for item in read("studies.json") if item["id"] == "NEURO-RUTA-02")
DURATION = {item["id"]: item["duration_min"] for item in protocol["activities"]}
VISITS = sorted(protocol["visits"], key=lambda item: item["order"])
STAFF = {item["id"]: item["name"] for item in agenda["resources"]}

# pacient: (D0, visita actual, tau acceptat, cal acompanyant)
PEOPLE = {
    "P011": ("2027-02-02", "B", True, False),
    "P012": ("2027-01-05", "W4", True, False),
    "P013": ("2026-12-03", "W8", False, True),
    "P014": ("2026-11-12", "W12", True, False),
    "P015": ("2026-09-17", "W20", True, True),
    "P016": ("2026-08-18", "W24", False, False),
}

# La visita actual de cada pacient, a mà: (pacient, prova, dia, hora, recursos, estat).
CURRENT = [
    ("P011", "A03", "2027-02-01", "08:30", ["INF01", "BOX01"], "done"),
    ("P011", "A02", "2027-02-01", "09:05", ["NEU02", "CON02"], "done"),
    ("P011", "A08", "2027-02-02", "08:40", ["NEU01", "CON01"], "scheduled"),
    ("P011", "A09", "2027-02-02", "09:15", ["INF01", "CAD01"], "scheduled"),
    ("P011", "A04", "2027-02-03", "10:30", ["NPS02", "NPSALA01"], "scheduled"),
    ("P011", "A10", "2027-02-03", "12:30", ["NEU01", "CON02"], "scheduled"),
    ("P012", "A03", "2027-02-01", "09:10", ["INF01", "BOX01"], "done"),
    ("P012", "A02", "2027-02-01", "11:05", ["NEU02", "CON02"], "done"),
    ("P012", "A08", "2027-02-01", "12:00", ["NEU02", "CON02"], "in_progress"),
    ("P012", "A09", "2027-02-02", "11:30", ["INF02", "CAD02"], "scheduled"),
    ("P012", "A10", "2027-02-03", "11:00", ["NEU01"], "scheduled"),
    ("P013", "A05", "2027-01-28", "09:00", ["RM01", "RM_SALA"], "done"),
    ("P013", "A03", "2027-01-29", "09:00", ["INF02", "BOX02"], "done"),
    ("P013", "A02", "2027-01-29", "09:40", ["NEU01", "CON01"], "done"),
    ("P013", "A08", "2027-01-29", "10:35", ["NEU01", "CON01"], "done"),
    ("P013", "A09", "2027-02-01", "10:15", ["INF02", "CAD02"], "in_progress"),
    ("P013", "A10", "2027-02-01", "12:35", ["NEU02", "CON01"], "scheduled"),
    ("P014", "A03", "2027-02-01", "09:50", ["INF01", "BOX01"], "done"),
    ("P014", "A04", "2027-02-05", "10:00", ["NPS02", "NPSALA01"], "scheduled"),
    ("P014", "A02", "2027-02-05", "11:30", ["NEU02", "CON02"], "cancelled"),
    ("P015", "A03", "2027-02-01", "12:40", ["INF01", "BOX02"], "scheduled"),
    ("P015", "A02", "2027-02-01", "13:15", ["NEU02", "CON02"], "scheduled"),
    ("P015", "A08", "2027-02-03", "11:30", ["NEU01", "CON01"], "scheduled"),
    ("P015", "A09", "2027-02-04", "11:00", ["INF01", "CAD01"], "scheduled"),
    ("P015", "A10", "2027-02-04", "13:10", ["NEU01", "CON01"], "scheduled"),
    ("P016", "A04", "2027-01-29", "09:00", ["NPS01", "NPSALA01"], "done"),
    ("P016", "A03", "2027-02-01", "08:00", ["INF02", "BOX02"], "done"),
    ("P016", "A02", "2027-02-03", "11:30", ["NEU02", "CON02"], "scheduled"),
    ("P016", "A05", "2027-02-04", "13:00", ["RM01", "RM_SALA"], "cancelled"),
]
CANCELLED = {
    "P014-W12-A02": ("Responsable de secció", "2027-02-01T10:40", "Professional no disponible"),
    "P016-W24-A05": ("Coordinació", "2027-02-01T09:15", "El pacient ha trucat: no pot venir"),
}
# Els tancaments per telèfon. NEURO-RUTA 02 és tot presencial (R09).
BY_PHONE = {"P012-W4-A10"}

HOLIDAYS = {date.fromisoformat(day) for day in (
    "2026-08-15", "2026-09-11", "2026-09-24", "2026-10-12", "2026-12-08", "2026-12-25", "2027-01-01", "2027-01-06",
)}
SETS = [
    {"A01": ["NEU01", "CON01"], "A02": ["NEU01", "CON01"], "A08": ["NEU01", "CON01"], "A10": ["NEU01", "CON01"],
     "A03": ["INF01", "BOX01"], "A09": ["INF01", "CAD01"], "A04": ["NPS01", "NPSALA01"]},
    {"A01": ["NEU02", "CON02"], "A02": ["NEU02", "CON02"], "A08": ["NEU02", "CON02"], "A10": ["NEU02", "CON02"],
     "A03": ["INF02", "BOX02"], "A09": ["INF02", "CAD02"], "A04": ["NPS02", "NPSALA02"]},
]
# Un dia de visita sencer: prova i hora d'inici.
DAY = {
    "S1": [("A01", "08:00"), ("A03", "08:35"), ("A02", "09:15"), ("A04", "10:20")],
    "S2": [("A05", "08:30"), ("A06", "09:45")],
    "S3": [("A08", "09:00"), ("A10", "09:40")],
    "FULL": [("A03", "08:00"), ("A02", "08:40"), ("A08", "09:35"), ("A09", "10:10"), ("A10", "12:20")],
    "RM": [("A05", "09:00")],
    "NPS": [("A04", "09:00")],
}
IMAGING = {"A05": ["RM01", "RM_SALA"], "A06": ["PET01", "PET_SALA"]}

add = lambda at, minutes: (datetime.fromisoformat(at) + timedelta(minutes=minutes)).isoformat(timespec="minutes")
workday = lambda day: day.weekday() < 5 and day not in HOLIDAYS
busy: list[tuple[str, str, str]] = [
    (resource, item["start"], add(item["end"], 10)) for item in agenda["appointments"] for resource in item["resource_ids"]
]


def is_free(resources, start, end):
    until = add(end, 10)
    return not any(name in resources and start < last and first < until for name, first, last in busy)


def appointment(person, visit, activity, start, resources, status):
    end = add(start, DURATION[activity])
    cancelled = CANCELLED.get(f"{person}-{visit}-{activity}")
    if status != "cancelled":
        assert is_free(resources, start, end), (person, visit, activity, start)
        busy.extend((resource, start, add(end, 10)) for resource in resources)
    result = {"status": "none", "expected_at": None}
    if activity in ("A03", "A04", "A05", "A06") and status != "cancelled":
        days = 2 if activity == "A03" else 1
        expected = f"{(date.fromisoformat(start[:10]) + timedelta(days=days)).isoformat()}T08:00"
        result = {"status": "reviewed" if status == "done" and expected < NOW else "pending", "expected_at": expected}
    item = {
        "id": f"{person}-{visit}-{activity}", "study_id": STUDY, "participant_id": person, "visit_id": visit,
        "activity_id": activity, "start": start, "end": end, "resource_ids": resources, "status": status,
        "validated": {"by": STAFF[resources[0]], "at": add(end, 2)} if status == "done" else None,
        "conflict": None, "change_requested": False, "result": result,
    }
    if cancelled:
        item["cancelled"] = dict(zip(("by", "at", "reason"), cancelled))
    if item["id"] in BY_PHONE:
        item["modality"] = "telefonica"
    return item


def plan_day(person, visit, kind, first: date, last: date, wanted: date):
    """Un dia sencer amb el mateix equip, el més a prop possible del dia que tocaria."""
    days = [first + timedelta(days=n) for n in range((last - first).days + 1)]
    for day in sorted(filter(workday, days), key=lambda day: (abs((day - wanted).days), day)):
        for team in SETS:
            slots = [(activity, f"{day}T{hour}", IMAGING.get(activity) or team[activity]) for activity, hour in DAY[kind]]
            if all(is_free(res, start, add(start, DURATION[activity])) for activity, start, res in slots):
                return [appointment(person, visit, activity, start, res, "done") for activity, start, res in slots]
    raise SystemExit(f"Sense lloc per a {person} {visit} {kind}")


people, extra = [], []
for person, (d0_text, current, tau, companion) in PEOPLE.items():
    d0 = date.fromisoformat(d0_text)
    order = next(item["order"] for item in VISITS if item["id"] == current)
    at = lambda offset: d0 + timedelta(days=offset)
    window = lambda visit: (at(visit["day_min"]), at(visit["day_max"]))
    past = []
    for visit in VISITS[:order]:
        first, last = window(visit)
        if visit["id"] == "S":
            past += plan_day(person, "S", "S1", first, at(-15), at(-21))
            past += plan_day(person, "S", "S2", date.fromisoformat(past[-1]["start"][:10]) + timedelta(days=1), at(-10), at(-18))
            past += plan_day(person, "S", "S3", date.fromisoformat(past[-1]["start"][:10]) + timedelta(days=3), at(-3), at(-11))
            continue
        middle = d0 if visit["id"] == "B" else at((visit["day_min"] + visit["day_max"]) // 2)
        full = plan_day(person, visit["id"], "FULL", middle if visit["id"] == "B" else at(visit["day_min"] + 3), last if visit["id"] != "B" else middle, middle)
        day = date.fromisoformat(full[0]["start"][:10])
        # La ressonància (amb l'informe) i les proves de memòria, abans del tancament.
        for activity, kind in (("A05", "RM"), ("A04", "NPS")):
            if protocol["soa"][activity][visit["id"]] == "X":
                past += plan_day(person, visit["id"], kind, first, day - timedelta(days=1), day - timedelta(days=1))
        past += full
    now = [appointment(p, current, activity, f"{day}T{hour}", res, status) for p, activity, day, hour, res, status in CURRENT if p == person]
    for item in past + now:
        first, last = window(next(visit for visit in VISITS if visit["id"] == item["visit_id"]))
        assert first.isoformat() <= item["start"][:10] <= last.isoformat(), item["id"]
    extra += [item for item in now if item["start"] >= agenda["from"]]
    everything = sorted(past + now, key=lambda item: item["start"])
    next_up = next((item for item in everything if item["status"] == "scheduled" and item["start"] > NOW), None)
    required = {activity for activity, row in protocol["soa"].items() if row[current] == "X"}
    missing = required - {item["activity_id"] for item in now if item["status"] != "cancelled"}
    people.append({
        "id": person, "study_id": STUDY, "protocol_version": protocol["version"], "phase": "treatment",
        "progress": {"closed": order, "current": current, "total": len(VISITS)},
        "next_appointment": next_up and {"start": next_up["start"], "activity_id": next_up["activity_id"]},
        "situation": "ok", "reviewed": {"by": "Coordinació", "at": "2027-02-01T08:20"} if person != "P016" else None,
        "d0": d0_text, "d0_range": {"min": at(-2).isoformat(), "preferred": d0_text, "max": at(2).isoformat()},
        "tau": {"accepted": tau, "eligible": True}, "max_active_min_per_day": 300,
        "needs_companion_for_memory_tests": companion,
        "availability": [{"weekday": day, "from": "08:00", "to": "15:00"} for day in range(1, 6)],
        "visits": [{
            "visit_id": visit["id"],
            "window": {"from": window(visit)[0].isoformat(), "to": window(visit)[1].isoformat()},
            "status": "completed" if visit["order"] < order else "pending" if visit["order"] > order
            else "partial" if missing else "in_progress",
        } for visit in VISITS],
        "appointments": everything,
        "clinical_records": [
            {"id": "CM01", "type": "CONMED", "visit_id": "S", "text": "Medicament fictici B", "status": "current"},
            {"id": "NPS01", "type": "NPS", "visit_id": "S", "text": f"Puntuació sintètica {20 + int(person[-1])}", "status": "recorded"},
        ],
    })

# Cada cita cap dins de l'horari dels seus recursos, amb els 10 minuts de marge.
for item in extra:
    if item["status"] == "cancelled":
        continue
    for resource in item["resource_ids"]:
        covered = item["start"]
        for slot in agenda["slots"]:
            if slot["resource_id"] == resource and slot["status"] != "BUSY" and slot["start"] <= covered < slot["end"]:
                covered = slot["end"]
        assert covered >= add(item["end"], 10), (item["id"], resource, covered)

extra.sort(key=lambda item: item["start"])
for name, content in (("agenda-extra.json", extra), ("participants-extra.json", people)):
    (DATA / name).write_text(json.dumps(content, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
print(f"{len(extra)} cites i {len(people)} pacients")
