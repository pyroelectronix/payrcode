# FireSafe Inspector

Web app for fire safety inspectors, built on **RA 9514 – Revised IRR 2019, Rule 10**.
The inspector logs in, enters the occupancy, floors, areas, door and stair widths, presses **Enter**, and gets:

* occupant load per floor (with the Code section and the arithmetic),
* required number of exits vs. provided,
* required total width of doors and stairs, and the **occupant load assigned to each door and each stair** (with pass/fail),
* travel distance, exit remoteness, corridor width, dead-end checks (when measured on site),
* number and rating of portable fire extinguishers per floor,
* sprinkler, standpipe, alarm, fire-department notification, high-rise / fire command center, stair enclosure rating.

Records can be saved, reopened, updated, and printed / saved as PDF.

**Stack:** PHP 7.4+ and MySQL (what InfinityFree provides). The Code rules are in one file, `assets/js/rules.js`, and run in the browser.

## Who can log in

Only **registered** inspectors:

1. An administrator registers the inspector (name, ID/badge number, email) on the **Inspectors** page.
2. The inspector opens **Create your password** on the login page and enters the registered email + ID number, then chooses a password (stored hashed, never readable).
3. From then on they log in with email or ID number + password. An administrator can disable an account or clear a password at any time.

Anyone not registered cannot create a password or reach any page. Login attempts are rate-limited.
The database tables are created and upgraded automatically (see `inc/schema.php`).

---

## Deploy: GitHub → InfinityFree

### 1. InfinityFree
1. Create a hosting account and (optionally) attach a domain; turn on the free SSL certificate.
2. **Control Panel → MySQL Databases** → create a database. Note the **host** (`sqlXXX.infinityfree.com`), **database name**, **user** and **password**.
3. **Account → FTP details** – note the FTP host (`ftpupload.net`), username (`if0_…`) and password.
4. In the control panel choose PHP **7.4 or newer** (8.x is fine).

### 2. GitHub
1. Create a repository and push this folder to the `main` branch.
2. **Settings → Secrets and variables → Actions → New repository secret**, add:
   * `FTP_SERVER` = `ftpupload.net`
   * `FTP_USERNAME` = your `if0_…` FTP username
   * `FTP_PASSWORD` = your FTP password
3. Every push to `main` runs the tests and uploads the app to `/htdocs/`. (Actions tab → *Run workflow* to deploy by hand.)

> No GitHub? Upload the files in this folder to `htdocs` with the InfinityFree File Manager or FileZilla – everything works the same.

### 3. One-time server setup
1. In the InfinityFree **File Manager**, open `htdocs/inc/`, copy `config.sample.php` to **`config.php`** and fill in the database details and a long random `install_key`. (This file is never overwritten by deployments and is not in Git.)
2. Open `https://your-site/install.php`, enter the `install_key` and create the first **administrator**. Tables are created automatically.
3. **Delete `install.php`** from the server.
4. Log in, open **Inspectors**, register your inspectors, and tell them to use **Create your password**.

### Notes for InfinityFree
* Free hosting cannot send email, so there is no “forgot password by email”. The administrator uses **Reset password**, and the inspector creates a new one.
* If the browser shows a blank page or `api.php` seems blocked, open the site once in a normal tab first (InfinityFree sets a security cookie on first visit) and reload.
* Keep the site on HTTPS so session cookies are sent only over secure connections.

## Run locally (optional)
```
node tests/rules.test.js      # 38 tests of the Code calculations
```
Copy `inc/config.sample.php` to `inc/config.php`, point it at a local MySQL database, then `php -S localhost:8000`.

---

## How the Code is applied (and what to verify with your Fire Marshal)

| Topic | Source in RIRR 2019 |
|---|---|
| Occupant load factors (m²/person) per occupancy | 10.2.8.1 assembly · 10.2.9.1 educational · 10.2.10.2 day care · 10.2.11.1 health care · 10.2.12.3 board & care · 10.2.13.1 detention · 10.2.14.2 residential · 10.2.15.1 mercantile · 10.2.16.1 business · 10.2.17.1 industrial · 10.2.18.1 storage |
| Width per person: stairs 7.6 mm, doors/level 5.0 mm (other factors for health care, board & care, high hazard) | 10.2.5.2 C, Table 1 |
| Number of exits: min. 2; >500 → 3; >1,000 → 4 | 10.2.5.2 G |
| Door ≥710 mm clear; stair ≥915 mm (<50 persons), 1,120 mm (Table 4) | 10.2.5.3 E · 10.2.5.4 B |
| Exit remoteness ½ diagonal (⅓ if sprinklered) · dead end 6 m | 10.2.5.2 H.4, I |
| Travel distance, corridor widths | each occupancy’s “Exit details” |
| Extinguishers: 2-A/200 m², 3-A/100 m², 4-A/75 m² (+ Class B table) | 10.2.6.9 G.2, Tables 7–8 |
| Sprinkler, standpipe, alarm triggers | 10.2.6.6–6.8 and each occupancy’s “Protection” |
| High-rise ≥15 m, fire command center ≥10 floors | 10.2.20 |

**Per-door / per-stair load:** the floor’s load is pro-rated by clear width (10.2.5.4 B.2.c) and compared with that opening’s capacity (width ÷ mm-per-person). Stair capacity never decreases going down; ground-floor exits also carry the stair discharge (10.2.5.2 D.2).

### Assumptions & limits – please review
* Occupant loads are **rounded up**. The Fire Marshal (C/MFM) may set a higher maximum probable population; there is a field for it.
* **Mercantile travel distance:** the 46 m sprinklered value is in the Code text; the base value was not legible in the supplied PDF text, so **30 m** is used and flagged on screen. Please confirm against the printed Code.
* **Apartments:** sprinklers are shown as required at 4+ storeys (the extracted wording of 10.2.14.4 B.5 is ambiguous).
* Not modelled: the stair-capacity equation for stairs wider than 1,120 mm (formula not present in the PDF text), theater-seat riser/handrail factors (a note is shown), ramps, horizontal-exit credit, smoke-proof enclosure design, special structures (Division 19), and hazardous-materials rules.
* Occupancy classification, hazard of contents and the final requirements are the Fire Marshal’s determination (10.2.3 B, 10.2.4 B). The app is a decision-support tool.

To change a rule, edit `assets/js/rules.js` (each value carries its section reference) and update `tests/rules.test.js`.
