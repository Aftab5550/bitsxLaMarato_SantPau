import os
import time
from collections import defaultdict
from dataclasses import dataclass
from typing import Dict, Iterable, List, Optional, Set, Tuple

from ortools.sat.python import cp_model

from engine.loader import build_tasks
from engine.models import (
    Dataset,
    InitialAppointment,
    ScheduledActivity,
    ScheduleSolution,
    Task,
    day_to_date,
    day_to_iso_weekday,
)
from engine.validator import (
    build_usable_resource_intervals,
    merge_intervals,
    patient_gap,
    validate_schedule,
)


@dataclass(frozen=True)
class OptimizationProfile:
    name: str
    w_moved: int
    w_days: int
    w_wait: int
    w_d0_dev: int
    w_earliest: int


DEFAULT_PROFILES: Dict[str, OptimizationProfile] = {
    "balanced": OptimizationProfile(
        name="balanced",
        w_moved=50000,
        w_days=1000,
        w_wait=5,
        w_d0_dev=150,
        w_earliest=10,
    ),
    "earliest": OptimizationProfile(
        name="earliest",
        w_moved=50000,
        w_days=200,
        w_wait=2,
        w_d0_dev=2000,
        w_earliest=150,
    ),
    "minimal_disruption": OptimizationProfile(
        name="minimal_disruption",
        w_moved=500000,
        w_days=800,
        w_wait=10,
        w_d0_dev=100,
        w_earliest=5,
    ),
}


def _determine_tick_min(
    dataset: Dataset,
    target_pids: List[str],
    usable_intervals: Dict[Tuple[str, int], List[Tuple[int, int]]],
    delay_overrides: Dict[Tuple[str, str, str], Tuple[int, int]],
    completed_map: Dict[str, InitialAppointment],
    forbidden_map: Dict[str, List[Tuple[int, int, int]]],
) -> int:
    rules = dataset.protocol.rules
    values: List[int] = [
        dataset.start_min,
        rules.resource_buffer_min,
        rules.same_building_transfer_min,
        rules.diff_building_transfer_min,
    ]
    values.extend(rules.post_activity_rest_min.values())
    values.extend(r_min for _, r_min in rules.report_delays.values())
    values.extend(r_min for _, r_min in delay_overrides.values())
    values.extend(a.duration_min for a in dataset.protocol.activities.values())

    for pid in target_pids:
        for avs in dataset.participants[pid].availability.values():
            for s, e in avs:
                values.append(s)
                values.append(e)

    for ivs in usable_intervals.values():
        for s, e in ivs:
            values.append(s)
            values.append(e)

    for ap in dataset.initial_appointments.values():
        values.append(ap.start_min)
        values.append(ap.end_min)

    for ap in completed_map.values():
        values.append(ap.start_min)
        values.append(ap.end_min)

    for flist in forbidden_map.values():
        for _, s, e in flist:
            values.append(s)
            values.append(e)

    return 5 if all(v % 5 == 0 for v in values) else 1


def _subtract_closed_interval(
    intervals: List[Tuple[int, int]],
    ban_lo: int,
    ban_hi: int,
) -> List[Tuple[int, int]]:
    out: List[Tuple[int, int]] = []
    for lo, hi in intervals:
        if ban_hi < lo or ban_lo > hi:
            out.append((lo, hi))
        else:
            if lo < ban_lo:
                out.append((lo, ban_lo - 1))
            if ban_hi < hi:
                out.append((ban_hi + 1, hi))
    return out


def _subtract_half_open_interval(
    intervals: List[Tuple[int, int]],
    ban_s: int,
    ban_e: int,
) -> List[Tuple[int, int]]:
    out: List[Tuple[int, int]] = []
    for s, e in intervals:
        if ban_e <= s or ban_s >= e:
            out.append((s, e))
        else:
            if s < ban_s:
                out.append((s, ban_s))
            if ban_e < e:
                out.append((ban_e, e))
    return out


def _intersect_start_intervals(
    a_list: List[Tuple[int, int]],
    b_list: List[Tuple[int, int]],
) -> List[Tuple[int, int]]:
    out: List[Tuple[int, int]] = []
    for a_lo, a_hi in a_list:
        for b_lo, b_hi in b_list:
            lo = max(a_lo, b_lo)
            hi = min(a_hi, b_hi)
            if lo <= hi:
                out.append((lo, hi))
    return out


def _compute_resource_day_starts(
    dataset: Dataset,
    task: Task,
    rid: str,
    day: int,
    usable_intervals: Dict[Tuple[str, int], List[Tuple[int, int]]],
    forbidden_slots: Dict[str, List[Tuple[int, int, int]]],
) -> List[Tuple[int, int]]:
    participant = dataset.participants[task.participant_id]
    wd = day_to_iso_weekday(day)
    p_avails = participant.availability.get(wd, [])
    r_avails = usable_intervals.get((rid, day), [])
    if not p_avails or not r_avails:
        return []

    dur = task.duration_min
    buf = dataset.protocol.rules.resource_buffer_min
    raw: List[Tuple[int, int]] = []
    for p_s, p_e in p_avails:
        for r_s, r_e in r_avails:
            lo = max(p_s, r_s)
            if day == dataset.start_day:
                lo = max(lo, dataset.start_min)
            hi = min(p_e - dur, r_e - dur - buf)
            if lo <= hi:
                raw.append((lo, hi))

    if not raw:
        return []

    starts = sorted(raw)
    merged: List[Tuple[int, int]] = [starts[0]]
    for lo, hi in starts[1:]:
        p_lo, p_hi = merged[-1]
        if lo <= p_hi + 1:
            merged[-1] = (p_lo, max(p_hi, hi))
        else:
            merged.append((lo, hi))

    for f_day, f_s, f_e in forbidden_slots.get(task.task_id, []):
        if f_day == day:
            merged = _subtract_closed_interval(merged, f_s - dur + 1, f_e - 1)
            if not merged:
                return []
    return merged


