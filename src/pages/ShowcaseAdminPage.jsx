import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CLAN_LIST, SHOWCASE_CONFIG, getClanTheme, normalizeDayLabel } from '../components/LuminaCraft/showcaseConfig'
import {
  adminCheckInPass,
  adminFetchAll,
  adminToggleRegistrationOpen,
  isBackendConfigured,
} from '../components/LuminaCraft/showcaseService'

const PIN_SESSION_KEY = 'lumina_organiser_pin_v1'

function csvEscape(value) {
  const s = String(value ?? '')
  return `"${s.replace(/"/g, '""')}"`
}

const ShowcaseAdminPage = () => {
  const [pin, setPin] = useState(() => {
    try { return window.sessionStorage.getItem(PIN_SESSION_KEY) || '' } catch { return '' }
  })
  const [unlocked, setUnlocked] = useState(() => !isBackendConfigured())
  const [authError, setAuthError] = useState('')
  const [rows, setRows] = useState([])
  const [attendanceLogs, setAttendanceLogs] = useState(0)
  const [registrationOpen, setRegistrationOpen] = useState(true)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [dayFilter, setDayFilter] = useState('ALL')
  const [qrInput, setQrInput] = useState('')
  const [checkinResult, setCheckinResult] = useState(null)
  const [scanning, setScanning] = useState(false)
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks?.().forEach((t) => t.stop())
    streamRef.current = null
    setScanning(false)
  }, [])

  useEffect(() => stopCamera, [stopCamera])

  const loadData = useCallback(async (activePin) => {
    setLoading(true)
    setAuthError('')
    try {
      const res = await adminFetchAll(activePin)
      setRows(res.rows || [])
      setAttendanceLogs(res.attendanceLogs || 0)
      setRegistrationOpen(Boolean(res.stats?.registrationOpen ?? true))
      setUnlocked(true)
      if (isBackendConfigured() && activePin) {
        try { window.sessionStorage.setItem(PIN_SESSION_KEY, activePin) } catch {}
      }
    } catch (err) {
      setAuthError(err?.message || 'Unable to unlock organiser dashboard.')
      setUnlocked(false)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isBackendConfigured() || pin) {
      loadData(pin)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSignIn = async (e) => {
    e.preventDefault()
    await loadData(pin.trim())
  }

  const handleSignOut = () => {
    try { window.sessionStorage.removeItem(PIN_SESSION_KEY) } catch {}
    setPin('')
    setUnlocked(false)
    setRows([])
  }

  const handleToggleOpen = async () => {
    const next = !registrationOpen
    try {
      await adminToggleRegistrationOpen(pin.trim(), next)
      setRegistrationOpen(next)
    } catch (err) {
      setAuthError(err?.message || 'Failed to update registration status.')
    }
  }

  const handleVerifyToken = async (raw) => {
    if (!raw.trim()) return
    try {
      const data = await adminCheckInPass(pin.trim(), raw.trim(), 'Admin Desk')
      setCheckinResult(data)
      if (data?.ok) {
        setQrInput('')
        loadData(pin.trim())
      }
    } catch (err) {
      setCheckinResult({ status: 'error', message: err?.message || 'Check-in failed.' })
    }
  }

  const startCameraScan = async () => {
    if (!('BarcodeDetector' in window)) {
      setCheckinResult({
        status: 'error',
        message: 'Scan directly with your phone camera (opens the pass check-in page), or paste the QR URL below.',
      })
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setScanning(true)
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      const loop = async () => {
        if (!streamRef.current || !videoRef.current) return
        try {
          const codes = await detector.detect(videoRef.current)
          if (codes.length > 0 && codes[0].rawValue) {
            stopCamera()
            await handleVerifyToken(codes[0].rawValue)
            return
          }
        } catch {}
        requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    } catch {
      setCheckinResult({ status: 'error', message: 'Camera permission denied.' })
    }
  }

  const handleExportCsv = () => {
    const headers = [
      'Pass ID', 'Day', 'Slot', 'Time Window', 'Extended Slot', 'Name', 'Reg No',
      'Email', 'Department', 'Year', 'Section', 'Clan', 'Project Title', 'Category',
      'Format', 'Team Members', 'Tech Stack', 'Link', 'Checked In', 'Checked In At', 'Created At',
    ]
    const csvRows = [
      headers.map(csvEscape).join(','),
      ...rows.map((r) =>
        [
          r.pass_id, r.day, r.slot, r.time_window, r.extended_slot ? 'YES' : 'NO',
          r.name, r.reg_no, r.email, r.department, r.year, r.section, r.clan,
          r.project_title, r.category, r.participation_type, r.team_members,
          r.tech_stack, r.project_link, r.checked_in ? 'YES' : 'NO', r.checked_in_at, r.created_at,
        ]
          .map(csvEscape)
          .join(',')
      ),
    ].join('\n')
    const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'lumina-showcase-registrations.csv'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      const rDay = normalizeDayLabel(r.day || r.event_id)
      if (dayFilter !== 'ALL' && rDay !== dayFilter) return false
      if (!q) return true
      return [r.name, r.reg_no, r.pass_id, r.clan, r.project_title, r.tech_stack, r.slot, r.time_window]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [rows, search, dayFilter])

  const day1Count = rows.filter((r) => normalizeDayLabel(r.day || r.event_id) === SHOWCASE_CONFIG.day1Label).length
  const day2Count = rows.filter((r) => normalizeDayLabel(r.day || r.event_id) === SHOWCASE_CONFIG.day2Label).length
  const checkedInCount = rows.filter((r) => r.checked_in).length

  if (!unlocked) {
    return (
      <main className="min-h-screen bg-[#120d1c] text-white flex items-center justify-center p-6">
        <form
          onSubmit={handleSignIn}
          className="max-w-md w-full bg-[#1b1429] border-4 border-[#f5a9c4] p-6 sm:p-8 shadow-[6px_6px_0_#000] space-y-4"
        >
          <p className="text-[9px] uppercase tracking-[0.22em] text-[#f5a9c4]">Lumina Organisers</p>
          <h1 className="text-lg">Organiser PIN</h1>
          <input
            type="password"
            required
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter ORGANISER_PIN"
            style={mono}
            className="w-full px-3 py-2.5 bg-[#0e0a16] border-2 border-[#5c436e] text-white text-base sm:text-sm font-bold"
          />
          {authError && (
            <p className="text-xs font-bold text-[#fca5a5]" style={mono}>{authError}</p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-[#f5b6cc] text-[#281122] text-[10px] uppercase border-3 border-[#6e2a46]"
          >
            {loading ? 'Checking...' : 'Open Dashboard'}
          </button>
          <Link to="/showcase" className="block text-center text-[10px] text-white/60 hover:text-white" style={mono}>
            Back to Showcase
          </Link>
        </form>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#120d1c] text-white p-4 sm:p-8 space-y-6">
      <header className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[9px] uppercase tracking-[0.24em] text-[#f5a9c4]">
            Project Showcase · {isBackendConfigured() ? 'Google Sheets Live' : 'Local Preview'}
          </p>
          <h1 className="text-xl sm:text-2xl mt-1">Organiser Dashboard</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleToggleOpen}
            className={`px-3.5 py-2 text-[9px] uppercase border-2 ${
              registrationOpen
                ? 'bg-[#123824] border-[#45c97a] text-[#a7f3c6]'
                : 'bg-[#3b1218] border-[#ef4444] text-[#fecaca]'
            }`}
          >
            {registrationOpen ? 'Open' : 'Closed'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 bg-[#ffd166] text-[#281802] border-2 border-[#7a5310] text-[9px] uppercase"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => loadData(pin)}
            className="px-3.5 py-2 bg-[#251b36] text-white border-2 border-white/25 text-[9px] uppercase"
          >
            Refresh
          </button>
          {isBackendConfigured() && (
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3.5 py-2 bg-[#1c1a29] text-white/80 border-2 border-white/20 text-[9px] uppercase"
            >
              Lock
            </button>
          )}
        </div>
      </header>

      {!isBackendConfigured() && (
        <div className="max-w-7xl mx-auto p-3.5 bg-[#2d2207] border-2 border-[#ffd166]/70 text-xs font-bold text-[#ffe599]" style={mono}>
          Local preview mode. Set VITE_SHEETS_WEBAPP_URL in .env to connect your live Google Sheet (see google-apps-script/SETUP.md).
        </div>
      )}

      {authError && (
        <div className="max-w-7xl mx-auto p-4 bg-[#3b1218] border-2 border-[#ef4444] text-xs font-bold text-[#fecaca]" style={mono}>
          {authError}
        </div>
      )}

      {/* KPIs — Unlimited total count (NO /40 cap!) */}
      <section className="max-w-7xl mx-auto grid grid-cols-2 lg:grid-cols-8 gap-3">
        <div className="bg-[#1b1429] border-3 border-[#f5a9c4] p-4">
          <p className="text-[8px] text-[#f5a9c4] uppercase">Total</p>
          <p className="text-xl mt-2">{rows.length}</p>
        </div>
        <div className="bg-[#1b1429] border-3 border-[#93c5fd] p-4">
          <p className="text-[8px] text-[#bfdbfe] uppercase">{SHOWCASE_CONFIG.day1Label}</p>
          <p className="text-xl mt-2">{day1Count}</p>
        </div>
        <div className="bg-[#1b1429] border-3 border-[#c4b5fd] p-4">
          <p className="text-[8px] text-[#ddd6fe] uppercase">{SHOWCASE_CONFIG.day2Label}</p>
          <p className="text-xl mt-2">{day2Count}</p>
        </div>
        <div className="bg-[#1b1429] border-3 border-[#45c97a] p-4">
          <p className="text-[8px] text-[#a7f3c6] uppercase">Attended</p>
          <p className="text-xl mt-2">{checkedInCount}</p>
        </div>
        {CLAN_LIST.map((clan) => {
          const theme = getClanTheme(clan)
          const count = rows.filter((r) => r.clan === clan).length
          return (
            <div key={clan} className="bg-[#1b1429] border-3 p-4" style={{ borderColor: theme.border }}>
              <p className="text-[8px] uppercase truncate" style={{ color: theme.accentText }}>
                {clan === 'Shadastria Adepti' ? 'Shadastria' : clan}
              </p>
              <p className="text-xl mt-2">{count}</p>
            </div>
          )
        })}
      </section>

      {/* QR Check-In Desk */}
      <section className="max-w-7xl mx-auto bg-[#1b1429] border-3 border-[#45c97a]/70 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs uppercase text-[#a7f3c6]">QR Attendance Check-In</h2>
          <span className="text-[11px] text-white/65" style={mono}>
            Attendance tab entries: {attendanceLogs}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="Paste scanned QR link, Pass ID, or token..."
            style={mono}
            className="flex-1 px-3 py-2.5 bg-[#0e0a16] border-2 border-[#45c97a]/50 text-white text-base sm:text-sm font-bold"
          />
          <button
            type="button"
            onClick={() => handleVerifyToken(qrInput)}
            className="px-4 py-2.5 bg-[#45c97a] text-[#051b0e] text-[9px] uppercase"
          >
            Mark Attended
          </button>
          <button
            type="button"
            onClick={scanning ? stopCamera : startCameraScan}
            className="px-4 py-2.5 bg-[#251b36] text-[#ffd166] border-2 border-[#ffd166]/60 text-[9px] uppercase"
          >
            {scanning ? 'Stop Camera' : 'Scan QR'}
          </button>
        </div>

        <video ref={videoRef} className={scanning ? 'w-full max-w-xs border-2 border-[#45c97a]' : 'hidden'} muted playsInline />

        {checkinResult && (
          <div
            className={`p-3 border-2 text-xs font-bold ${
              checkinResult.status === 'checked_in'
                ? 'bg-[#0e301d] border-[#45c97a] text-[#bbf7d0]'
                : 'bg-[#3b1218] border-[#ef4444] text-[#fecaca]'
            }`}
            style={mono}
          >
            {checkinResult.message} {checkinResult.name ? `— ${checkinResult.name} (${checkinResult.pass_id} · ${checkinResult.day} ${checkinResult.slot})` : ''}
          </div>
        )}
      </section>

      {/* Participant Table */}
      <section className="max-w-7xl mx-auto bg-[#1b1429] border-3 border-white/20 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs uppercase text-white">Registrations ({filtered.length})</h2>
            {['ALL', SHOWCASE_CONFIG.day1Label, SHOWCASE_CONFIG.day2Label].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDayFilter(d)}
                className={`px-2.5 py-1 text-[8px] uppercase border ${
                  dayFilter === d ? 'bg-[#f5b6cc] text-[#281122] border-[#f5b6cc]' : 'border-white/25 text-white/75'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, reg no, slot, project..."
            style={mono}
            className="w-full sm:w-72 px-3 py-2 bg-[#0e0a16] border-2 border-white/25 text-base sm:text-xs font-bold"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs" style={mono}>
            <thead className="border-b-2 border-white/20 text-[#f5a9c4]">
              <tr>
                <th className="py-2 pr-4">Pass ID</th>
                <th className="py-2 pr-4">Date / Slot</th>
                <th className="py-2 pr-4">10-Min Time</th>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Clan</th>
                <th className="py-2 pr-4">Project</th>
                <th className="py-2 pr-4">Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {loading ? (
                <tr><td colSpan={7} className="py-6 text-center text-white/60">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="py-6 text-center text-white/60">No entries found.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.pass_id || r.id}>
                    <td className="py-2.5 pr-4 font-bold text-[#ffd166] whitespace-nowrap">{r.pass_id}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">{normalizeDayLabel(r.day || r.event_id)} · {r.slot}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      {r.time_window}
                      {r.extended_slot && <span className="ml-1.5 text-[10px] text-[#ffe599]">(Extra)</span>}
                    </td>
                    <td className="py-2.5 pr-4 font-bold">{r.name}{r.reg_no ? ` (${r.reg_no})` : ''}</td>
                    <td className="py-2.5 pr-4">{r.clan}</td>
                    <td className="py-2.5 pr-4">{r.project_title}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      {r.checked_in ? `Attended${r.checked_in_at ? ` · ${r.checked_in_at}` : ''}` : 'Pending'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}

export default ShowcaseAdminPage
