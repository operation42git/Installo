# Deploying Installo (DigitalOcean App Platform + Neon)

The app ships as one Docker image (`Dockerfile`). It needs one Postgres
database. On start-up it creates the tables (migrations in `drizzle/`) and
fills an empty database with the demo company, so there is no separate
migration step.

Every push to `main` builds and deploys automatically. Open apps notice
the new build (they ask `/api/version` on open, when brought back to the
foreground and every 5 minutes) and reload by themselves, or show a short
"Nova verzija" bar while someone is typing.

## 1. Database on Neon (about 3 minutes)

1. In the Neon console: **New project**. Name `installo`, region
   **AWS Europe Central 1 (Frankfurt)**, latest Postgres version.
2. On the project dashboard: **Connect**. Keep the default database and role, and
   switch on **Connection pooling**.
3. Copy the connection string. It looks like
   `postgresql://USER:PASSWORD@ep-xxxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require`.
   Keep it for step 2; do not paste it anywhere else.

The free plan suspends the database after a few idle minutes; the first
request after that takes about a second longer.

## 2. App on DigitalOcean App Platform (about 10 minutes)

1. DO console: **Create > App Platform**. Source **GitHub**. If asked,
   install DigitalOcean's GitHub app and give it access to
   `operation42git/Installo`.
2. Repository `operation42git/Installo`, branch `main`, **Autodeploy** on.
3. DO detects the `Dockerfile`. On the web service set:
   - HTTP port: **3000**
   - Instance: 1 container, 1 GB RAM (the 512 MB size also starts, with little headroom)
   - Health check: HTTP, path **`/api/health`**
4. Region: **Frankfurt (fra)**.
5. Environment variables (web service), **Encrypt** every secret:

   | Key | Value | Scope |
   |---|---|---|
   | `DATABASE_URL` | Neon connection string from step 1 | Run time, encrypted |
   | `AUTH_SECRET` | a long random string, e.g. output of `openssl rand -base64 32` | Run time, encrypted |
   | `ANTHROPIC_API_KEY` | optional, AI fill (a local parser runs without it) | Run time, encrypted |
   | `SONIOX_API_KEY` | optional, dictation (browser speech runs without it) | Run time, encrypted |
   | `DEMO_LOGIN` | `on` for testers, `off` for real customers | Run time |
   | `BUILD_ID` | `${_self.COMMIT_HASH}` | Build time |

6. **Create app**. The first build takes 5 to 8 minutes.

Same setup from the command line instead: `doctl apps create --spec .do/app.yaml`,
then fill in the secret values in the console.

## 3. Check it

1. Open `https://<your-app>.ondigitalocean.app/api/health`. It shows
   `{"ok":true,"build":"<commit>"}`: the server runs and the database answers.
2. Open the app, press **Demo prijava**. The six demo projects are there.
3. Install it:
   - iPhone: Safari > Share > **Add to Home Screen**
   - Android: Chrome > menu > **Install app**
   - Desktop: Chrome or Edge > install icon in the address bar
4. Auto-update: push any change to `main`. When DO shows the deploy as
   live, bring the installed app back to the foreground: it reloads on the
   new build (the `build` in `/api/health` changes too).

## Notes

- While `DEMO_LOGIN=on`, anyone with the link can sign in to the shared
  demo and press "Vrati demo podatke". Fine for testers; turn it off before
  real customer data goes in (real login with Supabase Auth comes first).
- Keep one instance until migrations move to a release step: two
  instances starting together would both try to migrate.
- A custom domain can be added later under the app's **Settings > Domains**.
