# RecruitFlow

A multilingual recruiting CRM for managing vacancies, reviewing applicants and scheduling follow-ups. Explore the hiring funnel with **12 fictional candidates across four roles**, or start with an empty recruiter account.

**Next.js · React · TypeScript · NestJS · PostgreSQL · Prisma**

## Try a hiring workflow

1. Open **Candidates** in the guest workspace and search for Mia Chen. Review her profile and role.
2. On the Kanban board, move a candidate from Screening to Interview. Check how the pipeline counts and dashboard change.
3. Plan an interview in the calendar and add a follow-up task.
4. Open Settings, register and sign in. In the empty workspace choose **Preview demo candidates**, review the list and confirm **Import**. Refresh to verify the saved profiles.

The interface supports English, Ukrainian, Russian and Italian. The six pipeline stages are Applied, Screening, Interview, Offer, Hired and Rejected.

## Run locally

Use Node.js 24 LTS with npm. Open two terminals at the repository root.

### 1. Start the API and local database

~~~sh
cd backend
npm ci
node dev-accounts.mjs
~~~

The development launcher starts a persistent local PostgreSQL instance, generates Prisma Client, applies the migrations and checks authentication, workspace updates and attachments. Wait for **RecruitFlow accounts OK** and keep this terminal open. Ports 3011 and 53413–53415 must be available. Restarting the launcher rotates the session signing key, so sign in again after a restart.

### 2. Start the web app

~~~sh
cd frontend
npm ci
npm run dev
~~~

Open [localhost:3000](http://localhost:3000). The API checks this exact origin. If the status indicator is offline, check the [health endpoint](http://localhost:3011/api/health) and the first terminal.

## Data and privacy

| Feature | Storage |
| --- | --- |
| Guest candidates and vacancies | Current browser profile and origin |
| Signed-in candidates, vacancies, notes, stage history and attachments | PostgreSQL, scoped to the recruiter |
| Calendar and tasks | Browser storage, separated by account |

**Import from browser** reads records saved in the current browser profile. It skips duplicate email addresses, closed roles and invalid records. The demo preview uses only fictional profiles. Both flows require confirmation and leave the browser copy intact.

## Implementation notes

- React Hook Form and Zod validate profile inputs. The NestJS API validates incoming changes independently.
- Workspace writes use a revision check inside a database transaction. Reload after a conflict to see the latest version before retrying.
- Authentication uses HTTP-only session cookies backed by server-side session records. Passwords must be 15–128 characters long.
- Candidate attachments support PDF or DOCX resumes up to 5 MiB and JPEG or PNG photos up to 2 MiB.

This portfolio version is designed for local evaluation with synthetic data. The development launcher is for local use only. Calendar and task entries do not sync across devices.
