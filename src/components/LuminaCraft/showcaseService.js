import {
  SHOWCASE_CONFIG,
  assignDayAndSlot,
  computeSlotTimeWindow,
  parseSlotNumber,
} from './showcaseConfig'

const DRAFT_KEY = 'lumina_craft_draft_v1'
const DEMO_KEY = 'lumina_craft_demo_entries_v1'
const DEMO_ATTENDANCE_KEY = 'lumina_craft_demo_attendance_v1'
const DEMO_SETTINGS_KEY = 'lumina_craft_demo_settings_v1'
const MY_LAST_PASS_KEY = 'lumina_craft_last_pass_v1'

const SHEETS_URL = String(import.meta.env?.VITE_SHEETS_WEBAPP_URL ?? '').trim()

/** True when Google Sheets Apps Script Web App URL is configured. */
export const isBackendConfigured = () => Boolean(SHEETS_URL)

export function loadDraft() {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function saveDraft(draft) {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {}
}

export function clearDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY)
  } catch {}
}

export function saveLastPass(pass) {
  try {
    window.localStorage.setItem(MY_LAST_PASS_KEY, JSON.stringify(pass))
  } catch {}
}

export function loadLastPass() {
  try {
    const raw = window.localStorage.getItem(MY_LAST_PASS_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

function makeUuidFallback() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return 'tok-' + Math.random().toString(16).slice(2) + '-' + Date.now().toString(16)
}

function normalizePass(pass, isDemo = false) {
  if (!pass) return null
  const slotNum = parseSlotNumber(pass.slot)
  const fallbackTw = computeSlotTimeWindow(slotNum)
  const day =
    pass.day ||
    (pass.event_id === SHOWCASE_CONFIG.day2EventId ? 'Day 2' : 'Day 1')
  return {
    ...pass,
    day,
    event_id: day === 'Day 2' ? SHOWCASE_CONFIG.day2EventId : SHOWCASE_CONFIG.day1EventId,
    time_window: pass.time_window || fallbackTw.timeWindow,
    extended_slot: pass.extended_slot ?? fallbackTw.isExtended,
    venue: pass.venue || SHOWCASE_CONFIG.venueDisplay,
    isDemo,
  }
}

async function postToSheets(payload) {
  // text/plain keeps Apps Script requests as CORS simple requests (zero OPTIONS preflight failure!)
  const res = await fetch(SHEETS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  })
  const text = await res.text()
  let data = {}
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Unexpected response from Google Sheets backend. Check Apps Script deployment access ("Anyone").')
  }
  if (!res.ok || data?.ok === false) {
    const err = new Error(data?.error || 'Request to Google Sheets failed.')
    err.code = data?.code
    throw err
  }
  return data
}

async function getFromSheets(params) {
  const qs = new URLSearchParams(params).toString()
  const sep = SHEETS_URL.includes('?') ? '&' : '?'
  const res = await fetch(`${SHEETS_URL}${sep}${qs}`, { redirect: 'follow' })
  const text = await res.text()
  let data = {}
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Unexpected response from Google Sheets backend.')
  }
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || 'Unable to load data from Google Sheets.')
  }
  return data
}

function normalizeBookedSlots(raw) {
  return {
    'Day 1': Array.isArray(raw?.['Day 1']) ? raw['Day 1'].map(String) : [],
    'Day 2': Array.isArray(raw?.['Day 2']) ? raw['Day 2'].map(String) : [],
  }
}

