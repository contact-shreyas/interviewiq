"""
Interview Router
All /api/v1/interview/* endpoints for the mock interview system.
"""

from fastapi import APIRouter
from models.session import (
    StartInterviewRequest,
    RespondRequest,
    ApiResponse
)
from agents.orchestrator import Orchestrator

# Create router. main.py mounts this under /api/v1.
router = APIRouter(prefix="/interview", tags=["interview"])

# Create orchestrator instance
orchestrator = Orchestrator()


@router.post("/start", response_model=ApiResponse)
async def start_interview(request: StartInterviewRequest):
    """Start a new interview session."""
    try:
        # Start the interview
        session, opening_question = orchestrator.start_interview(
            target_role=request.target_role,
            background=request.background,
            focus_area=request.focus_area
        )
        
        return ApiResponse(
            success=True,
            data={
                "session_id": session.session_id,
                "opening_question": opening_question,
                "turn_number": 1
            },
            error=None
        )
    except Exception as e:
        return ApiResponse(
            success=False,
            data=None,
            error=str(e)
        )


@router.post("/respond", response_model=ApiResponse)
async def respond_to_question(request: RespondRequest):
    """Process a candidate's response and get the next question or feedback."""
    try:
        # Process the response
        next_question, interview_complete, feedback_report, aggregate_scores = orchestrator.process_response(
            session_id=request.session_id,
            answer=request.answer
        )
        
        if interview_complete:
            # Return final feedback
            return ApiResponse(
                success=True,
                data={
                    "next_question": "",
                    "turn_number": 0,
                    "is_followup": False,
                    "interview_complete": True,
                    "feedback_report": feedback_report.model_dump_json() if feedback_report else None,
                    "aggregate_scores": aggregate_scores
                },
                error=None
            )
        else:
            # Return next question
            session = orchestrator.get_session(request.session_id)
            turn_number = len(session.turns) if session else 0
            
            return ApiResponse(
                success=True,
                data={
                    "next_question": next_question,
                    "turn_number": turn_number,
                    "is_followup": session.turns[-1].is_followup if session and session.turns else False,
                    "interview_complete": False,
                    "feedback_report": None,
                    "aggregate_scores": None
                },
                error=None
            )
    except ValueError as e:
        return ApiResponse(
            success=False,
            data=None,
            error=str(e)
        )
    except Exception as e:
        return ApiResponse(
            success=False,
            data=None,
            error=f"Error processing response: {str(e)}"
        )


@router.post("/end/{session_id}", response_model=ApiResponse)
async def end_interview(session_id: str):
    """End an interview session and generate final feedback."""
    try:
        feedback_report, aggregate_scores = orchestrator.end_interview(session_id)

        return ApiResponse(
            success=True,
            data={
                "session_id": session_id,
                "interview_complete": True,
                "feedback_report": feedback_report.model_dump_json(),
                "aggregate_scores": aggregate_scores
            },
            error=None
        )
    except ValueError as e:
        return ApiResponse(
            success=False,
            data=None,
            error=str(e)
        )
    except Exception as e:
        return ApiResponse(
            success=False,
            data=None,
            error=f"Error ending interview: {str(e)}"
        )


@router.get("/session/{session_id}", response_model=ApiResponse)
async def get_session(session_id: str):
    """Get full session state for debugging or resume."""
    try:
        session = orchestrator.get_session(session_id)
        
        if not session:
            return ApiResponse(
                success=False,
                data=None,
                error="Session not found"
            )
        
        return ApiResponse(
            success=True,
            data={
                "session_id": session.session_id,
                "candidate": session.candidate.model_dump(),
                "turns": [
                    {
                        "turn_number": turn.turn_number,
                        "question": turn.question,
                        "answer": turn.answer,
                        "is_followup": turn.is_followup,
                        "topic_covered": turn.topic_covered,
                        "evaluation": turn.evaluation.model_dump() if turn.evaluation else None
                    }
                    for turn in session.turns
                ],
                "status": session.status,
                "created_at": session.created_at.isoformat(),
                "feedback_report": session.feedback_report,
                "aggregate_scores": session.aggregate_scores
            },
            error=None
        )
    except Exception as e:
        return ApiResponse(
            success=False,
            data=None,
            error=str(e)
        )


@router.delete("/session/{session_id}", response_model=ApiResponse)
async def delete_session(session_id: str):
    """Delete a session."""
    try:
        deleted = orchestrator.delete_session(session_id)
        
        if deleted:
            return ApiResponse(
                success=True,
                data={"deleted": True},
                error=None
            )
        else:
            return ApiResponse(
                success=False,
                data=None,
                error="Session not found"
            )
    except Exception as e:
        return ApiResponse(
            success=False,
            data=None,
            error=str(e)
        )
