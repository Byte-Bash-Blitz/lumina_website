import React, { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { getClanTheme, normalizeDayLabel } from './showcaseConfig'
import { buildQrPayload } from './showcaseService'
import { renderPassToBlob } from './passCanvas'

const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }

const CornerStuds = ({ color }) => (
  <>
    {[
      { top: 6, left: 6 },
      { top: 6, right: 6 },
      { bottom: 6, left: 6 },
      { bottom: 6, right: 6 },
    ].map((pos, idx) => (
      <span
        key={idx}
        aria-hidden="true"
        style={{
          position: 'absolute',
          width: 7,
          height: 7,
          backgroundColor: color,
          border: '1px solid #09060d',
          pointerEvents: 'none',
          zIndex: 3,
          ...pos,
        }}
      />
    ))}
  </>
)

const VoxelSlot = ({ label, value, full = false, extra = null }) => (
  <div
    className={full ? 'col-span-2' : ''}
    style={{
      backgroundColor: 'rgba(10, 7, 16, 0.56)',
      border: '2px solid rgba(0, 0, 0, 0.72)',
      borderRightColor: 'rgba(255, 255, 255, 0.14)',
      borderBottomColor: 'rgba(255, 255, 255, 0.14)',
      boxShadow: 'inset 2px 2px 0 rgba(0, 0, 0, 0.45)',
      padding: '7px 9px',
      minWidth: 0,
    }}
  >
    <p
      className="uppercase font-bold leading-none"
      style={{ ...mono, fontSize: 9, color: 'rgba(255, 255, 255, 0.58)' }}
    >
      {label}
    </p>
    <div className="flex items-center justify-between gap-2 mt-1 min-w-0">
      <p
        className="font-bold text-white truncate leading-snug"
        style={{ ...mono, fontSize: 11 }}
      >
        {value}
      </p>
      {extra}
    </div>
  </div>
)

