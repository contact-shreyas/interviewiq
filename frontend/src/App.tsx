import { SetupPage } from './pages/SetupPage'
import { InterviewPage } from './pages/InterviewPage'
import { ReviewPage } from './pages/ReviewPage'
import { useInterviewStore } from './store/interviewStore'

function App() {
  const { currentPage } = useInterviewStore()

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {currentPage === 'setup' && <SetupPage />}
      {currentPage === 'interview' && <InterviewPage />}
      {currentPage === 'review' && <ReviewPage />}
    </div>
  )
}

export default App
