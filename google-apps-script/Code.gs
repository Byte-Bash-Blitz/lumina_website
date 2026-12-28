/**
 * LUMINA — Project Showcase Registration & Attendance Backend (Google Sheets)
 * ---------------------------------------------------------------------------
 * Paste this entire file into: Google Sheet -> Extensions -> Apps Script
 *
 * One-time Script Property (Project Settings -> Script Properties):
 *   Key:   ORGANISER_PIN
 *   Value: choose your secret PIN (e.g. 482910)
 *
 * Deploy -> New deployment -> Web app:
 *   Execute as: Me
 *   Who has access: Anyone
 *
 * Copy the Web app URL ending in /exec into your site's .env as:
 *   VITE_SHEETS_WEBAPP_URL=https://script.google.com/macros/s/XXXX/exec
 */

const SHEET_REGS = 'Registrations'
const SHEET_ATTENDANCE = 'Attendance'
const SHEET_SETTINGS = 'Settings'

const REG_HEADERS = [
  'Timestamp',
  'Pass ID',
  'Day',
  'Slot',
  'Time Window',
  'Extended Slot',
  'Name',
  'Reg No',
  'Department',
  'Year',
  'Section',
  'Clan',
  'Email',
  'Project Title',
  'Category',
  'Format',
  'Team Members',
  'Tech Stack',
  'Description',
  'Project Link',
  'QR Token',
  'Checked In',
  'Checked In At',
]

const ATTENDANCE_HEADERS = [
  'Scan Time',
  'Pass ID',
  'Name',
  'Reg No',
  'Clan',
  'Day',
  'Slot',
  'Time Window',
  'Project Title',
  'Scan Status',
  'Marked By',
]

const DEFAULT_SETTINGS = [
  ['registration_open', 'TRUE'],
  ['event_date_day1', 'TBA · Day 1'],
  ['event_date_day2', 'TBA · Day 2'],
  ['venue', 'Google Meet'],
  ['meet_link', ''],
  ['slot_start_hour', '19'],      // 7:00 PM IST
  ['slot_minutes', '10'],         // 10 mins per participant
  ['base_window_minutes', '180'], // 7:00 PM - 10:00 PM base window (18 slots)
  ['soft_day_batch', '20'],       // First 20 Day 1, next 20 Day 2, 41+ split evenly Day 1 & Day 2
  ['year_prefix', '2027'],
]

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON)
}

function getSpreadsheet() {
  return SpreadsheetApp.getActiveSpreadsheet()
}

function ensureSheet(name, headers, seedRows) {
  const ss = getSpreadsheet()
  let sh = ss.getSheetByName(name)
  if (!sh) {
    sh = ss.insertSheet(name)
    if (headers && headers.length) {
      sh.appendRow(headers)
      sh.setFrozenRows(1)
    }
    if (seedRows && seedRows.length) {
      seedRows.forEach(function (r) { sh.appendRow(r) })
    }
  } else if (headers && headers.length && sh.getLastRow() === 0) {
    sh.appendRow(headers)
    sh.setFrozenRows(1)
  }
  return sh
}

function ensureAllSheets() {
  const regs = ensureSheet(SHEET_REGS, REG_HEADERS)
  const att = ensureSheet(SHEET_ATTENDANCE, ATTENDANCE_HEADERS)
  const set = ensureSheet(SHEET_SETTINGS, ['Key', 'Value'], DEFAULT_SETTINGS)
  return { regs: regs, att: att, set: set }
}

function getSettings(setSheet) {
  const map = {}
  DEFAULT_SETTINGS.forEach(function (pair) { map[pair[0]] = pair[1] })
  const values = setSheet.getDataRange().getValues()
  for (let i = 1; i < values.length; i++) {
    const k = String(values[i][0] || '').trim()
    if (k) map[k] = String(values[i][1] == null ? '' : values[i][1]).trim()
  }
  return map
}

