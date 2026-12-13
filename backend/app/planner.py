import re
from collections import defaultdict
from copy import deepcopy
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

from app.schemas import (
    AppointmentInput,
    BlockInput,
    PlannedChange,
    ReplanOption,
    ReplanReason,
    ReplanRequest,
    ReplanResponse,
    RuleCheckOut,
    ValidateRequest,
    ValidateResponse,
    ViolationOut,
)
from engine.loader import activity_building, build_tasks, load_dataset
from engine.models import (
    Dataset,
    InitialAppointment,
    ScheduledActivity,
    ScheduleSolution,
    date_to_day,
    day_to_date,
    day_to_iso_weekday,
    hhmm_to_min,
    iso_datetime_to_day_min,
    min_to_hhmm,
)
from engine.scenarios import (
    _block_resource_window,
    apply_external_bookings,
    commit_schedule,
)
from engine.solver import solve_schedule
from engine.validator import validate_schedule

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "neuro_ruta_02"
HARD_RULES = tuple(f"R{i:02d}" for i in range(1, 13))
WHOLE_DAY = (0, 24 * 60)
EARLY_CUTOFF_MIN = 11 * 60  # 11:00


@lru_cache(maxsize=1)
def _cached_base_dataset() -> Dataset:
    return load_dataset(DATA_DIR)


def _task_id(pid: str, vid: str, aid: str) -> str:
    return f"{pid}:{vid}:{aid}"


def _format_iso(day: int, minutes: int) -> str:
    return f"{day_to_date(day)}T{min_to_hhmm(minutes)}"


def _to_scheduled_activity(ds: Dataset, item: AppointmentInput) -> ScheduledActivity:
    day, start_min = iso_datetime_to_day_min(item.start)
    end_day, end_min = iso_datetime_to_day_min(item.end)
    if end_day != day:
        end_min = start_min + (
            ds.protocol.activities[item.activity_id].duration_min
            if item.activity_id in ds.protocol.activities
            else 30
        )
    if item.activity_id in ds.protocol.activities:
        building = activity_building(ds, ds.protocol.activities[item.activity_id])
    elif item.resource_ids and item.resource_ids[0] in ds.resources:
        building = ds.resources[item.resource_ids[0]].building
    else:
        building = "A"

    raw_status = item.status.strip().lower()
    if raw_status in ("done", "completed", "in_progress"):
        st = "COMPLETED"
    elif raw_status == "proposed":
        st = "PROPOSED"
    else:
        st = "CONFIRMED"

    study_id = (
        ds.participants[item.participant_id].study_id
        if item.participant_id in ds.participants
        else "EXTERNAL"
    )
    return ScheduledActivity(
        task_id=_task_id(item.participant_id, item.visit_id, item.activity_id),
        participant_id=item.participant_id,
        study_id=study_id,
        visit_id=item.visit_id,
        activity_id=item.activity_id,
        day=day,
        start_min=start_min,
        end_min=end_min,
        resource_ids=tuple(item.resource_ids),
        building=building,
        status=st,
    )


def _apply_blocks(
    ds: Dataset,
    blocks: List[BlockInput],
    protected_activities: List[ScheduledActivity],
) -> None:
    buf = ds.protocol.rules.resource_buffer_min
    keep_by_rd: Dict[Tuple[str, int], List[Tuple[int, int]]] = defaultdict(list)
    for act in protected_activities:
        for rid in act.resource_ids:
            keep_by_rd[(rid, act.day)].append((act.start_min, act.end_min + buf))

    for idx, block in enumerate(blocks):
        if block.resource_id not in ds.resources:
            continue
        d_start, s_min = iso_datetime_to_day_min(block.start)
        d_end, e_min = iso_datetime_to_day_min(block.end)
        for day in range(d_start, d_end + 1):
            b_s = s_min if day == d_start else 0
            b_e = e_min if day == d_end else 1440
            if b_s >= b_e:
                continue

            pieces: List[Tuple[int, int]] = [(b_s, b_e)]
            for k_s, k_e in sorted(keep_by_rd.get((block.resource_id, day), [])):
                next_pieces: List[Tuple[int, int]] = []
                for p_s, p_e in pieces:
                    if k_e <= p_s or k_s >= p_e:
                        next_pieces.append((p_s, p_e))
                    else:
                        if p_s < k_s:
                            next_pieces.append((p_s, k_s))
                        if k_e < p_e:
                            next_pieces.append((k_e, p_e))
                pieces = next_pieces

            for p_s, p_e in pieces:
                if p_s < p_e:
                    _block_resource_window(
                        ds,
                        [block.resource_id],
                        day,
                        day,
                        p_s,
                        p_e,
                        f"BLK_{idx}",
                    )


