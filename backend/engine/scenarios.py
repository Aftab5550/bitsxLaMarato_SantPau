import re
from copy import deepcopy
from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Optional, Set, Tuple

from engine.models import (
    CalendarSlot,
    Dataset,
    Incident,
    InitialAppointment,
    ScheduleSolution,
    date_to_day,
    day_to_date,
    hhmm_to_min,
    iso_datetime_to_day_min,
    min_to_hhmm,
)
from engine.solver import solve_alternatives

WEEKDAY_TOKENS: Dict[str, int] = {
    "dilluns": 1,
    "lunes": 1,
    "monday": 1,
    "dimarts": 2,
    "martes": 2,
    "tuesday": 2,
    "dimecres": 3,
    "miercoles": 3,
    "miércoles": 3,
    "wednesday": 3,
    "dijous": 4,
    "jueves": 4,
    "thursday": 4,
    "divendres": 5,
    "viernes": 5,
    "friday": 5,
    "dissabte": 6,
    "sabado": 6,
    "sábado": 6,
    "saturday": 6,
    "diumenge": 7,
    "domingo": 7,
    "sunday": 7,
}


@dataclass
class ScenarioContext:
    scenario_id: str
    incident: Incident
    dataset: Dataset
    completed_appointments: Dict[str, InitialAppointment] = field(default_factory=dict)
    cancelled_appointment_ids: Set[str] = field(default_factory=set)
    report_delay_overrides: Dict[Tuple[str, str, str], Tuple[int, int]] = field(
        default_factory=dict
    )
    forbidden_slots: Dict[str, List[Tuple[int, int, int]]] = field(default_factory=dict)
    notes: List[str] = field(default_factory=list)


@dataclass
class ScenarioResult:
    scenario_id: str
    incident: Incident
    context: ScenarioContext
    solutions: List[ScheduleSolution] = field(default_factory=list)

    @property
    def is_feasible(self) -> bool:
        return any(sol.status in ("OPTIMAL", "FEASIBLE") for sol in self.solutions)

    @property
    def infeasibility_reasons(self) -> List[str]:
        for sol in self.solutions:
            if sol.infeasibility_reasons:
                return sol.infeasibility_reasons
        return []


def _parse_date_range(date_or_period: str) -> Tuple[int, int]:
    raw = date_or_period.strip()
    if "/" in raw:
        start_s, end_s = raw.split("/", 1)
        return date_to_day(start_s), date_to_day(end_s)
    if ".." in raw:
        start_s, end_s = raw.split("..", 1)
        return date_to_day(start_s), date_to_day(end_s)
    d = date_to_day(raw)
    return d, d


def _release_reserved_appointment(dataset: Dataset, appointment_id: str) -> int:
    released = 0
    for slot in dataset.calendar_slots:
        if slot.status == "RESERVED" and slot.reference == appointment_id:
            slot.status = "FREE"
            slot.reference = ""
            released += 1
    return released


def _block_resource_window(
    dataset: Dataset,
    resource_ids: Iterable[str],
    day_start: int,
    day_end: int,
    block_start: int,
    block_end: int,
    reference: str,
) -> int:
    target_rids = set(resource_ids)
    new_slots: List[CalendarSlot] = []
    days_with_slots: Dict[str, Set[int]] = {rid: set() for rid in target_rids}

    for slot in dataset.calendar_slots:
        if (
            slot.resource_id not in target_rids
            or not (day_start <= slot.day <= day_end)
            or slot.status not in ("FREE", "RESERVED")
        ):
            new_slots.append(slot)
            continue

        days_with_slots[slot.resource_id].add(slot.day)

        if block_end <= slot.start_min or block_start >= slot.end_min:
            new_slots.append(slot)
            continue

        if slot.start_min < block_start:
            new_slots.append(
                CalendarSlot(
                    resource_id=slot.resource_id,
                    group_id=slot.group_id,
                    day=slot.day,
                    start_min=slot.start_min,
                    end_min=block_start,
                    status=slot.status,
                    reference=slot.reference,
                )
            )
        if block_end < slot.end_min:
            new_slots.append(
                CalendarSlot(
                    resource_id=slot.resource_id,
                    group_id=slot.group_id,
                    day=slot.day,
                    start_min=block_end,
                    end_min=slot.end_min,
                    status=slot.status,
                    reference=slot.reference,
                )
            )

    added_blocks = 0
    for rid in sorted(target_rids):
        if rid not in dataset.resources:
            continue
        grp = dataset.resources[rid].group_id
        for d in sorted(days_with_slots[rid]):
            new_slots.append(
                CalendarSlot(
                    resource_id=rid,
                    group_id=grp,
                    day=d,
                    start_min=block_start,
                    end_min=block_end,
                    status="BUSY",
                    reference=reference,
                )
            )
            added_blocks += 1

    dataset.calendar_slots = new_slots
    return added_blocks


