import axios from 'axios'
import type {
  CandidateProfile,
  DimensionScore,
  FeedbackReport,
  InterviewSession,
  Turn,
  TurnEvaluation,
} from '../store/interviewStore'

const API_BASE = '/api/v1'

const client = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
})

type BackendFocusArea = 'behavioral' | 'technical' | 'case' | 'mixed'

interface ApiEnvelope<T> {
  success: boolean
  data: T | null
  error: string | null
}

interface StartInterviewData {
  session_id: string
  opening_question: string
  turn_number: number
}

interface RespondData {
  next_question: string
  turn_number: number
  is_followup: boolean
  interview_complete: boolean
  feedback_report: string | null
  aggregate_scores: Record<string, number> | null
}

interface EndInterviewData {
  session_id: string
  interview_complete: boolean
  feedback_report: string
  aggregate_scores: Record<string, number> | null
}

interface BackendSessionData {
  session_id: string
  candidate: {
    target_role: string
    background: string
    focus_area: BackendFocusArea
  }
  turns: Array<{
    turn_number: number
    question: string
    answer: string | null
    evaluation: {
      scores: Record<string, { score: number; rationale: string }>
      overall_score: number
    } | null
  }>
  status: 'active' | 'completed'
  created_at: string
  feedback_report: string | null
  aggregate_scores: Record<string, number> | null
}

function unwrap<T>(envelope: ApiEnvelope<T>): T {
  if (!envelope.success || !envelope.data) {
    throw new Error(envelope.error || 'Request failed')
  }

  return envelope.data
}

function toBackendFocusArea(focusAreas: string[]): BackendFocusArea {
  if (focusAreas.length !== 1) {
    return 'mixed'
  }

  const focusArea = focusAreas[0].toLowerCase()

  if (
    focusArea.includes('behavioral') ||
    focusArea.includes('leadership') ||
    focusArea.includes('communication')
  ) {
    return 'behavioral'
  }

  if (focusArea.includes('problem')) {
    return 'case'
  }

  return 'technical'
}

function buildBackground(profile: CandidateProfile): string {
  return [
    `Name: ${profile.name || 'Not provided'}`,
    `Email: ${profile.email || 'Not provided'}`,
    `Background: ${profile.background || 'Not provided'}`,
    `Experience level: ${profile.experienceLevel}`,
    `Skills: ${profile.skills.length ? profile.skills.join(', ') : 'Not provided'}`,
    `Requested focus areas: ${
      profile.focusAreas.length ? profile.focusAreas.join(', ') : 'Not provided'
    }`,
  ].join('\n')
}

function parseFeedbackReport(report: string | null): FeedbackReport | null {
  if (!report) {
    return null
  }

  try {
    const parsed = JSON.parse(report) as {
      overall_readiness?: FeedbackReport['overallReadiness']
      top_strengths?: FeedbackReport['topStrengths']
      improvement_areas?: FeedbackReport['improvementAreas']
      practice_recommendations?: string[]
      closing_note?: string
    }

    return {
      overallReadiness: parsed.overall_readiness || 'Almost Ready',
      topStrengths: parsed.top_strengths || [],
      improvementAreas: parsed.improvement_areas || [],
      practiceRecommendations: parsed.practice_recommendations || [],
      closingNote: parsed.closing_note || '',
    }
  } catch {
    return {
      overallReadiness: 'Almost Ready',
      topStrengths: [],
      improvementAreas: [],
      practiceRecommendations: [report],
      closingNote: '',
    }
  }
}

function toStartRequest(profile: CandidateProfile) {
  return {
    target_role: profile.targetRole,
    background: buildBackground(profile),
    focus_area: toBackendFocusArea(profile.focusAreas),
  }
}

function createTurn(role: Turn['role'], content: string, timestamp = new Date().toISOString()): Turn {
  return {
    role,
    content,
    timestamp,
  }
}

