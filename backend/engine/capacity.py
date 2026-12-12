from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Dict, Iterable, List, Optional, Set, Tuple

from engine.loader import build_tasks
from engine.models import (
    BASE_DATE,
    Dataset,
    ScheduleSolution,
    Task,
    day_to_date,
    day_to_iso_weekday,
)
from engine.validator import build_usable_resource_intervals


@dataclass(frozen=True)
class WeeklyCapacityPoint:
    group_id: str
    week_start_day: int
    week_start_date: str
    week_end_date: str
    block_min: int
    free_minutes: int
    available_slots: int
    expected_demand_slots: float
    scheduled_slots: int
    utilization_pct: float
    deficit_slots: float
    severity: str
    participants_in_window: Tuple[str, ...]


@dataclass(frozen=True)
class SaturationAlert:
    group_id: str
    severity: str
    period_start_date: str
    period_end_date: str
    available_slots: int
    required_slots: float
    deficit_slots: float
    message: str
    participants_at_risk: Tuple[str, ...] = ()


@dataclass
class CapacityReport:
    groups_analyzed: Tuple[str, ...]
    weekly_points: List[WeeklyCapacityPoint] = field(default_factory=list)
    alerts: List[SaturationAlert] = field(default_factory=list)

    @property
    def has_critical_alerts(self) -> bool:
        return any(a.severity == "CRITICAL" for a in self.alerts)


def _week_start_day(day_idx: int) -> int:
    d = date.fromordinal(BASE_DATE.toordinal() + day_idx)
    monday = d - timedelta(days=d.weekday())
    return (monday - BASE_DATE).days


def _group_block_size(dataset: Dataset, group_id: str) -> int:
    buf = dataset.protocol.rules.resource_buffer_min
    blocks = [
        act.duration_min + buf
        for act in dataset.protocol.activities.values()
        if group_id in act.required_groups
    ]
    return min(blocks) if blocks else (30 + buf)