def _parse_weekdays(text: str) -> List[int]:
    lowered = text.lower()
    found: Set[int] = set()
    for token, wd in WEEKDAY_TOKENS.items():
        if re.search(rf"\b{re.escape(token)}\b", lowered):
            found.add(wd)
    return sorted(found)


def _parse_time_window(incident: Incident) -> Tuple[int, int]:
    if incident.start_min is not None and incident.end_min is not None:
        return incident.start_min, incident.end_min
    m = re.search(r"(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})", incident.action)
    if m:
        return hhmm_to_min(m.group(1)), hhmm_to_min(m.group(2))
    return 480, 720


def _parse_extra_days(text: str, default_days: int = 3) -> int:
    m = re.search(r"\b(\d+)\b", text)
    return int(m.group(1)) if m else default_days


def _resolve_delay_visits(
    dataset: Dataset, incident: Incident, activity_id: str
) -> List[str]:
    period = incident.date_or_period.strip()
    if period in dataset.protocol.visits:
        return [period]

    lowered = incident.action.lower()
    if "selecc" in lowered or "screening" in lowered:
        if "S" in dataset.protocol.visits:
            return ["S"]
    if "basal" in lowered or "baseline" in lowered:
        if "B" in dataset.protocol.visits:
            return ["B"]

    matched_visits = [
        vid
        for vid in dataset.protocol.visit_order
        if re.search(rf"\b{re.escape(vid.lower())}\b", lowered)
    ]
    if matched_visits:
        return matched_visits

    report_visits = sorted(
        {
            p.visit_id
            for p in dataset.protocol.rules.precedences
            if p.before_activity == activity_id and p.requires_report
        },
        key=lambda v: dataset.protocol.visits[v].order_index,
    )
    return report_visits[:1] if report_visits else []


def apply_incident(base_dataset: Dataset, incident: Incident) -> ScenarioContext:
    ds = deepcopy(base_dataset)
    trig_day, trig_min = iso_datetime_to_day_min(incident.trigger_at)
    ds.start_day = trig_day
    ds.start_min = trig_min

    completed: Dict[str, InitialAppointment] = {}
    cancelled_ids: Set[str] = set()
    delay_overrides: Dict[Tuple[str, str, str], Tuple[int, int]] = {}
    forbidden_slots: Dict[str, List[Tuple[int, int, int]]] = {}
    notes: List[str] = [
        f"Instante de disparo fijado en {day_to_date(trig_day)} {min_to_hhmm(trig_min)}."
    ]

    for ap_id, ap in list(ds.initial_appointments.items()):
        if (ap.day, ap.end_min) <= (trig_day, trig_min):
            tid = f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}"
            done_ap = InitialAppointment(
                appointment_id=ap.appointment_id,
                participant_id=ap.participant_id,
                visit_id=ap.visit_id,
                activity_id=ap.activity_id,
                day=ap.day,
                start_min=ap.start_min,
                end_min=ap.end_min,
                resource_ids=ap.resource_ids,
                status="COMPLETED",
            )
            completed[tid] = done_ap
            ds.initial_appointments[ap_id] = done_ap
            notes.append(
                f"Cita {ap_id} ({tid}) congelada como COMPLETED ({day_to_date(ap.day)} "
                f"{min_to_hhmm(ap.start_min)}-{min_to_hhmm(ap.end_min)})."
            )

    inc_type = incident.incident_type.strip().upper()
    ref = incident.reference.strip()

    if ref and ref in ds.initial_appointments:
        ap = ds.initial_appointments[ref]
        tid = f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}"
        if tid not in completed:
            cancelled_ids.add(ap.appointment_id)
            ap.status = "CANCELLED"
            _release_reserved_appointment(ds, ap.appointment_id)
            notes.append(
                f"Cita {ap.appointment_id} ({tid}) anulada y reservas liberadas en {', '.join(ap.resource_ids)}."
            )
            if inc_type == "CANCEL_APPOINTMENT":
                forbidden_slots.setdefault(tid, []).append(
                    (ap.day, ap.start_min, ap.end_min)
                )
                notes.append(
                    f"Franja cancelada {day_to_date(ap.day)} {min_to_hhmm(ap.start_min)}-"
                    f"{min_to_hhmm(ap.end_min)} excluida para {tid}."
                )

    if inc_type == "BLOCK_RESOURCE":
        d_start, d_end = _parse_date_range(incident.date_or_period)
        b_start, b_end = _parse_time_window(incident)
        count = _block_resource_window(
            ds,
            [incident.target_id],
            d_start,
            d_end,
            b_start,
            b_end,
            incident.scenario_id,
        )
        notes.append(
            f"Recurso {incident.target_id} bloqueado del {day_to_date(d_start)} al "
            f"{day_to_date(d_end)} ({min_to_hhmm(b_start)}-{min_to_hhmm(b_end)}, {count} bloque(s))."
        )

    elif inc_type == "BLOCK_GROUP":
        d_start, d_end = _parse_date_range(incident.date_or_period)
        b_start, b_end = _parse_time_window(incident)
        rids = ds.resources_by_group.get(incident.target_id, [])
        count = _block_resource_window(
            ds,
            rids,
            d_start,
            d_end,
            b_start,
            b_end,
            incident.scenario_id,
        )
        notes.append(
            f"Grupo {incident.target_id} ({', '.join(rids)}) bloqueado del {day_to_date(d_start)} "
            f"al {day_to_date(d_end)} ({min_to_hhmm(b_start)}-{min_to_hhmm(b_end)}, {count} bloque(s))."
        )

    elif inc_type == "RESULT_DELAY":
        extra_days = _parse_extra_days(incident.action, default_days=3)
        aid = ref
        base_days, ready_min = ds.protocol.rules.report_delays.get(aid, (1, 480))
        new_days = base_days + extra_days
        target_visits = _resolve_delay_visits(ds, incident, aid)
        for vid in target_visits:
            delay_overrides[(incident.target_id, vid, aid)] = (new_days, ready_min)
            notes.append(
                f"Retardo de informe para {incident.target_id}:{vid}:{aid} ampliado a "
                f"D+{new_days} ({min_to_hhmm(ready_min)})."
            )

    elif inc_type == "LIMIT_AVAILABILITY":
        weekdays = _parse_weekdays(incident.action)
        t_start, t_end = _parse_time_window(incident)
        participant = ds.participants[incident.target_id]
        participant.availability = {wd: [(t_start, t_end)] for wd in weekdays}
        notes.append(
            f"Disponibilidad de {incident.target_id} restringida a días ISO {weekdays} "
            f"({min_to_hhmm(t_start)}-{min_to_hhmm(t_end)})."
        )

    elif inc_type == "CANCEL_APPOINTMENT":
        if not ref or ref not in ds.initial_appointments:
            notes.append(
                f"Cancelación solicitada para {incident.target_id} sin referencia de cita inicial activa."
            )

    else:
        raise ValueError(f"Unsupported incident type: {incident.incident_type}")

    return ScenarioContext(
        scenario_id=incident.scenario_id,
        incident=incident,
        dataset=ds,
        completed_appointments=completed,
        cancelled_appointment_ids=cancelled_ids,
        report_delay_overrides=delay_overrides,
        forbidden_slots=forbidden_slots,
        notes=notes,
    )