def _prepare_world(
    now_iso: str,
    appointments: List[AppointmentInput],
    blocks: List[BlockInput],
    move_tids: Set[str],
    move_pids: Set[str],
    availability_override=None,
    protect_unmoved_from_blocks: bool = True,
):
    ds = deepcopy(_cached_base_dataset())
    now_day, now_min = iso_datetime_to_day_min(now_iso)

    if availability_override is not None and availability_override.participant_id in ds.participants:
        ov = availability_override
        f_min = hhmm_to_min(ov.from_time)
        t_min = hhmm_to_min(ov.to_time)
        ds.participants[ov.participant_id].availability = {
            wd: [(f_min, t_min)] for wd in ov.weekdays
        }

    expected_by_pid: Dict[str, Set[str]] = defaultdict(set)
    for t in build_tasks(ds):
        expected_by_pid[t.participant_id].add(t.task_id)

    known_pids = set(ds.participants.keys())
    live_inputs = [
        item for item in appointments if item.status.strip().lower() != "cancelled"
    ]

    known_by_pid: Dict[str, List[ScheduledActivity]] = defaultdict(list)
    external_acts: List[ScheduledActivity] = []
    for item in live_inputs:
        sa = _to_scheduled_activity(ds, item)
        if item.participant_id in known_pids:
            known_by_pid[item.participant_id].append(sa)
        else:
            external_acts.append(sa)

    active_pids: Set[str] = set()
    ignore_task_ids: Set[str] = set()
    active_acts: List[ScheduledActivity] = []

    for pid in sorted(known_pids):
        p_acts = known_by_pid.get(pid, [])
        present_tids = {a.task_id for a in p_acts}
        missing = expected_by_pid[pid] - present_tids

        if not p_acts:
            continue
        if missing and pid not in move_pids:
            external_acts.extend(p_acts)
            continue

        active_pids.add(pid)
        if missing:
            ignore_task_ids.update(missing)
        active_acts.extend(p_acts)

    d0_by_pid: Dict[str, int] = {}
    anchor_vid = ds.protocol.rules.anchor_visit_id
    anchor_aid = ds.protocol.rules.anchor_activity_id
    for pid in active_pids:
        anchor_tid = _task_id(pid, anchor_vid, anchor_aid)
        anchor_act = next((a for a in active_acts if a.task_id == anchor_tid), None)
        if anchor_act is not None:
            d0_by_pid[pid] = anchor_act.day
        else:
            d0_by_pid[pid] = ds.participants[pid].d0_preferred

    base_solution = ScheduleSolution(
        profile_name="web_state",
        status="FEASIBLE",
        solve_time_sec=0.0,
        d0_by_participant=d0_by_pid,
        activities=active_acts,
    )
    ds = commit_schedule(ds, base_solution)
    if external_acts:
        ds = apply_external_bookings(ds, external_acts, reference_prefix="WEB_EXT")

    protected = (
        [a for a in active_acts if a.task_id not in move_tids] + external_acts
        if protect_unmoved_from_blocks
        else []
    )
    _apply_blocks(ds, blocks, protected)
    ds.start_day = now_day
    ds.start_min = now_min

    return ds, active_pids, active_acts, d0_by_pid, ignore_task_ids, now_day, now_min


def _parse_structured_reasons(
    ds: Dataset,
    raw_reasons: List[str],
    fallback_pids: List[str],
) -> List[ReplanReason]:
    structured: List[ReplanReason] = []
    seen: Set[Tuple[Tuple[str, ...], Optional[str], Optional[str]]] = set()
    known_visits = set(ds.protocol.visits.keys())
    known_pids = set(ds.participants.keys())

    for text in raw_reasons:
        rules = sorted(set(re.findall(r"R\d{2}", text)))
        if not rules:
            rules = ["R11"]

        pids = [p for p in re.findall(r"\bP\d{3}\b", text) if p in known_pids]
        pid = pids[0] if len(pids) == 1 else (pids[0] if pids else None)

        vid_match = re.search(r"visita\s+([A-Za-z0-9_]+)", text, flags=re.IGNORECASE)
        vid = vid_match.group(1) if vid_match and vid_match.group(1) in known_visits else None

        key = (tuple(rules), pid, vid)
        if key not in seen:
            seen.add(key)
            structured.append(
                ReplanReason(rules=rules, participant_id=pid, visit_id=vid)
            )

    if not structured:
        structured.append(
            ReplanReason(
                rules=["R11"],
                participant_id=fallback_pids[0] if len(fallback_pids) == 1 else None,
                visit_id=None,
            )
        )
    return structured


