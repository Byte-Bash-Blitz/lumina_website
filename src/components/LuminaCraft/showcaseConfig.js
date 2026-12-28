/**
 * Central config for LUMINA CRAFT — Project Showcase.
 * Update event date, time, venue, and year prefix here anytime.
 */
export const SHOWCASE_CONFIG = {
  eventTitle: 'Project Showcase',
  seriesTitle: 'Byte Bash Blitz',
  hostClan: 'Lumina',
  yearPrefix: '2027',
  day1EventId: 'project_showcase_community_2025',
  day2EventId: 'project_showcase_community_2025_day2',
  // Auto slot assignment hook ('auto' now; ready to expand to 'manual' later)
  slotMode: 'auto',
  softSlotsPerDay: 20,        // First 20 -> Day 1, next 20 -> Day 2, 41+ split evenly across Day 1 & Day 2
  slotStartMinutes: 19 * 60,  // 7:00 PM IST on both days
  slotDurationMinutes: 10,    // 10 mins per participant
  baseWindowMinutes: 180,     // 7:00 PM – 10:00 PM base window (18 × 10 min)
  dateDisplay: 'TBA · 2027',
  timeDisplay: '07:00 PM – 10:00 PM IST',
  venueDisplay: 'Google Meet',
}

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
export const DEPARTMENTS = ['CSE', 'AI & DS']
export const YEARS = ['1', '2', '3', '4']
export const SECTIONS = ['A', 'B']
export const CATEGORIES = [
  'AI / Automation',
  'Web App',
  'Cybersecurity',
  'Data / ETL',
  'Mobile App',
  'IoT / Hardware',
  'Game / 3D',
  'EdTech / Utility',
]

export function getClanTheme(clanName) {
  const key = String(clanName ?? '').trim().toLowerCase()
  const match = Object.values(CLAN_THEMES).find((c) => c.name.toLowerCase() === key)
  return match ?? CLAN_THEMES.Lumina
}

export function formatYearDisplay(year) {
  const map = { '1': 'I Year', '2': 'II Year', '3': 'III Year', '4': 'IV Year' }
  return map[String(year)] ?? `Year ${year || '?'}`
}

export function getStageLabel(eventIdOrDay) {
  const s = String(eventIdOrDay ?? '')
  if (s === SHOWCASE_CONFIG.day2EventId || s === 'Day 2') return 'Day 2'
  return 'Day 1'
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

/**
 * Auto-assign Day 1 & Day 2 ONLY (never creates Day 3).
 * - First 20 -> Day 1 (10 min each starting 7:00 PM)
 * - Next 20  -> Day 2 (10 min each starting 7:00 PM)
 * - 41+      -> Split evenly between Day 1 & Day 2 with extended 10-min timing past 10:00 PM
 */
export function assignDayAndSlot(day1Count, day2Count) {
  const batch = SHOWCASE_CONFIG.softSlotsPerDay
  let day = 'Day 1'
  let slotNum = day1Count + 1
  if (day1Count < batch) {
    day = 'Day 1'
    slotNum = day1Count + 1
  } else if (day2Count < batch) {
    day = 'Day 2'
    slotNum = day2Count + 1
  } else if (day1Count <= day2Count) {
    day = 'Day 1'
    slotNum = day1Count + 1
  } else {
    day = 'Day 2'
    slotNum = day2Count + 1
  }
  const { timeWindow, isExtended } = computeSlotTimeWindow(slotNum)
  return {
    day,
    event_id: day === 'Day 2' ? SHOWCASE_CONFIG.day2EventId : SHOWCASE_CONFIG.day1EventId,
    slotNum,
    slot: `Slot ${String(slotNum).padStart(2, '0')}`,
    time_window: timeWindow,
    extended_slot: isExtended,
  }
}

/** Parse slot number from "Slot 05" style label. */
export function parseSlotNumber(slotLabel) {
  const m = String(slotLabel ?? '').match(/\d+/)
  return m ? Number(m[0]) : 1
}

/** Generate a downloadable .ics calendar reminder for the participant's Google Meet slot. */
export function downloadSlotCalendarIcs(pass, eventMeta = {}) {
  const slotNum = parseSlotNumber(pass.slot)
  const dayOffset = pass.day === 'Day 2' || pass.event_id === SHOWCASE_CONFIG.day2EventId ? 1 : 0
  const base = new Date()
  base.setDate(base.getDate() + (dayOffset + 7)) // Placeholder date until organiser sets event date
  const startMin = SHOWCASE_CONFIG.slotStartMinutes + (slotNum - 1) * SHOWCASE_CONFIG.slotDurationMinutes
  const start = new Date(base)
  start.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0)
  const end = new Date(start.getTime() + SHOWCASE_CONFIG.slotDurationMinutes * 60 * 1000)

  const fmt = (d) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

  const meetInfo = eventMeta?.meet_link ? `\\nGoogle Meet: ${eventMeta.meet_link}` : '\\nVenue: Google Meet'
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clan Lumina//Project Showcase//EN',
    'BEGIN:VEVENT',
    `UID:${pass.pass_id || Date.now()}@lumina-showcase`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:Project Showcase — ${pass.project_title || 'Presentation'} (${pass.slot || 'Slot'})`,
    `LOCATION:${eventMeta?.venue || SHOWCASE_CONFIG.venueDisplay}`,
    `DESCRIPTION:Participant: ${pass.name || ''} (${pass.pass_id || ''})\\n${getStageLabel(pass.day || pass.event_id)} · ${pass.slot || ''} · ${pass.time_window || ''}${meetInfo}`,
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
