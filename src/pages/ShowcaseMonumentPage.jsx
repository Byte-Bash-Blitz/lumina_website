import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LuminaCraftEngine } from '../components/LuminaCraft/LuminaCraftEngine'
import {
  fetchShowcaseStats,
  subscribeShowcaseStats,
} from '../components/LuminaCraft/showcaseService'
import { CLAN_LIST, getClanTheme } from '../components/LuminaCraft/showcaseConfig'

/** Fullscreen Auditorium Projector View for the growing Lumina Community Monument. */
const ShowcaseMonumentPage = () => {
  const mountRef = useRef(null)
  const engineRef = useRef(null)
  const [stats, setStats] = useState({
    total: 0,
    day1: 0,
    day2: 0,
    clans: { Lumina: 0, Aura7f: 0, Belmonts: 0, 'Shadastria Adepti': 0 },
    isDemo: true,
  })
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const next = await fetchShowcaseStats()
        if (!active) return
        setStats(next)
        setError('')
        engineRef.current?.setMonumentCount(next.total)
      } catch (err) {
        if (active) setError(err?.message || 'Unable to sync monument.')
      }
    }
    load()
    const unsub = subscribeShowcaseStats(load)
    return () => {
      active = false
      unsub()
    }
  }, [])

  useEffect(() => {
    if (!mountRef.current) return undefined
    const eng = new LuminaCraftEngine(mountRef.current, {
      mode: 'monument',
      initialMonumentCount: stats.total,
    })
    engineRef.current = eng
    window.__LUMINA_MONUMENT_ENGINE__ = eng
    return () => {
      if (window.__LUMINA_MONUMENT_ENGINE__ === eng) delete window.__LUMINA_MONUMENT_ENGINE__
      eng.dispose()
      engineRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }
  const stageLabel =
    stats.total >= 40
      ? 'Kingdom Complete & Growing'
      : stats.total >= 30
      ? 'Lumina Crest Awakened'
      : stats.total >= 20
      ? 'Sanctuary Arch Formed'
      : stats.total >= 10
      ? 'Crystal Pillars Risen'
      : 'Foundation Laid'

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#191124]">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top projector banner */}
      <div className="pointer-events-none fixed inset-x-0 top-0 p-5 sm:p-8 flex items-start justify-between gap-4 z-20">
        <div className="bg-[#150e20]/75 border-3 border-[#ffd166]/80 px-4 py-3 backdrop-blur-sm shadow-[4px_4px_0_rgba(0,0,0,0.55)]">
          <p className="text-[9px] uppercase tracking-[0.25em] text-[#f5b6cc]">
            Byte Bash Blitz · Lumina Kingdom
          </p>
          <h1 className="text-xl sm:text-3xl text-white mt-1.5 minecraft-shadow">
            {stats.total} {stats.total === 1 ? 'Creator' : 'Creators'} Joined
          </h1>
          <p className="text-xs sm:text-sm font-bold text-[#ffe5a0] mt-1" style={mono}>
            {stageLabel} · Jan 9: {stats.day1} · Jan 10: {stats.day2}
          </p>
        </div>

        <Link
          to="/showcase"
          className="pointer-events-auto px-3.5 py-2 bg-[#f5b6cc]/90 hover:bg-[#ffc6dc] text-[#281122] border-2 border-[#6e2a46] text-[9px] uppercase shadow-[3px_3px_0_#000]"
        >
          Back to World
        </Link>
      </div>

      {/* Bottom clan breakdown strip */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 p-5 sm:p-8 flex flex-wrap items-end justify-between gap-4 z-20">
        <div className="flex flex-wrap gap-2.5">
          {CLAN_LIST.map((clan) => {
            const theme = getClanTheme(clan)
            return (
              <div
                key={clan}
                className="px-3.5 py-2 bg-[#140e1f]/80 border-2 backdrop-blur-sm shadow-[3px_3px_0_rgba(0,0,0,0.5)]"
                style={{ borderColor: theme.border }}
              >
                <p className="text-[8px] uppercase" style={{ color: theme.accentText }}>
                  {clan === 'Shadastria Adepti' ? 'Shadastria' : clan}
                </p>
                <p className="text-base sm:text-lg text-white mt-1">
                  {stats.clans?.[clan] ?? 0}
                </p>
              </div>
            )
          })}
        </div>

        {error && (
          <p className="text-xs font-bold text-[#fecaca] bg-[#381016]/90 border border-[#ef4444] px-3 py-2" style={mono}>
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

export default ShowcaseMonumentPage
