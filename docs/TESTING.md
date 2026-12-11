# Testing

From the SportClubX root, use the verified virtual environment and project-local Node.js. See the [README](../README.md) for frontend shell setup.

```powershell
& .\.venv\Scripts\python.exe -X utf8 .\backend\manage.py check
& .\.venv\Scripts\python.exe -X utf8 .\backend\manage.py test common
```

After setting `$npmCli` and selecting the local Node.js on PATH as shown in the README, use `& node $npmCli --prefix .\frontend test` for route tests and `& node $npmCli --prefix .\frontend run build` for the Angular production build. Django uses database-free tests for the API contract and rejected writes. For live verification, start both development servers and request the health endpoint directly and through Angular. The health test requires no migrations.

Future browser coverage should include direct navigation and reloads, keyboard use, theme preferences and role-protected journeys as they are delivered.
