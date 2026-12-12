# FieldDesk operator guide

FieldDesk uses the standalone Cloudflare Worker in `cloudflare/index.js`, the Vite client in `cloudflare/main.jsx`, D1 and private KV photos. Use this guide for the username/password release. The previous Sites starter, example database, ChatGPT sign-in notes and downloaded guides predate this deployment. The old framework commands have a `:sites` suffix. They are for historical reference only.

## Local setup

Use Node 24, npm and Google Chrome. All commands start in the project root.

```sh
npm ci
npm run setup:local
npm run dev
```

First setup writes independent random secrets to the ignored file `cloudflare/.dev.vars` and shows the private loopback setup URL once. The command preserves an existing configuration. Save the URL privately until the local owner is set up. The dev command applies only local migrations, builds the client and serves it on 127.0.0.1 port 8790. Restart after changing the client. Keep production secrets, cookies and setup links out of local testing.

## Verify a release

Run `npm run verify` after a clean install. It runs lint with zero warnings, TypeScript, Node tests, Vite, a Worker dry run and the Chrome workflow suite. The test data, credentials, recovery folders and Miniflare stores are disposable. Chrome traffic is intercepted and served from local build output and a temporary Worker. CI uses a Playwright Chromium installation with CHROME_CHANNEL set to chromium. TypeScript covers the starter and the checked balance, scheduling and review rules. Browser and Worker tests cover the JavaScript application.

## Back up the installation

The Settings downloads are for business reports and scoped records. The operator archive captures both workspaces, change history, account verifiers, successful save IDs and the actual photo bytes referenced at snapshot time. It excludes login sessions and transient cleanup work. It does not contain AUTH_KEY. A restore needs the original AUTH_KEY and the source revision used to create the archive.

1. Generate a separate random 32-byte backup key and store the 64 hex characters in a secret manager. Supply it to the job as FIELDDESK_BACKUP_KEY. Keep the Worker AUTH_KEY separately protected. Losing the backup key makes the archive unreadable. Losing AUTH_KEY prevents existing password verification.
2. Choose a protected backup destination outside the checkout and the source Cloudflare account. Use an encrypted machine for the operator task and its temporary directory. Wrangler briefly writes plaintext SQL in a private temporary directory.
3. Use `npm run backup -- --local /private/vault` to exercise local backups. For the authorized live installation, check the bindings, account and credentials before using `npm run backup -- --remote /private/vault`. The latter reads the configured remote database and photos. Start with a quiet period. If a photo is missing or cannot be read, the command exits with an error instead of publishing a partial archive.
4. Schedule the remote command daily at 02:00 IST on an authorized runner using the [cron example](fielddesk.cron.example). Inject credentials and the key through the runner. Retain 30 successful daily archives and one monthly archive for 12 months using the vault’s retention controls. Alert the operator on a nonzero exit or no new archive for 26 hours. Repeat the isolated restore drill monthly and before production migrations. Scheduling, credentials, alert delivery and retention require configuration on that runner and vault.
5. Each completed directory contains an encrypted versioned manifest, database and numbered images. Keep all files together. Images are deduplicated within the snapshot. The archive uses AES-256-GCM with a fresh nonce per file and SHA-256 checksums in the manifest. The command reads all referenced images on each run. Check storage and usage as the business grows.

## Isolated recovery drill

Run `npm run restore -- /private/vault/ARCHIVE /private/drills/NEW` with the correct backup key and source revision. The destination must be new. Recovery authenticates the files, checks totals, applies the migrations and populates isolated **local** D1 and KV state. It never writes to a remote service. Only a completed drill has a manifest.json. The drill directory contains plaintext SQL, images and local application state. Protect it like the live database and retire it following the business’s retention policy.

Use a separate protected checkout with the matching AUTH_KEY for a real recovery drill. After building the client, serve only the new state with the following command.

```sh
npx wrangler dev --config cloudflare/wrangler.jsonc --local --persist-to /private/drills/NEW/state --ip 127.0.0.1 --port 8790
```

Verify login, job count, item quantities, receipt totals in paise, change history and both images for selected reports. Confirm the manifest and compare control totals with the last verified export. For a real cutover, use a new empty database and private KV namespace. Apply matching migrations, import the recovered database.sql and upload each numbered JPEG to the corresponding zero-based manifest photo key. Verify the new installation and retain the previous bindings for rollback. An in-place production overwrite is deliberately outside the recovery command.

## Owner recovery

If the owner forgets the password, the authorized deployment operator can generate a recovery file offline. Supply the existing AUTH_KEY to that process and pipe a new 12–128 character password from a secret manager to `node scripts/reset-owner.mjs CURRENT_USERNAME /private/recovery.sql`. The username must match the existing lowercase owner account. The file contains only a replacement verifier and a revision update scoped to that owner. Review the file privately, apply it to the intended database, verify exactly one row changed and confirm login. The revision change invalidates old owner sessions. Protect and then retire the recovery file. Other accounts retain their existing passwords. Never rotate AUTH_KEY as a password reset.

## Automatic releases

The GitHub Actions workflow belongs at `.github/workflows/fielddesk.yml`. A copy under `docs/` alone is inactive. To enable it, publish the workflow with GitHub workflow permission and configure the GitHub environment `production` to allow only branch `main`. Set its variable `CLOUDFLARE_ACCOUNT_ID` and secret `CLOUDFLARE_API_TOKEN`. Scope the [Workers deployment token](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) to the target account and zone and include D1 Read for the migration check. Keep AUTH_KEY and SETUP_HASH in Cloudflare.

Once enabled, open a pull request into main and check the verify job before merging. Pull requests have no production credentials. Pushes to main run the suite again, then a separate production job checks the current branch tip, compares D1 migration filenames, publishes the Worker and checks the public assets and signed-out API response. Deployment jobs run one at a time. The workflow also supports a manual run from main in GitHub Actions.

New migrations block publishing. Follow the backup and migration procedure below, then rerun the workflow on the latest main. Never edit an applied migration in place. The check compares names only. If the live check fails, the Worker may already be deployed. Inspect Cloudflare versions before retrying or rolling back.

## Release and monitoring

1. Confirm the target in `cloudflare/wrangler.jsonc` and record the current Worker version. Verify backups of D1 and referenced images before changes. For a pre-upgrade installation without the saves table use a native database export and private copy of the referenced KV photos.
2. Run `npm run verify`. Review the pending migrations with `npx wrangler d1 migrations list DB --remote --config cloudflare/wrangler.jsonc`. Migration 0003 adds scoped save receipts, indexed lookups and a photo cleanup queue. It migrates previous pending purge entries.
3. During the authorized release window, apply the migrations with `npx wrangler d1 migrations apply DB --remote --config cloudflare/wrangler.jsonc` and rerun the GitHub workflow on main. For a manual release, use `npm run deploy:cloudflare` from a clean checkout of main. It repeats verification, checks migration names and checks the site after publishing. Have users finish drafts before the upgrade and reload old tabs afterward. Older clients lack save IDs. Keep AUTH_KEY unchanged and preserve SETUP_HASH.
4. Check owner and team sign-in, new booking, correction, review, stock, receipts and photo access with approved test data. Check the 15-minute cleanup trigger. Worker logs include fielddesk_health, photo_cleanup_retry, photo_save_failed, save_failed and save_conflict. Investigate repeated failures or growing cleanup counts. New uploads have a one-hour grace period if the writer disappears before committing. Verify that the external backup runner completes separately.
5. If a release needs rollback, pause writes and restore the last known good Worker version with its matched data and configuration. Do not blindly undo migrations or erase live history. Check any newly queued photos and reconcile work recorded since the last backup.
