/**
 * Central config for Project Showcase.
 * Dates: Jan 9 & Jan 10, 2027 · 7:10 PM – 9:30 PM IST (14 × 10-min slots per day).
 */
export const SHOWCASE_CONFIG = {
  eventTitle: 'Project Showcase',
  seriesTitle: 'Byte Bash Blitz',
  hostClan: 'Lumina',
  yearPrefix: '2027',
  day1EventId: 'project_showcase_community_2025',
  day2EventId: 'project_showcase_community_2025_day2',
  day1Label: 'Jan 9',
  day2Label: 'Jan 10',
  day1IsoDate: '2027-01-09',
  day2IsoDate: '2027-01-10',
  slotMode: 'manual',
  softSlotsPerDay: 14,              // STRICTLY 14 slots per day (Jan 9: 14, Jan 10: 14 = 28 max)
  maxSlotsPerDay: 14,
  totalMaxSlots: 28,
  slotStartMinutes: 19 * 60 + 10,   // 7:10 PM IST on both days
  slotDurationMinutes: 10,          // 10 mins per participant
  baseWindowMinutes: 140,           // 7:10 PM – 9:30 PM IST
  dateDisplay: 'Jan 9 & Jan 10, 2027',
  timeDisplay: '07:10 PM – 09:30 PM IST',
  venueDisplay: 'Google Meet',
}

export const SHOWCASE_DAYS = [SHOWCASE_CONFIG.day1Label, SHOWCASE_CONFIG.day2Label]

export const CLAN_THEMES = {
  Lumina: {
    id: 'Lumina',
    name: 'Lumina',
    badge: 'HOST CLAN',
    primary: '#f48fb1',
    secondary: '#ffd166',
    bgTop: '#2f1428',
    bgBottom: '#160d1e',
    border: '#ffd166',
    accentText: '#ffe2ec',
    chipBg: '#461b34',
    hasLogo: true,
    crest: 'flower',
  },
  Belmonts: {
    id: 'Belmonts',
    name: 'Belmonts',
    badge: 'CLAN',
    primary: '#e03e52',
    secondary: '#261417',
    bgTop: '#2d0c12',
    bgBottom: '#0d0709',
    border: '#e03e52',
    accentText: '#ffb8c0',
    chipBg: '#42121b',
    hasLogo: false,
    crest: 'shield',
  },
  Aura7f: {
    id: 'Aura7f',
    name: 'Aura7f',
    badge: 'CLAN',
    primary: '#3b82f6',
    secondary: '#f5c542',
    bgTop: '#0d1f44',
    bgBottom: '#070e22',
    border: '#f5c542',
    accentText: '#cfe0ff',
    chipBg: '#132e63',
    hasLogo: false,
    crest: 'star',
  },
  'Shadastria Adepti': {
    id: 'Shadastria Adepti',
    name: 'Shadastria Adepti',
    badge: 'CLAN',
    primary: '#9f67e8',
    secondary: '#cbd5e1',
    bgTop: '#22113a',
    bgBottom: '#0e071a',
    border: '#cbd5e1',
    accentText: '#e6d7ff',
    chipBg: '#321856',
    hasLogo: false,
    crest: 'crescent',
  },
}

export const CLAN_LIST = ['Lumina', 'Aura7f', 'Belmonts', 'Shadastria Adepti']

export function getClanTheme(clanName) {
  const key = String(clanName ?? '').trim().toLowerCase()
  const match = Object.values(CLAN_THEMES).find((c) => c.name.toLowerCase() === key)
  return match ?? CLAN_THEMES.Lumina
}

/** Normalize legacy "Day 1"/"Day 2" or date strings cleanly into "Jan 9" / "Jan 10". */
export function normalizeDayLabel(eventIdOrDay) {
  const s = String(eventIdOrDay ?? '').trim().toLowerCase()
  if (
    s === SHOWCASE_CONFIG.day2EventId.toLowerCase() ||
    s === 'day 2' ||
    s === 'jan 10' ||
    s.includes('jan 10') ||
    s.includes('day2')
  ) {
    return SHOWCASE_CONFIG.day2Label
  }
  return SHOWCASE_CONFIG.day1Label
}

export function getStageLabel(eventIdOrDay) {
  return normalizeDayLabel(eventIdOrDay)
}

export function formatYearDisplay(year) {
  const map = { '1': 'I Year', '2': 'II Year', '3': 'III Year', '4': 'IV Year' }
  return map[String(year)] ?? (year ? `Year ${year}` : '')
}

