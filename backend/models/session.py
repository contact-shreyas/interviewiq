"""
Pydantic Models for Interview Session
All data models for session management and evaluation.
"""

from pydantic import BaseModel, Field, field_validator
from typing import Optional, Literal
from datetime import datetime
from uuid import uuid4


# Enums for type safety
FocusArea = Literal["behavioral", "technical", "case", "mixed"]
AnswerQuality = Literal["strong", "adequate", "weak", "deflected"]
SessionStatus = Literal["active", "completed"]
ReadinessLevel = Literal["Ready", "Almost Ready", "Needs Work"]


class CandidateProfile(BaseModel):
    """Candidate information for the interview."""
    target_role: str = Field(..., description="Target job role")
    background: Optional[str] = Field(default="", description="Candidate background or resume snippet")
    focus_area: FocusArea = Field(default="behavioral", description="Interview focus area")


class DimensionScore(BaseModel):
    """Score for a single evaluation dimension."""
    score: int = Field(ge=0, le=10, description="Score from 0-10")
    rationale: str = Field(..., description="Brief explanation for the score")


class TurnEvaluation(BaseModel):
    """Evaluation results for a single turn."""
    scores: dict[str, DimensionScore] = Field(
        default_factory=dict,
        description="Scores for all 5 dimensions"
    )
    overall_score: float = Field(ge=0, le=10, description="Weighted average score")
    flag_for_deeper_probe: bool = Field(default=False, description="Whether to probe deeper")
    answer_quality: AnswerQuality = Field(default="adequate", description="Overall answer quality")


class Turn(BaseModel):
    """A single turn in the interview."""
    turn_number: int = Field(..., description="Turn number in the interview")
    question: str = Field(..., description="Interviewer's question")
    answer: Optional[str] = Field(default=None, description="Candidate's answer")
    is_followup: bool = Field(default=False, description="Whether this is a follow-up question")
    topic_covered: str = Field(default="", description="Topic or competency covered")
    evaluation: Optional[TurnEvaluation] = Field(default=None, description="Evaluation results")


class InterviewSession(BaseModel):
    """Complete interview session."""
    session_id: str = Field(default_factory=lambda: str(uuid4()), description="Unique session identifier")
    candidate: CandidateProfile = Field(..., description="Candidate profile")
    turns: list[Turn] = Field(default_factory=list, description="All interview turns")
    status: SessionStatus = Field(default="active", description="Session status")
    created_at: datetime = Field(default_factory=datetime.now, description="Session creation time")
    feedback_report: Optional[str] = Field(default=None, description="Final coaching report")
    aggregate_scores: Optional[dict] = Field(default=None, description="Aggregate scores from all turns")
    
    def add_turn(self, turn: Turn) -> None:
        """Add a turn to the session."""
        self.turns.append(turn)
    
    def get_conversation_history(self) -> list[dict]:
        """Get conversation history for agent context."""
        history = []
        for turn in self.turns:
            history.append({
                "turn": turn.turn_number,
                "question": turn.question,
                "answer": turn.answer or "",
                "is_followup": turn.is_followup,
                "topic": turn.topic_covered
            })
        return history


class InterviewerOutput(BaseModel):
    """Output from the Interviewer Agent."""
    question: str = Field(..., description="Next question to ask")
    is_followup: bool = Field(default=False, description="Whether it's a follow-up")
    topic_covered: str = Field(default="", description="Topic or competency")
    turn_number: int = Field(..., description="Current turn number")
    interview_complete: bool = Field(default=False, description="Whether to end interview")
    interviewer_notes: str = Field(default="", description="Internal notes (not shown to candidate)")


class EvaluatorOutput(BaseModel):
    """Output from the Evaluator Agent."""
    turn_number: int
    question_asked: str
    candidate_answer: str
    scores: dict[str, DimensionScore]
    overall_score: float
    flag_for_deeper_probe: bool
    answer_quality: AnswerQuality


class FeedbackReport(BaseModel):
    """Structured feedback report from Coach Agent."""
    overall_readiness: ReadinessLevel
    aggregate_scores: dict[str, float]
    top_strengths: list[dict[str, str]]
    improvement_areas: list[dict[str, str]]
    practice_recommendations: list[str]
    closing_note: str


# API Request/Response Models
class StartInterviewRequest(BaseModel):
    """Request to start a new interview."""
    target_role: str
    background: str = ""
    focus_area: FocusArea = "behavioral"


class StartInterviewResponse(BaseModel):
    """Response from starting an interview."""
    session_id: str
    opening_question: str
    turn_number: int


class RespondRequest(BaseModel):
    """Request to respond to a question."""
    session_id: str
    answer: str


class RespondResponse(BaseModel):
    """Response to a candidate's answer."""
    next_question: str
    turn_number: int
    is_followup: bool
    interview_complete: bool
    feedback_report: Optional[str] = None
    aggregate_scores: Optional[dict] = None


class ApiResponse(BaseModel):
    """Standard API response envelope."""
    success: bool
    data: Optional[dict] = None
    error: Optional[str] = None