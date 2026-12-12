# HTML Chapter 1 — Interactive Exam Trainer

A self-contained interactive practice website based on the supplied 87-slide HTML5 lecture. It follows the four question formats described by the instructor:

1. Circle the Correct Answer (MCQ)
2. Complete the Code
3. Find the Error and Correct It
4. Write Code

## Study features

- 67 multiple-choice questions with instant feedback, explanations, topic filtering, shuffle, and score tracking.
- Code-completion exercises with model answers.
- Error-correction exercises with corrected examples and explanations.
- Write-code prompts with model solutions.
- Quick Review checklist grouped by the original slide ranges.
- Responsive dark interface.

## Analytics: collect consented student activity

The repository includes an optional Supabase analytics integration.

Once configured, and only after a visitor accepts the consent prompt, the website can record:

- Page visits and pseudonymous browser-profile IDs.
- Which practice sections visitors open.
- MCQ question, selected answer, expected answer, and correct/incorrect result.
- When a code exercise is opened, when the visitor starts typing, and when an answer is revealed.
- Code answers explicitly submitted with the **Submit my answer for review** button, including the submitted text and the model answer for comparison.
- Owner review grades for code submissions: unreviewed, correct, incorrect, or partially correct, with optional feedback.
- Optional nickname or participant code. It should not be a real name, email address, or other identifying information.

The tracking code does not collect IP addresses, device fingerprints, passwords, or keystrokes. Free-text code answers are not uploaded while typing; the visitor must explicitly submit them.

**Important identity limitation:** the random visitor ID is stored in the browser's local storage. It identifies a browser profile, not a verified real-world person. The same student using another browser/device may be counted separately; multiple people sharing one browser profile may appear as one participant.

### 1. Create a Supabase project

Create a project in Supabase. In the Supabase SQL Editor, run:

`supabase/schema.sql`

This creates the analytics tables and Row Level Security (RLS) policies. Public visitors can insert consented activity records, but they cannot read the collected records. Only approved dashboard administrators can read analytics.

**Important for newer Supabase projects:** after running the SQL, open **Integrations → Data API → Settings**. Ensure `public` is an exposed schema and explicitly expose these five tables to the Data API: `participants`, `page_visits`, `activity_events`, `mcq_answers`, and `exercise_attempts`. Recent Supabase projects no longer automatically expose newly created tables; SQL grants and RLS are still required too.

### 2. Configure the website

Open `analytics-config.js` and replace the placeholders:

```js
window.HTML_ANALYTICS_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT_ID.supabase.co",
  supabaseAnonKey: "YOUR_SUPABASE_ANON_PUBLIC_KEY"
};
```

Get these two values from your Supabase project's API settings.

The anon/public key is intended for frontend use **with RLS enabled**. Never use or publish a Supabase `service_role` key in browser code or this repository.

### 3. Create your private dashboard account

In Supabase, open **Authentication → Users** and create an account for yourself. Do not enable public sign-ups just for this dashboard.

Then run this SQL separately in the SQL Editor, replacing the email with your dashboard login:

```sql
insert into public.analytics_admins(user_id)
select id
from auth.users
where email = 'YOUR_ADMIN_EMAIL'
on conflict do nothing;
```

Only user IDs manually added to `analytics_admins` can read analytics data.

### 4. Publish / deploy

The site is static and works with GitHub Pages:

- Keep `index.html`, `analytics.js`, and `analytics-config.js` in the repository root.
- Keep `admin.html` in the same root.
- Ensure GitHub Pages is enabled for the `main` branch and root folder.

Public study site: `https://khaledotoom.github.io/html-chapter-1-exam-trainer/`

Private owner dashboard: `https://khaledotoom.github.io/html-chapter-1-exam-trainer/admin.html`

The dashboard requires your Supabase email/password and admin membership. The dashboard URL is not a substitute for authentication; RLS is the actual access control.

## Dashboard metrics

The private dashboard shows:

- Total recorded page visits.
- Unique browser profiles.
- MCQ submissions, correct answers, incorrect answers, and accuracy.
- Section opens (MCQ, Complete Code, Error Correction, Write Code, Quick Review).
- Per-question correctness.
- Participant-level activity summaries.
- Individual MCQ answers and submitted code responses.
- Quiz-session score summaries (correct, incorrect, and percentage).
- Code exercise opens, first typing activity, and model-answer reveals.
- Manual owner grading of submitted code as correct, incorrect, or partially correct, with feedback.
- CSV export for loaded answer and code-attempt records.

Some detailed tables display the latest bounded batch of records for performance. The headline visit and MCQ totals use database counts. Event and detailed per-person/session summaries are calculated from the most recent loaded records.

**Code grading limitation:** the automatic "Exact text match" indicator compares the submitted code with the model answer after whitespace normalization. It is not a semantic code grader. Use the private dashboard to inspect the submitted code and manually mark it Correct, Incorrect, or Partially correct.

## Run locally

Open `index.html` in a modern browser. No build step or package installation is required. Supabase analytics requires an internet connection and a configured Supabase project; the quiz remains usable without analytics.

## Privacy and data handling

- Visitors can accept or decline analytics. Declining leaves the practice website usable without sending tracked quiz answers.
- The site stores a random browser ID in local storage and a session ID in session storage.
- MCQ selections are recorded after consent.
- Code text is recorded only after the explicit submit action.
- The owner dashboard can view submitted answers and code. Tell participants this before asking them to use the site.
- Avoid collecting real names, emails, student IDs, passwords, or sensitive personal data.
- You are responsible for the privacy notice, retention period, and any consent requirements applicable to your use.

## Files

- `index.html` — interactive study website.
- `analytics.js` — consent prompt and event/answer collection.
- `analytics-config.js` — public Supabase URL and anon key placeholders.
- `admin.html` — authenticated owner analytics dashboard with session scores and manual code grading.
- `supabase/schema.sql` — tables, indexes, and RLS policies.

## Academic content

Questions are practice questions based on the lecture, not guaranteed copies of the instructor's exam. The source slide deck remains the authority for course content.
