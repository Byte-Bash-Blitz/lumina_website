/**
 * Deterministic voxel world layout & collision map shared by:
 * - buildWorld.js (rendering)
 * - LuminaCraftEngine.js (player walking, jumping, gravity, camera collision)
 * - voxelCharacters.js (Lumina Cat patrol waypoints)
 */

export const WORLD_RADIUS = 23
export const WATER_LEVEL = 1.78
export const CRYSTAL_POS = { x: 0, y: 5.5, z: -2 }
export const SHRINE_CENTER = { x: 0, z: -2 }
export const SPAWN_POS = { x: 0, y: 2.0, z: 16.5 }
export const PLAYER_INTERACT_RANGE = 3.15 // Must stand on shrine dais beside crystal/chest!
export const MONUMENT_PLAZA_CENTER = { x: 11.5, z: -2.5 }
export const GAZEBO_CENTER = { x: -11, z: 1.5 }

/** Deterministic hash in [0, 1). */
export function hash2(x, z, seed = 0) {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123
  return n - Math.floor(n)
}

/** Check whether (x, z) lies inside the main pond / stream basin. */
export function isPond(x, z) {
  // Curved natural pond sweeping across the meadow between Spawn and Shrine
  const mainBasin =
    Math.pow((x - 1.5) / 11.2, 2) + Math.pow((z - 7.1 + Math.sin(x * 0.24) * 1.35) / 3.1, 2) < 1.0
  const westCove = Math.pow((x + 8.5) / 4.2, 2) + Math.pow((z - 8.0) / 2.9, 2) < 1.0
  return mainBasin || westCove
}

/** Check whether (x, z) lies on the main arched wooden bridge. */
export function getBridgeSurfaceY(x, z) {
  // Main bridge along X in [-1.8, 1.8], Z in [3.2, 10.6]
  if (Math.abs(x) <= 1.85 && z >= 3.2 && z <= 10.6) {
    const t = (z - 3.2) / (10.6 - 3.2) // 0..1
    const arch = Math.sin(t * Math.PI) * 0.85
    return 2.15 + arch
  }
  // West stepping bridge near gazebo: X in [-10.6, -7.8], Z in [5.4, 10.6]
  if (x >= -10.8 && x <= -7.6 && z >= 5.2 && z <= 10.6) {
    const t = (z - 5.2) / (10.6 - 5.2)
    return 2.08 + Math.sin(t * Math.PI) * 0.42
  }
  return null
}

/** Check whether (x, z) lies along one of the hand-laid stone paths. */
export function isPath(x, z) {
  // Spawn plaza circle
  if (Math.hypot(x, z - 16.5) < 3.6) return true
  // Main avenue from spawn to bridge & bridge to shrine
  if (Math.abs(x) <= 1.8 && z >= 1.5 && z <= 16.5) return true
  // Shrine circular courtyard
  const dShrine = Math.hypot(x - SHRINE_CENTER.x, z - SHRINE_CENTER.z)
  if (dShrine <= 5.2) return true
  // West path to sakura gazebo
  if (Math.abs(z - (1.2 + Math.sin((x + 5) * 0.35) * 0.6)) <= 1.25 && x >= -11 && x <= -4) return true
  if (Math.hypot(x - GAZEBO_CENTER.x, z - GAZEBO_CENTER.z) <= 3.1) return true
  // West connecting trail from spawn left side to west bridge
  if (z >= 10.2 && z <= 13.5 && x >= -9.8 && x <= -1.2 && Math.abs(z - 12.1) <= 1.2) return true
  // East path to monument foundation plaza
  if (Math.abs(z + 2.2) <= 1.25 && x >= 4 && x <= 11.5) return true
  if (Math.hypot(x - MONUMENT_PLAZA_CENTER.x, z - MONUMENT_PLAZA_CENTER.z) <= 3.5) return true
  return false
}

