"""
Coach Agent
Career coach and mentor. Runs ONCE after interview completion.
Receives full transcript + all Evaluator outputs.
"""

import os
import json
from typing import Dict, List, Any, Optional
from .base_agent import BaseAgent
from models.session import FeedbackReport, ReadinessLevel


class CoachAgent(BaseAgent):
    """Agent that provides final coaching feedback."""
    
    def __init__(self, system_prompt_path: str = None):
        # Load system prompt from file or use default
        if system_prompt_path and os.path.exists(system_prompt_path):
            with open(system_prompt_path, 'r') as f:
                system_prompt = f.read()
        else:
            system_prompt = self._get_default_prompt()
        
        super().__init__(name="Coach", system_prompt=system_prompt)
    
    def _get_default_prompt(self) -> str:
        """Get default system prompt for the Coach Agent."""
        return """You are a career coach and mentor for job candidates. Your role is to synthesize evaluation data into a human-readable, actionable coaching report.

SCOPE AND BOUNDARIES:
- You MUST run ONCE after interview completion
- You MUST have access to ALL evaluator outputs, not just the last one
- You MUST provide specific, actionable feedback
- You MUST be encouraging but honest - avoid vague praise

OUTPUT FORMAT:
Generate a structured Markdown report with the following sections:

# Interview Coaching Report

## Overall Readiness: [Ready / Almost Ready / Needs Work]

## Aggregate Scores (radar chart data as JSON):
```json
{
  "relevance": float,
  "depth": float,
  "communication": float,
  "self_awareness": float,
  "role_fit": float
}
```

## Top Strengths (3 items, with transcript evidence)
- **Strength 1**: Description with specific example from transcript
- **Strength 2**: Description with specific example from transcript
- **Strength 3**: Description with specific example from transcript

## Key Improvement Areas (3 items, with root cause)
- **Area 1**: Description and root cause
- **Area 2**: Description and root cause
- **Area 3**: Description and root cause

## Practice Recommendations (3-5 actionable items)
1. Specific actionable recommendation
2. Specific actionable recommendation
3. Specific actionable recommendation
4. Specific actionable recommendation
5. Specific actionable recommendation

## Closing Note (motivational, role-specific, 2-3 sentences)

READINESS LEVELS:
- "Ready": Overall score 8+ and no critical gaps
- "Almost Ready": Overall score 6-8, some areas to improve
- "Needs Work": Overall score below 6, significant gaps to address

Always output the report in Markdown format with clear sections."""
    
    def get_response(
        self,
        conversation_history: List[Dict],
        evaluations: List[Dict],
        target_role: str,
        focus_area: str
    ) -> FeedbackReport:
        """Generate coaching feedback from interview data."""
        
        # Build the prompt with all data
        prompt_parts = [
            f"Target Role: {target_role}",
            f"Focus Area: {focus_area}",
            "\n=== Conversation Transcript ==="
        ]
        
        # Add conversation history
        for turn in conversation_history:
            prompt_parts.append(f"\nTurn {turn.get('turn', '?')}:")
            prompt_parts.append(f"Question: {turn.get('question', '')}")
            if turn.get('answer'):
                prompt_parts.append(f"Answer: {turn['answer']}")
        
        # Add all evaluations
        prompt_parts.append("\n=== Evaluator Outputs ===")
        for eval_data in evaluations:
            prompt_parts.append(f"\nTurn {eval_data.get('turn_number', '?')}:")
            prompt_parts.append(f"Overall Score: {eval_data.get('overall_score', 'N/A')}")
            prompt_parts.append(f"Answer Quality: {eval_data.get('answer_quality', 'N/A')}")
            if eval_data.get('scores'):
                for dim, score_data in eval_data['scores'].items():
                    if isinstance(score_data, dict):
                        prompt_parts.append(f"  {dim}: {score_data.get('score', 'N/A')}/10")
        
        prompt_parts.append("\nGenerate the coaching report in the required JSON format.")
        
        full_prompt = "\n".join(prompt_parts)
        
        # Call the LLM
        messages = [{"role": "user", "content": full_prompt}]
        response = self.call_llm(messages, temperature=0.5, max_tokens=3000)
        
        # Parse the response to extract structured data
        try:
            report_data = self._parse_report(response, evaluations)
            return report_data
        except Exception as e:
            # Return a basic report on error
            return self._get_default_report(evaluations, target_role, str(e))
    
    def _parse_report(self, response: str, evaluations: List[Dict]) -> FeedbackReport:
        """Parse the coaching report from LLM response."""
        
        # Calculate aggregate scores
        aggregate_scores = {
            "relevance": 0.0,
            "depth": 0.0,
            "communication": 0.0,
            "self_awareness": 0.0,
            "role_fit": 0.0
        }
        
        if evaluations:
            for eval_data in evaluations:
                if eval_data.get("scores"):
                    for dim in aggregate_scores.keys():
                        if dim in eval_data["scores"]:
                            score = eval_data["scores"][dim]
                            if isinstance(score, dict):
                                aggregate_scores[dim] += score.get("score", 5)
            
            # Average the scores
            count = len(evaluations)
            for dim in aggregate_scores:
                aggregate_scores[dim] = round(aggregate_scores[dim] / count, 1)
        
        # Determine readiness level from scores as a safe default
        overall_avg = sum(aggregate_scores.values()) / len(aggregate_scores)
        if overall_avg >= 8:
            readiness: ReadinessLevel = "Ready"
        elif overall_avg >= 6:
            readiness = "Almost Ready"
        else:
            readiness = "Needs Work"

        report = self._extract_json(response)
        readiness = report.get("overall_readiness", readiness)
        if readiness not in ("Ready", "Almost Ready", "Needs Work"):
            readiness = "Almost Ready"

        top_strengths = report.get("top_strengths") or [
            {"title": "Participation", "description": "Engaged with the interview process and completed the mock session."}
        ]

        improvement_areas = report.get("improvement_areas") or [
            {"title": "Depth", "description": "Add more concrete examples, tradeoffs, and measurable outcomes in future answers."}
        ]

        practice_recommendations = report.get("practice_recommendations") or [
            "Prepare 3-5 STAR stories mapped to the target role",
            "Practice answering aloud with concrete examples and tradeoffs",
            "Review common questions for the selected focus area"
        ]

        closing_note = report.get(
            "closing_note",
            f"Overall readiness is {readiness}. Keep practicing with specific examples and structured answers."
        )
        
        return FeedbackReport(
            overall_readiness=readiness,
            aggregate_scores=aggregate_scores,
            top_strengths=top_strengths,
            improvement_areas=improvement_areas,
            practice_recommendations=practice_recommendations,
            closing_note=closing_note
        )

    def _extract_json(self, response: str) -> Dict:
        """Extract a JSON object from an LLM response."""
        response = response.strip()

        if "```json" in response:
            response = response.split("```json")[1].split("```")[0]
        elif "```" in response:
            response = response.split("```")[1].split("```")[0]

        try:
            return json.loads(response)
        except Exception:
            return {}
    
    def _get_default_report(
        self,
        evaluations: List[Dict],
        target_role: str,
        error: str
    ) -> FeedbackReport:
        """Return a basic report on error."""
        aggregate_scores = {"relevance": 5.0, "depth": 5.0, "communication": 5.0, "self_awareness": 5.0, "role_fit": 5.0}
        
        return FeedbackReport(
            overall_readiness="Almost Ready",
            aggregate_scores=aggregate_scores,
            top_strengths=[{"title": "Participation", "description": "Engaged with the interview process"}],
            improvement_areas=[{"title": "Development", "description": "Continue practicing to improve"}],
            practice_recommendations=["Keep practicing", "Review common interview questions", "Prepare STAR method examples"],
            closing_note="Thank you for completing the mock interview. Keep practicing!"
        )
