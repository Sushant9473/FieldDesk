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

- **Owner** — Select an existing customer history and site when booking repeat work. New customer creates a separate account even for identical names. Add optional phone, contact and payment due date. Customers shows grouped visits, balances and previous sites. Older jobs retain their original name grouping. Open a customer to merge a duplicate after checking both histories. Original job names and site addresses stay on file.
- **Dispatch** — The dashboard opens today’s schedule, pending reviews, corrections, incomplete follow-ups, unassigned work and overdue payments as appropriate to the signed-in role. A technician cannot be double-booked at the same start time without explicitly acknowledging the conflicting bookings. This check does not estimate visit length or travel time.
- **Technician** — Start the job, enter same-day work times, work details, two photos, materials used and any new collection. Enter zero for no payment. Completing without customer confirmation requires a reason. Photos are previewed and compressed before upload.
- **Interrupted saves** — Retry in the same form if the connection drops. A repeated request with the same ID and contents returns the previous success. When a job changes, review the updated details in the report and confirm before submitting again. Keep draft preserves details and images in this tab only. Reloading, signing out, session expiration and switching workspaces can clear them. The app requires a connection to load and submit.
- **Review** — A supervisor or owner may file on behalf of a technician with a reason and the actual collector. In live mode the submitter cannot review their own report. The owner reviews a supervisor’s submission and the assigned supervisor reviews an owner’s submission. The single-owner demo allows practice with both steps. Approval checks and deducts stock, posts the receipt and applies the outcome once. Schedule a follow-up for incomplete work.
- **Corrections** — Return a report with the reason. The technician sees Needs correction on the dashboard and bell after refresh. Correct report reuses the original fields, materials, collection and photos. Replace only what needs changing. Earlier submissions stay in the history.
- **Payments and materials** — Owners and supervisors can record later receipts on their jobs up to the balance when no review is pending. These entries record receipts without transferring funds. Aging groups outstanding balances by payment due date, with separate groups for future and missing dates. Stock adjustments require a reason. Owners can open Stock movements in Materials or Change history in Settings.
- **Business details and invoices** — In **Settings → Business details**, set your registered name, address, GSTIN, GST rate, invoice payment note and the list of services you offer. Owners and supervisors open **Invoice** on any job to print, save as PDF or send a summary on WhatsApp. The job value is what the customer pays: with a GST rate, the invoice shows the CGST and SGST (or IGST) included in it.
- **Maintenance contracts** — When creating a job, choose **Repeat visits** and the number of visits. Each visit becomes its own job. A later visit is left unassigned if the technician is already booked at that time.
- **Costs and profit** — Owners can add a unit cost to each material and record expenses in **Payments → Expenses**, optionally linked to a job. Jobs show material cost, expenses and estimated profit. **Reports → Profit** shows six months of earnings, collections, costs, profit and cash. Supervisors and technicians never see costs or expenses.
- **Team phones** — Add a phone number to each team member. Owners and supervisors see the technician's number on each job.
- **Reports** — Dashboard job counts and outstanding amounts use scheduled dates. Collections use payment dates. Select the reporting period to inspect trends. The Payments totals cover all scheduled dates. Technician rankings use completed assignments and the top customers report uses linked accounts. Active screens refresh every 30 seconds outside forms.

## Owner deletion controls

Open an existing profile in Team, a material in Materials or a job in Jobs to find its delete button. Reports and verified payments can be deleted separately inside the job. Only the owner can delete records. Review the impact and confirm, or choose Cancel.

- Deleting a supervisor lets you move their team and open work to another active supervisor or leave them unassigned. Pending owner submissions need a replacement supervisor to ensure independent review. Removing a live member revokes sign-in and sessions. A former-member label remains for historical records. Prefer deactivation when someone leaves.
- A material on a pending report requires review first. Past reports retain the material name. Reversing posted amounts or approved work requires a reason. Review whether to add consumed quantities back to the current plan, especially after rescheduling. Clear the option if the revised plan already includes them. Removing an approved report restores the quantities deducted from stock for items still in inventory and removes its linked payment. Deleting a job removes its reports, photos and payments. Deleting a payment adjusts the recorded balance without issuing a refund.
- In Live mode, **Settings → Delete workspace** asks for the current owner password. It clears live data, team accounts and prior live history and returns the owner to Demo mode. The owner login and demo survive. **Reset demo workspace** only restores the sample workspace and also requires the password.
- Individual deletions keep change history. Photos become inaccessible when their final report is removed. A correction may share original evidence. The Worker retries storage cleanup every 15 minutes. Existing downloaded exports remain on the devices where they were saved.

## Backups and release

The owner can download seven-sheet Excel reports (jobs, reports, payments, team, materials, expenses and quotes) or a JSON snapshot with change history. These contain private business data. Photo links require authorized access. The operator backup additionally includes the photo files and account verifiers. Keep encrypted archives separate from their keys. Existing copies survive record deletion until their retention period ends.

The [operator guide](docs/DEVELOPMENT.md) covers installation, local verification, releases, encrypted backups, isolated restore drills and emergency owner recovery. For development use Node 24, run \`npm ci\`, \`npm run setup:local\` and \`npm run dev\`. Use \`npm run verify\` before release. This version requires D1 migration 0003 before serving the new client.