export const MinecraftPassCard = ({ pass, eventMeta, qrTokenOverride, statusText }) => {
  const [flipped, setFlipped] = useState(false)
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 })
  const [qrUrl, setQrUrl] = useState('')

  const theme = getClanTheme(pass.clan)
  const dayLabel = normalizeDayLabel(pass.day || pass.event_id)
  const effectiveQrToken = qrTokenOverride ?? pass.qr_token ?? ''

  useEffect(() => {
    let alive = true
    QRCode.toDataURL(buildQrPayload({ ...pass, qr_token: effectiveQrToken }), {
      width: 240,
      margin: 1,
      color: { dark: '#120d1b', light: '#fff9f2' },
    })
      .then((url) => {
        if (alive) setQrUrl(url)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [pass, effectiveQrToken])

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width - 0.5
    const py = (e.clientY - rect.top) / rect.height - 0.5
    setTilt({ rx: -py * 12, ry: px * 14 })
  }

  const cardSurface = {
    backfaceVisibility: 'hidden',
    backgroundColor: theme.bgBottom,
    backgroundImage: `
      linear-gradient(155deg, ${theme.bgTop} 0%, ${theme.bgBottom} 62%, #09060f 100%),
      repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0, rgba(255,255,255,0.03) 2px, transparent 2px, transparent 24px),
      repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0, rgba(255,255,255,0.03) 2px, transparent 2px, transparent 24px)
    `,
    borderWidth: 4,
    borderStyle: 'solid',
    borderTopColor: theme.primary,
    borderLeftColor: theme.primary,
    borderRightColor: '#0b0812',
    borderBottomColor: '#0b0812',
    boxShadow: `0 0 0 3px #09060d, 0 0 0 5px ${theme.border}, 8px 10px 0 rgba(0, 0, 0, 0.72)`,
    overflow: 'hidden',
  }

  const isAttended = Boolean(pass.checked_in)
  const badgeLabel = statusText || (isAttended ? 'Attended' : 'Registered')

  return (
    <div
      className="w-full max-w-[384px] cursor-pointer"
      style={{ perspective: '1100px' }}
      onMouseMove={handleMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      onClick={() => setFlipped((f) => !f)}
      role="button"
      tabIndex={0}
      aria-label={flipped ? 'Show pass front' : 'Flip pass to QR code'}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          setFlipped((f) => !f)
        }
      }}
    >
      <div
        className="relative w-full transition-transform duration-500"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry + (flipped ? 180 : 0)}deg)`,
          minHeight: 382,
        }}
      >
        {/* FRONT FACE */}
        <div
          className="relative w-full p-4 flex flex-col justify-between"
          style={{ ...cardSurface, minHeight: 382 }}
        >
          <CornerStuds color={theme.secondary} />

          {/* Subtle pixel block grid + transparent Lumina watermark */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              pointerEvents: 'none',
            }}
          />
          <img
            src="/lumina.webp"
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              width: 230,
              height: 230,
              right: -24,
              bottom: 18,
              objectFit: 'contain',
              opacity: 0.13,
              mixBlendMode: 'screen',
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          />
          <img
            src="/logo.webp"
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              width: 240,
              left: '50%',
              top: '52%',
              transform: 'translate(-50%, -50%) rotate(-12deg)',
              objectFit: 'contain',
              opacity: 0.08,
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          />

          <div className="relative" style={{ zIndex: 2 }}>
            {/* Top Minecraft Plaque Header */}
            <div
              className="flex items-center justify-between gap-2 pb-3"
              style={{ borderBottom: `2px solid rgba(255,255,255,0.14)` }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1 shrink-0" style={{ backgroundColor: 'rgba(0,0,0,0.45)', border: `2px solid ${theme.secondary}` }}>
                  <img
                    src="/byte-bash-blitz.png"
                    alt="Byte Bash Blitz"
                    className="object-contain block"
                    style={{ width: 32, height: 32 }}
                  />
                </div>
                <div className="min-w-0">
                  <p
                    className="uppercase tracking-[0.18em] leading-none truncate"
                    style={{ fontSize: 7, color: theme.accentText }}
                  >
                    Byte Bash Blitz
                  </p>
                  <p
                    className="text-white uppercase leading-tight mt-1 truncate"
                    style={{ fontSize: 10, textShadow: '2px 2px 0 rgba(0,0,0,0.85)' }}
                  >
                    Project Showcase
                  </p>
                </div>
              </div>

              <span
                className="px-2 py-1 font-bold uppercase whitespace-nowrap shrink-0"
                style={{
                  ...mono,
                  fontSize: 9,
                  backgroundColor: isAttended ? '#0e3320' : 'rgba(14, 48, 30, 0.9)',
                  border: '2px solid #4ade80',
                  color: '#bbf7d0',
                }}
              >
                {badgeLabel}
              </span>
            </div>

            {/* Project Title */}
            <div className="mt-3.5 mb-3">
              <h3
                className="text-white uppercase leading-relaxed break-words"
                style={{ fontSize: 14, textShadow: '2px 2px 0 rgba(0,0,0,0.9)' }}
              >
                {pass.project_title}
              </h3>
            </div>

            {/* Minecraft Inventory Slot Cells */}
            <div className="grid grid-cols-2 gap-1.5">
              <VoxelSlot label="Name" value={pass.name || '—'} />
              <VoxelSlot label="Clan" value={pass.clan || '—'} />
              <VoxelSlot label="Pass ID" value={pass.pass_id || 'LUM-2027-0001'} />
              <VoxelSlot label="Date & Slot" value={`${dayLabel} · ${pass.slot || 'Slot 01'}`} />
              {pass.tech_stack && <VoxelSlot label="Tech Stack" value={pass.tech_stack} full />}
              <VoxelSlot
                label="Time"
                value={pass.time_window || '07:10 PM – 07:20 PM IST'}
                full
                extra={
                  pass.extended_slot ? (
                    <span
                      className="px-1.5 py-0.5 uppercase font-bold whitespace-nowrap"
                      style={{
                        ...mono,
                        fontSize: 8,
                        backgroundColor: '#452c07',
                        border: '1px solid #ffd166',
                        color: '#fde68a',
                      }}
                    >
                      Extra
                    </span>
                  ) : null
                }
              />
            </div>
          </div>

          {/* Bottom Strip */}
          <div
            className="relative mt-3 pt-2.5 flex items-center justify-between gap-2"
            style={{ zIndex: 2, borderTop: '2px solid rgba(255,255,255,0.14)' }}
          >
            <img
              src="/logo.webp"
              alt="Lumina"
              style={{ height: 15, objectFit: 'contain', opacity: 0.85 }}
            />
            <span
              className="font-bold uppercase whitespace-nowrap"
              style={{ ...mono, fontSize: 10, color: theme.secondary }}
            >
              Tap for QR &gt;
            </span>
          </div>
        </div>

        {/* BACK FACE — ENCHANTED QR MAP */}
        <div
          className="absolute inset-0 w-full p-5 flex flex-col items-center justify-between text-center"
          style={{ ...cardSurface, transform: 'rotateY(180deg)' }}
        >
          <CornerStuds color={theme.secondary} />
          <img
            src="/logo.webp"
            alt=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              width: 240,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%) rotate(-12deg)',
              opacity: 0.08,
              pointerEvents: 'none',
            }}
          />

          <img
            src="/byte-bash-blitz.png"
            alt="Byte Bash Blitz"
            style={{ width: 42, height: 42, objectFit: 'contain', position: 'relative', zIndex: 2 }}
          />
          <div className="relative" style={{ zIndex: 2 }}>
            <p
              className="uppercase tracking-[0.2em] leading-none"
              style={{ fontSize: 8, color: theme.secondary }}
            >
              Byte Bash Blitz
            </p>
            <p className="font-bold text-white mt-1.5" style={{ ...mono, fontSize: 13 }}>
              {pass.pass_id || 'LUM-2027-0001'}
            </p>
          </div>

          <div
            className="relative p-2.5"
            style={{
              zIndex: 2,
              backgroundColor: '#fffaf2',
              border: `4px solid ${theme.primary}`,
              boxShadow: '0 0 0 3px #09060d, 6px 6px 0 rgba(0,0,0,0.6)',
            }}
          >
            {qrUrl ? (
              <img
                src={qrUrl}
                alt="Showcase pass QR code"
                style={{ width: 152, height: 152, display: 'block', imageRendering: 'pixelated' }}
              />
            ) : (
              <div
                className="flex items-center justify-center text-xs text-black"
                style={{ ...mono, width: 152, height: 152 }}
              >
                Loading...
              </div>
            )}
          </div>

          <div className="relative flex flex-col items-center gap-1" style={{ zIndex: 2 }}>
            <p className="font-bold text-white" style={{ ...mono, fontSize: 12 }}>
              {dayLabel} · {pass.slot || 'Slot 01'}
            </p>
            <p
              className="font-bold uppercase"
              style={{ ...mono, fontSize: 10, color: theme.accentText }}
            >
              Tap to flip &lt;
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

const ShowcasePass3D = ({ pass, eventMeta, onFinishEnding }) => {
  const [downloading, setDownloading] = useState(false)
  const [note, setNote] = useState('')

  const handleSave = async () => {
    setDownloading(true)
    setNote('')
    try {
      const blob = await renderPassToBlob(pass, eventMeta)
      if (!blob) throw new Error('export')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${pass.pass_id || 'lumina-pass'}.png`
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      setNote('Saved!')
    } catch {
      setNote('Could not save.')
    } finally {
      setDownloading(false)
    }
  }

  const handleShare = async () => {
    setNote('')
    const dayLabel = normalizeDayLabel(pass.day || pass.event_id)
    const text = `Project Showcase — ${pass.project_title} (${pass.pass_id}) · ${dayLabel}, ${pass.slot} (${pass.time_window})`
    try {
      const blob = await renderPassToBlob(pass, eventMeta)
      const file = blob ? new File([blob], `${pass.pass_id || 'lumina-pass'}.png`, { type: 'image/png' }) : null
      if (navigator.share && file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: 'Project Showcase Pass', text, files: [file] })
        return
      }
      if (navigator.share) {
        await navigator.share({ title: 'Project Showcase Pass', text, url: window.location.href })
        return
      }
      await navigator.clipboard.writeText(`${text}\n${window.location.href}`)
      setNote('Copied!')
    } catch {
      setNote('')
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto p-4 sm:p-6 flex items-start sm:items-center justify-center"
      style={{ backgroundColor: 'rgba(11, 7, 18, 0.82)', backdropFilter: 'blur(4px)' }}
    >
      <div className="w-full max-w-md flex flex-col items-center gap-4 py-2 sm:py-0 my-auto">
        {pass.isDemo && (
          <p className="text-[10px] font-bold text-[#fde68a]" style={mono}>
            Local preview pass
          </p>
        )}

        <MinecraftPassCard pass={pass} eventMeta={eventMeta} />

        {/* Strictly the 3 clean actions: Celebrate · Share · Save */}
        <div className="w-full max-w-[384px] grid grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onFinishEnding}
            className="min-h-[42px] py-2.5 px-2 uppercase text-[9px] font-bold active:translate-y-0.5"
            style={{
              backgroundColor: '#ffd166',
              color: '#2b1603',
              borderWidth: 3,
              borderStyle: 'solid',
              borderTopColor: '#fff1b8',
              borderLeftColor: '#fff1b8',
              borderRightColor: '#7a5310',
              borderBottomColor: '#7a5310',
              boxShadow: '3px 3px 0 #000',
            }}
          >
            Celebrate
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[42px] py-2.5 px-2 uppercase text-[9px] font-bold active:translate-y-0.5"
            style={{
              backgroundColor: '#2a1d3d',
              color: '#f5e8ff',
              borderWidth: 3,
              borderStyle: 'solid',
              borderTopColor: '#8d6cb8',
              borderLeftColor: '#8d6cb8',
              borderRightColor: '#120a1d',
              borderBottomColor: '#120a1d',
              boxShadow: '3px 3px 0 #000',
            }}
          >
            Share
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleSave}
            className="min-h-[42px] py-2.5 px-2 uppercase text-[9px] font-bold active:translate-y-0.5"
            style={{
              backgroundColor: '#f5b6cc',
              color: '#281122',
              borderWidth: 3,
              borderStyle: 'solid',
              borderTopColor: '#fff0f6',
              borderLeftColor: '#fff0f6',
              borderRightColor: '#6e2a46',
              borderBottomColor: '#6e2a46',
              boxShadow: '3px 3px 0 #000',
              opacity: downloading ? 0.65 : 1,
            }}
          >
            {downloading ? '...' : 'Save'}
          </button>
        </div>

        {note && (
          <p className="text-xs font-bold text-[#a7f3c6]" style={mono}>
            {note}
          </p>
        )}
      </div>
    </div>
  )
}

export default ShowcasePass3D
