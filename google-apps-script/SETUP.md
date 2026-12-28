# Google Sheets Setup (5 Steps — Free, No Database Needed)

1. **Create a new Google Sheet** (e.g., `Lumina Project Showcase 2027`).
2. Click **Extensions → Apps Script**, delete the sample code, paste the entire contents of [Code.gs](./Code.gs), and click **Save**.
3. Open **Project Settings (gear icon) → Script Properties → Add script property**:
   - **Property:** `ORGANISER_PIN`
   - **Value:** any secret PIN you choose (e.g., `482910`)
4. Click **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy**, authorize once, and copy the Web app URL ending in `/exec`.
5. Add that URL to your project's `.env` file (and Vercel Environment Variables when hosting):
   ```env
   VITE_SHEETS_WEBAPP_URL=https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec
   ```
   Restart `npm run dev` (or redeploy).

## Automatic Tabs Created on First Request
- **Registrations** — every entry with `Day`, `Slot`, `10-min Time Window` (`7:00 PM – 10:00 PM` base, extended past 10 PM automatically when >18 per day), `Extended Slot`, `QR Token`, `Checked In`, and `Checked In At`.
- **Attendance** — every organizer QR scan appends a **new row with IST timestamp** (`ATTENDED` or `DUPLICATE_SCAN`).
- **Settings** — edit `venue` (`Google Meet`), `meet_link`, `event_date_day1`, `event_date_day2`, or `registration_open` directly inside the sheet anytime!

To export as Excel anytime: **File → Download → Microsoft Excel (`.xlsx`)** (or click **Export CSV** inside `/showcase/admin`).
