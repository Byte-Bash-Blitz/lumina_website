import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Ticket,
  X,
} from 'lucide-react'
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

const STEPS = [
  { num: 1, label: 'Your Info' },
  { num: 2, label: 'Project' },
  { num: 3, label: 'Time Slot' },
]

const inputClassName =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-rose-500 focus:outline-none focus:ring-4 focus:ring-rose-100'

const RegistrationBook = ({
  registrationOpen,
  isDemo,
  initialBookedSlots,
  totalRegistered,
  freshSessionKey = 0,
  onLiveSync,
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
  const [liveRegistrationOpen, setLiveRegistrationOpen] = useState(Boolean(registrationOpen))
  const [hasSyncedSlots, setHasSyncedSlots] = useState(false)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [syncWarning, setSyncWarning] = useState('')
  const [slotTakenNotice, setSlotTakenNotice] = useState('')
  const syncInFlightRef = useRef(false)
  const pendingRefreshRef = useRef(false)
  const mountedRef = useRef(true)
  const selectionRef = useRef({ day: form.preferred_day, slot: form.preferred_slot })
  const onLiveSyncRef = useRef(onLiveSync)

  useEffect(() => {
    onLiveSyncRef.current = onLiveSync
  }, [onLiveSync])

  useEffect(() => {
    setLiveRegistrationOpen(Boolean(registrationOpen))
  }, [registrationOpen])

  useEffect(() => {
    selectionRef.current = { day: form.preferred_day, slot: form.preferred_slot }
  }, [form.preferred_day, form.preferred_slot])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (initialBookedSlots) {
      setBookedSlots((prev) => ({
        [SHOWCASE_CONFIG.day1Label]:
          initialBookedSlots[SHOWCASE_CONFIG.day1Label] || prev[SHOWCASE_CONFIG.day1Label] || [],
        [SHOWCASE_CONFIG.day2Label]:
          initialBookedSlots[SHOWCASE_CONFIG.day2Label] || prev[SHOWCASE_CONFIG.day2Label] || [],
      }))
    }
  }, [initialBookedSlots])

  const refreshSlots = useCallback(async ({ silent = false, forceQueue = false } = {}) => {
    if (syncInFlightRef.current) {
      if (forceQueue) pendingRefreshRef.current = true
      return
    }
    syncInFlightRef.current = true
    if (!silent && mountedRef.current) setSlotsLoading(true)
    try {
      const res = await fetchBookedSlots()
      if (!mountedRef.current) return
      const nextBooked = res.bookedSlots || {
        [SHOWCASE_CONFIG.day1Label]: [],
        [SHOWCASE_CONFIG.day2Label]: [],
      }
      const nextOpen =
        typeof res.registrationOpen === 'boolean' ? res.registrationOpen : undefined
      setBookedSlots(nextBooked)
      setHasSyncedSlots(true)
      if (typeof nextOpen === 'boolean') {
        setLiveRegistrationOpen(nextOpen)
      }
      onLiveSyncRef.current?.({
        bookedSlots: nextBooked,
        ...(typeof nextOpen === 'boolean' ? { registrationOpen: nextOpen } : {}),
      })
      setSyncWarning(res.warning || '')
      // Auto-clear selected slot if someone else grabbed it during live auto-sync
      const sel = selectionRef.current
      if (sel.day && sel.slot) {
        const normDay = normalizeDayLabel(sel.day)
        const taken = nextBooked[normDay] || []
        const slotNumMatch = String(sel.slot).match(/\d+/)
        const normSlot = slotNumMatch
          ? `Slot ${String(parseInt(slotNumMatch[0], 10)).padStart(2, '0')}`
          : sel.slot
        if (taken.includes(normSlot)) {
          setSlotTakenNotice(
            `${normDay} · ${normSlot} was just booked — please pick another open slot.`
          )
          setForm((prev) => ({ ...prev, preferred_slot: '' }))
        }
      }
    } catch {
      if (mountedRef.current && !silent) {
        setSyncWarning('Live sync will retry automatically in a moment.')
      }
    } finally {
      syncInFlightRef.current = false
      if (mountedRef.current) setSlotsLoading(false)
      if (pendingRefreshRef.current && mountedRef.current) {
        pendingRefreshRef.current = false
        refreshSlots({ silent: false })
      }
    }
  }, [])

  useEffect(() => {
    if (freshSessionKey > 0) {
      setPage(1)
      setForm({ ...DEFAULT_FORM })
      setError('')
      setSlotTakenNotice('')
    }
  }, [freshSessionKey])

  // Auto-sync live slots on open, on Page 3 entry, every 6s on Page 3, and on tab focus/online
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

  const liveCounts = useMemo(() => {
    const cap = SHOWCASE_CONFIG.maxSlotsPerDay || 14
    const countValid = (list) =>
      new Set(
        (list || [])
          .map((lbl) => {
            const m = String(lbl ?? '').match(/\d+/)
            return m ? parseInt(m[0], 10) : 0
          })
          .filter((n) => n >= 1 && n <= cap)
      ).size
    const d1 = countValid(bookedSlots?.[SHOWCASE_CONFIG.day1Label])
    const d2 = countValid(bookedSlots?.[SHOWCASE_CONFIG.day2Label])
    return {
      booked: d1 + d2,
      cap: cap * 2,
      open: cap * 2 - (d1 + d2),
    }
  }, [bookedSlots])

  const displayRegisteredCount = hasSyncedSlots
    ? liveCounts.booked
    : typeof totalRegistered === 'number'
    ? Math.max(totalRegistered, liveCounts.booked)
    : liveCounts.booked

  const update = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (error) setError('')
  }

  const validatePage1 = () => {
    if (!form.name.trim()) return 'Please enter your name.'
    if (!form.clan) return 'Please select your clan.'
    return ''
  }

  const validatePage2 = () => {
    if (!form.project_title.trim()) return 'Please enter your project name.'
    if (!form.tech_stack.trim()) return 'Please enter your project tech stack.'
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

  const handleStepClick = (target) => {
    if (target === page) return
    if (target < page) {
      setError('')
      setPage(target)
      return
    }
    if (target === 2) {
      const err1 = validatePage1()
      if (err1) { setError(err1); return }
      setError('')
      setPage(2)
      return
    }
    if (target === 3) {
      const err1 = validatePage1()
      if (err1) { setPage(1); setError(err1); return }
      const err2 = validatePage2()
      if (err2) { setPage(2); setError(err2); return }
      setError('')
      setPage(3)
    }
  }

  const handleSubmit = async () => {
    const err1 = validatePage1()
    if (err1) { setPage(1); setError(err1); return }
    const err2 = validatePage2()
    if (err2) { setPage(2); setError(err2); return }
    if (!liveRegistrationOpen) {
      setError('Registrations are currently closed.')
      return
    }
    if (!form.preferred_day || !form.preferred_slot) {
      setError(`Please select an open slot on ${SHOWCASE_CONFIG.day1Label} or ${SHOWCASE_CONFIG.day2Label}.`)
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
      if (submitErr?.code === 'SLOT_TAKEN' || submitErr?.code === 'FULL') {
        setForm((prev) => ({ ...prev, preferred_slot: '' }))
        refreshSlots({ silent: false, forceQueue: true })
      }
      setError(submitErr?.message || 'Unable to complete registration. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const normalizedSelectedDay = form.preferred_day ? normalizeDayLabel(form.preferred_day) : ''

  return (
    <div className="reg-modern fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-950/65 sm:backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Project Showcase Registration"
        className="relative w-full max-w-2xl max-h-[94dvh] sm:max-h-[90dvh] flex flex-col bg-white text-slate-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200/90 overflow-hidden"
      >
        {/* Clean Modern Header */}
        <header className="flex items-start justify-between gap-3 px-5 sm:px-7 pt-5 pb-4 border-b border-slate-100 bg-white">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight">
                Project Showcase
              </h1>
              <span
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums"
                title="Live registration count"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                {displayRegisteredCount} / {liveCounts.cap} registered
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {SHOWCASE_CONFIG.dateDisplay} · {SHOWCASE_CONFIG.timeDisplay}
              {isDemo ? ' · Preview mode' : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenLookup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
            >
              <Ticket className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>My Pass</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close registration"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Clean 3-Step Progress Stepper */}
        <nav
          aria-label="Registration steps"
          className="px-5 sm:px-7 py-3 bg-slate-50/80 border-b border-slate-100"
        >
          <ol className="flex items-center justify-between gap-2">
            {STEPS.map((step, idx) => {
              const active = page === step.num
              const completed = page > step.num
              return (
                <React.Fragment key={step.num}>
                  <li className="shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStepClick(step.num)}
                      className="flex items-center gap-2 py-0.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${
                          completed
                            ? 'bg-emerald-600 text-white'
                            : active
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-300 text-slate-500'
                        }`}
                      >
                        {completed ? <Check className="w-3.5 h-3.5" strokeWidth={2.75} /> : step.num}
                      </span>
                      <span
                        className={`text-xs sm:text-sm font-medium transition-colors ${
                          active
                            ? 'text-slate-900 font-semibold'
                            : completed
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {step.label}
                      </span>
                    </button>
                  </li>
                  {idx < STEPS.length - 1 && (
                    <li aria-hidden="true" className="flex-1 h-px bg-slate-200 mx-1">
                      <div
                        className={`h-full transition-all duration-300 ${
                          page > step.num ? 'bg-emerald-500 w-full' : 'w-0'
                        }`}
                      />
                    </li>
                  )}
                </React.Fragment>
              )
            })}
          </ol>
        </nav>

        {/* Scrollable Form Body */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (page < 3) handleNext()
            else handleSubmit()
          }}
          className="flex-1 flex flex-col min-h-0"
        >
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 sm:py-6 space-y-5">
          {!liveRegistrationOpen && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Registrations are currently closed. You can still view an existing pass via{' '}
                <button
                  type="button"
                  onClick={onOpenLookup}
                  className="font-semibold underline underline-offset-2"
                >
                  My Pass
                </button>
                .
              </p>
            </div>
          )}

          {/* PAGE 1: Player Info */}
          {page === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Tell us about yourself
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Enter your name and choose the clan you represent.
                </p>
              </div>

              <label className="block">
                <span className="block text-sm font-medium text-slate-700 mb-1.5">
                  Name <span className="text-rose-500">*</span>
                </span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder="Enter your full name"
                  autoComplete="name"
                  autoFocus
                  className={inputClassName}
                />
              </label>

              <div>
                <span className="block text-sm font-medium text-slate-700 mb-2">
                  Clan Name <span className="text-rose-500">*</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CLAN_LIST.map((clanName) => {
                    const theme = getClanTheme(clanName)
                    const active = form.clan === clanName
                    return (
                      <button
                        key={clanName}
                        type="button"
                        onClick={() => update('clan', clanName)}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-all ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white/80"
                            style={{ backgroundColor: theme.primary }}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-semibold truncate">{clanName}</span>
                        </span>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-emerald-500 text-white'
                              : 'border border-slate-300 bg-slate-50'
                          }`}
                          aria-hidden="true"
                        >
                          {active && <Check className="w-3 h-3" strokeWidth={3} />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* PAGE 2: Project Details */}
          {page === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Project details
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Share what you&apos;ll be showcasing during your 10-minute slot.
                </p>
              </div>

              <label className="block">
                <span className="block text-sm font-medium text-slate-700 mb-1.5">
                  Project Name <span className="text-rose-500">*</span>
                </span>
                <input
                  type="text"
                  value={form.project_title}
                  onChange={(e) => update('project_title', e.target.value)}
                  placeholder="e.g. Campus Study Sync"
                  className={inputClassName}
                />
              </label>

              <label className="block">
                <span className="block text-sm font-medium text-slate-700 mb-1.5">
                  Tech Stack <span className="text-rose-500">*</span>
                </span>
                <input
                  type="text"
                  value={form.tech_stack}
                  onChange={(e) => update('tech_stack', e.target.value)}
                  placeholder="e.g. React, Python, Vite, Tailwind"
                  className={inputClassName}
                />
              </label>

              <label className="block">
                <span className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-1.5">
                  <span>Project Link</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-normal text-slate-500">
                    Optional
                  </span>
                </span>
                <input
                  type="url"
                  value={form.project_link}
                  onChange={(e) => update('project_link', e.target.value)}
                  placeholder="https://github.com/..."
                  className={inputClassName}
                />
              </label>

              <label className="block">
                <span className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-1.5">
                  <span>Description</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-normal text-slate-500">
                    Optional
                  </span>
                </span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => update('description', e.target.value)}
                  placeholder="Short summary of what your project does..."
                  className={`${inputClassName} resize-none`}
                />
              </label>
            </div>
          )}

          {/* PAGE 3: Slot Selection & Summary */}
          {page === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Pick your time slot
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  14 slots per day · 10 minutes each · Slots update automatically in real time.
                </p>
              </div>

              <SlotChestPicker
                bookedSlots={bookedSlots}
                selectedDay={normalizedSelectedDay}
                selectedSlot={form.preferred_slot}
                loading={slotsLoading}
                warning={slotTakenNotice || syncWarning}
                onSelect={(day, slot) => {
                  setForm((prev) => ({ ...prev, preferred_day: day, preferred_slot: slot }))
                  setSlotTakenNotice('')
                  if (error) setError('')
                }}
              />

              {/* Clean Review Summary Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Registration Summary</h3>
                  <button
                    type="button"
                    onClick={() => setPage(1)}
                    className="text-xs font-medium text-rose-600 hover:text-rose-700"
                  >
                    Edit details
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  <div className="border-b border-slate-100 pb-2">
                    <p className="text-[11px] font-medium text-slate-400">Selected Slot</p>
                    <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                      {normalizedSelectedDay && form.preferred_slot
                        ? `${normalizedSelectedDay} · ${form.preferred_slot} (${computeSlotTimeWindow(parseSlotNumber(form.preferred_slot)).timeWindow})`
                        : 'Not selected yet'}
                    </p>
                  </div>
                  <div className="border-b border-slate-100 pb-2">
                    <p className="text-[11px] font-medium text-slate-400">Name</p>
                    <p className="font-semibold text-slate-900 mt-0.5 break-words">{form.name}</p>
                  </div>
                  <div className="border-b border-slate-100 pb-2">
                    <p className="text-[11px] font-medium text-slate-400">Clan</p>
                    <p className="font-semibold text-slate-900 mt-0.5 break-words">{form.clan}</p>
                  </div>
                  <div className="border-b border-slate-100 pb-2">
                    <p className="text-[11px] font-medium text-slate-400">Project</p>
                    <p className="font-semibold text-slate-900 mt-0.5 break-words">{form.project_title}</p>
                  </div>
                  <div className="border-b border-slate-100 pb-2 sm:col-span-2">
                    <p className="text-[11px] font-medium text-slate-400">Tech Stack</p>
                    <p className="font-medium text-slate-800 mt-0.5 break-words">{form.tech_stack}</p>
                  </div>
                  {form.project_link.trim() && (
                    <div className="border-b border-slate-100 pb-2 sm:col-span-2">
                      <p className="text-[11px] font-medium text-slate-400">Project Link</p>
                      <p className="font-medium text-rose-600 mt-0.5 break-all">{form.project_link.trim()}</p>
                    </div>
                  )}
                  {form.description.trim() && (
                    <div className="sm:col-span-2">
                      <p className="text-[11px] font-medium text-slate-400">Description</p>
                      <p className="text-slate-700 mt-0.5 leading-relaxed">{form.description.trim()}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs sm:text-sm font-medium text-red-700"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Sticky Footer Navigation */}
        <footer className="px-5 sm:px-7 py-4 bg-white border-t border-slate-100 flex items-center justify-between gap-3">
          {page > 1 ? (
            <button
              type="button"
              onClick={() => {
                setError('')
                setPage((p) => p - 1)
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back</span>
            </button>
          ) : (
            <span className="text-xs font-medium text-slate-400 tabular-nums">
              Step {page} of 3 · Draft saved
            </span>
          )}

          {page < 3 ? (
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors"
            >
              <span>Continue</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting || !liveRegistrationOpen}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-55 disabled:cursor-not-allowed px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Submitting…</span>
                </>
              ) : (
                <span>Confirm &amp; Get Pass</span>
              )}
            </button>
          )}
        </footer>
        </form>
      </div>
    </div>
  )
}

export default RegistrationBook