function setSetting(setSheet, key, val) {
  const values = setSheet.getDataRange().getValues()
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === key) {
      setSheet.getRange(i + 1, 2).setValue(String(val))
      return
    }
  }
  setSheet.appendRow([key, String(val)])
}

function getOrganiserPin() {
  return String(PropertiesService.getScriptProperties().getProperty('ORGANISER_PIN') || '').trim()
}

function checkPin(pin) {
  const expected = getOrganiserPin()
  if (!expected) return { ok: false, error: 'Set ORGANISER_PIN in Apps Script Project Settings -> Script Properties.' }
  if (String(pin || '').trim() !== expected) return { ok: false, error: 'Invalid organiser PIN.' }
  return { ok: true }
}

function formatMinutes12h(totalMins) {
  const wrapped = ((totalMins % 1440) + 1440) % 1440
  const h24 = Math.floor(wrapped / 60)
  const m = wrapped % 60
  const ampm = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return ('0' + h12).slice(-2) + ':' + ('0' + m).slice(-2) + ' ' + ampm
}

function computeTimeWindow(slotNum, settings) {
  const startMins = Number(settings.slot_start_hour || 19) * 60
  const dur = Number(settings.slot_minutes || 10)
  const baseCount = Math.floor(Number(settings.base_window_minutes || 180) / dur)
  const s = startMins + (slotNum - 1) * dur
  const e = s + dur
  return {
    timeWindow: formatMinutes12h(s) + ' – ' + formatMinutes12h(e) + ' IST',
    isExtended: slotNum > baseCount,
  }
}

function assignDayAndSlot(day1Count, day2Count, settings) {
  const batch = Number(settings.soft_day_batch || 20)
  let day = 'Day 1'
  let slotNum = day1Count + 1
  if (day1Count < batch) {
    day = 'Day 1'
    slotNum = day1Count + 1
  } else if (day2Count < batch) {
    day = 'Day 2'
    slotNum = day2Count + 1
  } else if (day1Count <= day2Count) {
    // 41+ split evenly across Day 1 and Day 2 (never create Day 3!)
    day = 'Day 1'
    slotNum = day1Count + 1
  } else {
    day = 'Day 2'
    slotNum = day2Count + 1
  }
  const tw = computeTimeWindow(slotNum, settings)
  return {
    day: day,
    slotNum: slotNum,
    slot: 'Slot ' + ('0' + slotNum).slice(-2),
    timeWindow: tw.timeWindow,
    isExtended: tw.isExtended,
  }
}

function rowToObject(row, includePrivate) {
  const base = {
    created_at: row[0],
    pass_id: String(row[1] || ''),
    day: String(row[2] || 'Day 1'),
    event_id: String(row[2] || 'Day 1') === 'Day 2' ? 'project_showcase_community_2025_day2' : 'project_showcase_community_2025',
    slot: String(row[3] || ''),
    time_window: String(row[4] || ''),
    extended_slot: String(row[5] || '') === 'YES',
    name: String(row[6] || ''),
    reg_no: String(row[7] || ''),
    department: String(row[8] || ''),
    year: String(row[9] || ''),
    section: String(row[10] || ''),
    clan: String(row[11] || ''),
    project_title: String(row[13] || ''),
    category: String(row[14] || ''),
    participation_type: String(row[15] || 'Individual'),
    team_members: String(row[16] || ''),
    tech_stack: String(row[17] || ''),
    description: String(row[18] || ''),
    project_link: String(row[19] || ''),
    checked_in: String(row[21] || '').toUpperCase() === 'YES',
    checked_in_at: String(row[22] || ''),
  }
  if (includePrivate) {
    base.email = String(row[12] || '')
    base.qr_token = String(row[20] || '')
  }
  return base
}

function collectBookedSlots(regsSheet) {
  const rows = regsSheet.getDataRange().getValues()
  const booked = { 'Day 1': [], 'Day 2': [] }
  for (let i = 1; i < rows.length; i++) {
    if (!rows[i][1]) continue
    const day = String(rows[i][2] || 'Day 1') === 'Day 2' ? 'Day 2' : 'Day 1'
    const slot = String(rows[i][3] || '').trim()
    if (slot) booked[day].push(slot)
  }
  return booked
}