def _precompute_task_domains(
    dataset: Dataset,
    tasks: List[Task],
    usable_intervals: Dict[Tuple[str, int], List[Tuple[int, int]]],
    completed_map: Dict[str, InitialAppointment],
    forbidden_map: Dict[str, List[Tuple[int, int, int]]],
):
    rules = dataset.protocol.rules
    valid_days: Dict[str, List[int]] = {}
    res_valid_days: Dict[Tuple[str, str], Set[int]] = {}
    eligible_res_by_group: Dict[Tuple[str, str], List[str]] = {}

    for task in tasks:
        tid = task.task_id
        participant = dataset.participants[task.participant_id]
        visit = dataset.protocol.visits[task.visit_id]

        if tid in completed_map:
            ap = completed_map[tid]
            valid_days[tid] = [ap.day]
            ap_res_by_group = {
                dataset.resources[rid].group_id: rid for rid in ap.resource_ids
            }
            for grp in task.required_groups:
                rid = ap_res_by_group[grp]
                eligible_res_by_group[(tid, grp)] = [rid]
                res_valid_days[(tid, rid)] = {ap.day}
            continue

        if (
            task.visit_id == rules.anchor_visit_id
            and task.activity_id == rules.anchor_activity_id
        ):
            d_lo = max(dataset.start_day, participant.d0_min)
            d_hi = participant.d0_max
        else:
            d_lo = max(dataset.start_day, participant.d0_min + visit.day_min)
            d_hi = participant.d0_max + visit.day_max

        day_candidates: List[int] = []
        per_res_days: Dict[str, Set[int]] = defaultdict(set)

        for d in range(d_lo, d_hi + 1):
            group_res_starts: List[Dict[str, List[Tuple[int, int]]]] = []
            possible = True
            for grp in task.required_groups:
                r_map: Dict[str, List[Tuple[int, int]]] = {}
                for rid in dataset.resources_by_group.get(grp, []):
                    st = _compute_resource_day_starts(
                        dataset, task, rid, d, usable_intervals, forbidden_map
                    )
                    if st:
                        r_map[rid] = st
                if not r_map:
                    possible = False
                    break
                group_res_starts.append(r_map)

            if not possible:
                continue

            compatible_rids: List[Set[str]] = [set() for _ in task.required_groups]

            def _walk_groups(
                idx: int,
                chosen: List[str],
                common: Optional[List[Tuple[int, int]]],
            ):
                if idx == len(group_res_starts):
                    if common:
                        for g_idx, c_rid in enumerate(chosen):
                            compatible_rids[g_idx].add(c_rid)
                    return
                for c_rid, c_st in group_res_starts[idx].items():
                    nxt = (
                        c_st
                        if common is None
                        else _intersect_start_intervals(common, c_st)
                    )
                    if nxt:
                        chosen.append(c_rid)
                        _walk_groups(idx + 1, chosen, nxt)
                        chosen.pop()

            _walk_groups(0, [], None)

            if all(len(g_set) > 0 for g_set in compatible_rids):
                day_candidates.append(d)
                for g_set in compatible_rids:
                    for rid in g_set:
                        per_res_days[rid].add(d)

        valid_days[tid] = day_candidates
        for grp in task.required_groups:
            rids = [
                rid
                for rid in dataset.resources_by_group.get(grp, [])
                if per_res_days.get(rid)
            ]
            eligible_res_by_group[(tid, grp)] = rids
            for rid in rids:
                res_valid_days[(tid, rid)] = per_res_days[rid]

    return valid_days, res_valid_days, eligible_res_by_group


def _build_visit_precedence_graph(
    dataset: Dataset,
    pid: str,
    vid: str,
    visit_tasks: Dict[str, Task],
    delay_overrides: Dict[Tuple[str, str, str], Tuple[int, int]],
):
    rules = dataset.protocol.rules
    direct_edges: Dict[Tuple[str, str], Optional[Tuple[int, int]]] = {}

    def _add_edge(b_aid: str, a_aid: str, report: Optional[Tuple[int, int]]):
        if b_aid == a_aid or b_aid not in visit_tasks or a_aid not in visit_tasks:
            return
        key = (b_aid, a_aid)
        prev = direct_edges.get(key)
        if prev is None:
            direct_edges[key] = report
        elif report is not None and (report[0], report[1]) > (prev[0], prev[1]):
            direct_edges[key] = report

    first_aid = rules.first_activity_in_visit.get(vid)
    if first_aid and first_aid in visit_tasks:
        for other_aid in visit_tasks:
            if other_aid != first_aid:
                _add_edge(first_aid, other_aid, None)

    last_aid = rules.last_activity_in_visit.get(vid)
    if last_aid and last_aid in visit_tasks:
        for other_aid in visit_tasks:
            if other_aid != last_aid:
                _add_edge(other_aid, last_aid, None)

    for prec in rules.precedences:
        if prec.visit_id != vid:
            continue
        rep = None
        if prec.requires_report:
            rep = delay_overrides.get(
                (pid, vid, prec.before_activity),
                rules.report_delays[prec.before_activity],
            )
        _add_edge(prec.before_activity, prec.after_activity, rep)

    adj: Dict[str, Set[str]] = defaultdict(set)
    for b_aid, a_aid in direct_edges:
        adj[b_aid].add(a_aid)

    reachable: Dict[str, Set[str]] = {}
    for start_aid in visit_tasks:
        seen: Set[str] = set()
        stack = list(adj.get(start_aid, ()))
        while stack:
            curr = stack.pop()
            if curr not in seen:
                seen.add(curr)
                stack.extend(adj.get(curr, ()))
        reachable[start_aid] = seen

    return direct_edges, reachable


def _build_obstacle_intervals(
    usable_free_ticks: List[Tuple[int, int]],
    lo_bound: int,
    hi_bound: int,
) -> List[Tuple[int, int]]:
    merged = merge_intervals(usable_free_ticks)
    obstacles: List[Tuple[int, int]] = []
    cur = lo_bound
    for fs, fe in merged:
        if fe <= lo_bound or fs >= hi_bound:
            continue
        cfs = max(fs, lo_bound)
        cfe = min(fe, hi_bound)
        if cfs > cur:
            obstacles.append((cur, cfs))
        cur = max(cur, cfe)
    if cur < hi_bound:
        obstacles.append((cur, hi_bound))
    return obstacles


def _structural_diagnostics(
    dataset: Dataset,
    target_pids: List[str],
    tasks: List[Task],
    valid_days: Dict[str, List[int]],
    completed_map: Optional[Dict[str, InitialAppointment]] = None,
) -> List[str]:
    reasons: List[str] = []
    rules = dataset.protocol.rules
    done_map = completed_map or {}

    empty_by_group: Dict[Tuple[str, str, Tuple[str, ...]], List[str]] = defaultdict(list)
    for task in tasks:
        if not valid_days[task.task_id]:
            empty_by_group[(task.visit_id, task.activity_id, task.required_groups)].append(
                task.participant_id
            )

    for (vid, aid, groups), pids in sorted(empty_by_group.items()):
        act = dataset.protocol.activities[aid]
        block_min = act.duration_min + rules.resource_buffer_min
        grp_str = "+".join(groups)
        pids_str = ", ".join(sorted(set(pids)))
        reasons.append(
            f"Sin franjas FREE compatibles ({block_min} min en {grp_str}) para {aid} ({act.name}) "
            f"en visita {vid} para: {pids_str} (R07/R09/R11)."
        )

    tasks_by_pv: Dict[Tuple[str, str], List[Task]] = defaultdict(list)
    for task in tasks:
        if task.task_id not in done_map:
            tasks_by_pv[(task.participant_id, task.visit_id)].append(task)

    for pid in target_pids:
        participant = dataset.participants[pid]
        anchor_tid = f"{pid}:{rules.anchor_visit_id}:{rules.anchor_activity_id}"
        if anchor_tid in valid_days:
            d0_candidates = valid_days[anchor_tid]
        else:
            d0_candidates = list(range(participant.d0_min, participant.d0_max + 1))

        if not d0_candidates:
            reasons.append(
                f"Participante {pid}: ningún día D0 viable en [{day_to_date(participant.d0_min)}.."
                f"{day_to_date(participant.d0_max)}] para {rules.anchor_visit_id}.{rules.anchor_activity_id} (R02/R09)."
            )
            continue

        for vid in dataset.protocol.visit_order:
            v_tasks = tasks_by_pv.get((pid, vid), [])
            if not v_tasks:
                continue
            visit = dataset.protocol.visits[vid]
            req_min = sum(t.duration_min for t in v_tasks)

            best_cap = -1
            best_d0 = d0_candidates[0]
            best_days = 0
            any_d0_fits = False

            for d0 in d0_candidates:
                w_lo = max(dataset.start_day, d0 + visit.day_min)
                w_hi = d0 + visit.day_max
                cap = 0
                open_days = 0
                for d in range(w_lo, w_hi + 1):
                    if d in dataset.closures:
                        continue
                    wd = day_to_iso_weekday(d)
                    avails = participant.availability.get(wd, [])
                    if avails:
                        avail_total = sum(e - s for s, e in avails)
                        day_cap = min(participant.max_active_min_per_day, avail_total)
                        if day_cap > 0:
                            cap += day_cap
                            open_days += 1
                if cap >= req_min:
                    any_d0_fits = True
                    break
                if cap > best_cap:
                    best_cap = cap
                    best_d0 = d0
                    best_days = open_days

            if not any_d0_fits:
                w_lo = max(dataset.start_day, best_d0 + visit.day_min)
                w_hi = best_d0 + visit.day_max
                reasons.append(
                    f"Participante {pid}: visita {vid} ({visit.name}) requiere {req_min} min activos, "
                    f"pero incluso con D0={day_to_date(best_d0)} la ventana [{day_to_date(w_lo)}..{day_to_date(w_hi)}] "
                    f"solo ofrece {best_cap} min en {best_days} día(s) disponible(s) (R02/R08/R09/R11)."
                )

    return reasons


