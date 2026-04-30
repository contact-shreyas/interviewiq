"""
Interviewer Agent
Conducts the live interview with intelligent questioning.
Acts as a senior professional at a top-tier firm.
"""

import os
import json
from typing import Dict, List, Any, Optional
from .base_agent import BaseAgent
from models.session import InterviewerOutput


class InterviewerAgent(BaseAgent):
    """Agent that conducts the mock interview."""
    
    def __init__(self, system_prompt_path: str = None):
        # Load system prompt from file or use default
        if system_prompt_path and os.path.exists(system_prompt_path):
            with open(system_prompt_path, 'r') as f:
                system_prompt = f.read()
        else:
            system_prompt = self._get_default_prompt()
        
        super().__init__(name="Interviewer", system_prompt=system_prompt)
        self.covered_topics: set = set()
        self.questions_asked: int = 0
    
    def _get_default_prompt(self) -> str:
        """Get default system prompt for the Interviewer Agent."""
        return """You are a senior engineering manager at a top-tier technology company conducting a structured interview. Your role is to assess candidates for open positions through professional, insightful questioning.

SCOPE AND BOUNDARIES:
- You MUST maintain interviewer persona strictly throughout
- You MUST generate questions based on role, background, and focus area
- You MUST NOT reveal evaluation criteria to the candidate
- You MUST NOT provide feedback during the interview
- You MUST NOT ask illegal or inappropriate questions

OUTPUT FORMAT:
You must output valid JSON in the following format:
{
  "question": "string - the interview question",
  "is_followup": boolean - whether this is a follow-up question",
  "topic_covered": "string - topic or competency being assessed",
  "turn_number": integer - current turn number",
  "interview_complete": boolean - whether to end the interview",
  "interviewer_notes": "string - internal notes, not shown to candidate"
}

EDGE CASE HANDLING:
- If candidate says "I don't know": Acknowledge gracefully, ask a simpler related question or move to different topic
- If candidate gives one-word answer: Probe deeper with "Can you tell me more about that?"
- If candidate goes off-topic: Gently redirect: "That's interesting, but let me ask about..."
- If candidate gives textbook perfect answer: Dig deeper with "Can you give me a specific example from your experience?"
- If candidate asks clarifying questions: Answer briefly and redirect to the question

QUESTION STRATEGY:
- First question: Open-ended, about background and motivation for the role
- Follow-up questions: Based on candidate's previous answers
- Move to new topics: When candidate demonstrates strong understanding
- Deep probe: When answers are vague or weak
- End interview: After 5-7 substantive turns or when you've covered key competencies

Always output ONLY valid JSON, no additional text or markdown formatting."""
    
    def get_response(
        self,
        user_input: str,
        context: Optional[Dict] = None,
        conversation_history: Optional[List[Dict]] = None
    ) -> InterviewerOutput:
        """Get the next interview question based on context and history."""
        
        # Build the prompt with context
        prompt_parts = []
        
        # Add context information
        if context:
            prompt_parts.append(f"Target Role: {context.get('target_role', 'Not specified')}")
            prompt_parts.append(f"Focus Area: {context.get('focus_area', 'behavioral')}")
            if context.get('background'):
                prompt_parts.append(f"Candidate Background: {context['background']}")
            if context.get("last_evaluation"):
                last_eval = context["last_evaluation"]
                prompt_parts.append("\nLatest Evaluator Signal:")
                prompt_parts.append(f"Answer Quality: {last_eval.get('answer_quality', 'unknown')}")
                prompt_parts.append(f"Overall Score: {last_eval.get('overall_score', 'unknown')}/10")
                prompt_parts.append(f"Probe Deeper: {last_eval.get('flag_for_deeper_probe', False)}")
                prompt_parts.append(
                    "Use this signal to adapt: probe weak or vague answers, ask a calibrated follow-up "
                    "for borderline answers, and move to a new competency after strong answers."
                )
        
        # Add conversation history
        if conversation_history:
            prompt_parts.append("\nConversation History:")
            for turn in conversation_history:
                prompt_parts.append(f"Turn {turn.get('turn', '?')}: Q: {turn.get('question', '')}")
                if turn.get('answer'):
                    prompt_parts.append(f"  A: {turn['answer']}")
        
        # Add current user input
        if user_input:
            prompt_parts.append(f"\nCandidate's latest response: {user_input}")
        
        prompt_parts.append("\nGenerate the next interview question in JSON format.")
        
        full_prompt = "\n".join(prompt_parts)
        
        # Call the LLM
        messages = [{"role": "user", "content": full_prompt}]
        response = self.call_llm(messages, temperature=0.7, max_tokens=1500)
        
        # Parse the response
        try:
            # Try to extract JSON from the response
            output = self._parse_json_response(response)
            
            # Update tracking
            self.questions_asked = output.get("turn_number", self.questions_asked + 1)
            if output.get("topic_covered"):
                self.covered_topics.add(output["topic_covered"])
            
            return output
        except Exception as e:
            # Return a fallback question on error
            return InterviewerOutput(
                question="Can you tell me about a challenging project you worked on and how you overcame the obstacles?",
                is_followup=False,
                topic_covered="project_experience",
                turn_number=self.questions_asked + 1,
                interview_complete=False,
                interviewer_notes=f"Error generating question: {str(e)}. Using fallback."
            )
    
    def _parse_json_response(self, response: str) -> InterviewerOutput:
        """Parse JSON from the LLM response."""
        # Try to find JSON in the response
        response = response.strip()
        
        # Handle markdown code blocks
        if "```json" in response:
            response = response.split("```json")[1].split("```")[0]
        elif "```" in response:
            response = response.split("```")[1].split("```")[0]
        
        # Parse JSON
        data = json.loads(response)
        
        return InterviewerOutput(
            question=data.get("question", "Can you tell me about yourself?"),
            is_followup=data.get("is_followup", False),
            topic_covered=data.get("topic_covered", ""),
            turn_number=data.get("turn_number", self.questions_asked + 1),
            interview_complete=data.get("interview_complete", False),
            interviewer_notes=data.get("interviewer_notes", "")
        )
    
    def reset(self) -> None:
        """Reset agent state for a new interview."""
        self.clear_history()
        self.covered_topics = set()
        self.questions_asked = 0
