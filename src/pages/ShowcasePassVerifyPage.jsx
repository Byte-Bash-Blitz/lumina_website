import React, { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getClanTheme, normalizeDayLabel } from '../components/LuminaCraft/showcaseConfig'
import { verifyPublicPass } from '../components/LuminaCraft/showcaseService'
import { renderPassToBlob } from '../components/LuminaCraft/passCanvas'
import { MinecraftPassCard } from '../components/LuminaCraft/ShowcasePass3D'

const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }

/** Public QR pass view — NO organizer controls shown to participants. */
const ShowcasePassVerifyPage = () => {
  const { passId } = useParams()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('t') || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pass, setPass] = useState(null)
  const [eventMeta, setEventMeta] = useState(null)
  const [note, setNote] = useState('')
  const [downloading, setDownloading] = useState(false)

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
        if (alive) setError(err?.message || 'Unable to load this pass.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => { alive = false }
  }, [passId, token])

  const handleSave = async () => {
    if (!pass) return
    setDownloading(true)
    setNote('')
    try {
      const blob = await renderPassToBlob({ ...pass, qr_token: token }, eventMeta || {})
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
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({
          title: pass?.project_title || 'Project Showcase Pass',
          text: `${pass?.name || ''} · ${normalizeDayLabel(pass?.day || pass?.event_id)} ${pass?.slot || ''}`,
          url,
        })
        return
      }
      await navigator.clipboard.writeText(url)
      setNote('Copied!')
    } catch {
      setNote('')
    }
  }

  if (loading) {
    return (
      <main className="min-h-[100dvh] bg-[#120d1c] text-white flex items-center justify-center p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[#f5b6cc]" style={mono}>
          Loading...
        </p>
      </main>
    )
  }

  if (error || !pass) {
    return (
      <main className="min-h-[100dvh] bg-[#120d1c] text-white flex items-center justify-center p-6">
        <div
          className="max-w-md w-full p-6 text-center space-y-4"
          style={{
            backgroundColor: '#1b1429',
            border: '4px solid #ef4444',
            boxShadow: '6px 6px 0 #000',
          }}
        >
          <h1 className="text-sm uppercase text-[#fecaca]">Pass Not Found</h1>
          <p className="text-xs text-[#e5dce8] leading-relaxed" style={mono}>
            {error || 'This pass link is invalid.'}
          </p>
          <Link
            to="/showcase"
            className="inline-block px-4 py-2.5 text-[9px] uppercase font-bold"
            style={{
              backgroundColor: '#f5b6cc',
              color: '#281122',
              border: '3px solid #6e2a46',
            }}
          >
            Open Showcase
          </Link>
        </div>
      </main>
    )
  }

  const theme = getClanTheme(pass.clan)

  return (
    <main
      className="min-h-[100dvh] w-full text-white px-4 py-7 sm:p-8 flex flex-col items-center justify-center"
      style={{
        background: `radial-gradient(circle at 20% 10%, ${theme.primary}2b 0%, transparent 45%), linear-gradient(180deg, #130c1f 0%, #090610 100%)`,
      }}
    >
      <div className="w-full max-w-[384px] flex flex-col items-center gap-4">
        <MinecraftPassCard
          pass={pass}
          eventMeta={eventMeta}
          qrTokenOverride={token}
        />

        {(pass.description || pass.project_link || eventMeta?.meet_link) && (
          <div
            className="w-full p-3.5 space-y-2.5 text-xs"
            style={{
              ...mono,
              backgroundColor: 'rgba(20, 14, 30, 0.9)',
              border: '3px solid rgba(255,255,255,0.16)',
            }}
          >
            {pass.description && (
              <p className="text-[#f1eaf4] leading-relaxed">{pass.description}</p>
            )}
            {(pass.project_link || eventMeta?.meet_link) && (
              <div className="flex flex-wrap gap-2">
                {pass.project_link && (
                  <a
                    href={pass.project_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 text-[10px] font-bold uppercase"
                    style={{
                      backgroundColor: '#231a35',
                      border: '2px solid rgba(255,255,255,0.28)',
                      color: '#cfe5ff',
                    }}
                  >
                    Demo / Repo
                  </a>
                )}
                {eventMeta?.meet_link && (
                  <a
                    href={eventMeta.meet_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 text-[10px] font-bold uppercase"
                    style={{
                      backgroundColor: '#123824',
                      border: '2px solid #45c97a',
                      color: '#a7f3c6',
                    }}
                  >
                    Google Meet
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* User actions only: Share & Save */}
        <div className="w-full grid grid-cols-2 gap-2.5">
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
    </main>
  )
}

export default ShowcasePassVerifyPage
