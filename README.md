# FieldDesk

FieldDesk runs at [fielddesk.scalermail.com](https://fielddesk.scalermail.com) on a standalone Cloudflare Worker. Owner, supervisor and technician accounts use usernames and passwords.

## First day

1. On the deployment Mac, open the private one-time owner setup shortcut. Choose a username and a password of 12–128 characters. Save them in a password manager. There is no email recovery or public registration. After setup, use the regular site link.
2. You start in **Demo mode**. Only the owner can use the sample workspace. Select **Settings → Workspace → Live mode** and confirm your business name to start empty. The owner can return to the demo at any time. Team members always see live records.
3. In **Team**, create supervisors first, then technicians. Give each person a unique username and password and share it privately. Users can change passwords in Settings. To reset a team password, edit the member in Team. Demo profiles cannot sign in.
4. Before deactivating someone, reassign open work and any direct reports. Deactivation revokes their sessions.
5. Add materials, stock and units. Enter additional demand only for requirements not already listed on jobs. Use **New job** to enter the customer, address, contract value, schedule, supervisor, technician and planned stock. Work can be assigned to a technician later.
6. On a phone, open the same link and choose **Add to Home Screen** from the browser menu. Internet access is required. FieldDesk uses IST and INR.

## Daily workflow

- Technicians open **Schedule** or **Jobs**, select a visit, start it and submit one report per visit. Include the two photos, work done, quantities used, any issues, customer confirmation and only the new collection. The browser compresses the photos. Use zero if there was no payment. The time out must be after the time in on the same date.
- Supervisors see their assigned work. Review new reports from the bell. Return an incorrect report with a reason, or approve to post its payment and deduct stock once. Correct stock before approval if inventory is insufficient. Reschedule an incomplete visit by editing the job date.
- Owners can also record later payments against jobs. Verify the date and amount before saving. Payments track receipts and do not transfer money. The tracker blocks entries above the remaining balance.
- Dashboard counts and outstanding balances use the scheduled date. Collections use the payment date. Select the period at the top. Job activity shows current completion for each scheduled day. Payments shows total outstanding across dates. Reports ranks assigned technicians by completed count, shows completion rates and groups the top three customers by recorded name.
- Keep customer names consistent so visits group correctly. Select a customer name to see their history. Active screens refresh every 30 seconds outside forms. If someone edits the same job, refresh and check it before re-entering an update.

## Owner deletion controls

Open an existing profile in Team, a material in Materials or a job in Jobs to find its delete button. Reports and verified payments can be deleted separately inside the job. Only the owner can delete records. Review the impact and confirm, or choose Cancel.

- Deleting a supervisor lets you move their team and open work to another active supervisor or leave them unassigned. Removing a live member also revokes their sign-in and sessions.
- A material on a pending report requires review first. Past reports retain the material name. Removing an approved report restores the quantities deducted from stock for items still in inventory and removes its linked payment. Deleting a job removes its reports, photos and payments. Deleting a payment adjusts the recorded balance without issuing a refund.
- In Live mode, **Settings → Delete workspace** asks for the current owner password. It clears live data, team accounts and prior live history and returns the owner to Demo mode. The owner login and demo survive. **Reset demo workspace** only restores the sample workspace and also requires the password.
- Individual deletions keep change history. Photo access ends immediately. Cloudflare storage cleanup runs in batches and retries on subsequent owner dashboard requests. Existing downloaded exports remain on the devices where they were saved.

## Backups and privacy

The owner can export a five-sheet Excel workbook or a JSON snapshot with change history in Settings. Keep downloaded copies in a private location. Photos are stored separately and require authorized access. Save important images separately from the report if you need independent copies. There is no automatic email backup or one-click import. The database records successful changes in the same transaction as each update.

## Deployment

- The production entry points are `cloudflare/main.jsx` and `cloudflare/index.js`. The Worker serves the Vite build, authenticates sessions and scopes the API. The original Sites starter files are unused by this deployment.
- Run `node --test tests/*.mjs` with Node 22.13+ and dependencies installed. Tests use a temporary local database. Build with `npm run build:cloudflare`.
- For local use, apply `npx wrangler d1 migrations apply fielddesk-mvp --local --config cloudflare/wrangler.jsonc` and run `npm run dev:cloudflare`. Local setup uses independent secrets in `cloudflare/.dev.vars` and a separate database. Never copy a production setup link into local testing.
- For production changes, check the target in `cloudflare/wrangler.jsonc`, review and apply pending migrations with the same command using `--remote` instead of `--local`, then run `npm run deploy:cloudflare`. Keep the Worker’s existing `AUTH_KEY` secret. Changing it invalidates password verifiers. The one-time setup token is checked against `SETUP_HASH` and cannot create another owner once initialized.
- Check Workers, D1 and KV usage in the Cloudflare dashboard. KV stores private photos, including demo uploads. New photos can take time to become visible across locations. At the free storage limit new uploads can fail. Archive important photos separately.
