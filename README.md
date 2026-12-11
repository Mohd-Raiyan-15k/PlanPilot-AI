<p align="center">
  <img src="planpilot.png" alt="My Banner" width="100%">
</p>

# PlanPilot AI

**A team project-management workspace with task ownership, deadline reminders, activity history, and AI-assisted planning.**

PlanPilot AI helps teams turn projects into trackable work. Admins manage the team and assign work; employees manage their own tasks. A responsive Kanban board, project dashboard, and activity feed keep progress visible.

> **Live demo:** Add your public URL here after deployment.

## Product highlights

- **Project dashboard:** task totals, current status, overdue work, upcoming deadlines, project shortcuts, and recent activity.
- **Kanban task board:** drag assigned tasks between To do, In progress, and Done.
- **Task ownership:** admins can assign work to any project member; employees can assign work to themselves.
- **Deadline tracking:** set due dates, see overdue and upcoming work, and open a schedule across projects.
- **Activity history:** track task creation, status and assignment changes, comments, AI-generated subtasks, and project membership updates.
- **Admin and employee roles:** admins manage accounts and reset passwords; employees can edit their own account.
- **Safer account removal:** employee-owned projects transfer to the deleting admin, assigned tasks become unassigned, and comments remain attributed to “Former employee.”
- **AI assistance:** summarize project status and break a task into subtasks. Rule-based fallback keeps core flows usable without an API key.
- **Light and dark themes:** theme preference and the last opened project are saved in the browser.

## Screens

The workspace includes a dashboard, projects directory, project boards, schedule, activity stream, team view, account settings, and an admin user-management page.

## Technology

| Layer              | Stack                                                       |
| ------------------ | ----------------------------------------------------------- |
| Frontend           | React 18, Vite, Tailwind CSS                                |
| Core API           | Django 5, Django REST Framework, Simple JWT                 |
| Database           | SQLite for local development; MySQL 8 for Docker deployment |
| AI service         | FastAPI, optional Anthropic API integration                 |
| Production serving | Gunicorn, WhiteNoise, Nginx, Caddy, Docker Compose          |
| Automation         | GitHub Actions for backend checks and frontend builds       |

## Architecture

```mermaid
flowchart LR
    Browser[Browser] -->|HTTPS| Caddy[Caddy: TLS]
    Caddy --> Nginx[Nginx: React app and API proxy]
    Nginx -->|/api| Django[Django REST API]
    Django --> MySQL[(MySQL)]
    Django -->|AI requests| FastAPI[FastAPI AI service]
    FastAPI -. optional .-> Anthropic[Anthropic API]
```

## Run locally on Windows

Requirements: Python 3.10+, Node.js 20+, npm. Open three PowerShell terminals from the repository folder.

### 1. Backend

```powershell
cd backend
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver
```

If you do not have the virtual environment yet, create it and install dependencies first:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

Create the first admin account in another backend terminal:

```powershell
cd backend
.\venv\Scripts\python.exe manage.py createsuperuser
```

### 2. AI service

```powershell
cd ai_service
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn main:app --port 8001 --reload
```

Set `ANTHROPIC_API_KEY` in the environment if you want Anthropic-powered responses. Without it, the service uses its built-in fallback.

### 3. Frontend

```powershell
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The Vite server proxies `/api` requests to Django on port 8000.

## Docker development

Install Docker Desktop, then run from the repository root:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Create the first admin account:

```powershell
docker compose exec backend python manage.py createsuperuser
```

Open [http://localhost:5173](http://localhost:5173). Docker Compose runs migrations on backend startup.

## Deploy to a Linux VPS with HTTPS

The production Compose stack runs MySQL, Gunicorn, the AI service, an Nginx React build, and Caddy for automatic HTTPS. You need an Ubuntu VPS with Docker Compose, a domain name, DNS `A` records pointing to the VPS, and inbound ports **80** and **443** open.

1. Clone the repository on the VPS and create the deployment environment file:

   ```bash
   cp .env.example .env
   ```

2. Edit `.env`. Replace the example domain and every sample password. Generate a new Django secret key:

   ```bash
   python3 -c 'import secrets; print(secrets.token_urlsafe(64))'
   ```

   Set `DOMAIN`, `SECRET_KEY`, `ALLOWED_HOSTS`, and `CSRF_TRUSTED_ORIGINS`. For example, for `planpilot.example.com`:

   ```dotenv
   DOMAIN=planpilot.example.com
   SECRET_KEY=paste-the-generated-value-here
   ALLOWED_HOSTS=planpilot.example.com
   CSRF_TRUSTED_ORIGINS=https://planpilot.example.com
   MYSQL_ROOT_PASSWORD=use-a-unique-long-password
   MYSQL_PASSWORD=use-another-unique-long-password
   ```

   `ANTHROPIC_API_KEY` is optional. Keep the `.env` file private and out of Git.

3. Start the production stack from the repository root:

   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```

   Migrations and static collection run when the backend starts. Caddy requests and renews the TLS certificate after DNS points to the server.

