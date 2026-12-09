# FireSafe Inspector (Supabase edition)

Web app for fire safety inspectors based on **RA 9514 – Revised IRR 2019, Rule 10**.
Enter the occupancy, floors, areas, and door/stair widths, press **Enter**, and get the occupant load, required number of exits,
required door and stair widths, **occupant load per door and per stair**, extinguishers, and the required fire protection systems,
each with its Code section. Inspections are saved to your **Supabase** database; results print or save as PDF.

**Architecture:** a static website (HTML/JS – hosted free on **InfinityFree**, deployed from **GitHub**) that talks directly to
**Supabase** (Auth for passwords, Postgres for data). There is no server code to run. The database itself decides who can see what
(Row Level Security), so the keys in `config.js` are safe to publish.

## Who can log in

Only **registered** inspectors:

1. An **administrator** registers the inspector (name, ID/badge number, email) on the **Inspectors** page.
2. The inspector opens **Create password** on the login page and enters the registered email + ID number and a password.
   The database **rejects anyone not on the list**, or whose email/ID do not match.
3. Afterwards they log in with email + password. **Forgot your password?** sends a reset link by email.
4. An administrator can disable an inspector instantly (the database then blocks all their access), promote another administrator,
   or send a password-reset email.

Each inspector sees only their own records; administrators see all. The tables, rules and triggers are in `supabase/schema.sql`
(safe to run again after updates – it never deletes data).

---

## Setup (about 15 minutes)

### 1. Supabase project
1. Create a free project at <https://supabase.com> (pick a region near you, e.g. Singapore). Save the database password.
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
3. **Authentication → Providers → Email**: keep *Enable Email provider* **on** (inspectors create their own password).
   Choose **Confirm email**:
   * **ON (recommended)** – an inspector proves they own the registered email. Supabase’s built-in mailer is limited to a few emails
     per hour, so for real use add your own SMTP (Project Settings → Auth → SMTP; Gmail, Brevo, Resend, etc.).
   * **OFF** – quickest to start; anyone who knows a registered email **and** ID number could create that account first.
4. **Authentication → URL Configuration**: set **Site URL** to your website address (e.g. `https://yoursite.rf.gd/`) and add
   `https://yoursite.rf.gd/index.html` under **Redirect URLs** (needed for the confirmation and reset-password links).
5. **Project Settings → API**: copy the **Project URL** and the **anon / publishable key**.

### 2. First administrator
In the SQL Editor run (with **your** details):
```sql
insert into public.inspectors (badge_no, full_name, email, role)
values ('ADMIN-001', 'Your Full Name', 'you@example.com', 'admin');
```
Then open the website → **Create password** with that same email and ID number. From then on, register all other inspectors in the app.

### 3. Connect the website
Edit `config.js` and paste the Project URL and anon/publishable key. **Never** use the `service_role` / secret key here.

### 4. Deploy: GitHub → InfinityFree
1. In InfinityFree: create the hosting account, turn on the free SSL certificate, and note the FTP details (host `ftpupload.net`, user `if0_…`, password).
2. Create a GitHub repository and push this folder to `main`.
3. Repository **Settings → Secrets and variables → Actions**: add `FTP_SERVER` (`ftpupload.net`), `FTP_USERNAME`, `FTP_PASSWORD`.
4. Every push to `main` runs the tests and uploads the site to `/htdocs/`. (Or just upload the files with the File Manager / FileZilla.)

Open your site, log in, and register your team on **Inspectors**.

### Good to know
* Supabase **free projects pause after about a week without activity**; open the dashboard and click *Restore* if that happens (or upgrade).
* Back up from the dashboard (Database → Backups) or export the `inspections` table to CSV occasionally.
* The Supabase script is loaded from the jsDelivr CDN (`@supabase/supabase-js@2.97.0`). Inspectors need internet access to log in and save;
  unsaved entries are kept on the device until saved.
* Auto log-out after `IDLE_HOURS` of inactivity (set in `config.js`).

---

## How the Code is applied (and what to verify with your Fire Marshal)

| Topic | Source in RIRR 2019 |
|---|---|
| Occupant load factors (m²/person) | 10.2.8.1 assembly · 10.2.9.1 educational · 10.2.10.2 day care · 10.2.11.1 health care · 10.2.12.3 board & care · 10.2.13.1 detention · 10.2.14.2 residential · 10.2.15.1 mercantile · 10.2.16.1 business · 10.2.17.1 industrial · 10.2.18.1 storage |
| Width per person: stairs 7.6 mm, doors 5.0 mm (other factors for health care, board & care, high hazard) | 10.2.5.2 C, Table 1 |
| Number of exits: min. 2; >500 → 3; >1,000 → 4 | 10.2.5.2 G |
| Door ≥710 mm clear; stair ≥915 mm (<50 persons), 1,120 mm (Table 4) | 10.2.5.3 E · 10.2.5.4 B |
| Remoteness ½ diagonal (⅓ if sprinklered) · dead end 6 m | 10.2.5.2 H.4, I |
| Travel distance, corridor widths | each occupancy’s “Exit details” |
| Extinguishers (Class A/B tables) | 10.2.6.9 G.2, Tables 7–8 |
| Sprinkler, standpipe, alarm triggers | 10.2.6.6–6.8 and each occupancy’s “Protection” |
| High-rise ≥15 m, fire command center ≥10 floors | 10.2.20 |

**Per-door / per-stair load:** the floor’s load is pro-rated by clear width (10.2.5.4 B.2.c) and compared with that opening’s capacity.
Stair capacity never decreases going down; ground-floor exits also carry the stair discharge (10.2.5.2 D.2).

### Assumptions & limits – please review
* Occupant loads are **rounded up**; the Fire Marshal may set a higher maximum probable population (there is a field for it).
* **Mercantile travel distance:** the 46 m sprinklered value is in the Code text; the base value was not legible in the supplied PDF text, so **30 m** is used and flagged on screen. Please confirm.
* **Apartments:** sprinklers are shown as required at 4+ storeys (the extracted wording of 10.2.14.4 B.5 is ambiguous).
* Not modelled: the stair-capacity equation for stairs wider than 1,120 mm, theater-seat riser/handrail factors (a note is shown), ramps, horizontal-exit credit, special structures (Division 19), hazardous-materials rules.
* Occupancy classification, hazard of contents and the final requirements are the Fire Marshal’s determination. This is a decision-support tool.

To change a rule, edit `assets/js/rules.js` (each value carries its section reference) and `tests/rules.test.js`; run `node tests/rules.test.js`.

## Files
```
index.html            login / create password / forgot password
app.html              new inspection + results          (assets/js/app.js, rules.js)
records.html          saved inspections                 (assets/js/records.js)
admin.html            register & manage inspectors      (assets/js/admin.js)
config.js             Supabase URL + public key
supabase/schema.sql   tables, triggers, security policies
tests/rules.test.js   Fire Code calculation tests
```
