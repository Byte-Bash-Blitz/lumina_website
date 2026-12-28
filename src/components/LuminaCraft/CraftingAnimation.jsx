import React, { useEffect, useState } from 'react'

const CraftingAnimation = ({ onComplete }) => {
  const [step, setStep] = useState(0) // 0=empty, 1=player, 2=project, 3=crystal, 4=forged!

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setStep(1), 420),
      window.setTimeout(() => setStep(2), 920),
      window.setTimeout(() => setStep(3), 1420),
      window.setTimeout(() => setStep(4), 2050),
      window.setTimeout(() => onComplete?.(), 2950),
    ]
    return () => timers.forEach(clearTimeout)
  }, [onComplete])

  const slots = Array.from({ length: 9 }, (_, idx) => {
    if (idx === 1 && step >= 1) return { label: 'Player', color: '#8fd3fe', glyph: 'BK' }
    if (idx === 4 && step >= 2) return { label: 'Build', color: '#f7b2d1', glyph: 'PR' }
    if (idx === 7 && step >= 3) return { label: 'Crystal', color: '#d8b4fe', glyph: 'CR' }
    return null
  })

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#140d1d]/55 backdrop-blur-[2px]">
      <div className="w-full max-w-md bg-[#2a1c17]/95 border-4 border-[#9a6b43] border-t-[#d4a373] border-l-[#d4a373] p-5 sm:p-6 shadow-[8px_8px_0_rgba(0,0,0,0.7)] text-center text-white">
        <p className="text-[9px] uppercase tracking-[0.22em] text-[#ffd89b]">
          Crafting Table
        </p>
        <h2 className="text-sm sm:text-base mt-2 text-white minecraft-shadow">
          {step < 4 ? 'Forging Your Pass...' : 'Pass Crafted!'}
        </h2>

        <div className="mt-5 flex items-center justify-center gap-4">
          {/* 3x3 Crafting Grid */}
          <div className="grid grid-cols-3 gap-1.5 p-2 bg-[#160e0b] border-3 border-[#5c3c24]">
            {slots.map((item, idx) => (
              <div
                key={idx}
                className="w-11 h-11 sm:w-12 sm:h-12 bg-[#3d2a21] border-2 border-[#21150f] flex items-center justify-center relative transition-transform duration-300"
                style={item ? { transform: 'scale(1.06)', boxShadow: `0 0 12px ${item.color}66` } : undefined}
              >
                {item && (
                  <div
                    className="w-8 h-8 flex items-center justify-center text-[8px] font-bold text-[#140b18] border-2 border-white/80"
                    style={{ backgroundColor: item.color }}
                  >
                    {item.glyph}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Pixel arrow */}
          <div className="text-[#ffd89b] text-lg" aria-hidden="true">
            =&gt;
          </div>

          {/* Result slot */}
          <div
            className="w-16 h-16 bg-[#160e0b] border-3 flex items-center justify-center transition-all duration-300"
            style={{
              borderColor: step >= 4 ? '#ffd166' : '#5c3c24',
              boxShadow: step >= 4 ? '0 0 24px rgba(255, 209, 102, 0.7)' : 'none',
              transform: step >= 4 ? 'scale(1.12)' : 'scale(1)',
            }}
          >
            {step >= 4 ? (
              <img
                src="/lumina.webp"
                alt="Showcase Pass Ready"
                className="w-12 h-12 object-contain"
                style={{ mixBlendMode: 'lighten' }}
              />
            ) : (
              <span className="text-[10px] text-white/30">?</span>
            )}
          </div>
        </div>

        <p
          className="mt-4 text-xs font-bold text-[#f5d5e1]"
          style={{ fontFamily: '"Courier New", monospace' }}
        >
          {step === 0 && 'Preparing Lumina crafting bench...'}
          {step === 1 && 'Added Player Scroll'}
          {step === 2 && 'Added Project Blueprint'}
          {step === 3 && 'Infusing Lumina Crystal...'}
          {step >= 4 && 'Achievement Unlocked — Official Exhibitor!'}
        </p>
      </div>
    </div>
  )
}

export default CraftingAnimation