function computeDemoStats() {
  const entries = readJson(DEMO_KEY, [])
  const settings = readJson(DEMO_SETTINGS_KEY, { registration_open: true, meet_link: '' })
  const bookedSlots = { 'Day 1': [], 'Day 2': [] }
  entries.forEach((e) => {
    const dayKey = (e.day || (e.event_id === SHOWCASE_CONFIG.day2EventId ? 'Day 2' : 'Day 1')) === 'Day 2' ? 'Day 2' : 'Day 1'
    if (e.slot) bookedSlots[dayKey].push(String(e.slot))
  })
  const day1 = bookedSlots['Day 1'].length
  const day2 = bookedSlots['Day 2'].length
  const attended = entries.filter((e) => e.checked_in).length
  const clans = { Lumina: 0, Aura7f: 0, Belmonts: 0, 'Shadastria Adepti': 0 }
  entries.forEach((e) => {
    if (e.clan in clans) clans[e.clan] += 1
  })
  return {
    total: entries.length,
    day1,
    day2,
    attended,
    clans,
    bookedSlots,
    registrationOpen: Boolean(settings.registration_open ?? true),
    isDemo: true,
    eventDate: SHOWCASE_CONFIG.dateDisplay,
    eventDateDay1: SHOWCASE_CONFIG.dateDisplay,
    eventDateDay2: SHOWCASE_CONFIG.dateDisplay,
    eventTime: SHOWCASE_CONFIG.timeDisplay,
    venue: SHOWCASE_CONFIG.venueDisplay,
    meet_link: settings.meet_link || '',
  }
}

/**
 * Public aggregate stats (total registered — NO cap, Day 1 & Day 2 counts, clan breakdown).
 * Never falls back to demo mode when VITE_SHEETS_WEBAPP_URL is set and fails.
 */
export async function fetchShowcaseStats() {
  if (!SHEETS_URL) return computeDemoStats()

  const data = await getFromSheets({ action: 'stats' })
  return {
    total: Number(data?.total ?? 0),
    day1: Number(data?.day1 ?? 0),
    day2: Number(data?.day2 ?? 0),
    attended: Number(data?.attended ?? 0),
    clans: {
      Lumina: Number(data?.clans?.Lumina ?? 0),
      Aura7f: Number(data?.clans?.Aura7f ?? 0),
      Belmonts: Number(data?.clans?.Belmonts ?? 0),
      'Shadastria Adepti': Number(data?.clans?.['Shadastria Adepti'] ?? 0),
    },
    bookedSlots: normalizeBookedSlots(data?.booked_slots),
    registrationOpen: Boolean(data?.registration_open ?? true),
    isDemo: false,
    eventDate: data?.event_date_day1 || SHOWCASE_CONFIG.dateDisplay,
    eventDateDay1: data?.event_date_day1 || SHOWCASE_CONFIG.dateDisplay,
    eventDateDay2: data?.event_date_day2 || SHOWCASE_CONFIG.dateDisplay,
    eventTime: SHOWCASE_CONFIG.timeDisplay,
    venue: data?.venue || SHOWCASE_CONFIG.venueDisplay,
    meet_link: data?.meet_link || '',
  }
}

/** Fetch live booked slot lists for Day 1 & Day 2 (zero PII exposed). */
export async function fetchBookedSlots() {
  if (!SHEETS_URL) {
    const demo = computeDemoStats()
    return {
      bookedSlots: demo.bookedSlots,
      registrationOpen: demo.registrationOpen,
      supportsLiveSlots: true,
    }
  }
  try {
    const data = await getFromSheets({ action: 'slots' })
    return {
      bookedSlots: normalizeBookedSlots(data?.booked_slots),
      registrationOpen: Boolean(data?.registration_open ?? true),
      supportsLiveSlots: true,
    }
  } catch (err) {
    // Fallback cleanly if an older Code.gs deployment hasn't added action=slots yet
    const stats = await fetchShowcaseStats()
    return {
      bookedSlots: stats.bookedSlots || { 'Day 1': [], 'Day 2': [] },
      registrationOpen: stats.registrationOpen,
      supportsLiveSlots: Boolean(stats.bookedSlots && ('Day 1' in stats.bookedSlots)),
      warning: err?.message?.includes('Unknown action')
        ? 'Redeploy Code.gs (New version) so booked slots lock live in Google Sheets.'
        : '',
    }
  }
}

/**
 * Register a participant with their chosen Day 1 / Day 2 10-min slot (or auto-fallback if omitted).
 */
