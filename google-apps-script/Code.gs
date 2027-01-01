/**
 * LUMINA — Project Showcase Registration & Attendance Backend (Google Sheets)
 * ---------------------------------------------------------------------------
 * Dates: Jan 9 & Jan 10, 2027 · 7:10 PM – 9:30 PM IST (14 × 10-min slots/day)
 *
 * Paste this entire file into: Google Sheet -> Extensions -> Apps Script
 * Deploy -> Manage deployments -> Edit (pencil) -> Version: New version -> Deploy
 * (First-time setup only: Script Property ORGANISER_PIN, Execute as: Me, Access: Anyone)
 */

const SHEET_REGS = 'Registrations'
const SHEET_ATTENDANCE = 'Attendance'
const SHEET_SETTINGS = 'Settings'

const DAY1_LABEL = 'Jan 9'
const DAY2_LABEL = 'Jan 10'
const MAX_SLOTS_PER_DAY = 14 // Strictly 14 slots on Jan 9 and 14 slots on Jan 10 (28 max)
const SLOT_START_MINUTES = 19 * 60 + 10 // 7:10 PM IST
const SLOT_DURATION_MINUTES = 10        // 10 min per slot -> Slot 14 ends at 9:30 PM IST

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
  ['event_date_day1', 'Jan 9, 2027'],
  ['event_date_day2', 'Jan 10, 2027'],
  ['venue', 'Google Meet'],
  ['meet_link', ''],
  ['slot_start_hour', '19'],       // 7:10 PM IST (19:10)
  ['slot_start_minute', '10'],     // 10 mins past 7 PM
  ['slot_minutes', '10'],          // 10 mins per participant
  ['base_window_minutes', '140'],  // 7:10 PM – 9:30 PM IST (14 slots)
  ['soft_day_batch', '14'],        // 14 slots per day (Jan 9 & Jan 10)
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

