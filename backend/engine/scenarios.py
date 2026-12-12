import re
from collections import defaultdict
from copy import deepcopy
from dataclasses import dataclass, field, replace
from typing import Dict, Iterable, List, Optional, Set, Tuple

from engine.loader import build_tasks
from engine.models import (
    CalendarSlot,
    Dataset,
    Incident,
    InitialAppointment,
    ScheduledActivity,
    ScheduleDiff,
    ScheduleSolution,
    ValidationResult,
    date_to_day,
    day_to_date,
    day_to_iso_weekday,
    hhmm_to_min,
    iso_datetime_to_day_min,
    min_to_hhmm,
)
from engine.solver import solve_alternatives
from engine.validator import compare_schedules, merge_intervals, validate_schedule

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
    affected_appointment_ids: Set[str] = field(default_factory=set)
    affected_participant_ids: Set[str] = field(default_factory=set)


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


@dataclass
class ReplanResult:
    incident: Incident
    context: ScenarioContext
    conflicts_before: ValidationResult
    scope: str
    solutions: List[ScheduleSolution] = field(default_factory=list)
    diffs_vs_base: Dict[str, ScheduleDiff] = field(default_factory=dict)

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


def _add_free_resource_window(
    dataset: Dataset,
    resource_ids: Iterable[str],
    day_start: int,
    day_end: int,
    free_start: int,
    free_end: int,
) -> int:
    target_rids = [rid for rid in resource_ids if rid in dataset.resources]
    if not target_rids or free_start >= free_end:
        return 0

    occupied_by_rd: Dict[Tuple[str, int], List[Tuple[int, int]]] = defaultdict(list)
    free_by_rd: Dict[Tuple[str, int], List[Tuple[int, int]]] = defaultdict(list)
    other_slots: List[CalendarSlot] = []
    target_set = set(target_rids)

    for slot in dataset.calendar_slots:
        if slot.resource_id in target_set and day_start <= slot.day <= day_end:
            if slot.status == "FREE":
                free_by_rd[(slot.resource_id, slot.day)].append((slot.start_min, slot.end_min))
            else:
                occupied_by_rd[(slot.resource_id, slot.day)].append((slot.start_min, slot.end_min))
                other_slots.append(slot)
        else:
            other_slots.append(slot)

    added = 0
    for rid in target_rids:
        grp = dataset.resources[rid].group_id
        for d in range(day_start, day_end + 1):
            pieces: List[Tuple[int, int]] = [(free_start, free_end)]
            for o_s, o_e in occupied_by_rd.get((rid, d), []):
                next_pieces: List[Tuple[int, int]] = []
                for p_s, p_e in pieces:
                    if o_e <= p_s or o_s >= p_e:
                        next_pieces.append((p_s, p_e))
                    else:
                        if p_s < o_s:
                            next_pieces.append((p_s, o_s))
                        if o_e < p_e:
                            next_pieces.append((o_e, p_e))
                pieces = next_pieces

            merged_free = merge_intervals(free_by_rd.get((rid, d), []) + pieces)
            for m_s, m_e in merged_free:
                other_slots.append(
                    CalendarSlot(
                        resource_id=rid,
                        group_id=grp,
                        day=d,
                        start_min=m_s,
                        end_min=m_e,
                        status="FREE",
                        reference="",
                    )
                )
            if pieces:
                added += 1

    dataset.calendar_slots = other_slots
    return added


