import * as THREE from 'three'

/** Seeded PRNG so every pixel texture is deterministic and crisp. */
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(size = 16) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
  return { canvas, ctx }
}

function toPixelTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true, wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestMipmapNearestFilter
  tex.wrapS = wrap
  tex.wrapT = wrap
  tex.repeat.set(repeatX, repeatY)
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

function paintNoise(ctx, size, palette, rng, alpha = 1) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      ctx.globalAlpha = alpha
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)]
      ctx.fillRect(x, y, 1, 1)
    }
  }
  ctx.globalAlpha = 1
}

function makeGrassTopTexture() {
  const rng = mulberry32(101)
  const { canvas, ctx } = makeCanvas(16)
  paintNoise(ctx, 16, ['#659f47', '#6fae4e', '#76b655', '#5d9540', '#79bc57'], rng)
  // Soft highlights and tiny fallen cherry petal flecks
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = rng() > 0.45 ? '#88ca62' : '#4f8236'
    ctx.fillRect(Math.floor(rng() * 16), Math.floor(rng() * 16), 1, 1)
  }
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = rng() > 0.5 ? '#f9bdd1' : '#f49cba'
    ctx.fillRect(Math.floor(rng() * 16), Math.floor(rng() * 16), 1, 1)
  }
  return toPixelTexture(canvas)
}

function makeGrassSideTexture() {
  const rng = mulberry32(102)
  const { canvas, ctx } = makeCanvas(16)
  // Dirt base
  paintNoise(ctx, 16, ['#8b5e3c', '#7c5335', '#966844', '#724b2f'], rng)
  // Pebble specks
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = rng() > 0.5 ? '#664329' : '#a97b54'
    ctx.fillRect(Math.floor(rng() * 16), 4 + Math.floor(rng() * 12), 1, 1)
  }
  // Overhanging pixel grass lip
  const grassCols = ['#659f47', '#71b150', '#7cc059', '#578d3c']
  for (let x = 0; x < 16; x++) {
    const lip = 3 + (rng() > 0.5 ? 1 : 0) + (rng() > 0.78 ? 1 : 0)
    for (let y = 0; y < lip; y++) {
      ctx.fillStyle = y === lip - 1 ? '#4d7d34' : grassCols[Math.floor(rng() * grassCols.length)]
      ctx.fillRect(x, y, 1, 1)
    }
  }
  return toPixelTexture(canvas)
}

function makeDirtTexture() {
  const rng = mulberry32(103)
  const { canvas, ctx } = makeCanvas(16)
  paintNoise(ctx, 16, ['#835737', '#764d30', '#8f613f', '#6b4429'], rng)
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = rng() > 0.5 ? '#5c3921' : '#a37550'
    ctx.fillRect(Math.floor(rng() * 16), Math.floor(rng() * 16), 1, 1)
  }
  return toPixelTexture(canvas)
}

function makeStoneTexture(mossy = false, seed = 104) {
  const rng = mulberry32(seed)
  const { canvas, ctx } = makeCanvas(16)
  paintNoise(ctx, 16, ['#9e9b95', '#8f8c86', '#aaa69f', '#827f7a'], rng)
  // Soft cobble mortar lines
  ctx.fillStyle = '#6b6862'
  ctx.fillRect(0, 5, 16, 1)
  ctx.fillRect(0, 11, 16, 1)
  ctx.fillRect(7, 0, 1, 5)
  ctx.fillRect(13, 6, 1, 5)
  ctx.fillRect(4, 12, 1, 4)
  // Subtle sunlit top edges
  ctx.fillStyle = '#bdb9b0'
  ctx.fillRect(1, 1, 5, 1)
  ctx.fillRect(8, 7, 4, 1)
  ctx.fillRect(6, 12, 5, 1)
  if (mossy) {
    const moss = ['#5b8e44', '#6da351', '#4c7938']
    for (let i = 0; i < 34; i++) {
      const mx = Math.floor(rng() * 16)
      const my = Math.floor(rng() * 16)
      if (rng() > 0.35 || my < 4 || my > 11) {
        ctx.fillStyle = moss[Math.floor(rng() * moss.length)]
        ctx.fillRect(mx, my, 1, 1)
      }
    }
  }
  return toPixelTexture(canvas)
}

