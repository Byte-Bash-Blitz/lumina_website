import React, { useCallback, useEffect, useState } from 'react'
import {
  CATEGORIES,
  CLAN_LIST,
  DEPARTMENTS,
  SECTIONS,
  YEARS,
  computeSlotTimeWindow,
  formatYearDisplay,
  getClanTheme,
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
  reg_no: '',
  department: '',
  year: '',
  section: 'A',
  email: '',
  clan: '',
  project_title: '',
  category: '',
  participation_type: 'Individual',
  team_members: '',
  description: '',
  tech_stack: '',
  project_link: '',
  preferred_day: '',
  preferred_slot: '',
}

const RegistrationBook = ({
  registrationOpen,
  isDemo,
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
  const [bookedSlots, setBookedSlots] = useState({ 'Day 1': [], 'Day 2': [] })
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slotsWarning, setSlotsWarning] = useState('')

  const refreshSlots = useCallback(async () => {
    setSlotsLoading(true)
    try {
      const res = await fetchBookedSlots()
      setBookedSlots(res.bookedSlots || { 'Day 1': [], 'Day 2': [] })
      setSlotsWarning(res.warning || '')
    } catch {
      setSlotsWarning('Could not sync booked slots right now. Tap Refresh to retry.')
    } finally {
      setSlotsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (page === 3) refreshSlots()
  }, [page, refreshSlots])

  useEffect(() => {
    if (freshSessionKey > 0) {
      setPage(1)
      setForm({ ...DEFAULT_FORM })
      setError('')
    }
  }, [freshSessionKey])

  // Auto-save draft so unfinished registrations are never lost
  useEffect(() => {
    saveDraft(form)
  }, [form])

  const update = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: field === 'reg_no' ? value.toUpperCase() : value,
    }))
    if (error) setError('')
  }

  const validatePage1 = () => {
    if (!form.name.trim()) return 'Enter your full name.'
    if (!form.reg_no.trim()) return 'Enter your register number.'
    if (!form.department) return 'Select your department.'
    if (!form.year) return 'Select your year.'
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return 'Enter a valid email address.'
    }
    if (!form.clan) return 'Choose your clan.'
    return ''
  }

  const validatePage2 = () => {
    if (!form.project_title.trim()) return 'Enter your project name.'
    if (!form.category.trim()) return 'Choose or enter a project category.'
    if (form.participation_type === 'Team' && !form.team_members.trim()) {
      return 'List your team member names.'
    }
    if (form.description.trim().length < 15) {
      return 'Write a short project description (15+ characters).'
    }
    if (!form.tech_stack.trim()) return 'Enter your technology stack.'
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
      setError('Registrations are currently closed by the Lumina organisers.')
      return
    }
    if (!form.preferred_day || !form.preferred_slot) {
      setError('Pick an available time slot on Day 1 or Day 2 before crafting your pass.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const pass = await submitShowcaseRegistration(form)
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

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-5 bg-[#120b1a]/70 backdrop-blur-[3px]">
      <div className="relative w-full max-w-3xl max-h-[92dvh] flex flex-col bg-[#f5ead4] text-[#2c1f1a] border-[5px] border-[#5d3a24] border-t-[#fff7e8] border-l-[#fff7e8] shadow-[10px_10px_0_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Book Header / Ribbon Tabs */}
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
            { num: 1, short: 'Player', label: 'Page 1 · Player' },
            { num: 2, short: 'Creation', label: 'Page 2 · Creation' },
            { num: 3, short: 'Confirm', label: 'Page 3 · Confirm' },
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
                className={`py-2.5 px-2 text-[8px] sm:text-[9px] uppercase transition-colors border-r last:border-r-0 border-[#b59469] ${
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
        <div className="flex-1 overflow-y-auto px-3.5 sm:px-7 py-4 sm:py-5 space-y-3.5 sm:space-y-4">
          {!registrationOpen && (
            <div className="p-3 bg-[#fde8e8] border-2 border-[#b91c1c] text-[#7f1d1d] text-xs font-bold" style={monoStyle}>
              Registrations are currently closed by the Lumina organisers. You can still retrieve an existing pass via &ldquo;View My Pass&rdquo;.
            </div>
          )}

          {page === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm sm:text-base text-[#4a2135] uppercase">Player Information</h2>
                <p className="text-xs font-bold text-[#6e5544] mt-1" style={monoStyle}>
                  Write your builder entry carefully for your Official Exhibitor Pass.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Full Name *</span>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => update('name', e.target.value)}
                    placeholder="e.g. Alex Carter"
                    style={monoStyle}
                    className="w-full px-3 py-2.5 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                  />
                </label>

                <label className="block">
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Register Number *</span>
                  <input
                    type="text"
                    value={form.reg_no}
                    onChange={(e) => update('reg_no', e.target.value)}
                    placeholder="e.g. 24RUCS018"
                    style={monoStyle}
                    className="w-full px-3 py-2.5 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold uppercase placeholder:normal-case focus:outline-none focus:border-[#9e3c68]"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Email Address *</span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => update('email', e.target.value)}
                    placeholder="you@example.com"
                    style={monoStyle}
                    className="w-full px-3 py-2.5 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Department *</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DEPARTMENTS.map((dept) => (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => update('department', dept)}
                        style={monoStyle}
                        className={`py-2 text-xs font-bold border-2 transition-colors ${
                          form.department === dept
                            ? 'bg-[#4a2135] text-[#ffe5ee] border-[#260e1a]'
                            : 'bg-[#fffaf0] text-[#3c2a1e] border-[#9e7d58] hover:border-[#4a2135]'
                        }`}
                      >
                        {dept}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Year *</span>
                  <div className="grid grid-cols-4 gap-1">
                    {YEARS.map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => update('year', yr)}
                        className={`py-2 text-[9px] border-2 transition-colors ${
                          form.year === yr
                            ? 'bg-[#4a2135] text-[#ffe5ee] border-[#260e1a]'
                            : 'bg-[#fffaf0] text-[#3c2a1e] border-[#9e7d58] hover:border-[#4a2135]'
                        }`}
                      >
                        {yr}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Section</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SECTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => update('section', sec)}
                        className={`py-2 text-[9px] border-2 transition-colors ${
                          form.section === sec
                            ? 'bg-[#4a2135] text-[#ffe5ee] border-[#260e1a]'
                            : 'bg-[#fffaf0] text-[#3c2a1e] border-[#9e7d58] hover:border-[#4a2135]'
                        }`}
                      >
                        {sec}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-[8px] uppercase text-[#5c3d2a] mb-2">Choose Your Clan *</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CLAN_LIST.map((clanName) => {
                    const theme = getClanTheme(clanName)
                    const active = form.clan === clanName
                    return (
                      <button
                        key={clanName}
                        type="button"
                        onClick={() => update('clan', clanName)}
                        className="p-2.5 border-2 text-center transition-all"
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
                        <p className="text-[8px] sm:text-[9px] uppercase truncate">{clanName === 'Shadastria Adepti' ? 'Shadastria' : clanName}</p>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {page === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm sm:text-base text-[#4a2135] uppercase">Your Creation</h2>
                <p className="text-xs font-bold text-[#6e5544] mt-1" style={monoStyle}>
                  Tell the Lumina Kingdom what you&apos;ve built.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block sm:col-span-2">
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

                <div className="sm:col-span-2 space-y-2">
                  <span className="block text-[8px] uppercase text-[#5c3d2a]">Project Category *</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => update('category', cat)}
                        style={monoStyle}
                        className={`px-2 py-1 text-[11px] font-bold border-2 transition-colors ${
                          form.category === cat
                            ? 'bg-[#4a2135] text-[#ffe5ee] border-[#260e1a]'
                            : 'bg-[#fffaf0] text-[#3c2a1e] border-[#9e7d58]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => update('category', e.target.value)}
                    placeholder="Or type custom category..."
                    style={monoStyle}
                    className="w-full px-3 py-2 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                  />
                </div>

                <div>
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Entry Type *</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {['Individual', 'Team'].map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => update('participation_type', kind)}
                        style={monoStyle}
                        className={`py-2 text-xs font-bold border-2 ${
                          form.participation_type === kind
                            ? 'bg-[#4a2135] text-[#ffe5ee] border-[#260e1a]'
                            : 'bg-[#fffaf0] text-[#3c2a1e] border-[#9e7d58]'
                        }`}
                      >
                        {kind}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block">
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Tech Stack *</span>
                  <input
                    type="text"
                    value={form.tech_stack}
                    onChange={(e) => update('tech_stack', e.target.value)}
                    placeholder="e.g. React, Python, Supabase"
                    style={monoStyle}
                    className="w-full px-3 py-2 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                  />
                </label>

                {form.participation_type === 'Team' && (
                  <label className="block sm:col-span-2">
                    <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">Team Members *</span>
                    <input
                      type="text"
                      value={form.team_members}
                      onChange={(e) => update('team_members', e.target.value)}
                      placeholder="e.g. Alex, Maya, Sam"
                      style={monoStyle}
                      className="w-full px-3 py-2 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                    />
                  </label>
                )}

                <label className="block sm:col-span-2">
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">
                    Short Description * ({form.description.trim().length} chars)
                  </span>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => update('description', e.target.value)}
                    placeholder="Problem solved, how it works, and what you'll demo on stage."
                    style={monoStyle}
                    className="w-full px-3 py-2 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="block text-[8px] uppercase text-[#5c3d2a] mb-1.5">
                    GitHub / Demo Link (Optional)
                  </span>
                  <input
                    type="url"
                    value={form.project_link}
                    onChange={(e) => update('project_link', e.target.value)}
                    placeholder="https://github.com/..."
                    style={monoStyle}
                    className="w-full px-3 py-2 bg-[#fffaf0] border-2 border-[#9e7d58] text-[#231814] text-base sm:text-sm font-bold focus:outline-none focus:border-[#9e3c68]"
                  />
                </label>
              </div>
            </div>
          )}

          {page === 3 && (
            <div className="space-y-4">
              <h2 className="text-sm sm:text-base text-[#4a2135] uppercase">Select Slot &amp; Confirm</h2>

              <SlotChestPicker
                bookedSlots={bookedSlots}
                selectedDay={form.preferred_day}
                selectedSlot={form.preferred_slot}
                loading={slotsLoading}
                warning={slotsWarning}
                onSelect={(day, slot) => {
                  setForm((prev) => ({ ...prev, preferred_day: day, preferred_slot: slot }))
                  if (error) setError('')
                }}
                onRefresh={refreshSlots}
              />

              <div className="bg-[#fffaf0] border-3 border-[#8f6a45] p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs" style={monoStyle}>
                {[
                  [
                    'Slot',
                    form.preferred_day && form.preferred_slot
                      ? `${form.preferred_day} · ${form.preferred_slot} (${computeSlotTimeWindow(parseSlotNumber(form.preferred_slot)).timeWindow})`
                      : 'Not selected',
                  ],
                  ['Participant', form.name],
                  ['Register No.', form.reg_no],
                  ['Dept / Year', `${form.department} · ${formatYearDisplay(form.year)} · Sec ${form.section}`],
                  ['Clan', form.clan],
                  ['Email', form.email],
                  ['Format', form.participation_type === 'Team' ? `Team (${form.team_members})` : 'Individual'],
                  ['Project', form.project_title],
                  ['Category', form.category],
                  ['Stack', form.tech_stack],
                  ['Link', form.project_link || '—'],
                ].map(([label, val]) => (
                  <div key={label} className="border-b border-[#e5d2b3] pb-1.5">
                    <p className="text-[10px] uppercase text-[#8a6a4b] font-bold">{label}</p>
                    <p className="text-sm font-bold text-[#231814] break-words">{val}</p>
                  </div>
                ))}
                <div className="sm:col-span-2">
                  <p className="text-[10px] uppercase text-[#8a6a4b] font-bold">Description</p>
                  <p className="text-xs font-bold text-[#2c1f1a] leading-relaxed mt-0.5">{form.description}</p>
                </div>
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
