# CodeArena on Vercel Hobby

The Vite frontend and Express API share one project. The API waits for judging in the request. PostgreSQL stores submissions and verdicts. A new Vercel Sandbox runs each test case with outbound access denied. The API compares the result with the expected output outside the VM.

## Production setup

1. Link the repository root with Vercel CLI and use Node.js 24. Connect Neon Free in the production environment. Check that DATABASE_URL and DATABASE_URL_UNPOOLED exist.
2. Enable Vercel OIDC and pull development environment variables into the ignored .env.local. Run `npm ci` and then `node scripts/build-sandbox.cjs` once to create the compiler snapshot. Set SANDBOX_SNAPSHOT_ID in production to the printed ID. Rebuild the snapshot for compiler and security updates. Retire obsolete snapshots after verifying the replacement.
3. Set EXECUTOR_MODE to `sandbox`, CORS_ORIGIN to the HTTPS site origin, and VITE_API_URL to that origin followed by `/api/v1`. Store independent random JWT_ACCESS_SECRET and JWT_REFRESH_SECRET values as production secrets. Set `CACHE_REDIS_URL` and `CACHE_REDIS_TOKEN` to the Upstash HTTPS REST endpoint and app-scoped read-cache token. Leave `REDIS_URL` unset for inline judging; that variable is for queues and pub/sub, not the read cache.
4. Deploy the root with `vercel deploy --prod`. The build applies Prisma migrations and initializes the catalog in a transaction. Existing problems and user submissions are preserved. The development seed includes demo accounts and must stay disabled in production.
5. Check `/health`, register a regular account, and run and submit a solution on `/problems/two-sum`. Health reports configuration. A real submission also checks sandbox access.

## Limits

The snapshot includes C11, C++17/20/23, Java 17/21 release targets on JDK 21, Python 3 and JavaScript on Node 24. The execution rate limit is per API instance. Each test uses a sandbox creation. [Hobby quotas](https://vercel.com/docs/sandbox/pricing) are shared with other projects on the team. Judging can pause when quotas run out.

The API also applies a general limit of 120 requests per minute, an authentication limit of 30 requests per 15 minutes, a sandbox execution limit of 6 requests per minute, and a test-generation limit of 10 requests per minute. These use `express-rate-limit`'s default in-memory store, so counters are per Vercel function instance and can reset when an instance restarts; they are not a globally shared abuse limit. The current Vercel deployment leaves `REDIS_URL` unset for inline judging and has no Redis-backed rate-limit store.

The separate Upstash REST cache stores public problem details for 60 seconds and global/per-problem leaderboard results for 15 seconds. Cache failure falls back to PostgreSQL.

This deployment has no always-on queue worker or scheduled rating job. A function interruption can leave a submission unfinished. The Redis and external worker setup in the README remains available for other hosts.
