# FieldDesk

A private field-service tracker for owners, supervisors and technicians. Open the hosted site to manage your team. This Desktop folder contains the source code. Editing a file here will not change the hosted version until you publish it again.

## First day

1. Sign in with the ChatGPT account that owns the Site. The sample workspace is isolated. Use it for a practice job, including an approval and a collection. Do not enter real records until you have switched.
2. Open **Settings → Workspace** or select the current mode in the header. Choose **Demo mode** for sample data or **Live mode** for business records. The first time you start Live mode, enter your business name and confirm. Switch back anytime. The owner’s browser remembers the last mode. Team members always use live records. Jobs, names, payments, stock, photos and exports stay separate.
3. In **Team**, add your four supervisors first. Add each technician using their ChatGPT sign-in email and select their supervisor. You can use different team sizes.
4. Use the Site sharing controls to give each authorized person **viewer** access. Adding a member to the tracker does not send a message or change Site sharing. Both the matching email in Team and Site access are required. For a departure, reassign their open jobs, set the member inactive and remove Site access.
5. Add materials, stock and units. Enter additional demand only for requirements not already listed on jobs. Use **New job** to enter the customer, address, contract value, schedule, supervisor, technician and planned stock. Work can be assigned to a technician later.
6. On a phone, open the same link and choose **Add to Home Screen** from the browser menu. Internet access is required. FieldDesk uses IST and INR.

## Daily workflow

- Technicians open **Schedule** or **Jobs**, select a visit, start it and submit one report per visit. Include the two photos, work done, quantities used, any issues, customer confirmation and only the new collection. The browser compresses the photos. Use zero if there was no payment. The time out must be after the time in on the same date.
- Supervisors see their assigned work. Review new reports from the bell. Return an incorrect report with a reason, or approve to post its payment and deduct stock once. Correct stock before approval if inventory is insufficient. Reschedule an incomplete visit by editing the job date.
- Owners can also record later payments against jobs. Verify the date and amount before saving. Payments track receipts and do not transfer money. The tracker blocks entries above the remaining balance.
- Dashboard counts and outstanding balances use the scheduled date. Collections use the payment date. Select the period at the top. Job activity shows current completion for each scheduled day. Payments shows total outstanding across dates. Reports ranks assigned technicians by completed count, shows completion rates and groups the top three customers by recorded name.
- Keep customer names consistent so visits group correctly. Select a customer name to see their history. Active screens refresh every 30 seconds outside forms. If someone edits the same job, refresh and check it before re-entering an update.

## Backups and privacy

The owner can export a five-sheet Excel workbook or a JSON snapshot with change history in Settings. Keep downloaded copies in a private location. Photos are stored separately and require authorized access. Save important images separately from the report if you need independent copies. There is no automatic email backup or one-click import. The database records successful changes in the same transaction as each update.

## Development

The application runs on the Sites Vinext starter using a D1 database, private R2 files and Sites sign-in. Use the same Site project for updates. The owner bootstrap checks the original account email digest and binds its Site-specific user ID. Never expose a local development server as a shared production endpoint.

- Run `node --test tests/*.mjs` for application workflow, role, balance and Excel tests.
- See [development instructions](docs/DEVELOPMENT.md) for the build, D1 migrations and the local mock sign-in. The Desktop project already has the local migration applied. Local records are isolated test fixtures.
- The worker entry is in `worker/index.ts`, the API in `app/api/desk/route.js`, permissions and transitions in `app/engine.js`, and client screens in `app/Desk.jsx`, `app/Dialog.jsx` and `app/Charts.jsx`.
- Use native Sites publishing to apply the included migrations and bind storage. Hosting allowances and future charges depend on the connected account. No paid third-party integrations are configured.
