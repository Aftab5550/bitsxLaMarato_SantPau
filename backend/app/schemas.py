from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class AppointmentInput(BaseModel):
    participant_id: str = Field(min_length=1)
    visit_id: str = Field(min_length=1)
    activity_id: str = Field(min_length=1)
    start: str = Field(min_length=16)
    end: str = Field(min_length=16)
    resource_ids: List[str] = Field(min_length=1)
    status: str = Field(default="scheduled")


class BlockInput(BaseModel):
    resource_id: str = Field(min_length=1)
    start: str = Field(min_length=16)
    end: str = Field(min_length=16)


class MoveTarget(BaseModel):
    participant_id: str = Field(min_length=1)
    visit_id: str = Field(min_length=1)
    activity_id: str = Field(min_length=1)


class AvailabilityOverride(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    participant_id: str = Field(min_length=1)
    weekdays: List[int]
    from_time: str = Field(alias="from", min_length=5)
    to_time: str = Field(alias="to", min_length=5)


class ReplanRequest(BaseModel):
    now: str = Field(min_length=16)
    appointments: List[AppointmentInput]
    blocks: List[BlockInput] = Field(default_factory=list)
    move: List[MoveTarget] = Field(default_factory=list)
    avoid_days: List[str] = Field(default_factory=list)
    weekdays: List[int] = Field(default_factory=list)
    part: Literal["early", "late", "any"] = "any"
    limit: int = Field(default=3, ge=1, le=5)
    availability: Optional[AvailabilityOverride] = None


class PlannedChange(BaseModel):
    participant_id: str
    visit_id: str
    activity_id: str
    start: str
    end: str
    resource_ids: List[str]


class RuleCheckOut(BaseModel):
    rule: str
    ok: bool


class ReplanOption(BaseModel):
    changes: List[PlannedChange]
    checks: List[RuleCheckOut]


class ReplanReason(BaseModel):
    rules: List[str]
    participant_id: Optional[str] = None
    visit_id: Optional[str] = None


class ReplanResponse(BaseModel):
    status: Literal["ok", "infeasible"]
    options: List[ReplanOption] = Field(default_factory=list)
    reasons: List[ReplanReason] = Field(default_factory=list)


class ValidateRequest(BaseModel):
    now: str = Field(min_length=16)
    appointments: List[AppointmentInput]
    blocks: List[BlockInput] = Field(default_factory=list)
    availability: Optional[AvailabilityOverride] = None


class ViolationOut(BaseModel):
    rule: str
    participant_id: Optional[str] = None
    resource_id: Optional[str] = None
    task: Optional[str] = None


class ValidateResponse(BaseModel):
    valid: bool
    violations: List[ViolationOut] = Field(default_factory=list)