function normalizeDay(raw) {
  const s = String(raw || '').trim().toLowerCase()
  if (s === 'day 2' || s === 'jan 10' || s.indexOf('jan 10') !== -1 || s.indexOf('day2') !== -1) {
    return DAY2_LABEL
  }
  return DAY1_LABEL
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

function computeTimeWindow(slotNum) {
  const s = SLOT_START_MINUTES + (Math.max(1, slotNum) - 1) * SLOT_DURATION_MINUTES
  const e = s + SLOT_DURATION_MINUTES
  return {
    timeWindow: formatMinutes12h(s) + ' – ' + formatMinutes12h(e) + ' IST',
    isExtended: false,
  }
}

function parseSlotNum(slotLabel) {
  const m = String(slotLabel || '').match(/\d+/)
  return m ? Math.max(1, parseInt(m[0], 10)) : 0
}

function assignDayAndSlot(bookedMap) {
  const days = [DAY1_LABEL, DAY2_LABEL]
  for (let d = 0; d < days.length; d++) {
    const day = days[d]
    for (let i = 1; i <= MAX_SLOTS_PER_DAY; i++) {
      const slot = 'Slot ' + ('0' + i).slice(-2)
      if (!bookedMap[day][slot]) {
        const tw = computeTimeWindow(i)
        return {
          day: day,
          slotNum: i,
          slot: slot,
          timeWindow: tw.timeWindow,
          isExtended: false,
        }
      }
    }
  }
  return null
}

function rowToObject(row, includePrivate) {
  const dayLabel = normalizeDay(row[2])
  const base = {
    created_at: row[0],
    pass_id: String(row[1] || ''),
    day: dayLabel,
    event_id: dayLabel === DAY2_LABEL ? 'project_showcase_community_2025_day2' : 'project_showcase_community_2025',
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
  const booked = {}
  booked[DAY1_LABEL] = []
  booked[DAY2_LABEL] = []
  for (let i = 1; i < rows.length; i++) {
    if (!rows[i][1]) continue
    const dayKey = normalizeDay(rows[i][2])
    const slot = String(rows[i][3] || '').trim()
    const num = parseSlotNum(slot)
    if (num >= 1 && num <= MAX_SLOTS_PER_DAY) {
      const normSlot = 'Slot ' + ('0' + num).slice(-2)
      if (booked[dayKey].indexOf(normSlot) === -1) booked[dayKey].push(normSlot)
    }
  }
  return booked
}

function computeStats(regsSheet, settings) {
  const rows = regsSheet.getDataRange().getValues()
  let total = 0
  let day1 = 0
  let day2 = 0
  let attended = 0
  const bookedSlots = {}
  bookedSlots[DAY1_LABEL] = []
  bookedSlots[DAY2_LABEL] = []
  const clans = { Lumina: 0, Aura7f: 0, Belmonts: 0, 'Shadastria Adepti': 0 }

  for (let i = 1; i < rows.length; i++) {
    if (!rows[i][1]) continue
    total++
    const dayKey = normalizeDay(rows[i][2])
    if (dayKey === DAY2_LABEL) day2++
    else day1++
    const slotLbl = String(rows[i][3] || '').trim()
    const num = parseSlotNum(slotLbl)
    if (num >= 1 && num <= MAX_SLOTS_PER_DAY) {
      const normSlot = 'Slot ' + ('0' + num).slice(-2)
      if (bookedSlots[dayKey].indexOf(normSlot) === -1) bookedSlots[dayKey].push(normSlot)
    }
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
    event_date_day1: 'Jan 9, 2027',
    event_date_day2: 'Jan 10, 2027',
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
      soft_day_batch: Number(settings.soft_day_batch || 14),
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
            eventDate: pass.day === DAY2_LABEL ? 'Jan 10, 2027' : 'Jan 9, 2027',
            eventTime: pass.time_window || '07:10 PM – 09:30 PM IST',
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

      const name = String(body.name || '').trim()
      const clan = String(body.clan || '').trim()
      const projectTitle = String(body.project_title || '').trim()
      const techStack = String(body.tech_stack || '').trim()
      const regNo = String(body.reg_no || '').trim().toUpperCase()
      const email = String(body.email || '').trim().toLowerCase()

      if (!name || !clan || !projectTitle || !techStack) {
        return jsonOut({ ok: false, error: 'Enter Name, Clan, Project Name, and Tech Stack.' })
      }

      const rows = sheets.regs.getDataRange().getValues()
      let count = 0
      let maxSerial = 0
      const bookedMap = {}
      bookedMap[DAY1_LABEL] = {}
      bookedMap[DAY2_LABEL] = {}

      for (let i = 1; i < rows.length; i++) {
        if (!rows[i][1]) continue
        count++
        const serialMatch = String(rows[i][1] || '').match(/(\d+)$/)
        if (serialMatch) {
          const parsedSerial = parseInt(serialMatch[1], 10)
          if (parsedSerial > maxSerial) maxSerial = parsedSerial
        }
        const existingReg = String(rows[i][7] || '').trim().toUpperCase()
        const existingName = String(rows[i][6] || '').trim().toLowerCase()
        const existingClan = String(rows[i][11] || '').trim().toLowerCase()
        const existingTitle = String(rows[i][13] || '').trim().toLowerCase()

        if (regNo && existingReg && existingReg === regNo) {
          return jsonOut({
            ok: false,
            code: 'DUPLICATE',
            error: 'This Register No. is already registered. Open "My Pass" to view it.',
          })
        }
        if (
          existingName === name.toLowerCase() &&
          existingClan === clan.toLowerCase() &&
          existingTitle === projectTitle.toLowerCase()
        ) {
          return jsonOut({
            ok: false,
            code: 'DUPLICATE',
            error: 'This project is already registered under your name. Open "My Pass" to view it.',
          })
        }

        const existingDay = normalizeDay(rows[i][2])
        const existingSlotNum = parseSlotNum(rows[i][3])
        if (existingSlotNum >= 1 && existingSlotNum <= MAX_SLOTS_PER_DAY) {
          bookedMap[existingDay]['Slot ' + ('0' + existingSlotNum).slice(-2)] = true
        }
      }

      const prefDayRaw = String(body.preferred_day || '').trim()
      const prefSlotRaw = String(body.preferred_slot || '').trim()
      let assigned = null

      if (prefDayRaw && prefSlotRaw) {
        const chosenDay = normalizeDay(prefDayRaw)
        const slotNum = parseSlotNum(prefSlotRaw)
        if (slotNum < 1 || slotNum > MAX_SLOTS_PER_DAY) {
          return jsonOut({ ok: false, error: 'Please select a slot between Slot 01 and Slot 14.' })
        }
        const chosenSlot = 'Slot ' + ('0' + slotNum).slice(-2)
        if (bookedMap[chosenDay][chosenSlot]) {
          return jsonOut({
            ok: false,
            code: 'SLOT_TAKEN',
            error: chosenDay + ' · ' + chosenSlot + ' is already booked. Pick another slot.',
          })
        }
        const tw = computeTimeWindow(slotNum)
        assigned = {
          day: chosenDay,
          slotNum: slotNum,
          slot: chosenSlot,
          timeWindow: tw.timeWindow,
          isExtended: false,
        }
      } else {
        assigned = assignDayAndSlot(bookedMap)
        if (!assigned) {
          return jsonOut({
            ok: false,
            code: 'FULL',
            error: 'All 28 slots across Jan 9 and Jan 10 are booked.',
          })
        }
      }

      const serial = ('0000' + (Math.max(maxSerial, count) + 1)).slice(-4)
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
        String(body.section || '').trim(),
        clan,
        email,
        projectTitle,
        String(body.category || '').trim(),
        String(body.participation_type || '').trim(),
        String(body.team_members || '').trim(),
        techStack,
        String(body.description || '').trim(),
        String(body.project_link || '').trim(),
        qrToken,
        'NO',
        '',
      ]
      sheets.regs.appendRow(row)

      const pass = rowToObject(row, true)
      pass.event_date = assigned.day === DAY2_LABEL ? 'Jan 10, 2027' : 'Jan 9, 2027'
      pass.venue = settings.venue || 'Google Meet'
      pass.meet_link = settings.meet_link || ''
      return jsonOut({ ok: true, pass: pass })
    }

    if (action === 'lookup_pass') {
      const nameQ = String(body.name || '').trim().toLowerCase()
      const clanQ = String(body.clan || '').trim().toLowerCase()
      const passIdQ = String(body.pass_id || '').trim().toUpperCase()
      const regNoQ = String(body.reg_no || '').trim().toUpperCase()
      const emailQ = String(body.email || '').trim().toLowerCase()

      const rows = sheets.regs.getDataRange().getValues()
      for (let i = rows.length - 1; i >= 1; i--) {
        if (!rows[i][1]) continue
        const rPassId = String(rows[i][1] || '').trim().toUpperCase()
        const rName = String(rows[i][6] || '').trim().toLowerCase()
        const rReg = String(rows[i][7] || '').trim().toUpperCase()
        const rClan = String(rows[i][11] || '').trim().toLowerCase()
        const rEmail = String(rows[i][12] || '').trim().toLowerCase()

        const matchPass = passIdQ && nameQ && rPassId === passIdQ && rName === nameQ
        const matchNameClan = !passIdQ && nameQ && clanQ && rName === nameQ && rClan === clanQ
        const matchLegacy = regNoQ && emailQ && rReg === regNoQ && rEmail === emailQ

        if (matchPass || matchNameClan || matchLegacy) {
          const pass = rowToObject(rows[i], true)
          pass.venue = settings.venue || 'Google Meet'
          pass.meet_link = settings.meet_link || ''
          return jsonOut({ ok: true, pass: pass })
        }
      }
      return jsonOut({ ok: false, error: 'No matching pass found. Check your Name and Clan / Pass ID.' })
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

          sheets.att.appendRow([
            nowStr,
            rows[i][1],
            rows[i][6],
            rows[i][7],
            rows[i][11],
            normalizeDay(rows[i][2]),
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
            day: normalizeDay(rows[i][2]),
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
