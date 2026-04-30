import { create } from 'zustand'
import { api } from '../services/api'

export type Page = 'setup' | 'interview' | 'review'

export interface CandidateProfile {
  name: string
  email: string
  targetRole: string
  background: string
  experienceLevel: string
  skills: string[]
  focusAreas: string[]
}

export interface Turn {
  role: 'candidate' | 'interviewer'
  content: string
  timestamp: string
}

export interface DimensionScore {
  dimension: string
  score: number
  feedback: string
}

export interface TurnEvaluation {
  turnIndex: number
  scores: DimensionScore[]
  overallScore: number
}

export interface FeedbackItem {
  title: string
  description: string
}

export interface FeedbackReport {
  overallReadiness: 'Ready' | 'Almost Ready' | 'Needs Work'
  topStrengths: FeedbackItem[]
  improvementAreas: FeedbackItem[]
  practiceRecommendations: string[]
  closingNote: string
}

export interface InterviewSession {
  id: string
  profile: CandidateProfile
  turns: Turn[]
  evaluations: TurnEvaluation[]
  feedbackReport: FeedbackReport | null
  status: 'setup' | 'in_progress' | 'completed'
  createdAt: string
  updatedAt: string
}

interface InterviewState {
  // Navigation
  currentPage: Page
  setCurrentPage: (page: Page) => void

  // Session data
  session: InterviewSession | null
  setSession: (session: InterviewSession | null) => void

  // Candidate profile
  profile: CandidateProfile
  setProfile: (profile: Partial<CandidateProfile>) => void

  // Interview state
  isLoading: boolean
  setIsLoading: (loading: boolean) => void
  error: string | null
  setError: (error: string | null) => void

  // Current turn
  currentTurn: Turn | null
  setCurrentTurn: (turn: Turn | null) => void

  // Actions
  startInterview: () => Promise<void>
  submitAnswer: (answer: string) => Promise<void>
  endInterview: () => Promise<void>
  resetSession: () => void
}

export const useInterviewStore = create<InterviewState>((set, get) => ({
  // Navigation
  currentPage: 'setup',
  setCurrentPage: (page) => set({ currentPage: page }),

  // Session data
  session: null,
  setSession: (session) => set({ session }),

  // Candidate profile
  profile: {
    name: '',
    email: '',
    targetRole: '',
    background: '',
    experienceLevel: 'mid',
    skills: [],
    focusAreas: [],
  },
  setProfile: (profile) => set((state) => ({ 
    profile: { ...state.profile, ...profile } 
  })),

  // Interview state
  isLoading: false,
  setIsLoading: (isLoading) => set({ isLoading }),
  error: null,
  setError: (error) => set({ error }),

  // Current turn
  currentTurn: null,
  setCurrentTurn: (currentTurn) => set({ currentTurn }),

  // Actions
  startInterview: async () => {
    const { profile, setIsLoading, setError, setSession, setCurrentPage } = get()
    setIsLoading(true)
    setError(null)

    try {
      const session = await api.createSession(profile)
      setSession(session)
      setCurrentPage('interview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start interview')
    } finally {
      setIsLoading(false)
    }
  },

  submitAnswer: async (answer: string) => {
    const { session, setIsLoading, setError, setSession, setCurrentPage } = get()
    if (!session) return

    setIsLoading(true)
    setError(null)

    try {
      const updatedSession = await api.submitAnswer(session, answer)
      setSession(updatedSession)

      if (updatedSession.status === 'completed') {
        setCurrentPage('review')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit answer')
    } finally {
      setIsLoading(false)
    }
  },

  endInterview: async () => {
    const { session, setIsLoading, setError, setSession, setCurrentPage } = get()
    if (!session) return

    setIsLoading(true)
    setError(null)

    try {
      const finalSession = await api.endInterview(session)
      setSession(finalSession)
      setCurrentPage('review')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to end interview')
    } finally {
      setIsLoading(false)
    }
  },

  resetSession: () => {
    set({
      session: null,
      currentPage: 'setup',
      currentTurn: null,
      error: null,
      profile: {
        name: '',
        email: '',
        targetRole: '',
        background: '',
        experienceLevel: 'mid',
        skills: [],
        focusAreas: [],
      },
    })
  },
}))
