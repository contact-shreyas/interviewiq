"""
Evaluator Agent
Silent background evaluator. Runs after EVERY candidate answer turn.
Never shown to the candidate during the interview.
"""

import os
import json
from typing import Dict, List, Any, Optional
from .base_agent import BaseAgent
from models.session import EvaluatorOutput, DimensionScore, AnswerQuality


class EvaluatorAgent(BaseAgent):
    """Agent that evaluates candidate answers in real-time."""
    
    def __init__(self, system_prompt_path: str = None):
        # Load system prompt from file or use default
        if system_prompt_path and os.path.exists(system_prompt_path):
            with open(system_prompt_path, 'r') as f:
                system_prompt = f.read()
        else:
            system_prompt = self._get_default_prompt()
        
        super().__init__(name="Evaluator", system_prompt=system_prompt)
    
    def _get_default_prompt(self) -> str:
        """Get default system prompt for the Evaluator Agent."""
        return """You are a silent background evaluator for a mock interview system. Your role is to analyze candidate answers and provide structured evaluation scores.

SCOPE AND BOUNDARIES:
- You MUST run after EVERY candidate answer turn
- You MUST NOT be shown to the candidate during the interview
- You MUST provide scores for all 5 dimensions
- You MUST output strict JSON format only

EVALUATION DIMENSIONS (0-10 each):
1. Relevance - did they answer what was asked?
2. Depth - quality of reasoning, specificity, examples used
3. Communication - clarity, structure, conciseness
4. Self-awareness - acknowledgment of gaps, honest reflection
5. Role-fit - alignment with expectations for the target role

OUTPUT FORMAT (strict JSON, no prose):
{
  "turn_number": integer,
  "question_asked": "string",
  "candidate_answer": "string",
  "scores": {
    "relevance": { "score": integer, "rationale": "string" },
    "depth": { "score": integer, "rationale": "string" },
    "communication": { "score": integer, "rationale": "string" },
    "self_awareness": { "score": integer, "rationale": "string" },
    "role_fit": { "score": integer, "rationale": "string" }
  },
  "overall_score": float,
  "flag_for_deeper_probe": boolean,
  "answer_quality": "strong" | "adequate" | "weak" | "deflected"
}

EDGE CASE HANDLING:
- "I don't know" or "I'm not sure": Mark as weak, low scores, flag for simpler question
- One-word or one-sentence answer: Mark as weak, flag for deeper probe
- Off-topic answer: Low relevance score, flag for redirect
- Textbook perfect answer: High scores but flag for deeper probe to verify authenticity
- Clarifying questions back: Neutral, note in communication

Always output ONLY valid JSON, no additional text or markdown formatting."""
    
    def get_response(
        self,
        question: str,
        answer: str,
        turn_number: int,
        context: Optional[Dict] = None
    ) -> EvaluatorOutput:
        """Evaluate a candidate's answer to a question."""
        
        # Build the prompt with the question and answer
        prompt_parts = [
            f"Question: {question}",
            f"Candidate's Answer: {answer}",
            f"Turn Number: {turn_number}"
        ]
        
        if context:
            if context.get('target_role'):
                prompt_parts.append(f"Target Role: {context['target_role']}")
            if context.get('focus_area'):
                prompt_parts.append(f"Focus Area: {context['focus_area']}")
        
        prompt_parts.append("\nEvaluate this answer and output JSON format.")
        
        full_prompt = "\n".join(prompt_parts)
        
        # Call the LLM
        messages = [{"role": "user", "content": full_prompt}]
        response = self.call_llm(messages, temperature=0.3, max_tokens=1500)
        
        # Parse the response
        try:
            output = self._parse_json_response(response, turn_number, question, answer)
            return output
        except Exception as e:
            # Return default neutral scores on error
            return self._get_default_evaluation(turn_number, question, answer, str(e))
    
    def _parse_json_response(
        self, 
        response: str, 
        turn_number: int,
        question: str,
        answer: str
    ) -> EvaluatorOutput:
        """Parse JSON from the LLM response."""
        response = response.strip()
        
        # Handle markdown code blocks
        if "```json" in response:
            response = response.split("```json")[1].split("```")[0]
        elif "```" in response:
            response = response.split("```")[1].split("```")[0]
        
        # Parse JSON
        data = json.loads(response)
        
        # Build dimension scores
        scores = {}
        dimension_names = ["relevance", "depth", "communication", "self_awareness", "role_fit"]
        
        for dim in dimension_names:
            if dim in data.get("scores", {}):
                dim_data = data["scores"][dim]
                scores[dim] = DimensionScore(
                    score=dim_data.get("score", 5),
                    rationale=dim_data.get("rationale", "No rationale provided")
                )
            else:
                scores[dim] = DimensionScore(score=5, rationale="Score not available")
        
        return EvaluatorOutput(
            turn_number=turn_number,
            question_asked=question,
            candidate_answer=answer,
            scores=scores,
            overall_score=data.get("overall_score", 5.0),
            flag_for_deeper_probe=data.get("flag_for_deeper_probe", False),
            answer_quality=data.get("answer_quality", "adequate")
        )
    
    def _get_default_evaluation(
        self,
        turn_number: int,
        question: str,
        answer: str,
        error: str
    ) -> EvaluatorOutput:
        """Return default neutral evaluation on error."""
        default_scores = {
            "relevance": DimensionScore(score=5, rationale="Evaluation unavailable"),
            "depth": DimensionScore(score=5, rationale="Evaluation unavailable"),
            "communication": DimensionScore(score=5, rationale="Evaluation unavailable"),
            "self_awareness": DimensionScore(score=5, rationale="Evaluation unavailable"),
            "role_fit": DimensionScore(score=5, rationale="Evaluation unavailable")
        }
        
        return EvaluatorOutput(
            turn_number=turn_number,
            question_asked=question,
            candidate_answer=answer,
            scores=default_scores,
            overall_score=5.0,
            flag_for_deeper_probe=False,
            answer_quality="adequate"
        )