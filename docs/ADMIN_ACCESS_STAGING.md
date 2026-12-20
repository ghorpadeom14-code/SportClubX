# Admin Access staging rehearsal

The rehearsal uses a new Render web service, a new empty Enzonic MySQL database, and a separate Vercel project. Budget **$0** if the accounts have eligible free capacity, including a personal GitHub Codespaces allowance for the one interactive Linux session. Render and Enzonic may cold-start. Keep paid usage disabled and stop if any provider requires an upgrade. [Render Free](https://render.com/docs/free) · [Enzonic database pricing](https://enzonic.com/cloud/databases) · [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [GitHub usage included](https://docs.github.com/en/billing/reference/product-usage-included)

## Setup after deployment approval

1. **Select the isolated targets.** Create a fresh Enzonic MySQL database named `sportclubx-staging` with its own credentials. Use the empty `main` schema on its new endpoint. A branch or restore of production would bring production data into staging. Create a separate Vercel project with `vercel project create sportclubx-access-staging` and verify it can use `sportclubx-access-staging.vercel.app`. The Render service created in step 4 must receive `sportclubx-staging-api.onrender.com`. If either exact name is unavailable, update the staging-only settings and manifest together and rerun their checks before proceeding. [Vercel project creation](https://vercel.com/docs/cli/project#create)
2. **Configure staging secrets and Google.** Create a separate Google OAuth Web client, authorize only `https://sportclubx-access-staging.vercel.app` as its JavaScript origin, and add the rehearsal accounts as test users if the client is in Testing. Configure the Render values below privately and leave production environment groups unattached. In Vercel, set only the matching public `GOOGLE_CLIENT_ID` for the staging project's Production environment. Keep the main project, its domains, and the existing preview that proxies to production outside this rehearsal. [Google Identity Services setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)

   | Render staging variable | Value |
   | --- | --- |
   | `STAGING_DB_HOST` | New canonical Enzonic hostname with label `sportclubx-staging` or `sportclubx-staging-…`. |
   | `SPORTCLUBX_PRODUCTION_DB_HOST` | Existing canonical production hostname, used only to reject that target. Supply the hostname alone. |
   | `STAGING_DB_USER` | New MySQL login in Enzonic's routed form `username.<staging-host-label>`. Use the supplied suffix once. |
   | `STAGING_DB_PASSWORD` | Credential from the new staging database. |
   | `STAGING_DB_SSL_CA` | Optional path to the provider PEM bundle. Otherwise uses certifi with hostname verification. |
   | `STAGING_SECRET_KEY`, `STAGING_JWT_SIGNING_KEY` | Two independent random values of at least 50 characters, generated and stored in a password manager. |
   | `STAGING_GOOGLE_CLIENT_ID` | Public client ID of the separate Google Web client. |

3. **Migrate and bootstrap in a private Codespaces terminal.** Open a short-lived Codespace at the approved candidate revision. From `backend`, use the existing MySQL requirements. If the image lacks build prerequisites, install `build-essential pkg-config default-libmysqlclient-dev` through its package manager. Enter the same staging values privately, using hidden input for secrets. Delete the Codespace after rehearsal.

   ```bash
   (
     set +x
     set -e
     python -m venv .venv-staging
     source .venv-staging/bin/activate
     python -m pip install -r requirements-mysql.txt
     for key in STAGING_DB_HOST SPORTCLUBX_PRODUCTION_DB_HOST STAGING_DB_USER STAGING_DB_PASSWORD STAGING_SECRET_KEY STAGING_JWT_SIGNING_KEY STAGING_GOOGLE_CLIENT_ID; do
       IFS= read -rsp "$key: " "$key" || exit 1
       printf '\n'
       export "$key"
     done
     python manage.py check --settings=config.settings.staging
     python manage.py shell --settings=config.settings.staging -c "$(cat <<'PY'
   from django.db import connection

   with connection.cursor() as cursor:
       cursor.execute("SELECT DATABASE()")
       schema = cursor.fetchone()
       cursor.execute("SHOW SESSION STATUS LIKE 'Ssl_cipher'")
       tls = cursor.fetchone()
   if schema != ("main",) or not tls or not tls[1] or connection.introspection.table_names():
       raise SystemExit("Expected verified TLS and an empty staging schema.")
   print("Verified TLS and an empty staging schema.")
   PY
   )"
     python manage.py migrate --plan --settings=config.settings.staging
     python manage.py migrate --noinput --settings=config.settings.staging
     python manage.py showmigrations club --settings=config.settings.staging
     python manage.py shell --settings=config.settings.staging -c 'from apps.club.models import AdminAuthority; import sys; sys.exit("Primary Admin already exists.") if AdminAuthority.objects.exists() else print("No Primary Admin was assigned by migration.")'
     python manage.py create_club_admin --primary --settings=config.settings.staging
   )
   ```

   If a custom CA is needed, export `STAGING_DB_SSL_CA` with the PEM path before running the block. On the fresh database the full migration graph is expected, including `club.0014_adminauthority` and Django auth/session tables. Use a staging-only email and password at the interactive prompts. The block stops on any failed check and its environment variables exit with it. Neither startup nor migrations create accounts.

4. **Deploy the candidate to the separate Render service.** Select the approved staging revision, disable auto-deploy, and set the service root to `backend`. Use build command `python -m pip install -r requirements-mysql.txt` and start command `gunicorn --env DJANGO_SETTINGS_MODULE=config.settings.staging config.wsgi:application --bind "0.0.0.0:$PORT"`. Set the health check path to `/api/v1/health/`. This start command specifically selects staging settings. The existing `start_render.py` selects production settings.
5. **Deploy only to the separate Vercel project.** Use the Angular preset and Node 26.x. Leave Root Directory unset because the CLI runs from the candidate's `frontend` directory. Verify the CLI scope and run `vercel deploy --project sportclubx-access-staging --local-config vercel.staging.json --prod`. Here `--prod` assigns the stable domain of the **staging project**. Before signing in, check that `/api/v1/health/` returns Django JSON and that unauthenticated `GET /api/v1/admin/access/` returns the new API's `401` with code `authentication_required`, both directly on the staging Render service and through the staging Vercel domain. Check that the proxy response has `Cache-Control: private, no-store`. Stop on any mismatch. [Vercel CLI project and config selection](https://vercel.com/docs/cli/global-options)
6. **Verify with synthetic accounts.** Check normal Google signup/sign-in, password sign-in, session restoration, and logout. For role changes, verify the HTTPS CSRF cookie and header, the password-only prompt, 403 without CSRF, rejected stale/replayed challenges, Primary-only delegation, manager-only ordinary grants/revocations, and audit records. Smoke-test an ordinary Club Admin operation. Use staging credentials and data only.

## Future production bootstrap through GitHub Actions

After separate production approval and migration verification, use a one-off Linux `workflow_dispatch` on the protected default branch, restricted to a reviewed revision and an independently approved production environment. The job must verify the exact production host, schema, TLS, migration 0014, and absence of a Primary before attempting a write. It needs a separately reviewed noninteractive entry point that reuses the current command's password validation, hashing, and atomic singleton creation. The current command requires an interactive terminal.

Use short-lived, scoped database and secret-manager access and obtain the initial password from an approved vault via OIDC where supported. Feed it directly to the process without arguments, workflow inputs, GitHub password storage, or output. Use the approved secure handoff, revoke temporary access, and retire the one-off workflow after verification. Check the repository plan for independent approval support. If reviewer enforcement or scoped database access is unavailable, use the authorized interactive Linux procedure. [Manual workflows](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) · [Environment protection availability](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) · [GitHub OIDC](https://docs.github.com/en/actions/concepts/security/openid-connect)
