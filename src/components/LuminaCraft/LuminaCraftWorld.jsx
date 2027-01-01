import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LuminaCraftEngine } from './LuminaCraftEngine'
import RegistrationBook from './RegistrationBook'
import CraftingAnimation from './CraftingAnimation'
import ShowcasePass3D from './ShowcasePass3D'
import PassLookupModal from './PassLookupModal'
import {
  clearDraft,
  fetchShowcaseStats,
  loadLastPass,
  subscribeShowcaseStats,
} from './showcaseService'
import { SHOWCASE_CONFIG, normalizeDayLabel } from './showcaseConfig'
import { VoicePlayer } from './voicePlayer'

/** Crisp camera symbol icon for switching between 3rd-person and 1st-person view. */
const CameraSwitchIcon = ({ firstPerson }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="square"
    strokeLinejoin="miter"
    aria-hidden="true"
    style={{ width: 15, height: 15, display: 'block' }}
  >
    <path d="M3 8h4l2-3h6l2 3h4v11H3V8z" />
    <circle cx="12" cy="13.5" r="3.4" fill={firstPerson ? '#f7b2d1' : 'none'} />
    {firstPerson && <circle cx="12" cy="13.5" r="1.1" fill="#141020" stroke="none" />}
  </svg>
)

/** Crisp pixel-art pickaxe SVG icon for the round translucent Mine fire button. */
const PixelPickaxeIcon = ({ active }) => (
  <svg
    viewBox="0 0 16 16"
    aria-hidden="true"
    style={{
      width: 34,
      height: 34,
      imageRendering: 'pixelated',
      transform: active ? 'rotate(-34deg) scale(1.06)' : 'rotate(-6deg)',
      transition: 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
      filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.55))',
    }}
  >
    {/* Handle */}
    <rect x="3" y="12" width="2" height="2" fill="#6b4423" />
    <rect x="4" y="11" width="2" height="2" fill="#8d5d34" />
    <rect x="5" y="10" width="2" height="2" fill="#6b4423" />
    <rect x="6" y="9" width="2" height="2" fill="#8d5d34" />
    <rect x="7" y="8" width="2" height="2" fill="#6b4423" />
    <rect x="8" y="7" width="2" height="2" fill="#8d5d34" />
    <rect x="9" y="6" width="2" height="2" fill="#e5a93c" />
    {/* Crystal pickaxe head */}
    <rect x="5" y="2" width="5" height="2" fill="#f7b2d1" />
    <rect x="9" y="3" width="3" height="2" fill="#f48fb1" />
    <rect x="11" y="4" width="2" height="3" fill="#fff0f6" />
    <rect x="12" y="6" width="2" height="3" fill="#ec4899" />
    <rect x="3" y="3" width="3" height="2" fill="#fff0f6" />
    <rect x="10" y="2" width="2" height="2" fill="#ffd6e7" />
  </svg>
)

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    )
  } catch {
    return false
  }
}

function getViewportFlags() {
  if (typeof window === 'undefined') {
    return { isMobileTouch: false, isPortrait: false }
  }
  const w = window.innerWidth
  const h = window.innerHeight
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  const shortestSide = Math.min(w, h)
  const isMobileTouch = (coarse || uaMobile) && shortestSide <= 620
  return { isMobileTouch, isPortrait: h > w }
}

async function tryEnterFullscreenLandscape() {
  const el = document.documentElement
  let lockOk = false
  try {
    if (!document.fullscreenElement && el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' })
    }
  } catch {}
  try {
    if (window.screen?.orientation?.lock) {
      await window.screen.orientation.lock('landscape')
      lockOk = true
    }
  } catch {
    lockOk = false
  }
  return { lockOk }
}

function releaseFullscreenLandscape() {
  try { window.screen?.orientation?.unlock?.() } catch {}
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {})
    }
  } catch {}
}

