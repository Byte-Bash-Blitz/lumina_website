import React, { useMemo, useState } from 'react'
import { Check, Clock, Lock } from 'lucide-react'
import {
  SHOWCASE_CONFIG,
  formatMinutes12h,
  normalizeDayLabel,
  parseSlotNumber,
} from './showcaseConfig'

function compactRange(slotNum) {
  const s = SHOWCASE_CONFIG.slotStartMinutes + (slotNum - 1) * SHOWCASE_CONFIG.slotDurationMinutes
  const e = s + SHOWCASE_CONFIG.slotDurationMinutes
  const startLabel = formatMinutes12h(s).replace(/^0/, '').replace(' PM', '').replace(' AM', '')
  const endLabel = formatMinutes12h(e).replace(/^0/, '')
  return `${startLabel}–${endLabel}`
}

function buildDaySlots(bookedList) {
  const cap = SHOWCASE_CONFIG.maxSlotsPerDay || 14 // Strictly 14 slots per day (7:10–9:30 PM IST)
  const bookedSet = new Set(
    (bookedList || [])
      .map((lbl) => {
        const m = String(lbl ?? '').match(/\d+/)
        return m ? parseInt(m[0], 10) : 0
      })
      .filter((n) => n >= 1 && n <= cap)
      .map((n) => `Slot ${String(n).padStart(2, '0')}`)
  )
  const list = []
  for (let i = 1; i <= cap; i++) {
    const label = `Slot ${String(i).padStart(2, '0')}`
    list.push({
      num: i,
      label,
      shortTime: compactRange(i),
      booked: bookedSet.has(label),
    })
  }
  const bookedCount = list.filter((s) => s.booked).length
  return {
    list,
    bookedCount,
    openCount: list.length - bookedCount,
  }
}

const SlotChestPicker = ({
  bookedSlots,
  selectedDay,
  selectedSlot,
  loading,
  warning,
  onSelect,
}) => {
  const capPerDay = SHOWCASE_CONFIG.maxSlotsPerDay || 14
  const totalCap = capPerDay * 2
  const day1Key = SHOWCASE_CONFIG.day1Label // 'Jan 9'
  const day2Key = SHOWCASE_CONFIG.day2Label // 'Jan 10'
  const normSelectedDay = selectedDay ? normalizeDayLabel(selectedDay) : ''
  const day1 = useMemo(() => buildDaySlots(bookedSlots?.[day1Key] || []), [bookedSlots, day1Key])
  const day2 = useMemo(() => buildDaySlots(bookedSlots?.[day2Key] || []), [bookedSlots, day2Key])
  const [activeDay, setActiveDay] = useState(() => {
    if (normSelectedDay) return normSelectedDay
    const d1Booked = buildDaySlots(bookedSlots?.[day1Key] || []).bookedCount
    const d2Booked = buildDaySlots(bookedSlots?.[day2Key] || []).bookedCount
    if (d1Booked >= capPerDay && d2Booked < capPerDay) return day2Key
    return day1Key
  })
  const current = activeDay === day2Key ? day2 : day1

  const totalBooked = day1.bookedCount + day2.bookedCount
  const totalOpen = totalCap - totalBooked

  const selectedTime = useMemo(() => {
    if (!selectedSlot) return ''
    return compactRange(parseSlotNumber(selectedSlot))
  }, [selectedSlot])

  return (
    <section
      aria-label="Choose showcase time slot"
      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-3.5"
    >
      {/* Live Count & Auto-Sync Status Bar (no manual sync button) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 tabular-nums">
          <span className="font-semibold text-slate-900">
            {totalBooked} / {totalCap} booked
          </span>
          <span className="text-slate-400">·</span>
          <span className="text-emerald-700 font-medium">{totalOpen} open</span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium border ${
            loading
              ? 'bg-amber-50 border-amber-200 text-amber-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
          aria-live="polite"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              loading ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
            }`}
            aria-hidden="true"
          />
          {loading ? 'Syncing…' : 'Live · Auto-synced'}
        </span>
      </div>

      {/* Day Segmented Switcher */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200/70">
        {[
          { key: day1Key, info: day1 },
          { key: day2Key, info: day2 },
        ].map(({ key, info }) => {
          const active = activeDay === key
          const hasPickHere = normSelectedDay === key && Boolean(selectedSlot)
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveDay(key)}
              className={`relative rounded-lg px-3 py-2.5 text-left transition-all ${
                active
                  ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold leading-none">{key}</span>
                {hasPickHere && (
                  <span
                    aria-label="Contains selected slot"
                    className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-rose-500 text-white shrink-0"
                  >
                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-1 tabular-nums leading-none">
                {info.openCount > 0 ? `${info.openCount} of ${capPerDay} open` : 'Full'}
              </p>
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500 px-0.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-white border border-slate-300" aria-hidden="true" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-600" aria-hidden="true" />
          Selected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 border border-slate-300" aria-hidden="true" />
          Booked
        </span>
      </div>

      {warning && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
        >
          {warning}
        </div>
      )}

      {/* 14-Slot Clean Grid (2 cols mobile · 4 cols tablet/desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {current.list.map((slot) => {
          const isSelected = normSelectedDay === activeDay && selectedSlot === slot.label
          const isBooked = slot.booked

          return (
            <button
              key={`${activeDay}-${slot.label}`}
              type="button"
              disabled={isBooked}
              aria-pressed={isSelected}
              aria-label={`${activeDay} ${slot.label} ${slot.shortTime}${isBooked ? ' booked' : ''}`}
              onClick={() => onSelect(activeDay, slot.label)}
              className={`group rounded-xl border p-2.5 text-left transition-all flex flex-col justify-between min-h-[60px] ${
                isBooked
                  ? 'border-slate-200 bg-slate-100/90 text-slate-400 cursor-not-allowed'
                  : isSelected
                  ? 'border-rose-600 bg-rose-600 text-white shadow-sm ring-2 ring-rose-200'
                  : 'border-slate-200 bg-white text-slate-900 hover:border-rose-300 hover:bg-rose-50/40 active:scale-[0.98]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`text-xs font-semibold leading-none ${
                    isBooked ? 'text-slate-400' : isSelected ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {slot.label}
                </span>
                {isBooked ? (
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                ) : isSelected ? (
                  <Check className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={2.75} aria-hidden="true" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                )}
              </div>

              <div className="mt-2 flex items-center gap-1">
                <Clock
                  className={`w-3 h-3 shrink-0 ${
                    isBooked ? 'text-slate-300' : isSelected ? 'text-rose-100' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`text-[11px] font-medium tabular-nums whitespace-nowrap leading-none ${
                    isBooked
                      ? 'text-slate-400 line-through'
                      : isSelected
                      ? 'text-rose-50'
                      : 'text-slate-600'
                  }`}
                >
                  {slot.shortTime}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Selected Slot Pill */}
      <div
        className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-2 ${
          selectedSlot
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-white border-dashed border-slate-300 text-slate-500'
        }`}
      >
        {selectedSlot ? (
          <>
            <span className="font-semibold tabular-nums">
              {normSelectedDay} · {selectedSlot} · {selectedTime} IST
            </span>
            <span className="text-[11px] font-medium text-emerald-700 shrink-0">Selected</span>
          </>
        ) : (
          <span>Select an available slot above to continue.</span>
        )}
      </div>
    </section>
  )
}

export default SlotChestPicker