export async function submitShowcaseRegistration(form) {
  const sanitized = {
    name: String(form.name ?? '').trim(),
    reg_no: String(form.reg_no ?? '').trim().toUpperCase(),
    department: String(form.department ?? '').trim(),
    year: String(form.year ?? '').trim(),
    section: String(form.section ?? 'A').trim(),
    clan: String(form.clan ?? '').trim(),
    email: String(form.email ?? '').trim().toLowerCase(),
    project_title: String(form.project_title ?? '').trim(),
    category: String(form.category ?? '').trim(),
    participation_type: form.participation_type === 'Team' ? 'Team' : 'Individual',
    team_members: form.participation_type === 'Team' ? String(form.team_members ?? '').trim() : '',
    description: String(form.description ?? '').trim(),
    tech_stack: String(form.tech_stack ?? '').trim(),
    project_link: String(form.project_link ?? '').trim(),
    // Optional hook for future manual slot selection:
    preferred_day: form.preferred_day || '',
    preferred_slot: form.preferred_slot || '',
  }

  // Local preview mode ONLY when VITE_SHEETS_WEBAPP_URL is unset
  if (!SHEETS_URL) {
    const settings = readJson(DEMO_SETTINGS_KEY, { registration_open: true })
    if (settings.registration_open === false) {
      throw new Error('Project Showcase registrations are currently closed.')
    }
    const existing = readJson(DEMO_KEY, [])
    if (existing.some((e) => e.reg_no === sanitized.reg_no)) {
      const err = new Error('This Register No. is already registered in local preview.')
      err.code = 'DUPLICATE'
      throw err
    }

    let assigned = null
    if (sanitized.preferred_day && sanitized.preferred_slot) {
      const chosenDay = sanitized.preferred_day === 'Day 2' ? 'Day 2' : 'Day 1'
      const slotNum = parseSlotNumber(sanitized.preferred_slot)
      const chosenSlot = `Slot ${String(slotNum).padStart(2, '0')}`
      const taken = existing.some(
        (e) =>
          ((e.day || (e.event_id === SHOWCASE_CONFIG.day2EventId ? 'Day 2' : 'Day 1')) === chosenDay) &&
          String(e.slot).trim() === chosenSlot
      )
      if (taken) {
        const err = new Error(`${chosenDay} · ${chosenSlot} is already booked. Pick another open slot.`)
        err.code = 'SLOT_TAKEN'
        throw err
      }
      const { timeWindow, isExtended } = computeSlotTimeWindow(slotNum)
      assigned = {
        day: chosenDay,
        event_id: chosenDay === 'Day 2' ? SHOWCASE_CONFIG.day2EventId : SHOWCASE_CONFIG.day1EventId,
        slotNum,
        slot: chosenSlot,
        time_window: timeWindow,
        extended_slot: isExtended,
      }
    } else {
      const day1Count = existing.filter((e) => (e.day || (e.event_id === SHOWCASE_CONFIG.day2EventId ? 'Day 2' : 'Day 1')) === 'Day 1').length
      const day2Count = existing.filter((e) => (e.day || (e.event_id === SHOWCASE_CONFIG.day2EventId ? 'Day 2' : 'Day 1')) === 'Day 2').length
      assigned = assignDayAndSlot(day1Count, day2Count)
    }
    const serial = String(existing.length + 1).padStart(4, '0')
    const pass = normalizePass(
      {
        ...sanitized,
        id: makeUuidFallback(),
        day: assigned.day,
        event_id: assigned.event_id,
        slot: assigned.slot,
        time_window: assigned.time_window,
        extended_slot: assigned.extended_slot,
        pass_id: `LUM-${SHOWCASE_CONFIG.yearPrefix}-${serial}`,
        qr_token: makeUuidFallback(),
        checked_in: false,
        checked_in_at: '',
        venue: SHOWCASE_CONFIG.venueDisplay,
        created_at: new Date().toISOString(),
      },
      true
    )
    writeJson(DEMO_KEY, [...existing, pass])
    clearDraft()
    saveLastPass(pass)
    return pass
  }

  const data = await postToSheets({ action: 'register', ...sanitized })
  const pass = normalizePass(data.pass, false)
  clearDraft()
  saveLastPass(pass)
  return pass
}

