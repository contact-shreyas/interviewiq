import { useState } from 'react'
import { useInterviewStore } from '../store/interviewStore'
import { TARGET_ROLES, EXPERIENCE_LEVELS, FOCUS_AREAS } from '../data/constants'

export function SetupPage() {
  const { profile, setProfile, startInterview, isLoading, error } = useInterviewStore()
  const [skillInput, setSkillInput] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await startInterview()
  }

  const addSkill = () => {
    if (skillInput.trim() && !profile.skills.includes(skillInput.trim())) {
      setProfile({ skills: [...profile.skills, skillInput.trim()] })
      setSkillInput('')
    }
  }

  const removeSkill = (skill: string) => {
    setProfile({ skills: profile.skills.filter(s => s !== skill) })
  }

  const toggleFocusArea = (area: string) => {
    if (profile.focusAreas.includes(area)) {
      setProfile({ focusAreas: profile.focusAreas.filter(f => f !== area) })
    } else {
      setProfile({ focusAreas: [...profile.focusAreas, area] })
    }
  }

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-white mb-4">
            InterviewIQ
          </h1>
          <p className="text-slate-400 text-lg">
            AI-Powered Mock Interview Coach
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="bg-slate-800 rounded-2xl p-8 shadow-xl border border-slate-700">
          {error && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400">
              {error}
            </div>
          )}

          {/* Name */}
          <div className="mb-6">
            <label className="block text-slate-300 text-sm font-medium mb-2">
              Your Name
            </label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => setProfile({ name: e.target.value })}
              className="w-full px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
              placeholder="Enter your name"
              required
            />
          </div>

          {/* Email */}
          <div className="mb-6">
            <label className="block text-slate-300 text-sm font-medium mb-2">
              Email Address
            </label>
            <input
              type="email"
              value={profile.email}
              onChange={(e) => setProfile({ email: e.target.value })}
              className="w-full px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
              placeholder="you@example.com"
              required
            />
          </div>

          {/* Target Role */}
          <div className="mb-6">
            <label className="block text-slate-300 text-sm font-medium mb-2">
              Target Role
            </label>
            <select
              value={profile.targetRole}
              onChange={(e) => setProfile({ targetRole: e.target.value })}
              className="w-full px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
              required
            >
              <option value="">Select a role</option>
              {TARGET_ROLES.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </select>
          </div>

          {/* Background */}
          <div className="mb-6">
            <label className="block text-slate-300 text-sm font-medium mb-2">
              Background / Resume Snippet
            </label>
            <textarea
              value={profile.background}
              onChange={(e) => setProfile({ background: e.target.value })}
              className="min-h-28 w-full resize-y px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
              placeholder="Optional: 2-3 lines about your experience, projects, or target interview context"
            />
          </div>

          {/* Experience Level */}
          <div className="mb-6">
            <label className="block text-slate-300 text-sm font-medium mb-2">
              Experience Level
            </label>
            <div className="grid grid-cols-3 gap-3">
              {EXPERIENCE_LEVELS.map((level) => (
                <button
                  key={level.value}
                  type="button"
                  onClick={() => setProfile({ experienceLevel: level.value })}
                  className={`px-4 py-3 rounded-lg text-sm font-medium transition-all ${
                    profile.experienceLevel === level.value
                      ? 'bg-primary-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {level.label}
                </button>
              ))}
            </div>
          </div>

          {/* Skills */}
          <div className="mb-6">
            <label className="block text-slate-300 text-sm font-medium mb-2">
              Your Skills
            </label>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
                className="flex-1 px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
                placeholder="Type a skill and press Enter"
              />
              <button
                type="button"
                onClick={addSkill}
                className="px-4 py-3 bg-slate-700 text-white rounded-lg hover:bg-slate-600"
              >
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.skills.map((skill) => (
                <span
                  key={skill}
                  className="px-3 py-1 bg-primary-500/20 text-primary-400 rounded-full text-sm flex items-center gap-2"
                >
                  {skill}
                  <button
                    type="button"
                    onClick={() => removeSkill(skill)}
                    className="hover:text-white"
                  >
                    x
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Focus Areas */}
          <div className="mb-8">
            <label className="block text-slate-300 text-sm font-medium mb-2">
              Focus Areas (select multiple)
            </label>
            <div className="grid grid-cols-2 gap-3">
              {FOCUS_AREAS.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => toggleFocusArea(area)}
                  className={`px-4 py-3 rounded-lg text-sm font-medium transition-all text-left ${
                    profile.focusAreas.includes(area)
                      ? 'bg-primary-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {area}
                </button>
              ))}
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-4 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Starting Interview...
              </span>
            ) : (
              'Start Interview'
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
