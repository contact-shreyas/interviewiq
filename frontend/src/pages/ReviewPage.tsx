import { useInterviewStore } from '../store/interviewStore'
import { Download, RefreshCw } from 'lucide-react'

export function ReviewPage() {
  const { session, profile, resetSession } = useInterviewStore()

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-white">No session data available</div>
      </div>
    )
  }

  const averageScore = session.evaluations.length > 0
    ? session.evaluations.reduce((acc, eval_) => acc + eval_.overallScore, 0) / session.evaluations.length
    : 0
  const latestEvaluation = session.evaluations[session.evaluations.length - 1]
  const feedback = session.feedbackReport

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-400'
    if (score >= 60) return 'text-yellow-400'
    return 'text-red-400'
  }

  const handleNewInterview = () => {
    resetSession()
  }

  const handleDownloadReport = () => {
    const reportLines = [
      `InterviewIQ Report for ${profile.name || 'Candidate'}`,
      `Target role: ${profile.targetRole}`,
      `Overall score: ${Math.round(averageScore)}/100`,
      feedback ? `Readiness: ${feedback.overallReadiness}` : '',
      '',
      'Strengths',
      ...(feedback?.topStrengths.map((item) => `- ${item.title}: ${item.description}`) || []),
      '',
      'Improvement Areas',
      ...(feedback?.improvementAreas.map((item) => `- ${item.title}: ${item.description}`) || []),
      '',
      'Practice Recommendations',
      ...(feedback?.practiceRecommendations.map((item) => `- ${item}`) || []),
      '',
      'Transcript',
      ...session.turns.map((turn) => `${turn.role === 'interviewer' ? 'Interviewer' : profile.name}: ${turn.content}`),
    ].filter((line) => line !== null)

    const blob = new Blob([reportLines.join('\n')], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `interviewiq-report-${session.id}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-white mb-4">
            Interview Complete!
          </h1>
          <p className="text-slate-400 text-lg">
            Here's your performance summary
          </p>
        </div>

        {/* Overall Score */}
        <div className="bg-slate-800 rounded-2xl p-8 shadow-xl border border-slate-700 mb-8">
          <div className="text-center">
            <h2 className="text-slate-400 text-lg mb-2">Overall Score</h2>
            <div className={`text-6xl font-bold ${getScoreColor(averageScore)}`}>
              {Math.round(averageScore)}
            </div>
            <div className="text-slate-500 mt-2">out of 100</div>
          </div>
        </div>

        {/* Dimension Scores */}
        <div className="bg-slate-800 rounded-2xl p-8 shadow-xl border border-slate-700 mb-8">
          <h2 className="text-xl font-semibold text-white mb-6">Performance by Dimension</h2>
          
          {latestEvaluation ? latestEvaluation.scores.map((score) => (
            <div key={score.dimension} className="mb-4">
              <div className="flex justify-between text-slate-300 mb-2">
                <span>{score.dimension}</span>
                <span className={getScoreColor(score.score)}>{score.score}/100</span>
              </div>
              <div className="w-full bg-slate-700 rounded-full h-2">
                <div
                  className="bg-primary-500 h-2 rounded-full"
                  style={{ width: `${score.score}%` }}
                />
              </div>
              <p className="text-slate-400 text-sm mt-2">{score.feedback}</p>
            </div>
          )) : (
            <p className="text-slate-400">No evaluation scores were generated.</p>
          )}
        </div>

        {/* Coaching Feedback */}
        <div className="bg-slate-800 rounded-2xl p-8 shadow-xl border border-slate-700 mb-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-6">
            <h2 className="text-xl font-semibold text-white">Coaching Feedback</h2>
            {feedback && (
              <span className="px-3 py-1 rounded-full bg-primary-500/20 text-primary-300 text-sm font-medium">
                {feedback.overallReadiness}
              </span>
            )}
          </div>

          {feedback ? (
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-green-300 font-semibold mb-3">Top Strengths</h3>
                <div className="space-y-3">
                  {feedback.topStrengths.map((item) => (
                    <div key={item.title} className="rounded-lg bg-slate-900 p-4 border border-slate-700">
                      <div className="text-white font-medium">{item.title}</div>
                      <p className="text-slate-400 text-sm mt-1">{item.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-amber-300 font-semibold mb-3">Improvement Areas</h3>
                <div className="space-y-3">
                  {feedback.improvementAreas.map((item) => (
                    <div key={item.title} className="rounded-lg bg-slate-900 p-4 border border-slate-700">
                      <div className="text-white font-medium">{item.title}</div>
                      <p className="text-slate-400 text-sm mt-1">{item.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <h3 className="text-primary-300 font-semibold mb-3">Practice Recommendations</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {feedback.practiceRecommendations.map((item) => (
                    <div key={item} className="rounded-lg bg-slate-900 p-4 text-slate-300 border border-slate-700">
                      {item}
                    </div>
                  ))}
                </div>
              </div>

              {feedback.closingNote && (
                <p className="md:col-span-2 text-slate-300 bg-primary-500/10 border border-primary-500/20 rounded-lg p-4">
                  {feedback.closingNote}
                </p>
              )}
            </div>
          ) : (
            <p className="text-slate-400">No coaching feedback was generated.</p>
          )}
        </div>

        {/* Interview Transcript */}
        <div className="bg-slate-800 rounded-2xl p-8 shadow-xl border border-slate-700 mb-8">
          <h2 className="text-xl font-semibold text-white mb-6">Interview Transcript</h2>
          
          <div className="space-y-4">
            {session.turns.map((turn, index) => (
              <div key={index} className="border-l-2 border-slate-600 pl-4">
                <div className="text-xs text-slate-500 mb-1">
                  {turn.role === 'interviewer' ? 'Interviewer' : profile.name}
                </div>
                <p className="text-slate-300">{turn.content}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-4 justify-center">
          <button
            onClick={handleNewInterview}
            className="px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-lg flex items-center gap-2"
          >
            <RefreshCw className="w-5 h-5" />
            New Interview
          </button>
          <button
            onClick={handleDownloadReport}
            className="px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-lg flex items-center gap-2"
          >
            <Download className="w-5 h-5" />
            Download Report
          </button>
        </div>
      </div>
    </div>
  )
}