4. Create the first administrator and open your domain:

   ```bash
   docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser
   docker compose -f docker-compose.prod.yml ps
   docker compose -f docker-compose.prod.yml logs -f backend caddy
   ```

   Visit `https://planpilot.example.com` (using your configured domain). Check `/api/health/` if you need to verify the API container.

**Before publishing:** replace all sample credentials, use a unique `SECRET_KEY`, keep `.env` private, and configure regular backups for the `dbdata` volume. A successful local build does not create a public deployment by itself; DNS and a reachable VPS are required.

## Roles and access

| Capability                           |                           Employee |   Admin / Superuser |
| ------------------------------------ | ---------------------------------: | ------------------: |
| View projects they belong to         |                                Yes |        All projects |
| Assign tasks                         |                          Self only |  Any project member |
| Start or complete an unassigned task |                                 No | No; assign it first |
| Update another employee’s task       |                                 No |                 Yes |
| View or manage the user directory    |                                 No |                 Yes |
| Change account details               |                        Own account |         Any account |
| Reset password                       | Own password with current password |  Set a new password |
| Delete employee account              |                                 No |                 Yes |

Passwords are never readable in the app. Admins can set a replacement password; employees must enter their current password to change theirs. Only a superuser can grant admin access.

## API overview

Authenticated API requests use `Authorization: Bearer <access-token>`.

| Method            | Endpoint                        | Description                                    |
| ----------------- | ------------------------------- | ---------------------------------------------- |
| `POST`            | `/api/auth/register/`           | Create an employee account                     |
| `POST`            | `/api/auth/login/`              | Obtain access and refresh tokens               |
| `GET`, `PATCH`    | `/api/auth/me/`                 | Read or update the signed-in user’s profile    |
| `GET`, `POST`     | `/api/users/`                   | Admin-only user list and account creation      |
| `PATCH`, `DELETE` | `/api/users/{id}/`              | Admin-only account update or employee deletion |
| `GET`, `POST`     | `/api/projects/`                | List or create accessible projects             |
| `GET`             | `/api/projects/{id}/activity/`  | Read recent project activity                   |
| `GET`             | `/api/projects/{id}/stats/`     | Read project task statistics                   |
| `GET`, `POST`     | `/api/tasks/`                   | List or create tasks                           |
| `PATCH`, `DELETE` | `/api/tasks/{id}/`              | Update or remove a task, subject to role rules |
| `GET`, `POST`     | `/api/tasks/{id}/comments/`     | Read or add task comments                      |
| `POST`            | `/api/tasks/{id}/ai/breakdown/` | Generate task subtasks                         |
| `GET`             | `/api/health/`                  | Liveness check                                 |

AI service docs in local mode: [http://localhost:8001/docs](http://localhost:8001/docs).

## Quality checks

Run from the repository root:

```powershell
cd backend
.\venv\Scripts\python.exe manage.py test core
.\venv\Scripts\python.exe manage.py makemigrations --check --dry-run
cd ..\frontend
npm ci
npm run build
```

GitHub Actions runs the backend tests, migration consistency check, and frontend production build on pushes and pull requests.

## Resume summary

**PlanPilot AI — Role-based AI project management platform**

Built a full-stack project management app using React, Django REST Framework, MySQL, and FastAPI. Implemented JWT authentication, admin/employee access controls, assignable Kanban tasks, deadline reminders, project activity history, responsive dashboards, and AI-assisted task planning. Containerized the production stack with Docker Compose, Nginx, Gunicorn, and automatic HTTPS through Caddy; added CI checks for tests, migrations, and frontend builds.

**Suggested resume bullets**

- Designed and built a multi-role project management platform with secure task assignment, account administration, and audit-friendly project activity history.
- Delivered responsive analytics dashboards, Kanban workflows, due-date alerts, and AI-powered task breakdowns across a React and Django REST architecture.
- Prepared a containerized VPS deployment with MySQL persistence, production static-file serving, health checks, and automatic TLS; validated changes with backend tests and frontend production builds.
