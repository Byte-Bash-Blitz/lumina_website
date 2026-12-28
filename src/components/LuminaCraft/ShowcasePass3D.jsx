import React, { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  downloadSlotCalendarIcs,
  formatYearDisplay,
  getClanTheme,
  getStageLabel,
} from './showcaseConfig'
import { buildQrPayload } from './showcaseService'
import { renderPassToBlob } from './passCanvas'

const ClanCrest = ({ theme, size = 36 }) => {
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

const ShowcasePass3D = ({ pass, eventMeta, onFinishEnding, onCloseToExplore, onRegisterAnother }) => {
  const [flipped, setFlipped] = useState(false)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 })
  const [qrUrl, setQrUrl] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [shareNote, setShareNote] = useState('')

  const theme = getClanTheme(pass.clan)
  const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }

  useEffect(() => {
    let alive = true
    QRCode.toDataURL(buildQrPayload(pass), {
      width: 240,
      margin: 1,
      color: { dark: '#141020', light: '#fff9f2' },
    })
      .then((url) => {
        if (alive) setQrUrl(url)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [pass])

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width - 0.5
    const py = (e.clientY - rect.top) / rect.height - 0.5
    setTilt({ rx: -py * 14, ry: px * 16 })
  }

  const handleDownload = async () => {
    setDownloading(true)
    setShareNote('')
    try {
      const blob = await renderPassToBlob(pass, eventMeta)
      if (!blob) throw new Error('Unable to create image.')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${pass.pass_id || 'lumina-showcase-pass'}.png`
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      setShareNote('Pass PNG downloaded!')
    } catch {
      setShareNote('Could not export pass image.')
    } finally {
      setDownloading(false)
    }
  }

  const handleShare = async () => {
    setShareNote('')
    const text = `I'm officially registered for Byte Bash Blitz Project Showcase hosted by Clan Lumina! Project: ${pass.project_title} (${pass.pass_id})`
    try {
      const blob = await renderPassToBlob(pass, eventMeta)
      const file = blob ? new File([blob], `${pass.pass_id || 'lumina-pass'}.png`, { type: 'image/png' }) : null
      if (navigator.share && file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: 'Lumina Project Showcase Pass', text, files: [file] })
        setShareNote('Shared!')
        return
      }
      if (navigator.share) {
        await navigator.share({ title: 'Lumina Project Showcase Pass', text, url: window.location.href })
        setShareNote('Shared!')
        return
      }
      await navigator.clipboard.writeText(`${text}\n${window.location.href}`)
      setShareNote('Share text copied to clipboard!')
    } catch {
      setShareNote('Sharing cancelled.')
    }
  }

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[#0f0917]/80 backdrop-blur-sm p-3 sm:p-6 flex items-start sm:items-center justify-center">
      <div className="w-full max-w-md flex flex-col items-center gap-3 sm:gap-4 py-2 sm:py-0 my-auto">
        <div className="text-center">
          <p className="text-[8px] sm:text-[9px] uppercase tracking-[0.2em] text-[#ffd166]">
            Official Exhibitor Pass
          </p>
          {pass.isDemo && (
            <p className="text-[10px] font-bold text-[#fde68a] mt-0.5" style={mono}>
              Local preview (connect Google Sheet for live save)
            </p>
          )}
        </div>

        {/* 3D Tilt + Flip Container */}
        <div
          className="w-full max-w-[380px] cursor-pointer"
          style={{ perspective: '1100px' }}
          onMouseMove={handleMove}
          onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          onClick={() => setFlipped((f) => !f)}
          role="button"
          tabIndex={0}
          aria-label="Flip showcase pass"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setFlipped((f) => !f)
            }
          }}
        >
          <div
            className="relative w-full min-h-[360px] sm:min-h-[410px] transition-transform duration-500"
            style={{
              transformStyle: 'preserve-3d',
              transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry + (flipped ? 180 : 0)}deg)`,
            }}
          >
            {/* FRONT FACE */}
            <div
              className="w-full min-h-[360px] sm:min-h-[410px] rounded-xl p-4 sm:p-5 border-4 shadow-[0_18px_48px_rgba(0,0,0,0.6)] flex flex-col justify-between"
              style={{
                backfaceVisibility: 'hidden',
                background: `linear-gradient(155deg, ${theme.bgTop} 0%, ${theme.bgBottom} 100%)`,
                borderColor: theme.border,
              }}
            >
              <div>
                <div className="flex items-center justify-between gap-2 pb-2.5 sm:pb-3 border-b border-white/15">
                  <div className="flex items-center gap-2">
                    <ClanCrest theme={theme} size={32} />
                    <div>
                      <p className="text-[8px] uppercase tracking-widest" style={{ color: theme.accentText }}>
                        Clan {theme.name}
                      </p>
                      <p className="text-[9px] sm:text-[10px] text-white mt-0.5">Project Showcase</p>
                    </div>
                  </div>
                  <span
                    className="px-2 py-1 text-[9px] font-bold bg-[#0c2d1b] border border-[#45c97a] text-[#98f5b8] whitespace-nowrap"
                    style={mono}
                  >
                    ● Registered
                  </span>
                </div>

                <div className="mt-3 sm:mt-4">
                  <p className="text-[10px] uppercase font-bold" style={{ ...mono, color: theme.primary }}>
                    {pass.category}
                  </p>
                  <h3 className="text-sm sm:text-base text-white mt-1 leading-relaxed break-words">
                    {pass.project_title}
                  </h3>
                </div>

                <div className="mt-3 sm:mt-4 grid grid-cols-2 gap-1.5 sm:gap-2.5 text-xs" style={mono}>
                  {[
                    ['Participant', pass.name],
                    ['Department', pass.department],
                    ['Year', formatYearDisplay(pass.year)],
                    ['Clan', pass.clan],
                    ['Pass ID', pass.pass_id || 'LUM-2027-0001'],
                    ['Day & Slot', `${(pass.day || getStageLabel(pass.event_id)).replace('Day ', 'D')} · ${pass.slot || 'Slot 01'}`],
                  ].map(([lbl, val]) => (
                    <div key={lbl} className="bg-black/30 px-2 py-1.5 sm:px-2.5 sm:py-2 border border-white/10">
                      <p className="text-[9px] uppercase text-white/60">{lbl}</p>
                      <p className="text-[10px] sm:text-[11px] font-bold text-white truncate mt-0.5">{val}</p>
                    </div>
                  ))}
                  <div className="col-span-2 bg-black/30 px-2 py-1.5 sm:px-2.5 border border-white/10 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase text-white/60">10-Min Slot · {eventMeta?.venue || 'Google Meet'}</p>
                      <p className="text-[10px] sm:text-[11px] font-bold text-white truncate mt-0.5">
                        {pass.time_window || '07:00 PM – 07:10 PM IST'}
                      </p>
                    </div>
                    {pass.extended_slot && (
                      <span className="px-1.5 py-0.5 bg-[#3b2708] border border-[#ffd166]/60 text-[9px] text-[#ffe599] font-bold whitespace-nowrap">
                        Extra
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-[10px]" style={mono}>
                <span className="text-white/75 truncate">
                  {eventMeta?.eventDate || 'TBA · 2027'} · {eventMeta?.venue || 'Google Meet'}
                </span>
                <span style={{ color: theme.secondary }} className="font-bold whitespace-nowrap">
                  Flip &gt;
                </span>
              </div>
            </div>

            {/* BACK FACE — REAL QR CODE */}
            <div
              className="absolute inset-0 w-full rounded-xl p-4 sm:p-5 border-4 shadow-[0_18px_48px_rgba(0,0,0,0.6)] flex flex-col items-center justify-between text-center"
              style={{
                backfaceVisibility: 'hidden',
                transform: 'rotateY(180deg)',
                background: `linear-gradient(160deg, ${theme.bgBottom} 0%, ${theme.bgTop} 100%)`,
                borderColor: theme.border,
              }}
            >
              <div>
                <p className="text-[8px] sm:text-[9px] uppercase tracking-[0.2em]" style={{ color: theme.secondary }}>
                  Verification QR Pass
                </p>
                <p className="text-xs text-white mt-1" style={mono}>
                  {pass.pass_id || 'LUM-2027-0001'}
                </p>
              </div>

              <div className="p-2.5 sm:p-3 bg-[#fff9f2] border-4 shadow-[4px_4px_0_rgba(0,0,0,0.45)]" style={{ borderColor: theme.primary }}>
                {qrUrl ? (
                  <img src={qrUrl} alt="Showcase verification QR code" className="w-32 h-32 sm:w-40 sm:h-40 block" />
                ) : (
                  <div className="w-32 h-32 sm:w-40 sm:h-40 flex items-center justify-center text-xs text-black" style={mono}>
                    Loading QR...
                  </div>
                )}
              </div>

              <div className="space-y-0.5">
                <p className="text-xs font-bold text-white" style={mono}>
                  {getStageLabel(pass.day || pass.event_id)} · {pass.slot || 'Slot 01'}
                </p>
                <p className="text-[10px] sm:text-[11px] text-white/75" style={mono}>
                  Scan to open 3D pass &amp; check in.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="w-full max-w-[380px] grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="min-h-[40px] py-2 px-1.5 bg-[#f5b6cc] hover:bg-[#ffc8dc] text-[#281122] border-3 border-[#6e2a46] text-[8px] uppercase shadow-[3px_3px_0_#000] whitespace-nowrap"
          >
            {downloading ? '...' : 'Save PNG'}
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[40px] py-2 px-1.5 bg-[#231932] hover:bg-[#312346] text-[#ffe8f1] border-3 border-[#7a5d8e] text-[8px] uppercase shadow-[3px_3px_0_#000] whitespace-nowrap"
          >
            Share
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="min-h-[40px] py-2 px-1.5 bg-[#1c2335] hover:bg-[#28324b] text-[#ffd166] border-3 border-[#6e5621] text-[8px] uppercase shadow-[3px_3px_0_#000] whitespace-nowrap"
          >
            {flipped ? 'Front' : 'QR Code'}
          </button>
        </div>

        {shareNote && (
          <p className="text-xs font-bold text-[#a7f3c6]" style={mono}>
            {shareNote}
          </p>
        )}

        <div className="w-full max-w-[380px] flex flex-wrap items-center justify-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => downloadSlotCalendarIcs(pass, eventMeta)}
            className="min-h-[38px] px-3 py-2 bg-[#1c2335] hover:bg-[#28324b] text-[#ffd166] border-2 border-[#6e5621] text-[8px] uppercase"
          >
            Calendar
          </button>
          <button
            type="button"
            onClick={onFinishEnding}
            className="min-h-[38px] px-3.5 py-2 bg-[#ffd166] hover:bg-[#ffe094] text-[#281802] border-3 border-[#7a5310] text-[8px] uppercase shadow-[3px_3px_0_#000]"
          >
            Done
          </button>
          <button
            type="button"
            onClick={onRegisterAnother}
            className="min-h-[38px] px-3 py-2 bg-[#123824] hover:bg-[#194e32] text-[#a7f3c6] border-2 border-[#45c97a] text-[8px] uppercase"
          >
            New Entry
          </button>
          <button
            type="button"
            onClick={onCloseToExplore}
            className="min-h-[38px] px-3 py-2 bg-[#1c1a29] hover:bg-[#2b2740] text-white/90 border-2 border-white/30 text-[8px] uppercase"
          >
            Explore
          </button>
        </div>
      </div>
    </div>
  )
}

export default ShowcasePass3D
