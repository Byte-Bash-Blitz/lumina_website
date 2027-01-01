# Google Sheets Update & Setup Guide

## Already Deployed? Update in 3 Clicks (Same URL!)
1. Open your Google Sheet → **Extensions → Apps Script** (use Incognito if signed into multiple Google accounts).
2. Replace `Code.gs` with the full contents of [Code.gs](./Code.gs) and click **Save**.
3. Click **Deploy → Manage deployments → Edit (pencil icon) → Version: `New version` → Deploy**.

Your existing `VITE_SHEETS_WEBAPP_URL` in `.env` stays **exactly the same**.

> **Tip for existing `Settings` tab:** If your sheet already has an old `Settings` tab with `slot_start_hour = 19` and `base_window_minutes = 180`, update those rows to:
> - `event_date_day1`: `Jan 9, 2027`
> - `event_date_day2`: `Jan 10, 2027`
> - `slot_start_hour`: `19`
> - `slot_start_minute`: `10`
> - `slot_minutes`: `10`
> - `base_window_minutes`: `140`
> - `soft_day_batch`: `14`

## Schedule & Simplified Fields
- **Dates:** `Jan 9` and `Jan 10` (existing `Day 1` / `Day 2` rows are read automatically as `Jan 9` / `Jan 10`).
- **Timing:** `07:10 PM – 09:30 PM IST`, **10 min per slot** (**strictly 14 slots per day = 28 max** across `Jan 9` and `Jan 10`).
- **Required fields:** `Name`, `Clan`, `Project Name`, `Tech Stack`, and selected `Date + Slot`. `Project Link` and `Description` are optional.
- **Tabs:** `Registrations`, `Attendance` (timestamped log row per scan), and `Settings`.
