# Deployment

This guide uses three free tiers: Neon for Postgres, Render for the API and Vercel for the web app. Any host that runs a Docker container and serves static files works the same way.

You need HTTPS in production, because browsers only allow the camera and location on secure origins. All three hosts provide it.

## 1. Database on Neon

1. Create a project at [neon.tech](https://neon.tech) and copy the connection string. It looks like `postgresql://user:pass@ep-xxx.region.aws.neon.tech/neondb?sslmode=require`.
2. Keep it for the next step. You don't need to create tables: the API runs its migrations on every start.

Supabase, Railway or Render's own Postgres also work. Note that Render's free Postgres is deleted after 30 days.

## 2. API on Render

1. Go to **New → Web Service** and pick this repository.
2. Set **Root Directory** to `backend`. Render detects the `Dockerfile`.
3. Set **Health Check Path** to `/health`.
4. Add these environment variables:

| Variable | Value |
|---|---|
| `ENVIRONMENT` | `production` (this also turns off `/docs`) |
| `DATABASE_URL` | the Neon connection string |
| `JWT_SECRET` | a random value, 32 characters or more |
| `QR_SIGNING_SECRET` | a different random value, 32 characters or more |
| `CORS_ORIGINS` | your web app's URL, e.g. `https://presensync.vercel.app`, with no trailing slash |
| `FORWARDED_ALLOW_IPS` | `*` (Render's proxy sits in front, and the service can't be reached directly) |
| `SEED_DEMO` | `true` to load the demo accounts, otherwise leave it unset |

Generate the secrets with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`.

5. Deploy, then open `https://<your-service>.onrender.com/health`. It should return `{"status":"ok"}`.

Render's free instances sleep after 15 minutes without traffic, and the first request after that takes about 30 seconds. Open the app a minute before a lecture, or use a paid instance.

### Create your admin account

Run the CLI from your machine against the production database:

```sh
cd backend
DATABASE_URL='<neon connection string>' \
JWT_SECRET=placeholder-placeholder-placeholder QR_SIGNING_SECRET=placeholder-placeholder-placeholder \
  python -m app.cli create-admin --email you@college.edu --name "Your Name"
```

The command doesn't use the two secrets, but they must be present and 32 characters or longer to pass validation, so placeholders work.

If you loaded demo data on a public deployment, anyone can sign in as the demo admin. Either leave `SEED_DEMO` unset, or sign in as `admin@presensync.dev`, disable the demo accounts you don't want, and change the demo admin's password.

## 3. Web app on Vercel

1. Go to **Add New → Project** and pick this repository.
2. Set **Root Directory** to `frontend`. Vercel detects Vite, so the build command is `npm run build` and the output is `dist`.
3. Add environment variables:

| Variable | Value |
|---|---|
| `VITE_API_URL` | the Render URL, e.g. `https://presensync-api.onrender.com` |
| `VITE_SHOW_DEMO` | `false` to hide the demo accounts box on the sign-in page |

4. Deploy. `frontend/vercel.json` sends every path to `index.html`, so deep links like `/teacher/courses` work.
5. Put the Vercel URL in the API's `CORS_ORIGINS` and redeploy the API if it wasn't already set.

Netlify and Cloudflare Pages work the same way. Add their equivalent of the SPA rewrite.

## Alternative: one server with Docker Compose

On any VPS with Docker:

```sh
git clone https://github.com/Iampranjaldubey/Presen_Sync.git && cd Presen_Sync
cp .env.example .env    # fill in the secrets, set SEED_DEMO=false
docker compose up -d --build
```

This serves the app on port 8080. Put a reverse proxy with TLS in front of it, such as Caddy (`caddy reverse-proxy --from your.domain --to :8080`). Then change `CORS_ORIGINS` in `docker-compose.yml` to your domain.

## Updating

Push to `main`. Render and Vercel redeploy on their own, and migrations run when the API starts. To add a schema change, edit `app/models.py`, run `alembic revision --autogenerate -m "describe it"` and commit the new file. CI fails if the models and the migrations differ.

## Checklist

- [ ] Different random secrets in production, not the ones from `.env.example` or CI
- [ ] `ENVIRONMENT=production`
- [ ] `CORS_ORIGINS` contains only your web app's origin
- [ ] Demo data not loaded, or the demo accounts disabled
- [ ] Your own admin account created
- [ ] Camera and location work on the HTTPS URL, tested from a phone
