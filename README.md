# RecruitFlow

A multilingual recruiting CRM for managing vacancies, reviewing applicants and scheduling follow-ups. Explore the hiring funnel with **12 fictional candidates across four roles**, or start with an empty recruiter account.

**Next.js · React · TypeScript · NestJS · PostgreSQL · Prisma**

![Hiring overview in dark mode with 12 fictional candidates, a six-stage pipeline and upcoming interviews](docs/screenshots/RecruitFlow-Overview.jpg)

| Hiring pipeline | Recruiting analytics |
| --- | --- |
| [![Candidate cards grouped by stage](docs/screenshots/RecruitFlow-Pipeline.jpg)](docs/screenshots/RecruitFlow-Pipeline.jpg) | [![Candidate distribution by stage and vacancy](docs/screenshots/RecruitFlow-Analytics.jpg)](docs/screenshots/RecruitFlow-Analytics.jpg) |

These screenshots show the browser-only demo. Run the full app with [Docker Compose](#run-the-local-docker-demo) to try account security, PostgreSQL persistence and team access.

## Try a hiring workflow

1. Open **Candidates** in the guest workspace and search for Mia Chen. Review her profile and role.
2. On the Kanban board, move a candidate from Screening to Interview. Check how the pipeline counts and dashboard change.
3. Plan an interview in the calendar and add a follow-up task.
4. Open Settings, register and sign in. In the empty workspace choose **Preview demo candidates**, review the list and confirm **Import**. Refresh to verify the saved profiles.

The interface supports English, Ukrainian, Russian and Italian. The six pipeline stages are Applied, Screening, Interview, Offer, Hired and Rejected.

## Run the local Docker demo

With Node.js 24 and Docker Compose v2 installed, start Docker and run this from the project root.

~~~sh
node scripts/demo.mjs
~~~

On Windows you can also double-click Start-RecruitFlow.cmd. Wait for the ready message and open [RecruitFlow](http://localhost:3080). The first build downloads images, dependencies and fonts. If port 3080 is busy, stop the other service first.

Only the web container publishes a port, bound to the loopback interface. Next.js forwards /api to NestJS on the Compose network. The API applies Prisma migrations after PostgreSQL is ready. This local HTTP demo uses development cookies. Do not expose it to the internet or use personal data.

- Check status with `node scripts/demo.mjs status`.
- Stop the services with `node scripts/demo.mjs down` or Stop-RecruitFlow.cmd. The database volume persists across restarts.
- Keep `~/.recruitflow-demo/credentials.json` private. The launcher generates it on first use. Keep it with the local database and never upload it.
- The demo uses a separate PostgreSQL volume. Accounts and guest data from the development app on port 3000 are not copied. All demo copies use the same Compose project name on the same host.

## Run locally without Docker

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
| Signed-in calendar and tasks | PostgreSQL, scoped to the recruiter |
| Guest calendar and tasks | Current browser only |

**Import from browser** reads records saved in the current browser profile. It skips duplicate email addresses, closed roles and invalid records. The demo preview uses only fictional profiles. Both flows require confirmation and leave the browser copy intact.

## Implementation notes

- React Hook Form and Zod validate profile inputs. The NestJS API validates incoming changes independently.
- Workspace writes use a revision check inside a database transaction. Reload after a conflict to see the latest version before retrying.
- Authentication uses HTTP-only session cookies backed by server-side session records. Passwords must be 15–128 characters long.
- Candidate attachments support PDF or DOCX resumes up to 5 MiB and JPEG or PNG photos up to 2 MiB.

This portfolio version is designed for local evaluation with synthetic data. The development launcher is for local use only. Sign in on another device and refresh to see the latest saved schedule. Times are local wall-clock values with no timezone conversion. Guest schedules stay in the browser.

## Checking the release

Run `npm ci` in both directories. In the frontend run `npm run lint` and `npm run build`. In the backend run `node dev-accounts.mjs --check` and `npm run build`. The check uses a separate temporary Prisma development database and exits after testing accounts, workspace revisions, attachments and agenda changes. The GitHub workflow also runs `npm audit --omit=dev --audit-level=high`.

## Upgrading the calendar

Back up PostgreSQL and apply the checked-in migrations before starting the updated API. Deploy the API before the web app. For an existing account, open Calendar or Tasks in the original browser, review the old entries and confirm import. Imports process up to 50 entries per batch and leave the browser copy in place. Restore missing candidate links or resolve conflicting time slots before retrying. Verify from a second browser before retiring the old copy.

The API commits schedule edits with the workspace revision in a transaction. Candidate email changes cascade to the schedule. Removing a candidate detaches tasks and closes linked interviews, keeping their titles. Review retained titles when handling a deletion request.

## Hosting prerequisites

Use a same-site HTTPS frontend and API, a restricted database account, a random server-only JWT_SECRET of at least 32 characters, DATABASE_URL and the exact HTTPS FRONTEND_ORIGIN without a trailing slash. Set NODE_ENV=production and build the frontend with NEXT_PUBLIC_ACCOUNTS_API_URL pointing to the API base ending in /api. Terminate TLS at the hosting layer. Keep real applicant data out of the demo. File format checks do not replace malware scanning.

## Team access and account protection

Each new account administers its own workspace. In Settings, copy your ID and give it to the workspace owner through a trusted channel. The owner can grant access by ID, change an existing role by assigning the same ID again, or revoke it. Confirm the full ID with the recipient first. Sharing covers all vacancies in that workspace.

| Role | Permissions |
| --- | --- |
| Admin (owner) | Manage the workspace and team, inspect the latest 50 audit entries |
| Hiring Manager | Open a shared list of names, positions and stages in Settings |
| Recruiter | Same list and permission to change a stage |

Team members use Settings to open shared lists. Their personal dashboard remains separate. The audit records sign-ins, team access changes, workspace edits, shared stage changes and security updates. It is a recent activity view, not a complete compliance log.

Generate a single-use recovery key in Settings before losing access. Keep it offline. A new key replaces the old one. To enable two-factor login, add the setup secret to a TOTP app, then confirm with a six-digit code. Wait for a new code after each successful use. Resetting a password requires the recovery key and, when enabled, a current authenticator code. There is no email reset or lost-authenticator fallback. Security changes end other sessions.

This project is for fictional demo data. TOTP secrets and pending setup values are stored in the database. Before handling real applicants, implement protected secret storage, expired-session cleanup and a reviewed account recovery process. Run the integration check against the temporary database. It waits for the rate-limit window and the next TOTP interval.