def commit_schedule(base_dataset: Dataset, solution: ScheduleSolution) -> Dataset:
    """Return a dataset copy where all activities of solution are committed as RESERVED appointments."""
    ds = deepcopy(base_dataset)
    buf = ds.protocol.rules.resource_buffer_min
    sol_pids = {sa.participant_id for sa in solution.activities}

    existing_ap_id_by_tid: Dict[str, str] = {}
    released_ap_ids: Set[str] = set()
    kept_appointments: Dict[str, InitialAppointment] = {}

    for ap_id, ap in ds.initial_appointments.items():
        tid = f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}"
        if ap.participant_id in sol_pids:
            existing_ap_id_by_tid[tid] = ap_id
            released_ap_ids.add(ap_id)
        else:
            kept_appointments[ap_id] = ap

    new_appointments: Dict[str, InitialAppointment] = dict(kept_appointments)
    bookings_by_rd: Dict[Tuple[str, int], List[Tuple[int, int, str]]] = defaultdict(list)

    for sa in solution.activities:
        ap_id = existing_ap_id_by_tid.get(
            sa.task_id, f"AP_{sa.participant_id}_{sa.visit_id}_{sa.activity_id}"
        )
        ap_status = "COMPLETED" if sa.status == "COMPLETED" else "CONFIRMED"
        new_appointments[ap_id] = InitialAppointment(
            appointment_id=ap_id,
            participant_id=sa.participant_id,
            visit_id=sa.visit_id,
            activity_id=sa.activity_id,
            day=sa.day,
            start_min=sa.start_min,
            end_min=sa.end_min,
            resource_ids=sa.resource_ids,
            status=ap_status,
        )
        for rid in sa.resource_ids:
            bookings_by_rd[(rid, sa.day)].append((sa.start_min, sa.end_min + buf, ap_id))

    free_by_rd: Dict[Tuple[str, int], List[Tuple[int, int]]] = defaultdict(list)
    fixed_slots: List[CalendarSlot] = []

    for slot in ds.calendar_slots:
        if slot.status == "FREE" or (
            slot.status == "RESERVED" and slot.reference in released_ap_ids
        ):
            free_by_rd[(slot.resource_id, slot.day)].append((slot.start_min, slot.end_min))
        else:
            fixed_slots.append(slot)

    rebuilt_slots: List[CalendarSlot] = list(fixed_slots)
    all_rd_keys = set(free_by_rd.keys()) | set(bookings_by_rd.keys())

    for rid, day in sorted(all_rd_keys):
        if rid not in ds.resources:
            continue
        grp = ds.resources[rid].group_id
        merged_free = merge_intervals(free_by_rd.get((rid, day), []))
        rd_bookings = sorted(bookings_by_rd.get((rid, day), []))

        remaining = list(merged_free)
        for b_start, b_end, ap_id in rd_bookings:
            next_rem: List[Tuple[int, int]] = []
            for r_s, r_e in remaining:
                if b_end <= r_s or b_start >= r_e:
                    next_rem.append((r_s, r_e))
                else:
                    if r_s < b_start:
                        next_rem.append((r_s, b_start))
                    if b_end < r_e:
                        next_rem.append((b_end, r_e))
            remaining = next_rem
            rebuilt_slots.append(
                CalendarSlot(
                    resource_id=rid,
                    group_id=grp,
                    day=day,
                    start_min=b_start,
                    end_min=b_end,
                    status="RESERVED",
                    reference=ap_id,
                )
            )

        for r_s, r_e in remaining:
            rebuilt_slots.append(
                CalendarSlot(
                    resource_id=rid,
                    group_id=grp,
                    day=day,
                    start_min=r_s,
                    end_min=r_e,
                    status="FREE",
                    reference="",
                )
            )

    ds.calendar_slots = rebuilt_slots
    ds.initial_appointments = new_appointments
    return ds


def _find_appointment(ds: Dataset, ref: str) -> Optional[InitialAppointment]:
    if not ref:
        return None
    if ref in ds.initial_appointments:
        return ds.initial_appointments[ref]
    for ap in ds.initial_appointments.values():
        if f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}" == ref:
            return ap
    return None


def _cancel_and_release(
    ds: Dataset,
    ap: InitialAppointment,
    completed: Dict[str, InitialAppointment],
    cancelled_ids: Set[str],
    affected_ap_ids: Set[str],
    affected_pids: Set[str],
    notes: List[str],
) -> bool:
    tid = f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}"
    if tid in completed or ap.appointment_id in cancelled_ids or ap.status == "CANCELLED":
        return False
    cancelled_ids.add(ap.appointment_id)
    affected_ap_ids.add(ap.appointment_id)
    affected_pids.add(ap.participant_id)
    ap.status = "CANCELLED"
    _release_reserved_appointment(ds, ap.appointment_id)
    notes.append(
        f"Cita {ap.appointment_id} ({tid}) anulada y reservas liberadas en {', '.join(ap.resource_ids)}."
    )
    return True


