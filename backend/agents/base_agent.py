"""
Base Agent Class
All agents inherit from this base class with common LLM integration.
Uses Google Gemini SDK for AI responses.
"""

import os
import json
from typing import Dict, List, Any, Optional
import google.generativeai as genai
from config import get_settings


class BaseAgent:
    """Base class for all interview agents."""
    
    def __init__(self, name: str, system_prompt: str, model: str = None):
        self.name = name
        self.system_prompt = system_prompt
        settings = get_settings()
        self.model = model or settings.llm_model
        genai.configure(api_key=settings.gemini_api_key)
        self.conversation_history: List[Dict] = []
    
    def add_message(self, role: str, content: str) -> None:
        """Add a message to conversation history."""
        self.conversation_history.append({
            "role": role,
            "content": content
        })
    
    def clear_history(self) -> None:
        """Clear conversation history."""
        self.conversation_history = []
    
    def call_llm(
        self, 
        messages: List[Dict], 
        temperature: float = 0.7,
        max_tokens: int = 2000
    ) -> str:
        """Make an LLM call with the given messages using Google Gemini."""
        try:
            # Build the conversation for Gemini
            chat_history = []
            
            # Add system prompt as first message
            chat_history.append({
                "role": "user",
                "parts": [self.system_prompt]
            })
            
            # Add conversation history
            for msg in messages:
                role = "model" if msg.get("role") == "assistant" else msg.get("role")
                chat_history.append({
                    "role": role,
                    "parts": [msg.get("content", "")]
                })
            
            # Create the model
            generation_config = {
                "temperature": temperature,
                "max_output_tokens": max_tokens,
            }
            
            model = genai.GenerativeModel(
                model_name=self.model,
                generation_config=generation_config
            )
            
            # Start chat and get response
            chat = model.start_chat(history=chat_history)
            response = chat.send_message(messages[-1].get("content", "") if messages else "")
            
            return response.text
        except Exception as e:
            return f"Error: {str(e)}"
    
    def get_response(
        self, 
        user_input: str, 
        context: Optional[Dict] = None,
        conversation_history: Optional[List[Dict]] = None
    ) -> str:
        """Get response from the agent - to be overridden by subclasses."""
        raise NotImplementedError("Subclasses must implement get_response")
    
    def get_system_prompt(self) -> str:
        """Get the agent's system prompt."""
        return self.system_prompt