function makePathStoneTexture() {
  const rng = mulberry32(105)
  const { canvas, ctx } = makeCanvas(16)
  paintNoise(ctx, 16, ['#cbbba3', '#bfa98d', '#d5c7b2', '#b39d82'], rng)
  // Hand-laid stepping pavers
  ctx.fillStyle = '#8b7a65'
  ctx.fillRect(0, 7, 16, 1)
  ctx.fillRect(0, 15, 16, 1)
  ctx.fillRect(7, 0, 1, 7)
  ctx.fillRect(14, 8, 1, 7)
  ctx.fillRect(3, 8, 1, 7)
  // Fallen blossom dust on path edges
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#f7c1d4'
    ctx.fillRect(Math.floor(rng() * 16), Math.floor(rng() * 16), 1, 1)
  }
  return toPixelTexture(canvas)
}

function makeCherryLogSideTexture() {
  const rng = mulberry32(106)
  const { canvas, ctx } = makeCanvas(16)
  paintNoise(ctx, 16, ['#4b2e35', '#3e242b', '#5a3840', '#351e24'], rng)
  // Horizontal cherry bark striations
  for (let y = 1; y < 16; y += 3) {
    ctx.fillStyle = rng() > 0.5 ? '#6d444d' : '#2e181e'
    ctx.fillRect(Math.floor(rng() * 6), y, 4 + Math.floor(rng() * 6), 1)
  }
  return toPixelTexture(canvas)
}

function makeCherryLogTopTexture() {
  const { canvas, ctx } = makeCanvas(16)
  ctx.fillStyle = '#44282f'
  ctx.fillRect(0, 0, 16, 16)
  ctx.fillStyle = '#c89b84'
  ctx.fillRect(2, 2, 12, 12)
  ctx.fillStyle = '#dfb59f'
  ctx.fillRect(3, 3, 10, 10)
  ctx.fillStyle = '#b4826b'
  ctx.fillRect(5, 5, 6, 6)
  ctx.fillStyle = '#d3a58e'
  ctx.fillRect(6, 6, 4, 4)
  ctx.fillStyle = '#9e6b56'
  ctx.fillRect(7, 7, 2, 2)
  return toPixelTexture(canvas)
}

function makeCherryLeavesTexture(variant = 0) {
  const rng = mulberry32(200 + variant * 17)
  const { canvas, ctx } = makeCanvas(16)
  const palettes = [
    ['#f8b8ce', '#f39ab9', '#fcd4e2', '#ea82a8', '#fff0f6', '#d96b94'],
    ['#f4a4c0', '#ec87ab', '#fbc8da', '#df7098', '#ffe4ef', '#ca5c86'],
  ]
  const pal = palettes[variant % palettes.length]
  // Rich dappled pixel blossoms with subtle breathing pixels
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      // Leave very few tiny peek-through holes near corners for fluffy Minecraft feel
      const edge = x === 0 || x === 15 || y === 0 || y === 15
      if (edge && rng() < 0.14) continue
      if (rng() < 0.05) continue
      ctx.fillStyle = pal[Math.floor(rng() * pal.length)]
      ctx.fillRect(x, y, 1, 1)
    }
  }
  // Tiny darker petal undersides to give blocky depth
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = '#be5a81'
    ctx.fillRect(Math.floor(rng() * 14) + 1, 10 + Math.floor(rng() * 5), 1, 1)
  }
  // Bright sunlit petal clusters
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = '#fff3f7'
    ctx.fillRect(Math.floor(rng() * 14) + 1, Math.floor(rng() * 7), 1, 1)
  }
  return toPixelTexture(canvas)
}

