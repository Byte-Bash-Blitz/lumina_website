import React, { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import QRCode from 'qrcode'
import {
  downloadSlotCalendarIcs,
  getClanTheme,
  getStageLabel,
} from '../components/LuminaCraft/showcaseConfig'
import {
  adminCheckInPass,
  buildQrPayload,
  isBackendConfigured,
  verifyPublicPass,
} from '../components/LuminaCraft/showcaseService'
import { renderPassToBlob } from '../components/LuminaCraft/passCanvas'

const PIN_SESSION_KEY = 'lumina_organiser_pin_v1'

const ClanCrest = ({ theme, size = 34 }) => {
  if (theme.hasLogo) {
    return (
      <img
        src="/lumina.webp"
        alt="Lumina crest"
        className="object-contain"
        style={{ width: size, height: size, mixBlendMode: 'lighten' }}
      />
    )
  }
  const paths = {
    shield: 'M12 2L4 5v6c0 5.5 3.4 9.7 8 11 4.6-1.3 8-5.5 8-11V5l-8-3z',
    star: 'M12 2l2.9 6.3L22 9.2l-5 4.9 1.2 6.9L12 17.7 5.8 21l1.2-6.9-5-4.9 7.1-.9L12 2z',
    crescent: 'M16 4a8 8 0 100 16 6.5 6.5 0 010-16z',
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={paths[theme.crest] || paths.star} fill={theme.primary} stroke={theme.secondary} strokeWidth="1.5" />
    </svg>
  )
}

const ShowcasePassVerifyPage = () => {
  const { passId } = useParams()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('t') || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pass, setPass] = useState(null)
  const [eventMeta, setEventMeta] = useState(null)
  const [qrUrl, setQrUrl] = useState('')
  const [flipped, setFlipped] = useState(false)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 })
  const [shareNote, setShareNote] = useState('')
  const [downloading, setDownloading] = useState(false)

  // Organiser attendance drawer (collapsed by default so members see a clean 3D pass!)
  const [showAdmin, setShowAdmin] = useState(false)
  const [pin, setPin] = useState(() => {
    try { return window.sessionStorage.getItem(PIN_SESSION_KEY) || '' } catch { return '' }
  })
  const [markedBy, setMarkedBy] = useState('Organiser')
  const [checkinBusy, setCheckinBusy] = useState(false)
  const [checkinStatus, setCheckinStatus] = useState(null)

  const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    verifyPublicPass(passId, token)
      .then((res) => {
        if (!alive) return
        setPass(res.pass)
        setEventMeta(res.eventMeta)
      })
      .catch((err) => {
        if (alive) setError(err?.message || 'Unable to verify this pass.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => { alive = false }
  }, [passId, token])

  useEffect(() => {
    if (!pass) return undefined
    let alive = true
    QRCode.toDataURL(buildQrPayload({ ...pass, qr_token: token }), {
      width: 240,
      margin: 1,
      color: { dark: '#141020', light: '#fff9f2' },
    })
      .then((url) => { if (alive) setQrUrl(url) })
      .catch(() => {})
    return () => { alive = false }
  }, [pass, token])

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width - 0.5
    const py = (e.clientY - rect.top) / rect.height - 0.5
    setTilt({ rx: -py * 14, ry: px * 16 })
  }

  const handleDownload = async () => {
    if (!pass) return
    setDownloading(true)
    setShareNote('')
    try {
      const blob = await renderPassToBlob({ ...pass, qr_token: token }, eventMeta || {})
      if (!blob) throw new Error('export')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${pass.pass_id || 'showcase-pass'}.png`
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      setShareNote('Pass PNG saved.')
    } catch {
      setShareNote('Could not save image.')
    } finally {
      setDownloading(false)
    }
  }

  const handleShare = async () => {
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${pass?.project_title || 'Project Showcase'} — ${pass?.pass_id || ''}`,
          text: `${pass?.name || ''} · ${getStageLabel(pass?.day || pass?.event_id)} ${pass?.slot || ''} (${pass?.time_window || ''})`,
          url,
        })
        return
      }
      await navigator.clipboard.writeText(url)
      setShareNote('Pass link copied.')
    } catch {
      setShareNote('Share cancelled.')
    }
  }

  const handleMarkAttendance = async (e) => {
    e.preventDefault()
    if (!pass) return
    setCheckinBusy(true)
    setCheckinStatus(null)
    try {
      if (isBackendConfigured() && !pin.trim()) {
        throw new Error('Enter the organiser PIN first.')
      }
      const res = await adminCheckInPass(pin.trim(), window.location.href, markedBy.trim() || 'Organiser')
      try { window.sessionStorage.setItem(PIN_SESSION_KEY, pin.trim()) } catch {}
      setCheckinStatus(res)
      if (res.checked_in_at) {
        setPass((prev) => ({ ...prev, checked_in: true, checked_in_at: res.checked_in_at }))
      }
    } catch (err) {
      setCheckinStatus({ status: 'error', message: err?.message || 'Check-in failed.' })
    } finally {
      setCheckinBusy(false)
    }
  }

  if (loading) {
    return (
      <main className="min-h-[100dvh] bg-[#120d1c] text-white flex items-center justify-center p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5b6cc]" style={mono}>
          Loading pass...
        </p>
      </main>
    )
  }

  if (error || !pass) {
    return (
      <main className="min-h-[100dvh] bg-[#120d1c] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#1b1429] border-4 border-[#ef4444] p-6 text-center space-y-4 shadow-[6px_6px_0_#000]">
          <h1 className="text-base uppercase text-[#fecaca]">Pass Not Verified</h1>
          <p className="text-xs text-[#e5dce8] leading-relaxed" style={mono}>
            {error || 'This QR link is invalid or expired.'}
          </p>
          <Link
            to="/showcase"
            className="inline-block px-4 py-2.5 bg-[#f5b6cc] text-[#281122] text-[9px] uppercase border-2 border-[#6e2a46]"
          >
            Go to Showcase
          </Link>
        </div>
      </main>
    )
  }

  const theme = getClanTheme(pass.clan)

  return (
    <main
      className="min-h-[100dvh] w-full text-white px-3 py-6 sm:p-8 flex flex-col items-center"
      style={{
        background: `radial-gradient(circle at 20% 10%, ${theme.primary}2b 0%, transparent 45%), linear-gradient(180deg, #130c1f 0%, #0a0712 100%)`,
      }}
    >
      <div className="w-full max-w-md flex flex-col items-center gap-4">
        <div className="w-full flex items-center justify-between">
          <Link
            to="/showcase"
            className="px-3 py-1.5 bg-white/10 hover:bg-white/15 border border-white/25 text-[8px] uppercase"
          >
            Showcase
          </Link>
          <span
            className={`px-2.5 py-1 text-[10px] font-bold border ${
              pass.checked_in
                ? 'bg-[#0c2d1b] border-[#45c97a] text-[#98f5b8]'
                : 'bg-[#2a1f09] border-[#ffd166] text-[#ffe599]'
            }`}
            style={mono}
          >
            {pass.checked_in ? 'Attended' : 'Verified · Pending'}
          </span>
        </div>

        {/* Interactive 3D Tilt & Flip Pass */}
        <div
          className="w-full cursor-pointer"
          style={{ perspective: '1100px' }}
          onMouseMove={handleMove}
          onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          onClick={() => setFlipped((f) => !f)}
          role="button"
          tabIndex={0}
          aria-label="Flip 3D showcase pass"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setFlipped((f) => !f)
            }
          }}
        >
          <div
            className="relative w-full min-h-[395px] transition-transform duration-500"
            style={{
              transformStyle: 'preserve-3d',
              transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry + (flipped ? 180 : 0)}deg)`,
            }}
          >
            {/* FRONT */}
            <div
              className="w-full min-h-[395px] rounded-xl p-4 sm:p-5 border-4 shadow-[0_18px_48px_rgba(0,0,0,0.65)] flex flex-col justify-between"
              style={{
                backfaceVisibility: 'hidden',
                background: `linear-gradient(155deg, ${theme.bgTop} 0%, ${theme.bgBottom} 100%)`,
                borderColor: theme.border,
              }}
            >
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/15">
                  <div className="flex items-center gap-2.5">
                    <ClanCrest theme={theme} size={34} />
                    <div>
                      <p className="text-[8px] uppercase tracking-widest" style={{ color: theme.accentText }}>
                        Clan {theme.name}
                      </p>
                      <p className="text-[10px] text-white mt-0.5">Project Showcase</p>
                    </div>
                  </div>
                  <p className="text-[10px] font-bold" style={{ ...mono, color: theme.secondary }}>
                    {pass.pass_id}
                  </p>
                </div>

                <div className="mt-3.5">
                  <p className="text-[10px] uppercase font-bold" style={{ ...mono, color: theme.primary }}>
                    {pass.category}
                  </p>
                  <h1 className="text-sm sm:text-base text-white mt-1 leading-relaxed break-words">
                    {pass.project_title}
                  </h1>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs" style={mono}>
                  {[
                    ['Participant', pass.name],
                    ['Dept / Year', `${pass.department} · Y${pass.year}`],
                    ['Day & Slot', `${getStageLabel(pass.day || pass.event_id).replace('Day ', 'D')} · ${pass.slot}`],
                    ['Venue', eventMeta?.venue || 'Google Meet'],
                  ].map(([lbl, val]) => (
                    <div key={lbl} className="bg-black/30 px-2.5 py-2 border border-white/10">
                      <p className="text-[9px] uppercase text-white/60">{lbl}</p>
                      <p className="text-[11px] font-bold text-white truncate mt-0.5">{val}</p>
                    </div>
                  ))}
                  <div className="col-span-2 bg-black/30 px-2.5 py-2 border border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[9px] uppercase text-white/60">Presentation Window (10 min)</p>
                      <p className="text-[11px] font-bold text-white mt-0.5">{pass.time_window}</p>
                    </div>
                    {pass.extended_slot && (
                      <span className="px-1.5 py-0.5 bg-[#3b2708] border border-[#ffd166]/60 text-[9px] text-[#ffe599] font-bold whitespace-nowrap">
                        Extra Slot
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-between text-[10px]" style={mono}>
                <span className="text-white/75 truncate">
                  {pass.checked_in && pass.checked_in_at
                    ? `Checked in: ${pass.checked_in_at}`
                    : `${eventMeta?.eventDate || 'TBA · 2027'}`}
                </span>
                <span className="font-bold whitespace-nowrap" style={{ color: theme.secondary }}>
                  Details &amp; QR &gt;
                </span>
              </div>
            </div>

            {/* BACK */}
            <div
              className="absolute inset-0 w-full rounded-xl p-4 sm:p-5 border-4 shadow-[0_18px_48px_rgba(0,0,0,0.65)] flex flex-col items-center justify-between text-center"
              style={{
                backfaceVisibility: 'hidden',
                transform: 'rotateY(180deg)',
                background: `linear-gradient(160deg, ${theme.bgBottom} 0%, ${theme.bgTop} 100%)`,
                borderColor: theme.border,
              }}
            >
              <div>
                <p className="text-[8px] uppercase tracking-[0.2em]" style={{ color: theme.secondary }}>
                  Scan To Verify Or Check In
                </p>
                <p className="text-xs text-white mt-1" style={mono}>{pass.pass_id}</p>
              </div>
              <div className="p-2.5 bg-[#fff9f2] border-4" style={{ borderColor: theme.primary }}>
                {qrUrl ? (
                  <img src={qrUrl} alt="Pass verification QR" className="w-36 h-36 block" />
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center text-xs text-black" style={mono}>
                    Loading QR...
                  </div>
                )}
              </div>
              <div className="text-[11px] text-white/85 space-y-1 max-w-full" style={mono}>
                <p className="font-bold truncate">{pass.tech_stack}</p>
                {pass.participation_type === 'Team' && pass.team_members && (
                  <p className="text-white/70 truncate">Team: {pass.team_members}</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Project Summary Card for Judges / Visitors */}
        <div className="w-full bg-[#181224]/90 border-2 border-white/15 p-4 space-y-2.5 text-xs" style={mono}>
          <p className="text-[10px] uppercase tracking-wider" style={{ color: theme.primary }}>
            Project Info
          </p>
          <p className="text-[#f1eaf4] leading-relaxed">{pass.description}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            {pass.project_link && (
              <a
                href={pass.project_link}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-[#231a35] hover:bg-[#31244a] border border-white/25 text-[#cfe5ff] text-[10px] font-bold"
              >
                Open Demo / Repo
              </a>
            )}
            {eventMeta?.meet_link && (
              <a
                href={eventMeta.meet_link}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-[#123824] hover:bg-[#194e32] border border-[#45c97a] text-[#a7f3c6] text-[10px] font-bold"
              >
                Join Google Meet
              </a>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="w-full grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="min-h-[40px] py-2 bg-[#f5b6cc] hover:bg-[#ffc8dc] text-[#281122] border-2 border-[#6e2a46] text-[8px] uppercase"
          >
            {downloading ? '...' : 'Save PNG'}
          </button>
          <button
            type="button"
            onClick={() => downloadSlotCalendarIcs(pass, eventMeta || {})}
            className="min-h-[40px] py-2 bg-[#1c2335] hover:bg-[#28324b] text-[#ffd166] border-2 border-[#6e5621] text-[8px] uppercase"
          >
            Calendar
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[40px] py-2 bg-[#231932] hover:bg-[#312346] text-white border-2 border-white/25 text-[8px] uppercase"
          >
            Share
          </button>
        </div>

        {shareNote && (
          <p className="text-xs font-bold text-[#a7f3c6]" style={mono}>{shareNote}</p>
        )}

        {/* Organiser Attendance Marking (auto-appends a timestamped row in Google Sheets!) */}
        <div className="w-full border border-white/15 bg-[#140e1f]/90">
          <button
            type="button"
            onClick={() => setShowAdmin((s) => !s)}
            className="w-full px-4 py-3 flex items-center justify-between text-[9px] uppercase text-[#a7f3c6]"
          >
            <span>Organiser Attendance</span>
            <span>{showAdmin ? '−' : '+'}</span>
          </button>
          {showAdmin && (
            <form onSubmit={handleMarkAttendance} className="px-4 pb-4 space-y-3 border-t border-white/10 pt-3">
              {isBackendConfigured() && (
                <input
                  type="password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Organiser PIN"
                  style={mono}
                  className="w-full px-3 py-2 bg-[#0b0712] border border-white/25 text-white text-base sm:text-sm"
                />
              )}
              <input
                type="text"
                value={markedBy}
                onChange={(e) => setMarkedBy(e.target.value)}
                placeholder="Marked by (optional)"
                style={mono}
                className="w-full px-3 py-2 bg-[#0b0712] border border-white/25 text-white text-base sm:text-sm"
              />
              <button
                type="submit"
                disabled={checkinBusy}
                className="w-full py-2.5 bg-[#45c97a] hover:bg-[#5ce091] disabled:opacity-60 text-[#051b0e] text-[9px] uppercase border-2 border-[#164e2e]"
              >
                {checkinBusy ? 'Recording...' : pass.checked_in ? 'Log Re-Scan' : 'Mark Attended'}
              </button>
              {checkinStatus && (
                <p
                  className={`text-xs font-bold p-2.5 border ${
                    checkinStatus.status === 'checked_in'
                      ? 'bg-[#0c2d1b] border-[#45c97a] text-[#bbf7d0]'
                      : 'bg-[#3b1218] border-[#ef4444] text-[#fecaca]'
                  }`}
                  style={mono}
                >
                  {checkinStatus.message}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </main>
  )
}

export default ShowcasePassVerifyPage
