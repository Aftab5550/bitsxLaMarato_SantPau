import csv
import json
from pathlib import Path
from typing import Any, Dict, Optional

from engine.capacity import CapacityReport
from engine.models import (
    Dataset,
    ScheduledActivity,
    ScheduleDiff,
    ScheduleMetrics,
    ScheduleSolution,
    day_to_date,
    min_to_hhmm,
)
from engine.scenarios import ReplanResult, ScenarioResult


def activity_to_dict(
    sa: ScheduledActivity,
    dataset: Optional[Dataset] = None,
) -> Dict[str, Any]:
    act_name = (
        dataset.protocol.activities[sa.activity_id].name
        if dataset is not None and sa.activity_id in dataset.protocol.activities
        else sa.activity_id
    )
    visit_name = (
        dataset.protocol.visits[sa.visit_id].name
        if dataset is not None and sa.visit_id in dataset.protocol.visits
        else sa.visit_id
    )
    return {
        "task_id": sa.task_id,
        "participant_id": sa.participant_id,
        "study_id": sa.study_id,
        "visit_id": sa.visit_id,
        "visit_name": visit_name,
        "activity_id": sa.activity_id,
        "activity_name": act_name,
        "date": day_to_date(sa.day),
        "start": min_to_hhmm(sa.start_min),
        "end": min_to_hhmm(sa.end_min),
        "duration_min": sa.end_min - sa.start_min,
        "building": sa.building,
        "resource_ids": list(sa.resource_ids),
        "status": sa.status,
    }


def metrics_to_dict(metrics: Optional[ScheduleMetrics]) -> Optional[Dict[str, Any]]:
    if metrics is None:
        return None
    return {
        "total_mandatory_tasks": metrics.total_mandatory_tasks,
        "mandatory_in_window": metrics.mandatory_in_window,
        "total_visit_days": metrics.total_visit_days,
        "total_wait_and_transfer_min": metrics.total_wait_and_transfer_min,
        "total_d0_deviation_days": metrics.total_d0_deviation_days,
        "moved_confirmed_appointments": metrics.moved_confirmed_appointments,
        "affected_resources": list(metrics.affected_resources),
    }


def solution_to_dict(
    solution: ScheduleSolution,
    dataset: Optional[Dataset] = None,
) -> Dict[str, Any]:
    return {
        "profile_name": solution.profile_name,
        "status": solution.status,
        "solve_time_sec": solution.solve_time_sec,
        "d0_by_participant": {
            pid: day_to_date(day_idx)
            for pid, day_idx in sorted(solution.d0_by_participant.items())
        },
        "metrics": metrics_to_dict(solution.metrics),
        "infeasibility_reasons": list(solution.infeasibility_reasons),
        "activities": [
            activity_to_dict(sa, dataset=dataset) for sa in solution.activities
        ],
    }


def diff_to_dict(diff: ScheduleDiff) -> Dict[str, Any]:
    return {
        "moved_count": diff.moved_count,
        "affected_participants": list(diff.affected_participants),
        "affected_resources": list(diff.affected_resources),
        "changes": [
            {
                "task_id": c.task_id,
                "participant_id": c.participant_id,
                "visit_id": c.visit_id,
                "activity_id": c.activity_id,
                "old_date": day_to_date(c.old_day),
                "old_start": min_to_hhmm(c.old_start_min),
                "old_end": min_to_hhmm(c.old_end_min),
                "old_resource_ids": list(c.old_resource_ids),
                "new_date": day_to_date(c.new_day),
                "new_start": min_to_hhmm(c.new_start_min),
                "new_end": min_to_hhmm(c.new_end_min),
                "new_resource_ids": list(c.new_resource_ids),
            }
            for c in diff.changes
        ],
    }


def replan_result_to_dict(result: ReplanResult) -> Dict[str, Any]:
    return {
        "scenario_id": result.incident.scenario_id,
        "trigger_at": result.incident.trigger_at,
        "incident_type": result.incident.incident_type,
        "target_id": result.incident.target_id,
        "action": result.incident.action,
        "scope": result.scope,
        "is_feasible": result.is_feasible,
        "notes": list(result.context.notes),
        "conflicts_before": [
            {
                "rule_id": v.rule_id,
                "message": v.message,
                "participant_id": v.participant_id,
                "task_id": v.task_id,
                "resource_id": v.resource_id,
            }
            for v in result.conflicts_before.violations
        ],
        "infeasibility_reasons": list(result.infeasibility_reasons),
        "diffs_vs_base": {
            profile: diff_to_dict(diff)
            for profile, diff in result.diffs_vs_base.items()
        },
        "solutions": [
            solution_to_dict(sol, dataset=result.context.dataset)
            for sol in result.solutions
        ],
    }


def scenario_result_to_dict(result: ScenarioResult) -> Dict[str, Any]:
    return {
        "scenario_id": result.scenario_id,
        "trigger_at": result.incident.trigger_at,
        "incident_type": result.incident.incident_type,
        "target_id": result.incident.target_id,
        "action": result.incident.action,
        "is_feasible": result.is_feasible,
        "notes": list(result.context.notes),
        "infeasibility_reasons": list(result.infeasibility_reasons),
        "solutions": [
            solution_to_dict(sol, dataset=result.context.dataset)
            for sol in result.solutions
        ],
    }


def capacity_report_to_dict(report: CapacityReport) -> Dict[str, Any]:
    return {
        "groups_analyzed": list(report.groups_analyzed),
        "has_critical_alerts": report.has_critical_alerts,
        "alerts": [
            {
                "group_id": a.group_id,
                "severity": a.severity,
                "period_start_date": a.period_start_date,
                "period_end_date": a.period_end_date,
                "available_slots": a.available_slots,
                "required_slots": a.required_slots,
                "deficit_slots": a.deficit_slots,
                "participants_at_risk": list(a.participants_at_risk),
                "message": a.message,
            }
            for a in report.alerts
        ],
        "weekly_points": [
            {
                "group_id": p.group_id,
                "week_start_date": p.week_start_date,
                "week_end_date": p.week_end_date,
                "block_min": p.block_min,
                "free_minutes": p.free_minutes,
                "available_slots": p.available_slots,
                "expected_demand_slots": p.expected_demand_slots,
                "scheduled_slots": p.scheduled_slots,
                "utilization_pct": p.utilization_pct,
                "deficit_slots": p.deficit_slots,
                "severity": p.severity,
                "participants_in_window": list(p.participants_in_window),
            }
            for p in report.weekly_points
        ],
    }


def export_schedule_json(
    solution: ScheduleSolution,
    path: str | Path,
    dataset: Optional[Dataset] = None,
) -> Path:
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    payload = solution_to_dict(solution, dataset=dataset)
    out_path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    return out_path


def export_schedule_csv(
    solution: ScheduleSolution,
    path: str | Path,
    dataset: Optional[Dataset] = None,
) -> Path:
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        "task_id",
        "participant_id",
        "study_id",
        "visit_id",
        "visit_name",
        "activity_id",
        "activity_name",
        "date",
        "start",
        "end",
        "duration_min",
        "building",
        "resource_ids",
        "status",
    ]
    with out_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for sa in solution.activities:
            row = activity_to_dict(sa, dataset=dataset)
            row["resource_ids"] = ";".join(row["resource_ids"])
            writer.writerow(row)
    return out_path
