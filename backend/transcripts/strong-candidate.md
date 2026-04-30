# Example Transcript - Strong Candidate

## Session

- Target role: Frontend Engineer Intern
- Background: Built two React projects, comfortable with JavaScript, TypeScript, and REST APIs.
- Focus area: Technical

## Transcript

**Interviewer**: Tell me about a frontend project you built and the main technical decision you made.

**Candidate**: I built a job tracker in React and TypeScript. The main decision was to keep server state separate from local UI state. API data stayed in a query layer, while filters and modal state stayed in component state. That made refetching predictable and reduced prop drilling.

**Interviewer**: Good separation. How would you handle a slow API in that app?

**Candidate**: I would show a loading skeleton for first load, cache successful responses, debounce filter requests, and use optimistic updates only for low-risk actions. For failures, I would keep the previous data visible and show a retry message instead of blanking the screen.

**Interviewer**: Suppose the filter UI becomes sluggish with thousands of jobs. What would you investigate?

**Candidate**: First I would profile before changing code. I would check whether rendering, filtering, or network calls are the bottleneck. If rendering is slow, I would virtualize the list. If filtering is slow, I would move filtering server-side or memoize derived results. If network is slow, I would paginate.

**Interviewer**: Can you explain the difference between controlled and uncontrolled inputs?

**Candidate**: Controlled inputs store the value in React state and update through `onChange`, which is useful for validation and dynamic UI. Uncontrolled inputs let the DOM hold the current value and read it through refs, which can be simpler for basic forms or file inputs.

**Interviewer**: Tell me about a bug you found late and how you fixed it.

**Candidate**: A form reset was clearing visible fields but not the validation state. Users saw old errors after starting a new entry. I added a shared reset function that cleared values, touched fields, and server error state together, then added a regression test for the reset flow.

**Interviewer**: Last question. What would you improve next in your frontend skills?

**Candidate**: I want to go deeper on accessibility and performance. I know the basics like labels and keyboard navigation, but I want to practice screen reader testing and measuring Core Web Vitals on real pages.

## Coaching Summary

- Readiness: Ready
- Strengths: Clear reasoning, practical tradeoffs, good debugging process.
- Gaps: Continue deepening accessibility and performance measurement.
- Practice: Build one accessible form flow, profile a large list, and explain tradeoffs aloud.
