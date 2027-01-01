/**
 * Zero-dependency Web Audio API procedural soundscape:
 * - Soft cherry-grove breeze
 * - Occasional peaceful pentatonic chime notes
 * - Material-aware footsteps (grass, stone, wood, water)
 * - Cute Lumina Cat chirp on greeting/pet
 * All safely gated behind user interaction and mute toggle.
 */
export class AmbientAudio {
  constructor() {
    this.ctx = null
    this.masterGain = null
    this.muted = false
    this.ducked = false
    this.started = false
    this.chimeTimer = null
  }

  start() {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {})
      }
      return
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return

    try {
      this.ctx = new AudioCtx()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = this.muted ? 0 : 0.32
      this.masterGain.connect(this.ctx.destination)

      this._startBreeze()
      this._scheduleChimes()
      this.started = true
    } catch {
      this.ctx = null
    }
  }

  setMuted(muted) {
    this.muted = muted
    this._syncGain()
  }

  /** Gently lower ambient breeze & chimes while voice instructions play. */
  setDucked(ducked) {
    this.ducked = Boolean(ducked)
    this._syncGain()
  }

  _syncGain() {
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.ducked ? 0.06 : 0.32
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08)
    }
  }

  _startBreeze() {
    const sampleRate = this.ctx.sampleRate
    const bufferSize = sampleRate * 3
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, sampleRate)
    const data = noiseBuffer.getChannelData(0)
    let b0 = 0
    let b1 = 0
    let b2 = 0
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.997 * b0 + white * 0.029
      b1 = 0.985 * b1 + white * 0.032
      b2 = 0.95 * b2 + white * 0.048
      data[i] = (b0 + b1 + b2) * 0.25
    }

    const noise = this.ctx.createBufferSource()
    noise.buffer = noiseBuffer
    noise.loop = true

    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 340

    const breezeGain = this.ctx.createGain()
    breezeGain.gain.value = 0.22

    noise.connect(filter)
    filter.connect(breezeGain)
    breezeGain.connect(this.masterGain)
    noise.start()
  }

  _scheduleChimes() {
    // Peaceful Japanese sakura pentatonic scale (D major / Yo scale)
    const notes = [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66]
    const playOne = () => {
      if (!this.ctx || !this.masterGain) return
      if (!this.muted && this.ctx.state === 'running') {
        const freq = notes[Math.floor(Math.random() * notes.length)]
        const now = this.ctx.currentTime
        const osc = this.ctx.createOscillator()
        const gain = this.ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, now)
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2)
        osc.connect(gain)
        gain.connect(this.masterGain)
        osc.start(now)
        osc.stop(now + 2.3)
      }
      this.chimeTimer = window.setTimeout(playOne, 3800 + Math.random() * 4200)
    }
    this.chimeTimer = window.setTimeout(playOne, 1800)
  }

  playFootstep(surface = 'grass', isJumpLand = false) {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    const jitter = 0.9 + Math.random() * 0.22

    if (surface === 'stone') {
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(210 * jitter, now)
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.06)
    } else if (surface === 'wood') {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(165 * jitter, now)
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.08)
    } else if (surface === 'water') {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(420 * jitter, now)
      osc.frequency.exponentialRampToValueAtTime(620 * jitter, now + 0.07)
    } else {
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(135 * jitter, now)
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.055)
    }

    const peak = isJumpLand ? 0.2 : 0.09
    gain.gain.setValueAtTime(peak, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isJumpLand ? 0.12 : 0.075))
    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.14)
  }

  playCatChirp() {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(680, now)
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.09)
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.2)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24)
    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.26)
  }

  /** Crisp rising-pitch crystalline pickaxe hit scaled by mining progress (0..1). */
  playMineHit(progress = 0) {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const base = 340 + progress * 440
    const osc = this.ctx.createOscillator()
    const overtone = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(base, now)
    osc.frequency.exponentialRampToValueAtTime(base * 0.6, now + 0.09)
    overtone.type = 'sine'
    overtone.frequency.setValueAtTime(base * 2.1, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11)
    osc.connect(gain)
    overtone.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    overtone.start(now)
    osc.stop(now + 0.12)
    overtone.stop(now + 0.12)
  }

  /** Satisfying crystalline shatter boom when the Lumina Crystal breaks. */
  playCrystalBreak() {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const notes = [880, 1174.66, 1396.91, 1760, 2093]
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = i % 2 === 0 ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.035)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + i * 0.035 + 0.35)
      gain.gain.setValueAtTime(0.0001, now + i * 0.035)
      gain.gain.exponentialRampToValueAtTime(0.16, now + i * 0.035 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.035 + 0.52)
      osc.connect(gain)
      gain.connect(this.masterGain)
      osc.start(now + i * 0.035)
      osc.stop(now + i * 0.035 + 0.55)
    })
  }

  /** Enchanted chest / achievement unlock arpeggio. */
  playAchievement() {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const chord = [523.25, 659.25, 783.99, 1046.5]
    chord.forEach((freq, idx) => {
      const t = now + idx * 0.08
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65)
      osc.connect(gain)
      gain.connect(this.masterGain)
      osc.start(t)
      osc.stop(t + 0.68)
    })
  }

  dispose() {
    if (this.chimeTimer) {
      clearTimeout(this.chimeTimer)
      this.chimeTimer = null
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {})
      this.ctx = null
    }
    this.started = false
  }
}
