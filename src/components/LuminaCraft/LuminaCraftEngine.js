import * as THREE from 'three'
import { createVoxelTextureSet } from './voxelTextures'
import { buildLuminaWorld } from './buildWorld'
import { createLuminaCat, createVoxelPlayer } from './voxelCharacters'
import { AmbientAudio } from './ambientAudio'
import {
  CRYSTAL_POS,
  MONUMENT_PLAZA_CENTER,
  PLAYER_INTERACT_RANGE,
  SPAWN_POS,
  WATER_LEVEL,
  buildSolidColliders,
  getFootstepSurface,
  getWalkableSurfaceY,
  resolveWorldCollision,
} from './worldData'

const QUALITY_CONFIG = {
  low: { maxPixelRatio: 1.0, shadowSize: 0, shadows: false },
  medium: { maxPixelRatio: 1.25, shadowSize: 1024, shadows: true },
  high: { maxPixelRatio: 1.5, shadowSize: 1024, shadows: true },
}

const MINE_DURATION = 2.8 // seconds of holding to shatter the Lumina Crystal

function detectInitialQuality() {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') || window.innerWidth < 768
  const cores = navigator.hardwareConcurrency || 4
  const mem = navigator.deviceMemory || 4
  if (isMobile && (cores <= 4 || mem <= 3)) return 'low'
  if (isMobile) return 'medium'
  return 'high'
}

export class LuminaCraftEngine {
  constructor(container, callbacks = {}) {
    this.container = container
    this.callbacks = callbacks
    this.quality = detectInitialQuality()
    this.disposed = false
    this.started = false
    this.paused = false
    this.firstPerson = false
    this.muted = false
    this.hasMoved = false
    this.phase = 'landing' // landing | explore | chest | book | crafting | pass | ending | monument_view

    // Mining & treasure chest state
    this.mineProgress = 0
    this.miningHeld = false
    this.pointerMining = false
    this.keyMining = false
    this.mineHitCooldown = 0
    this.recoil = 0
    this.blockBroken = false
    this.chestOpenAmount = 0
    this.chestTimer = 0
    this.bookOpenedFromChest = false
    this.endingTimer = 0
    this.monumentCount = callbacks.initialMonumentCount || 0

    // Player physics state
    this.playerPos = new THREE.Vector3(SPAWN_POS.x, SPAWN_POS.y, SPAWN_POS.z)
    this.playerVelY = 0
    this.playerYaw = 0
    this.camYaw = 0
    this.camPitch = 0.24
    this.grounded = true
    this.stepDist = 0
    this.currentSpeed = 0

    // Input state
    this.keys = new Set()
    this.joystick = { x: 0, y: 0 }
    this.dragging = false
    this.dragMoved = false
    this.lastPointer = { x: 0, y: 0 }
    this.raycaster = new THREE.Raycaster()
    this.ndc = new THREE.Vector2()

    // Adaptive FPS monitor
    this.fpsFrames = 0
    this.fpsElapsed = 0
    this.measuredFps = 60
    this.lowFpsStreak = 0

    this.uiEmitTimer = 0
    this.isUnderwater = false
    this.sunsetFogColor = new THREE.Color('#e8b8bd')
    this.waterFogColor = new THREE.Color('#196c94')
    this.clock = new THREE.Clock()
    this.elapsed = 0
    this.rafId = null

    this.audio = new AmbientAudio()
    this.colliders = buildSolidColliders()

    this._initScene()
    this._bindEvents()
    if (callbacks.mode === 'monument') {
      this.phase = 'monument_view'
      this.started = true
    }
    this._animate()
  }