def validate(request: ValidateRequest) -> ValidateResponse:
    ds, active_pids, active_acts, d0_by_pid, ignore_task_ids, now_day, now_min = (
        _prepare_world(
            now_iso=request.now,
            appointments=request.appointments,
            blocks=request.blocks,
            move_tids=set(),
            move_pids=set(),
            availability_override=request.availability,
            protect_unmoved_from_blocks=False,
        )
    )

    completed_map: Dict[str, InitialAppointment] = {}
    for ap in ds.initial_appointments.values():
        tid = _task_id(ap.participant_id, ap.visit_id, ap.activity_id)
        if ap.status == "COMPLETED" or (ap.day, ap.start_min) <= (now_day, now_min):
            completed_map[tid] = ap

    result = validate_schedule(
        dataset=ds,
        d0_by_participant=d0_by_pid,
        activities=active_acts,
        participant_ids=active_pids,
        completed_appointments=completed_map,
        ignore_task_ids=ignore_task_ids,
    )

    violations = [
        ViolationOut(
            rule=v.rule_id,
            participant_id=v.participant_id,
            resource_id=v.resource_id,
            task=v.task_id,
        )
        for v in result.violations
    ]
    return ValidateResponse(valid=result.is_valid, violations=violations)


def _forbid_today(
    forbidden: Dict[str, List[Tuple[int, int, int]]], tids: Set[str], today: int
) -> None:
    """Nadie recibe una cita nueva para el mismo día: no daría tiempo a avisarle."""
    for tid in tids:
        forbidden.setdefault(tid, []).append((today, *WHOLE_DAY))


def _build_preference_forbidden(
    ds: Dataset,
    target_tids: Set[str],
    d0_by_pid: Dict[str, int],
    avoid_days: List[str],
    weekdays: List[int],
    part: str,
    anchor_movable_pids: Set[str],
) -> Dict[str, List[Tuple[int, int, int]]]:
    avoid_set = {date_to_day(d) for d in avoid_days}
    allowed_wds = set(weekdays)
    forbidden: Dict[str, List[Tuple[int, int, int]]] = defaultdict(list)

    for tid in target_tids:
        pid, vid, _ = tid.split(":")
        if pid not in ds.participants or vid not in ds.protocol.visits:
            continue
        p = ds.participants[pid]
        v = ds.protocol.visits[vid]
        if pid in anchor_movable_pids:
            w_lo = max(ds.start_day, p.d0_min + v.day_min)
            w_hi = p.d0_max + v.day_max
        else:
            d0 = d0_by_pid[pid]
            w_lo = max(ds.start_day, d0 + v.day_min)
            w_hi = d0 + v.day_max

        for d in range(w_lo, w_hi + 1):
            if d in avoid_set:
                forbidden[tid].append((d, *WHOLE_DAY))
            elif allowed_wds and day_to_iso_weekday(d) not in allowed_wds:
                forbidden[tid].append((d, *WHOLE_DAY))
            elif part == "early":
                forbidden[tid].append((d, EARLY_CUTOFF_MIN, WHOLE_DAY[1]))
            elif part == "late":
                forbidden[tid].append((d, WHOLE_DAY[0], EARLY_CUTOFF_MIN))

    return forbidden