def prepare_scenario(base_dataset: Dataset, scenario_id: str) -> ScenarioContext:
    if scenario_id not in base_dataset.incidents:
        raise KeyError(f"Unknown scenario_id: {scenario_id}")
    return apply_incident(base_dataset, base_dataset.incidents[scenario_id])


def run_scenario(
    base_dataset: Dataset,
    scenario_id: str,
    profiles: Optional[Iterable[str]] = None,
    participant_ids: Optional[Iterable[str]] = None,
    time_limit_sec: float = 15.0,
    debug: bool = False,
) -> ScenarioResult:
    ctx = prepare_scenario(base_dataset, scenario_id)
    selected_profiles = list(profiles) if profiles is not None else ["balanced"]
    solutions = solve_alternatives(
        dataset=ctx.dataset,
        profiles=selected_profiles,
        participant_ids=participant_ids,
        report_delay_overrides=ctx.report_delay_overrides,
        completed_appointments=ctx.completed_appointments,
        cancelled_appointment_ids=ctx.cancelled_appointment_ids,
        forbidden_slots=ctx.forbidden_slots,
        time_limit_sec=time_limit_sec,
        debug=debug,
    )
    return ScenarioResult(
        scenario_id=scenario_id,
        incident=ctx.incident,
        context=ctx,
        solutions=solutions,
    )


def run_all_scenarios(
    base_dataset: Dataset,
    profiles: Optional[Iterable[str]] = None,
    participant_ids: Optional[Iterable[str]] = None,
    time_limit_sec: float = 15.0,
    debug: bool = False,
) -> Dict[str, ScenarioResult]:
    results: Dict[str, ScenarioResult] = {}
    for scenario_id in sorted(base_dataset.incidents.keys()):
        results[scenario_id] = run_scenario(
            base_dataset=base_dataset,
            scenario_id=scenario_id,
            profiles=profiles,
            participant_ids=participant_ids,
            time_limit_sec=time_limit_sec,
            debug=debug,
        )
    return results