def _build_macro_model(
    dataset: Dataset,
    target_pids: List[str],
    tasks: List[Task],
    usable_intervals: Dict[Tuple[str, int], List[Tuple[int, int]]],
    valid_days: Dict[str, List[int]],
    tasks_by_pv: Dict[Tuple[str, str], Dict[str, Task]],
    visit_edges_cache: Dict[Tuple[str, str], Tuple[Dict[Tuple[str, str], Optional[Tuple[int, int]]], Dict[str, Set[str]]]],
    profile: OptimizationProfile,
    completed_map: Dict[str, InitialAppointment],
    cancelled_ids: Set[str],
    use_assumptions: bool = False,
):
    model = cp_model.CpModel()
    rules = dataset.protocol.rules
    buf = rules.resource_buffer_min

    active_p: Dict[str, cp_model.IntVar] = {}
    if use_assumptions:
        for pid in target_pids:
            active_p[pid] = model.NewBoolVar(f"include_{pid}")

    d0_vars: Dict[str, cp_model.IntVar] = {}
    for pid in target_pids:
        participant = dataset.participants[pid]
        d0_vars[pid] = model.NewIntVar(
            participant.d0_min, participant.d0_max, f"d0_{pid}"
        )

    day_vars: Dict[str, cp_model.IntVar] = {}
    x_vars: Dict[Tuple[str, int], cp_model.IntVar] = {}
    tasks_by_pd: Dict[Tuple[str, int], List[Task]] = defaultdict(list)
    tasks_by_gd: Dict[Tuple[str, int], List[Task]] = defaultdict(list)

    for task in tasks:
        tid = task.task_id
        pid = task.participant_id
        vid = task.visit_id
        days = valid_days[tid]
        cond = [active_p[pid]] if use_assumptions else []

        day_vars[tid] = model.NewIntVarFromDomain(
            cp_model.Domain.FromValues(days), f"day_{tid}"
        )

        x_list = []
        for d in days:
            xb = model.NewBoolVar(f"x_{tid}_{d}")
            x_vars[(tid, d)] = xb
            x_list.append(xb)
            tasks_by_pd[(pid, d)].append(task)
            for grp in task.required_groups:
                tasks_by_gd[(grp, d)].append(task)

        if use_assumptions:
            model.Add(sum(x_list) == active_p[pid])
            model.Add(
                day_vars[tid] == sum(d * x_vars[(tid, d)] for d in days)
            ).OnlyEnforceIf(active_p[pid])
        else:
            model.AddExactlyOne(x_list)
            model.Add(day_vars[tid] == sum(d * x_vars[(tid, d)] for d in days))

        visit = dataset.protocol.visits[vid]
        c_lo = model.Add(day_vars[tid] >= d0_vars[pid] + visit.day_min)
        c_hi = model.Add(day_vars[tid] <= d0_vars[pid] + visit.day_max)
        if cond:
            c_lo.OnlyEnforceIf(cond)
            c_hi.OnlyEnforceIf(cond)

        if vid == rules.anchor_visit_id and task.activity_id == rules.anchor_activity_id:
            c_anc = model.Add(day_vars[tid] == d0_vars[pid])
            if cond:
                c_anc.OnlyEnforceIf(cond)

        if tid in completed_map:
            c_c = model.Add(day_vars[tid] == completed_map[tid].day)
            if cond:
                c_c.OnlyEnforceIf(cond)

    for pid in target_pids:
        cond = [active_p[pid]] if use_assumptions else []

        for vid in dataset.protocol.visit_order:
            v_map = tasks_by_pv.get((pid, vid), {})
            if not v_map:
                continue
            direct_edges, _ = visit_edges_cache[(pid, vid)]
            for (b_aid, a_aid), rep in direct_edges.items():
                bt = v_map[b_aid]
                at = v_map[a_aid]
                offset = rep[0] if rep is not None else 0
                c_p = model.Add(day_vars[at.task_id] >= day_vars[bt.task_id] + offset)
                if cond:
                    c_p.OnlyEnforceIf(cond)

        for vid, aid1, aid2 in rules.different_day_pairs:
            v_map = tasks_by_pv.get((pid, vid), {})
            if aid1 in v_map and aid2 in v_map:
                c_dd = model.Add(
                    day_vars[v_map[aid1].task_id] != day_vars[v_map[aid2].task_id]
                )
                if cond:
                    c_dd.OnlyEnforceIf(cond)

        prev_v_tasks: List[Task] = []
        for vid in dataset.protocol.visit_order:
            v_map = tasks_by_pv.get((pid, vid), {})
            if not v_map:
                continue
            if prev_v_tasks:
                for pt in prev_v_tasks:
                    for nt in v_map.values():
                        c_vo = model.Add(day_vars[nt.task_id] >= day_vars[pt.task_id])
                        if cond:
                            c_vo.OnlyEnforceIf(cond)
            close_aid = rules.last_activity_in_visit.get(vid)
            if close_aid and close_aid in v_map:
                prev_v_tasks = [v_map[close_aid]]
            else:
                prev_v_tasks = list(v_map.values())

    visit_day_vars: List[cp_model.IntVar] = []
    for (pid, d), pd_tasks in tasks_by_pd.items():
        participant = dataset.participants[pid]
        wd = day_to_iso_weekday(d)
        avails = participant.availability.get(wd, [])
        avail_min = sum(e - s for s, e in avails) if avails else participant.max_active_min_per_day
        day_cap = min(participant.max_active_min_per_day, avail_min)
        if any(t.task_id in completed_map for t in pd_tasks):
            day_cap = participant.max_active_min_per_day

        active_expr = sum(t.duration_min * x_vars[(t.task_id, d)] for t in pd_tasks)
        if use_assumptions:
            model.Add(active_expr <= day_cap)
        else:
            v_pd = model.NewBoolVar(f"vis_{pid}_{d}")
            for t in pd_tasks:
                model.Add(v_pd >= x_vars[(t.task_id, d)])
            model.Add(active_expr <= day_cap * v_pd)
            visit_day_vars.append(v_pd)

    for (grp, d), gd_tasks in tasks_by_gd.items():
        if len(gd_tasks) <= 1:
            continue
        grp_ivs = [
            iv
            for rid in dataset.resources_by_group.get(grp, [])
            for iv in usable_intervals.get((rid, d), [])
        ]
        total_free_min = sum(u - l for l, u in grp_ivs)
        model.Add(
            sum((t.duration_min + buf) * x_vars[(t.task_id, d)] for t in gd_tasks)
            <= total_free_min
        )
        block_sizes = sorted({t.duration_min + buf for t in gd_tasks}, reverse=True)
        for b_size in block_sizes:
            heavy = [t for t in gd_tasks if t.duration_min + buf >= b_size]
            max_slots = sum((u - l) // b_size for l, u in grp_ivs)
            if len(heavy) > max_slots:
                model.Add(sum(x_vars[(t.task_id, d)] for t in heavy) <= max_slots)

    if use_assumptions:
        model.AddAssumptions([active_p[pid] for pid in target_pids])
    else:
        moved_terms: List[cp_model.LinearExpr] = []
        for ap_id, ap in dataset.initial_appointments.items():
            if (
                ap_id in cancelled_ids
                or ap.status == "CANCELLED"
                or ap.participant_id not in target_pids
            ):
                continue
            tid = f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}"
            if tid in completed_map or tid not in day_vars:
                continue
            if (tid, ap.day) in x_vars:
                moved_terms.append(1 - x_vars[(tid, ap.day)])
            else:
                moved_terms.append(1)

        d0_dev_vars: List[cp_model.IntVar] = []
        earliest_terms: List[cp_model.IntVar] = []
        for pid in target_pids:
            participant = dataset.participants[pid]
            max_dev = max(
                abs(participant.d0_max - participant.d0_preferred),
                abs(participant.d0_min - participant.d0_preferred),
            )
            dev = model.NewIntVar(0, max_dev, f"d0dev_{pid}")
            model.AddAbsEquality(dev, d0_vars[pid] - participant.d0_preferred)
            d0_dev_vars.append(dev)
            earliest_terms.append(d0_vars[pid] - participant.d0_min)

        obj_terms = []
        if moved_terms and profile.w_moved:
            obj_terms.append(profile.w_moved * sum(moved_terms))
        if visit_day_vars and profile.w_days:
            obj_terms.append(profile.w_days * sum(visit_day_vars))
        if d0_dev_vars and profile.w_d0_dev:
            obj_terms.append(profile.w_d0_dev * sum(d0_dev_vars))
        if earliest_terms and profile.w_earliest:
            obj_terms.append(profile.w_earliest * sum(earliest_terms))
        if obj_terms:
            model.Minimize(sum(obj_terms))

    return model, active_p, d0_vars, day_vars, x_vars