export function formatMinutes12h(totalMins) {
  const wrapped = ((totalMins % 1440) + 1440) % 1440
  const h24 = Math.floor(wrapped / 60)
  const m = wrapped % 60
  const ampm = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`
}

export function computeSlotTimeWindow(
  slotNum,
  startMinutes = SHOWCASE_CONFIG.slotStartMinutes,
  durationMinutes = SHOWCASE_CONFIG.slotDurationMinutes
) {
  const s = startMinutes + (Math.max(1, slotNum) - 1) * durationMinutes
  const e = s + durationMinutes
  const baseCount = Math.floor(SHOWCASE_CONFIG.baseWindowMinutes / durationMinutes)
  return {
    timeWindow: `${formatMinutes12h(s)} – ${formatMinutes12h(e)} IST`,
    isExtended: slotNum > baseCount,
  }
}

/** Auto-assign fallback strictly within 14 slots/day across Jan 9 & Jan 10 (28 max). */
export function assignDayAndSlot(day1Taken = [], day2Taken = []) {
  const cap = SHOWCASE_CONFIG.maxSlotsPerDay
  const set1 = new Set(Array.isArray(day1Taken) ? day1Taken : [])
  const set2 = new Set(Array.isArray(day2Taken) ? day2Taken : [])

  for (let i = 1; i <= cap; i++) {
    const label = `Slot ${String(i).padStart(2, '0')}`
    if (!set1.has(label)) {
      const { timeWindow } = computeSlotTimeWindow(i)
      return {
        day: SHOWCASE_CONFIG.day1Label,
        event_id: SHOWCASE_CONFIG.day1EventId,
        slotNum: i,
        slot: label,
        time_window: timeWindow,
        extended_slot: false,
      }
    }
  }
  for (let i = 1; i <= cap; i++) {
    const label = `Slot ${String(i).padStart(2, '0')}`
    if (!set2.has(label)) {
      const { timeWindow } = computeSlotTimeWindow(i)
      return {
        day: SHOWCASE_CONFIG.day2Label,
        event_id: SHOWCASE_CONFIG.day2EventId,
        slotNum: i,
        slot: label,
        time_window: timeWindow,
        extended_slot: false,
      }
    }
  }
  return null
}

/** Parse slot number from "Slot 05" style label. */
export function parseSlotNumber(slotLabel) {
  const m = String(slotLabel ?? '').match(/\d+/)
  return m ? Number(m[0]) : 1
}

/** Generate a downloadable .ics calendar reminder for the exact Jan 9 / Jan 10 2027 IST slot. */
export function downloadSlotCalendarIcs(pass, eventMeta = {}) {
  const slotNum = parseSlotNumber(pass.slot)
  const dayLabel = normalizeDayLabel(pass.day || pass.event_id)
  const isoDay = dayLabel === SHOWCASE_CONFIG.day2Label ? SHOWCASE_CONFIG.day2IsoDate : SHOWCASE_CONFIG.day1IsoDate
  const [yy, mm, dd] = isoDay.split('-').map(Number)

  // IST is UTC+05:30; construct UTC timestamp directly so timezone is exact on any device!
  const startMinIst = SHOWCASE_CONFIG.slotStartMinutes + (slotNum - 1) * SHOWCASE_CONFIG.slotDurationMinutes
  const startUtcMs = Date.UTC(yy, mm - 1, dd, 0, 0, 0) + (startMinIst - 330) * 60 * 1000
  const endUtcMs = startUtcMs + SHOWCASE_CONFIG.slotDurationMinutes * 60 * 1000

  const fmt = (ms) =>
    new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

  const meetInfo = eventMeta?.meet_link ? `\\nGoogle Meet: ${eventMeta.meet_link}` : '\\nVenue: Google Meet'
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clan Lumina//Project Showcase//EN',
    'BEGIN:VEVENT',
    `UID:${pass.pass_id || Date.now()}@lumina-showcase`,
    `DTSTAMP:${fmt(Date.now())}`,
    `DTSTART:${fmt(startUtcMs)}`,
    `DTEND:${fmt(endUtcMs)}`,
    `SUMMARY:Project Showcase — ${pass.project_title || 'Presentation'} (${dayLabel} · ${pass.slot || 'Slot'})`,
    `LOCATION:${eventMeta?.venue || SHOWCASE_CONFIG.venueDisplay}`,
    `DESCRIPTION:Participant: ${pass.name || ''} (${pass.pass_id || ''})\\nClan: ${pass.clan || ''}\\n${dayLabel} · ${pass.slot || ''} · ${pass.time_window || ''}${meetInfo}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${pass.pass_id || 'showcase-slot'}.ics`
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
