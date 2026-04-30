"""
Orchestrator
Central controller that manages the interview flow between agents.
"""

import os
from typing import Dict, Optional
from .interviewer import InterviewerAgent
from .evaluator import EvaluatorAgent
from .coach import CoachAgent
from models.session import (
    InterviewSession,
    Turn,
    TurnEvaluation,
    CandidateProfile,
    FeedbackReport
)


class Orchestrator:
    """Central controller for the multi-agent interview system."""
    
    def __init__(self, prompts_dir: str = None):
        """Initialize the orchestrator with all agents."""
        
        # Determine prompts directory
        if prompts_dir is None:
            base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            prompts_dir = os.path.join(base_dir, "prompts")
        
        # Initialize agents
        interviewer_prompt = os.path.join(prompts_dir, "interviewer.txt") if os.path.exists(prompts_dir) else None
        evaluator_prompt = os.path.join(prompts_dir, "evaluator.txt") if os.path.exists(prompts_dir) else None
        coach_prompt = os.path.join(prompts_dir, "coach.txt") if os.path.exists(prompts_dir) else None
        
        self.interviewer = InterviewerAgent(system_prompt_path=interviewer_prompt)
        self.evaluator = EvaluatorAgent(system_prompt_path=evaluator_prompt)
        self.coach = CoachAgent(system_prompt_path=coach_prompt)
        
        # Session storage (in production, use Redis)
        self.sessions: Dict[str, InterviewSession] = {}
    
    def start_interview(
        self,
        target_role: str,
        background: str,
        focus_area: str
    ) -> tuple[InterviewSession, str]:
        """Start a new interview session."""
        
        # Create candidate profile
        candidate = CandidateProfile(
            target_role=target_role,
            background=background,
            focus_area=focus_area
        )
        
        # Create new session
        session = InterviewSession(candidate=candidate)
        
        # Get first question from interviewer
        context = {
            "target_role": target_role,
            "background": background,
            "focus_area": focus_area
        }
        
        interviewer_output = self.interviewer.get_response(
            user_input="Start the interview",
            context=context,
            conversation_history=[]
        )
        
        # Create first turn
        first_turn = Turn(
            turn_number=1,
            question=interviewer_output.question,
            is_followup=interviewer_output.is_followup,
            topic_covered=interviewer_output.topic_covered
        )
        
        session.add_turn(first_turn)
        self.sessions[session.session_id] = session
        
        return session, interviewer_output.question
    
    def process_response(
        self,
        session_id: str,
        answer: str
    ) -> tuple[str, bool, Optional[FeedbackReport], Optional[dict]]:
        """Process a candidate's response and get the next question or feedback."""
        
        # Get session
        session = self.sessions.get(session_id)
        if not session:
            raise ValueError(f"Session {session_id} not found")
        
        # Get current turn
        current_turn = session.turns[-1]
        current_turn.answer = answer
        
        # Build context for agents
        context = {
            "target_role": session.candidate.target_role,
            "background": session.candidate.background,
            "focus_area": session.candidate.focus_area
        }
        
        # Run evaluator on the answer
        evaluator_output = self.evaluator.get_response(
            question=current_turn.question,
            answer=answer,
            turn_number=current_turn.turn_number,
            context=context
        )
        
        # Store evaluation
        current_turn.evaluation = TurnEvaluation(
            scores=evaluator_output.scores,
            overall_score=evaluator_output.overall_score,
            flag_for_deeper_probe=evaluator_output.flag_for_deeper_probe,
            answer_quality=evaluator_output.answer_quality
        )

        context["last_evaluation"] = {
            "overall_score": evaluator_output.overall_score,
            "flag_for_deeper_probe": evaluator_output.flag_for_deeper_probe,
            "answer_quality": evaluator_output.answer_quality
        }
        
        # Check if interview should end
        max_turns = 7  # Could be made configurable
        interview_complete = (
            interviewer_output.interview_complete if 'interviewer_output' in locals() else False
        ) or current_turn.turn_number >= max_turns
        
        # If not complete, get next question
        if not interview_complete:
            # Get next question from interviewer
            conversation_history = session.get_conversation_history()
            
            interviewer_output = self.interviewer.get_response(
                user_input=answer,
                context=context,
                conversation_history=conversation_history
            )
            
            interview_complete = interviewer_output.interview_complete

            if interview_complete:
                feedback_report = self._generate_feedback(session)

                session.status = "completed"
                session.feedback_report = feedback_report.model_dump_json()
                session.aggregate_scores = feedback_report.aggregate_scores

                return (
                    "",
                    True,
                    feedback_report,
                    feedback_report.aggregate_scores
                )
            
            # Create next turn
            next_turn = Turn(
                turn_number=current_turn.turn_number + 1,
                question=interviewer_output.question,
                is_followup=interviewer_output.is_followup,
                topic_covered=interviewer_output.topic_covered
            )
            
            session.add_turn(next_turn)
            
            return (
                interviewer_output.question,
                False,
                None,
                None
            )
        else:
            # Interview complete - generate feedback
            feedback_report = self._generate_feedback(session)
            
            session.status = "completed"
            session.feedback_report = feedback_report.model_dump_json()
            session.aggregate_scores = feedback_report.aggregate_scores
            
            return (
                "",
                True,
                feedback_report,
                feedback_report.aggregate_scores
            )

    def end_interview(self, session_id: str) -> tuple[FeedbackReport, dict]:
        """Force-complete an interview session and generate feedback."""
        session = self.sessions.get(session_id)
        if not session:
            raise ValueError(f"Session {session_id} not found")

        feedback_report = self._generate_feedback(session)

        session.status = "completed"
        session.feedback_report = feedback_report.model_dump_json()
        session.aggregate_scores = feedback_report.aggregate_scores

        return feedback_report, feedback_report.aggregate_scores
    
    def _generate_feedback(self, session: InterviewSession) -> FeedbackReport:
        """Generate final coaching feedback."""
        
        # Collect conversation history
        conversation_history = session.get_conversation_history()
        
        # Collect all evaluations
        evaluations = []
        for turn in session.turns:
            if turn.evaluation:
                eval_dict = {
                    "turn_number": turn.turn_number,
                    "question_asked": turn.question,
                    "candidate_answer": turn.answer or "",
                    "overall_score": turn.evaluation.overall_score,
                    "answer_quality": turn.evaluation.answer_quality,
                    "scores": {}
                }
                
                for dim, score_obj in turn.evaluation.scores.items():
                    eval_dict["scores"][dim] = {
                        "score": score_obj.score,
                        "rationale": score_obj.rationale
                    }
                
                evaluations.append(eval_dict)
        
        # Get feedback from coach
        feedback = self.coach.get_response(
            conversation_history=conversation_history,
            evaluations=evaluations,
            target_role=session.candidate.target_role,
            focus_area=session.candidate.focus_area
        )
        
        return feedback
    
    def get_session(self, session_id: str) -> Optional[InterviewSession]:
        """Get a session by ID."""
        return self.sessions.get(session_id)
    
    def delete_session(self, session_id: str) -> bool:
        """Delete a session."""
        if session_id in self.sessions:
            del self.sessions[session_id]
            return True
        return False
    
    def reset_agent_state(self) -> None:
        """Reset all agent states for a new interview."""
        self.interviewer.reset()
        self.evaluator.clear_history()
        self.coach.clear_history()