function parseSlotNum(slotLabel) {
  const m = String(slotLabel || '').match(/\d+/)
  return m ? Math.max(1, parseInt(m[0], 10)) : 0
}

function computeStats(regsSheet, settings) {
  const rows = regsSheet.getDataRange().getValues()
  let total = 0
  let day1 = 0
  let day2 = 0
  let attended = 0
  const bookedSlots = { 'Day 1': [], 'Day 2': [] }
  const clans = { Lumina: 0, Aura7f: 0, Belmonts: 0, 'Shadastria Adepti': 0 }

  for (let i = 1; i < rows.length; i++) {
    if (!rows[i][1]) continue
    total++
    const dayKey = String(rows[i][2]) === 'Day 2' ? 'Day 2' : 'Day 1'
    if (dayKey === 'Day 2') day2++
    else day1++
    const slotLbl = String(rows[i][3] || '').trim()
    if (slotLbl) bookedSlots[dayKey].push(slotLbl)
    if (String(rows[i][21]).toUpperCase() === 'YES') attended++
    const clan = String(rows[i][11] || '').trim()
    if (clans.hasOwnProperty(clan)) clans[clan]++
  }

  return {
    ok: true,
    total: total,
    day1: day1,
    day2: day2,
    attended: attended,
    clans: clans,
    booked_slots: bookedSlots,
    registration_open: String(settings.registration_open).toUpperCase() !== 'FALSE',
    event_date_day1: settings.event_date_day1 || 'TBA · Day 1',
    event_date_day2: settings.event_date_day2 || 'TBA · Day 2',
    venue: settings.venue || 'Google Meet',
    meet_link: settings.meet_link || '',
  }
}

function doGet(e) {
  const params = (e && e.parameter) || {}
  const action = String(params.action || 'stats').trim()
  const sheets = ensureAllSheets()
  const settings = getSettings(sheets.set)

  if (action === 'stats') {
    return jsonOut(computeStats(sheets.regs, settings))
  }

  if (action === 'slots') {
    return jsonOut({
      ok: true,
      booked_slots: collectBookedSlots(sheets.regs),
      registration_open: String(settings.registration_open).toUpperCase() !== 'FALSE',
      venue: settings.venue || 'Google Meet',
      slot_minutes: Number(settings.slot_minutes || 10),
      soft_day_batch: Number(settings.soft_day_batch || 20),
    })
  }

  if (action === 'verify_pass') {
    const passId = String(params.pass_id || '').trim().toUpperCase()
    const token = String(params.t || '').trim()
    if (!passId || !token) return jsonOut({ ok: false, error: 'Missing pass ID or token.' })

    const rows = sheets.regs.getDataRange().getValues()
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][1]).trim().toUpperCase() === passId && String(rows[i][20]).trim() === token) {
        const pass = rowToObject(rows[i], false)
        return jsonOut({
          ok: true,
          pass: pass,
          event_meta: {
            venue: settings.venue || 'Google Meet',
            meet_link: settings.meet_link || '',
            eventDate: pass.day === 'Day 2' ? settings.event_date_day2 : settings.event_date_day1,
            eventTime: pass.time_window || '07:00 PM – 10:00 PM IST',
          },
        })
      }
    }
    return jsonOut({ ok: false, error: 'Pass not found or invalid verification link.' })
  }

  return jsonOut({ ok: false, error: 'Unknown action.' })
}