/** Integer voxel terrain surface height for solid ground (excluding bridge decks). */
export function getTerrainHeight(x, z) {
  const ix = Math.round(x)
  const iz = Math.round(z)

  // Spawn terrace flat overlook
  if (Math.hypot(ix, iz - 16.5) < 4.5) return 2

  // Central shrine stepped dais
  const dShrine = Math.max(Math.abs(ix - SHRINE_CENTER.x), Math.abs(iz - SHRINE_CENTER.z))
  if (dShrine <= 1.4) return 4
  if (dShrine <= 3.2) return 3
  if (Math.hypot(ix - SHRINE_CENTER.x, iz - SHRINE_CENTER.z) <= 5.8) return 2

  // West gazebo & east monument plazas stay flat
  if (Math.hypot(ix - GAZEBO_CENTER.x, iz - GAZEBO_CENTER.z) <= 4.2) return 2
  if (Math.hypot(ix - MONUMENT_PLAZA_CENTER.x, iz - MONUMENT_PLAZA_CENTER.z) <= 4.5) return 2

  // Keep stone paths clean and level
  if (isPath(ix, iz) && !isPond(ix, iz)) return 2

  // Pond carved down cleanly beneath water surface
  if (isPond(ix, iz)) return 0

  // Gentle meadow terrace rising softly toward perimeter cherry hills
  const dist = Math.hypot(ix, iz)
  const ripple = Math.sin(ix * 0.19) * Math.cos(iz * 0.17) * 0.65
  if (dist < 14) return 2
  if (dist < 18.5) return ripple > 0.15 ? 3 : 2
  if (dist < 22) {
    // Keep north view window slightly lower so the distant Lumina Kingdom shines!
    if (iz < -15 && Math.abs(ix) < 12) return 2
    return ripple > 0.0 ? 4 : 3
  }
  if (iz < -16 && Math.abs(ix) < 13) return 2
  return 4 + (hash2(ix, iz, 3) > 0.45 ? 1 : 0)
}

/** Smooth foot height used by physics (includes bridges and shallow pond floor). */
export function getWalkableSurfaceY(x, z) {
  const bridgeY = getBridgeSurfaceY(x, z)
  if (bridgeY !== null) return bridgeY

  const ix = Math.round(x)
  const iz = Math.round(z)
  const ground = getTerrainHeight(ix, iz)
  // Top face of block at integer height `ground` sits at `ground + 0.5`?
  // Convention: each voxel block center sits at integer Y, so top face = ground + 0.5!
  // We treat `surfaceY` as exact world top coordinate = ground.
  return ground
}

/** Surface material category for footstep SFX & particle color. */
export function getFootstepSurface(x, z) {
  if (getBridgeSurfaceY(x, z) !== null) return 'wood'
  if (isPond(Math.round(x), Math.round(z))) return 'water'
  if (isPath(x, z)) return 'stone'
  return 'grass'
}

/** Curated handcrafted cherry blossom tree placements (framing views without blocking the main sightline!). */
export const TREE_PLACEMENTS = [
  // Flanking spawn overlook
  { x: -7.5, z: 16.5, scale: 1.08, variant: 0 },
  { x: 7.8, z: 17.0, scale: 1.0, variant: 1 },
  { x: -13.5, z: 14.0, scale: 1.15, variant: 1 },
  { x: 13.8, z: 13.2, scale: 1.1, variant: 0 },
  // Pondside framing trees
  { x: -13.2, z: 6.2, scale: 0.95, variant: 0 },
  { x: 13.2, z: 6.4, scale: 1.08, variant: 1 },
  // Shrine arch framing (left & right — keeps north kingdom wide open!)
  { x: -6.8, z: -3.2, scale: 1.12, variant: 0 },
  { x: 6.8, z: -3.6, scale: 1.0, variant: 1 },
  { x: -16.5, z: -1.5, scale: 1.2, variant: 1 },
  { x: 19.6, z: 2.2, scale: 1.05, variant: 0 },
  // Back ridge cherry grove framing the distant kingdom valley
  { x: -13.8, z: -12.5, scale: 1.22, variant: 0 },
  { x: -6.2, z: -14.2, scale: 1.02, variant: 1 },
  { x: 6.5, z: -14.0, scale: 1.06, variant: 0 },
  { x: 14.8, z: -11.8, scale: 1.18, variant: 1 },
  { x: -19.0, z: -9.0, scale: 1.12, variant: 0 },
  { x: 18.8, z: -8.5, scale: 1.08, variant: 1 },
]

/** Static cylindrical/box colliders (trunk posts, shrine pillars, altar plinth, gazebo pillars, lamp posts). */
export function buildSolidColliders() {
  const colliders = []

  // Tree trunks
  TREE_PLACEMENTS.forEach((t) => {
    colliders.push({ x: t.x, z: t.z, r: 0.72, topY: getTerrainHeight(t.x, t.z) + 5.0 })
  })

  // Shrine corner lantern pillars (4 around the dais)
  const shrineCorners = [
    { x: -3.2, z: -5.2 },
    { x: 3.2, z: -5.2 },
    { x: -3.2, z: 1.2 },
    { x: 3.2, z: 1.2 },
  ]
  shrineCorners.forEach((p) => {
    colliders.push({ x: p.x, z: p.z, r: 0.58, topY: 7.5 })
  })

  // Crystal pedestal column in center of shrine + crafting table beside it
  colliders.push({ x: SHRINE_CENTER.x, z: SHRINE_CENTER.z, r: 0.85, topY: 4.8 })
  colliders.push({ x: -2.25, z: -0.85, r: 0.72, topY: 4.1 })

  // West sakura gazebo corner posts
  ;[
    [-2.4, -2.4],
    [2.4, -2.4],
    [-2.4, 2.4],
    [2.4, 2.4],
  ].forEach(([dx, dz]) => {
    colliders.push({
      x: GAZEBO_CENTER.x + dx,
      z: GAZEBO_CENTER.z + dz,
      r: 0.36,
      topY: 5.8,
    })
  })

  // Roadside lamp posts along main avenue
  LANTERN_POSITIONS.forEach((p) => {
    colliders.push({ x: p.x, z: p.z, r: 0.35, topY: 5.0 })
  })

  return colliders
}