def analyze_capacity(
    dataset: Dataset,
    groups: Optional[Iterable[str]] = None,
    participant_ids: Optional[Iterable[str]] = None,
    solution: Optional[ScheduleSolution] = None,
    warning_threshold_pct: float = 80.0,
    critical_threshold_pct: float = 100.0,
) -> CapacityReport:
    target_groups = (
        tuple(sorted(groups))
        if groups is not None
        else tuple(
            g for g in ("PET", "RM") if g in dataset.resources_by_group
        )
        or tuple(sorted(dataset.resources_by_group.keys()))
    )
    target_group_set = set(target_groups)

    target_pids = (
        set(dataset.participants.keys())
        if participant_ids is None
        else set(participant_ids)
    )
    tasks = [t for t in build_tasks(dataset) if t.participant_id in target_pids]

    releasable_refs = {
        ap_id
        for ap_id, ap in dataset.initial_appointments.items()
        if ap.participant_id in target_pids
    }
    usable_intervals = build_usable_resource_intervals(dataset, releasable_refs)

    block_by_group = {g: _group_block_size(dataset, g) for g in target_groups}

    supply_min_by_gw: Dict[Tuple[str, int], int] = defaultdict(int)
    supply_slots_by_gw: Dict[Tuple[str, int], int] = defaultdict(int)
    weeks_by_group: Dict[str, Set[int]] = defaultdict(set)

    for grp in target_groups:
        b_size = block_by_group[grp]
        for rid in dataset.resources_by_group.get(grp, []):
            for (slot_rid, day), ivs in usable_intervals.items():
                if slot_rid != rid or day < dataset.start_day:
                    continue
                ws = _week_start_day(day)
                weeks_by_group[grp].add(ws)
                for s, e in ivs:
                    supply_min_by_gw[(grp, ws)] += e - s
                    supply_slots_by_gw[(grp, ws)] += (e - s) // b_size

    demand_by_gw: Dict[Tuple[str, int], float] = defaultdict(float)
    pids_by_gw: Dict[Tuple[str, int], Set[str]] = defaultdict(set)
    tasks_by_group: Dict[str, List[Tuple[Task, int, int]]] = defaultdict(list)

    group_weekdays: Dict[str, Set[int]] = {}
    for grp in target_groups:
        wds: Set[int] = set()
        for rid in dataset.resources_by_group.get(grp, []):
            wds.update(dataset.resources[rid].weekdays_iso)
        group_weekdays[grp] = wds or {1, 2, 3, 4, 5}

    for task in tasks:
        p = dataset.participants[task.participant_id]
        v = dataset.protocol.visits[task.visit_id]
        w_lo = max(dataset.start_day, p.d0_preferred + v.day_min)
        w_hi = max(w_lo, p.d0_preferred + v.day_max)
        p_wds = set(p.availability.keys())

        for grp in task.required_groups:
            if grp not in target_group_set:
                continue
            tasks_by_group[grp].append((task, w_lo, w_hi))

            g_wds = group_weekdays[grp]
            week_day_counts: Dict[int, int] = defaultdict(int)
            for d in range(w_lo, w_hi + 1):
                if d in dataset.closures:
                    continue
                wd = day_to_iso_weekday(d)
                if wd in g_wds and (not p_wds or wd in p_wds):
                    week_day_counts[_week_start_day(d)] += 1

            if not week_day_counts:
                for d in range(w_lo, w_hi + 1):
                    if d in dataset.closures:
                        continue
                    wd = day_to_iso_weekday(d)
                    if wd in g_wds:
                        week_day_counts[_week_start_day(d)] += 1

            if not week_day_counts:
                cur_ws = _week_start_day(w_lo)
                end_ws = _week_start_day(w_hi)
                while cur_ws <= end_ws:
                    week_day_counts[cur_ws] = 1
                    cur_ws += 7

            total_days = sum(week_day_counts.values())
            for ws, cnt in week_day_counts.items():
                weeks_by_group[grp].add(ws)
                demand_by_gw[(grp, ws)] += cnt / total_days
                pids_by_gw[(grp, ws)].add(task.participant_id)

    scheduled_by_gw: Dict[Tuple[str, int], int] = defaultdict(int)
    if solution is not None:
        for sa in solution.activities:
            if sa.participant_id not in target_pids:
                continue
            ws = _week_start_day(sa.day)
            seen_groups: Set[str] = set()
            for rid in sa.resource_ids:
                grp = dataset.resources[rid].group_id
                if grp in target_group_set and grp not in seen_groups:
                    seen_groups.add(grp)
                    weeks_by_group[grp].add(ws)
                    scheduled_by_gw[(grp, ws)] += 1

    weekly_points: List[WeeklyCapacityPoint] = []
    alerts: List[SaturationAlert] = []

    for grp in target_groups:
        b_size = block_by_group[grp]
        grp_weeks = sorted(weeks_by_group.get(grp, set()))
        if not grp_weeks:
            continue

        active_weeks = [
            ws
            for ws in grp_weeks
            if demand_by_gw[(grp, ws)] > 0 or scheduled_by_gw[(grp, ws)] > 0
        ]
        if not active_weeks:
            continue

        min_ws, max_ws = active_weeks[0], active_weeks[-1]
        for ws in range(min_ws, max_ws + 1, 7):
            free_min = supply_min_by_gw[(grp, ws)]
            avail_slots = supply_slots_by_gw[(grp, ws)]
            exp_demand = round(demand_by_gw[(grp, ws)], 2)
            sched_slots = scheduled_by_gw[(grp, ws)]
            effective_demand = max(exp_demand, float(sched_slots))

            if effective_demand == 0:
                util_pct = 0.0
            elif avail_slots == 0:
                util_pct = 999.0
            else:
                util_pct = round((effective_demand / avail_slots) * 100.0, 1)

            deficit = round(max(0.0, effective_demand - avail_slots), 2)
            if deficit > 0 or util_pct >= critical_threshold_pct:
                severity = "CRITICAL"
            elif util_pct >= warning_threshold_pct:
                severity = "WARNING"
            else:
                severity = "OK"

            w_start_s = day_to_date(ws)
            w_end_s = day_to_date(ws + 6)
            point = WeeklyCapacityPoint(
                group_id=grp,
                week_start_day=ws,
                week_start_date=w_start_s,
                week_end_date=w_end_s,
                block_min=b_size,
                free_minutes=free_min,
                available_slots=avail_slots,
                expected_demand_slots=exp_demand,
                scheduled_slots=sched_slots,
                utilization_pct=util_pct,
                deficit_slots=deficit,
                severity=severity,
                participants_in_window=tuple(sorted(pids_by_gw[(grp, ws)])),
            )
            weekly_points.append(point)

            if severity in ("WARNING", "CRITICAL"):
                risk_pids = tuple(sorted(pids_by_gw[(grp, ws)]))
                alerts.append(
                    SaturationAlert(
                        group_id=grp,
                        severity=severity,
                        period_start_date=w_start_s,
                        period_end_date=w_end_s,
                        available_slots=avail_slots,
                        required_slots=effective_demand,
                        deficit_slots=deficit,
                        message=(
                            f"Saturación {severity} en {grp} ({w_start_s} a {w_end_s}): "
                            f"demanda {effective_demand:.1f} vs {avail_slots} franjas de {b_size} min "
                            f"(déficit {deficit:.1f})."
                        ),
                        participants_at_risk=risk_pids,
                    )
                )

        grp_task_windows = tasks_by_group.get(grp, [])
        if grp_task_windows:
            first_day = min(w_lo for _, w_lo, _ in grp_task_windows)
            last_day = max(w_hi for _, _, w_hi in grp_task_windows)
            total_req = float(len(grp_task_windows))
            total_avail = 0
            for rid in dataset.resources_by_group.get(grp, []):
                for (slot_rid, day), ivs in usable_intervals.items():
                    if slot_rid == rid and first_day <= day <= last_day:
                        total_avail += sum((e - s) // b_size for s, e in ivs)
            if total_req > total_avail:
                deficit = round(total_req - total_avail, 2)
                all_risk_pids = tuple(
                    sorted({t.participant_id for t, _, _ in grp_task_windows})
                )
                alerts.append(
                    SaturationAlert(
                        group_id=grp,
                        severity="CRITICAL",
                        period_start_date=day_to_date(first_day),
                        period_end_date=day_to_date(last_day),
                        available_slots=total_avail,
                        required_slots=total_req,
                        deficit_slots=deficit,
                        message=(
                            f"Déficit acumulado en {grp} ({day_to_date(first_day)} a {day_to_date(last_day)}): "
                            f"se requieren {int(total_req)} pruebas y solo hay {total_avail} franjas útiles "
                            f"(faltan {int(deficit)})."
                        ),
                        participants_at_risk=all_risk_pids,
                    )
                )

    return CapacityReport(
        groups_analyzed=target_groups,
        weekly_points=weekly_points,
        alerts=alerts,
    )