/** Retrieve an existing pass by verifying BOTH Register No. & Email. */
export async function lookupShowcasePass(regNo, email) {
  const cleanReg = String(regNo ?? '').trim().toUpperCase()
  const cleanEmail = String(email ?? '').trim().toLowerCase()
  if (!cleanReg || !cleanEmail) {
    throw new Error('Enter both your Register No. and Email.')
  }

  if (!SHEETS_URL) {
    const found = readJson(DEMO_KEY, []).find(
      (e) => e.reg_no === cleanReg && e.email === cleanEmail
    )
    if (!found) {
      throw new Error('No preview pass found matching that Register No. and Email.')
    }
    return normalizePass(found, true)
  }

  const data = await postToSheets({
    action: 'lookup_pass',
    reg_no: cleanReg,
    email: cleanEmail,
  })
  return normalizePass(data.pass, false)
}

/** Public verification fetch used when ANY phone camera scans the QR URL (/showcase/pass/:passId?t=...). */
export async function verifyPublicPass(passId, token) {
  const cleanId = String(passId ?? '').trim().toUpperCase()
  const cleanTok = String(token ?? '').trim()
  if (!cleanId || !cleanTok) {
    throw new Error('Invalid or incomplete pass QR link.')
  }

  if (!SHEETS_URL) {
    const found = readJson(DEMO_KEY, []).find(
      (e) => String(e.pass_id).toUpperCase() === cleanId && String(e.qr_token) === cleanTok
    )
    if (!found) {
      throw new Error('Pass not found in local preview storage.')
    }
    const settings = readJson(DEMO_SETTINGS_KEY, { meet_link: '' })
    const pass = normalizePass(found, true)
    return {
      pass,
      eventMeta: {
        venue: SHOWCASE_CONFIG.venueDisplay,
        meet_link: settings.meet_link || '',
        eventDate: SHOWCASE_CONFIG.dateDisplay,
        eventTime: pass.time_window,
      },
    }
  }

  const data = await getFromSheets({ action: 'verify_pass', pass_id: cleanId, t: cleanTok })
  const pass = normalizePass(data.pass, false)
  return {
    pass,
    eventMeta: {
      venue: data?.event_meta?.venue || SHOWCASE_CONFIG.venueDisplay,
      meet_link: data?.event_meta?.meet_link || '',
      eventDate: data?.event_meta?.eventDate || SHOWCASE_CONFIG.dateDisplay,
      eventTime: data?.event_meta?.eventTime || pass.time_window,
    },
  }
}

/** Organiser PIN: fetch all registrations & attendance log count from Google Sheets. */
export async function adminFetchAll(pin) {
  if (!SHEETS_URL) {
    const rows = readJson(DEMO_KEY, []).map((r) => normalizePass(r, true)).reverse()
    const logs = readJson(DEMO_ATTENDANCE_KEY, [])
    return {
      rows,
      stats: computeDemoStats(),
      attendanceLogs: logs.length,
    }
  }
  const data = await postToSheets({ action: 'admin_list', pin })
  return {
    rows: (data.rows || []).map((r) => normalizePass(r, false)),
    stats: {
      total: Number(data?.stats?.total ?? 0),
      day1: Number(data?.stats?.day1 ?? 0),
      day2: Number(data?.stats?.day2 ?? 0),
      attended: Number(data?.stats?.attended ?? 0),
      clans: data?.stats?.clans || {},
      registrationOpen: Boolean(data?.stats?.registration_open ?? true),
      venue: data?.stats?.venue || SHOWCASE_CONFIG.venueDisplay,
      meet_link: data?.stats?.meet_link || '',
    },
    attendanceLogs: Number(data?.attendance_logs ?? 0),
  }
}

/** Organiser PIN: open or close showcase registrations. */
export async function adminToggleRegistrationOpen(pin, nextOpen) {
  if (!SHEETS_URL) {
    const curr = readJson(DEMO_SETTINGS_KEY, { registration_open: true })
    writeJson(DEMO_SETTINGS_KEY, { ...curr, registration_open: Boolean(nextOpen) })
    return { registration_open: Boolean(nextOpen) }
  }
  return postToSheets({ action: 'toggle_open', pin, registration_open: Boolean(nextOpen) })
}

