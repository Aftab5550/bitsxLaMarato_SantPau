from collections import defaultdict
from typing import Dict, Iterable, List, Optional, Set, Tuple

from engine.loader import build_tasks
from engine.models import (
    Dataset,
    InitialAppointment,
    RuleViolation,
    ScheduledActivity,
    ScheduleDiff,
    ScheduleMetrics,
    ScheduleSolution,
    TaskChange,
    ValidationResult,
    day_to_date,
    day_to_iso_weekday,
    min_to_hhmm,
)


def merge_intervals(intervals: List[Tuple[int, int]]) -> List[Tuple[int, int]]:
    if not intervals:
        return []
    ordered = sorted(intervals)
    merged: List[Tuple[int, int]] = [ordered[0]]
    for start, end in ordered[1:]:
        prev_start, prev_end = merged[-1]
        if start <= prev_end:
            merged[-1] = (prev_start, max(prev_end, end))
        else:
            merged.append((start, end))
    return merged


def build_usable_resource_intervals(
    dataset: Dataset,
    releasable_references: Optional[Set[str]] = None,
) -> Dict[Tuple[str, int], List[Tuple[int, int]]]:
    allowed_refs = (
        set(dataset.initial_appointments.keys())
        if releasable_references is None
        else releasable_references
    )
    raw: Dict[Tuple[str, int], List[Tuple[int, int]]] = defaultdict(list)
    for slot in dataset.calendar_slots:
        if slot.status == "FREE" or (
            slot.status == "RESERVED" and slot.reference in allowed_refs
        ):
            raw[(slot.resource_id, slot.day)].append((slot.start_min, slot.end_min))
    return {key: merge_intervals(vals) for key, vals in raw.items()}


def patient_gap(
    dataset: Dataset,
    before_activity_id: str,
    before_building: str,
    after_building: str,
) -> int:
    rules = dataset.protocol.rules
    rest = rules.post_activity_rest_min.get(before_activity_id, 0)
    transfer = (
        rules.same_building_transfer_min
        if before_building == after_building
        else rules.diff_building_transfer_min
    )
    return max(rest, transfer)


def _precedes_with_gap(
    dataset: Dataset,
    before: ScheduledActivity,
    after: ScheduledActivity,
) -> bool:
    if after.day > before.day:
        return True
    if after.day < before.day:
        return False
    gap = patient_gap(dataset, before.activity_id, before.building, after.building)
    return after.start_min >= before.end_min + gap


