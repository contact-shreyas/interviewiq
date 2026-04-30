"""
InterviewIQ - AI Mock Interview Coach
FastAPI Backend Entry Point
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os

from config import get_settings
from routers import interview

# Create FastAPI app
app = FastAPI(
    title="InterviewIQ API",
    description="AI Mock Interview Coach - Multi-Agent Interview System",
    version="1.0.0",
)

# Get settings
settings = get_settings()

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(interview.router, prefix="/api/v1", tags=["interview"])

# Health check endpoint
@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "InterviewIQ"}


@app.get("/")
async def root():
    return {
        "message": "Welcome to InterviewIQ API",
        "version": "1.0.0",
        "docs": "/docs"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=True
    )