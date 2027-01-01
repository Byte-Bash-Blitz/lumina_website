/**
 * Lightweight lazy-loaded voice controller for Project Showcase.
 * Audio files are mono 44.1 kHz 64 kbps MP3 (~53 KB total):
 * - /audio/exlo-welcome.mp3 (3.52s)
 * - /audio/exlo-thanks.mp3  (2.88s)
 */
const VOICE_URLS = {
  welcome: '/audio/exlo-welcome.mp3',
  thanks: '/audio/exlo-thanks.mp3',
}

export class VoicePlayer {
  constructor({ onPlayingChange } = {}) {
    this.onPlayingChange = onPlayingChange
    this.cache = new Map()
    this.current = null
    this.currentKey = null
  }

  _getAudio(key) {
    let audio = this.cache.get(key)
    if (!audio) {
      audio = new Audio(VOICE_URLS[key])
      audio.preload = 'auto'
      audio.preservesPitch = true
      audio.volume = 0.95
      this.cache.set(key, audio)
    }
    return audio
  }

  /** Optional lightweight background warm-up after the user enters the world. */
  preload(key) {
    if (!VOICE_URLS[key]) return
    try {
      this._getAudio(key)
    } catch {}
  }

  stop() {
    if (!this.current) return
    try {
      this.current.pause()
      this.current.currentTime = 0
      this.current.onended = null
      this.current.onerror = null
    } catch {}
    this.current = null
    this.currentKey = null
    this.onPlayingChange?.(null)
  }

  play(key, { onEnded } = {}) {
    if (!VOICE_URLS[key]) return false
    this.stop()
    let audio
    try {
      audio = this._getAudio(key)
      audio.currentTime = 0
      audio.playbackRate = 1.0
    } catch {
      onEnded?.()
      return false
    }

    this.current = audio
    this.currentKey = key
    this.onPlayingChange?.(key)

    const finish = () => {
      if (this.current !== audio) return
      audio.onended = null
      audio.onerror = null
      this.current = null
      this.currentKey = null
      this.onPlayingChange?.(null)
      onEnded?.()
    }

    audio.onended = finish
    audio.onerror = finish

    const p = audio.play()
    if (p && typeof p.catch === 'function') {
      p.catch(() => finish())
    }
    return true
  }

  dispose() {
    this.stop()
    this.cache.clear()
  }
}