def _solve_diverse_options(
    ds: Dataset,
    move_pids: List[str],
    diversify_tids: Set[str],
    fixed_map: Dict[str, InitialAppointment],
    all_past_map: Dict[str, InitialAppointment],
    base_forbidden: Dict[str, List[Tuple[int, int, int]]],
    untouched_acts: List[ScheduledActivity],
    d0_by_pid: Dict[str, int],
    active_pids: Set[str],
    ignore_task_ids: Set[str],
    base_by_tid: Dict[str, ScheduledActivity],
    limit: int,
) -> Tuple[List[ReplanOption], List[str]]:
    options: List[ReplanOption] = []
    seen_signatures: Set[Tuple[Tuple[str, int, int, Tuple[str, ...]], ...]] = set()
    last_reasons: List[str] = []

    day_forbidden: Dict[str, List[Tuple[int, int, int]]] = {
        k: list(v) for k, v in base_forbidden.items()
    }
    slot_forbidden: Dict[str, List[Tuple[int, int, int]]] = {
        k: list(v) for k, v in base_forbidden.items()
    }
    use_slot_fallback = False
    audit_completed = {**all_past_map, **fixed_map}

    def _run_once(cur_forbidden: Dict[str, List[Tuple[int, int, int]]]):
        return solve_schedule(
            dataset=ds,
            profile_name="balanced",
            participant_ids=move_pids,
            completed_appointments=fixed_map,
            forbidden_slots=cur_forbidden,
            ignore_task_ids=ignore_task_ids,
            time_limit_sec=3.0,
        )

    for _ in range(limit * 2):
        if len(options) >= limit:
            break

        cur_f = slot_forbidden if use_slot_fallback else day_forbidden
        sol = _run_once(cur_f)

        if sol.status not in ("OPTIMAL", "FEASIBLE"):
            if not last_reasons and sol.infeasibility_reasons:
                last_reasons = list(sol.infeasibility_reasons)
            if not use_slot_fallback and len(options) > 0:
                use_slot_fallback = True
                continue
            break

        d0_full = dict(d0_by_pid)
        d0_full.update(sol.d0_by_participant)
        full_acts = sorted(
            untouched_acts + list(sol.activities),
            key=lambda a: (a.day, a.start_min, a.participant_id, a.task_id),
        )
        full_audit = validate_schedule(
            dataset=ds,
            d0_by_participant=d0_full,
            activities=full_acts,
            participant_ids=active_pids,
            completed_appointments=audit_completed,
            forbidden_slots=base_forbidden,
            ignore_task_ids=ignore_task_ids,
        )
        if not full_audit.is_valid:
            if not use_slot_fallback:
                use_slot_fallback = True
                continue
            break

        changed_acts: List[ScheduledActivity] = []
        for sa in sol.activities:
            orig = base_by_tid.get(sa.task_id)
            if (
                orig is None
                or orig.day != sa.day
                or orig.start_min != sa.start_min
                or orig.end_min != sa.end_min
                or set(orig.resource_ids) != set(sa.resource_ids)
            ):
                changed_acts.append(sa)

        sig = tuple(
            sorted(
                (sa.task_id, sa.day, sa.start_min, tuple(sorted(sa.resource_ids)))
                for sa in changed_acts
            )
        )
        if sig in seen_signatures:
            if not use_slot_fallback:
                use_slot_fallback = True
                continue
            break
        seen_signatures.add(sig)

        changes_out = [
            PlannedChange(
                participant_id=sa.participant_id,
                visit_id=sa.visit_id,
                activity_id=sa.activity_id,
                start=_format_iso(sa.day, sa.start_min),
                end=_format_iso(sa.day, sa.end_min),
                resource_ids=list(sa.resource_ids),
            )
            for sa in sorted(changed_acts, key=lambda a: (a.day, a.start_min, a.task_id))
        ]
        checks_out = [RuleCheckOut(rule=r, ok=True) for r in HARD_RULES]
        options.append(ReplanOption(changes=changes_out, checks=checks_out))

        for sa in sol.activities:
            if sa.task_id in diversify_tids:
                day_forbidden.setdefault(sa.task_id, []).append((sa.day, *WHOLE_DAY))
                slot_forbidden.setdefault(sa.task_id, []).append(
                    (sa.day, sa.start_min, sa.end_min)
                )

    return options, last_reasons


