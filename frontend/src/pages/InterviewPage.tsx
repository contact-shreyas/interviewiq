import { useState, useRef, useEffect } from 'react'
import { useInterviewStore } from '../store/interviewStore'
import {
  Clock,
  Mic,
  MicOff,
  Send,
  Square,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react'

type SpeechRecognitionConstructor = new () => SpeechRecognition

interface SpeechRecognitionAlternative {
  transcript: string
}

interface SpeechRecognitionResult {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternative
}

interface SpeechRecognitionResultList {
  length: number
  [index: number]: SpeechRecognitionResult
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number
  results: SpeechRecognitionResultList
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  onend: ((event: Event) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  abort: () => void
  start: () => void
  stop: () => void
}

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
}

export function InterviewPage() {
  const { session, profile, submitAnswer, endInterview, isLoading, error } = useInterviewStore()
  const [answer, setAnswer] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [speechError, setSpeechError] = useState<string | null>(null)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isAutoReadOn, setIsAutoReadOn] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [isCameraOn, setIsCameraOn] = useState(false)
  const [isStartingCamera, setIsStartingCamera] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recognitionRef = useRef<SpeechRecognition | null>(null)
  const baseAnswerRef = useRef('')
  const finalTranscriptRef = useRef('')
  const interimTranscriptRef = useRef('')
  const shouldSubmitSpeechRef = useRef(false)
  const isSubmittingSpeechRef = useRef(false)
  const silenceTimerRef = useRef<number | null>(null)
  const lastSpokenQuestionRef = useRef('')
  const candidateTurnCount = session?.turns.filter((turn) => turn.role === 'candidate').length || 0
  const targetTurnCount = 7
  const progressPercent = Math.min(100, Math.round((candidateTurnCount / targetTurnCount) * 100))
  const currentQuestion =
    [...(session?.turns || [])].reverse().find((turn) => turn.role === 'interviewer')?.content || ''
  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0
  const elapsedTime = `${Math.floor(elapsedSeconds / 60)
    .toString()
    .padStart(2, '0')}:${(elapsedSeconds % 60).toString().padStart(2, '0')}`

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [session?.turns])

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      recognitionRef.current?.abort()
      window.speechSynthesis?.cancel()
      if (silenceTimerRef.current) {
        window.clearTimeout(silenceTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (session?.status !== 'in_progress') {
      return
    }

    const intervalId = window.setInterval(() => {
      setElapsedSeconds((seconds) => seconds + 1)
    }, 1000)

    return () => window.clearInterval(intervalId)
  }, [session?.status])

  useEffect(() => {
    if (!isAutoReadOn || !currentQuestion || currentQuestion === lastSpokenQuestionRef.current) {
      return
    }

    lastSpokenQuestionRef.current = currentQuestion
    if (!('speechSynthesis' in window)) {
      setSpeechError('Text-to-speech is not supported in this browser.')
      return
    }

    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(currentQuestion)
    utterance.rate = 0.95
    utterance.pitch = 1
    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => {
      setIsSpeaking(false)
      setSpeechError('Could not read the question aloud.')
    }
    window.speechSynthesis.speak(utterance)
  }, [currentQuestion, isAutoReadOn])

  const speakQuestion = (text = currentQuestion) => {
    if (!text.trim()) {
      return
    }

    if (!('speechSynthesis' in window)) {
      setSpeechError('Text-to-speech is not supported in this browser.')
      return
    }

    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = 0.95
    utterance.pitch = 1
    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => {
      setIsSpeaking(false)
      setSpeechError('Could not read the question aloud.')
    }
    window.speechSynthesis.speak(utterance)
  }

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel()
    setIsSpeaking(false)
  }

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null

    if (videoRef.current) {
      videoRef.current.srcObject = null
    }

    setIsCameraOn(false)
    setIsStartingCamera(false)
  }

  const getCameraErrorMessage = (err: unknown) => {
    if (err instanceof DOMException) {
      if (err.name === 'NotAllowedError') {
        return 'Camera permission was blocked. Allow camera access in your browser settings and try again.'
      }

      if (err.name === 'NotFoundError') {
        return 'No camera was found on this device.'
      }

      if (err.name === 'NotReadableError') {
        return 'The camera is already in use by another app or browser tab.'
      }
    }

    return 'Could not start the camera. Check your device and browser permissions.'
  }

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access requires a supported browser on localhost or HTTPS. Open the app at http://127.0.0.1:5173 and try again.',
      )
      return
    }

    setIsStartingCamera(true)
    setCameraError(null)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })

      streamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }

      setIsCameraOn(true)
    } catch (err) {
      stopCamera()
      setCameraError(getCameraErrorMessage(err))
    } finally {
      setIsStartingCamera(false)
    }
  }

  const toggleCamera = async () => {
    if (isCameraOn || isStartingCamera) {
      stopCamera()
      return
    }

    await startCamera()
  }

  function clearSpeechSilenceTimer() {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
  }

  function buildDictatedAnswer(
    baseAnswer: string,
    finalTranscript: string,
    currentInterimTranscript = '',
  ) {
    return [baseAnswer, finalTranscript, currentInterimTranscript]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
  }

  async function submitAnswerText(answerText: string) {
    const trimmedAnswer = answerText.trim()

    if (!trimmedAnswer || isSubmittingSpeechRef.current) {
      return
    }

    isSubmittingSpeechRef.current = true

    try {
      await submitAnswer(trimmedAnswer)
      setAnswer('')
    } finally {
      isSubmittingSpeechRef.current = false
    }
  }

  function getSpeechErrorMessage(error: string) {
    if (error === 'not-allowed' || error === 'service-not-allowed') {
      return 'Microphone permission was blocked. Allow microphone access in your browser settings and try again.'
    }

    if (error === 'no-speech') {
      return 'No speech was detected. Click the microphone and speak your answer clearly.'
    }

    if (error === 'audio-capture') {
      return 'No microphone was found on this device.'
    }

    if (error === 'network') {
      return 'Speech recognition needs browser speech services. Check your connection and try again.'
    }

    return 'Could not start speech recognition. Try again in Chrome or Edge on localhost or HTTPS.'
  }

  function stopSpeechRecognition(submitCapturedAnswer = true) {
    shouldSubmitSpeechRef.current = submitCapturedAnswer
    clearSpeechSilenceTimer()

    if (!recognitionRef.current) {
      setIsRecording(false)
      return
    }

    try {
      if (submitCapturedAnswer) {
        recognitionRef.current.stop()
      } else {
        recognitionRef.current.abort()
      }
    } catch {
      recognitionRef.current = null
      setIsRecording(false)
    }

    if (!submitCapturedAnswer) {
      recognitionRef.current = null
      setIsRecording(false)
      setInterimTranscript('')
      interimTranscriptRef.current = ''
    }
  }

  function scheduleSpeechAutoSubmit() {
    clearSpeechSilenceTimer()

    silenceTimerRef.current = window.setTimeout(() => {
      stopSpeechRecognition(true)
    }, 2200)
  }

  async function startSpeechRecognition() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition

    if (!SpeechRecognition) {
      setSpeechError(
        'Speech-to-text is not supported in this browser. Use Chrome or Edge at http://127.0.0.1:5173.',
      )
      return
    }

    if (isLoading || recognitionRef.current) {
      return
    }

    setSpeechError(null)
    setInterimTranscript('')
    baseAnswerRef.current = answer.trim()
    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    shouldSubmitSpeechRef.current = true

    const recognition = new SpeechRecognition()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = navigator.language || 'en-US'

    recognition.onresult = (event) => {
      let finalTranscript = ''
      let currentInterimTranscript = ''

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        const transcript = result[0]?.transcript.trim() || ''

        if (!transcript) {
          continue
        }

        if (result.isFinal) {
          finalTranscript += `${transcript} `
        } else {
          currentInterimTranscript += `${transcript} `
        }
      }

      if (finalTranscript.trim()) {
        finalTranscriptRef.current = buildDictatedAnswer(
          finalTranscriptRef.current,
          finalTranscript,
        )
      }

      interimTranscriptRef.current = currentInterimTranscript.trim()
      setInterimTranscript(interimTranscriptRef.current)
      setAnswer(
        buildDictatedAnswer(
          baseAnswerRef.current,
          finalTranscriptRef.current,
          interimTranscriptRef.current,
        ),
      )
      scheduleSpeechAutoSubmit()
    }

    recognition.onerror = (event) => {
      clearSpeechSilenceTimer()

      if (event.error === 'aborted') {
        return
      }

      shouldSubmitSpeechRef.current = false
      setSpeechError(getSpeechErrorMessage(event.error))
    }

    recognition.onend = async () => {
      clearSpeechSilenceTimer()
      recognitionRef.current = null
      setIsRecording(false)
      setInterimTranscript('')

      const dictatedAnswer = buildDictatedAnswer(
        baseAnswerRef.current,
        finalTranscriptRef.current,
        interimTranscriptRef.current,
      )
      interimTranscriptRef.current = ''

      if (shouldSubmitSpeechRef.current) {
        await submitAnswerText(dictatedAnswer)
      }
    }

    try {
      recognitionRef.current = recognition
      recognition.start()
      setIsRecording(true)
    } catch {
      recognitionRef.current = null
      setIsRecording(false)
      setSpeechError('Could not start the microphone. Stop any active recording and try again.')
    }
  }

  async function toggleSpeechRecognition() {
    if (isRecording) {
      stopSpeechRecognition(true)
      return
    }

    await startSpeechRecognition()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    stopSpeechRecognition(false)
    await submitAnswerText(answer)
  }

  const handleEnd = async () => {
    if (window.confirm('Are you sure you want to end the interview?')) {
      stopSpeaking()
      stopSpeechRecognition(false)
      stopCamera()
      await endInterview()
    }
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-white">Loading session...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen py-6 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex flex-col gap-4 mb-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">{profile.targetRole}</h1>
            <p className="text-slate-400">Interview with {profile.name}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-slate-300">
              Turn {candidateTurnCount}/{targetTurnCount}
            </div>
            <div className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-slate-300 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              {elapsedTime}
            </div>
            <button
              onClick={() => setIsAutoReadOn((value) => !value)}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${
                isAutoReadOn
                  ? 'bg-primary-600 text-white'
                  : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
              }`}
            >
              Auto-read {isAutoReadOn ? 'On' : 'Off'}
            </button>
          </div>
          <button
            onClick={handleEnd}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg flex items-center gap-2"
          >
            <Square className="w-4 h-4" />
            End Interview
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 p-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400">
            {error}
          </div>
        )}

        {cameraError && (
          <div className="mb-4 p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg text-amber-200">
            {cameraError}
          </div>
        )}

        {speechError && (
          <div className="mb-4 p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg text-amber-200">
            {speechError}
          </div>
        )}

        {/* Progress */}
        <div className="bg-slate-800 rounded-2xl p-4 shadow-xl border border-slate-700 mb-6">
          <div className="flex justify-between text-sm text-slate-300 mb-2">
            <span>Interview progress</span>
            <span>{progressPercent}%</span>
          </div>
          <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden">
            <div className="bg-primary-500 h-2 rounded-full" style={{ width: `${progressPercent}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Target length is 5-7 substantive candidate answers.
          </p>
        </div>

        {/* Camera Preview */}
        <div className="bg-slate-800 rounded-2xl p-4 shadow-xl border border-slate-700 mb-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-white font-semibold">Camera Preview</h2>
              <p className="text-sm text-slate-400">
                {isCameraOn ? 'Camera is active' : 'Camera is off'}
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                isCameraOn ? 'bg-green-500/20 text-green-300' : 'bg-slate-700 text-slate-300'
              }`}
            >
              {isStartingCamera ? 'Starting...' : isCameraOn ? 'Live' : 'Off'}
            </span>
          </div>
          <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-950 border border-slate-700">
            <video
              ref={videoRef}
              className={`h-full w-full object-cover transition-opacity ${
                isCameraOn ? 'opacity-100' : 'opacity-0'
              }`}
              autoPlay
              muted
              playsInline
            />
            {!isCameraOn && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-500">
                <VideoOff className="h-10 w-10" />
                <p className="text-sm">Turn on your camera to preview video.</p>
              </div>
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div className="bg-slate-800 rounded-2xl p-6 shadow-xl border border-slate-700 mb-6">
          {currentQuestion && (
            <div className="mb-4 flex flex-col gap-3 rounded-xl border border-primary-500/20 bg-primary-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-primary-200">
                  Current Question
                </div>
                <p className="mt-1 text-sm text-slate-200">{currentQuestion}</p>
              </div>
              <button
                type="button"
                onClick={() => (isSpeaking ? stopSpeaking() : speakQuestion())}
                className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white hover:bg-slate-700 flex items-center justify-center gap-2"
              >
                {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                {isSpeaking ? 'Stop' : 'Read'}
              </button>
            </div>
          )}

          <div className="space-y-4 mb-4 max-h-[500px] overflow-y-auto">
            {session.turns.map((turn, index) => (
              <div
                key={index}
                className={`flex ${turn.role === 'candidate' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] px-4 py-3 rounded-lg ${
                    turn.role === 'candidate'
                      ? 'bg-primary-600 text-white'
                      : 'bg-slate-700 text-slate-200'
                  }`}
                >
                  <p className="text-sm">{turn.content}</p>
                  <p className="text-xs mt-1 opacity-60">
                    {new Date(turn.timestamp).toLocaleTimeString()}
                  </p>
                </div>
              </div>
            ))}
            
            {/* Current AI response */}
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-slate-700 text-slate-200 px-4 py-3 rounded-lg">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
            <textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder={isRecording ? 'Listening... speak your answer' : 'Type your answer...'}
              className="min-h-24 w-full resize-y px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
              disabled={isLoading}
            />
              <div className="mt-2 flex justify-between text-xs text-slate-500">
                <span>{wordCount} words</span>
                <button
                  type="button"
                  onClick={() => setAnswer('')}
                  className="hover:text-slate-300 disabled:opacity-40"
                  disabled={!answer.trim() || isLoading}
                >
                  Clear answer
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={isLoading || !answer.trim()}
              className="px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>

          {isRecording && (
            <div className="mt-3 rounded-lg border border-primary-500/30 bg-primary-500/10 px-4 py-3 text-sm text-primary-100">
              Listening. Pause for a moment and your answer will be submitted automatically.
              {interimTranscript && (
                <span className="block mt-1 text-primary-200">Heard: {interimTranscript}</span>
              )}
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="flex items-center justify-center gap-4">
          <button
            onClick={toggleSpeechRecognition}
            disabled={isLoading && !isRecording}
            title={isRecording ? 'Stop and submit answer' : 'Speak your answer'}
            className={`p-4 rounded-full disabled:opacity-50 disabled:cursor-not-allowed ${
              isRecording 
                ? 'bg-red-600 hover:bg-red-700' 
                : 'bg-slate-700 hover:bg-slate-600'
            } text-white`}
          >
            {isRecording ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>
          <button
            onClick={toggleCamera}
            disabled={isStartingCamera}
            className={`p-4 rounded-full disabled:opacity-50 disabled:cursor-not-allowed ${
              isCameraOn
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-slate-700 hover:bg-slate-600'
            } text-white`}
          >
            {isCameraOn ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
          </button>
        </div>
      </div>
    </div>
  )
}