def apply_incident(base_dataset: Dataset, incident: Incident) -> ScenarioContext:
    ds = deepcopy(base_dataset)
    buf = ds.protocol.rules.resource_buffer_min
    trig_day, trig_min = iso_datetime_to_day_min(incident.trigger_at)
    ds.start_day = trig_day
    ds.start_min = trig_min

    completed: Dict[str, InitialAppointment] = {}
    cancelled_ids: Set[str] = set()
    affected_ap_ids: Set[str] = set()
    affected_pids: Set[str] = set()
    delay_overrides: Dict[Tuple[str, str, str], Tuple[int, int]] = {}
    forbidden_slots: Dict[str, List[Tuple[int, int, int]]] = {}
    notes: List[str] = [
        f"Instante de disparo fijado en {day_to_date(trig_day)} {min_to_hhmm(trig_min)}."
    ]

    for ap_id, ap in list(ds.initial_appointments.items()):
        if ap.status == "COMPLETED" or (ap.day, ap.start_min) <= (trig_day, trig_min):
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

    ref_ap = _find_appointment(ds, ref)
    if ref_ap is not None:
        tid = f"{ref_ap.participant_id}:{ref_ap.visit_id}:{ref_ap.activity_id}"
        if _cancel_and_release(
            ds, ref_ap, completed, cancelled_ids, affected_ap_ids, affected_pids, notes
        ):
            if inc_type == "CANCEL_APPOINTMENT":
                forbidden_slots.setdefault(tid, []).append(
                    (ref_ap.day, ref_ap.start_min, ref_ap.end_min)
                )
                notes.append(
                    f"Franja cancelada {day_to_date(ref_ap.day)} {min_to_hhmm(ref_ap.start_min)}-"
                    f"{min_to_hhmm(ref_ap.end_min)} excluida para {tid}."
                )

    if inc_type == "BLOCK_RESOURCE":
        d_start, d_end = _parse_date_range(incident.date_or_period)
        b_start, b_end = _parse_time_window(incident)
        rids = [r.strip() for r in incident.target_id.split(";") if r.strip()]
        rids_set = set(rids)
        for ap in list(ds.initial_appointments.values()):
            if (
                d_start <= ap.day <= d_end
                and any(r in rids_set for r in ap.resource_ids)
                and ap.start_min < b_end
                and b_start < ap.end_min + buf
            ):
                _cancel_and_release(
                    ds, ap, completed, cancelled_ids, affected_ap_ids, affected_pids, notes
                )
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
            f"Recurso {', '.join(rids)} bloqueado del {day_to_date(d_start)} al "
            f"{day_to_date(d_end)} ({min_to_hhmm(b_start)}-{min_to_hhmm(b_end)}, {count} bloque(s))."
        )

    elif inc_type == "BLOCK_GROUP":
        d_start, d_end = _parse_date_range(incident.date_or_period)
        b_start, b_end = _parse_time_window(incident)
        rids = ds.resources_by_group.get(incident.target_id, [])
        rids_set = set(rids)
        for ap in list(ds.initial_appointments.values()):
            if (
                d_start <= ap.day <= d_end
                and any(r in rids_set for r in ap.resource_ids)
                and ap.start_min < b_end
                and b_start < ap.end_min + buf
            ):
                _cancel_and_release(
                    ds, ap, completed, cancelled_ids, affected_ap_ids, affected_pids, notes
                )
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
        affected_pids.add(incident.target_id)
        for vid in target_visits:
            delay_overrides[(incident.target_id, vid, aid)] = (new_days, ready_min)
            notes.append(
                f"Retardo de informe para {incident.target_id}:{vid}:{aid} ampliado a "
                f"D+{new_days} ({min_to_hhmm(ready_min)})."
            )

    elif inc_type == "LIMIT_AVAILABILITY":
        weekdays = _parse_weekdays(incident.action)
        t_start, t_end = _parse_time_window(incident)
        pid = incident.target_id
        participant = ds.participants[pid]
        participant.availability = {wd: [(t_start, t_end)] for wd in weekdays}
        affected_pids.add(pid)
        for ap in list(ds.initial_appointments.values()):
            if ap.participant_id != pid:
                continue
            wd = day_to_iso_weekday(ap.day)
            avails = participant.availability.get(wd, [])
            if not any(av_s <= ap.start_min and ap.end_min <= av_e for av_s, av_e in avails):
                _cancel_and_release(
                    ds, ap, completed, cancelled_ids, affected_ap_ids, affected_pids, notes
                )
        notes.append(
            f"Disponibilidad de {pid} restringida a días ISO {weekdays} "
            f"({min_to_hhmm(t_start)}-{min_to_hhmm(t_end)})."
        )

    elif inc_type == "PARTICIPANT_ABSENCE":
        pid = incident.target_id
        d_start, d_end = _parse_date_range(incident.date_or_period)
        if incident.start_min is not None and incident.end_min is not None:
            b_start, b_end = incident.start_min, incident.end_min
        else:
            b_start, b_end = 0, 1440
        affected_pids.add(pid)
        for ap in list(ds.initial_appointments.values()):
            if (
                ap.participant_id == pid
                and d_start <= ap.day <= d_end
                and ap.start_min < b_end
                and b_start < ap.end_min
            ):
                _cancel_and_release(
                    ds, ap, completed, cancelled_ids, affected_ap_ids, affected_pids, notes
                )
        for t in build_tasks(ds):
            if t.participant_id == pid and t.task_id not in completed:
                for d in range(d_start, d_end + 1):
                    forbidden_slots.setdefault(t.task_id, []).append((d, b_start, b_end))
        notes.append(
            f"Ausencia de {pid} del {day_to_date(d_start)} al {day_to_date(d_end)} "
            f"({min_to_hhmm(b_start)}-{min_to_hhmm(b_end)})."
        )

    elif inc_type == "UPDATE_TAU_CONSENT":
        pid = incident.target_id
        token = (ref or incident.action).strip().upper()
        accepts = any(k in token for k in ("YES", "TRUE", "ACCEPT", "SI", "SÍ")) and not any(
            k in token for k in ("NO", "FALSE", "REJECT", "WITHDRAW", "RECHAZ", "RETIR")
        )
        ds.participants[pid].accepts_tau = accepts
        affected_pids.add(pid)
        if not accepts:
            for ap in list(ds.initial_appointments.values()):
                if ap.participant_id == pid and ap.activity_id == "A07":
                    _cancel_and_release(
                        ds, ap, completed, cancelled_ids, affected_ap_ids, affected_pids, notes
                    )
        notes.append(
            f"Consentimiento PET tau de {pid} actualizado a accepts_tau={accepts}."
        )

    elif inc_type == "ADD_EXTRA_SLOT":
        d_start, d_end = _parse_date_range(incident.date_or_period)
        b_start, b_end = _parse_time_window(incident)
        if incident.target_id in ds.resources_by_group:
            rids = ds.resources_by_group[incident.target_id]
        else:
            rids = [r.strip() for r in incident.target_id.split(";") if r.strip()]
        count = _add_free_resource_window(ds, rids, d_start, d_end, b_start, b_end)
        notes.append(
            f"Franja extraordinaria añadida en {', '.join(rids)} del {day_to_date(d_start)} "
            f"al {day_to_date(d_end)} ({min_to_hhmm(b_start)}-{min_to_hhmm(b_end)}, {count} día(s))."
        )

    elif inc_type == "CANCEL_APPOINTMENT":
        if ref_ap is None:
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
        affected_appointment_ids=affected_ap_ids,
        affected_participant_ids=affected_pids,
    )


