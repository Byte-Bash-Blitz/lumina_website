import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  CLAN_LIST,
  SHOWCASE_CONFIG,
  computeSlotTimeWindow,
  getClanTheme,
  normalizeDayLabel,
  parseSlotNumber,
} from './showcaseConfig'
import {
  fetchBookedSlots,
  loadDraft,
  saveDraft,
  submitShowcaseRegistration,
} from './showcaseService'
import SlotChestPicker from './SlotChestPicker'

const DEFAULT_FORM = {
  name: '',
  clan: '',
  project_title: '',
  tech_stack: '',
  project_link: '',
  description: '',
  preferred_day: '',
  preferred_slot: '',
}

const RegistrationBook = ({
  registrationOpen,
  isDemo,
  initialBookedSlots,
  freshSessionKey = 0,
  onClose,
  onOpenLookup,
  onSuccess,
}) => {
  const [page, setPage] = useState(1) // 1 | 2 | 3
  const [form, setForm] = useState(() =>
    freshSessionKey > 0 ? { ...DEFAULT_FORM } : { ...DEFAULT_FORM, ...(loadDraft() || {}) }
  )
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [bookedSlots, setBookedSlots] = useState(() => ({
    [SHOWCASE_CONFIG.day1Label]: initialBookedSlots?.[SHOWCASE_CONFIG.day1Label] || [],
    [SHOWCASE_CONFIG.day2Label]: initialBookedSlots?.[SHOWCASE_CONFIG.day2Label] || [],
  }))
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slotsWarning, setSlotsWarning] = useState('')
  const syncInFlightRef = useRef(false)
  const mountedRef = useRef(true)
  const selectionRef = useRef({ day: form.preferred_day, slot: form.preferred_slot })

  useEffect(() => {
    selectionRef.current = { day: form.preferred_day, slot: form.preferred_slot }
  }, [form.preferred_day, form.preferred_slot])

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  useEffect(() => {
    if (initialBookedSlots) {
      setBookedSlots((prev) => ({
        [SHOWCASE_CONFIG.day1Label]: initialBookedSlots[SHOWCASE_CONFIG.day1Label] || prev[SHOWCASE_CONFIG.day1Label] || [],
        [SHOWCASE_CONFIG.day2Label]: initialBookedSlots[SHOWCASE_CONFIG.day2Label] || prev[SHOWCASE_CONFIG.day2Label] || [],
      }))
    }
  }, [initialBookedSlots])

  const refreshSlots = useCallback(async ({ silent = false } = {}) => {
    if (syncInFlightRef.current) return
    syncInFlightRef.current = true
    if (!silent && mountedRef.current) setSlotsLoading(true)
    try {
      const res = await fetchBookedSlots()
      if (!mountedRef.current) return
      const nextBooked = res.bookedSlots || {
        [SHOWCASE_CONFIG.day1Label]: [],
        [SHOWCASE_CONFIG.day2Label]: [],
      }
      setBookedSlots(nextBooked)
      let nextWarn = res.warning || ''
      // Auto-clear selected slot if someone else grabbed it during live auto-sync!
      const sel = selectionRef.current
      if (sel.day && sel.slot) {
        const normDay = normalizeDayLabel(sel.day)
        const taken = nextBooked[normDay] || []
        const slotNumMatch = String(sel.slot).match(/\d+/)
        const normSlot = slotNumMatch
          ? `Slot ${String(parseInt(slotNumMatch[0], 10)).padStart(2, '0')}`
          : sel.slot
        if (taken.includes(normSlot)) {
          nextWarn = `${normDay} · ${normSlot} was just booked — pick another open slot.`
          setForm((prev) => ({ ...prev, preferred_slot: '' }))
        }
      }
      setSlotsWarning(nextWarn)
    } catch {
      if (mountedRef.current && !silent) {
        setSlotsWarning('Auto-sync retrying shortly...')
      }
    } finally {
      syncInFlightRef.current = false
      if (mountedRef.current) setSlotsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (freshSessionKey > 0) {
      setPage(1)
      setForm({ ...DEFAULT_FORM })
      setError('')
    }
  }, [freshSessionKey])

  // Auto-sync live slots on open, on Page 3 entry, every 6s while on Page 3, and on tab focus/online!
  useEffect(() => {
    refreshSlots({ silent: false })
  }, [refreshSlots])

  useEffect(() => {
    if (page !== 3) return undefined
    refreshSlots({ silent: false })
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshSlots({ silent: true })
    }, 6000)
    const onFocusOrOnline = () => refreshSlots({ silent: true })
    window.addEventListener('focus', onFocusOrOnline)
    window.addEventListener('online', onFocusOrOnline)
    document.addEventListener('visibilitychange', onFocusOrOnline)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocusOrOnline)
      window.removeEventListener('online', onFocusOrOnline)
      document.removeEventListener('visibilitychange', onFocusOrOnline)
    }
  }, [page, refreshSlots])

  useEffect(() => {
    saveDraft(form)
  }, [form])

  const update = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (error) setError('')
  }

  const validatePage1 = () => {
    if (!form.name.trim()) return 'Enter your name.'
    if (!form.clan) return 'Select your clan.'
    return ''
  }

  const validatePage2 = () => {
    if (!form.project_title.trim()) return 'Enter your project name.'
    if (!form.tech_stack.trim()) return 'Enter your project tech stack.'
    if (form.project_link.trim()) {
      try {
        const u = new URL(form.project_link.trim())
        if (!['http:', 'https:'].includes(u.protocol)) throw new Error('bad')
      } catch {
        return 'Project link must start with https:// or http://'
      }
    }
    return ''
  }

  const handleNext = () => {
    const err = page === 1 ? validatePage1() : validatePage2()
    if (err) {
      setError(err)
      return
    }
    setError('')
    setPage((p) => Math.min(3, p + 1))
  }

  const handleSubmit = async () => {
    const err1 = validatePage1()
    if (err1) { setPage(1); setError(err1); return }
    const err2 = validatePage2()
    if (err2) { setPage(2); setError(err2); return }
    if (!registrationOpen) {
      setError('Registrations are currently closed.')
      return
    }
    if (!form.preferred_day || !form.preferred_slot) {
      setError(`Select an open slot on ${SHOWCASE_CONFIG.day1Label} or ${SHOWCASE_CONFIG.day2Label}.`)
      return
    }
    const slotMatch = String(form.preferred_slot).match(/\d+/)
    const chosenSlotNum = slotMatch ? parseInt(slotMatch[0], 10) : 0
    if (chosenSlotNum < 1 || chosenSlotNum > SHOWCASE_CONFIG.maxSlotsPerDay) {
      setForm((prev) => ({ ...prev, preferred_slot: '' }))
      setError(`Please select a slot between Slot 01 and Slot ${SHOWCASE_CONFIG.maxSlotsPerDay}.`)
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const pass = await submitShowcaseRegistration({
        ...form,
        preferred_day: normalizeDayLabel(form.preferred_day),
      })
      onSuccess?.(pass)
    } catch (submitErr) {
      if (submitErr?.code === 'SLOT_TAKEN') {
        setForm((prev) => ({ ...prev, preferred_slot: '' }))
        refreshSlots()
      }
      setError(submitErr?.message || 'Unable to complete registration. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const monoStyle = { fontFamily: '"Courier New", ui-monospace, monospace' }
  const normalizedSelectedDay = form.preferred_day ? normalizeDayLabel(form.preferred_day) : ''

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-5 bg-[#120b1a]/75 sm:backdrop-blur-[3px]">
      <div className="relative w-full max-w-3xl max-h-[92dvh] flex flex-col bg-[#f5ead4] text-[#2c1f1a] border-[5px] border-[#5d3a24] border-t-[#fff7e8] border-l-[#fff7e8] shadow-[10px_10px_0_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Book Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-6 py-2.5 sm:py-3 bg-[#4a2b36] border-b-4 border-[#2b171f] text-white">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-[#f7b2cd] inline-block shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.16em] text-[#ffdce8]">
                Project Showcase
              </p>
              <p className="text-[10px] text-white/75" style={monoStyle}>
                {isDemo ? 'Preview · Draft saved' : 'Draft saved'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onOpenLookup}
              className="px-2.5 py-1.5 bg-[#2d1a24] hover:bg-[#3f2432] border border-[#f59ab9]/60 text-[8px] uppercase text-[#ffd8e7] whitespace-nowrap"
            >
              My Pass
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 bg-[#26161d] hover:bg-[#3b222d] border border-white/30 text-[8px] uppercase text-white"
              aria-label="Close registration book"
            >
              X
            </button>
          </div>
        </div>

        {/* Page Tabs */}
        <div className="grid grid-cols-3 bg-[#e5d2b3] border-b-2 border-[#b59469]">
          {[
            { num: 1, short: 'You', label: '1 · Player' },
            { num: 2, short: 'Project', label: '2 · Project' },
            { num: 3, short: 'Slot', label: '3 · Slot' },
          ].map((tab) => {
            const active = page === tab.num
            return (
              <button
                key={tab.num}
                type="button"
                onClick={() => {
                  if (tab.num < page) setPage(tab.num)
                  else if (tab.num === page + 1) handleNext()
                }}
                className={`py-2.5 px-2 text-[8px] sm:text-[9px] uppercase border-r last:border-r-0 border-[#b59469] ${
                  active
                    ? 'bg-[#f5ead4] text-[#5d263f] font-bold border-b-2 border-b-[#f5ead4]'
                    : 'text-[#6c5236] hover:bg-[#ecdcbf]'
                }`}
              >
                <span className="sm:hidden">{tab.num}. {tab.short}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* Scrollable Book Page Body */}
        <div className="flex-1 overflow-y-auto px-3.5 sm:px-7 py-4 sm:py-5 space-y-4">
          {!registrationOpen && (
            <div className="p-3 bg-[#fde8e8] border-2 border-[#b91c1c] text-[#7f1d1d] text-xs font-bold" style={monoStyle}>
              Registrations are currently closed. You can still retrieve an existing pass via &ldquo;My Pass&rdquo;.
            </div>
          )}

          {page === 1 && (
            <div className="space-y-5">
              <h2 className="text-sm sm:text-base text-[#4a2135] uppercase">Player Info</h2>

              <label className="block">
                <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Name *</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder="Enter your name"
                  autoComplete="name"
                  style={monoStyle}
                  className="w-full px-3 py-3 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                />
              </label>

              <div>
                <span className="block text-[8px] uppercase text-[#5c3d2a] mb-2">Clan Name *</span>
                <div className="grid grid-cols-2 gap-2.5">
                  {CLAN_LIST.map((clanName) => {
                    const theme = getClanTheme(clanName)
                    const active = form.clan === clanName
                    return (
                      <button
                        key={clanName}
                        type="button"
                        onClick={() => update('clan', clanName)}
                        className="p-3.5 border-3 text-center"
                        style={
                          active
                            ? {
                                backgroundColor: theme.bgTop,
                                borderColor: theme.border,
                                color: '#fff',
                                boxShadow: '3px 3px 0 #26141a',
                              }
                            : {
                                backgroundColor: '#fffaf0',
                                borderColor: '#9e7d58',
                                color: '#2c1f1a',
                              }
                        }
                      >
                        <p className="text-[9px] sm:text-[10px] uppercase font-bold truncate">
                          {clanName === 'Shadastria Adepti' ? 'Shadastria' : clanName}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {page === 2 && (
            <div className="space-y-4">
              <h2 className="text-sm sm:text-base text-[#4a2135] uppercase">Project Details</h2>

              <label className="block">
                <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Project Name *</span>
                <input
                  type="text"
                  value={form.project_title}
                  onChange={(e) => update('project_title', e.target.value)}
                  placeholder="e.g. Campus Study Sync"
                  style={monoStyle}
                  className="w-full px-3 py-2.5 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                />
              </label>

              <label className="block">
                <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Project Tech Stack *</span>
                <input
                  type="text"
                  value={form.tech_stack}
                  onChange={(e) => update('tech_stack', e.target.value)}
                  placeholder="e.g. React, Python, Vite"
                  style={monoStyle}
                  className="w-full px-3 py-2.5 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                />
              </label>

              <label className="block">
                <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Project Link (Optional)</span>
                <input
                  type="url"
                  value={form.project_link}
                  onChange={(e) => update('project_link', e.target.value)}
                  placeholder="https://github.com/..."
                  style={monoStyle}
                  className="w-full px-3 py-2.5 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                />
              </label>

              <label className="block">
                <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Description (Optional)</span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => update('description', e.target.value)}
                  placeholder="Short summary of your project..."
                  style={monoStyle}
                  className="w-full px-3 py-2 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                />
              </label>
            </div>
          )}

          {page === 3 && (
            <div className="space-y-4">
              <h2 className="text-sm sm:text-base text-[#4a2135] uppercase">Select Slot &amp; Confirm</h2>

              <SlotChestPicker
                bookedSlots={bookedSlots}
                selectedDay={normalizedSelectedDay}
                selectedSlot={form.preferred_slot}
                loading={slotsLoading}
                warning={slotsWarning}
                onSelect={(day, slot) => {
                  setForm((prev) => ({ ...prev, preferred_day: day, preferred_slot: slot }))
                  if (error) setError('')
                }}
              />

              <div className="bg-[#fffaf0] border-3 border-[#8f6a45] p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs" style={monoStyle}>
                {[
                  [
                    'Slot',
                    normalizedSelectedDay && form.preferred_slot
                      ? `${normalizedSelectedDay} · ${form.preferred_slot} (${computeSlotTimeWindow(parseSlotNumber(form.preferred_slot)).timeWindow})`
                      : 'Not selected',
                  ],
                  ['Name', form.name],
                  ['Clan', form.clan],
                  ['Project', form.project_title],
                  ['Tech Stack', form.tech_stack],
                  ...(form.project_link.trim() ? [['Link', form.project_link.trim()]] : []),
                ].map(([label, val]) => (
                  <div key={label} className="border-b border-[#e5d2b3] pb-1.5">
                    <p className="text-[10px] uppercase text-[#8a6a4b] font-bold">{label}</p>
                    <p className="text-sm font-bold text-[#231814] break-words">{val}</p>
                  </div>
                ))}
                {form.description.trim() && (
                  <div className="sm:col-span-2">
                    <p className="text-[10px] uppercase text-[#8a6a4b] font-bold">Description</p>
                    <p className="text-xs font-bold text-[#2c1f1a] leading-relaxed mt-0.5">{form.description.trim()}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 bg-[#fee2e2] border-2 border-[#b91c1c] text-[#7f1d1d] text-xs font-bold"
              style={monoStyle}
            >
              {error}
            </div>
          )}
        </div>

        {/* Footer Page Navigation */}
        <div className="px-4 sm:px-7 py-3.5 bg-[#e5d2b3] border-t-3 border-[#9e7d58] flex items-center justify-between gap-3">
          {page > 1 ? (
            <button
              type="button"
              onClick={() => { setError(''); setPage((p) => p - 1) }}
              className="px-4 py-2.5 bg-[#fffaf0] hover:bg-white text-[#3c2a1e] border-3 border-[#7a5838] text-[9px] uppercase shadow-[3px_3px_0_rgba(0,0,0,0.35)]"
            >
              &lt; Back
            </button>
          ) : (
            <span className="text-[10px] font-bold text-[#6e5544]" style={monoStyle}>
              Page {page} of 3
            </span>
          )}

          {page < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 bg-[#4a2135] hover:bg-[#612c46] text-[#ffe5ee] border-3 border-[#260e1a] text-[9px] uppercase shadow-[3px_3px_0_rgba(0,0,0,0.45)]"
            >
              Next Page &gt;
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !registrationOpen}
              onClick={handleSubmit}
              className="px-5 py-3 bg-[#f5b6cc] hover:bg-[#ffc8dc] disabled:opacity-55 text-[#2c0e1d] border-4 border-[#6e2a46] border-t-[#fff0f6] border-l-[#fff0f6] text-[9px] sm:text-[10px] uppercase shadow-[4px_4px_0_rgba(0,0,0,0.55)]"
            >
              {submitting ? 'Crafting...' : 'Craft My Showcase Pass'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default RegistrationBook