function formatDimensionName(dimension: string): string {
  return dimension
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function toPercentScore(score: number): number {
  return Math.round(score <= 10 ? score * 10 : score)
}

function evaluationFromAggregate(
  aggregateScores: Record<string, number> | null,
  turnIndex: number,
): TurnEvaluation[] {
  if (!aggregateScores) {
    return []
  }

  const scores: DimensionScore[] = Object.entries(aggregateScores).map(([dimension, score]) => ({
    dimension: formatDimensionName(dimension),
    score: toPercentScore(score),
    feedback: `Average ${formatDimensionName(dimension).toLowerCase()} score`,
  }))

  const overallScore = scores.length
    ? Math.round(scores.reduce((total, score) => total + score.score, 0) / scores.length)
    : 0

  return [
    {
      turnIndex,
      scores,
      overallScore,
    },
  ]
}

function evaluationsFromBackendTurns(turns: BackendSessionData['turns']): TurnEvaluation[] {
  return turns.flatMap((turn) => {
    if (!turn.evaluation) {
      return []
    }

    return {
      turnIndex: turn.turn_number - 1,
      overallScore: toPercentScore(turn.evaluation.overall_score),
      scores: Object.entries(turn.evaluation.scores).map(([dimension, score]) => ({
        dimension: formatDimensionName(dimension),
        score: toPercentScore(score.score),
        feedback: score.rationale,
      })),
    }
  })
}

function sessionFromBackend(
  backendSession: BackendSessionData,
  fallbackProfile?: CandidateProfile,
): InterviewSession {
  const turns: Turn[] = backendSession.turns.flatMap((turn) => {
    const transcriptTurns = [createTurn('interviewer', turn.question, backendSession.created_at)]

    if (turn.answer) {
      transcriptTurns.push(createTurn('candidate', turn.answer, backendSession.created_at))
    }

    return transcriptTurns
  })

  return {
    id: backendSession.session_id,
    profile:
      fallbackProfile ||
      {
        name: '',
        email: '',
        targetRole: backendSession.candidate.target_role,
        background: backendSession.candidate.background,
        experienceLevel: 'mid',
        skills: [],
        focusAreas: [formatDimensionName(backendSession.candidate.focus_area)],
      },
    turns,
    evaluations:
      evaluationsFromBackendTurns(backendSession.turns).length > 0
        ? evaluationsFromBackendTurns(backendSession.turns)
        : evaluationFromAggregate(backendSession.aggregate_scores, turns.length - 1),
    feedbackReport: parseFeedbackReport(backendSession.feedback_report),
    status: backendSession.status === 'completed' ? 'completed' : 'in_progress',
    createdAt: backendSession.created_at,
    updatedAt: new Date().toISOString(),
  }
}

export const api = {
  async createSession(profile: CandidateProfile): Promise<InterviewSession> {
    const response = await client.post<ApiEnvelope<StartInterviewData>>(
      '/interview/start',
      toStartRequest(profile),
    )
    const data = unwrap(response.data)
    const timestamp = new Date().toISOString()

    return {
      id: data.session_id,
      profile,
      turns: [createTurn('interviewer', data.opening_question, timestamp)],
      evaluations: [],
      feedbackReport: null,
      status: 'in_progress',
      createdAt: timestamp,
      updatedAt: timestamp,
    }
  },

  async getSession(sessionId: string, profile?: CandidateProfile): Promise<InterviewSession> {
    const response = await client.get<ApiEnvelope<BackendSessionData>>(
      `/interview/session/${sessionId}`,
    )

    return sessionFromBackend(unwrap(response.data), profile)
  },

  async submitAnswer(session: InterviewSession, answer: string): Promise<InterviewSession> {
    const response = await client.post<ApiEnvelope<RespondData>>('/interview/respond', {
      session_id: session.id,
      answer,
    })
    const data = unwrap(response.data)
    const updatedAt = new Date().toISOString()
    const turns = [...session.turns, createTurn('candidate', answer, updatedAt)]

    if (!data.interview_complete && data.next_question) {
      turns.push(createTurn('interviewer', data.next_question, new Date().toISOString()))
    }

    return {
      ...session,
      turns,
      evaluations: data.aggregate_scores
        ? evaluationFromAggregate(data.aggregate_scores, turns.length - 1)
        : session.evaluations,
      feedbackReport: parseFeedbackReport(data.feedback_report),
      status: data.interview_complete ? 'completed' : 'in_progress',
      updatedAt,
    }
  },

  async endInterview(session: InterviewSession): Promise<InterviewSession> {
    const response = await client.post<ApiEnvelope<EndInterviewData>>(
      `/interview/end/${session.id}`,
    )
    const data = unwrap(response.data)

    return {
      ...session,
      evaluations: data.aggregate_scores
        ? evaluationFromAggregate(data.aggregate_scores, session.turns.length - 1)
        : session.evaluations,
      feedbackReport: parseFeedbackReport(data.feedback_report),
      status: 'completed',
      updatedAt: new Date().toISOString(),
    }
  },

  async getEvaluation(sessionId: string): Promise<InterviewSession> {
    return this.getSession(sessionId)
  },
}
