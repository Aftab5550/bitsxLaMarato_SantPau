import csv
import json
from collections import defaultdict
from pathlib import Path
from typing import Dict, List, Tuple

from engine.models import (
    ActivitySpec,
    CalendarSlot,
    ClinicalRecord,
    Dataset,
    Incident,
    InitialAppointment,
    Participant,
    PrecedenceRule,
    ProtocolConfig,
    ProtocolRules,
    Resource,
    Task,
    VisitSpec,
    date_to_day,
    hhmm_to_min,
)


def _read_csv(path: Path) -> List[Dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def _default_neuro_ruta_rules(visit_order: List[str]) -> ProtocolRules:
    precedences: List[PrecedenceRule] = []
    for vid in visit_order:
        precedences.append(PrecedenceRule(vid, "A03", "A02", False))
    precedences.extend(
        [
            PrecedenceRule("S", "A02", "A08", False),
            PrecedenceRule("S", "A03", "A08", True),
            PrecedenceRule("S", "A05", "A08", True),
            PrecedenceRule("S", "A06", "A08", True),
        ]
    )
    for vid in ("B", "W4", "W8", "W12", "W16", "W20"):
        precedences.append(PrecedenceRule(vid, "A02", "A08", False))
        precedences.append(PrecedenceRule(vid, "A03", "A08", False))
        precedences.append(PrecedenceRule(vid, "A08", "A09", False))
    for vid in ("W8", "W16"):
        precedences.append(PrecedenceRule(vid, "A05", "A08", True))

    return ProtocolRules(
        resource_buffer_min=10,
        same_building_transfer_min=5,
        diff_building_transfer_min=15,
        post_activity_rest_min={"A04": 15},
        report_delays={"A03": (2, 480), "A05": (1, 480), "A06": (1, 480)},
        anchor_visit_id="B",
        anchor_activity_id="A09",
        first_activity_in_visit={"S": "A01"},
        last_activity_in_visit={vid: "A10" for vid in visit_order},
        precedences=precedences,
        different_day_pairs=[("S", "A06", "A07")],
        optional_conditions={"A07": ("accepts_tau", "eligible_tau")},
    )


def _load_rules_json(path: Path) -> ProtocolRules:
    raw = json.loads(path.read_text(encoding="utf-8"))
    precedences = [
        PrecedenceRule(
            visit_id=p["visit_id"],
            before_activity=p["before_activity"],
            after_activity=p["after_activity"],
            requires_report=bool(p.get("requires_report", False)),
        )
        for p in raw.get("precedences", [])
    ]
    report_delays = {
        k: (int(v[0]), int(v[1])) for k, v in raw.get("report_delays", {}).items()
    }
    different_day_pairs = [
        (p[0], p[1], p[2]) for p in raw.get("different_day_pairs", [])
    ]
    optional_conditions = {
        k: (v[0], v[1]) for k, v in raw.get("optional_conditions", {}).items()
    }
    return ProtocolRules(
        resource_buffer_min=int(raw.get("resource_buffer_min", 10)),
        same_building_transfer_min=int(raw.get("same_building_transfer_min", 5)),
        diff_building_transfer_min=int(raw.get("diff_building_transfer_min", 15)),
        post_activity_rest_min={
            k: int(v) for k, v in raw.get("post_activity_rest_min", {}).items()
        },
        report_delays=report_delays,
        anchor_visit_id=raw.get("anchor_visit_id", "B"),
        anchor_activity_id=raw.get("anchor_activity_id", "A09"),
        first_activity_in_visit=dict(raw.get("first_activity_in_visit", {})),
        last_activity_in_visit=dict(raw.get("last_activity_in_visit", {})),
        precedences=precedences,
        different_day_pairs=different_day_pairs,
        optional_conditions=optional_conditions,
    )


def load_dataset(
    data_dir: str | Path = "data/neuro_ruta_02",
    study_id: str = "NEURO-RUTA-02",
    version: str = "2.1",
    start_iso_date: str = "2027-01-31",
    start_hhmm: str = "00:00",
) -> Dataset:
    root = Path(data_dir)

    resources: Dict[str, Resource] = {}
    resources_by_group: Dict[str, List[str]] = defaultdict(list)
    for row in _read_csv(root / "recursos.csv"):
        res = Resource(
            resource_id=row["resource_id"],
            group_id=row["group_id"],
            name=row["nom"],
            building=row["edifici"],
            capacity=int(float(row["capacitat"])),
            weekdays_iso=tuple(int(d) for d in row["dies_setmana_iso"].split(";") if d),
            usual_start_min=hhmm_to_min(row["inici_habitual"]),
            usual_end_min=hhmm_to_min(row["fi_habitual"]),
        )
        resources[res.resource_id] = res
        resources_by_group[res.group_id].append(res.resource_id)

    visits: Dict[str, VisitSpec] = {}
    visit_order: List[str] = []
    for idx, row in enumerate(_read_csv(root / "visites.csv")):
        v = VisitSpec(
            visit_id=row["visit_id"],
            name=row["nom"],
            day_min=int(float(row["dia_min"])),
            day_max=int(float(row["dia_max"])),
            anchor=row["ancora"],
            order_index=idx,
        )
        visits[v.visit_id] = v
        visit_order.append(v.visit_id)

    activities: Dict[str, ActivitySpec] = {}
    for row in _read_csv(root / "activitats.csv"):
        act = ActivitySpec(
            activity_id=row["activity_id"],
            name=row["nom"],
            duration_min=int(float(row["durada_min"])),
            required_groups=tuple(g for g in row["grups_simultanis"].split(";") if g),
            service=row["servei"],
            note=row["nota"],
        )
        activities[act.activity_id] = act

    soa: Dict[str, Dict[str, str]] = {vid: {} for vid in visit_order}
    for row in _read_csv(root / "schedule_of_activities.csv"):
        aid = row["activity_id"]
        for vid in visit_order:
            soa[vid][aid] = row[vid].strip()

    rules_json_path = root / "protocol_rules.json"
    if rules_json_path.exists():
        rules = _load_rules_json(rules_json_path)
    else:
        rules = _default_neuro_ruta_rules(visit_order)

    protocol = ProtocolConfig(
        study_id=study_id,
        version=version,
        visits=visits,
        visit_order=visit_order,
        activities=activities,
        soa=soa,
        rules=rules,
    )

    avail_map: Dict[str, Dict[int, List[Tuple[int, int]]]] = defaultdict(
        lambda: defaultdict(list)
    )
    for row in _read_csv(root / "disponibilitat_participants.csv"):
        pid = row["participant_id"]
        wd = int(float(row["dia_setmana_iso"]))
        avail_map[pid][wd].append((hhmm_to_min(row["inici"]), hhmm_to_min(row["fi"])))

    participants: Dict[str, Participant] = {}
    for row in _read_csv(root / "participants.csv"):
        pid = row["participant_id"]
        participants[pid] = Participant(
            participant_id=pid,
            study_id=row["study_id"],
            d0_preferred=date_to_day(row["d0_preferit"]),
            d0_min=date_to_day(row["d0_min"]),
            d0_max=date_to_day(row["d0_max"]),
            accepts_tau=row["accepta_tau"].strip().upper() == "YES",
            eligible_tau=row["elegible_tau"].strip().upper() == "YES",
            max_active_min_per_day=int(float(row["max_min_actius_dia"])),
            status=row["estat"],
            companion_nps=row["acompanyant_nps"].strip().upper() == "YES",
            preference=row["preferencia"],
            availability=dict(avail_map[pid]),
        )

    calendar_slots: List[CalendarSlot] = []
    for row in _read_csv(root / "calendaris_2027.csv"):
        calendar_slots.append(
            CalendarSlot(
                resource_id=row["resource_id"],
                group_id=row["group_id"],
                day=date_to_day(row["data"]),
                start_min=hhmm_to_min(row["inici"]),
                end_min=hhmm_to_min(row["fi"]),
                status=row["status"].strip().upper(),
                reference=row.get("reference", "").strip(),
            )
        )

    initial_appointments: Dict[str, InitialAppointment] = {}
    cites_path = root / "cites_inicials.csv"
    if cites_path.exists():
        for row in _read_csv(cites_path):
            ap = InitialAppointment(
                appointment_id=row["appointment_id"],
                participant_id=row["participant_id"],
                visit_id=row["visit_id"],
                activity_id=row["activity_id"],
                day=date_to_day(row["data"]),
                start_min=hhmm_to_min(row["inici"]),
                end_min=hhmm_to_min(row["fi"]),
                resource_ids=tuple(r for r in row["resource_ids"].split(";") if r),
                status=row["status"].strip().upper(),
            )
            initial_appointments[ap.appointment_id] = ap

    closures: Dict[int, str] = {}
    closures_path = root / "tancaments.csv"
    if closures_path.exists():
        for row in _read_csv(closures_path):
            closures[date_to_day(row["data"])] = row["motiu"]

    incidents: Dict[str, Incident] = {}
    incidents_path = root / "incidencies.csv"
    if incidents_path.exists():
        for row in _read_csv(incidents_path):
            inc = Incident(
                scenario_id=row["scenario_id"],
                trigger_at=row["trigger_at"],
                incident_type=row["type"],
                target_id=row["target_id"],
                date_or_period=row["data_o_periode"],
                start_min=hhmm_to_min(row["inici"]) if row["inici"].strip() else None,
                end_min=hhmm_to_min(row["fi"]) if row["fi"].strip() else None,
                reference=row["reference"],
                action=row["accio"],
            )
            incidents[inc.scenario_id] = inc

    clinical_demo: List[ClinicalRecord] = []
    demo_path = root / "registre_clinic_demo.csv"
    if demo_path.exists():
        for row in _read_csv(demo_path):
            clinical_demo.append(
                ClinicalRecord(
                    participant_id=row["participant_id"],
                    visit_id=row["visit_id"],
                    record_type=row["tipus"],
                    record_id=row["record_id"],
                    synthetic_value=row["valor_sintetic"],
                    status=row["estat"],
                )
            )

    rule_descriptions: Dict[str, Tuple[str, str]] = {}
    rules_csv_path = root / "regles.csv"
    if rules_csv_path.exists():
        for row in _read_csv(rules_csv_path):
            rule_descriptions[row["rule_id"]] = (row["type"], row["descripcio"])

    return Dataset(
        start_day=date_to_day(start_iso_date),
        start_min=hhmm_to_min(start_hhmm),
        protocol=protocol,
        resources=resources,
        resources_by_group=dict(resources_by_group),
        participants=participants,
        calendar_slots=calendar_slots,
        initial_appointments=initial_appointments,
        closures=closures,
        incidents=incidents,
        clinical_demo=clinical_demo,
        rule_descriptions=rule_descriptions,
    )


def activity_building(dataset: Dataset, activity: ActivitySpec) -> str:
    first_group = activity.required_groups[0]
    first_resource_id = dataset.resources_by_group[first_group][0]
    return dataset.resources[first_resource_id].building


def is_activity_active(
    dataset: Dataset, participant: Participant, visit_id: str, activity_id: str
) -> bool:
    code = dataset.protocol.soa[visit_id].get(activity_id, "-")
    if code == "X":
        return True
    if code == "O":
        cond = dataset.protocol.rules.optional_conditions.get(activity_id)
        if not cond:
            return False
        return bool(getattr(participant, cond[0], False)) and bool(
            getattr(participant, cond[1], False)
        )
    return False


def build_tasks(dataset: Dataset) -> List[Task]:
    tasks: List[Task] = []
    for pid, participant in dataset.participants.items():
        for vid in dataset.protocol.visit_order:
            for aid, act in dataset.protocol.activities.items():
                if is_activity_active(dataset, participant, vid, aid):
                    tasks.append(
                        Task(
                            task_id=f"{pid}:{vid}:{aid}",
                            participant_id=pid,
                            study_id=participant.study_id,
                            visit_id=vid,
                            activity_id=aid,
                            duration_min=act.duration_min,
                            required_groups=act.required_groups,
                            building=activity_building(dataset, act),
                        )
                    )
    return tasks