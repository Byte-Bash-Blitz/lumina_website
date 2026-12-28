import * as THREE from 'three'
import {
  CAT_GUIDE_WAYPOINTS,
  CAT_PATROL_SPOTS,
  CRYSTAL_POS,
  getWalkableSurfaceY,
} from './worldData'

/** Crisp pixel-art face texture helper for character head & cat eyes. */
function makePixelFaceTexture(drawFn, size = 16) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
  drawFn(ctx, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** Build the charming articulated Minecraft-style Lumina Builder player + held pickaxe. */
export function createVoxelPlayer() {
  const disposables = []
  const track = (obj) => {
    disposables.push(obj)
    return obj
  }

  const root = new THREE.Group()

  const skinMat = track(new THREE.MeshLambertMaterial({ color: '#f3cfb3' }))
  const hairMat = track(new THREE.MeshLambertMaterial({ color: '#3b2633' }))
  const tunicMat = track(new THREE.MeshLambertMaterial({ color: '#f4ebe1' }))
  const cloakMat = track(new THREE.MeshLambertMaterial({ color: '#3a9b68' })) // Lumina emerald
  const scarfMat = track(new THREE.MeshLambertMaterial({ color: '#f59ab9' })) // Sakura pink
  const pantsMat = track(new THREE.MeshLambertMaterial({ color: '#2b3248' }))
  const bootsMat = track(new THREE.MeshLambertMaterial({ color: '#4c3228' }))
  const goldMat = track(new THREE.MeshLambertMaterial({ color: '#e5a93c' }))

  const playerFaceTex = track(
    makePixelFaceTexture((ctx) => {
      ctx.fillStyle = '#f3cfb3'
      ctx.fillRect(0, 0, 16, 16)
      // Hair fringe
      ctx.fillStyle = '#3b2633'
      ctx.fillRect(0, 0, 16, 4)
      ctx.fillRect(0, 4, 2, 3)
      ctx.fillRect(14, 4, 2, 3)
      ctx.fillRect(3, 4, 2, 1)
      // Eyes
      ctx.fillStyle = '#1e2b45'
      ctx.fillRect(4, 8, 2, 2)
      ctx.fillRect(10, 8, 2, 2)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(4, 8, 1, 1)
      ctx.fillRect(10, 8, 1, 1)
      // Blush & soft smile
      ctx.fillStyle = '#f0a6b8'
      ctx.fillRect(2, 10, 2, 1)
      ctx.fillRect(12, 10, 2, 1)
      ctx.fillStyle = '#a46b5c'
      ctx.fillRect(7, 12, 2, 1)
    })
  )

  const headGeo = track(new THREE.BoxGeometry(0.52, 0.52, 0.52))
  const headMats = [
    skinMat,
    skinMat,
    hairMat,
    skinMat,
    hairMat, // back (+Z is back when facing -Z!)
    track(new THREE.MeshLambertMaterial({ map: playerFaceTex })), // front (-Z!)
  ]
  const head = new THREE.Mesh(headGeo, headMats)
  head.position.y = 1.54
  head.castShadow = true

  // Tiny cherry hair cap / back hair
  const hairBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.24, 0.54)), hairMat)
  hairBack.position.y = 0.16
  head.add(hairBack)

  // Torso
  const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.72, 0.28)), tunicMat)
  torso.position.y = 0.96
  torso.castShadow = true

  // Emerald belt + gold buckle + sakura scarf
  const belt = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 0.14, 0.3)), cloakMat)
  belt.position.y = -0.26
  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.14, 0.32)), goldMat)
  buckle.position.y = -0.26
  const scarf = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.14, 0.36)), scarfMat)
  scarf.position.y = 0.34
  const scarfTail = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.36, 0.08)), scarfMat)
  scarfTail.position.set(0.12, 0.14, 0.2)
  // Small builder backpack
  const pack = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.44, 0.16)), bootsMat)
  pack.position.set(0, 0.04, 0.21)
  torso.add(belt, buckle, scarf, scarfTail, pack)

  // Arms
  const armGeo = track(new THREE.BoxGeometry(0.22, 0.62, 0.22))
  const leftArmPivot = new THREE.Group()
  leftArmPivot.position.set(-0.37, 1.24, 0)
  const leftArm = new THREE.Mesh(armGeo, cloakMat)
  leftArm.position.y = -0.24
  leftArm.castShadow = true
  const leftHand = new THREE.Mesh(track(new THREE.BoxGeometry(0.21, 0.18, 0.21)), skinMat)
  leftHand.position.y = -0.52
  leftArmPivot.add(leftArm, leftHand)

  const rightArmPivot = new THREE.Group()
  rightArmPivot.position.set(0.37, 1.24, 0)
  const rightArm = new THREE.Mesh(armGeo, cloakMat)
  rightArm.position.y = -0.24
  rightArm.castShadow = true
  const rightHand = new THREE.Mesh(track(new THREE.BoxGeometry(0.21, 0.18, 0.21)), skinMat)
  rightHand.position.y = -0.52
  rightArmPivot.add(rightArm, rightHand)

  // Custom Lumina Crystal Pickaxe held in right hand (angled clearly so pink blade reads cleanly!)
  const pickaxe = createPixelPickaxe(track)
  pickaxe.position.set(0.08, -0.5, -0.24)
  pickaxe.rotation.set(-0.35, Math.PI * 0.45, -0.2)
  rightArmPivot.add(pickaxe)

  // Legs
  const legGeo = track(new THREE.BoxGeometry(0.23, 0.56, 0.24))
  const leftLegPivot = new THREE.Group()
  leftLegPivot.position.set(-0.13, 0.62, 0)
  const leftLeg = new THREE.Mesh(legGeo, pantsMat)
  leftLeg.position.y = -0.28
  leftLeg.castShadow = true
  const leftBoot = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.16, 0.27)), bootsMat)
  leftBoot.position.set(0, -0.54, -0.02)
  leftLegPivot.add(leftLeg, leftBoot)

  const rightLegPivot = new THREE.Group()
  rightLegPivot.position.set(0.13, 0.62, 0)
  const rightLeg = new THREE.Mesh(legGeo, pantsMat)
  rightLeg.position.y = -0.28
  rightLeg.castShadow = true
  const rightBoot = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.16, 0.27)), bootsMat)
  rightBoot.position.set(0, -0.54, -0.02)
  rightLegPivot.add(rightLeg, rightBoot)

  root.add(head, torso, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot)

  // First-person held pickaxe viewmodel (attached directly to camera!)
  const fpViewmodel = new THREE.Group()
  const fpPick = createPixelPickaxe(track)
  fpPick.scale.setScalar(0.88)
  fpPick.position.set(0.46, -0.44, -0.82)
  fpPick.rotation.set(0.24, -0.35, -0.34)
  fpViewmodel.add(fpPick)
  fpViewmodel.visible = false

  let walkPhase = 0
  let swingPhase = 0

  return {
    root,
    fpViewmodel,
    update(dt, elapsed, { speed, grounded, sprinting, firstPerson, mining = false }) {
      root.visible = !firstPerson
      fpViewmodel.visible = firstPerson

      if (mining) {
        swingPhase += dt * 16.5
      } else {
        swingPhase = THREE.MathUtils.lerp(swingPhase, 0, Math.min(1, dt * 8))
      }
      const swingSin = mining ? Math.abs(Math.sin(swingPhase)) : 0

      if (speed > 0.25 && grounded) {
        walkPhase += dt * (sprinting ? 14 : 9.5)
        const amp = sprinting ? 0.85 : 0.56
        leftLegPivot.rotation.x = Math.sin(walkPhase) * amp
        rightLegPivot.rotation.x = -Math.sin(walkPhase) * amp
        leftArmPivot.rotation.x = -Math.sin(walkPhase) * amp * 0.85
        rightArmPivot.rotation.x = mining ? -0.45 - swingSin * 1.25 : Math.sin(walkPhase) * amp * 0.55 - 0.18
        torso.rotation.x = sprinting ? 0.14 : 0.05
        root.position.y += Math.abs(Math.cos(walkPhase)) * 0.045
        scarfTail.rotation.x = 0.25 + Math.abs(Math.sin(walkPhase)) * 0.35
      } else if (!grounded) {
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0.38, dt * 10)
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, -0.28, dt * 10)
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -0.45, dt * 10)
        rightArmPivot.rotation.x = mining ? -0.5 - swingSin * 1.2 : THREE.MathUtils.lerp(rightArmPivot.rotation.x, -0.3, dt * 10)
        scarfTail.rotation.x = 0.45
      } else {
        // Gentle idle breathing + crisp mining swing
        const breath = Math.sin(elapsed * 2.2) * 0.03
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, dt * 10)
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, dt * 10)
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, breath, dt * 8)
        rightArmPivot.rotation.x = mining
          ? -0.35 - swingSin * 1.35
          : THREE.MathUtils.lerp(rightArmPivot.rotation.x, -0.15 - breath, dt * 8)
        torso.rotation.x = mining ? swingSin * 0.16 : THREE.MathUtils.lerp(torso.rotation.x, 0, dt * 8)
        scarfTail.rotation.x = 0.1 + Math.sin(elapsed * 3.0) * 0.08
      }

      // First-person viewmodel gentle bob + crisp pickaxe swing impact
      if (firstPerson) {
        const bobAmp = speed > 0.25 && grounded ? (sprinting ? 0.04 : 0.022) : 0.006
        fpPick.position.x = 0.46 + Math.sin(walkPhase * 0.5 + elapsed) * bobAmp * 0.7 - swingSin * 0.18
        fpPick.position.y = -0.44 + Math.abs(Math.cos(walkPhase + elapsed * 1.4)) * bobAmp + swingSin * 0.12
        fpPick.position.z = -0.82 - swingSin * 0.16
        fpPick.rotation.x = 0.24 - swingSin * 0.95
        fpPick.rotation.z = -0.34 + swingSin * 0.25
      }
    },
    dispose() {
      disposables.forEach((d) => d?.dispose?.())
    },
  }
}