def validate_schedule(
    dataset: Dataset,
    d0_by_participant: Dict[str, int],
    activities: List[ScheduledActivity],
    participant_ids: Optional[Iterable[str]] = None,
    report_delay_overrides: Optional[Dict[Tuple[str, str, str], Tuple[int, int]]] = None,
    completed_appointments: Optional[Dict[str, InitialAppointment]] = None,
    cancelled_appointment_ids: Optional[Set[str]] = None,
    forbidden_slots: Optional[Dict[str, List[Tuple[int, int, int]]]] = None,
    ignore_task_ids: Optional[Set[str]] = None,
) -> ValidationResult:
    violations: List[RuleViolation] = []
    rules = dataset.protocol.rules
    delay_overrides = report_delay_overrides or {}
    completed_map = completed_appointments or {}
    cancelled_ids = cancelled_appointment_ids or set()
    forbidden_map = forbidden_slots or {}
    ignored = ignore_task_ids or set()

    target_pids = (
        set(dataset.participants.keys())
        if participant_ids is None
        else set(participant_ids)
    )
    expected_tasks = [
        t
        for t in build_tasks(dataset)
        if t.participant_id in target_pids and t.task_id not in ignored
    ]
    expected_by_id = {t.task_id: t for t in expected_tasks}

    by_task: Dict[str, ScheduledActivity] = {}
    for sa in activities:
        if sa.participant_id not in target_pids or sa.task_id in ignored:
            continue
        if sa.task_id in by_task:
            violations.append(
                RuleViolation(
                    "R07",
                    f"Duplicate scheduled task {sa.task_id}",
                    participant_id=sa.participant_id,
                    task_id=sa.task_id,
                )
            )
            continue
        if sa.task_id not in expected_by_id:
            violations.append(
                RuleViolation(
                    "R06",
                    f"Unexpected or inactive task {sa.task_id} scheduled",
                    participant_id=sa.participant_id,
                    task_id=sa.task_id,
                )
            )
            continue
        by_task[sa.task_id] = sa

    for tid, task in expected_by_id.items():
        if tid not in by_task:
            violations.append(
                RuleViolation(
                    "R11",
                    f"Missing required task {tid}",
                    participant_id=task.participant_id,
                    task_id=tid,
                )
            )

    releasable_refs = {
        ap_id
        for ap_id, ap in dataset.initial_appointments.items()
        if ap.participant_id in target_pids
        or ap_id in cancelled_ids
        or ap.status == "CANCELLED"
    }
    usable_intervals = build_usable_resource_intervals(dataset, releasable_refs)

    resource_bookings: Dict[Tuple[str, int], List[Tuple[int, int, str]]] = defaultdict(
        list
    )
    patient_day_acts: Dict[Tuple[str, int], List[ScheduledActivity]] = defaultdict(list)
    by_participant_visit: Dict[Tuple[str, str], Dict[str, ScheduledActivity]] = (
        defaultdict(dict)
    )

    for pid in sorted(target_pids):
        participant = dataset.participants[pid]
        if pid not in d0_by_participant:
            violations.append(
                RuleViolation(
                    "R02",
                    f"Missing D0 anchor for participant {pid}",
                    participant_id=pid,
                )
            )
        else:
            d0 = d0_by_participant[pid]
            if not (participant.d0_min <= d0 <= participant.d0_max):
                violations.append(
                    RuleViolation(
                        "R02",
                        f"D0 {day_to_date(d0)} outside allowed range "
                        f"[{day_to_date(participant.d0_min)}, {day_to_date(participant.d0_max)}]",
                        participant_id=pid,
                    )
                )

    for tid, sa in by_task.items():
        task = expected_by_id[tid]
        participant = dataset.participants[sa.participant_id]
        visit = dataset.protocol.visits[sa.visit_id]

        by_participant_visit[(sa.participant_id, sa.visit_id)][sa.activity_id] = sa
        patient_day_acts[(sa.participant_id, sa.day)].append(sa)

        if sa.end_min - sa.start_min != task.duration_min:
            violations.append(
                RuleViolation(
                    "R07",
                    f"Duration mismatch for {tid}: got {sa.end_min - sa.start_min}, expected {task.duration_min}",
                    participant_id=sa.participant_id,
                    task_id=tid,
                )
            )

        if tid not in completed_map and (sa.day, sa.start_min) < (
            dataset.start_day,
            dataset.start_min,
        ):
            violations.append(
                RuleViolation(
                    "R02",
                    f"Task {tid} scheduled before start horizon {day_to_date(dataset.start_day)}",
                    participant_id=sa.participant_id,
                    task_id=tid,
                )
            )

        if sa.participant_id in d0_by_participant:
            d0 = d0_by_participant[sa.participant_id]
            if not (d0 + visit.day_min <= sa.day <= d0 + visit.day_max):
                violations.append(
                    RuleViolation(
                        "R02",
                        f"Task {tid} on {day_to_date(sa.day)} outside visit {sa.visit_id} window "
                        f"[{day_to_date(d0 + visit.day_min)}, {day_to_date(d0 + visit.day_max)}]",
                        participant_id=sa.participant_id,
                        task_id=tid,
                    )
                )
            if (
                sa.visit_id == rules.anchor_visit_id
                and sa.activity_id == rules.anchor_activity_id
                and sa.day != d0
            ):
                violations.append(
                    RuleViolation(
                        "R02",
                        f"Anchor task {tid} on {day_to_date(sa.day)} must match D0 {day_to_date(d0)}",
                        participant_id=sa.participant_id,
                        task_id=tid,
                    )
                )

        if len(set(sa.resource_ids)) != len(sa.resource_ids) or any(
            rid not in dataset.resources for rid in sa.resource_ids
        ):
            violations.append(
                RuleViolation(
                    "R07",
                    f"Invalid or duplicate resources {sa.resource_ids} for {tid}",
                    participant_id=sa.participant_id,
                    task_id=tid,
                )
            )
        else:
            assigned_groups = sorted(
                dataset.resources[rid].group_id for rid in sa.resource_ids
            )
            if assigned_groups != sorted(task.required_groups):
                violations.append(
                    RuleViolation(
                        "R07",
                        f"Resource groups {assigned_groups} do not match required {list(task.required_groups)} for {tid}",
                        participant_id=sa.participant_id,
                        task_id=tid,
                    )
                )

            block_end = sa.end_min + rules.resource_buffer_min
            for rid in sa.resource_ids:
                intervals = usable_intervals.get((rid, sa.day), [])
                if not any(
                    iv_start <= sa.start_min and block_end <= iv_end
                    for iv_start, iv_end in intervals
                ):
                    violations.append(
                        RuleViolation(
                            "R07",
                            f"Task {tid} [{min_to_hhmm(sa.start_min)}-{min_to_hhmm(block_end)}] "
                            f"does not fit in FREE slot for {rid} on {day_to_date(sa.day)}",
                            participant_id=sa.participant_id,
                            task_id=tid,
                            resource_id=rid,
                        )
                    )
                resource_bookings[(rid, sa.day)].append((sa.start_min, block_end, tid))

        wd = day_to_iso_weekday(sa.day)
        p_intervals = participant.availability.get(wd, [])
        if not any(
            av_start <= sa.start_min and sa.end_min <= av_end
            for av_start, av_end in p_intervals
        ):
            violations.append(
                RuleViolation(
                    "R09",
                    f"Task {tid} [{min_to_hhmm(sa.start_min)}-{min_to_hhmm(sa.end_min)}] "
                    f"outside participant availability on {day_to_date(sa.day)}",
                    participant_id=sa.participant_id,
                    task_id=tid,
                )
            )

        if tid in completed_map:
            locked = completed_map[tid]
            if (
                sa.day != locked.day
                or sa.start_min != locked.start_min
                or sa.end_min != locked.end_min
                or set(sa.resource_ids) != set(locked.resource_ids)
            ):
                violations.append(
                    RuleViolation(
                        "R10",
                        f"Completed appointment {locked.appointment_id} ({tid}) was modified",
                        participant_id=sa.participant_id,
                        task_id=tid,
                    )
                )

        for f_day, f_start, f_end in forbidden_map.get(tid, []):
            if sa.day == f_day and sa.start_min < f_end and f_start < sa.end_min:
                violations.append(
                    RuleViolation(
                        "R10",
                        f"Task {tid} rescheduled into cancelled/forbidden slot on {day_to_date(f_day)}",
                        participant_id=sa.participant_id,
                        task_id=tid,
                    )
                )

    for (rid, day), bookings in resource_bookings.items():
        ordered = sorted(bookings)
        for idx in range(len(ordered) - 1):
            s1, e1, tid1 = ordered[idx]
            s2, e2, tid2 = ordered[idx + 1]
            if s2 < e1:
                violations.append(
                    RuleViolation(
                        "R07",
                        f"Resource overlap on {rid} ({day_to_date(day)}): "
                        f"{tid1} [{min_to_hhmm(s1)}-{min_to_hhmm(e1)}] vs {tid2} [{min_to_hhmm(s2)}-{min_to_hhmm(e2)}]",
                        resource_id=rid,
                    )
                )

    for (pid, day), day_acts in patient_day_acts.items():
        participant = dataset.participants[pid]
        ordered = sorted(day_acts, key=lambda x: (x.start_min, x.end_min))
        total_active = sum(a.end_min - a.start_min for a in ordered)
        if total_active > participant.max_active_min_per_day:
            violations.append(
                RuleViolation(
                    "R08",
                    f"Participant {pid} has {total_active} active min on {day_to_date(day)} "
                    f"(max {participant.max_active_min_per_day})",
                    participant_id=pid,
                )
            )
        for idx in range(len(ordered) - 1):
            prev_act = ordered[idx]
            curr_act = ordered[idx + 1]
            req_gap = patient_gap(
                dataset, prev_act.activity_id, prev_act.building, curr_act.building
            )
            if curr_act.start_min < prev_act.end_min + req_gap:
                violations.append(
                    RuleViolation(
                        "R08",
                        f"Insufficient gap/overlap for {pid} on {day_to_date(day)}: "
                        f"{prev_act.task_id} ends {min_to_hhmm(prev_act.end_min)}, "
                        f"{curr_act.task_id} starts {min_to_hhmm(curr_act.start_min)} (need {req_gap}m)",
                        participant_id=pid,
                        task_id=curr_act.task_id,
                    )
                )

    for pid in sorted(target_pids):
        for vid, first_aid in rules.first_activity_in_visit.items():
            v_acts = by_participant_visit.get((pid, vid), {})
            if first_aid in v_acts:
                first_sa = v_acts[first_aid]
                for aid, other_sa in v_acts.items():
                    if aid != first_aid and not _precedes_with_gap(
                        dataset, first_sa, other_sa
                    ):
                        violations.append(
                            RuleViolation(
                                "R01",
                                f"{first_sa.task_id} must precede {other_sa.task_id}",
                                participant_id=pid,
                                task_id=other_sa.task_id,
                            )
                        )

        for vid, last_aid in rules.last_activity_in_visit.items():
            v_acts = by_participant_visit.get((pid, vid), {})
            if last_aid in v_acts:
                last_sa = v_acts[last_aid]
                for aid, other_sa in v_acts.items():
                    if aid != last_aid and not _precedes_with_gap(
                        dataset, other_sa, last_sa
                    ):
                        violations.append(
                            RuleViolation(
                                "R03",
                                f"{other_sa.task_id} must precede closing activity {last_sa.task_id}",
                                participant_id=pid,
                                task_id=last_sa.task_id,
                            )
                        )

        for prec in rules.precedences:
            v_acts = by_participant_visit.get((pid, prec.visit_id), {})
            if prec.before_activity in v_acts and prec.after_activity in v_acts:
                b_sa = v_acts[prec.before_activity]
                a_sa = v_acts[prec.after_activity]
                if not _precedes_with_gap(dataset, b_sa, a_sa):
                    rule_tag = "R04" if prec.visit_id == "S" else "R03"
                    violations.append(
                        RuleViolation(
                            rule_tag,
                            f"Precedence violated: {b_sa.task_id} must precede {a_sa.task_id}",
                            participant_id=pid,
                            task_id=a_sa.task_id,
                        )
                    )
                if prec.requires_report:
                    delay_days, ready_min = delay_overrides.get(
                        (pid, prec.visit_id, prec.before_activity),
                        rules.report_delays[prec.before_activity],
                    )
                    if (a_sa.day, a_sa.start_min) < (
                        b_sa.day + delay_days,
                        ready_min,
                    ):
                        rule_tag = "R04" if prec.visit_id == "S" else "R05"
                        violations.append(
                            RuleViolation(
                                rule_tag,
                                f"Report for {b_sa.task_id} ready {day_to_date(b_sa.day + delay_days)} "
                                f"{min_to_hhmm(ready_min)}, before {a_sa.task_id}",
                                participant_id=pid,
                                task_id=a_sa.task_id,
                            )
                        )

        for vid, aid1, aid2 in rules.different_day_pairs:
            v_acts = by_participant_visit.get((pid, vid), {})
            if aid1 in v_acts and aid2 in v_acts and v_acts[aid1].day == v_acts[aid2].day:
                violations.append(
                    RuleViolation(
                        "R06",
                        f"{v_acts[aid1].task_id} and {v_acts[aid2].task_id} must be on different days",
                        participant_id=pid,
                        task_id=v_acts[aid2].task_id,
                    )
                )

        last_closing_sa: Optional[ScheduledActivity] = None
        last_visit_id: Optional[str] = None
        for vid in dataset.protocol.visit_order:
            v_acts = by_participant_visit.get((pid, vid), {})
            if not v_acts:
                continue
            if last_closing_sa is not None:
                for next_sa in v_acts.values():
                    if not _precedes_with_gap(dataset, last_closing_sa, next_sa):
                        violations.append(
                            RuleViolation(
                                "R12",
                                f"Visit {vid} task {next_sa.task_id} starts before visit {last_visit_id} closes ({last_closing_sa.task_id})",
                                participant_id=pid,
                                task_id=next_sa.task_id,
                            )
                        )
            close_aid = rules.last_activity_in_visit.get(vid)
            if close_aid and close_aid in v_acts:
                last_closing_sa = v_acts[close_aid]
            else:
                last_closing_sa = max(v_acts.values(), key=lambda x: (x.day, x.end_min))
            last_visit_id = vid

    mandatory_tasks = [
        t
        for t in expected_tasks
        if dataset.protocol.soa[t.visit_id].get(t.activity_id) == "X"
    ]
    mandatory_in_window = 0
    for t in mandatory_tasks:
        sa = by_task.get(t.task_id)
        if sa and t.participant_id in d0_by_participant:
            d0 = d0_by_participant[t.participant_id]
            v = dataset.protocol.visits[t.visit_id]
            if d0 + v.day_min <= sa.day <= d0 + v.day_max:
                mandatory_in_window += 1

    total_wait = 0
    for day_acts in patient_day_acts.values():
        earliest = min(a.start_min for a in day_acts)
        latest = max(a.end_min for a in day_acts)
        active = sum(a.end_min - a.start_min for a in day_acts)
        total_wait += (latest - earliest) - active

    total_d0_dev = sum(
        abs(d0_by_participant[pid] - dataset.participants[pid].d0_preferred)
        for pid in target_pids
        if pid in d0_by_participant
    )

    moved_confirmed = 0
    for ap_id, ap in dataset.initial_appointments.items():
        if (
            ap_id in cancelled_ids
            or ap.status == "CANCELLED"
            or ap.participant_id not in target_pids
        ):
            continue
        tid = f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}"
        sa = by_task.get(tid)
        if (
            sa is None
            or sa.day != ap.day
            or sa.start_min != ap.start_min
            or set(sa.resource_ids) != set(ap.resource_ids)
        ):
            moved_confirmed += 1

    used_resources = tuple(
        sorted({rid for sa in by_task.values() for rid in sa.resource_ids})
    )
    metrics = ScheduleMetrics(
        total_mandatory_tasks=len(mandatory_tasks),
        mandatory_in_window=mandatory_in_window,
        total_visit_days=len(patient_day_acts),
        total_wait_and_transfer_min=total_wait,
        total_d0_deviation_days=total_d0_dev,
        moved_confirmed_appointments=moved_confirmed,
        affected_resources=used_resources,
    )

    return ValidationResult(
        is_valid=len(violations) == 0,
        violations=violations,
        metrics=metrics,
    )


