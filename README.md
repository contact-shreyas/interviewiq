# InterviewIQ - AI Mock Interview Coach

InterviewIQ is a working proof of concept for an AI mock interview coach. A candidate selects a target role, adds an optional background or resume snippet, chooses focus areas, completes a 5-7 turn interview, and receives structured feedback at the end.

## Features

- Multi-agent interview flow with distinct Interviewer, Evaluator, and Coach agents.
- Adaptive questioning based on the candidate's previous answer and evaluator signal.
- Multi-dimensional scoring across relevance, depth, communication, self-awareness, and role fit.
- Final coaching report with readiness, strengths, gaps, practice recommendations, and transcript.
- React interface with typed answers, speech-to-text answer capture, camera preview, and downloadable report.
- FastAPI backend with modular agents, Pydantic models, and REST endpoints.

## Architecture

```text
interviewiq/
  backend/
    agents/
      interviewer.py    # asks adaptive interview questions
      evaluator.py      # scores each answer silently
      coach.py          # generates final coaching report
      orchestrator.py   # coordinates agents and session state
    models/session.py   # Pydantic request, response, and session models
    prompts/            # system prompts for each agent
    routers/interview.py
    main.py
  frontend/
    src/pages/          # setup, interview, review screens
    src/services/api.ts # API adapter and frontend/backend model mapping
    src/store/          # Zustand interview state
```

## Agent Responsibilities

The Interviewer agent maintains the interviewer persona, asks one question at a time, handles edge cases such as vague or off-topic answers, and returns strict JSON for the next question.

The Evaluator agent is never shown to the candidate. It scores every answer from 0-10 across five dimensions and flags whether the next interviewer turn should probe deeper.

The Coach agent runs after the interview completes. It receives the transcript and evaluator outputs, then returns structured feedback: readiness, strengths, improvement areas, practice recommendations, and a closing note.

The Orchestrator creates sessions, stores turns, sends each answer to the Evaluator, passes evaluator signals back to the Interviewer, stops after roughly 5-7 turns, and asks the Coach for final feedback.

## Design Decisions And Tradeoffs

- The prototype uses in-memory session storage for speed. For production, replace it with Redis or a database.
- The backend uses Google Gemini through `google-generativeai`. The model is configurable via `LLM_MODEL`.
- Prompts force strict JSON for Interviewer and Evaluator because the app depends on parseable outputs.
- The frontend maps richer setup fields into the assignment-required `target_role`, `background`, and `focus_area` backend request.
- Speech-to-text uses the browser Web Speech API, so it works best in Chrome or Edge on localhost or HTTPS.
- RAG and web grounding are intentionally omitted because the assignment marks them optional and the POC focuses on agent orchestration.

## Setup

### Backend

```bash
cd interviewiq/backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Edit `.env` and set:

```env
GEMINI_API_KEY=your_gemini_api_key_here
LLM_MODEL=gemini-2.0-flash
HOST=0.0.0.0
PORT=8000
```

Run:

```bash
python main.py
```

### Frontend

```bash
cd interviewiq/frontend
npm install
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173`.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/v1/interview/start` | Start an interview |
| POST | `/api/v1/interview/respond` | Submit an answer and get next question or final feedback |
| POST | `/api/v1/interview/end/{id}` | Force-end an interview and generate feedback |
| GET | `/api/v1/interview/session/{id}` | Fetch session state |
| DELETE | `/api/v1/interview/session/{id}` | Delete session |

## Example Transcripts

- `backend/transcripts/strong-candidate.md`
- `backend/transcripts/weak-candidate.md`
- `backend/transcripts/edge-case-candidate.md`

## Verification

```bash
cd interviewiq/frontend
npm run build
npm run lint

cd ../
python -m compileall backend
```