  _initScene() {
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    const qCfg = QUALITY_CONFIG[this.quality]

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.15, 220)
    this.scene.add(this.camera)

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.quality !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qCfg.maxPixelRatio))
    this.renderer.setSize(width, height)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = qCfg.shadows
    if (qCfg.shadows) this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.touchAction = 'none'
    this.container.appendChild(this.renderer.domElement)

    // Warm golden-hour natural sunlight + sky/ground bounce
    this.hemiLight = new THREE.HemisphereLight('#ffdce8', '#689350', 0.95)
    this.scene.add(this.hemiLight)

    this.sunLight = new THREE.DirectionalLight('#ffecd1', 1.65)
    this.sunLight.position.set(-22, 24, -18)
    if (qCfg.shadows) {
      this.sunLight.castShadow = true
      this.sunLight.shadow.mapSize.set(qCfg.shadowSize, qCfg.shadowSize)
      this.sunLight.shadow.camera.near = 2
      this.sunLight.shadow.camera.far = 85
      this.sunLight.shadow.camera.left = -28
      this.sunLight.shadow.camera.right = 28
      this.sunLight.shadow.camera.top = 28
      this.sunLight.shadow.camera.bottom = -28
      this.sunLight.shadow.bias = -0.0008
    }
    this.scene.add(this.sunLight)

    this.fillLight = new THREE.DirectionalLight('#c4d8ff', 0.42)
    this.fillLight.position.set(16, 12, 22)
    this.scene.add(this.fillLight)

    this.textureSet = createVoxelTextureSet()
    this.world = buildLuminaWorld(this.scene, this.textureSet.textures, this.quality)
    this.world.setMonumentCount(this.monumentCount)

    this.player = createVoxelPlayer()
    this.player.root.position.copy(this.playerPos)
    this.scene.add(this.player.root)
    this.camera.add(this.player.fpViewmodel)

    this.cat = createLuminaCat(this.scene)

    this.camera.position.set(-8.5, 8.2, 22.5)
    this.camera.lookAt(0, 4.4, -1.5)

    this.resizeObserver = new ResizeObserver(() => this._handleResize())
    this.resizeObserver.observe(this.container)

    this.callbacks.onReady?.({ quality: this.quality })
  }

  _bindEvents() {
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (this.phase === 'explore') e.preventDefault()
      }
      if (this.phase === 'book' || this.phase === 'pass') return
      this.keys.add(e.code)
      if (!this.started) return
      if (e.code === 'KeyV') this.togglePOV()
      if (e.code === 'KeyF') this.petCat()
      if (e.code === 'KeyE') this.keyMining = true
      if (e.code === 'Space' && this.grounded && this.phase === 'explore') this.jump()
    }
    this._onKeyUp = (e) => {
      this.keys.delete(e.code)
      if (e.code === 'KeyE') this.keyMining = false
    }
    this._onBlur = () => {
      this.keys.clear()
      this.dragging = false
      this.pointerMining = false
      this.keyMining = false
      this.miningHeld = false
    }

    const dom = this.renderer.domElement
    this._onPointerDown = (e) => {
      if (this.phase !== 'explore') return
      this.dragging = true
      this.dragMoved = false
      this.lastPointer.x = e.clientX
      this.lastPointer.y = e.clientY
      dom.setPointerCapture?.(e.pointerId)

      // Check if clicking directly on the Lumina Crystal while truly right beside it!
      if (!this.blockBroken && this._isNearCrystal()) {
        if (this._hitsCrystal(e.clientX, e.clientY)) {
          this.pointerMining = true
        }
      }
    }
    this._onPointerMove = (e) => {
      if (!this.dragging || this.phase !== 'explore') return
      const dx = e.clientX - this.lastPointer.x
      const dy = e.clientY - this.lastPointer.y
      if (Math.abs(dx) + Math.abs(dy) > 5) {
        this.dragMoved = true
        // Stop mining only if user deliberately drags far away to rotate camera
        if (Math.abs(dx) + Math.abs(dy) > 14) this.pointerMining = false
      }
      this.lastPointer.x = e.clientX
      this.lastPointer.y = e.clientY
      if (!this.pointerMining) {
        this.camYaw -= dx * 0.0062
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + dy * 0.0045,
          this.firstPerson ? -0.65 : 0.02,
          this.firstPerson ? 0.85 : 0.82
        )
      }
    }
    this._onPointerUp = (e) => {
      if (!this.dragMoved && this.phase === 'explore') {
        if (
          this.blockBroken &&
          this._isNearCrystal() &&
          this._hitsObject(e.clientX, e.clientY, this.world.chestGroup)
        ) {
          this.setPhase('book')
        } else {
          this._tryClickCat(e.clientX, e.clientY)
        }
      }
      this.dragging = false
      this.pointerMining = false
      dom.releasePointerCapture?.(e.pointerId)
    }

    window.addEventListener('keydown', this._onKeyDown, { passive: false })
    window.addEventListener('keyup', this._onKeyUp)
    window.addEventListener('blur', this._onBlur)
    this._onViewportResize = () => this._handleResize()
    window.visualViewport?.addEventListener?.('resize', this._onViewportResize)
    window.addEventListener('orientationchange', this._onViewportResize)
    dom.addEventListener('pointerdown', this._onPointerDown)
    dom.addEventListener('pointermove', this._onPointerMove)
    dom.addEventListener('pointerup', this._onPointerUp)
    dom.addEventListener('pointercancel', this._onPointerUp)
  }

  _isNearCrystal(maxDist = PLAYER_INTERACT_RANGE) {
    const dist = Math.hypot(CRYSTAL_POS.x - this.playerPos.x, CRYSTAL_POS.z - this.playerPos.z)
    return dist <= maxDist && this.playerPos.y >= 2.55
  }

  _hitsObject(clientX, clientY, obj) {
    if (!obj || !obj.visible) return false
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.ndc, this.camera)
    return this.raycaster.intersectObject(obj, true).length > 0
  }

  _hitsCrystal(clientX, clientY) {
    return this._hitsObject(clientX, clientY, this.world.crystalGroup)
  }

  _tryClickCat(clientX, clientY) {
    if (this._hitsObject(clientX, clientY, this.cat.root)) {
      this.petCat()
    }
  }

  _handleResize() {
    if (this.disposed) return
    const width = Math.max(1, this.container.clientWidth || window.innerWidth)
    const height = Math.max(1, this.container.clientHeight || window.innerHeight)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
  }

  startExploring() {
    this.started = true
    this.phase = 'explore'
    this.audio.start()
    this.audio.playCatChirp()
    this.camYaw = 0
    this.camPitch = 0.22
    this.callbacks.onStateChange?.({ started: true, phase: 'explore' })
  }

  setPhase(nextPhase) {
    this.phase = nextPhase
    this.recoil = 0 // ALWAYS clear any camera shake immediately on phase transitions!
    if (nextPhase !== 'explore') {
      this.keys.clear()
      this.joystick.x = 0
      this.joystick.y = 0
      this.pointerMining = false
      this.keyMining = false
      this.miningHeld = false
    }
    if (nextPhase === 'ending') {
      this.endingTimer = 0
      this.cat.celebrateOnCraftingTable()
      this.audio.playAchievement()
      this.world.spawnCrystalBurst({ x: -2.25, y: 4.5, z: -0.85 }, 10, 2.2)
    }
    if (nextPhase === 'crafting') {
      this.audio.playCrystalBreak()
      this.world.spawnCrystalBurst({ x: -2.25, y: 4.2, z: -0.85 }, 10, 2.0)
    }
    this.callbacks.onStateChange?.({ phase: nextPhase })
  }

  /** Reset crystal, chest, mining progress & cat cleanly so the user can register again without refreshing! */
  resetForNewRegistration(openBookDirectly = false) {
    this.blockBroken = false
    this.mineProgress = 0
    this.miningHeld = false
    this.pointerMining = false
    this.keyMining = false
    this.recoil = 0
    this.chestOpenAmount = 0
    this.chestTimer = 0
    this.bookOpenedFromChest = false
    this.world.setMiningVisual(0, false, 0)
    this.cat.resetForNewRun()
    this.setPhase(openBookDirectly ? 'book' : 'explore')
  }

  setMonumentCount(count) {
    const prev = this.monumentCount
    this.monumentCount = count
    this.world?.setMonumentCount(count)
    if (count > prev && this.world) {
      this.world.spawnCrystalBurst(
        { x: MONUMENT_PLAZA_CENTER.x, y: 4.2, z: MONUMENT_PLAZA_CENTER.z },
        count >= 40 ? 34 : 14,
        3.6
      )
    }
  }

  setMiningHeld(held) {
    this.miningHeld = held
    if (held) this.audio.start()
  }

  togglePOV() {
    this.firstPerson = !this.firstPerson
    this.camPitch = this.firstPerson ? 0.04 : 0.22
    this.callbacks.onStateChange?.({ firstPerson: this.firstPerson })
  }

  setMuted(muted) {
    this.muted = muted
    this.audio.setMuted(muted)
  }

  setQuality(tier) {
    if (!QUALITY_CONFIG[tier] || tier === this.quality) return
    this.quality = tier
    const cfg = QUALITY_CONFIG[tier]
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxPixelRatio))
    this.renderer.shadowMap.enabled = cfg.shadows
    this.sunLight.castShadow = cfg.shadows
    if (cfg.shadows && this.sunLight.shadow.mapSize.x !== cfg.shadowSize) {
      this.sunLight.shadow.mapSize.set(cfg.shadowSize, cfg.shadowSize)
      this.sunLight.shadow.map?.dispose()
      this.sunLight.shadow.map = null
    }
    this.callbacks.onStateChange?.({ quality: this.quality })
  }

  setJoystick(x, y) {
    this.joystick.x = x
    this.joystick.y = y
  }

  jump() {
    if (!this.grounded || this.phase !== 'explore') return
    this.playerVelY = 7.4
    this.grounded = false
    const surf = getFootstepSurface(this.playerPos.x, this.playerPos.z)
    this.world.spawnFootstepPuff(this.playerPos.x, this.playerPos.y, this.playerPos.z, surf)
    this.audio.playFootstep(surf, true)
  }

  petCat() {
    this.cat.triggerPet(this.blockBroken)
    this.audio.playCatChirp()
  }

  followCat() {
    if (this.phase !== 'explore') return
    // Player stays in full manual control — clicking Follow Cat summons the cat to guide the next step!
    this.audio.start()
    this.audio.playCatChirp()
    this.cat.guideNextStep(this.playerPos, this.blockBroken)
  }

  setPaused(paused) {
    this.paused = paused
    if (paused) {
      this.keys.clear()
      this.joystick.x = 0
      this.joystick.y = 0
      this.dragging = false
      this.pointerMining = false
      this.keyMining = false
      this.miningHeld = false
    } else {
      this.clock.getDelta()
    }
  }

  setDebugCamera(mode) {
    this._debugCameraMode = mode
  }

  getTelemetry() {
    return {
      quality: this.quality,
      fps: Math.round(this.measuredFps),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      started: this.started,
      phase: this.phase,
      firstPerson: this.firstPerson,
      mineProgress: Number(this.mineProgress.toFixed(2)),
      blockBroken: this.blockBroken,
      monumentCount: this.monumentCount,
      player: {
        x: Number(this.playerPos.x.toFixed(2)),
        y: Number(this.playerPos.y.toFixed(2)),
        z: Number(this.playerPos.z.toFixed(2)),
        yaw: Number(this.playerYaw.toFixed(2)),
        grounded: this.grounded,
      },
      cat: {
        x: Number(this.cat.root.position.x.toFixed(2)),
        y: Number(this.cat.root.position.y.toFixed(2)),
        z: Number(this.cat.root.position.z.toFixed(2)),
        state: this.cat.getState(),
      },
      distanceToCrystal: Number(
        Math.hypot(CRYSTAL_POS.x - this.playerPos.x, CRYSTAL_POS.z - this.playerPos.z).toFixed(1)
      ),
    }
  }

  _updateMining(dt) {
    // Always decay camera recoil unconditionally so shake can NEVER get stuck!
    this.recoil = this.phase === 'explore' ? this.recoil * Math.exp(-18 * dt) : 0
    if (this.recoil < 0.002) this.recoil = 0

    if (this.blockBroken) {
      // Smoothly open chest lid right after crystal breaks so player clicks/opens the book!
      this.chestOpenAmount = THREE.MathUtils.lerp(
        this.chestOpenAmount,
        1.0,
        1 - Math.exp(-4.5 * dt)
      )
      this.world.setMiningVisual(1, true, this.chestOpenAmount)
      return false
    }

    const canMine = this.phase === 'explore' && this._isNearCrystal()
    const activeMining = canMine && (this.miningHeld || this.pointerMining || this.keyMining)

    if (activeMining) {
      this.mineProgress = Math.min(1, this.mineProgress + dt / MINE_DURATION)
      const dx = CRYSTAL_POS.x - this.playerPos.x
      const dz = CRYSTAL_POS.z - this.playerPos.z
      this.playerYaw = Math.atan2(-dx, -dz)

      this.mineHitCooldown -= dt
      if (this.mineHitCooldown <= 0) {
        this.mineHitCooldown = 0.34
        this.recoil = 0.022 // subtle crisp tap bump — zero dizzy shake or lasting jitter!
        this.audio.playMineHit(this.mineProgress)
        this.world.spawnCrystalBurst(CRYSTAL_POS, 4, 2.2)
        this.cat.reactToMining()
        try {
          navigator.vibrate?.(10)
        } catch {}
      }

      if (this.mineProgress >= 1) {
        this.blockBroken = true
        this.chestTimer = 0
        this.pointerMining = false
        this.keyMining = false
        this.miningHeld = false
        this.recoil = 0
        this.audio.playCrystalBreak()
        this.audio.playAchievement()
        this.world.spawnCrystalBurst(CRYSTAL_POS, 22, 3.8)
        this.cat.reactToBreak()
        try {
          navigator.vibrate?.([22, 18, 30])
        } catch {}
        this.callbacks.onCrystalBroken?.()
        // Keep player right in front of the open chest so they choose when to open the book!
        this.setPhase('explore')
      }
    } else if (this.mineProgress > 0) {
      // Realistic Minecraft-style reset when user stops holding Mine / E / Left Click
      this.mineProgress = Math.max(0, this.mineProgress - dt * 0.65)
    }

    this.world.setMiningVisual(this.mineProgress, false, 0)
    return activeMining
  }

  _updatePlayer(dt, isMining) {
    if (this.phase !== 'explore') {
      this.currentSpeed = 0
      this.player.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z)
      this.player.root.rotation.y = this.playerYaw
      this.player.update(dt, this.elapsed, {
        speed: 0,
        grounded: true,
        sprinting: false,
        firstPerson: this.firstPerson && this.phase !== 'ending' && this.phase !== 'crafting' && this.phase !== 'monument_view',
        mining: false,
      })
      return
    }

    if (this.keys.has('KeyQ')) this.camYaw += dt * 1.9
    if (this.keys.has('KeyE') && !this._isNearCrystal()) this.camYaw -= dt * 1.9

    let inputZ = this.joystick.y
    let inputX = this.joystick.x
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputZ += 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputZ -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1

    const len = Math.hypot(inputX, inputZ)
    if (len > 1) {
      inputX /= len
      inputZ /= len
    }

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
    const maxSpeed = isMining ? 0 : sprinting ? 7.8 : 5.1

    const sinY = Math.sin(this.camYaw)
    const cosY = Math.cos(this.camYaw)
    const moveX = (-sinY * inputZ + cosY * inputX) * maxSpeed
    const moveZ = (-cosY * inputZ - sinY * inputX) * maxSpeed

    this.currentSpeed = Math.hypot(moveX, moveZ)
    if (this.currentSpeed > 0.15 && !this.hasMoved) {
      this.hasMoved = true
      this.callbacks.onStateChange?.({ hasMoved: true })
    }

    const nextX = this.playerPos.x + moveX * dt
    const nextZ = this.playerPos.z + moveZ * dt
    const prevX = this.playerPos.x
    const resolved = resolveWorldCollision(nextX, nextZ, this.playerPos.y, 0.36, this.colliders, prevX)

    const targetGround = getWalkableSurfaceY(resolved.x, resolved.z)
    if (targetGround - this.playerPos.y <= 1.15) {
      this.playerPos.x = resolved.x
      this.playerPos.z = resolved.z
    } else {
      const resX = resolveWorldCollision(resolved.x, this.playerPos.z, this.playerPos.y, 0.36, this.colliders, prevX)
      const resZ = resolveWorldCollision(this.playerPos.x, resolved.z, this.playerPos.y, 0.36, this.colliders, prevX)
      if (getWalkableSurfaceY(resX.x, resX.z) - this.playerPos.y <= 1.15) {
        this.playerPos.x = resX.x
      } else if (getWalkableSurfaceY(resZ.x, resZ.z) - this.playerPos.y <= 1.15) {
        this.playerPos.z = resZ.z
      }
    }

    if (this.firstPerson) {
      this.playerYaw = this.camYaw
    } else if (this.currentSpeed > 0.25) {
      const targetYaw = Math.atan2(-moveX, -moveZ)
      let diff = targetYaw - this.playerYaw
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      this.playerYaw += diff * Math.min(1, dt * 11)
    }

    const groundY = getWalkableSurfaceY(this.playerPos.x, this.playerPos.z)
    const wasGrounded = this.grounded
    if (!this.grounded || this.playerPos.y > groundY + 0.05) {
      this.playerVelY -= 18.5 * dt
      this.playerPos.y += this.playerVelY * dt
      if (this.playerPos.y <= groundY) {
        this.playerPos.y = groundY
        this.playerVelY = 0
        this.grounded = true
        if (!wasGrounded) {
          const surf = getFootstepSurface(this.playerPos.x, this.playerPos.z)
          this.world.spawnFootstepPuff(this.playerPos.x, groundY, this.playerPos.z, surf)
          this.audio.playFootstep(surf, true)
        }
      }
    } else {
      this.playerPos.y = THREE.MathUtils.lerp(this.playerPos.y, groundY, Math.min(1, dt * 18))
      this.playerVelY = 0
      this.grounded = true
    }

    if (this.grounded && this.currentSpeed > 0.5) {
      this.stepDist += this.currentSpeed * dt
      if (this.stepDist > (sprinting ? 1.55 : 1.85)) {
        this.stepDist = 0
        const surf = getFootstepSurface(this.playerPos.x, this.playerPos.z)
        this.world.spawnFootstepPuff(this.playerPos.x, this.playerPos.y, this.playerPos.z, surf)
        this.audio.playFootstep(surf, false)
      }
    }

    this.player.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z)
    this.player.root.rotation.y = this.playerYaw
    this.player.update(dt, this.elapsed, {
      speed: this.currentSpeed,
      grounded: this.grounded,
      sprinting,
      firstPerson: this.firstPerson,
      mining: isMining,
    })
  }

  _updateCamera(dt) {
    if (this._debugCameraMode) {
      const m = this._debugCameraMode
      this.camera.position.set(m.pos[0], m.pos[1], m.pos[2])
      this.camera.lookAt(m.look[0], m.look[1], m.look[2])
      return
    }

    if (this.phase === 'monument_view') {
      // Gentle scenic arc across the open south-west meadow facing the monument & kingdom (never clips east trees!)
      const a = Math.PI * 0.62 + Math.sin(this.elapsed * 0.25) * 0.42
      const mx = MONUMENT_PLAZA_CENTER.x + Math.cos(a) * 7.6
      const mz = MONUMENT_PLAZA_CENTER.z + Math.sin(a) * 7.6
      this.camera.position.lerp(new THREE.Vector3(mx, 6.2 + Math.sin(this.elapsed * 0.35) * 0.25, mz), Math.min(1, dt * 3))
      this.camera.lookAt(MONUMENT_PLAZA_CENTER.x, 4.3, MONUMENT_PLAZA_CENTER.z)
      return
    }

    if (!this.started) {
      const sway = Math.sin(this.elapsed * 0.22) * 5.2
      this.camera.position.lerp(
        new THREE.Vector3(sway - 2.5, 7.6 + Math.sin(this.elapsed * 0.35) * 0.45, 22.8),
        Math.min(1, dt * 3)
      )
      this.camera.lookAt(0, 4.4, -4.5)
      return
    }

    if (this.phase === 'crafting') {
      this.camera.position.lerp(new THREE.Vector3(-0.3, 5.4, 2.5), Math.min(1, dt * 3.5))
      this.camera.lookAt(-2.1, 3.85, -0.85)
      return
    }

    if (this.phase === 'chest' || this.phase === 'book') {
      this.camera.position.lerp(new THREE.Vector3(1.2, 6.2, 2.8), Math.min(1, dt * 3.2))
      this.camera.lookAt(0, 5.1, -2.0)
      return
    }

    if (this.phase === 'ending') {
      this.endingTimer += dt
      const t = Math.min(1, this.endingTimer / 7.5)
      // Start close on Lumina Cat perched on crafting table, then glide up & back to reveal the Kingdom!
      const startPos = new THREE.Vector3(-0.2, 5.3, 2.3)
      const endPos = new THREE.Vector3(16.0, 14.5, 23.0)
      const desired = startPos.lerp(endPos, t * t * (3 - 2 * t))
      this.camera.position.lerp(desired, Math.min(1, dt * 2.5))
      const lookStart = new THREE.Vector3(-2.1, 4.4, -0.85)
      const lookEnd = new THREE.Vector3(2.0, 4.8, -8.0)
      this.camera.lookAt(lookStart.lerp(lookEnd, t))
      return
    }

    const shakeX = this.recoil > 0.005 ? (Math.random() - 0.5) * this.recoil : 0
    const shakeY = this.recoil > 0.005 ? (Math.random() - 0.5) * this.recoil : 0

    if (this.firstPerson) {
      const eye = new THREE.Vector3(this.playerPos.x + shakeX, this.playerPos.y + 1.58 + shakeY, this.playerPos.z)
      this.camera.position.copy(eye)
      const lookX = eye.x - Math.sin(this.camYaw) * Math.cos(this.camPitch) * 6
      const lookY = eye.y + Math.sin(this.camPitch) * 6
      const lookZ = eye.z - Math.cos(this.camYaw) * Math.cos(this.camPitch) * 6
      this.camera.lookAt(lookX, lookY, lookZ)
      return
    }

    const idealDist = 6.2
    const targetHead = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.55, this.playerPos.z)
    const offsetX = Math.sin(this.camYaw) * Math.cos(this.camPitch) * idealDist
    const offsetY = Math.sin(this.camPitch) * idealDist + 1.35
    const offsetZ = Math.cos(this.camYaw) * Math.cos(this.camPitch) * idealDist

    let camDist = idealDist
    for (let s = 1; s <= 6; s++) {
      const f = s / 6
      const sx = targetHead.x + offsetX * f
      const sy = targetHead.y + offsetY * f
      const sz = targetHead.z + offsetZ * f
      if (this.colliders.some((c) => sy < c.topY && Math.hypot(sx - c.x, sz - c.z) < c.r + 0.3)) {
        camDist = Math.max(2.0, idealDist * Math.max(0.32, f - 0.14))
        break
      }
    }
    const ratio = camDist / idealDist
    const camX = targetHead.x + offsetX * ratio
    let camY = targetHead.y + offsetY * ratio
    const camZ = targetHead.z + offsetZ * ratio
    const groundAtCam = getWalkableSurfaceY(camX, camZ)
    if (camY < groundAtCam + 0.85) camY = groundAtCam + 0.85

    this.camera.position.lerp(new THREE.Vector3(camX + shakeX, camY + shakeY, camZ), Math.min(1, dt * 9))
    this.camera.lookAt(
      targetHead.x - Math.sin(this.camYaw) * 1.4,
      targetHead.y + 0.25,
      targetHead.z - Math.cos(this.camYaw) * 1.4
    )
  }

  _animate() {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(() => this._animate())
    if (this.paused) return

    const dt = Math.min(0.05, this.clock.getDelta())
    this.elapsed += dt

    this.fpsFrames++
    this.fpsElapsed += dt
    if (this.fpsElapsed >= 1.0) {
      this.measuredFps = this.fpsFrames / this.fpsElapsed
      this.fpsFrames = 0
      this.fpsElapsed = 0
      if (this.measuredFps < 26 && this.quality !== 'low') {
        this.lowFpsStreak++
        if (this.lowFpsStreak >= 3) {
          this.setQuality(this.quality === 'high' ? 'medium' : 'low')
          this.lowFpsStreak = 0
        }
      } else {
        this.lowFpsStreak = 0
      }
    }

    const isMining = this._updateMining(dt)

    // Throttle heavy background 3D updates while modal Book/Pass overlays cover the screen (zero form lag!)
    const isModalCovered = this.phase === 'book' || this.phase === 'pass'
    if (isModalCovered) {
      this.uiEmitTimer -= dt
      if (this.uiEmitTimer <= 0) {
        this.renderer.render(this.scene, this.camera)
        this.uiEmitTimer = 0.25
      }
      return
    }

    this._updatePlayer(dt, isMining)
    this._updateCamera(dt)
    this.world.update(this.elapsed, dt)

    // Realistic underwater fog & sky tint whenever camera eye dips below pond water surface
    const nowUnderwater = this.phase === 'explore' && this.camera.position.y < WATER_LEVEL
    if (nowUnderwater !== this.isUnderwater) {
      this.isUnderwater = nowUnderwater
      if (nowUnderwater) {
        this.scene.fog.color.copy(this.waterFogColor)
        this.scene.fog.near = 1.0
        this.scene.fog.far = 16.0
        this.scene.background.copy(this.waterFogColor)
      } else {
        this.scene.fog.color.copy(this.sunsetFogColor)
        this.scene.fog.near = 36
        this.scene.fog.far = 128
        this.scene.background.copy(this.sunsetFogColor)
      }
    }

    const catHud = this.cat.update(
      dt,
      this.elapsed,
      this.playerPos,
      this.camera,
      this.container.clientWidth || 1,
      this.container.clientHeight || 1,
      this.started
    )

    this.renderer.render(this.scene, this.camera)

    this.uiEmitTimer += dt
    if (this.uiEmitTimer >= 0.065) {
      this.uiEmitTimer = 0
      const distCrystal = Math.hypot(CRYSTAL_POS.x - this.playerPos.x, CRYSTAL_POS.z - this.playerPos.z)
      this.callbacks.onFrameInfo?.({
        catHud,
        distanceToCrystal: Math.round(distCrystal),
        nearCrystal: this._isNearCrystal(),
        underwater: this.isUnderwater,
        mineProgress: this.mineProgress,
        isMining,
        blockBroken: this.blockBroken,
        fps: Math.round(this.measuredFps),
      })
    }
  }

  dispose() {
    this.disposed = true
    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
    this.resizeObserver?.disconnect()

    window.removeEventListener('keydown', this._onKeyDown)
    window.removeEventListener('keyup', this._onKeyUp)
    window.removeEventListener('blur', this._onBlur)
    window.visualViewport?.removeEventListener?.('resize', this._onViewportResize)
    window.removeEventListener('orientationchange', this._onViewportResize)
    const dom = this.renderer?.domElement
    if (dom) {
      dom.removeEventListener('pointerdown', this._onPointerDown)
      dom.removeEventListener('pointermove', this._onPointerMove)
      dom.removeEventListener('pointerup', this._onPointerUp)
      dom.removeEventListener('pointercancel', this._onPointerUp)
    }

    this.audio.dispose()
    this.world?.dispose()
    this.player?.dispose()
    this.cat?.dispose()
    this.textureSet?.dispose()
    this.renderer?.dispose()
    if (dom && dom.parentNode === this.container) {
      this.container.removeChild(dom)
    }
  }
}