function createPixelPickaxe(track) {
  const g = new THREE.Group()
  const handleMat = track(new THREE.MeshLambertMaterial({ color: '#7a5233' }))
  const headMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f2a9cb',
      emissive: '#d87fb8',
      emissiveIntensity: 0.22,
      roughness: 0.3,
    })
  )
  const tipMat = track(new THREE.MeshLambertMaterial({ color: '#fff3f8' }))

  const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.78, 0.08)), handleMat)
  const headCenter = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.11, 0.1)), headMat)
  headCenter.position.y = 0.34
  const tipL = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.14, 0.09)), tipMat)
  tipL.position.set(-0.24, 0.25, 0)
  const tipR = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.14, 0.09)), tipMat)
  tipR.position.set(0.24, 0.25, 0)
  g.add(handle, headCenter, tipL, tipR)
  return g
}

/**
 * Articulated Voxel Lumina Cat faithful to public/lumina.webp:
 * ivory-cream body, sapphire-blue pixel eyes, red/yellow flower crown,
 * sky-blue feathered voxel wings, pink nose, wagging tail & autonomous companion AI.
 */
export function createLuminaCat(scene) {
  const disposables = []
  const track = (obj) => {
    disposables.push(obj)
    return obj
  }

  const root = new THREE.Group()
  root.position.set(1.4, getWalkableSurfaceY(1.4, 13.5), 13.5)
  root.rotation.y = Math.PI * 0.85

  const creamMat = track(new THREE.MeshLambertMaterial({ color: '#fff2dc' }))
  const innerEarMat = track(new THREE.MeshLambertMaterial({ color: '#f5b8a4' }))
  const wingWhiteMat = track(new THREE.MeshLambertMaterial({ color: '#edf6ff' }))
  const wingBlueMat = track(new THREE.MeshLambertMaterial({ color: '#8ac9ee' }))
  const redFlowerMat = track(new THREE.MeshLambertMaterial({ color: '#e8483c' }))
  const yellowFlowerMat = track(new THREE.MeshLambertMaterial({ color: '#ffd942' }))
  const leafGreenMat = track(new THREE.MeshLambertMaterial({ color: '#58b34e' }))

  const catFaceTex = track(
    makePixelFaceTexture((ctx) => {
      ctx.fillStyle = '#fff2dc'
      ctx.fillRect(0, 0, 16, 16)
      // Big expressive sapphire-blue pixel eyes
      ctx.fillStyle = '#123e85'
      ctx.fillRect(2, 6, 4, 5)
      ctx.fillRect(10, 6, 4, 5)
      ctx.fillStyle = '#3b82d6'
      ctx.fillRect(2, 8, 4, 3)
      ctx.fillRect(10, 8, 4, 3)
      ctx.fillStyle = '#0e1d3b'
      ctx.fillRect(3, 6, 2, 3)
      ctx.fillRect(11, 6, 2, 3)
      // Sparkle glint
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(2, 6, 2, 2)
      ctx.fillRect(10, 6, 2, 2)
      // Tiny pink nose + smile
      ctx.fillStyle = '#f28b9a'
      ctx.fillRect(7, 11, 2, 1)
      ctx.fillStyle = '#6c493a'
      ctx.fillRect(6, 12, 1, 1)
      ctx.fillRect(9, 12, 1, 1)
      ctx.fillRect(7, 13, 2, 1)
    })
  )

  const bodyGroup = new THREE.Group()
  root.add(bodyGroup)

  // Torso
  const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.5, 0.78)), creamMat)
  torso.position.y = 0.44
  torso.castShadow = true
  bodyGroup.add(torso)

  // Head
  const headPivot = new THREE.Group()
  headPivot.position.set(0, 0.72, -0.34)
  const headMats = [
    creamMat,
    creamMat,
    creamMat,
    creamMat,
    creamMat,
    track(new THREE.MeshLambertMaterial({ map: catFaceTex })),
  ]
  const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.56, 0.54)), headMats)
  head.position.set(0, 0.16, -0.05)
  head.castShadow = true
  headPivot.add(head)

  // Ears
  ;[-0.22, 0.22].forEach((ex) => {
    const ear = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.22, 0.12)), creamMat)
    ear.position.set(ex, 0.5, -0.04)
    const inner = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.12, 0.14)), innerEarMat)
    inner.position.set(ex, 0.48, -0.05)
    headPivot.add(ear, inner)
  })

  // Signature Red & Yellow Flower Crown (matching lumina.webp!)
  const crownGroup = new THREE.Group()
  crownGroup.position.set(0, 0.4, -0.25)
  const crownColors = [redFlowerMat, yellowFlowerMat, leafGreenMat, redFlowerMat, yellowFlowerMat]
  crownColors.forEach((mat, i) => {
    const f = new THREE.Mesh(track(new THREE.BoxGeometry(0.13, 0.13, 0.1)), mat)
    f.position.set(-0.24 + i * 0.12, i % 2 === 0 ? 0.02 : -0.02, -0.06)
    crownGroup.add(f)
  })
  headPivot.add(crownGroup)
  bodyGroup.add(headPivot)

  // Feathered sky-blue-to-white voxel wings!
  const makeWing = (side) => {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.31, 0.58, 0.02)
    const upper = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.18, 0.1)), wingWhiteMat)
    upper.position.set(side * 0.22, 0.08, 0)
    const mid = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.16, 0.1)), wingBlueMat)
    mid.position.set(side * 0.3, -0.06, 0.02)
    const tip = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.14, 0.09)), wingWhiteMat)
    tip.position.set(side * 0.48, 0.22, -0.02)
    pivot.add(upper, mid, tip)
    return pivot
  }
  const wingL = makeWing(-1)
  const wingR = makeWing(1)
  bodyGroup.add(wingL, wingR)

  // Articulated legs
  const legGeo = track(new THREE.BoxGeometry(0.16, 0.24, 0.16))
  const legs = [
    [-0.18, -0.24],
    [0.18, -0.24],
    [-0.18, 0.24],
    [0.18, 0.24],
  ].map(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, creamMat)
    leg.position.set(lx, 0.12, lz)
    leg.castShadow = true
    bodyGroup.add(leg)
    return leg
  })

  // Wagging curled tail
  const tailPivot = new THREE.Group()
  tailPivot.position.set(0, 0.46, 0.38)
  const tail1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.34, 0.12)), creamMat)
  tail1.position.set(0, 0.14, 0.08)
  tail1.rotation.x = 0.55
  const tail2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.22, 0.12)), wingBlueMat)
  tail2.position.set(0, 0.3, 0.18)
  tailPivot.add(tail1, tail2)
  bodyGroup.add(tailPivot)

  // Cute floating heart burst pool when player approaches or pets the cat
  const heartGeo = track(new THREE.BoxGeometry(0.14, 0.14, 0.14))
  const heartMat = track(new THREE.MeshBasicMaterial({ color: '#ff6da8' }))
  const hearts = []
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Mesh(heartGeo, heartMat)
    h.visible = false
    scene.add(h)
    hearts.push({ mesh: h, life: 0, vx: 0, vy: 0, vz: 0 })
  }
  const emitHearts = () => {
    hearts.forEach((h, i) => {
      h.mesh.visible = true
      h.mesh.position.set(
        root.position.x + (Math.random() - 0.5) * 0.6,
        root.position.y + 1.05,
        root.position.z + (Math.random() - 0.5) * 0.6
      )
      h.vx = Math.cos((i / hearts.length) * Math.PI * 2) * 0.45
      h.vy = 1.2 + Math.random() * 0.6
      h.vz = Math.sin((i / hearts.length) * Math.PI * 2) * 0.45
      h.life = 0.85
    })
  }

  scene.add(root)

  // Smooth frame-rate-independent damping helper
  const dampFactor = (speed, dt) => 1 - Math.exp(-speed * dt)

  // Autonomous companion state machine (zero jitter, hysteresis on thresholds!)
  let state = 'sit' // sit | greet | guide | stretch | sleep | follow | cheer | happy | celebrate
  let waypointIndex = 0
  let stateTimer = 0
  let cheerTimer = 0
  let message = ''
  let messageTimer = 0
  let hopPhase = 0
  let happyJump = 0
  let hasGreeted = false
  let patrolIdx = 0
  let isMoving = false

  const MENTOR_TIPS = [
    'Follow the stone path over the bridge.',
    'Stand right on the dais to mine the crystal.',
    'Use 1ST / 3RD to switch camera view.',
    'Each creator gets a 10-min Google Meet slot.',
    'Break the crystal to unlock your book.',
  ]
  let tipIndex = 0

  const setMessage = (text, duration = 3.2) => {
    message = text
    messageTimer = duration
  }

  const triggerPet = (blockBroken = false) => {
    if (state === 'celebrate') {
      happyJump = 0.45
      setMessage('Pass forged! See you on Google Meet.', 3.6)
      emitHearts()
      return
    }
    state = 'happy'
    stateTimer = 0
    happyJump = 0.55
    if (blockBroken) {
      setMessage('Chest is unlocked! Tap Open Chest.', 3.2)
    } else {
      setMessage(MENTOR_TIPS[tipIndex % MENTOR_TIPS.length], 3.2)
      tipIndex++
    }
    emitHearts()
  }

  const getGuideTarget = (blockBroken = false) => {
    if (blockBroken) {
      return { x: 0, z: -0.45, msg: 'Right this way — open the chest!' }
    }
    const wp = CAT_GUIDE_WAYPOINTS[Math.min(waypointIndex, CAT_GUIDE_WAYPOINTS.length - 1)]
    return wp || { x: 0, z: -0.45, msg: 'Head to the crystal shrine!' }
  }

  const guideNextStep = (playerPos, blockBroken = false) => {
    const wp = getGuideTarget(blockBroken)
    if (state !== 'celebrate') {
      state = 'guide'
      stateTimer = 0
    }
    setMessage(wp.msg, 3.0)
    emitHearts()
    // Move cat smoothly forward toward the target waypoint too
    const dx = wp.x - playerPos.x
    const dz = wp.z - playerPos.z
    const d = Math.hypot(dx, dz)
    if (d < 1.2 && !blockBroken && waypointIndex < CAT_GUIDE_WAYPOINTS.length - 1) {
      waypointIndex++
    }
    return getGuideTarget(blockBroken)
  }

  const reactToMining = () => {
    if (state === 'celebrate') return
    cheerTimer = 0.75
    if (state !== 'cheer') {
      state = 'cheer'
      stateTimer = 0
      setMessage('Hold steady — almost there!', 1.8)
    }
  }

  const reactToBreak = () => {
    cheerTimer = 0
    state = 'happy'
    stateTimer = 0
    happyJump = 0.65
    setMessage('Nice work! Open the chest beside you.', 3.4)
    emitHearts()
  }

  const celebrateOnCraftingTable = () => {
    cheerTimer = 0
    state = 'celebrate'
    stateTimer = 0
    happyJump = 0.45
    setMessage('Your pass is ready! See you on Google Meet.', 6.0)
    emitHearts()
  }

  const resetForNewRun = () => {
    cheerTimer = 0
    happyJump = 0
    state = 'sit'
    stateTimer = 0
    message = ''
    messageTimer = 0
    waypointIndex = CAT_GUIDE_WAYPOINTS.length - 1
    isMoving = false
    root.position.set(1.9, getWalkableSurfaceY(1.9, -0.4), -0.4)
  }

  const projVec = new THREE.Vector3()

  return {
    root,
    triggerPet,
    guideNextStep,
    getGuideTarget,
    reactToMining,
    reactToBreak,
    celebrateOnCraftingTable,
    resetForNewRun,
    getState: () => state,
    update(dt, elapsed, playerPos, camera, viewportW, viewportH, gameStarted) {
      if (messageTimer > 0) {
        messageTimer -= dt
        if (messageTimer <= 0) message = ''
      }
      if (cheerTimer > 0) {
        cheerTimer = Math.max(0, cheerTimer - dt)
      }
      stateTimer += dt

      const distToPlayer = Math.hypot(playerPos.x - root.position.x, playerPos.z - root.position.z)

      let targetX = root.position.x
      let targetZ = root.position.z
      let moving = false
      let moveSpeed = 3.2

      if (!gameStarted) {
        state = 'sit'
        targetX = 1.4
        targetZ = 13.5
      } else if (state === 'celebrate') {
        // Settle calmly onto crafting table center — zero infinite bouncing or shaking!
        const cx = -2.25
        const cz = -0.85
        const f = dampFactor(6, dt)
        root.position.x = THREE.MathUtils.lerp(root.position.x, cx, f)
        root.position.z = THREE.MathUtils.lerp(root.position.z, cz, f)
        if (happyJump > 0) happyJump = Math.max(0, happyJump - dt * 1.4)
      } else if (state === 'cheer') {
        if (cheerTimer <= 0) {
          state = 'sit'
          stateTimer = 0
        }
      } else if (state === 'greet') {
        if (!hasGreeted) {
          hasGreeted = true
          setMessage('Welcome! Follow me to the shrine.', 3.4)
          emitHearts()
        }
        if (stateTimer > 1.6) {
          state = 'guide'
          stateTimer = 0
        }
      } else if (state === 'happy') {
        if (happyJump > 0) happyJump = Math.max(0, happyJump - dt * 1.6)
        if (stateTimer > 1.8) {
          state = waypointIndex < CAT_GUIDE_WAYPOINTS.length ? 'guide' : 'sit'
          stateTimer = 0
        }
      } else if (state === 'guide') {
        // Advance past waypoints already behind the player so cat never walks backward
        while (
          waypointIndex < CAT_GUIDE_WAYPOINTS.length - 1 &&
          playerPos.z < CAT_GUIDE_WAYPOINTS[waypointIndex].z - 0.8
        ) {
          waypointIndex++
        }
        const wp = CAT_GUIDE_WAYPOINTS[waypointIndex]
        if (wp) {
          const distWp = Math.hypot(wp.x - root.position.x, wp.z - root.position.z)
          const playerNearCat = distToPlayer < 8.0
          if (playerNearCat || (distWp > 1.6 && waypointIndex === 0)) {
            targetX = wp.x
            targetZ = wp.z
            moving = isMoving ? distWp > 0.45 : distWp > 0.85
            moveSpeed = 3.8
            if (distWp <= 0.6) {
              setMessage(wp.msg, 3.0)
              waypointIndex++
              if (waypointIndex >= CAT_GUIDE_WAYPOINTS.length) {
                state = 'sit'
                stateTimer = 0
                isMoving = false
              }
            }
          }
        }
      } else if (state === 'sit' || state === 'stretch' || state === 'sleep') {
        // First time game starts from landing idle sit -> greet!
        if (!hasGreeted) {
          state = 'greet'
          stateTimer = 0
        } else if (distToPlayer > 12.5) {
          state = 'follow'
          stateTimer = 0
        } else if (stateTimer > 9.0) {
          if (state === 'sit') {
            state = 'stretch'
          } else if (state === 'stretch') {
            state = 'sleep'
            setMessage('zZz…', 2.4)
          } else {
            state = 'sit'
          }
          stateTimer = 0
        }
      } else if (state === 'follow') {
        const followTarget =
          distToPlayer > 5.0
            ? { x: playerPos.x + 1.6, z: playerPos.z + 1.4 }
            : CAT_PATROL_SPOTS[patrolIdx % CAT_PATROL_SPOTS.length]
        targetX = followTarget.x
        targetZ = followTarget.z
        const df = Math.hypot(targetX - root.position.x, targetZ - root.position.z)
        moving = isMoving ? df > 0.85 : df > 1.6
        moveSpeed = distToPlayer > 9 ? 4.8 : 3.2
        if (!moving && distToPlayer < 7.0) {
          patrolIdx++
          state = 'sit'
          stateTimer = 0
        }
      }

      isMoving = moving

      // Move smoothly toward target
      if (moving) {
        const dx = targetX - root.position.x
        const dz = targetZ - root.position.z
        const d = Math.hypot(dx, dz) || 1
        const step = Math.min(d, moveSpeed * dt)
        root.position.x += (dx / d) * step
        root.position.z += (dz / d) * step
        const desiredYaw = Math.atan2(-dx, -dz)
        let diff = desiredYaw - root.rotation.y
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        root.rotation.y += diff * dampFactor(8, dt)
        hopPhase += dt * 9.5
      } else if (gameStarted && state !== 'sleep' && distToPlayer > 0.4) {
        const dx = playerPos.x - root.position.x
        const dz = playerPos.z - root.position.z
        const desiredYaw = Math.atan2(-dx, -dz)
        let diff = desiredYaw - root.rotation.y
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        if (Math.abs(diff) > 0.04) {
          root.rotation.y += diff * dampFactor(5, dt)
        }
      }

      // Rock-solid ground tracking (zero vertical jitter!)
      const groundY = state === 'celebrate' ? 4.0 : getWalkableSurfaceY(root.position.x, root.position.z)
      const hopOffset = moving
        ? Math.abs(Math.sin(hopPhase)) * 0.1
        : state === 'happy' || state === 'celebrate'
        ? Math.sin(happyJump * Math.PI) * 0.45
        : state === 'cheer'
        ? Math.abs(Math.sin(elapsed * 7.5)) * 0.14
        : 0
      root.position.y = THREE.MathUtils.lerp(root.position.y, groundY + hopOffset, dampFactor(11, dt))

      const pf = dampFactor(8, dt)
      if (state === 'sit') {
        bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, -0.07, pf)
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, -0.14, pf)
        headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, 0, pf)
        legs.forEach((l, i) => (l.rotation.x = THREE.MathUtils.lerp(l.rotation.x, i >= 2 ? 0.55 : -0.08, pf)))
      } else if (state === 'stretch') {
        bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, -0.1, pf)
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, 0.22, pf)
        legs.forEach((l, i) => (l.rotation.x = THREE.MathUtils.lerp(l.rotation.x, i < 2 ? -0.55 : 0.12, pf)))
      } else if (state === 'sleep') {
        bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, -0.16, pf)
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, 0, pf)
        headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, 0.24, pf)
      } else {
        bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, 0, pf)
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, 0, pf)
        headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, Math.sin(elapsed * 1.8) * 0.04, pf)
        legs.forEach((l, i) => {
          const targetLeg = moving ? Math.sin(hopPhase + (i % 2 === 0 ? 0 : Math.PI)) * 0.36 : 0
          l.rotation.x = THREE.MathUtils.lerp(l.rotation.x, targetLeg, pf)
        })
      }

      // Gentle wing flutter & wagging tail
      const wingSpeed = state === 'happy' || state === 'cheer' ? 9.5 : 2.8
      const wingAmp = state === 'happy' || state === 'cheer' ? 0.32 : 0.12
      const flap = Math.sin(elapsed * wingSpeed) * wingAmp
      wingL.rotation.z = 0.2 + flap
      wingR.rotation.z = -0.2 - flap
      tailPivot.rotation.y = Math.sin(elapsed * (state === 'cheer' ? 7 : 3.2)) * 0.32

      // Hearts burst update
      hearts.forEach((h) => {
        if (h.life <= 0) return
        h.life -= dt
        h.mesh.position.x += h.vx * dt
        h.mesh.position.y += h.vy * dt
        h.mesh.position.z += h.vz * dt
        h.mesh.rotation.y += dt * 4
        if (h.life <= 0) h.mesh.visible = false
        else h.mesh.scale.setScalar(h.life / 0.85)
      })

      // Project bubble anchor to 2D screen coordinates
      projVec.set(root.position.x, root.position.y + 1.55, root.position.z)
      projVec.project(camera)
      const visible =
        Boolean(message) &&
        projVec.z > -1 &&
        projVec.z < 1 &&
        projVec.x > -0.95 &&
        projVec.x < 0.95 &&
        projVec.y > -0.95 &&
        projVec.y < 0.95

      return {
        visible,
        message,
        x: (projVec.x * 0.5 + 0.5) * viewportW,
        y: (-projVec.y * 0.5 + 0.5) * viewportH,
        state,
        distance: distToPlayer,
      }
    },
    dispose() {
      disposables.forEach((d) => d?.dispose?.())
      hearts.forEach((h) => scene.remove(h.mesh))
      scene.remove(root)
    },
  }
}