function doPost(e) {
  let body = {}
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}')
  } catch (err) {
    return jsonOut({ ok: false, error: 'Invalid JSON request body.' })
  }

  const action = String(body.action || '').trim()
  const lock = LockService.getScriptLock()
  lock.waitLock(20000)

  try {
    const sheets = ensureAllSheets()
    const settings = getSettings(sheets.set)

    if (action === 'register') {
      if (String(settings.registration_open).toUpperCase() === 'FALSE') {
        return jsonOut({ ok: false, code: 'CLOSED', error: 'Project Showcase registrations are currently closed.' })
      }

      const regNo = String(body.reg_no || '').trim().toUpperCase()
      const email = String(body.email || '').trim().toLowerCase()
      const name = String(body.name || '').trim()
      if (!name || !regNo || !email || !String(body.project_title || '').trim()) {
        return jsonOut({ ok: false, error: 'Please complete all required fields.' })
      }

      const rows = sheets.regs.getDataRange().getValues()
      let day1Count = 0
      let day2Count = 0
      let count = 0
      const bookedMap = { 'Day 1': {}, 'Day 2': {} }
      for (let i = 1; i < rows.length; i++) {
        if (!rows[i][1]) continue
        count++
        if (String(rows[i][7]).trim().toUpperCase() === regNo) {
          return jsonOut({
            ok: false,
            code: 'DUPLICATE',
            error: 'This Register No. is already registered. Open "My Pass" to view your pass.',
          })
        }
        const existingDay = String(rows[i][2]) === 'Day 2' ? 'Day 2' : 'Day 1'
        const existingSlot = String(rows[i][3] || '').trim()
        if (existingDay === 'Day 2') day2Count++
        else day1Count++
        if (existingSlot) bookedMap[existingDay][existingSlot] = true
      }

      const prefDayRaw = String(body.preferred_day || '').trim()
      const prefSlotRaw = String(body.preferred_slot || '').trim()
      let assigned = null

      if (prefDayRaw && prefSlotRaw) {
        const chosenDay = prefDayRaw === 'Day 2' ? 'Day 2' : 'Day 1'
        const slotNum = parseSlotNum(prefSlotRaw)
        if (slotNum < 1) {
          return jsonOut({ ok: false, error: 'Please pick a valid showcase slot.' })
        }
        const chosenSlot = 'Slot ' + ('0' + slotNum).slice(-2)
        if (bookedMap[chosenDay][chosenSlot]) {
          return jsonOut({
            ok: false,
            code: 'SLOT_TAKEN',
            error: chosenDay + ' · ' + chosenSlot + ' is already booked. Choose another open slot.',
          })
        }
        const tw = computeTimeWindow(slotNum, settings)
        assigned = {
          day: chosenDay,
          slotNum: slotNum,
          slot: chosenSlot,
          timeWindow: tw.timeWindow,
          isExtended: tw.isExtended,
        }
      } else {
        assigned = assignDayAndSlot(day1Count, day2Count, settings)
      }
      const serial = ('0000' + (count + 1)).slice(-4)
      const passId = 'LUM-' + (settings.year_prefix || '2027') + '-' + serial
      const qrToken = Utilities.getUuid()
      const nowIso = new Date().toISOString()

      const row = [
        nowIso,
        passId,
        assigned.day,
        assigned.slot,
        assigned.timeWindow,
        assigned.isExtended ? 'YES' : 'NO',
        name,
        regNo,
        String(body.department || '').trim(),
        String(body.year || '').trim(),
        String(body.section || 'A').trim(),
        String(body.clan || '').trim(),
        email,
        String(body.project_title || '').trim(),
        String(body.category || '').trim(),
        body.participation_type === 'Team' ? 'Team' : 'Individual',
        body.participation_type === 'Team' ? String(body.team_members || '').trim() : '',
        String(body.tech_stack || '').trim(),
        String(body.description || '').trim(),
        String(body.project_link || '').trim(),
        qrToken,
        'NO',
        '',
      ]
      sheets.regs.appendRow(row)

      const pass = rowToObject(row, true)
      pass.event_date = assigned.day === 'Day 2' ? settings.event_date_day2 : settings.event_date_day1
      pass.venue = settings.venue || 'Google Meet'
      pass.meet_link = settings.meet_link || ''
      return jsonOut({ ok: true, pass: pass })
    }

    if (action === 'lookup_pass') {
      const regNo = String(body.reg_no || '').trim().toUpperCase()
      const email = String(body.email || '').trim().toLowerCase()
      if (!regNo || !email) return jsonOut({ ok: false, error: 'Enter both Register No. and Email.' })

      const rows = sheets.regs.getDataRange().getValues()
      for (let i = 1; i < rows.length; i++) {
        if (
          String(rows[i][7]).trim().toUpperCase() === regNo &&
          String(rows[i][12]).trim().toLowerCase() === email
        ) {
          const pass = rowToObject(rows[i], true)
          pass.venue = settings.venue || 'Google Meet'
          pass.meet_link = settings.meet_link || ''
          return jsonOut({ ok: true, pass: pass })
        }
      }
      return jsonOut({ ok: false, error: 'No matching registration found for that Register No. and Email.' })
    }

    if (action === 'checkin') {
      const auth = checkPin(body.pin)
      if (!auth.ok) return jsonOut({ ok: false, code: 'AUTH', error: auth.error })

      const token = String(body.qr_token || '').trim()
      const passId = String(body.pass_id || '').trim().toUpperCase()
      const markedBy = String(body.marked_by || 'Organiser').trim()
      const rows = sheets.regs.getDataRange().getValues()

      for (let i = 1; i < rows.length; i++) {
        const matchToken = token && String(rows[i][20]).trim() === token
        const matchPass = passId && String(rows[i][1]).trim().toUpperCase() === passId && !token
        if (matchToken || matchPass) {
          const nowStr = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy, hh:mm:ss a') + ' IST'
          const already = String(rows[i][21]).toUpperCase() === 'YES'
          const scanStatus = already ? 'DUPLICATE_SCAN' : 'ATTENDED'

          // Always append a NEW entry row into the Attendance tab with timestamp!
          sheets.att.appendRow([
            nowStr,
            rows[i][1],
            rows[i][6],
            rows[i][7],
            rows[i][11],
            rows[i][2],
            rows[i][3],
            rows[i][4],
            rows[i][13],
            scanStatus,
            markedBy,
          ])

          if (!already) {
            sheets.regs.getRange(i + 1, 22).setValue('YES')
            sheets.regs.getRange(i + 1, 23).setValue(nowStr)
          }

          return jsonOut({
            ok: true,
            status: already ? 'already_checked_in' : 'checked_in',
            message: already
              ? 'Already attended at ' + String(rows[i][22] || nowStr) + ' (duplicate scan logged).'
              : 'Attendance marked at ' + nowStr + '!',
            name: String(rows[i][6]),
            pass_id: String(rows[i][1]),
            day: String(rows[i][2]),
            slot: String(rows[i][3]),
            time_window: String(rows[i][4]),
            checked_in_at: already ? String(rows[i][22]) : nowStr,
          })
        }
      }
      return jsonOut({ ok: false, status: 'not_found', error: 'No matching pass found for this QR code.' })
    }

    if (action === 'admin_list') {
      const auth = checkPin(body.pin)
      if (!auth.ok) return jsonOut({ ok: false, code: 'AUTH', error: auth.error })

      const rows = sheets.regs.getDataRange().getValues()
      const list = []
      for (let i = 1; i < rows.length; i++) {
        if (!rows[i][1]) continue
        list.push(rowToObject(rows[i], true))
      }
      list.reverse()
      const stats = computeStats(sheets.regs, settings)
      return jsonOut({
        ok: true,
        rows: list,
        stats: stats,
        attendance_logs: Math.max(0, sheets.att.getLastRow() - 1),
      })
    }

    if (action === 'toggle_open') {
      const auth = checkPin(body.pin)
      if (!auth.ok) return jsonOut({ ok: false, code: 'AUTH', error: auth.error })
      const next = Boolean(body.registration_open)
      setSetting(sheets.set, 'registration_open', next ? 'TRUE' : 'FALSE')
      return jsonOut({ ok: true, registration_open: next })
    }

    return jsonOut({ ok: false, error: 'Unknown action.' })
  } finally {
    lock.releaseLock()
  }
}