def detect_conflicts(
    ctx: ScenarioContext,
    current_solution: ScheduleSolution,
    participant_ids: Optional[Iterable[str]] = None,
) -> ValidationResult:
    """Validate an existing schedule against a post-incident context without modifying it."""
    return validate_schedule(
        dataset=ctx.dataset,
        d0_by_participant=current_solution.d0_by_participant,
        activities=current_solution.activities,
        participant_ids=participant_ids,
        report_delay_overrides=ctx.report_delay_overrides,
        completed_appointments=ctx.completed_appointments,
        cancelled_appointment_ids=ctx.cancelled_appointment_ids,
        forbidden_slots=ctx.forbidden_slots,
    )


def reschedule_after_incident(
    committed_dataset: Dataset,
    base_solution: ScheduleSolution,
    incident: Incident,
    profiles: Optional[Iterable[str]] = None,
    allow_ripple: bool = True,
    time_limit_sec: float = 15.0,
    debug: bool = False,
) -> ReplanResult:
    """Replan an already-committed schedule after an incident:
    1) Detect conflicts first without auto-confirming.
    2) Try LOCAL_ZERO_IMPACT (only affected participants; all others 100% untouched).
    3) If impossible and allow_ripple=True, try GLOBAL_MINIMAL_RIPPLE across all participants.
    4) Independently validate the full merged schedule (all participants) to guarantee zero overlap.
    """
    selected_profiles = list(profiles) if profiles is not None else ["balanced"]
    ctx = apply_incident(committed_dataset, incident)
    conflicts_before = detect_conflicts(ctx, base_solution)

    all_pids = sorted(ctx.dataset.participants.keys())
    if conflicts_before.is_valid:
        refreshed_acts = [
            replace(
                sa,
                status=(
                    "COMPLETED"
                    if sa.task_id in ctx.completed_appointments
                    else "CONFIRMED"
                ),
            )
            for sa in base_solution.activities
        ]
        sol = ScheduleSolution(
            profile_name=selected_profiles[0],
            status="OPTIMAL",
            solve_time_sec=0.0,
            d0_by_participant=dict(base_solution.d0_by_participant),
            activities=refreshed_acts,
            metrics=conflicts_before.metrics,
        )
        return ReplanResult(
            incident=incident,
            context=ctx,
            conflicts_before=conflicts_before,
            scope="NO_REPLAN_NEEDED",
            solutions=[sol],
            diffs_vs_base={sol.profile_name: compare_schedules(base_solution, sol)},
        )

    affected_pids = sorted(
        ctx.affected_participant_ids
        | {v.participant_id for v in conflicts_before.violations if v.participant_id}
    )

    if 0 < len(affected_pids) < len(all_pids):
        affected_set = set(affected_pids)
        local_sols = solve_alternatives(
            dataset=ctx.dataset,
            profiles=selected_profiles,
            participant_ids=affected_pids,
            report_delay_overrides=ctx.report_delay_overrides,
            completed_appointments=ctx.completed_appointments,
            cancelled_appointment_ids=ctx.cancelled_appointment_ids,
            forbidden_slots=ctx.forbidden_slots,
            time_limit_sec=time_limit_sec,
            debug=debug,
        )
        if any(s.status in ("OPTIMAL", "FEASIBLE") for s in local_sols):
            untouched_acts = [
                replace(
                    sa,
                    status=(
                        "COMPLETED"
                        if sa.task_id in ctx.completed_appointments
                        else "CONFIRMED"
                    ),
                )
                for sa in base_solution.activities
                if sa.participant_id not in affected_set
            ]
            merged_sols: List[ScheduleSolution] = []
            diffs: Dict[str, ScheduleDiff] = {}
            for lsol in local_sols:
                if lsol.status not in ("OPTIMAL", "FEASIBLE"):
                    merged_sols.append(lsol)
                    continue
                d0_full = {
                    pid: base_solution.d0_by_participant[pid]
                    for pid in all_pids
                    if pid not in affected_set
                }
                d0_full.update(lsol.d0_by_participant)
                full_acts = sorted(
                    untouched_acts + list(lsol.activities),
                    key=lambda a: (a.day, a.start_min, a.participant_id, a.task_id),
                )
                full_audit = validate_schedule(
                    dataset=ctx.dataset,
                    d0_by_participant=d0_full,
                    activities=full_acts,
                    report_delay_overrides=ctx.report_delay_overrides,
                    completed_appointments=ctx.completed_appointments,
                    cancelled_appointment_ids=ctx.cancelled_appointment_ids,
                    forbidden_slots=ctx.forbidden_slots,
                )
                if not full_audit.is_valid:
                    details = "; ".join(
                        f"[{v.rule_id}] {v.message}" for v in full_audit.violations[:5]
                    )
                    raise RuntimeError(
                        f"Merged local replan failed full validation: {details}"
                    )
                full_sol = ScheduleSolution(
                    profile_name=lsol.profile_name,
                    status=lsol.status,
                    solve_time_sec=lsol.solve_time_sec,
                    d0_by_participant=d0_full,
                    activities=full_acts,
                    metrics=full_audit.metrics,
                )
                merged_sols.append(full_sol)
                diffs[full_sol.profile_name] = compare_schedules(base_solution, full_sol)

            return ReplanResult(
                incident=incident,
                context=ctx,
                conflicts_before=conflicts_before,
                scope="LOCAL_ZERO_IMPACT",
                solutions=merged_sols,
                diffs_vs_base=diffs,
            )

        if not allow_ripple:
            return ReplanResult(
                incident=incident,
                context=ctx,
                conflicts_before=conflicts_before,
                scope="INFEASIBLE",
                solutions=local_sols,
                diffs_vs_base={},
            )

    global_sols = solve_alternatives(
        dataset=ctx.dataset,
        profiles=selected_profiles,
        participant_ids=None,
        report_delay_overrides=ctx.report_delay_overrides,
        completed_appointments=ctx.completed_appointments,
        cancelled_appointment_ids=ctx.cancelled_appointment_ids,
        forbidden_slots=ctx.forbidden_slots,
        time_limit_sec=time_limit_sec,
        debug=debug,
    )
    diffs_global: Dict[str, ScheduleDiff] = {}
    for gsol in global_sols:
        if gsol.status in ("OPTIMAL", "FEASIBLE"):
            diffs_global[gsol.profile_name] = compare_schedules(base_solution, gsol)

    scope = (
        "GLOBAL_MINIMAL_RIPPLE"
        if any(s.status in ("OPTIMAL", "FEASIBLE") for s in global_sols)
        else "INFEASIBLE"
    )
    return ReplanResult(
        incident=incident,
        context=ctx,
        conflicts_before=conflicts_before,
        scope=scope,
        solutions=global_sols,
        diffs_vs_base=diffs_global,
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


def apply_external_bookings(
    base_dataset: Dataset,
    bookings: Iterable[ScheduledActivity],
    reference_prefix: str = "STUDY_EXT",
) -> Dataset:
    """Return a copy of base_dataset with another study's scheduled activities blocked as BUSY."""
    ds = deepcopy(base_dataset)
    buf = ds.protocol.rules.resource_buffer_min
    blocks_by_rd: Dict[Tuple[str, int], List[Tuple[int, int, str]]] = {}
    for act in bookings:
        block_end = act.end_min + buf
        ref = f"{reference_prefix}:{act.study_id}:{act.task_id}"
        for rid in act.resource_ids:
            blocks_by_rd.setdefault((rid, act.day), []).append(
                (act.start_min, block_end, ref)
            )

    if not blocks_by_rd:
        return ds

    new_slots: List[CalendarSlot] = []
    for slot in ds.calendar_slots:
        key = (slot.resource_id, slot.day)
        if key not in blocks_by_rd or slot.status not in ("FREE", "RESERVED"):
            new_slots.append(slot)
            continue

        remaining: List[Tuple[int, int]] = [(slot.start_min, slot.end_min)]
        for b_start, b_end, _ in blocks_by_rd[key]:
            next_rem: List[Tuple[int, int]] = []
            for r_s, r_e in remaining:
                if b_end <= r_s or b_start >= r_e:
                    next_rem.append((r_s, r_e))
                else:
                    if r_s < b_start:
                        next_rem.append((r_s, b_start))
                    if b_end < r_e:
                        next_rem.append((b_end, r_e))
            remaining = next_rem

        for r_s, r_e in remaining:
            new_slots.append(
                CalendarSlot(
                    resource_id=slot.resource_id,
                    group_id=slot.group_id,
                    day=slot.day,
                    start_min=r_s,
                    end_min=r_e,
                    status=slot.status,
                    reference=slot.reference,
                )
            )

    for (rid, day), blist in sorted(blocks_by_rd.items()):
        if rid not in ds.resources:
            continue
        grp = ds.resources[rid].group_id
        for b_start, b_end, ref in sorted(blist):
            new_slots.append(
                CalendarSlot(
                    resource_id=rid,
                    group_id=grp,
                    day=day,
                    start_min=b_start,
                    end_min=b_end,
                    status="BUSY",
                    reference=ref,
                )
            )

    ds.calendar_slots = new_slots
    return ds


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