function makePlanksTexture() {
  const rng = mulberry32(107)
  const { canvas, ctx } = makeCanvas(16)
  const tones = ['#a9764a', '#9c6b41', '#b68355', '#8f5f37']
  for (let y = 0; y < 16; y++) {
    const isSeam = y === 3 || y === 7 || y === 11 || y === 15
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = isSeam ? '#654022' : tones[Math.floor(rng() * tones.length)]
      ctx.fillRect(x, y, 1, 1)
    }
  }
  ctx.fillStyle = '#654022'
  ctx.fillRect(5, 0, 1, 4)
  ctx.fillRect(11, 4, 1, 4)
  ctx.fillRect(3, 8, 1, 4)
  ctx.fillRect(13, 12, 1, 4)
  // Top plank highlight
  ctx.fillStyle = '#c8986b'
  ctx.fillRect(0, 0, 16, 1)
  ctx.fillRect(0, 4, 16, 1)
  ctx.fillRect(0, 8, 16, 1)
  ctx.fillRect(0, 12, 16, 1)
  return toPixelTexture(canvas)
}

function makeDarkWoodTexture() {
  const rng = mulberry32(108)
  const { canvas, ctx } = makeCanvas(16)
  paintNoise(ctx, 16, ['#5a392c', '#4e3024', '#664334', '#462a20'], rng)
  ctx.fillStyle = '#331e16'
  ctx.fillRect(0, 7, 16, 1)
  ctx.fillRect(0, 15, 16, 1)
  return toPixelTexture(canvas)
}

function makeShrineRoofTexture() {
  const rng = mulberry32(109)
  const { canvas, ctx } = makeCanvas(16)
  paintNoise(ctx, 16, ['#46364e', '#3b2c42', '#52405b', '#332539'], rng)
  for (let y = 0; y < 16; y += 4) {
    ctx.fillStyle = '#241a2a'
    ctx.fillRect(0, y + 3, 16, 1)
    ctx.fillStyle = '#685275'
    ctx.fillRect(0, y, 16, 1)
  }
  return toPixelTexture(canvas)
}

function makeLanternTexture() {
  const { canvas, ctx } = makeCanvas(16)
  ctx.fillStyle = '#3c3438'
  ctx.fillRect(0, 0, 16, 16)
  // Warm golden shoji/lantern glow inside dark iron frame
  ctx.fillStyle = '#ffcb6b'
  ctx.fillRect(3, 3, 10, 10)
  ctx.fillStyle = '#fff0b3'
  ctx.fillRect(5, 5, 6, 6)
  ctx.fillStyle = '#e59a38'
  ctx.fillRect(3, 3, 10, 1)
  ctx.fillRect(3, 12, 10, 1)
  // Delicate lattice crossbar
  ctx.fillStyle = '#5c4028'
  ctx.fillRect(7, 3, 2, 10)
  ctx.fillRect(3, 7, 10, 2)
  return toPixelTexture(canvas)
}

function makeWaterTexture() {
  const rng = mulberry32(110)
  const { canvas, ctx } = makeCanvas(16)
  paintNoise(ctx, 16, ['#4aa7d0', '#3d98c2', '#56b5dc', '#43a1ca'], rng)
  // Gentle sparkling pixel ripples
  ctx.fillStyle = '#89dcf4'
  ctx.fillRect(2, 3, 4, 1)
  ctx.fillRect(9, 7, 5, 1)
  ctx.fillRect(1, 12, 3, 1)
  ctx.fillRect(10, 13, 3, 1)
  ctx.fillStyle = '#d3f5ff'
  ctx.fillRect(3, 3, 1, 1)
  ctx.fillRect(11, 7, 2, 1)
  return toPixelTexture(canvas, { repeatX: 5, repeatY: 4 })
}