def replan(request: ReplanRequest) -> ReplanResponse:
    move_tids = {
        _task_id(m.participant_id, m.visit_id, m.activity_id) for m in request.move
    }
    move_pids_set = {m.participant_id for m in request.move}
    if not move_pids_set and request.availability is not None:
        move_pids_set.add(request.availability.participant_id)

    ds, active_pids, active_acts, d0_by_pid, ignore_task_ids, now_day, now_min = (
        _prepare_world(
            now_iso=request.now,
            appointments=request.appointments,
            blocks=request.blocks,
            move_tids=move_tids,
            move_pids=move_pids_set,
            availability_override=request.availability,
            protect_unmoved_from_blocks=True,
        )
    )

    move_pids = sorted(move_pids_set & active_pids)
    if not move_pids:
        return ReplanResponse(status="ok", options=[], reasons=[])

    ap_by_tid: Dict[str, InitialAppointment] = {
        _task_id(ap.participant_id, ap.visit_id, ap.activity_id): ap
        for ap in ds.initial_appointments.values()
    }
    base_by_tid: Dict[str, ScheduledActivity] = {a.task_id: a for a in active_acts}
    move_pids_filter = set(move_pids)

    if not move_tids and request.availability is not None:
        ov_pid = request.availability.participant_id
        move_tids = {
            a.task_id
            for a in active_acts
            if a.participant_id == ov_pid
            and a.status != "COMPLETED"
            and (a.day, a.start_min) > (now_day, now_min)
        }

    all_past_map: Dict[str, InitialAppointment] = {}
    locked_past: Dict[str, InitialAppointment] = {}
    strict_fixed: Dict[str, InitialAppointment] = {}
    for a in active_acts:
        ap = ap_by_tid[a.task_id]
        is_past = a.status == "COMPLETED" or (a.day, a.start_min) <= (now_day, now_min)
        if is_past:
            all_past_map[a.task_id] = ap
        if a.participant_id not in move_pids_filter:
            continue
        if is_past:
            locked_past[a.task_id] = ap
            strict_fixed[a.task_id] = ap
        elif a.task_id not in move_tids:
            strict_fixed[a.task_id] = ap

    strict_movable = {t for t in move_tids if t not in locked_past and t in base_by_tid}
    anchor_vid = ds.protocol.rules.anchor_visit_id
    anchor_aid = ds.protocol.rules.anchor_activity_id
    anchor_movable_strict = {
        pid for pid in move_pids if _task_id(pid, anchor_vid, anchor_aid) in strict_movable
    }

    base_forbidden = _build_preference_forbidden(
        ds=ds,
        target_tids=strict_movable,
        d0_by_pid=d0_by_pid,
        avoid_days=request.avoid_days,
        weekdays=request.weekdays,
        part=request.part,
        anchor_movable_pids=anchor_movable_strict,
    )
    _forbid_today(base_forbidden, strict_movable, now_day)
    untouched_acts = [a for a in active_acts if a.participant_id not in move_pids_filter]

    options, reasons = _solve_diverse_options(
        ds=ds,
        move_pids=move_pids,
        diversify_tids=strict_movable,
        fixed_map=strict_fixed,
        all_past_map=all_past_map,
        base_forbidden=base_forbidden,
        untouched_acts=untouched_acts,
        d0_by_pid=d0_by_pid,
        active_pids=active_pids,
        ignore_task_ids=ignore_task_ids,
        base_by_tid=base_by_tid,
        limit=request.limit,
    )

    # Lo que queda de hoy y no se ha pedido mover tampoco se toca al relajar.
    relaxed_fixed = dict(locked_past)
    for a in active_acts:
        if (
            a.participant_id in move_pids_filter
            and a.day == now_day
            and a.task_id not in strict_movable
        ):
            relaxed_fixed[a.task_id] = ap_by_tid[a.task_id]

    if not options and len(strict_fixed) > len(relaxed_fixed):
        relaxed_movable = {
            a.task_id
            for a in active_acts
            if a.participant_id in move_pids_filter and a.task_id not in relaxed_fixed
        }
        anchor_movable_relaxed = {
            pid
            for pid in move_pids
            if _task_id(pid, anchor_vid, anchor_aid) in relaxed_movable
        }
        relaxed_forbidden = _build_preference_forbidden(
            ds=ds,
            target_tids=strict_movable,
            d0_by_pid=d0_by_pid,
            avoid_days=request.avoid_days,
            weekdays=request.weekdays,
            part=request.part,
            anchor_movable_pids=anchor_movable_relaxed,
        )
        _forbid_today(relaxed_forbidden, relaxed_movable, now_day)
        options, relaxed_reasons = _solve_diverse_options(
            ds=ds,
            move_pids=move_pids,
            diversify_tids=strict_movable,
            fixed_map=relaxed_fixed,
            all_past_map=all_past_map,
            base_forbidden=relaxed_forbidden,
            untouched_acts=untouched_acts,
            d0_by_pid=d0_by_pid,
            active_pids=active_pids,
            ignore_task_ids=ignore_task_ids,
            base_by_tid=base_by_tid,
            limit=request.limit,
        )
        if relaxed_reasons:
            reasons = relaxed_reasons

    if options:
        return ReplanResponse(status="ok", options=options, reasons=[])

    return ReplanResponse(
        status="infeasible",
        options=[],
        reasons=_parse_structured_reasons(ds, reasons, move_pids),
    )
