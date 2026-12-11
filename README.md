# SportClubX

*Beyond the Game.*

SportClubX is an independent Sports Club Management System for one club. Phase 01 delivers an Angular application with development route shells, a Django REST Framework liveness endpoint and the architecture for later phases. The administrative shells contain no privileged actions.

## Local development with PowerShell

Run each block from the SportClubX root, in a separate terminal. The verified environment uses Python 3.13.5, npm 11.11.0 and a project-local Node.js 24.23.0.

### Backend

```powershell
& .\.venv\Scripts\python.exe -X utf8 -m pip install -r .\backend\requirements.txt
& .\.venv\Scripts\python.exe -X utf8 .\backend\manage.py runserver 127.0.0.1:8000
```

Django uses loopback development settings by default. Run the API without database setup or migrations. See [Database](docs/DATABASE.md) for the custom user model gate.

### Frontend

On this Windows x64 workspace, the compatible runtime is under `.tools/`. If the runtime is missing, install it locally from the npm registry.

```powershell
npm.cmd install --prefix .tools --cache .cache\npm --no-save --package-lock=false --ignore-scripts --no-audit --no-fund node-win-x64@24.23.0
```

Select that runtime for the current terminal and start Angular.

```powershell
$nodePath = (Resolve-Path -LiteralPath '.tools\node_modules\node-win-x64\bin').Path
$npmCli = Join-Path (Split-Path -Parent (Get-Command npm.cmd).Source) 'node_modules\npm\bin\npm-cli.js'
$env:Path = "$nodePath;$env:Path"
node --version
& node $npmCli --prefix .\frontend --cache .cache\npm ci
& node $npmCli --prefix .\frontend start
```

The Windows npm launcher uses the Node.js executable beside it. These commands invoke npm through the selected local runtime. On a machine with a supported system installation, use `npm.cmd --prefix .\frontend ci` and `npm.cmd --prefix .\frontend start`. See [Angular’s compatibility table](https://angular.dev/reference/versions).

| Local URL | Purpose |
| --- | --- |
| [127.0.0.1:4200](http://127.0.0.1:4200/) | Angular development shell |
| `/auth`, `/member`, `/admin`, `/super-admin`, `/not-found` | Angular lazy-loaded development routes |
| [127.0.0.1:8000/api/v1/health/](http://127.0.0.1:8000/api/v1/health/) | Direct Django API liveness |
| [127.0.0.1:4200/api/v1/health/](http://127.0.0.1:4200/api/v1/health/) | Liveness through the Angular dev proxy |

## Project areas

| Area | Responsibility |
| --- | --- |
| `frontend/` | Standalone Angular, routing, design tokens and route tests |
| `backend/` | Django settings, versioned API and endpoint tests |
| `database/` | Approved database artifacts when available |
| `docs/` | Product, architecture, business rules and decisions |
| `tests/` | Future cross-application tests |
| `scripts/` | Shared development and verification scripts |
| `.github/` | Future repository automation |

See [Testing](docs/TESTING.md), [Architecture](docs/ARCHITECTURE.md), [Deployment](docs/DEPLOYMENT.md) and the [Roadmap](docs/ROADMAP.md). Phase 02 starts only after approval.
