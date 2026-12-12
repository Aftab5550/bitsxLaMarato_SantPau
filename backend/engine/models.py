from dataclasses import dataclass, field
from datetime import date
from typing import Dict, List, Optional, Tuple

BASE_DATE = date(2027, 1, 1)


def date_to_day(iso_date: str) -> int:
    return (date.fromisoformat(iso_date.strip()) - BASE_DATE).days


def day_to_date(day_idx: int) -> str:
    return date.fromordinal(BASE_DATE.toordinal() + day_idx).isoformat()


def day_to_iso_weekday(day_idx: int) -> int:
    return date.fromordinal(BASE_DATE.toordinal() + day_idx).isoweekday()


def hhmm_to_min(hhmm: str) -> int:
    h, m = hhmm.strip().split(":")
    return int(h) * 60 + int(m)


def min_to_hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def iso_datetime_to_day_min(iso_dt: str) -> Tuple[int, int]:
    date_part, time_part = iso_dt.strip().split("T")
    return date_to_day(date_part), hhmm_to_min(time_part[:5])


@dataclass(frozen=True)
class Resource:
    resource_id: str
    group_id: str
    name: str
    building: str
    capacity: int
    weekdays_iso: Tuple[int, ...]
    usual_start_min: int
    usual_end_min: int


@dataclass(frozen=True)
class VisitSpec:
    visit_id: str
    name: str
    day_min: int
    day_max: int
    anchor: str
    order_index: int


@dataclass(frozen=True)
class ActivitySpec:
    activity_id: str
    name: str
    duration_min: int
    required_groups: Tuple[str, ...]
    service: str
    note: str


@dataclass(frozen=True)
class PrecedenceRule:
    visit_id: str
    before_activity: str
    after_activity: str
    requires_report: bool = False


@dataclass
class ProtocolRules:
    resource_buffer_min: int = 10
    same_building_transfer_min: int = 5
    diff_building_transfer_min: int = 15
    post_activity_rest_min: Dict[str, int] = field(default_factory=dict)
    report_delays: Dict[str, Tuple[int, int]] = field(default_factory=dict)
    anchor_visit_id: str = "B"
    anchor_activity_id: str = "A09"
    first_activity_in_visit: Dict[str, str] = field(default_factory=dict)
    last_activity_in_visit: Dict[str, str] = field(default_factory=dict)
    precedences: List[PrecedenceRule] = field(default_factory=list)
    different_day_pairs: List[Tuple[str, str, str]] = field(default_factory=list)
    optional_conditions: Dict[str, Tuple[str, str]] = field(default_factory=dict)


@dataclass
class ProtocolConfig:
    study_id: str
    version: str
    visits: Dict[str, VisitSpec]
    visit_order: List[str]
    activities: Dict[str, ActivitySpec]
    soa: Dict[str, Dict[str, str]]
    rules: ProtocolRules


@dataclass
class Participant:
    participant_id: str
    study_id: str
    d0_preferred: int
    d0_min: int
    d0_max: int
    accepts_tau: bool
    eligible_tau: bool
    max_active_min_per_day: int
    status: str
    companion_nps: bool
    preference: str
    availability: Dict[int, List[Tuple[int, int]]] = field(default_factory=dict)


@dataclass
class CalendarSlot:
    resource_id: str
    group_id: str
    day: int
    start_min: int
    end_min: int
    status: str
    reference: str


@dataclass
class InitialAppointment:
    appointment_id: str
    participant_id: str
    visit_id: str
    activity_id: str
    day: int
    start_min: int
    end_min: int
    resource_ids: Tuple[str, ...]
    status: str


@dataclass(frozen=True)
class Incident:
    scenario_id: str
    trigger_at: str
    incident_type: str
    target_id: str
    date_or_period: str
    start_min: Optional[int]
    end_min: Optional[int]
    reference: str
    action: str


@dataclass(frozen=True)
class ClinicalRecord:
    participant_id: str
    visit_id: str
    record_type: str
    record_id: str
    synthetic_value: str
    status: str


@dataclass(frozen=True)
class Task:
    task_id: str
    participant_id: str
    study_id: str
    visit_id: str
    activity_id: str
    duration_min: int
    required_groups: Tuple[str, ...]
    building: str


@dataclass
class Dataset:
    start_day: int
    start_min: int
    protocol: ProtocolConfig
    resources: Dict[str, Resource]
    resources_by_group: Dict[str, List[str]]
    participants: Dict[str, Participant]
    calendar_slots: List[CalendarSlot]
    initial_appointments: Dict[str, InitialAppointment]
    closures: Dict[int, str]
    incidents: Dict[str, Incident]
    clinical_demo: List[ClinicalRecord]
    rule_descriptions: Dict[str, Tuple[str, str]]


@dataclass(frozen=True)
class ScheduledActivity:
    task_id: str
    participant_id: str
    study_id: str
    visit_id: str
    activity_id: str
    day: int
    start_min: int
    end_min: int
    resource_ids: Tuple[str, ...]
    building: str
    status: str = "PROPOSED"


@dataclass(frozen=True)
class ScheduleMetrics:
    total_mandatory_tasks: int
    mandatory_in_window: int
    total_visit_days: int
    total_wait_and_transfer_min: int
    total_d0_deviation_days: int
    moved_confirmed_appointments: int
    affected_resources: Tuple[str, ...]


@dataclass(frozen=True)
class RuleViolation:
    rule_id: str
    message: str
    participant_id: Optional[str] = None
    task_id: Optional[str] = None
    resource_id: Optional[str] = None


@dataclass
class ValidationResult:
    is_valid: bool
    violations: List[RuleViolation] = field(default_factory=list)
    metrics: Optional[ScheduleMetrics] = None


@dataclass
class ScheduleSolution:
    profile_name: str
    status: str
    solve_time_sec: float
    d0_by_participant: Dict[str, int] = field(default_factory=dict)
    activities: List[ScheduledActivity] = field(default_factory=list)
    metrics: Optional[ScheduleMetrics] = None
    infeasibility_reasons: List[str] = field(default_factory=list)


@dataclass(frozen=True)
class TaskChange:
    task_id: str
    participant_id: str
    visit_id: str
    activity_id: str
    old_day: int
    old_start_min: int
    old_end_min: int
    old_resource_ids: Tuple[str, ...]
    new_day: int
    new_start_min: int
    new_end_min: int
    new_resource_ids: Tuple[str, ...]


@dataclass(frozen=True)
class ScheduleDiff:
    moved_count: int
    affected_participants: Tuple[str, ...]
    affected_resources: Tuple[str, ...]
    changes: Tuple[TaskChange, ...]


@dataclass(frozen=True)
class TaskChange:
    task_id: str
    participant_id: str
    visit_id: str
    activity_id: str
    old_day: int
    old_start_min: int
    old_end_min: int
    old_resource_ids: Tuple[str, ...]
    new_day: int
    new_start_min: int
    new_end_min: int
    new_resource_ids: Tuple[str, ...]


@dataclass(frozen=True)
class ScheduleDiff:
    moved_count: int
    affected_participants: Tuple[str, ...]
    affected_resources: Tuple[str, ...]
    changes: Tuple[TaskChange, ...]