def _solve_micro_day(
    dataset: Dataset,
    day: int,
    day_tasks: List[Task],
    day_assign: Dict[str, int],
    tasks_by_pv: Dict[Tuple[str, str], Dict[str, Task]],
    visit_edges_cache: Dict[Tuple[str, str], Tuple[Dict[Tuple[str, str], Optional[Tuple[int, int]]], Dict[str, Set[str]]]],
    usable_intervals: Dict[Tuple[str, int], List[Tuple[int, int]]],
    res_valid_days: Dict[Tuple[str, str], Set[int]],
    eligible_res_by_group: Dict[Tuple[str, str], List[str]],
    profile: OptimizationProfile,
    completed_map: Dict[str, InitialAppointment],
    confirmed_by_tid: Dict[str, InitialAppointment],
    forbidden_map: Dict[str, List[Tuple[int, int, int]]],
    tick: int,
    use_assumptions: bool = False,
):
    rules = dataset.protocol.rules
    buf_t = rules.resource_buffer_min // tick
    t_day = 1440 // tick

    model = cp_model.CpModel()
    inc_t: Dict[str, cp_model.IntVar] = {}
    if use_assumptions:
        for t in day_tasks:
            inc_t[t.task_id] = model.NewBoolVar(f"inc_{t.task_id}")

    s_d: Dict[str, cp_model.IntVar] = {}
    y_d: Dict[Tuple[str, str], cp_model.IntVar] = {}
    res_ivs: Dict[str, List[cp_model.IntervalVar]] = defaultdict(list)
    max_block_by_res: Dict[str, int] = defaultdict(int)
    rids_by_tg: Dict[Tuple[str, str], List[str]] = {}
    cross_day_deps: Dict[str, List[Tuple[str, int]]] = defaultdict(list)

    for t in day_tasks:
        tid = t.task_id
        participant = dataset.participants[t.participant_id]
        dur_t = t.duration_min // tick
        block_t = dur_t + buf_t

        if tid in completed_map:
            st_t = completed_map[tid].start_min // tick
            s_d[tid] = model.NewIntVar(st_t, st_t, f"s_{tid}")
        else:
            wd = day_to_iso_weekday(day)
            p_starts: List[Tuple[int, int]] = []
            for p_s, p_e in participant.availability.get(wd, []):
                lo = p_s // tick
                if day == dataset.start_day:
                    lo = max(lo, dataset.start_min // tick)
                hi = (p_e - t.duration_min) // tick
                if lo <= hi:
                    p_starts.append((lo, hi))
            for f_day, f_s, f_e in forbidden_map.get(tid, []):
                if f_day == day:
                    p_starts = _subtract_closed_interval(
                        p_starts, (f_s // tick) - dur_t + 1, (f_e // tick) - 1
                    )
            if not p_starts:
                return cp_model.INFEASIBLE, {}, {}, [(tid, day)]
            s_d[tid] = model.NewIntVarFromDomain(
                cp_model.Domain.FromIntervals(p_starts), f"s_{tid}"
            )

        for grp in t.required_groups:
            rids = [
                rid
                for rid in eligible_res_by_group[(tid, grp)]
                if day in res_valid_days[(tid, rid)]
            ]
            if not rids:
                return cp_model.INFEASIBLE, {}, {}, [(tid, day)]
            rids_by_tg[(tid, grp)] = rids
            y_list = []
            for rid in rids:
                yb = model.NewBoolVar(f"y_{tid}_{rid}")
                y_d[(tid, rid)] = yb
                y_list.append(yb)
                iv = model.NewOptionalFixedSizeIntervalVar(
                    s_d[tid], block_t, yb, f"iv_{tid}_{rid}"
                )
                res_ivs[rid].append(iv)
                if block_t > max_block_by_res[rid]:
                    max_block_by_res[rid] = block_t
            if use_assumptions:
                model.Add(sum(y_list) == inc_t[tid])
            else:
                model.AddExactlyOne(y_list)

        if tid in completed_map:
            for rid in completed_map[tid].resource_ids:
                c_r = model.Add(y_d[(tid, rid)] == 1)
                if use_assumptions:
                    c_r.OnlyEnforceIf(inc_t[tid])

    for rid, ivs in res_ivs.items():
        free_t = [
            (u_s // tick, u_e // tick)
            for u_s, u_e in usable_intervals.get((rid, day), [])
        ]
        obs = _build_obstacle_intervals(free_t, 0, t_day + max_block_by_res[rid])
        all_ivs = list(ivs)
        for idx, (o_s, o_e) in enumerate(obs):
            all_ivs.append(model.NewFixedSizeIntervalVar(o_s, o_e - o_s, f"o_{rid}_{idx}"))
        model.AddNoOverlap(all_ivs)

    by_p: Dict[str, List[Task]] = defaultdict(list)
    for t in day_tasks:
        by_p[t.participant_id].append(t)

    wait_terms: List[cp_model.LinearExpr] = []
    moved_terms: List[cp_model.LinearExpr] = []

    for pid, p_day_tasks in by_p.items():
        by_v: Dict[str, Dict[str, Task]] = defaultdict(dict)
        for t in p_day_tasks:
            by_v[t.visit_id][t.activity_id] = t

        for vid, v_day_map in by_v.items():
            direct_edges, reachable = visit_edges_cache[(pid, vid)]
            full_v_map = tasks_by_pv[(pid, vid)]
            for (b_aid, a_aid), rep in direct_edges.items():
                if a_aid not in v_day_map:
                    continue
                bt = full_v_map[b_aid]
                at = v_day_map[a_aid]
                if b_aid in v_day_map:
                    gap_t = (
                        patient_gap(dataset, bt.activity_id, bt.building, at.building)
                        // tick
                    )
                    c_p = model.Add(
                        s_d[at.task_id] >= s_d[bt.task_id] + (bt.duration_min // tick) + gap_t
                    )
                    if use_assumptions:
                        c_p.OnlyEnforceIf([inc_t[bt.task_id], inc_t[at.task_id]])
                elif rep is not None:
                    d_extra, r_min = rep
                    if day_assign[bt.task_id] + d_extra == day:
                        c_r = model.Add(s_d[at.task_id] >= r_min // tick)
                        if use_assumptions:
                            c_r.OnlyEnforceIf(inc_t[at.task_id])
                        cross_day_deps[at.task_id].append(
                            (bt.task_id, day_assign[bt.task_id])
                        )

            aids = sorted(v_day_map.keys())
            for i in range(len(aids)):
                for j in range(i + 1, len(aids)):
                    a1, a2 = aids[i], aids[j]
                    if a2 in reachable[a1] or a1 in reachable[a2]:
                        continue
                    t1, t2 = v_day_map[a1], v_day_map[a2]
                    z = model.NewBoolVar(f"o_{pid}_{vid}_{a1}_{a2}")
                    g12 = patient_gap(dataset, t1.activity_id, t1.building, t2.building) // tick
                    g21 = patient_gap(dataset, t2.activity_id, t2.building, t1.building) // tick
                    cond_pair = (
                        [inc_t[t1.task_id], inc_t[t2.task_id]] if use_assumptions else []
                    )
                    model.Add(
                        s_d[t2.task_id] >= s_d[t1.task_id] + (t1.duration_min // tick) + g12
                    ).OnlyEnforceIf(cond_pair + [z])
                    model.Add(
                        s_d[t1.task_id] >= s_d[t2.task_id] + (t2.duration_min // tick) + g21
                    ).OnlyEnforceIf(cond_pair + [z.Not()])

        vids_ordered = [v for v in dataset.protocol.visit_order if v in by_v]
        for idx in range(len(vids_ordered) - 1):
            v_prev = vids_ordered[idx]
            v_next = vids_ordered[idx + 1]
            for pt in by_v[v_prev].values():
                for nt in by_v[v_next].values():
                    gap_t = (
                        patient_gap(dataset, pt.activity_id, pt.building, nt.building)
                        // tick
                    )
                    c_vo = model.Add(
                        s_d[nt.task_id] >= s_d[pt.task_id] + (pt.duration_min // tick) + gap_t
                    )
                    if use_assumptions:
                        c_vo.OnlyEnforceIf([inc_t[pt.task_id], inc_t[nt.task_id]])

        if not use_assumptions and len(p_day_tasks) >= 2 and profile.w_wait > 0:
            first_v = model.NewIntVar(0, t_day, f"first_{pid}")
            last_v = model.NewIntVar(0, t_day, f"last_{pid}")
            for t in p_day_tasks:
                model.Add(first_v <= s_d[t.task_id])
                model.Add(last_v >= s_d[t.task_id] + (t.duration_min // tick))
            active_t = sum(t.duration_min // tick for t in p_day_tasks)
            wait_terms.append(last_v - first_v - active_t)

        if not use_assumptions:
            for t in p_day_tasks:
                tid = t.task_id
                if tid in completed_map or tid not in confirmed_by_tid:
                    continue
                ap = confirmed_by_tid[tid]
                if ap.day != day:
                    continue
                if all((tid, rid) in y_d for rid in ap.resource_ids):
                    kept = model.NewBoolVar(f"kept_{ap.appointment_id}")
                    model.Add(s_d[tid] == ap.start_min // tick).OnlyEnforceIf(kept)
                    for rid in ap.resource_ids:
                        model.Add(y_d[(tid, rid)] == 1).OnlyEnforceIf(kept)
                    moved_terms.append(1 - kept)

    if use_assumptions:
        model.AddAssumptions([inc_t[t.task_id] for t in day_tasks])
    else:
        obj = []
        if moved_terms and profile.w_moved:
            obj.append(profile.w_moved * sum(moved_terms))
        if wait_terms:
            obj.append(profile.w_wait * tick * sum(wait_terms))
        if obj:
            model.Minimize(sum(obj))

    day_solver = cp_model.CpSolver()
    day_solver.parameters.max_time_in_seconds = 1.0
    day_solver.parameters.num_search_workers = 1
    day_solver.parameters.random_seed = 42
    st = day_solver.Solve(model)

    if use_assumptions:
        if st == cp_model.INFEASIBLE:
            idx_to_tid = {var.Index(): tid for tid, var in inc_t.items()}
            core_tids = [
                idx_to_tid[idx]
                for idx in day_solver.SufficientAssumptionsForInfeasibility()
                if idx in idx_to_tid
            ]
            if core_tids:
                pairs: Set[Tuple[str, int]] = {(tid, day) for tid in core_tids}
                for tid in core_tids:
                    for dep in cross_day_deps.get(tid, []):
                        pairs.add(dep)
                return st, {}, {}, sorted(pairs)
        fallback = {(t.task_id, day) for t in day_tasks}
        for t in day_tasks:
            for dep in cross_day_deps.get(t.task_id, []):
                fallback.add(dep)
        return st, {}, {}, sorted(fallback)

    if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        s_out = {t.task_id: day_solver.Value(s_d[t.task_id]) * tick for t in day_tasks}
        res_out = {
            t.task_id: tuple(
                rid
                for grp in t.required_groups
                for rid in rids_by_tg[(t.task_id, grp)]
                if day_solver.Value(y_d[(t.task_id, rid)]) == 1
            )
            for t in day_tasks
        }
        return st, s_out, res_out, []

    return st, {}, {}, []


def _solve_benders_loop(
    dataset: Dataset,
    target_pids: List[str],
    tasks: List[Task],
    usable_intervals: Dict[Tuple[str, int], List[Tuple[int, int]]],
    valid_days: Dict[str, List[int]],
    res_valid_days: Dict[Tuple[str, str], Set[int]],
    eligible_res_by_group: Dict[Tuple[str, str], List[str]],
    tasks_by_pv: Dict[Tuple[str, str], Dict[str, Task]],
    visit_edges_cache: Dict[Tuple[str, str], Tuple[Dict[Tuple[str, str], Optional[Tuple[int, int]]], Dict[str, Set[str]]]],
    profile: OptimizationProfile,
    completed_map: Dict[str, InitialAppointment],
    cancelled_ids: Set[str],
    forbidden_map: Dict[str, List[Tuple[int, int, int]]],
    tick: int,
    time_limit_sec: float,
    per_iter_limit_sec: float = 2.0,
    debug: bool = False,
):
    deadline = time.perf_counter() + time_limit_sec
    macro_model, _, d0_vars, day_vars, x_vars = _build_macro_model(
        dataset=dataset,
        target_pids=target_pids,
        tasks=tasks,
        usable_intervals=usable_intervals,
        valid_days=valid_days,
        tasks_by_pv=tasks_by_pv,
        visit_edges_cache=visit_edges_cache,
        profile=profile,
        completed_map=completed_map,
        cancelled_ids=cancelled_ids,
        use_assumptions=False,
    )

    confirmed_by_tid = {
        f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}": ap
        for ap_id, ap in dataset.initial_appointments.items()
        if ap_id not in cancelled_ids and ap.status != "CANCELLED"
    }

    added_cuts: Set[Tuple[Tuple[str, int], ...]] = set()
    max_iters = 40

    for it in range(1, max_iters + 1):
        rem = deadline - time.perf_counter()
        if rem <= 0.08:
            return "UNKNOWN", {}, {}, {}, {}

        macro_solver = cp_model.CpSolver()
        iter_budget = min(rem, per_iter_limit_sec)
        macro_solver.parameters.max_time_in_seconds = iter_budget
        macro_solver.parameters.num_search_workers = min(8, os.cpu_count() or 4)
        macro_solver.parameters.random_seed = 42

        t_m = time.perf_counter()
        m_status = macro_solver.Solve(macro_model)
        if debug:
            obj_val = (
                macro_solver.ObjectiveValue()
                if m_status in (cp_model.OPTIMAL, cp_model.FEASIBLE)
                else None
            )
            print(
                f"  [benders it={it} pids={len(target_pids)}] macro={macro_solver.StatusName(m_status)} "
                f"t={time.perf_counter()-t_m:.3f}s obj={obj_val}"
            )

        if m_status == cp_model.INFEASIBLE:
            return "INFEASIBLE", {}, {}, {}, {}
        if m_status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return macro_solver.StatusName(m_status), {}, {}, {}, {}

        d0_out = {pid: macro_solver.Value(d0_vars[pid]) for pid in target_pids}
        day_assign = {t.task_id: macro_solver.Value(day_vars[t.task_id]) for t in tasks}

        tasks_by_day: Dict[int, List[Task]] = defaultdict(list)
        for t in tasks:
            tasks_by_day[day_assign[t.task_id]].append(t)

        s_assign: Dict[str, int] = {}
        res_assign: Dict[str, Tuple[str, ...]] = {}
        infeasible_days: List[Tuple[int, List[Task]]] = []

        for d, day_tasks in sorted(tasks_by_day.items()):
            st, s_d_out, res_d_out, _ = _solve_micro_day(
                dataset=dataset,
                day=d,
                day_tasks=day_tasks,
                day_assign=day_assign,
                tasks_by_pv=tasks_by_pv,
                visit_edges_cache=visit_edges_cache,
                usable_intervals=usable_intervals,
                res_valid_days=res_valid_days,
                eligible_res_by_group=eligible_res_by_group,
                profile=profile,
                completed_map=completed_map,
                confirmed_by_tid=confirmed_by_tid,
                forbidden_map=forbidden_map,
                tick=tick,
                use_assumptions=False,
            )
            if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                s_assign.update(s_d_out)
                res_assign.update(res_d_out)
            else:
                infeasible_days.append((d, day_tasks))

        if not infeasible_days:
            status_name = (
                "OPTIMAL" if m_status == cp_model.OPTIMAL and not added_cuts else "FEASIBLE"
            )
            return status_name, d0_out, day_assign, s_assign, res_assign

        if debug:
            print(f"    infeasible micro days: {[day_to_date(d) for d, _ in infeasible_days]}")

        new_cut_added = False
        for d, day_tasks in infeasible_days:
            _, _, _, cut_pairs = _solve_micro_day(
                dataset=dataset,
                day=d,
                day_tasks=day_tasks,
                day_assign=day_assign,
                tasks_by_pv=tasks_by_pv,
                visit_edges_cache=visit_edges_cache,
                usable_intervals=usable_intervals,
                res_valid_days=res_valid_days,
                eligible_res_by_group=eligible_res_by_group,
                profile=profile,
                completed_map=completed_map,
                confirmed_by_tid=confirmed_by_tid,
                forbidden_map=forbidden_map,
                tick=tick,
                use_assumptions=True,
            )
            valid_cut = tuple(p for p in cut_pairs if p in x_vars)
            if valid_cut and valid_cut not in added_cuts:
                added_cuts.add(valid_cut)
                macro_model.Add(sum(x_vars[p] for p in valid_cut) <= len(valid_cut) - 1)
                new_cut_added = True

        if not new_cut_added:
            return "UNKNOWN", {}, {}, {}, {}

    return "UNKNOWN", {}, {}, {}, {}


def _order_participants_for_sequential(
    dataset: Dataset,
    target_pids: List[str],
    completed_map: Dict[str, InitialAppointment],
    cancelled_ids: Set[str],
) -> List[str]:
    has_ap: Set[str] = {
        ap.participant_id
        for ap_id, ap in dataset.initial_appointments.items()
        if ap_id not in cancelled_ids and ap.status != "CANCELLED"
    }
    has_ap.update(ap.participant_id for ap in completed_map.values())

    def _key(pid: str):
        p = dataset.participants[pid]
        has_tau = 1 if (p.accepts_tau and p.eligible_tau) else 0
        pet_days = sum(1 for wd in (3, 5) if wd in p.availability)
        return (
            0 if pid in has_ap else 1,
            p.d0_preferred,
            -has_tau,
            pet_days,
            p.max_active_min_per_day,
            pid,
        )

    return sorted(target_pids, key=_key)


def _solve_sequential_exact(
    dataset: Dataset,
    target_pids: List[str],
    tasks: List[Task],
    base_usable_intervals: Dict[Tuple[str, int], List[Tuple[int, int]]],
    tasks_by_pv: Dict[Tuple[str, str], Dict[str, Task]],
    visit_edges_cache: Dict[Tuple[str, str], Tuple[Dict[Tuple[str, str], Optional[Tuple[int, int]]], Dict[str, Set[str]]]],
    profile: OptimizationProfile,
    completed_map: Dict[str, InitialAppointment],
    cancelled_ids: Set[str],
    forbidden_map: Dict[str, List[Tuple[int, int, int]]],
    tick: int,
    time_limit_sec: float,
    debug: bool = False,
):
    deadline = time.perf_counter() + time_limit_sec
    buf = dataset.protocol.rules.resource_buffer_min
    base_order = _order_participants_for_sequential(
        dataset, target_pids, completed_map, cancelled_ids
    )
    has_ap_pids: Set[str] = {
        ap.participant_id
        for ap_id, ap in dataset.initial_appointments.items()
        if ap_id not in cancelled_ids and ap.status != "CANCELLED"
    }
    has_ap_pids.update(ap.participant_id for ap in completed_map.values())

    tasks_by_p: Dict[str, List[Task]] = defaultdict(list)
    for t in tasks:
        tasks_by_p[t.participant_id].append(t)

    ordered_pids = list(base_order)
    tried_orders: Set[Tuple[str, ...]] = set()

    for _attempt in range(3):
        order_key = tuple(ordered_pids)
        if order_key in tried_orders:
            break
        tried_orders.add(order_key)

        cur_usable: Dict[Tuple[str, int], List[Tuple[int, int]]] = {
            k: list(v) for k, v in base_usable_intervals.items()
        }

        d0_all: Dict[str, int] = {}
        day_all: Dict[str, int] = {}
        s_all: Dict[str, int] = {}
        res_all: Dict[str, Tuple[str, ...]] = {}
        failed_pid: Optional[str] = None

        for idx, pid in enumerate(ordered_pids):
            rem = deadline - time.perf_counter()
            if rem <= 0.15:
                return "UNKNOWN", {}, {}, {}, {}

            p_tasks = tasks_by_p[pid]
            p_usable = {k: list(v) for k, v in cur_usable.items()}
            for ap in completed_map.values():
                if ap.participant_id != pid:
                    for rid in ap.resource_ids:
                        p_usable[(rid, ap.day)] = _subtract_half_open_interval(
                            p_usable.get((rid, ap.day), []),
                            ap.start_min,
                            ap.end_min + buf,
                        )

            p_valid_days, p_res_valid_days, p_eligible = _precompute_task_domains(
                dataset, p_tasks, p_usable, completed_map, forbidden_map
            )
            if any(len(p_valid_days[t.task_id]) == 0 for t in p_tasks):
                if debug:
                    print(f"  [seq {pid}] empty domain after prior bookings")
                failed_pid = pid
                break

            remaining_count = len(ordered_pids) - idx
            p_budget = max(0.8, min(rem, rem / max(1, remaining_count) * 2.0))
            st_name, d0_p, day_p, s_p, res_p = _solve_benders_loop(
                dataset=dataset,
                target_pids=[pid],
                tasks=p_tasks,
                usable_intervals=p_usable,
                valid_days=p_valid_days,
                res_valid_days=p_res_valid_days,
                eligible_res_by_group=p_eligible,
                tasks_by_pv=tasks_by_pv,
                visit_edges_cache=visit_edges_cache,
                profile=profile,
                completed_map=completed_map,
                cancelled_ids=cancelled_ids,
                forbidden_map=forbidden_map,
                tick=tick,
                time_limit_sec=p_budget,
                per_iter_limit_sec=min(1.0, p_budget),
                debug=debug,
            )
            if st_name not in ("OPTIMAL", "FEASIBLE"):
                if debug:
                    print(f"  [seq {pid}] failed with {st_name}")
                failed_pid = pid
                break

            d0_all.update(d0_p)
            day_all.update(day_p)
            s_all.update(s_p)
            res_all.update(res_p)

            for t in p_tasks:
                d = day_p[t.task_id]
                s = s_p[t.task_id]
                e_block = s + t.duration_min + buf
                for rid in res_p[t.task_id]:
                    cur_usable[(rid, d)] = _subtract_half_open_interval(
                        cur_usable.get((rid, d), []), s, e_block
                    )

        if failed_pid is None:
            return "FEASIBLE", d0_all, day_all, s_all, res_all

        if failed_pid in has_ap_pids:
            ordered_pids = [failed_pid] + [p for p in ordered_pids if p != failed_pid]
        else:
            ap_front = [p for p in ordered_pids if p in has_ap_pids]
            rest = [p for p in ordered_pids if p not in has_ap_pids and p != failed_pid]
            ordered_pids = ap_front + [failed_pid] + rest

    return "FAILED_SEQ", {}, {}, {}, {}


def diagnose_infeasibility(
    dataset: Dataset,
    target_pids: List[str],
    tasks: List[Task],
    usable_intervals: Dict[Tuple[str, int], List[Tuple[int, int]]],
    valid_days: Dict[str, List[int]],
    res_valid_days: Dict[Tuple[str, str], Set[int]],
    eligible_res_by_group: Dict[Tuple[str, str], List[str]],
    tasks_by_pv: Dict[Tuple[str, str], Dict[str, Task]],
    visit_edges_cache: Dict[Tuple[str, str], Tuple[Dict[Tuple[str, str], Optional[Tuple[int, int]]], Dict[str, Set[str]]]],
    completed_map: Dict[str, InitialAppointment],
    cancelled_ids: Set[str],
    forbidden_map: Dict[str, List[Tuple[int, int, int]]],
    tick: int,
) -> List[str]:
    reasons = _structural_diagnostics(
        dataset, target_pids, tasks, valid_days, completed_map=completed_map
    )
    if reasons:
        return reasons

    individually_infeasible: List[str] = []
    if len(target_pids) > 1:
        for pid in target_pids:
            p_tasks = [t for t in tasks if t.participant_id == pid]
            p_status, *_ = _solve_benders_loop(
                dataset=dataset,
                target_pids=[pid],
                tasks=p_tasks,
                usable_intervals=usable_intervals,
                valid_days=valid_days,
                res_valid_days=res_valid_days,
                eligible_res_by_group=eligible_res_by_group,
                tasks_by_pv=tasks_by_pv,
                visit_edges_cache=visit_edges_cache,
                profile=DEFAULT_PROFILES["balanced"],
                completed_map=completed_map,
                cancelled_ids=cancelled_ids,
                forbidden_map=forbidden_map,
                tick=tick,
                time_limit_sec=2.0,
                per_iter_limit_sec=0.8,
            )
            if p_status == "INFEASIBLE":
                individually_infeasible.append(pid)

    if individually_infeasible:
        for pid in individually_infeasible:
            reasons.append(
                f"Participante {pid}: agenda individual inviable bajo las restricciones duras "
                f"R01–R12 y la disponibilidad actual de recursos/participante."
            )
        return reasons

    if len(target_pids) > 1:
        macro_model, active_p, *_ = _build_macro_model(
            dataset=dataset,
            target_pids=target_pids,
            tasks=tasks,
            usable_intervals=usable_intervals,
            valid_days=valid_days,
            tasks_by_pv=tasks_by_pv,
            visit_edges_cache=visit_edges_cache,
            profile=DEFAULT_PROFILES["balanced"],
            completed_map=completed_map,
            cancelled_ids=cancelled_ids,
            use_assumptions=True,
        )
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = 5.0
        solver.parameters.num_search_workers = 1
        status = solver.Solve(macro_model)
        if status == cp_model.INFEASIBLE:
            idx_to_pid = {var.Index(): pid for pid, var in active_p.items()}
            core_pids = sorted(
                idx_to_pid[idx]
                for idx in solver.SufficientAssumptionsForInfeasibility()
                if idx in idx_to_pid
            )
            if core_pids:
                reasons.append(
                    f"Conflicto de capacidad compartida entre participantes {', '.join(core_pids)}: "
                    f"cada participante es factible por separado, pero compiten por los mismos recursos hospitalarios (R07/R11)."
                )
                return reasons

    reasons.append(
        "No existe ninguna agenda válida que cumpla simultáneamente R01–R12 dentro del horizonte y capacidad actuales (R11)."
    )
    return reasons


def solve_schedule(
    dataset: Dataset,
    profile_name: str = "balanced",
    participant_ids: Optional[Iterable[str]] = None,
    report_delay_overrides: Optional[Dict[Tuple[str, str, str], Tuple[int, int]]] = None,
    completed_appointments: Optional[Dict[str, InitialAppointment]] = None,
    cancelled_appointment_ids: Optional[Set[str]] = None,
    forbidden_slots: Optional[Dict[str, List[Tuple[int, int, int]]]] = None,
    ignore_task_ids: Optional[Set[str]] = None,
    time_limit_sec: float = 15.0,
    debug: bool = False,
) -> ScheduleSolution:
    t0 = time.perf_counter()
    profile = DEFAULT_PROFILES[profile_name]
    delay_overrides = report_delay_overrides or {}
    completed_map = completed_appointments or {}
    cancelled_ids = cancelled_appointment_ids or set()
    forbidden_map = forbidden_slots or {}
    ignored = ignore_task_ids or set()

    target_pids = (
        sorted(dataset.participants.keys())
        if participant_ids is None
        else sorted(set(participant_ids))
    )
    target_set = set(target_pids)
    tasks = [
        t
        for t in build_tasks(dataset)
        if t.participant_id in target_set and t.task_id not in ignored
    ]

    releasable_refs = {
        ap_id
        for ap_id, ap in dataset.initial_appointments.items()
        if ap.participant_id in target_set
        or ap_id in cancelled_ids
        or ap.status == "CANCELLED"
    }
    usable_intervals = build_usable_resource_intervals(dataset, releasable_refs)
    tick = _determine_tick_min(
        dataset,
        target_pids,
        usable_intervals,
        delay_overrides,
        completed_map,
        forbidden_map,
    )

    valid_days, res_valid_days, eligible_res_by_group = _precompute_task_domains(
        dataset, tasks, usable_intervals, completed_map, forbidden_map
    )

    tasks_by_pv: Dict[Tuple[str, str], Dict[str, Task]] = defaultdict(dict)
    for t in tasks:
        tasks_by_pv[(t.participant_id, t.visit_id)][t.activity_id] = t

    visit_edges_cache = {
        (pid, vid): _build_visit_precedence_graph(
            dataset, pid, vid, v_map, delay_overrides
        )
        for (pid, vid), v_map in tasks_by_pv.items()
    }

    structural_issues = _structural_diagnostics(
        dataset, target_pids, tasks, valid_days, completed_map=completed_map
    )
    if structural_issues or any(len(valid_days[t.task_id]) == 0 for t in tasks):
        reasons = structural_issues or diagnose_infeasibility(
            dataset,
            target_pids,
            tasks,
            usable_intervals,
            valid_days,
            res_valid_days,
            eligible_res_by_group,
            tasks_by_pv,
            visit_edges_cache,
            completed_map,
            cancelled_ids,
            forbidden_map,
            tick,
        )
        return ScheduleSolution(
            profile_name=profile.name,
            status="INFEASIBLE",
            solve_time_sec=round(time.perf_counter() - t0, 3),
            infeasibility_reasons=reasons,
        )

    status_name = "UNKNOWN"
    d0_out: Dict[str, int] = {}
    day_assign: Dict[str, int] = {}
    s_assign: Dict[str, int] = {}
    res_assign: Dict[str, Tuple[str, ...]] = {}

    if len(target_pids) > 1:
        seq_budget = time_limit_sec * 0.65
        status_name, d0_out, day_assign, s_assign, res_assign = _solve_sequential_exact(
            dataset=dataset,
            target_pids=target_pids,
            tasks=tasks,
            base_usable_intervals=usable_intervals,
            tasks_by_pv=tasks_by_pv,
            visit_edges_cache=visit_edges_cache,
            profile=profile,
            completed_map=completed_map,
            cancelled_ids=cancelled_ids,
            forbidden_map=forbidden_map,
            tick=tick,
            time_limit_sec=seq_budget,
            debug=debug,
        )

    if status_name not in ("OPTIMAL", "FEASIBLE"):
        rem_time = max(2.0, time_limit_sec - (time.perf_counter() - t0))
        status_name, d0_out, day_assign, s_assign, res_assign = _solve_benders_loop(
            dataset=dataset,
            target_pids=target_pids,
            tasks=tasks,
            usable_intervals=usable_intervals,
            valid_days=valid_days,
            res_valid_days=res_valid_days,
            eligible_res_by_group=eligible_res_by_group,
            tasks_by_pv=tasks_by_pv,
            visit_edges_cache=visit_edges_cache,
            profile=profile,
            completed_map=completed_map,
            cancelled_ids=cancelled_ids,
            forbidden_map=forbidden_map,
            tick=tick,
            time_limit_sec=rem_time,
            per_iter_limit_sec=min(2.5, rem_time * 0.4),
            debug=debug,
        )

    elapsed = round(time.perf_counter() - t0, 3)

    if status_name == "INFEASIBLE":
        reasons = diagnose_infeasibility(
            dataset,
            target_pids,
            tasks,
            usable_intervals,
            valid_days,
            res_valid_days,
            eligible_res_by_group,
            tasks_by_pv,
            visit_edges_cache,
            completed_map,
            cancelled_ids,
            forbidden_map,
            tick,
        )
        return ScheduleSolution(
            profile_name=profile.name,
            status="INFEASIBLE",
            solve_time_sec=round(time.perf_counter() - t0, 3),
            infeasibility_reasons=reasons,
        )

    if status_name not in ("OPTIMAL", "FEASIBLE"):
        return ScheduleSolution(
            profile_name=profile.name,
            status=status_name,
            solve_time_sec=elapsed,
            infeasibility_reasons=[
                f"El solver terminó con estado {status_name} tras {elapsed}s."
            ],
        )

    activities_out: List[ScheduledActivity] = []
    confirmed_by_tid = {
        f"{ap.participant_id}:{ap.visit_id}:{ap.activity_id}": ap
        for ap_id, ap in dataset.initial_appointments.items()
        if ap_id not in cancelled_ids and ap.status != "CANCELLED"
    }

    for task in tasks:
        tid = task.task_id
        d_val = day_assign[tid]
        s_val = s_assign[tid]
        chosen_rids = res_assign[tid]
        if tid in completed_map:
            st_label = "COMPLETED"
        elif (
            tid in confirmed_by_tid
            and d_val == confirmed_by_tid[tid].day
            and s_val == confirmed_by_tid[tid].start_min
            and set(chosen_rids) == set(confirmed_by_tid[tid].resource_ids)
        ):
            st_label = "CONFIRMED"
        else:
            st_label = "PROPOSED"

        activities_out.append(
            ScheduledActivity(
                task_id=tid,
                participant_id=task.participant_id,
                study_id=task.study_id,
                visit_id=task.visit_id,
                activity_id=task.activity_id,
                day=d_val,
                start_min=s_val,
                end_min=s_val + task.duration_min,
                resource_ids=chosen_rids,
                building=task.building,
                status=st_label,
            )
        )

    activities_out.sort(key=lambda a: (a.day, a.start_min, a.participant_id, a.task_id))

    audit = validate_schedule(
        dataset=dataset,
        d0_by_participant=d0_out,
        activities=activities_out,
        participant_ids=target_pids,
        report_delay_overrides=delay_overrides,
        completed_appointments=completed_map,
        cancelled_appointment_ids=cancelled_ids,
        forbidden_slots=forbidden_map,
        ignore_task_ids=ignored,
    )
    if not audit.is_valid:
        details = "; ".join(f"[{v.rule_id}] {v.message}" for v in audit.violations[:5])
        raise RuntimeError(f"Solver produced invalid schedule: {details}")

    return ScheduleSolution(
        profile_name=profile.name,
        status=status_name,
        solve_time_sec=elapsed,
        d0_by_participant=d0_out,
        activities=activities_out,
        metrics=audit.metrics,
    )


def solve_alternatives(
    dataset: Dataset,
    profiles: Optional[Iterable[str]] = None,
    participant_ids: Optional[Iterable[str]] = None,
    report_delay_overrides: Optional[Dict[Tuple[str, str, str], Tuple[int, int]]] = None,
    completed_appointments: Optional[Dict[str, InitialAppointment]] = None,
    cancelled_appointment_ids: Optional[Set[str]] = None,
    forbidden_slots: Optional[Dict[str, List[Tuple[int, int, int]]]] = None,
    ignore_task_ids: Optional[Set[str]] = None,
    time_limit_sec: float = 10.0,
    debug: bool = False,
) -> List[ScheduleSolution]:
    selected = list(profiles) if profiles is not None else list(DEFAULT_PROFILES.keys())
    results: List[ScheduleSolution] = []
    for name in selected:
        sol = solve_schedule(
            dataset=dataset,
            profile_name=name,
            participant_ids=participant_ids,
            report_delay_overrides=report_delay_overrides,
            completed_appointments=completed_appointments,
            cancelled_appointment_ids=cancelled_appointment_ids,
            forbidden_slots=forbidden_slots,
            ignore_task_ids=ignore_task_ids,
            time_limit_sec=time_limit_sec,
            debug=debug,
        )
        results.append(sol)
        if sol.status == "INFEASIBLE":
            break
    return results