/** Extract { pass_id, qr_token } from a scanned QR URL, legacy JSON payload, or raw token/pass ID. */
export function extractPassRefFromQr(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return { pass_id: '', qr_token: '' }

  // 1) New URL QR: https://.../showcase/pass/LUM-2027-0001?t=uuid
  if (s.includes('/showcase/pass/')) {
    try {
      const u = new URL(s.startsWith('http') ? s : `https://local.invalid${s.startsWith('/') ? '' : '/'}${s}`)
      const m = u.pathname.match(/\/showcase\/pass\/([^/?#]+)/i)
      return {
        pass_id: m ? decodeURIComponent(m[1]).toUpperCase() : '',
        qr_token: u.searchParams.get('t') || '',
      }
    } catch {}
  }

  // 2) Legacy JSON QR fallback
  if (s.startsWith('{')) {
    try {
      const parsed = JSON.parse(s)
      return {
        pass_id: String(parsed.pass_id || '').toUpperCase(),
        qr_token: String(parsed.token || parsed.qr_token || ''),
      }
    } catch {}
  }

  // 3) Plain Pass ID vs raw UUID token
  if (/^LUM-\d{4}-\d+$/i.test(s)) return { pass_id: s.toUpperCase(), qr_token: '' }
  return { pass_id: '', qr_token: s }
}

/** Organiser PIN: mark attendance (ALWAYS logs a new timestamped row in the Attendance tab!). */
export async function adminCheckInPass(pin, rawQrOrToken, markedBy = 'Organiser') {
  const { pass_id, qr_token } = extractPassRefFromQr(rawQrOrToken)
  if (!pass_id && !qr_token) {
    throw new Error('Could not read a valid Pass ID or QR token.')
  }

  if (!SHEETS_URL) {
    const entries = readJson(DEMO_KEY, [])
    const idx = entries.findIndex(
      (e) =>
        (qr_token && e.qr_token === qr_token) ||
        (pass_id && !qr_token && String(e.pass_id).toUpperCase() === pass_id)
    )
    if (idx === -1) throw new Error('No preview pass found for this QR code.')
    const row = entries[idx]
    const nowStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'
    const already = Boolean(row.checked_in)
    const logs = readJson(DEMO_ATTENDANCE_KEY, [])
    logs.push({
      scan_time: nowStr,
      pass_id: row.pass_id,
      name: row.name,
      status: already ? 'DUPLICATE_SCAN' : 'ATTENDED',
      marked_by: markedBy,
    })
    writeJson(DEMO_ATTENDANCE_KEY, logs)
    if (!already) {
      entries[idx] = { ...row, checked_in: true, checked_in_at: nowStr }
      writeJson(DEMO_KEY, entries)
    }
    return {
      ok: true,
      status: already ? 'already_checked_in' : 'checked_in',
      message: already
        ? `Already attended at ${row.checked_in_at} (duplicate scan logged).`
        : `Attendance marked at ${nowStr}!`,
      name: row.name,
      pass_id: row.pass_id,
      day: row.day || 'Day 1',
      slot: row.slot,
      time_window: row.time_window,
      checked_in_at: already ? row.checked_in_at : nowStr,
    }
  }

  return postToSheets({
    action: 'checkin',
    pin,
    pass_id,
    qr_token,
    marked_by: markedBy,
  })
}

/** Gentle periodic poll for live aggregate counts from Google Sheets (zero PII). */
export function subscribeShowcaseStats(onUpdate) {
  if (!SHEETS_URL) return () => {}
  const id = window.setInterval(() => onUpdate?.(), 25000)
  return () => window.clearInterval(id)
}

/**
 * Build a REAL scannable URL QR payload so ANY phone camera / Google Lens
 * opens the interactive 3D Pass Verification Page directly!
 */
export function buildQrPayload(pass) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://lumina-showcase.local'
  const id = encodeURIComponent(pass?.pass_id || 'LUM-2027-0001')
  const tok = encodeURIComponent(pass?.qr_token || '')
  return `${origin}/showcase/pass/${id}?t=${tok}`
}