/** Custom Lumina Crystal face texture: pink, lavender & pearlescent white with engraved wing/diamond emblem. */
function makeLuminaCrystalTexture() {
  const rng = mulberry32(777)
  const { canvas, ctx } = makeCanvas(16)
  // Faceted diagonal crystal background
  const tones = ['#f7d9eb', '#e9c7f8', '#f5effd', '#dca8f0', '#f6b3d4', '#cdb4f5']
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const band = Math.floor((x + y) / 4) % tones.length
      ctx.fillStyle = rng() > 0.72 ? tones[(band + 2) % tones.length] : tones[band]
      ctx.fillRect(x, y, 1, 1)
    }
  }
  // Crisp beveled crystal frame
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 16, 1)
  ctx.fillRect(0, 0, 1, 16)
  ctx.fillStyle = '#9e5ec2'
  ctx.fillRect(0, 15, 16, 1)
  ctx.fillRect(15, 0, 1, 16)
  ctx.fillStyle = '#c483d8'
  ctx.fillRect(1, 14, 14, 1)
  ctx.fillRect(14, 1, 1, 14)

  // Engraved Lumina winged-diamond clan crest
  const crest = [
    '0000001110000000',
    '0110011211001100',
    '0011012321011000',
    '0001112321110000',
    '0000112321100000',
    '0000011211000000',
    '0000001110000000',
    '0000000100000000',
  ]
  const offsetY = 4
  crest.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx]
      if (ch === '1') ctx.fillStyle = '#73389c'
      else if (ch === '2') ctx.fillStyle = '#ff6da8'
      else if (ch === '3') ctx.fillStyle = '#fff9d6'
      else continue
      ctx.fillRect(rx, ry + offsetY, 1, 1)
    }
  })

  // Diagonal crystal glints
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(2, 2, 2, 1)
  ctx.fillRect(2, 3, 1, 1)
  ctx.fillRect(12, 12, 2, 1)
  return toPixelTexture(canvas)
}

function makeGoldTrimTexture() {
  const { canvas, ctx } = makeCanvas(16)
  ctx.fillStyle = '#e5a93c'
  ctx.fillRect(0, 0, 16, 16)
  ctx.fillStyle = '#f8d26e'
  ctx.fillRect(1, 1, 14, 14)
  ctx.fillStyle = '#c88424'
  ctx.fillRect(0, 14, 16, 2)
  ctx.fillRect(14, 0, 2, 16)
  ctx.fillStyle = '#fff1b5'
  ctx.fillRect(2, 2, 4, 2)
  return toPixelTexture(canvas)
}

function makeGrassBladeTexture() {
  const { canvas, ctx } = makeCanvas(16)
  ctx.clearRect(0, 0, 16, 16)
  const blades = [
    { x: 2, h: 7, c: '#5c9c3d' },
    { x: 4, h: 10, c: '#74b84f' },
    { x: 7, h: 12, c: '#81c758' },
    { x: 9, h: 9, c: '#66a844' },
    { x: 11, h: 11, c: '#77bc52' },
    { x: 13, h: 6, c: '#558e39' },
  ]
  blades.forEach(({ x, h, c }) => {
    ctx.fillStyle = c
    for (let i = 0; i < h; i++) {
      const sway = i > h - 3 ? (x < 8 ? -1 : 1) : 0
      ctx.fillRect(Math.max(0, Math.min(15, x + sway)), 15 - i, 1, 1)
    }
  })
  return toPixelTexture(canvas, { wrap: THREE.ClampToEdgeWrapping })
}

function makeFlowerTexture(petalColor, centerColor = '#ffd859', stemColor = '#4e8a35') {
  const { canvas, ctx } = makeCanvas(16)
  ctx.clearRect(0, 0, 16, 16)
  // Stems
  ctx.fillStyle = stemColor
  ctx.fillRect(5, 8, 1, 8)
  ctx.fillRect(4, 11, 2, 1)
  ctx.fillRect(11, 10, 1, 6)
  ctx.fillRect(10, 13, 2, 1)
  // Main flower
  ctx.fillStyle = petalColor
  ctx.fillRect(4, 4, 3, 1)
  ctx.fillRect(4, 8, 3, 1)
  ctx.fillRect(3, 5, 1, 3)
  ctx.fillRect(7, 5, 1, 3)
  ctx.fillRect(4, 5, 3, 3)
  ctx.fillStyle = centerColor
  ctx.fillRect(5, 6, 1, 1)
  // Secondary small bud
  ctx.fillStyle = petalColor
  ctx.fillRect(10, 7, 3, 3)
  ctx.fillStyle = centerColor
  ctx.fillRect(11, 8, 1, 1)
  return toPixelTexture(canvas, { wrap: THREE.ClampToEdgeWrapping })
}