def compare_schedules(
    base: ScheduleSolution,
    candidate: ScheduleSolution,
) -> ScheduleDiff:
    base_by_id = {sa.task_id: sa for sa in base.activities}
    cand_by_id = {sa.task_id: sa for sa in candidate.activities}

    changes: List[TaskChange] = []
    affected_pids: Set[str] = set()
    affected_rids: Set[str] = set()

    for tid in sorted(base_by_id.keys() & cand_by_id.keys()):
        old = base_by_id[tid]
        new = cand_by_id[tid]
        if (
            old.day != new.day
            or old.start_min != new.start_min
            or old.end_min != new.end_min
            or set(old.resource_ids) != set(new.resource_ids)
        ):
            changes.append(
                TaskChange(
                    task_id=tid,
                    participant_id=new.participant_id,
                    visit_id=new.visit_id,
                    activity_id=new.activity_id,
                    old_day=old.day,
                    old_start_min=old.start_min,
                    old_end_min=old.end_min,
                    old_resource_ids=old.resource_ids,
                    new_day=new.day,
                    new_start_min=new.start_min,
                    new_end_min=new.end_min,
                    new_resource_ids=new.resource_ids,
                )
            )
            affected_pids.add(new.participant_id)
            affected_rids.update(old.resource_ids)
            affected_rids.update(new.resource_ids)

    return ScheduleDiff(
        moved_count=len(changes),
        affected_participants=tuple(sorted(affected_pids)),
        affected_resources=tuple(sorted(affected_rids)),
        changes=tuple(changes),
    )



