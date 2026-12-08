# OpenClinic Automation

An independently written Google Apps Script demonstration of a small clinic operations system. It uses Google Sheets as a simple data store, Google Calendar for appointment events, and an Apps Script web app for the user interface.

**This project is independent of any private clinic software.** It contains synthetic demo records only.

## Features in v0.1.0

- Dashboard summary: patients, upcoming bookings, active doctors, low-stock count
- Patient registration and basic search/list
- Multi-branch and doctor selection
- Appointment booking with a two-hour minimum lead time
- Doctor/branch overlap check and Google Calendar conflict check
- Appointment status update function
- Inventory list and stock adjustment
- Follow-up scheduling and completion
- Synthetic demo branches, doctors, patients and inventory
- Lightweight Apps Script smoke tests

## Important limitations

This is a learning/demo MVP, **not a production EHR or secure clinic-management product**. Do not enter real patient data. It has not undergone independent security, privacy, legal, penetration, concurrency, backup or disaster-recovery review. The demo web app should only be accessible to its owner/test users.

Before any real-world use, implement and test:
- Strong authentication and role-based authorisation
- Branch-level access controls
- Audit trails for every read/write and administrative action
- Data minimisation, retention and deletion policies
- Backups, restore drills and incident response
- Duplicate-patient detection and safe merges
- Appointment idempotency and robust concurrency controls
- Proper availability rules, working hours, holidays and resource calendars
- Consent management and approved messaging integrations
- Applicable privacy, healthcare and data-protection compliance review

The sample app stores basic contact data in Google Sheets. Google Sheets is not a substitute for a purpose-built clinical record system.

## Setup

1. Visit https://script.google.com/ and create a new Apps Script project.
2. Replace the default `Code.gs` with this repository's `Code.gs`.
3. Add an HTML file named `Index` and paste `Index.html`.
4. Add `Tests.gs` as a script file.
5. In Project Settings, enable the manifest file option if you want to replace it with this repository's `appsscript.json`.
6. Save.
7. Select `setupWorkspace` and click Run. Review the Google Sheets and Calendar permissions. Use a dedicated test Google account.
8. Open the execution log and note the spreadsheet URL returned by the function.
9. Select `runUnitTests` and run it.
10. Deploy > New deployment > Web app. Execute as **Me**. Set access to **Only myself** for the demo. Do not make it public.
11. Open the web app URL and test using only the fictional records seeded by setup.

## Data model

- `Branches`: branch identity and address
- `Doctors`: doctor, specialty and assigned branch
- `Patients`: basic demo patient details and contact consent flag
- `Appointments`: booking, status and Calendar event ID
- `Inventory`: item quantity and reorder level
- `FollowUps`: due date, reason and status

## Configuration

- Time zone: `Asia/Kolkata`
- Appointment lead time: 2 hours
- Appointment durations: 30 or 60 minutes
- Seeded data uses fictional names, reserved `.test` email domains and example phone numbers.

## Licence

MIT. See [LICENSE](LICENSE).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Please use synthetic data in issues, pull requests, screenshots and tests.