function makePetalTexture() {
  const { canvas, ctx } = makeCanvas(8)
  ctx.clearRect(0, 0, 8, 8)
  ctx.fillStyle = '#ffd6e6'
  ctx.fillRect(2, 1, 4, 5)
  ctx.fillRect(1, 2, 6, 3)
  ctx.fillStyle = '#f58fb3'
  ctx.fillRect(3, 3, 3, 3)
  ctx.fillRect(5, 2, 1, 2)
  return toPixelTexture(canvas, { wrap: THREE.ClampToEdgeWrapping })
}

/** Woven Lumina Clan flag texture incorporating real /logo.webp & /lumina.webp when loaded. */
function makeClanFlagTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 160
  const ctx = canvas.getContext('2d')

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true

  let logoImg = null
  let mascotImg = null

  const draw = () => {
    // Rich dusk-plum & sakura gradient cloth banner
    const grad = ctx.createLinearGradient(0, 0, 256, 160)
    grad.addColorStop(0, '#1e1633')
    grad.addColorStop(0.5, '#2b2048')
    grad.addColorStop(1, '#1a2d36')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 160)

    // Gold & cherry blossom woven borders
    ctx.fillStyle = '#e5a93c'
    ctx.fillRect(0, 0, 256, 10)
    ctx.fillRect(0, 150, 256, 10)
    ctx.fillStyle = '#f59ab9'
    ctx.fillRect(0, 10, 256, 6)
    ctx.fillRect(0, 144, 256, 6)
    ctx.fillStyle = '#45c97a'
    ctx.fillRect(0, 16, 12, 128)
    ctx.fillRect(244, 16, 12, 128)

    if (mascotImg) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(64, 80, 42, 0, Math.PI * 2)
      ctx.fillStyle = '#0c1020'
      ctx.fill()
      ctx.lineWidth = 4
      ctx.strokeStyle = '#ffcb45'
      ctx.stroke()
      ctx.clip()
      ctx.drawImage(mascotImg, 24, 40, 80, 80)
      ctx.restore()
    } else {
      ctx.fillStyle = '#f9bdd1'
      ctx.fillRect(44, 60, 40, 40)
    }

    if (logoImg) {
      ctx.drawImage(logoImg, 114, 52, 122, 46)
    } else {
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 28px monospace'
      ctx.fillText('LUMINA', 122, 86)
    }

    ctx.fillStyle = '#ffd8e8'
    ctx.font = 'bold 11px monospace'
    ctx.fillText('BYTE BASH BLITZ', 120, 116)
    tex.needsUpdate = true
  }

  draw()

  const loadAsset = (src, cb) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      cb(img)
      draw()
    }
    img.src = src
  }

  loadAsset('/logo.webp', (img) => {
    logoImg = img
  })
  loadAsset('/lumina.webp', (img) => {
    mascotImg = img
  })

  return tex
}

/** Minecraft-style progressive pixel crack overlays (stage 1..5). */
function makeCrackStageTexture(stage) {
  const { canvas, ctx } = makeCanvas(16)
  ctx.clearRect(0, 0, 16, 16)
  const strokes = [
    [[7, 7], [8, 7], [8, 8], [7, 9]],
    [[6, 6], [6, 7], [9, 6], [9, 8], [6, 10], [8, 10]],
    [[5, 4], [5, 5], [10, 5], [11, 7], [10, 9], [5, 11], [9, 12], [7, 13]],
    [[3, 3], [4, 4], [11, 3], [12, 5], [12, 8], [13, 10], [4, 12], [3, 10], [11, 13], [6, 14]],
    [[2, 1], [3, 2], [13, 2], [14, 4], [1, 6], [2, 8], [14, 12], [1, 13], [5, 15], [12, 15], [8, 1], [8, 2]],
  ]
  for (let s = 0; s < stage; s++) {
    ctx.fillStyle = s >= 3 ? '#2c1138' : '#4a205c'
    strokes[s].forEach(([px, py]) => {
      ctx.fillRect(px, py, 1, 1)
      if (s >= 2) {
        ctx.fillStyle = '#fff5fc'
        ctx.fillRect(Math.min(15, px + 1), py, 1, 1)
        ctx.fillStyle = s >= 3 ? '#2c1138' : '#4a205c'
      }
    })
  }
  return toPixelTexture(canvas, { wrap: THREE.ClampToEdgeWrapping })
}