const VirtualJoystick = ({ onChange }) => {
  const padRef = useRef(null)
  const activeIdRef = useRef(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  const updateFromPointer = (clientX, clientY) => {
    const rect = padRef.current?.getBoundingClientRect()
    if (!rect) return
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const maxR = rect.width * 0.36
    let dx = clientX - cx
    let dy = clientY - cy
    const d = Math.hypot(dx, dy)
    if (d > maxR) {
      dx = (dx / d) * maxR
      dy = (dy / d) * maxR
    }
    setKnob({ x: dx, y: dy })
    onChange(dx / maxR, -dy / maxR)
  }

  const reset = () => {
    activeIdRef.current = null
    setKnob({ x: 0, y: 0 })
    onChange(0, 0)
  }

  return (
    <div
      ref={padRef}
      role="application"
      aria-label="Movement joystick"
      style={{ touchAction: 'none', userSelect: 'none' }}
      onPointerDown={(e) => {
        activeIdRef.current = e.pointerId
        e.currentTarget.setPointerCapture?.(e.pointerId)
        updateFromPointer(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => {
        if (activeIdRef.current !== e.pointerId) return
        updateFromPointer(e.clientX, e.clientY)
      }}
      onPointerUp={reset}
      onPointerCancel={reset}
      className="relative w-24 h-24 rounded-full bg-black/45 border-2 border-white/40 sm:backdrop-blur-sm flex items-center justify-center"
    >
      <div
        className="w-10 h-10 rounded-full bg-[#f5c2d4]/90 border-2 border-white shadow-[0_2px_8px_rgba(0,0,0,0.45)] transition-transform duration-75"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  )
}

const LuminaCraftWorld = () => {
  const mountRef = useRef(null)
  const engineRef = useRef(null)

  const [webglSupported] = useState(() => hasWebGL())
  const [viewport, setViewport] = useState(() => getViewportFlags())
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement))
  const [rotateHint, setRotateHint] = useState('')

  const [started, setStarted] = useState(false)
  const [phase, setPhase] = useState('landing') // landing | explore | chest | book | crafting | pass | ending
  const [firstPerson, setFirstPerson] = useState(false)
  const [muted, setMuted] = useState(false)
  const [quality, setQuality] = useState('high')
  const [hasMoved, setHasMoved] = useState(false)
  const [catHud, setCatHud] = useState({ visible: false, message: '', x: 0, y: 0 })
  const [distCrystal, setDistCrystal] = useState(19)
  const [nearCrystal, setNearCrystal] = useState(false)
  const [underwater, setUnderwater] = useState(false)
  const [mineProgress, setMineProgress] = useState(0)
  const [isSwinging, setIsSwinging] = useState(false)
  const [blockBroken, setBlockBroken] = useState(false)
  const [achievement, setAchievement] = useState(null)
  const [activePass, setActivePass] = useState(() => loadLastPass())
  const [freshSessionKey, setFreshSessionKey] = useState(0)
  const [showLookup, setShowLookup] = useState(false)
  const [engineError, setEngineError] = useState('')
  const [welcomePrompt, setWelcomePrompt] = useState('idle') // idle | open | closed
  const [voicePlaying, setVoicePlaying] = useState(null) // null | 'welcome' | 'thanks'
  const voiceRef = useRef(null)
  const mutedRef = useRef(false)
  const welcomeShownRef = useRef(false)
  const welcomeAutoCloseRef = useRef(null)
  const justRegisteredRef = useRef(false)
  const thanksPlayedIdsRef = useRef(new Set())
  const frameSnapRef = useRef({
    dist: 19,
    near: false,
    uw: false,
    mp: 0,
    swing: false,
    broken: false,
    catVis: false,
    catMsg: '',
    catX: 0,
    catY: 0,
  })
  const [stats, setStats] = useState({
    total: 0,
    day1: 0,
    day2: 0,
    clans: {},
    registrationOpen: true,
    isDemo: true,
    eventDate: SHOWCASE_CONFIG.dateDisplay,
    eventTime: SHOWCASE_CONFIG.timeDisplay,
    venue: SHOWCASE_CONFIG.venueDisplay,
  })
  const [statsError, setStatsError] = useState('')

  const mono = { fontFamily: '"Courier New", ui-monospace, monospace' }

  const showAchievement = useCallback((title, subtitle) => {
    setAchievement({ title, subtitle })
    window.setTimeout(() => {
      setAchievement((curr) => (curr?.title === title ? null : curr))
    }, 3600)
  }, [])

  const refreshStats = useCallback(async () => {
    try {
      const next = await fetchShowcaseStats()
      setStats(next)
      setStatsError('')
      engineRef.current?.setMonumentCount(next.total)
    } catch (err) {
      setStatsError(err?.message || 'Unable to sync monument stats.')
    }
  }, [])

  const handleLiveSlotSync = useCallback(({ bookedSlots: nextBooked, registrationOpen: nextOpen }) => {
    if (!nextBooked) return
    const d1 = Array.isArray(nextBooked[SHOWCASE_CONFIG.day1Label])
      ? nextBooked[SHOWCASE_CONFIG.day1Label].length
      : 0
    const d2 = Array.isArray(nextBooked[SHOWCASE_CONFIG.day2Label])
      ? nextBooked[SHOWCASE_CONFIG.day2Label].length
      : 0
    const nextTotal = d1 + d2
    setStats((prev) => {
      const openChanged =
        typeof nextOpen === 'boolean' && prev.registrationOpen !== nextOpen
      const totalChanged = prev.total !== nextTotal
      if (totalChanged) {
        engineRef.current?.setMonumentCount(nextTotal)
      }
      if (!totalChanged && !openChanged && prev.day1 === d1 && prev.day2 === d2 && prev.bookedSlots === nextBooked) {
        return prev
      }
      return {
        ...prev,
        total: nextTotal,
        day1: d1,
        day2: d2,
        bookedSlots: nextBooked,
        ...(typeof nextOpen === 'boolean' ? { registrationOpen: nextOpen } : {}),
      }
    })
  }, [])

  useEffect(() => {
    refreshStats()
    const unsub = subscribeShowcaseStats(refreshStats)
    return unsub
  }, [refreshStats])

  useEffect(() => {
    const syncViewport = () => {
      const next = getViewportFlags()
      setViewport(next)
      if (!(next.isMobileTouch && next.isPortrait)) {
        setRotateHint('')
      }
    }
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement))

    syncViewport()
    window.addEventListener('resize', syncViewport)
    window.addEventListener('orientationchange', syncViewport)
    window.screen?.orientation?.addEventListener?.('change', syncViewport)
    document.addEventListener('fullscreenchange', syncFs)

    return () => {
      window.removeEventListener('resize', syncViewport)
      window.removeEventListener('orientationchange', syncViewport)
      window.screen?.orientation?.removeEventListener?.('change', syncViewport)
      document.removeEventListener('fullscreenchange', syncFs)
    }
  }, [])

  useEffect(() => {
    if (!webglSupported || !mountRef.current) return undefined

    let engine = null
    try {
      engine = new LuminaCraftEngine(mountRef.current, {
        initialMonumentCount: stats.total,
        onReady: ({ quality: q }) => setQuality(q),
        onStateChange: (patch) => {
          if (patch.started !== undefined) setStarted(patch.started)
          if (patch.phase !== undefined) setPhase(patch.phase)
          if (patch.firstPerson !== undefined) setFirstPerson(patch.firstPerson)
          if (patch.quality !== undefined) setQuality(patch.quality)
          if (patch.hasMoved !== undefined) setHasMoved(patch.hasMoved)
        },
        onCrystalBroken: () => {
          showAchievement('The Beginning of a Creator', 'Treasure chest unlocked!')
        },
        onFrameInfo: ({
          catHud: c,
          distanceToCrystal: d,
          nearCrystal: near,
          underwater: uw,
          mineProgress: mp,
          isMining: swinging,
          blockBroken: broken,
        }) => {
          // Gate React updates so idle frames trigger ZERO unnecessary re-renders!
          const s = frameSnapRef.current
          if (d !== s.dist) { s.dist = d; setDistCrystal(d) }
          if (near !== s.near) { s.near = near; setNearCrystal(near) }
          if (Boolean(uw) !== s.uw) { s.uw = Boolean(uw); setUnderwater(Boolean(uw)) }
          if (Math.abs(mp - s.mp) > 0.008 || (mp === 0 && s.mp !== 0) || (mp === 1 && s.mp !== 1)) {
            s.mp = mp
            setMineProgress(mp)
          }
          if (Boolean(swinging) !== s.swing) { s.swing = Boolean(swinging); setIsSwinging(Boolean(swinging)) }
          if (broken !== s.broken) { s.broken = broken; setBlockBroken(broken) }
          const cx = Math.round(c.x)
          const cy = Math.round(c.y)
          if (
            c.visible !== s.catVis ||
            c.message !== s.catMsg ||
            (c.visible && (Math.abs(cx - s.catX) > 2 || Math.abs(cy - s.catY) > 2))
          ) {
            s.catVis = c.visible
            s.catMsg = c.message
            s.catX = cx
            s.catY = cy
            setCatHud({ visible: c.visible, message: c.message, x: cx, y: cy })
          }
        },
      })
      engineRef.current = engine
      window.__LUMINA_CRAFT_ENGINE__ = engine
    } catch (err) {
      setEngineError(err?.message || 'Unable to start 3D world.')
    }

    return () => {
      if (window.__LUMINA_CRAFT_ENGINE__ === engine) delete window.__LUMINA_CRAFT_ENGINE__
      engine?.dispose()
      engineRef.current = null
      releaseFullscreenLandscape()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglSupported])

  const handleRequestRotateFullscreen = async () => {
    const { lockOk } = await tryEnterFullscreenLandscape()
    const after = getViewportFlags()
    if (!lockOk && after.isPortrait) {
      setRotateHint('Turn off auto-rotate lock and tilt your phone sideways.')
      window.setTimeout(() => setRotateHint(''), 4000)
    }
  }

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    const vp = new VoicePlayer({
      onPlayingChange: (key) => {
        setVoicePlaying(key)
        engineRef.current?.setVoiceDucked(Boolean(key))
      },
    })
    voiceRef.current = vp
    return () => {
      if (welcomeAutoCloseRef.current) clearTimeout(welcomeAutoCloseRef.current)
      vp.dispose()
      voiceRef.current = null
    }
  }, [])

  // Show the compact side alert once after entering & taking one step!
  useEffect(() => {
    if (started && hasMoved && phase === 'explore' && !welcomeShownRef.current) {
      welcomeShownRef.current = true
      setWelcomePrompt('open')
      voiceRef.current?.preload('welcome')
    }
  }, [started, hasMoved, phase])

  const handleCloseWelcomePrompt = useCallback(() => {
    if (welcomeAutoCloseRef.current) {
      clearTimeout(welcomeAutoCloseRef.current)
      welcomeAutoCloseRef.current = null
    }
    if (voiceRef.current?.currentKey === 'welcome') {
      voiceRef.current.stop()
    }
    setWelcomePrompt('closed')
  }, [])

  const handlePlayWelcomeVoice = useCallback(() => {
    if (welcomeAutoCloseRef.current) {
      clearTimeout(welcomeAutoCloseRef.current)
      welcomeAutoCloseRef.current = null
    }
    if (voiceRef.current?.currentKey === 'welcome') {
      voiceRef.current.stop()
      return
    }
    voiceRef.current?.play('welcome', {
      onEnded: () => {
        welcomeAutoCloseRef.current = window.setTimeout(() => {
          setWelcomePrompt('closed')
        }, 400)
      },
    })
  }, [])

  const handleEnter = () => {
    if (viewport.isMobileTouch && !viewport.isPortrait) {
      tryEnterFullscreenLandscape().catch(() => {})
    }
    voiceRef.current?.preload('welcome')
    engineRef.current?.startExploring()
  }

  const handleRegistrationSuccess = (pass) => {
    justRegisteredRef.current = true
    setWelcomePrompt('closed')
    voiceRef.current?.preload('thanks')
    setActivePass(pass)
    setPhase('crafting')
    engineRef.current?.setPhase('crafting')
    refreshStats()
  }

  const handleCraftingComplete = useCallback(() => {
    showAchievement('Official Exhibitor!', 'Your Lumina Showcase Pass is forged.')
    setPhase('pass')
    engineRef.current?.setPhase('pass')
  }, [showAchievement])

  const formatBookedSlotLine = (pass) => {
    if (!pass) return ''
    const dayLbl = normalizeDayLabel(pass.day || pass.event_id)
    const parts = [dayLbl, pass.slot, pass.time_window].filter(Boolean)
    return parts.join(' · ')
  }

  const handleFinishEnding = () => {
    const passKey = activePass?.pass_id || activePass?.id || ''
    // Play thanks voice ONE time only when celebrating right after a fresh registration!
    if (
      justRegisteredRef.current &&
      (!passKey || !thanksPlayedIdsRef.current.has(passKey))
    ) {
      justRegisteredRef.current = false
      if (passKey) thanksPlayedIdsRef.current.add(passKey)
      if (!mutedRef.current) {
        voiceRef.current?.play('thanks')
      }
    }
    const slotLine = formatBookedSlotLine(activePass)
    setPhase('ending')
    engineRef.current?.setPhase('ending', slotLine)
  }

  const handleCloseToExplore = () => {
    setPhase('explore')
    engineRef.current?.setPhase('explore')
  }

  /** Allow registering again in the exact same browser window without refreshing! */
  const handleRegisterAnother = (openBookDirectly = false) => {
    clearDraft()
    justRegisteredRef.current = false
    voiceRef.current?.stop()
    setActivePass(null)
    setBlockBroken(false)
    setMineProgress(0)
    setIsSwinging(false)
    frameSnapRef.current.broken = false
    frameSnapRef.current.mp = 0
    frameSnapRef.current.swing = false
    setFreshSessionKey((k) => k + 1)
    if (engineRef.current) {
      engineRef.current.resetForNewRegistration(openBookDirectly)
    } else {
      setPhase(openBookDirectly ? 'book' : 'explore')
    }
  }

  // Fallback for unsupported WebGL devices (still opens full enchanted registration book!)
  if (!webglSupported || engineError) {
    return (
      <main
        className="min-h-screen w-full relative flex items-center justify-center p-6 text-white"
        style={{
          backgroundImage:
            "linear-gradient(rgba(16,12,24,0.68), rgba(16,12,24,0.88)), url('/bg6.webp')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {phase === 'book' ? (
          <RegistrationBook
            registrationOpen={stats.registrationOpen}
            isDemo={stats.isDemo}
            initialBookedSlots={stats.bookedSlots}
            totalRegistered={stats.total}
            freshSessionKey={freshSessionKey}
            onLiveSync={handleLiveSlotSync}
            onClose={() => setPhase('landing')}
            onOpenLookup={() => setShowLookup(true)}
            onSuccess={handleRegistrationSuccess}
          />
        ) : phase === 'crafting' ? (
          <CraftingAnimation onComplete={handleCraftingComplete} />
        ) : phase === 'pass' && activePass ? (
          <ShowcasePass3D
            pass={activePass}
            eventMeta={stats}
            onFinishEnding={() => setPhase('landing')}
            onCloseToExplore={() => setPhase('landing')}
          />
        ) : (
          <div className="max-w-lg w-full bg-[#121625]/90 border-4 border-[#f59ab9] p-6 sm:p-8 text-center shadow-[6px_6px_0_#000]">
            <img
              src="/lumina.webp"
              alt="Lumina Cat"
              className="w-24 h-24 mx-auto object-contain mb-4"
              style={{ mixBlendMode: 'lighten' }}
            />
            <p className="text-[10px] tracking-[0.25em] uppercase text-[#f59ab9] mb-2">
              Byte Bash Blitz · Hosted by Lumina
            </p>
            <h1 className="text-xl sm:text-2xl text-white mb-4 minecraft-shadow">
              Project Showcase
            </h1>
            <p className="text-xs sm:text-sm text-[#e5e7eb] leading-relaxed mb-6" style={mono}>
              3D mode is unavailable on this device. Open the registration book below.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => setPhase('book')}
                className="px-5 py-3 bg-[#f59ab9] text-[#22101d] text-[10px] uppercase border-3 border-[#7a2848] shadow-[4px_4px_0_#000]"
              >
                Register Now
              </button>
              <Link
                to="/"
                className="px-5 py-3 bg-[#1e2638] text-white text-[10px] uppercase border-3 border-[#475569] shadow-[4px_4px_0_#000]"
              >
                Back Home
              </Link>
            </div>
          </div>
        )}
        {showLookup && (
          <PassLookupModal
            onClose={() => setShowLookup(false)}
            onFoundPass={(pass) => {
              setShowLookup(false)
              setActivePass(pass)
              setPhase('pass')
            }}
          />
        )}
      </main>
    )
  }

  return (
    <div
      className="fixed inset-0 w-full h-full overflow-hidden select-none bg-[#e8b8bd]"
      style={{ WebkitTouchCallout: 'none' }}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Realistic translucent blue underwater layer when camera dives below pond surface */}
      {started && phase === 'explore' && underwater && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-200"
          style={{
            background:
              'linear-gradient(180deg, rgba(84,185,224,0.34) 0%, rgba(25,112,158,0.46) 48%, rgba(12,68,104,0.62) 100%)',
            boxShadow: 'inset 0 0 80px rgba(8, 52, 82, 0.55)',
          }}
        />
      )}

      {/* Achievement Toast */}
      {achievement && (
        <div className="pointer-events-none fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 bg-[#1a1328]/95 border-3 border-[#ffd166] shadow-[4px_4px_0_rgba(0,0,0,0.75)] flex items-center gap-2.5 max-w-[92vw]">
          <img
            src="/lumina.webp"
            alt=""
            className="w-7 h-7 object-contain shrink-0"
            style={{ mixBlendMode: 'lighten' }}
          />
          <div>
            <p className="text-[8px] uppercase tracking-[0.18em] text-[#ffd166]">
              Achievement Unlocked!
            </p>
            <p className="text-[10px] sm:text-xs font-bold text-white mt-0.5" style={mono}>
              {achievement.title}
            </p>
          </div>
        </div>
      )}

      {/* Main HUD */}
      <>
          <div
            className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2"
            style={{
              paddingTop: 'max(0.65rem, env(safe-area-inset-top))',
              paddingLeft: 'max(0.65rem, env(safe-area-inset-left))',
              paddingRight: 'max(0.65rem, env(safe-area-inset-right))',
            }}
          >
            <div className="pointer-events-auto flex flex-col sm:flex-row items-start sm:items-center gap-1.5 sm:gap-2 shrink-0">
              <Link
                to="/"
                className="px-2 sm:px-2.5 py-1.5 sm:py-2 bg-[#141020]/80 hover:bg-[#141020]/95 text-white border-2 border-white/25 sm:backdrop-blur-sm text-[7px] sm:text-[9px] uppercase shadow-[2px_2px_0_rgba(0,0,0,0.45)] whitespace-nowrap"
              >
                Home
              </Link>

              {started && phase === 'explore' && (
                <div className="inline-flex w-fit max-w-full overflow-hidden items-center gap-1.5 px-2.5 py-1 sm:py-1.5 bg-[#141020]/80 border-2 border-[#f59ab9]/70 sm:backdrop-blur-sm shadow-[2px_2px_0_rgba(0,0,0,0.4)]">
                  <img
                    src="/lumina.webp"
                    alt=""
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 object-contain shrink-0"
                    style={{ mixBlendMode: 'lighten' }}
                  />
                  <span className="text-[10px] sm:text-[11px] font-bold text-[#ffe5ee] whitespace-nowrap leading-none" style={mono}>
                    {blockBroken ? 'Chest!' : nearCrystal ? 'Mine!' : `${distCrystal}m`}
                  </span>
                </div>
              )}

              <Link
                to="/showcase/monument"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#141020]/80 hover:bg-[#141020]/95 border-2 border-[#ffd166]/60 text-[10px] font-bold text-[#ffe7a3] sm:backdrop-blur-sm shadow-[2px_2px_0_rgba(0,0,0,0.4)]"
                style={mono}
              >
                {stats.total} Registered
              </Link>
            </div>

            <div className="pointer-events-auto flex flex-wrap justify-end items-center gap-1 sm:gap-2">
              {started && phase === 'explore' && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePOV()}
                  aria-label={firstPerson ? 'Switch to third-person view' : 'Switch to first-person view'}
                  title={firstPerson ? 'Switch to third-person view' : 'Switch to first-person view'}
                  className="px-2 sm:px-2.5 py-1.5 sm:py-2 bg-[#141020]/80 hover:bg-[#141020]/95 text-white border-2 border-white/25 sm:backdrop-blur-sm shadow-[2px_2px_0_rgba(0,0,0,0.45)] flex items-center justify-center"
                >
                  <CameraSwitchIcon firstPerson={firstPerson} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowLookup(true)}
                className="px-2 sm:px-2.5 py-1.5 sm:py-2 bg-[#141020]/80 hover:bg-[#141020]/95 text-[#cfe5ff] border-2 border-white/25 sm:backdrop-blur-sm text-[7px] sm:text-[8px] uppercase shadow-[2px_2px_0_rgba(0,0,0,0.45)] whitespace-nowrap"
              >
                <span className="sm:hidden">Pass</span>
                <span className="hidden sm:inline">My Pass</span>
              </button>

              {viewport.isMobileTouch && (
                <button
                  type="button"
                  onClick={
                    viewport.isPortrait
                      ? handleRequestRotateFullscreen
                      : () => {
                          if (document.fullscreenElement) releaseFullscreenLandscape()
                          else tryEnterFullscreenLandscape().catch(() => {})
                        }
                  }
                  className="px-2 py-1.5 bg-[#141020]/80 hover:bg-[#141020]/95 text-[#ffe5b5] border-2 border-white/25 sm:backdrop-blur-sm text-[7px] uppercase shadow-[2px_2px_0_rgba(0,0,0,0.45)] whitespace-nowrap"
                >
                  {viewport.isPortrait ? 'LANDSCAPE' : isFullscreen ? 'EXIT' : 'FULL'}
                </button>
              )}

              {!viewport.isMobileTouch && (
                <button
                  type="button"
                  onClick={() => {
                    const order = ['low', 'medium', 'high']
                    const next = order[(order.indexOf(quality) + 1) % order.length]
                    engineRef.current?.setQuality(next)
                  }}
                  className="px-2.5 py-2 bg-[#141020]/80 hover:bg-[#141020]/95 text-[#ffe5b5] border-2 border-white/25 sm:backdrop-blur-sm text-[8px] uppercase shadow-[2px_2px_0_rgba(0,0,0,0.45)]"
                >
                  {quality.toUpperCase()}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const next = !muted
                  setMuted(next)
                  mutedRef.current = next
                  if (next) voiceRef.current?.stop()
                  engineRef.current?.setMuted(next)
                }}
                className="px-2 sm:px-2.5 py-1.5 sm:py-2 bg-[#141020]/80 hover:bg-[#141020]/95 text-white border-2 border-white/25 sm:backdrop-blur-sm text-[7px] sm:text-[9px] uppercase shadow-[2px_2px_0_rgba(0,0,0,0.45)] whitespace-nowrap"
              >
                {muted ? 'OFF' : 'SFX'}
              </button>
            </div>
          </div>

          {rotateHint && (
            <div className="pointer-events-none fixed top-14 right-3 z-30 max-w-[240px] px-2.5 py-1.5 bg-[#1a1328]/90 border border-[#ffd166]/60 text-[#ffe6a3] text-[10px] font-bold" style={mono}>
              {rotateHint}
            </div>
          )}

          {statsError && (
            <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 bg-[#3b1218]/90 border border-[#ef4444] text-[#fecaca] text-[11px] font-bold" style={mono}>
              {statsError}
            </div>
          )}

          {/* Compact non-blocking side alert: Ex Lo's Instructions (once after first step!) */}
          {started && phase === 'explore' && welcomePrompt === 'open' && (
            <aside
              role="region"
              aria-label="Ex Lo's Instructions"
              className="fixed z-30 shadow-[4px_4px_0_rgba(0,0,0,0.65)]"
              style={{
                left: 'max(0.65rem, env(safe-area-inset-left))',
                top: viewport.isMobileTouch && viewport.isPortrait ? 92 : 64,
                width: viewport.isMobileTouch ? 236 : 258,
                backgroundColor: 'rgba(22, 16, 34, 0.94)',
                borderWidth: 2,
                borderStyle: 'solid',
                borderColor: '#f5a9c4',
                padding: '10px 10px 10px 11px',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src="/lumina.webp"
                    alt=""
                    aria-hidden="true"
                    className="w-5 h-5 object-contain shrink-0"
                    style={{ mixBlendMode: 'lighten' }}
                  />
                  <p className="text-[11px] font-bold text-[#ffeef5] leading-tight" style={mono}>
                    Ex Lo&apos;s Instructions
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseWelcomePrompt}
                  aria-label="Close instructions"
                  className="shrink-0 w-5 h-5 flex items-center justify-center text-[11px] font-bold text-[#ffd8e7] hover:text-white"
                  style={{
                    ...mono,
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.22)',
                    lineHeight: 1,
                  }}
                >
                  X
                </button>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePlayWelcomeVoice}
                  className="flex-1 py-1.5 px-2.5 text-[9px] uppercase font-bold active:translate-y-0.5"
                  style={{
                    backgroundColor: voicePlaying === 'welcome' ? '#ffd166' : '#f5b6cc',
                    color: '#281122',
                    border: '2px solid #6e2a46',
                    borderTopColor: voicePlaying === 'welcome' ? '#fff3c4' : '#fff0f6',
                    borderLeftColor: voicePlaying === 'welcome' ? '#fff3c4' : '#fff0f6',
                  }}
                >
                  {voicePlaying === 'welcome' ? 'Stop' : 'Hear'}
                </button>
                <button
                  type="button"
                  onClick={handleCloseWelcomePrompt}
                  className="py-1.5 px-3 text-[9px] uppercase font-bold text-[#e5dce8] active:translate-y-0.5"
                  style={{
                    backgroundColor: '#251c35',
                    border: '2px solid rgba(255,255,255,0.28)',
                  }}
                >
                  Skip
                </button>
              </div>
            </aside>
          )}

          {/* First-person crosshair */}
          {started && firstPerson && phase === 'explore' && (
            <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-3 h-3 opacity-85" aria-hidden="true">
              <span className="absolute left-1/2 top-0 -translate-x-1/2 w-[2px] h-full bg-white shadow" />
              <span className="absolute top-1/2 left-0 -translate-y-1/2 h-[2px] w-full bg-white shadow" />
            </div>
          )}

          {/* Lumina Cat dynamic speech bubble (clamped inside screen edges!) */}
          {started && (phase === 'explore' || phase === 'ending') && catHud.visible && catHud.message && (
            <div
              className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-full max-w-[78vw]"
              style={{
                left: `clamp(110px, ${Math.round(catHud.x)}px, calc(100vw - 110px))`,
                top: `clamp(88px, ${Math.round(catHud.y)}px, ${phase === 'ending' ? 'calc(100dvh - 190px)' : 'calc(100dvh - 110px)'})`,
              }}
            >
              <div className="bg-[#fff8ee]/95 text-[#2b1f29] border-2 border-[#5b384c] px-2.5 py-1.5 shadow-[3px_3px_0_rgba(0,0,0,0.45)] text-center">
                <span className="text-[10px] sm:text-xs font-bold leading-snug" style={mono}>
                  {catHud.message}
                </span>
              </div>
              <div className="w-2.5 h-2.5 bg-[#fff8ee] border-r-2 border-b-2 border-[#5b384c] rotate-45 mx-auto -mt-1.5" />
            </div>
          )}

          {/* Floating Round Translucent Pickaxe Mine Button (fire-button style; disappears after breaking!) */}
          {started && phase === 'explore' && nearCrystal && !blockBroken && (() => {
            const radius = 33
            const circ = 2 * Math.PI * radius
            const dashOffset = circ * (1 - Math.max(0, Math.min(1, mineProgress)))
            const posStyle = viewport.isMobileTouch
              ? viewport.isPortrait
                ? { bottom: 148, right: 'max(1rem, env(safe-area-inset-right))' }
                : { bottom: 96, right: 'max(1.25rem, env(safe-area-inset-right))' }
              : { bottom: 32, right: 32 }

            return (
              <button
                type="button"
                aria-label="Mine crystal block"
                onPointerDown={(e) => {
                  e.preventDefault()
                  engineRef.current?.setMiningHeld(true)
                }}
                onPointerUp={() => engineRef.current?.setMiningHeld(false)}
                onPointerLeave={() => engineRef.current?.setMiningHeld(false)}
                onPointerCancel={() => engineRef.current?.setMiningHeld(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    engineRef.current?.triggerMineSwing()
                  }
                }}
                className="fixed z-20 flex items-center justify-center rounded-full active:scale-95 transition-transform"
                style={{
                  ...posStyle,
                  width: viewport.isMobileTouch ? 72 : 80,
                  height: viewport.isMobileTouch ? 72 : 80,
                  touchAction: 'none',
                  userSelect: 'none',
                  background: isSwinging
                    ? 'radial-gradient(circle, rgba(247,178,205,0.48) 0%, rgba(28,14,28,0.52) 100%)'
                    : 'radial-gradient(circle, rgba(255,235,244,0.22) 0%, rgba(18,12,24,0.44) 100%)',
                  border: '2px solid rgba(255,220,234,0.68)',
                  boxShadow: isSwinging
                    ? '0 0 18px rgba(247,178,205,0.65), inset 0 0 12px rgba(255,240,246,0.25)'
                    : '0 4px 16px rgba(0,0,0,0.45), inset 0 0 10px rgba(255,255,255,0.12)',
                }}
              >
                <svg
                  viewBox="0 0 76 76"
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  style={{ transform: 'rotate(-90deg)' }}
                >
                  <circle
                    cx="38"
                    cy="38"
                    r={radius}
                    fill="none"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="38"
                    cy="38"
                    r={radius}
                    fill="none"
                    stroke={mineProgress >= 0.75 ? '#ffd166' : '#f7b2d1'}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                    style={{ transition: 'stroke-dashoffset 120ms linear' }}
                  />
                </svg>
                <PixelPickaxeIcon active={isSwinging} />
              </button>
            )
          })()}

          {/* Open Chest button after crystal breaks */}
          {started && phase === 'explore' && blockBroken && nearCrystal && (
            <div className="fixed bottom-36 sm:bottom-8 left-1/2 -translate-x-1/2 z-20">
              <button
                type="button"
                onClick={() => {
                  refreshStats()
                  setPhase('book')
                  engineRef.current?.setPhase('book')
                }}
                className="px-5 py-3 bg-[#ffd166] hover:bg-[#ffe094] text-[#281802] border-4 border-[#7a5310] text-[9px] sm:text-[10px] uppercase shadow-[4px_4px_0_rgba(0,0,0,0.6)]"
              >
                Open Chest
              </button>
            </div>
          )}

          {/* Landing overlay */}
          {phase === 'landing' && (
            <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between py-14 sm:py-16 px-4">
              <div className="text-center mt-2">
                <p className="text-[8px] sm:text-[10px] tracking-[0.28em] uppercase text-[#fff5dc] drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
                  Byte Bash Blitz · Lumina
                </p>
                <h1 className="mt-2.5 text-lg sm:text-4xl lg:text-5xl leading-snug text-white drop-shadow-[0_4px_0_rgba(46,24,42,0.9)]">
                  Project Showcase
                </h1>
              </div>

              <div className="pointer-events-auto flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleEnter}
                  className="px-6 sm:px-8 py-3.5 bg-[#f7c0d3] hover:bg-[#ffd2e1] text-[#281122] text-[10px] sm:text-xs uppercase border-4 border-[#6e2a46] border-t-[#fff0f6] border-l-[#fff0f6] shadow-[5px_5px_0_rgba(0,0,0,0.75)] active:translate-y-0.5 transition-all"
                >
                  Register Now
                </button>
                <p className="text-[10px] sm:text-[11px] font-bold text-white/95 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]" style={mono}>
                  {stats.total} Registered
                </p>
              </div>
            </div>
          )}

          {/* Minimal desktop hint (fades as soon as player moves!) */}
          {started && phase === 'explore' && !viewport.isMobileTouch && !hasMoved && !nearCrystal && (
            <div className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 bg-[#141020]/60 border border-white/20">
              <p className="text-[10px] font-bold text-[#fff3e8] whitespace-nowrap" style={mono}>
                WASD Move · Space Jump · E Mine
              </p>
            </div>
          )}

          {/* Mobile Touch Controls */}
          {started && phase === 'explore' && viewport.isMobileTouch && (
            <>
              <div className="fixed bottom-4 z-20" style={{ left: 'max(1rem, env(safe-area-inset-left))' }}>
                <VirtualJoystick onChange={(x, y) => engineRef.current?.setJoystick(x, y)} />
              </div>
              <div
                className={`fixed bottom-4 z-20 flex gap-2.5 items-end ${
                  viewport.isPortrait ? 'flex-col' : 'flex-row'
                }`}
                style={{ right: 'max(1rem, env(safe-area-inset-right))' }}
              >
                <button
                  type="button"
                  onClick={() => engineRef.current?.followCat()}
                  style={{ touchAction: 'manipulation' }}
                  className="px-3.5 py-2.5 rounded-full bg-[#1a1328]/80 border-2 border-[#f7c0d3]/85 text-[#ffe6f0] text-[8px] uppercase sm:backdrop-blur-sm shadow-[2px_2px_0_rgba(0,0,0,0.45)] whitespace-nowrap active:scale-95"
                >
                  Cat
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    engineRef.current?.jump()
                  }}
                  style={{ touchAction: 'manipulation' }}
                  className="w-16 h-16 rounded-full bg-[#f7c0d3]/90 border-3 border-white text-[#281122] text-[9px] uppercase font-bold shadow-[0_3px_10px_rgba(0,0,0,0.45)] active:scale-95 transition-transform"
                >
                  Jump
                </button>
              </div>
            </>
          )}

          {/* Phase 4: Clean Modern 3-Page Registration Form */}
          {phase === 'book' && (
            <RegistrationBook
              registrationOpen={stats.registrationOpen}
              isDemo={stats.isDemo}
              initialBookedSlots={stats.bookedSlots}
              totalRegistered={stats.total}
              freshSessionKey={freshSessionKey}
              onLiveSync={handleLiveSlotSync}
              onClose={handleCloseToExplore}
              onOpenLookup={() => setShowLookup(true)}
              onSuccess={handleRegistrationSuccess}
            />
          )}

          {/* Phase 5: Crafting Table Animation */}
          {phase === 'crafting' && <CraftingAnimation onComplete={handleCraftingComplete} />}

          {/* Phase 5: Collectible 3D Flip QR Showcase Pass */}
          {phase === 'pass' && activePass && (
            <ShowcasePass3D
              pass={activePass}
              eventMeta={stats}
              onFinishEnding={handleFinishEnding}
              onCloseToExplore={handleCloseToExplore}
              onRegisterAnother={() => handleRegisterAnother(false)}
            />
          )}

          {/* Phase 6: Calm Lumina Cat Ending Pullback (shows exact booked slot date & time!) */}
          {phase === 'ending' && (
            <div className="pointer-events-none fixed inset-x-0 bottom-5 sm:bottom-8 z-30 flex justify-center px-4">
              <div
                className="pointer-events-auto max-w-md w-full border-4 border-[#f5a9c4] p-4 text-center shadow-[5px_5px_0_rgba(0,0,0,0.75)] sm:backdrop-blur-sm"
                style={{ backgroundColor: 'rgba(22, 16, 34, 0.94)' }}
              >
                <p className="text-[11px] sm:text-xs font-bold text-[#ffeef5] leading-relaxed" style={mono}>
                  {activePass
                    ? `See you on ${normalizeDayLabel(activePass.day || activePass.event_id)}!`
                    : 'Your creation is registered!'}
                </p>
                {activePass && (
                  <p className="text-[11px] sm:text-xs font-bold text-[#ffd166] mt-1.5" style={mono}>
                    {[activePass.slot, activePass.time_window].filter(Boolean).join(' · ')}
                  </p>
                )}
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRegisterAnother(false)}
                    className="px-3.5 py-2 bg-[#45c97a] text-[#051b0e] border-2 border-[#164e2e] text-[8px] uppercase shadow-[2px_2px_0_#000]"
                  >
                    Register Another
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPhase('pass')
                      engineRef.current?.setPhase('pass')
                    }}
                    className="px-3.5 py-2 bg-[#231932] text-[#ffd166] border-2 border-[#ffd166]/60 text-[8px] uppercase shadow-[2px_2px_0_#000]"
                  >
                    My Pass
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseToExplore}
                    className="px-3.5 py-2 bg-[#1c1a29] text-white border-2 border-white/30 text-[8px] uppercase"
                  >
                    Explore
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Retrieve previously generated pass */}
          {showLookup && (
            <PassLookupModal
              onClose={() => setShowLookup(false)}
              onFoundPass={(pass) => {
                setShowLookup(false)
                justRegisteredRef.current = false
                setActivePass(pass)
                setPhase('pass')
                engineRef.current?.setPhase('pass')
              }}
            />
          )}
      </>
    </div>
  )
}

export default LuminaCraftWorld
