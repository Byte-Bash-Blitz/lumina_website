import React, { useMemo, useState } from 'react'
import {
  SHOWCASE_CONFIG,
  formatMinutes12h,
  parseSlotNumber,
} from './showcaseConfig'

const PixelIcon = ({ kind }) => {
  if (kind === 'selected') {
    return (
      <svg viewBox="0 0 8 8" style={{ width: 16, height: 16, flexShrink: 0, imageRendering: 'pixelated' }} aria-hidden="true">
        <rect x="3" y="0" width="2" height="1" fill="#fff0f6" />
        <rect x="2" y="1" width="4" height="1" fill="#f9a8d4" />
        <rect x="1" y="2" width="6" height="3" fill="#ec4899" />
        <rect x="2" y="2" width="2" height="2" fill="#fce7f3" />
        <rect x="2" y="5" width="4" height="1" fill="#be185d" />
        <rect x="3" y="6" width="2" height="1" fill="#831843" />
      </svg>
    )
  }
  if (kind === 'booked') {
    return (
      <svg viewBox="0 0 8 8" style={{ width: 16, height: 16, flexShrink: 0, imageRendering: 'pixelated' }} aria-hidden="true">
        <rect x="2" y="0" width="4" height="1" fill="#d1d5db" />
        <rect x="2" y="1" width="1" height="2" fill="#d1d5db" />
        <rect x="5" y="1" width="1" height="2" fill="#9ca3af" />
        <rect x="1" y="3" width="6" height="4" fill="#9ca3af" />
        <rect x="2" y="3" width="4" height="1" fill="#e5e7eb" />
        <rect x="3" y="4" width="2" height="2" fill="#1f2937" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 8 8" style={{ width: 16, height: 16, flexShrink: 0, imageRendering: 'pixelated' }} aria-hidden="true">
      <rect x="2" y="1" width="4" height="1" fill="#a7f3d0" />
      <rect x="1" y="2" width="6" height="4" fill="#22c55e" />
      <rect x="2" y="2" width="2" height="2" fill="#86efac" />
      <rect x="2" y="6" width="4" height="1" fill="#15803d" />
    </svg>
  )
}

function compactRange(slotNum) {
  const s = SHOWCASE_CONFIG.slotStartMinutes + (slotNum - 1) * SHOWCASE_CONFIG.slotDurationMinutes
  const e = s + SHOWCASE_CONFIG.slotDurationMinutes
  const startLabel = formatMinutes12h(s).replace(/^0/, '').replace(' PM', '').replace(' AM', '')
  const endLabel = formatMinutes12h(e).replace(/^0/, '')
  return `${startLabel}–${endLabel}`
}

function buildDaySlots(bookedList) {
  const bookedSet = new Set(bookedList)
  const baseCount = SHOWCASE_CONFIG.softSlotsPerDay || 20
  let maxBooked = 0
  bookedList.forEach((lbl) => {
    const n = parseSlotNumber(lbl)
    if (n > maxBooked) maxBooked = n
  })
  let openInsideBase = 0
  for (let i = 1; i <= baseCount; i++) {
    if (!bookedSet.has(`Slot ${String(i).padStart(2, '0')}`)) openInsideBase++
  }
  const totalSlots =
    openInsideBase === 0
      ? Math.max(baseCount, maxBooked) + 4
      : Math.max(baseCount, maxBooked)
  const list = []
  for (let i = 1; i <= totalSlots; i++) {
    const label = `Slot ${String(i).padStart(2, '0')}`
    list.push({
      num: i,
      label,
      shortTime: compactRange(i),
      booked: bookedSet.has(label),
    })
  }
  return {
    list,
    openCount: list.filter((s) => !s.booked).length,
  }
}

const monoStyle = { fontFamily: '"Courier New", ui-monospace, monospace' }

const SlotChestPicker = ({
  bookedSlots,
  selectedDay,
  selectedSlot,
  loading,
  warning,
  onSelect,
  onRefresh,
}) => {
  const [activeDay, setActiveDay] = useState(selectedDay || 'Day 1')

  const day1 = useMemo(() => buildDaySlots(bookedSlots?.['Day 1'] || []), [bookedSlots])
  const day2 = useMemo(() => buildDaySlots(bookedSlots?.['Day 2'] || []), [bookedSlots])
  const current = activeDay === 'Day 2' ? day2 : day1

  const selectedTime = useMemo(() => {
    if (!selectedSlot) return ''
    return compactRange(parseSlotNumber(selectedSlot))
  }, [selectedSlot])

  return (
    <section
      aria-label="Choose showcase time slot"
      className="p-3 sm:p-4 space-y-3"
      style={{
        backgroundColor: '#3a261d',
        border: '4px solid #1f130d',
        borderTopColor: '#7d5740',
        borderLeftColor: '#7d5740',
        boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.28)',
      }}
    >
      {/* Day 1 / Day 2 Tabs + Compact Refresh */}
      <div className="flex items-stretch gap-2">
        {[
          { key: 'Day 1', info: day1 },
          { key: 'Day 2', info: day2 },
        ].map(({ key, info }) => {
          const active = activeDay === key
          const hasPickHere = selectedDay === key && Boolean(selectedSlot)
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveDay(key)}
              className="flex-1 py-2 px-2.5 text-left"
              style={{
                backgroundColor: active ? '#f5ead4' : '#261812',
                color: active ? '#3a1d2d' : '#e6d3bf',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderTopColor: active ? '#fff9ec' : '#140b07',
                borderLeftColor: active ? '#fff9ec' : '#140b07',
                borderRightColor: active ? '#b89f7d' : '#140b07',
                borderBottomColor: active ? '#b89f7d' : '#140b07',
                boxShadow: active ? 'inset 0 -2px 0 #ccb593' : 'none',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] sm:text-xs font-bold uppercase leading-none whitespace-nowrap">
                  {key}
                </span>
                {hasPickHere && (
                  <span
                    aria-label="Contains selected slot"
                    className="shrink-0"
                    style={{
                      width: 8,
                      height: 8,
                      display: 'inline-block',
                      backgroundColor: '#ec4899',
                      border: '1px solid #ffd166',
                    }}
                  />
                )}
              </div>
              <p
                className="text-[10px] font-bold mt-1 leading-none"
                style={{ ...monoStyle, opacity: active ? 0.85 : 0.78 }}
              >
                {info.openCount} open
              </p>
            </button>
          )
        })}

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title="Refresh booked slots"
          aria-label="Refresh booked slots"
          className="px-2.5 text-[8px] uppercase font-bold whitespace-nowrap"
          style={{
            backgroundColor: '#5a3b2a',
            color: '#fff1db',
            borderWidth: '3px',
            borderStyle: 'solid',
            borderTopColor: '#a5795e',
            borderLeftColor: '#a5795e',
            borderRightColor: '#23150e',
            borderBottomColor: '#23150e',
            opacity: loading ? 0.65 : 1,
          }}
        >
          {loading ? '...' : 'Sync'}
        </button>
      </div>

      {/* Crisp Spaced Legend */}
      <div
        className="flex flex-wrap items-center text-[10px] font-bold"
        style={{ ...monoStyle, gap: '10px 16px', color: '#f3e3d3' }}
      >
        <span className="inline-flex items-center" style={{ gap: 6 }}>
          <PixelIcon kind="open" /> Open
        </span>
        <span className="inline-flex items-center" style={{ gap: 6 }}>
          <PixelIcon kind="selected" /> Selected
        </span>
        <span className="inline-flex items-center" style={{ gap: 6 }}>
          <PixelIcon kind="booked" /> Booked
        </span>
      </div>

      {warning && (
        <p
          className="p-2 text-[10px] font-bold leading-snug"
          style={{
            ...monoStyle,
            backgroundColor: '#432c08',
            border: '2px solid #facc15',
            color: '#fef08a',
          }}
        >
          {warning}
        </p>
      )}

      {/* Recessed Minecraft Inventory Grid (2 cols phone · 4 tablet · 5×4 desktop) */}
      <div
        className="p-2"
        style={{
          backgroundColor: '#231610',
          border: '3px solid #120a07',
          boxShadow: 'inset 0 3px 8px rgba(0,0,0,0.55)',
        }}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
          {current.list.map((slot) => {
            const isSelected = selectedDay === activeDay && selectedSlot === slot.label
            const isBooked = slot.booked

            const tileStyle = isBooked
              ? {
                  backgroundColor: '#2f2827',
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, rgba(0,0,0,0.28) 0, rgba(0,0,0,0.28) 5px, transparent 5px, transparent 10px)',
                  color: '#c7b8b6',
                  borderWidth: '3px',
                  borderStyle: 'solid',
                  borderTopColor: '#4a403e',
                  borderLeftColor: '#4a403e',
                  borderRightColor: '#171211',
                  borderBottomColor: '#171211',
                  cursor: 'not-allowed',
                }
              : isSelected
              ? {
                  backgroundColor: '#4a2135',
                  color: '#fff4f9',
                  borderWidth: '3px',
                  borderStyle: 'solid',
                  borderTopColor: '#ffe082',
                  borderLeftColor: '#ffe082',
                  borderRightColor: '#b8860b',
                  borderBottomColor: '#b8860b',
                  boxShadow: '0 0 0 2px #ffd166',
                }
              : {
                  backgroundColor: '#dcc8a8',
                  color: '#2c1b14',
                  borderWidth: '3px',
                  borderStyle: 'solid',
                  borderTopColor: '#f7ecd7',
                  borderLeftColor: '#f7ecd7',
                  borderRightColor: '#72563d',
                  borderBottomColor: '#72563d',
                  cursor: 'pointer',
                }

            const badgeStyle = isBooked
              ? { backgroundColor: '#181111', color: '#fca5a5' }
              : isSelected
              ? { backgroundColor: '#ffd166', color: '#2b1603' }
              : { backgroundColor: 'rgba(63,44,31,0.12)', color: '#3f2c1f' }

            return (
              <button
                key={`${activeDay}-${slot.label}`}
                type="button"
                disabled={isBooked}
                aria-pressed={isSelected}
                aria-label={`${activeDay} ${slot.label} ${slot.shortTime}${isBooked ? ' booked' : ''}`}
                onClick={() => onSelect(activeDay, slot.label)}
                className="px-2 py-2 text-left flex flex-col justify-between"
                style={{ minHeight: 58, ...tileStyle }}
              >
                <div className="flex items-center justify-between gap-1">
                  <PixelIcon kind={isBooked ? 'booked' : isSelected ? 'selected' : 'open'} />
                  <span
                    className="px-1 py-0.5 uppercase font-bold leading-none"
                    style={{ ...monoStyle, fontSize: 8, ...badgeStyle }}
                  >
                    {isBooked ? 'Booked' : isSelected ? 'Picked' : 'Open'}
                  </span>
                </div>

                <div className="mt-1.5">
                  <p className="font-bold leading-none uppercase" style={{ fontSize: 10 }}>
                    {slot.label}
                  </p>
                  <p
                    className="font-bold leading-tight mt-1 whitespace-nowrap"
                    style={{
                      ...monoStyle,
                      fontSize: 10,
                      textDecoration: isBooked ? 'line-through' : 'none',
                      textDecorationColor: '#f87171',
                    }}
                  >
                    {slot.shortTime}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Minimal Selected Slot Pill */}
      <div
        className="px-3 py-2 text-xs font-bold"
        style={{
          ...monoStyle,
          backgroundColor: selectedSlot ? '#153522' : '#261812',
          border: selectedSlot ? '2px solid #45c97a' : '2px solid #73503b',
          color: selectedSlot ? '#d1fae5' : '#f3dfcb',
        }}
      >
        {selectedSlot ? `${selectedDay} · ${selectedSlot} · ${selectedTime}` : 'Select a slot above'}
      </div>
    </section>
  )
}

export default SlotChestPicker
