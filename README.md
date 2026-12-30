<div align="center">

# SPORTCLUBX

### Beyond the Game.

**A full-stack sports club management platform for one club, multiple sports, and two connected experiences: members and administrators.**

[![Angular](https://img.shields.io/badge/Angular-22.3.3-DD0031?logo=angular&logoColor=white)](https://angular.dev/)
[![Django](https://img.shields.io/badge/Django-5.2-092E20?logo=django&logoColor=white)](https://www.djangoproject.com/)
[![Django REST Framework](https://img.shields.io/badge/Django%20REST-API-A30000)](https://www.django-rest-framework.org/)
[![MySQL](https://img.shields.io/badge/MySQL-Database-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Frontend-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

**[Explore Live Website](https://sport-club-x.vercel.app/)** · **[GitHub Repository](https://github.com/ghorpadeom14-code/SportClubX)** · **[API Health](https://sportclubx-api.onrender.com/api/v1/health/)**

</div>

![SportClubX homepage with cinematic sports hero and Beyond the Game branding](readme-images/01-homepage.png)

> **Demo hosting note:** The Django API runs on Render's free web-service tier. After 15 minutes without incoming traffic, the service can spin down; the next request can take about a minute to wake it. API-backed content may therefore load slowly on the first visit. See [Render's official explanation](https://render.com/docs/free). This does not mean every delay has the same cause.

---

## About SportClubX

**SportClubX** is a sports club management application built to bring sports discovery, facility reservations, coaching, events, memberships, and club administration into one connected system.

It is designed for **a single multi-sport club**, not a marketplace of unrelated clubs. Visitors can explore published offerings; registered members can manage their club activities; and authorized administrators can manage operational records through a dedicated portal.

The application combines a premium, responsive **Forest Volt** visual identity with an Angular frontend, a Django REST API, and a relational MySQL backend.

### At a glance

| Experience | What it provides |
| :-- | :-- |
| **Public website** | Sports, facilities, coaches, training programs, memberships, and events |
| **Member portal** | Personalized overview, facility reservations, training enrollments, event registrations, membership information, notifications, and profile management |
| **Admin portal** | Club dashboard, member and catalogue management, scheduling, booking operations, events, memberships, and financial-record views |
| **Primary Admin** | Protected administrator authority, including granting and revoking eligible members' Admin access |

## Contents

- [Product Highlights](#product-highlights)
- [Screenshots](#screenshots)
- [Features by Role](#features-by-role)
- [Admin Access & Role Management](#admin-access--role-management)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Local Development](#local-development)
- [Testing & Quality](#testing--quality)
- [Deployment](#deployment)
- [Future Development](#future-development)
- [Developer](#developer)

## Product Highlights

- **Dynamic sports discovery** — Published sports and related content are presented through searchable catalogues, filters, sorting, and pagination.
- **Featured Sports Explorer** — Expandable, image-led sport cards with interactive selection and access to sport details.
- **Facility booking workflows** — Members can browse available slots, make reservations, and access cancellation or rescheduling actions subject to application rules.
- **Training and events** — Members can explore programs, enroll or withdraw, register for events, and view their participation.
- **Membership management** — Plan discovery, benefit comparisons, and membership status information.
- **Dedicated club administration** — Management interfaces for club catalogues and day-to-day operations.
- **Controlled Admin access** — Administrator privileges are granted by authorized leadership rather than through public self-registration.
- **Responsive branded experience** — Cinematic sports visuals, Light/Dark/System themes, accessible interactions, and reduced-motion handling.

## Screenshots

*All images below are screenshots of the actual SportClubX application, not generated concept designs.*

### Discover sports

<table>
  <tr>
    <td width="50%"><img src="readme-images/02-sports-explorer.png" alt="Featured Sports Explorer with Badminton expanded" /><br /><strong>Featured Sports Explorer</strong></td>
    <td width="50%"><img src="readme-images/03-sports-catalogue.png" alt="Sports catalogue with sport cards and filters" /><br /><strong>Sports Catalogue</strong></td>
  </tr>
</table>

### Explore the club

<table>
  <tr>
    <td width="50%"><img src="readme-images/04-facilities.png" alt="Facility catalogue featuring badminton and cricket facilities" /><br /><strong>Facilities & Booking</strong></td>
    <td width="50%"><img src="readme-images/05-coaches.png" alt="Coach directory with profiles and specialties" /><br /><strong>Coaching Directory</strong></td>
  </tr>
  <tr>
    <td><img src="readme-images/06-memberships.png" alt="Gold, Platinum, and Silver memberships" /><br /><strong>Membership Plans</strong></td>
    <td><img src="readme-images/07-events.png" alt="Sports event cards with event details" /><br /><strong>Club Events</strong></td>
  </tr>
</table>

### Member experience

![SportClubX member overview showing membership, activity, training and quick actions](readme-images/09-member-dashboard.png)

<details>
<summary><strong>View facility booking and account registration screens</strong></summary>

<br />

| Member facility booking | Account registration |
| :--: | :--: |
| ![Member reservations and available booking slots](readme-images/10-member-bookings.png) | ![SportClubX account sign-up with Google and password options](readme-images/08-authentication.png) |

</details>

### Club administration

<table>
  <tr>
    <td width="50%"><img src="readme-images/11-admin-dashboard.png" alt="Admin dashboard with club operating metrics" /><br /><strong>Admin Overview</strong></td>
    <td width="50%"><img src="readme-images/12-admin-access.png" alt="Admin Management interface showing role overview and access-grant controls; personal details redacted" /><br /><strong>Admin Access Management</strong></td>
  </tr>
</table>

## Features by Role

### Public visitors

- Browse published sports and view sport-specific descriptions.
- Discover facilities, coaches, and training programs.
- Compare published membership plans and benefits.
- Explore club events and their details.
- Navigate the responsive website without a member account.

### Registered members

- Sign up and sign in using supported account credentials or Google authentication.
- View a personalized dashboard with membership and activity summaries.
- Manage personal profile information and account settings.
- Explore facility availability and book eligible time slots.
- View existing reservations, with cancellation and rescheduling workflows.
- Browse training programs and manage enrollments.
- Register for available events and manage registrations.
- View membership details, attendance information, and notifications.
- Access invoice and payment-record information where available.

### Club administrators

- View operational dashboard metrics.
- Access and manage member records according to assigned permissions.
- Manage published club catalogues: sports, facilities, coaches, programs, events, and membership offerings.
- Work with facility schedules, available slots, operating hours, and booking restrictions.
- Review and manage reservations and event participation.
- Access membership, invoice, and payment administration screens.

These are administrative and record-management features; **online payment gateway processing is not claimed as an implemented capability**.

## Admin Access & Role Management

SportClubX distinguishes between ordinary members and accounts authorized to perform club administration. The management interface includes **Primary Admin**, **Admin Manager**, and **Club Admin** role levels.

**How an existing member receives Admin access:**

1. The person registers or uses an existing member account and signs in to SportClubX with their own supported credentials.
2. Having an account does **not** automatically provide Admin permissions.
3. The **Primary Admin** uses the protected **Admin Management** interface to find an eligible member and grant the appropriate administrative access.
4. Administrative privileges can also be **revoked** by authorized leadership when access is no longer required.

Eligibility checks include an active member record, an enabled account, and verified Google identity, as shown in the Admin Management interface. Administrative authority is enforced by the backend; the portal's navigation alone does not establish permission.

> The Primary Admin is a protected account. This is **not** a public “sign up as Admin” system.

## Technology Stack

| Layer | Technology | Responsibility |
| :-- | :-- | :-- |
| Frontend | **Angular 22**, TypeScript, HTML, SCSS | Views, routes, UI components, forms, and client-side state |
| Reactive UI | Angular Signals, RxJS | Reactive rendering and asynchronous data handling |
| Motion | GSAP, CSS | Controlled interactive transitions and visual effects |
| Backend | **Python, Django 5.2**, Django REST Framework | Versioned APIs, permissions, validation, and business logic |
| Authentication | Django authentication, Simple JWT, Google Identity Services | Account login, identity integration, and authenticated requests |
| Database | **MySQL** (production) | Persistent relational club records |
| Frontend hosting | **Vercel** | Angular application and same-origin API forwarding |
| Backend hosting | **Render** | Django API web service |
| Database hosting | **Enzonic** | Managed production MySQL |

## System Architecture

```mermaid
flowchart TB
    V["Public Visitor"] --> UI["Angular Web Application"]
    M["Member"] --> UI
    A["Club Admin / Primary Admin"] --> UI
    G["Google Identity Services"] --> UI

    UI -->|"HTTPS · /api/v1/"| P["Vercel API Rewrite"]
    P --> API["Django REST Framework · Render"]
    API --> AUTH["Authentication · Permissions · Validation"]
    API --> LOGIC["Catalogue · Booking · Training · Events · Memberships"]
    AUTH --> DB[("MySQL · Enzonic")]
    LOGIC --> DB
```

**Architecture principles**

- The frontend communicates with **versioned REST/JSON APIs**, rather than accessing MySQL directly.
- Django handles authorization and domain validation for sensitive operations.
- The production frontend forwards `/api/v1/` requests to the Django API through its Vercel configuration.
- Published catalogue records are supplied through backend data rather than individually hardcoded into the frontend.
- Public, Member, and Admin views share a consistent design system while enforcing different access boundaries.

### Repository structure

```text
SportClubX/
├── backend/              # Django API, domain apps, settings, tests
├── frontend/             # Angular application and frontend tooling
├── database/             # Database-related project resources
├── docs/                 # Architecture and technical documentation
├── scripts/              # Project verification utilities
├── tests/                # Cross-application test resources
├── .github/              # Repository configuration
├── readme-images/        # Screenshots used in this README
└── README.md
```

## Local Development

### Prerequisites

- **Python 3.13** (the project's tested development environment)
- **Node.js** compatible with the Angular frontend (`^22.22.3`, `^24.15.0`, or `^26.0.0`)
- **npm**
- Git
- MySQL if you want to run the backend with MySQL locally; otherwise, the Django development settings default to SQLite.

### 1. Clone the repository

```bash
git clone https://github.com/ghorpadeom14-code/SportClubX.git
cd SportClubX
```

### 2. Set up the Django backend

In a PowerShell terminal at the repository root:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python backend/manage.py migrate
python backend/manage.py runserver 127.0.0.1:8000
```

**macOS/Linux (Bash alternative):**

```bash
python3 -m venv .venv && source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python backend/manage.py migrate
python backend/manage.py runserver 127.0.0.1:8000
```

The development backend is available at **http://127.0.0.1:8000/** and its health endpoint at **http://127.0.0.1:8000/api/v1/health/**.

For additional configuration, see [`backend/.env.example`](backend/.env.example). If you use a `backend/.env` file, keep credentials and secrets out of Git.

**Using MySQL locally:** Install the MySQL dependencies from `backend/requirements-mysql.txt` and configure the `SPORTCLUBX_DB_*` settings for an existing local MySQL database. Apply migrations to that database before testing authenticated workflows. Do not point a local development session at production.

### 3. Start the Angular frontend

In a **second** terminal:

```powershell
cd frontend
npm ci
npm start
```

Open **http://localhost:4200/**.

The Angular development configuration proxies `/api/v1/` to the local Django server. A fresh local database will not automatically contain the published catalogue data shown in production.

### 4. Build and test

Run from the `frontend/` directory:

```powershell
npm test
npm run build
```

For Django checks, run from the repository root with the Python environment activated:

```powershell
python backend/manage.py check
python backend/manage.py test
```

**Google Sign-In:** Google authentication requires a properly configured Google web client ID, authorized origins, and corresponding backend settings. Do not commit OAuth credentials or production secrets.

## Testing & Quality

The final UI refinement pass reported:

- **71 focused Angular tests passing** across the final verification runs.
- A successful Angular production build and Vercel postbuild/CSP verification.
- Responsive inspection at **320, 360, 390, 430, 768, 1024, 1366, and 1440 px**.
- Validation of the actual rendered Google Identity Services button at mobile widths.
- Verified visual asset integrity across the frontend build.

These are results from the final development review, **not a claim of a continuous public CI pipeline** or a completed independent security audit. Live Google OAuth completion and all production workflows should be checked with authorized accounts when needed.

## Deployment

| Component | Location |
| :-- | :-- |
| Angular website | [sport-club-x.vercel.app](https://sport-club-x.vercel.app/) |
| Django REST API | [sportclubx-api.onrender.com](https://sportclubx-api.onrender.com/) |
| API health check | [/api/v1/health/](https://sportclubx-api.onrender.com/api/v1/health/) |
| Production database | MySQL hosted on Enzonic |

**First-visit performance:** Render's free web services can sleep after 15 minutes without traffic. The next API request wakes the backend, which may take about a minute. Once the service is running, later requests generally avoid that cold-start delay. See the [Render free-tier documentation](https://render.com/docs/free).

## Future Development

The following are **potential enhancements**, not features represented as complete today:

- Integrated online payment gateway with verified transactions, reconciliation, and receipts.
- Deeper analytics and exportable operational/financial reports.
- More automated booking, event, and membership reminders.
- Member support-request and ticket workflows.
- Additional production observability, infrastructure scaling, and operational automation.

## Developer

<div align="center">

**Developed by Om S Ghorpade**

Computer Science Engineering · Data Science

[GitHub Profile](https://github.com/ghorpadeom14-code) · [Live SportClubX](https://sport-club-x.vercel.app/)

*SportClubX — Beyond the Game.*

</div>
