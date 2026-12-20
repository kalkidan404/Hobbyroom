# Cloudinary Legacy Media Remediation (Render One-Off Jobs)

This runbook documents how to audit and remediate legacy Cloudinary assets using **Render One-Off Jobs** attached to the existing Hobbyroom backend service—inheriting its build artifact and configured `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `CLOUDINARY_BASE_FOLDER` environment variables without duplicating credentials in GitHub Secrets.

---

## 1. Exact Commands

### Dry-Run Audit (Default — Read-Only)
Inspects `RecordMedia`, `HobbySpace.coverUrl`, and `Project.coverUrl` and logs counts by visibility classification (`public`, `private_record`, `private_space`, `private_project`, `followers_only`) without modifying Cloudinary or the database:

```bash
npm run media:remediate
```

### Apply Remediation (Explicit `--apply` Required)
Converts only non-public legacy `/upload/` assets in-place to `authenticated` delivery (`invalidate: true`) and updates their database URLs to `/authenticated/`, leaving `public` assets untouched:

```bash
npm run media:remediate -- --apply
```

> **Root Directory Note**:
> - If your Render backend service's **Root Directory** is `backend-ts`, use `npm run media:remediate` / `npm run media:remediate -- --apply`.
> - If your Render backend service's **Root Directory** is the repository root, use `npm --prefix backend-ts run media:remediate` / `npm --prefix backend-ts run media:remediate -- --apply`.

---

## 2. How to Create & Trigger a Render One-Off Job

Per Render's One-Off Jobs documentation, jobs are **created and triggered via the Render CLI or Render REST API**, while their **execution history, status, and logs** can be inspected in the Render Dashboard (**Jobs** tab), CLI, or API.

### Prerequisites
- **Service ID**: Your Render backend service ID (`srv-...`, visible in the service's Dashboard URL).
- **Render API Key** (for REST API) or **Render CLI** authenticated session (`render login`).

### Option A: Render CLI (Recommended)
1. **Run the dry-run audit**:
   ```bash
   render jobs create <YOUR_SERVICE_ID> --start-command "npm run media:remediate"
   ```
2. **Monitor status and inspect logs** in the Render Dashboard (**Service → Jobs / Logs**) or via CLI:
   ```bash
   render jobs list <YOUR_SERVICE_ID>
   ```
3. **Only after verifying the dry-run counts**, run the remediation job:
   ```bash
   render jobs create <YOUR_SERVICE_ID> --start-command "npm run media:remediate -- --apply"
   ```

### Option B: Render REST API (`curl`)
1. **Trigger the dry-run audit**:
   ```bash
   curl --request POST "https://api.render.com/v1/services/<YOUR_SERVICE_ID>/jobs" \
     --header "Authorization: Bearer <YOUR_RENDER_API_KEY>" \
     --header "Content-Type: application/json" \
     --data-raw '{"startCommand": "npm run media:remediate"}'
   ```
2. **Poll job status / exit state** (or view live output in the Render Dashboard **Jobs** tab):
   ```bash
   curl "https://api.render.com/v1/services/<YOUR_SERVICE_ID>/jobs/<JOB_ID>" \
     --header "Authorization: Bearer <YOUR_RENDER_API_KEY>"
   ```
3. **Only after verifying the dry-run counts**, trigger `--apply`:
   ```bash
   curl --request POST "https://api.render.com/v1/services/<YOUR_SERVICE_ID>/jobs" \
     --header "Authorization: Bearer <YOUR_RENDER_API_KEY>" \
     --header "Content-Type: application/json" \
     --data-raw '{"startCommand": "npm run media:remediate -- --apply"}'
   ```

---

## 3. Verification, Billing & Safety Notes

- **Build Artifact & Dependencies**: `tsx` is listed in `backend-ts/package.json` `dependencies` (installed in production builds), and `npm run media:remediate` runs only `tsx src/scripts/remediate-cloudinary-media.ts` without starting `server.ts` or running `prisma migrate` / `prisma/seed.ts`.
- **Resumability**: If `--apply` exits with code `1` (`failed > 0`), re-running `npm run media:remediate -- --apply` safely skips already-converted `/authenticated/` assets.
- **Compute Charges**: Render One-Off Jobs are billed **per second** at the rate of the selected compute plan (defaulting to the base service's plan; optional `planId` / `--plan-id` can override it) only while the job runs.
- **No Credential Leakage**: The script never logs Cloudinary credentials, signed URLs, or raw media URLs.