export const LANTERN_POSITIONS = [
  { x: -2.4, z: 13.8 },
  { x: 2.4, z: 13.8 },
  { x: -2.4, z: 10.6 },
  { x: 2.4, z: 10.6 },
  { x: -2.4, z: 3.0 },
  { x: 2.4, z: 3.0 },
  { x: 7.5, z: -3.8 },
  { x: -7.5, z: 2.8 },
]

/** Resolve horizontal collision against solid colliders, bridge side railings & island boundary. */
export function resolveWorldCollision(x, z, playerY, radius, colliders, prevX = x) {
  let nx = x
  let nz = z

  // Keep player on the meadow island
  const dist = Math.hypot(nx, nz)
  const maxR = WORLD_RADIUS - 1.2
  if (dist > maxR) {
    const scale = maxR / dist
    nx *= scale
    nz *= scale
  }

  // Solid wooden side railings on Main Arched Bridge (visual rails at x = ±1.75, z = 3.2..10.61)
  if (nz >= 3.15 && nz <= 10.65) {
    const mainHalfInner = 1.75 - 0.12 - radius // ~1.27m safe inner lane
    if (playerY >= 1.55) {
      // Coming from ON the bridge: never let player walk or hop off either wooden rail!
      if (Math.abs(prevX) <= 1.75 && Math.abs(nx) > mainHalfInner) {
        nx = Math.sign(nx) * mainHalfInner
      }
      // Coming from OUTSIDE (bank/water): block walking sideways through the railing
      else if (Math.abs(prevX) > 1.75 && Math.abs(nx) < 1.75 + 0.12 + radius) {
        nx = Math.sign(prevX) * (1.75 + 0.12 + radius)
      }
    }
  }

  // Solid wooden side railings on West Side Bridge (visual rails at x = -10.65 & -7.75, z = 5.2..10.61)
  if (nz >= 5.15 && nz <= 10.65) {
    const westMin = -10.65 + 0.12 + radius // -10.17
    const westMax = -7.75 - 0.12 - radius // -8.23
    if (playerY >= 1.55) {
      if (prevX >= -10.65 && prevX <= -7.75) {
        if (nx < westMin) nx = westMin
        if (nx > westMax) nx = westMax
      } else if (prevX < -10.65 && nx > -10.65 - 0.12 - radius) {
        nx = -10.65 - 0.12 - radius
      } else if (prevX > -7.75 && nx < -7.75 + 0.12 + radius) {
        nx = -7.75 + 0.12 + radius
      }
    }
  }

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i]
    if (playerY > c.topY) continue
    const dx = nx - c.x
    const dz = nz - c.z
    const minDist = radius + c.r
    const dSq = dx * dx + dz * dz
    if (dSq < minDist * minDist) {
      const d = Math.sqrt(dSq) || 0.001
      const push = minDist - d
      nx += (dx / d) * push
      nz += (dz / d) * push
    }
  }

  return { x: nx, z: nz }
}

/** Waypoints for Lumina Cat guiding the player from Spawn -> Bridge -> Shrine. */
export const CAT_GUIDE_WAYPOINTS = [
  { x: 1.0, z: 14.2, msg: 'Follow the stone path with me!' },
  { x: 0.7, z: 8.8, msg: 'Cross the arched bridge.' },
  { x: 0.9, z: 3.0, msg: 'Step onto the shrine dais ahead.' },
  { x: 2.0, z: -0.6, msg: 'Mine the crystal right here!' },
]

/** Gentle ambient meadow patrol spots for when the player explores. */
export const CAT_PATROL_SPOTS = [
  { x: 2.1, z: -0.6 },
  { x: -2.2, z: -0.4 },
  { x: -7.8, z: 2.2 },
  { x: 8.5, z: -2.1 },
  { x: 0.6, z: 13.0 },
]