def compare_schedules(
    base: ScheduleSolution,
    candidate: ScheduleSolution,
) -> ScheduleDiff:
    base_by_id = {sa.task_id: sa for sa in base.activities}
    cand_by_id = {sa.task_id: sa for sa in candidate.activities}

    changes: List[TaskChange] = []
    affected_pids: Set[str] = set()
    affected_rids: Set[str] = set()

    for tid in sorted(base_by_id.keys() & cand_by_id.keys()):
        old = base_by_id[tid]
        new = cand_by_id[tid]
        if (
            old.day != new.day
            or old.start_min != new.start_min
            or old.end_min != new.end_min
            or set(old.resource_ids) != set(new.resource_ids)
        ):
            changes.append(
                TaskChange(
                    task_id=tid,
                    participant_id=new.participant_id,
                    visit_id=new.visit_id,
                    activity_id=new.activity_id,
                    old_day=old.day,
                    old_start_min=old.start_min,
                    old_end_min=old.end_min,
                    old_resource_ids=old.resource_ids,
                    new_day=new.day,
                    new_start_min=new.start_min,
                    new_end_min=new.end_min,
                    new_resource_ids=new.resource_ids,
                )
            )
            affected_pids.add(new.participant_id)
            affected_rids.update(old.resource_ids)
            affected_rids.update(new.resource_ids)

    return ScheduleDiff(
        moved_count=len(changes),
        affected_participants=tuple(sorted(affected_pids)),
        affected_resources=tuple(sorted(affected_rids)),
        changes=tuple(changes),
    )