function makeChestFrontTexture() {
  const { canvas, ctx } = makeCanvas(16)
  ctx.fillStyle = '#8b572d'
  ctx.fillRect(0, 0, 16, 16)
  // Dark wooden rim
  ctx.fillStyle = '#4e2f18'
  ctx.fillRect(0, 0, 16, 2)
  ctx.fillRect(0, 14, 16, 2)
  ctx.fillRect(0, 0, 2, 16)
  ctx.fillRect(14, 0, 2, 16)
  ctx.fillRect(0, 5, 16, 2)
  // Subtle wood planks
  ctx.fillStyle = '#9c6639'
  ctx.fillRect(2, 2, 12, 3)
  ctx.fillRect(2, 7, 12, 7)
  // Gold lock clasp
  ctx.fillStyle = '#d49a2a'
  ctx.fillRect(6, 4, 4, 5)
  ctx.fillStyle = '#ffe078'
  ctx.fillRect(7, 5, 2, 3)
  return toPixelTexture(canvas, { wrap: THREE.ClampToEdgeWrapping })
}

function makeCraftingTopTexture() {
  const { canvas, ctx } = makeCanvas(16)
  ctx.fillStyle = '#a06a3f'
  ctx.fillRect(0, 0, 16, 16)
  ctx.fillStyle = '#5c381f'
  ctx.fillRect(0, 0, 16, 1)
  ctx.fillRect(0, 15, 16, 1)
  ctx.fillRect(0, 0, 1, 16)
  ctx.fillRect(15, 0, 1, 16)
  // 3×3 crafting grid slots!
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = '#4b2d18'
      ctx.fillRect(2 + c * 4, 2 + r * 4, 3, 3)
      ctx.fillStyle = '#c89568'
      ctx.fillRect(2 + c * 4, 2 + r * 4, 2, 2)
    }
  }
  return toPixelTexture(canvas, { wrap: THREE.ClampToEdgeWrapping })
}

/** Create shared pixel-art texture bundle + dispose helper. */
export function createVoxelTextureSet() {
  const textures = {
    grassTop: makeGrassTopTexture(),
    grassSide: makeGrassSideTexture(),
    dirt: makeDirtTexture(),
    stone: makeStoneTexture(false, 104),
    mossyStone: makeStoneTexture(true, 114),
    pathStone: makePathStoneTexture(),
    cherryLogSide: makeCherryLogSideTexture(),
    cherryLogTop: makeCherryLogTopTexture(),
    cherryLeavesA: makeCherryLeavesTexture(0),
    cherryLeavesB: makeCherryLeavesTexture(1),
    planks: makePlanksTexture(),
    darkWood: makeDarkWoodTexture(),
    shrineRoof: makeShrineRoofTexture(),
    lantern: makeLanternTexture(),
    water: makeWaterTexture(),
    luminaCrystal: makeLuminaCrystalTexture(),
    goldTrim: makeGoldTrimTexture(),
    grassBlade: makeGrassBladeTexture(),
    flowerPink: makeFlowerTexture('#f79ec0', '#fff0b3'),
    flowerWhite: makeFlowerTexture('#fff4f7', '#ffd35a'),
    flowerGold: makeFlowerTexture('#ffcf56', '#7b4a1e'),
    petal: makePetalTexture(),
    clanFlag: makeClanFlagTexture(),
    chestFront: makeChestFrontTexture(),
    craftingTop: makeCraftingTopTexture(),
    crack1: makeCrackStageTexture(1),
    crack2: makeCrackStageTexture(2),
    crack3: makeCrackStageTexture(3),
    crack4: makeCrackStageTexture(4),
    crack5: makeCrackStageTexture(5),
  }

  return {
    textures,
    dispose() {
      Object.values(textures).forEach((t) => t?.dispose?.())
    },
  }
}
