import * as THREE from 'three'
import {
  CRYSTAL_POS,
  GAZEBO_CENTER,
  LANTERN_POSITIONS,
  MONUMENT_PLAZA_CENTER,
  SHRINE_CENTER,
  TREE_PLACEMENTS,
  WATER_LEVEL,
  WORLD_RADIUS,
  getBridgeSurfaceY,
  getTerrainHeight,
  hash2,
  isPath,
  isPond,
} from './worldData'

/**
 * Helper to create a shared InstancedMesh from a list of transforms (and optional colors).
 */
function buildInstanced(geometry, material, matrices, { castShadow = false, receiveShadow = false, colors = null } = {}) {
  if (!matrices.length) return null
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
  for (let i = 0; i < matrices.length; i++) {
    mesh.setMatrixAt(i, matrices[i])
    if (colors && colors[i]) {
      mesh.setColorAt(i, colors[i])
    }
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.castShadow = castShadow
  mesh.receiveShadow = receiveShadow
  return mesh
}

function makeMat4(x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz))
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz))
  return m
}

/** Smooth sunset sky dome shader (peach horizon -> blush sakura -> soft lavender twilight). */
function createSunsetSky() {
  const skyGeo = new THREE.SphereGeometry(145, 24, 16)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#5a78b4') },
      uMidColor: { value: new THREE.Color('#d99bb5') },
      uHorizonColor: { value: new THREE.Color('#ffd3a6') },
      uSunDir: { value: new THREE.Vector3(-0.34, 0.24, -0.91).normalize() },
      uSunColor: { value: new THREE.Color('#fff2cc') },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, -0.2, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.78, h));
        // Below horizon warm haze
        col = mix(vec3(0.84, 0.69, 0.68), col, smoothstep(-0.18, 0.04, h));
        // Gentle warm solar halo (tasteful, never blown-out)
        float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 22.0) * 0.26;
        col += vec3(1.0, 0.78, 0.66) * pow(sunAmt, 5.0) * 0.12;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const sky = new THREE.Mesh(skyGeo, skyMat)
  return sky
}

/** Add wind-sway vertex distortion to cross-billboarded grass & flower blades. */
function makeFoliageMaterial(texture, windStrength = 0.09) {
  const mat = new THREE.MeshLambertMaterial({
    map: texture,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  })
  const uTime = { value: 0 }
  mat.userData.uTime = uTime
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime
    shader.uniforms.uWind = { value: windStrength }
    shader.vertexShader =
      `uniform float uTime;\nuniform float uWind;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayMask = smoothstep(0.0, 1.0, uv.y);
        float worldPhase = position.x * 0.7 + position.z * 0.5;
        #ifdef USE_INSTANCING
          worldPhase += instanceMatrix[3][0] * 0.42 + instanceMatrix[3][2] * 0.37;
        #endif
        transformed.x += sin(uTime * 1.9 + worldPhase) * uWind * swayMask;
        transformed.z += cos(uTime * 1.45 + worldPhase * 0.8) * uWind * 0.55 * swayMask;
        `
      )
  }
  return mat
}

export function buildLuminaWorld(scene, textures, quality = 'high') {
  const group = new THREE.Group()
  scene.add(group)

  const disposables = []
  const trackGeo = (g) => {
    disposables.push(g)
    return g
  }
  const trackMat = (m) => {
    disposables.push(m)
    return m
  }

  // Atmospheric sunset fog — blends distant mountains & kingdom naturally
  scene.fog = new THREE.Fog('#e8b8bd', 36, 128)
  scene.background = new THREE.Color('#e8b8bd')

  // Sky dome + crisp blocky Minecraft voxel sun
  const sky = createSunsetSky()
  group.add(sky)
  trackGeo(sky.geometry)
  trackMat(sky.material)

  const sunGroup = new THREE.Group()
  sunGroup.position.set(-40, 29, -108)
  const sunCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(11, 11, 2)),
    trackMat(new THREE.MeshBasicMaterial({ color: '#fff5d1', fog: false }))
  )
  const sunRim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(15, 15, 1.2)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffd08a',
        transparent: true,
        opacity: 0.35,
        fog: false,
      })
    )
  )
  sunRim.position.z = -0.8
  sunGroup.add(sunCore, sunRim)
  sunGroup.lookAt(0, 6, 0)
  group.add(sunGroup)

  // Shared materials
  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1))
  const grassSideMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.grassSide }))
  const grassTopMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.grassTop }))
  const dirtMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.dirt }))
  const grassBlockMats = [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat]

  const stoneMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.stone }))
  const mossyStoneMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.mossyStone }))
  const pathStoneMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.pathStone }))
  const planksMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.planks }))
  const darkWoodMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.darkWood }))
  const shrineRoofMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.shrineRoof }))
  const goldTrimMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.goldTrim }))
  const cherryLogSideMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.cherryLogSide }))
  const cherryLogTopMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.cherryLogTop }))
  const cherryLogMats = [
    cherryLogSideMat,
    cherryLogSideMat,
    cherryLogTopMat,
    cherryLogTopMat,
    cherryLogSideMat,
    cherryLogSideMat,
  ]
  const cherryLeafMatA = trackMat(
    new THREE.MeshLambertMaterial({
      map: textures.cherryLeavesA,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    })
  )
  const cherryLeafMatB = trackMat(
    new THREE.MeshLambertMaterial({
      map: textures.cherryLeavesB,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    })
  )
  const lanternMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.lantern,
      emissive: new THREE.Color('#ffaa44'),
      emissiveMap: textures.lantern,
      emissiveIntensity: 0.65,
      roughness: 0.85,
    })
  )

  const enableShadows = quality !== 'low'

  // 1) VOXEL TERRAIN (with interior culling for super low instance counts!)
  const grassMats = []
  const dirtMats = []
  const stoneMats = []
  const mossyMats = []
  const pathMats = []

  const grassSpots = []
  const flowerSpots = []

  for (let iz = -WORLD_RADIUS; iz <= WORLD_RADIUS; iz++) {
    for (let ix = -WORLD_RADIUS; ix <= WORLD_RADIUS; ix++) {
      const dist = Math.hypot(ix, iz)
      if (dist > WORLD_RADIUS + 0.35) continue

      const h = getTerrainHeight(ix, iz)
      const pond = isPond(ix, iz)
      const path = isPath(ix, iz)
      const dShrine = Math.max(Math.abs(ix - SHRINE_CENTER.x), Math.abs(iz - SHRINE_CENTER.z))
      const onShrine = dShrine <= 3.2
      const onGazebo = Math.hypot(ix - GAZEBO_CENTER.x, iz - GAZEBO_CENTER.z) <= 3.1
      const onMonument = Math.hypot(ix - MONUMENT_PLAZA_CENTER.x, iz - MONUMENT_PLAZA_CENTER.z) <= 3.3

      // Top block at (ix, h - 0.5, iz) -> exact surface top at y = h
      if (onShrine) {
        if (dShrine <= 1.4 || hash2(ix, iz, 9) > 0.35) stoneMats.push(makeMat4(ix, h - 0.5, iz))
        else mossyMats.push(makeMat4(ix, h - 0.5, iz))
      } else if (onMonument) {
        if (Math.hypot(ix - MONUMENT_PLAZA_CENTER.x, iz - MONUMENT_PLAZA_CENTER.z) < 2.2) {
          stoneMats.push(makeMat4(ix, h - 0.5, iz))
        } else {
          pathMats.push(makeMat4(ix, h - 0.5, iz))
        }
      } else if (onGazebo) {
        stoneMats.push(makeMat4(ix, h - 0.5, iz))
      } else if (path && !pond) {
        if (hash2(ix, iz, 5) > 0.8) mossyMats.push(makeMat4(ix, h - 0.5, iz))
        else pathMats.push(makeMat4(ix, h - 0.5, iz))
      } else if (pond) {
        // Sandy/mossy pond bed
        if (hash2(ix, iz, 7) > 0.5) dirtMats.push(makeMat4(ix, h - 0.5, iz))
        else mossyMats.push(makeMat4(ix, h - 0.5, iz))
      } else {
        grassMats.push(makeMat4(ix, h - 0.5, iz))
        // Populate swaying grass tufts & wildflowers organically (leaving paths clear)
        const density = quality === 'low' ? 0.58 : 0.42
        const rVal = hash2(ix, iz, 21)
        const nearTree = TREE_PLACEMENTS.some((t) => Math.hypot(t.x - ix, t.z - iz) < 1.15)
        if (!nearTree && h >= 2) {
          if (rVal > density) {
            grassSpots.push({ x: ix, y: h, z: iz })
          }
          const fVal = hash2(ix, iz, 42)
          if (fVal > (quality === 'low' ? 0.91 : 0.84)) {
            flowerSpots.push({ x: ix, y: h, z: iz, type: Math.floor(hash2(ix, iz, 88) * 3) })
          }
        }
      }

      // Exposed side dirt skirt around steps, pond banks, and island rim
      const neighbors = [
        getTerrainHeight(ix + 1, iz),
        getTerrainHeight(ix - 1, iz),
        getTerrainHeight(ix, iz + 1),
        getTerrainHeight(ix, iz - 1),
      ]
      const minNeighbor = dist > WORLD_RADIUS - 1.2 ? -3 : Math.min(...neighbors)
      const isIslandRim = dist > WORLD_RADIUS - 1.2
      for (let fy = h - 1; fy >= Math.max(isIslandRim ? -3 : minNeighbor, -3); fy--) {
        if (onShrine && fy >= 2) {
          mossyMats.push(makeMat4(ix, fy - 0.5, iz))
        } else if (isIslandRim && fy <= -1) {
          stoneMats.push(makeMat4(ix, fy - 0.5, iz))
        } else {
          dirtMats.push(makeMat4(ix, fy - 0.5, iz))
        }
      }
    }
  }

  // Tapered underside rock cone for main floating meadow so looking up from sky feels grounded
  for (let iz = -WORLD_RADIUS; iz <= WORLD_RADIUS; iz += 2) {
    for (let ix = -WORLD_RADIUS; ix <= WORLD_RADIUS; ix += 2) {
      const dist = Math.hypot(ix, iz)
      if (dist > WORLD_RADIUS - 2) continue
      const depth = Math.floor((1 - dist / WORLD_RADIUS) * 7)
      if (depth > 0) {
        stoneMats.push(makeMat4(ix, -2.5 - depth * 0.5, iz, 2, depth + 1, 2))
      }
    }
  }

  ;[
    [grassBlockMats, grassMats, true, true],
    [dirtMat, dirtMats, false, true],
    [stoneMat, stoneMats, enableShadows, true],
    [mossyStoneMat, mossyMats, false, true],
    [pathStoneMat, pathMats, false, true],
  ].forEach(([mat, list, cast, recv]) => {
    const mesh = buildInstanced(unitBox, mat, list, { castShadow: cast, receiveShadow: recv })
    if (mesh) group.add(mesh)
  })

  // 2) SWAYING GRASS & WILDFLOWERS (cross quads with wind vertex shader)
  const crossGeo = trackGeo(new THREE.BufferGeometry())
  {
    const w = 0.42
    const h = 0.62
    const positions = new Float32Array([
      -w, 0, -w,  w, 0,  w,  w, h,  w,
      -w, 0, -w,  w, h,  w, -w, h, -w,
      -w, 0,  w,  w, 0, -w,  w, h, -w,
      -w, 0,  w,  w, h, -w, -w, h,  w,
    ])
    const uvs = new Float32Array([
      0, 0, 1, 0, 1, 1,
      0, 0, 1, 1, 0, 1,
      0, 0, 1, 0, 1, 1,
      0, 0, 1, 1, 0, 1,
    ])
    crossGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    crossGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    crossGeo.computeVertexNormals()
  }

  const grassFoliageMat = trackMat(makeFoliageMaterial(textures.grassBlade, 0.085))
  const flowerMats = [
    trackMat(makeFoliageMaterial(textures.flowerPink, 0.075)),
    trackMat(makeFoliageMaterial(textures.flowerWhite, 0.075)),
    trackMat(makeFoliageMaterial(textures.flowerGold, 0.075)),
  ]

  const grassTuftMatrices = grassSpots.map((s) =>
    makeMat4(
      s.x + (hash2(s.x, s.z, 31) - 0.5) * 0.45,
      s.y,
      s.z + (hash2(s.x, s.z, 32) - 0.5) * 0.45,
      0.75 + hash2(s.x, s.z, 33) * 0.45,
      0.65 + hash2(s.x, s.z, 34) * 0.65,
      0.75 + hash2(s.x, s.z, 33) * 0.45,
      hash2(s.x, s.z, 35) * Math.PI
    )
  )
  const grassMesh = buildInstanced(crossGeo, grassFoliageMat, grassTuftMatrices)
  if (grassMesh) group.add(grassMesh)

  const flowerBuckets = [[], [], []]
  flowerSpots.forEach((s) => {
    flowerBuckets[s.type].push(
      makeMat4(
        s.x + (hash2(s.x, s.z, 51) - 0.5) * 0.45,
        s.y,
        s.z + (hash2(s.x, s.z, 52) - 0.5) * 0.45,
        0.95,
        0.95,
        0.95,
        hash2(s.x, s.z, 53) * Math.PI
      )
    )
  })
  flowerBuckets.forEach((bucket, idx) => {
    const fm = buildInstanced(crossGeo, flowerMats[idx], bucket)
    if (fm) group.add(fm)
  })

  // 3) HANDCRAFTED CHERRY BLOSSOM TREES (seamless leaning trunks + lush canopies + petal carpets)
  const trunkMats = []
  const leavesAMats = []
  const leavesBMats = []
  const petalCarpetMats = []

  const carpetGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.05, 0.45))
  const carpetMat = trackMat(new THREE.MeshLambertMaterial({ color: '#f7bdd2' }))

  TREE_PLACEMENTS.forEach((tree, tIdx) => {
    const baseY = getTerrainHeight(tree.x, tree.z)
    const leanDir = tIdx % 2 === 0 ? 1 : -1
    const height = Math.round(4 + tree.scale * 1.9)

    // Smooth overlapping gentle bend (zero visible flat stump gap!)
    for (let y = 0; y < height; y++) {
      const leanT = Math.max(0, (y - 1) / Math.max(1, height - 2))
      const tx = tree.x + leanDir * leanT * 0.42
      const tz = tree.z + (tIdx % 3 === 0 ? 1 : -1) * leanT * 0.24
      trunkMats.push(makeMat4(tx, baseY + y + 0.5, tz, 0.96, 1.06, 0.96))
    }

    // Thick drooping blossom canopy anchored solidly over upper trunk
    const cx = tree.x + leanDir * 0.42
    const cz = tree.z + (tIdx % 3 === 0 ? 1 : -1) * 0.24
    const cy = baseY + height - 1
    const radius = tree.scale > 1.1 ? 3 : 2

    for (let dy = -1; dy <= 2; dy++) {
      const layerR = dy === 2 ? Math.max(1, radius - 1) : dy === -1 ? radius : radius
      for (let dz = -layerR; dz <= layerR; dz++) {
        for (let dx = -layerR; dx <= layerR; dx++) {
          const d = Math.abs(dx) + Math.abs(dz)
          if (d > layerR + (dy === 0 ? 1 : 0)) continue
          if (dy === 2 && Math.abs(dx) === layerR && Math.abs(dz) === layerR) continue
          if (dy === -1 && hash2(dx + tIdx, dz, 71) > 0.38) continue // natural hanging drapes!
          if (dy === 0 && d === layerR + 1 && hash2(dx, dz + tIdx, 72) > 0.55) continue
          const target =
            (tree.variant + (hash2(dx + tIdx, dz + dy, 73) > 0.5 ? 0 : 1)) % 2 === 0
              ? leavesAMats
              : leavesBMats
          target.push(makeMat4(cx + dx, cy + dy + 0.5, cz + dz))
        }
      }
    }

    // Fallen cherry petal carpet tufts around the tree base
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + hash2(i, tIdx, 91) * 0.5
      const rad = 1.1 + hash2(i, tIdx, 92) * 2.5
      const px = Math.round(tree.x + Math.cos(ang) * rad)
      const pz = Math.round(tree.z + Math.sin(ang) * rad)
      if (!isPond(px, pz) && !isPath(px, pz)) {
        const py = getTerrainHeight(px, pz)
        petalCarpetMats.push(
          makeMat4(
            px + (hash2(px, pz, 93) - 0.5) * 0.4,
            py + 0.03,
            pz + (hash2(px, pz, 94) - 0.5) * 0.4,
            0.8 + hash2(i, tIdx, 95) * 0.7,
            1,
            0.8 + hash2(i, tIdx, 96) * 0.7,
            hash2(i, tIdx, 97) * Math.PI
          )
        )
      }
    }
  })

  const trunkMesh = buildInstanced(unitBox, cherryLogMats, trunkMats, {
    castShadow: enableShadows,
    receiveShadow: true,
  })
  const leavesMeshA = buildInstanced(unitBox, cherryLeafMatA, leavesAMats, {
    castShadow: enableShadows,
    receiveShadow: true,
  })
  const leavesMeshB = buildInstanced(unitBox, cherryLeafMatB, leavesBMats, {
    castShadow: enableShadows,
    receiveShadow: true,
  })
  const carpetMesh = buildInstanced(carpetGeo, carpetMat, petalCarpetMats, { receiveShadow: true })
  if (trunkMesh) group.add(trunkMesh)
  if (leavesMeshA) group.add(leavesMeshA)
  if (leavesMeshB) group.add(leavesMeshB)
  if (carpetMesh) group.add(carpetMesh)

  // 4) ANIMATED POND WATER + LILY PADS + REEDS (DoubleSide so visible from underwater 1st-POV too!)
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.water,
      color: '#5fbbe0',
      transparent: true,
      opacity: 0.8,
      roughness: 0.25,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  )
  const waterGeo = trackGeo(new THREE.PlaneGeometry(29, 13, 1, 1))
  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.rotation.x = -Math.PI / 2
  waterMesh.position.set(-1.5, WATER_LEVEL, 7.6)
  waterMesh.receiveShadow = true
  group.add(waterMesh)

  // Lily pads resting on pond water
  const lilyGeo = trackGeo(new THREE.BoxGeometry(0.85, 0.06, 0.85))
  const lilyMat = trackMat(new THREE.MeshLambertMaterial({ color: '#4d9b44' }))
  const lilyPositions = [
    [-4.8, 7.2], [-6.2, 8.4], [-3.4, 8.8], [3.6, 6.2], [5.8, 7.9],
    [8.1, 7.2], [-9.8, 7.8], [4.2, 8.4],
  ]
  const lilyMesh = buildInstanced(
    lilyGeo,
    lilyMat,
    lilyPositions.map(([x, z], i) => makeMat4(x, WATER_LEVEL + 0.04, z, 0.9, 1, 0.9, i * 0.8))
  )
  if (lilyMesh) group.add(lilyMesh)

  // Tiny pink lotus blossoms on 3 lily pads
  const lotusGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.22, 0.28))
  const lotusMat = trackMat(new THREE.MeshLambertMaterial({ color: '#f99cc1' }))
  const lotusMesh = buildInstanced(
    lotusGeo,
    lotusMat,
    [
      makeMat4(-4.8, WATER_LEVEL + 0.16, 7.2, 1, 1, 1, 0.3),
      makeMat4(5.8, WATER_LEVEL + 0.16, 7.9, 1, 1, 1, 0.9),
      makeMat4(-9.8, WATER_LEVEL + 0.16, 7.8, 1, 1, 1, 0.1),
    ]
  )
  if (lotusMesh) group.add(lotusMesh)

  // Shoreline reeds / bamboo clusters along pond edges
  const reedMat = trackMat(new THREE.MeshLambertMaterial({ color: '#5c9d49' }))
  const reedMats = []
  ;[
    [-5.8, 5.1], [-5.2, 4.9], [4.2, 4.8], [4.8, 4.6], [7.8, 5.5], [8.5, 5.8],
    [-11.2, 9.8], [-10.7, 10.1], [6.6, 9.4], [7.3, 9.2],
  ].forEach(([rx, rz], idx) => {
    const h = 1.4 + (idx % 3) * 0.55
    reedMats.push(makeMat4(rx, WATER_LEVEL + h * 0.5 - 0.1, rz, 0.18, h, 0.18))
  })
  const reedMesh = buildInstanced(unitBox, reedMat, reedMats)
  if (reedMesh) group.add(reedMesh)

  // 5) ARCHED WOODEN BRIDGES + RAILINGS + LANTERNS
  const plankMats = []
  const railMats = []
  const bridgeLanternMats = []

  // Main arched bridge (X: -1.8..1.8, Z: 3.2..10.6)
  for (let z = 3.2; z <= 10.61; z += 0.52) {
    const sy = getBridgeSurfaceY(0, z) ?? 2.15
    plankMats.push(makeMat4(0, sy - 0.14, z, 3.8, 0.28, 0.5))
    if (Math.abs((z - 3.2) % 1.8) < 0.3 || z > 10.3) {
      railMats.push(makeMat4(-1.75, sy + 0.55, z, 0.26, 1.1, 0.26))
      railMats.push(makeMat4(1.75, sy + 0.55, z, 0.26, 1.1, 0.26))
      if (Math.abs(z - 6.9) < 0.6) {
        bridgeLanternMats.push(makeMat4(-1.75, sy + 1.25, z, 0.42, 0.48, 0.42))
        bridgeLanternMats.push(makeMat4(1.75, sy + 1.25, z, 0.42, 0.48, 0.42))
      }
    }
    // Smooth side handrail bars
    railMats.push(makeMat4(-1.75, sy + 0.85, z, 0.16, 0.16, 0.56))
    railMats.push(makeMat4(1.75, sy + 0.85, z, 0.16, 0.16, 0.56))
  }

  // West side bridge (X: -10.8..-7.6, Z: 5.2..10.6)
  for (let z = 5.2; z <= 10.61; z += 0.54) {
    const sy = getBridgeSurfaceY(-9.2, z) ?? 2.08
    plankMats.push(makeMat4(-9.2, sy - 0.13, z, 3.1, 0.26, 0.5))
    if (Math.abs((z - 5.2) % 2.1) < 0.35 || z > 10.3) {
      railMats.push(makeMat4(-10.65, sy + 0.48, z, 0.22, 0.95, 0.22))
      railMats.push(makeMat4(-7.75, sy + 0.48, z, 0.22, 0.95, 0.22))
    }
    railMats.push(makeMat4(-10.65, sy + 0.72, z, 0.14, 0.14, 0.56))
    railMats.push(makeMat4(-7.75, sy + 0.72, z, 0.14, 0.14, 0.56))
  }

  const plankMesh = buildInstanced(unitBox, planksMat, plankMats, {
    castShadow: enableShadows,
    receiveShadow: true,
  })
  const railMesh = buildInstanced(unitBox, darkWoodMat, railMats, {
    castShadow: enableShadows,
    receiveShadow: true,
  })
  if (plankMesh) group.add(plankMesh)
  if (railMesh) group.add(railMesh)

  // Roadside lamp posts + wooden fences + park benches
  const lanternMats = [...bridgeLanternMats]
  LANTERN_POSITIONS.forEach((p) => {
    const gy = getTerrainHeight(p.x, p.z)
    lanternMats.push(makeMat4(p.x, gy + 2.28, p.z, 0.42, 0.48, 0.42))
  })
  const lampPosts = buildInstanced(
    unitBox,
    darkWoodMat,
    LANTERN_POSITIONS.flatMap((p) => {
      const gy = getTerrainHeight(p.x, p.z)
      return [
        makeMat4(p.x, gy + 0.35, p.z, 0.52, 0.7, 0.52),
        makeMat4(p.x, gy + 1.5, p.z, 0.24, 2.2, 0.24),
        makeMat4(p.x, gy + 2.6, p.z, 0.72, 0.2, 0.72),
      ]
    }),
    { castShadow: enableShadows }
  )
  if (lampPosts) group.add(lampPosts)

  // Wooden benches flanking spawn terrace & monument plaza
  const benchMats = []
  ;[
    { x: -3.2, z: 15.8, rot: Math.PI / 2 },
    { x: 3.2, z: 15.8, rot: -Math.PI / 2 },
    { x: 11.5, z: 0.4, rot: Math.PI },
  ].forEach((b) => {
    const gy = getTerrainHeight(b.x, b.z)
    benchMats.push(makeMat4(b.x, gy + 0.45, b.z, 1.9, 0.2, 0.65, b.rot))
    benchMats.push(makeMat4(b.x, gy + 0.2, b.z, 1.7, 0.35, 0.5, b.rot))
  })
  const benchMesh = buildInstanced(unitBox, planksMat, benchMats, {
    castShadow: enableShadows,
    receiveShadow: true,
  })
  if (benchMesh) group.add(benchMesh)

  // West Sakura Gazebo (cozy resting pavilion!)
  const gazeboGroup = new THREE.Group()
  gazeboGroup.position.set(GAZEBO_CENTER.x, 2, GAZEBO_CENTER.z)
  ;[
    [-2.4, -2.4],
    [2.4, -2.4],
    [-2.4, 2.4],
    [2.4, 2.4],
  ].forEach(([dx, dz]) => {
    const post = new THREE.Mesh(unitBox, darkWoodMat)
    post.scale.set(0.45, 3.6, 0.45)
    post.position.set(dx, 1.8, dz)
    post.castShadow = enableShadows
    gazeboGroup.add(post)
  })
  // Tiered voxel pagoda roof
  ;[
    { y: 3.7, s: 6.4, h: 0.45 },
    { y: 4.2, s: 5.0, h: 0.5 },
    { y: 4.7, s: 3.4, h: 0.5 },
    { y: 5.2, s: 1.6, h: 0.45 },
  ].forEach((tier) => {
    const roof = new THREE.Mesh(unitBox, shrineRoofMat)
    roof.scale.set(tier.s, tier.h, tier.s)
    roof.position.y = tier.y
    roof.castShadow = enableShadows
    gazeboGroup.add(roof)
  })
  const gazeboLantern = new THREE.Mesh(unitBox, lanternMat)
  gazeboLantern.scale.set(0.5, 0.55, 0.5)
  gazeboLantern.position.set(0, 3.0, 0)
  gazeboGroup.add(gazeboLantern)
  // Finial
  const gazeboFinial = new THREE.Mesh(unitBox, goldTrimMat)
  gazeboFinial.scale.set(0.45, 0.65, 0.45)
  gazeboFinial.position.y = 5.7
  gazeboGroup.add(gazeboFinial)
  group.add(gazeboGroup)

  // East Community Monument (staged 0/40 -> 10 pillars -> 20 arch -> 30 crest -> 40 complete!)
  const monumentGroup = new THREE.Group()
  monumentGroup.position.set(MONUMENT_PLAZA_CENTER.x, 2, MONUMENT_PLAZA_CENTER.z)
  const plinthBase = new THREE.Mesh(unitBox, stoneMat)
  plinthBase.scale.set(4.2, 0.45, 4.2)
  plinthBase.position.y = 0.22
  plinthBase.receiveShadow = true
  const cornerGeo = trackGeo(new THREE.BoxGeometry(0.58, 0.85, 0.58))
  ;[
    [-1.8, -1.8],
    [1.8, -1.8],
    [-1.8, 1.8],
    [1.8, 1.8],
  ].forEach(([dx, dz]) => {
    const c = new THREE.Mesh(cornerGeo, goldTrimMat)
    c.position.set(dx, 0.55, dz)
    monumentGroup.add(c)
  })
  monumentGroup.add(plinthBase)

  // Up to 40 individual glowing creator crystal blocks stacked spirally around the plinth
  const monCrystalGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.52, 0.52))
  const monPinkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f7b2d1',
      emissive: '#d878ab',
      emissiveIntensity: 0.22,
      roughness: 0.28,
    })
  )
  const monLavMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d9bff8',
      emissive: '#a475d8',
      emissiveIntensity: 0.22,
      roughness: 0.28,
    })
  )
  const monBlocks = []
  for (let i = 0; i < 40; i++) {
    const ring = i < 16 ? 0 : i < 28 ? 1 : 2
    const idxInRing = ring === 0 ? i : ring === 1 ? i - 16 : i - 28
    const countInRing = ring === 0 ? 16 : ring === 1 ? 12 : 12
    const ang = (idxInRing / countInRing) * Math.PI * 2 + ring * 0.28
    const rad = ring === 0 ? 1.55 : ring === 1 ? 1.15 : 0.72
    const y = 0.75 + ring * 0.62
    const block = new THREE.Mesh(monCrystalGeo, i % 2 === 0 ? monPinkMat : monLavMat)
    block.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad)
    block.visible = false
    block.castShadow = enableShadows
    monumentGroup.add(block)
    monBlocks.push(block)
  }

  // Stage 10/40: Four tall crystal sanctuary pillars
  const monPillarsGroup = new THREE.Group()
  ;[[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]].forEach(([dx, dz]) => {
    const p = new THREE.Mesh(unitBox, monLavMat)
    p.scale.set(0.46, 3.6, 0.46)
    p.position.set(dx, 2.75, dz)
    const cap = new THREE.Mesh(unitBox, goldTrimMat)
    cap.scale.set(0.68, 0.28, 0.68)
    cap.position.set(dx, 4.65, dz)
    monPillarsGroup.add(p, cap)
  })
  monPillarsGroup.visible = false
  monumentGroup.add(monPillarsGroup)

  // Stage 20/40: Crown canopy & arch beams connecting all 4 pillars
  const monArchGroup = new THREE.Group()
  ;[
    [0, 4.95, -1.8, 4.2, 0.36, 0.48],
    [0, 4.95, 1.8, 4.2, 0.36, 0.48],
    [-1.8, 4.95, 0, 0.48, 0.36, 4.2],
    [1.8, 4.95, 0, 0.48, 0.36, 4.2],
  ].forEach(([x, y, z, sx, sy, sz]) => {
    const beamBar = new THREE.Mesh(unitBox, shrineRoofMat)
    beamBar.scale.set(sx, sy, sz)
    beamBar.position.set(x, y, z)
    monArchGroup.add(beamBar)
  })
  const crownSlab = new THREE.Mesh(unitBox, goldTrimMat)
  crownSlab.scale.set(2.4, 0.3, 2.4)
  crownSlab.position.set(0, 5.4, 0)
  monArchGroup.add(crownSlab)
  monArchGroup.visible = false
  monumentGroup.add(monArchGroup)

  // Stage 30/40: Floating engraved Lumina Emblem crest inside monument
  const monEmblemGroup = new THREE.Group()
  monEmblemGroup.position.set(0, 3.65, 0)
  const monCrestMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.luminaCrystal,
      emissive: '#d697eb',
      emissiveMap: textures.luminaCrystal,
      emissiveIntensity: 0.34,
      roughness: 0.2,
    })
  )
  const monCrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 1.1, 1.1)), monCrestMat)
  monEmblemGroup.add(monCrest)
  monEmblemGroup.visible = false
  monumentGroup.add(monEmblemGroup)

  // Stage 40/40: Completed golden celebration ring of orbiting crystal stars
  const monCompleteRing = new THREE.Group()
  monCompleteRing.position.set(0, 6.2, 0)
  const starGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.28, 0.28))
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const st = new THREE.Mesh(starGeo, i % 2 === 0 ? goldTrimMat : monPinkMat)
    st.position.set(Math.cos(a) * 2.1, 0, Math.sin(a) * 2.1)
    monCompleteRing.add(st)
  }
  monCompleteRing.visible = false
  monumentGroup.add(monCompleteRing)

  const setMonumentCount = (count) => {
    const c = Math.max(0, Math.min(40, Math.floor(count || 0)))
    monBlocks.forEach((b, idx) => {
      b.visible = idx < c
    })
    monPillarsGroup.visible = c >= 10
    monArchGroup.visible = c >= 20
    monEmblemGroup.visible = c >= 30
    monCompleteRing.visible = c >= 40
  }
  setMonumentCount(0)

  group.add(monumentGroup)

  // 6) CENTRAL CRYSTAL SHRINE + CUSTOM LUMINA CRYSTAL BLOCK
  const shrineGroup = new THREE.Group()
  shrineGroup.position.set(SHRINE_CENTER.x, 0, SHRINE_CENTER.z)

  // 4 corner stone lantern pillars
  ;[
    [-3.2, -3.2],
    [3.2, -3.2],
    [-3.2, 3.2],
    [3.2, 3.2],
  ].forEach(([dx, dz]) => {
    const pillarBase = new THREE.Mesh(unitBox, stoneMat)
    pillarBase.scale.set(0.95, 0.8, 0.95)
    pillarBase.position.set(dx, 3.4, dz)
    pillarBase.castShadow = enableShadows
    shrineGroup.add(pillarBase)

    const pillarCol = new THREE.Mesh(unitBox, mossyStoneMat)
    pillarCol.scale.set(0.58, 2.2, 0.58)
    pillarCol.position.set(dx, 4.9, dz)
    pillarCol.castShadow = enableShadows
    shrineGroup.add(pillarCol)

    const pillarCap = new THREE.Mesh(unitBox, shrineRoofMat)
    pillarCap.scale.set(1.15, 0.35, 1.15)
    pillarCap.position.set(dx, 6.75, dz)
    pillarCap.castShadow = enableShadows
    shrineGroup.add(pillarCap)

    lanternMats.push(makeMat4(SHRINE_CENTER.x + dx, 6.28, SHRINE_CENTER.z + dz, 0.55, 0.58, 0.55))
  })

  // North sakura-wood torii-inspired archway framing the distant Lumina Kingdom!
  const archGroup = new THREE.Group()
  archGroup.position.set(0, 3, -3.8)
  const archPostL = new THREE.Mesh(unitBox, cherryLogMats)
  archPostL.scale.set(0.6, 5.2, 0.6)
  archPostL.position.set(-2.6, 2.6, 0)
  archPostL.castShadow = enableShadows
  const archPostR = archPostL.clone()
  archPostR.position.x = 2.6
  const archBeamTop = new THREE.Mesh(unitBox, shrineRoofMat)
  archBeamTop.scale.set(7.4, 0.55, 0.95)
  archBeamTop.position.set(0, 5.3, 0)
  archBeamTop.castShadow = enableShadows
  const archBeamMid = new THREE.Mesh(unitBox, darkWoodMat)
  archBeamMid.scale.set(6.0, 0.36, 0.45)
  archBeamMid.position.set(0, 4.4, 0)
  const archSeal = new THREE.Mesh(unitBox, goldTrimMat)
  archSeal.scale.set(0.85, 0.85, 0.55)
  archSeal.position.set(0, 4.82, 0)
  archGroup.add(archPostL, archPostR, archBeamTop, archBeamMid, archSeal)
  shrineGroup.add(archGroup)

  // Altar pedestal directly beneath the floating Lumina Crystal
  const altarLower = new THREE.Mesh(unitBox, stoneMat)
  altarLower.scale.set(1.75, 0.45, 1.75)
  altarLower.position.set(0, 4.22, 0)
  altarLower.receiveShadow = true
  const altarTop = new THREE.Mesh(unitBox, goldTrimMat)
  altarTop.scale.set(1.25, 0.25, 1.25)
  altarTop.position.set(0, 4.55, 0)
  shrineGroup.add(altarLower, altarTop)

  // Crafting Table beside the altar (appears smoothly after block breaks / registration crafting scene!)
  const craftSideMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.planks }))
  const craftTopMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.craftingTop }))
  const craftingTableMats = [
    craftSideMat, craftSideMat, craftTopMat, darkWoodMat, craftSideMat, craftSideMat,
  ]
  const craftingTable = new THREE.Mesh(unitBox, craftingTableMats)
  craftingTable.scale.set(1.05, 1.0, 1.05)
  craftingTable.position.set(-2.25, 3.5, 1.15)
  craftingTable.castShadow = enableShadows
  craftingTable.receiveShadow = true
  shrineGroup.add(craftingTable)

  // Voxel Treasure Chest (drops onto altar after crystal shatters!)
  const chestGroup = new THREE.Group()
  chestGroup.position.set(0, 4.68, 0)
  chestGroup.visible = false
  const chestFrontMat = trackMat(new THREE.MeshLambertMaterial({ map: textures.chestFront }))
  const chestBodyMats = [
    darkWoodMat, darkWoodMat, darkWoodMat, darkWoodMat, chestFrontMat, darkWoodMat,
  ]
  const chestBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.52, 0.82)), chestBodyMats)
  chestBase.position.y = 0.26
  chestBase.castShadow = enableShadows
  const chestLidPivot = new THREE.Group()
  chestLidPivot.position.set(0, 0.52, -0.41)
  const chestLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.28, 0.82)), chestBodyMats)
  chestLid.position.set(0, 0.14, 0.41)
  chestLid.castShadow = enableShadows
  chestLidPivot.add(chestLid)
  // Floating enchanted book emerging from chest
  const bookGroup = new THREE.Group()
  bookGroup.position.set(0, 0.82, 0)
  const bookCoverMat = trackMat(new THREE.MeshLambertMaterial({ color: '#6b3460' }))
  const bookPageMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fff3d6' }))
  const bookCover = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.12, 0.56)), bookCoverMat)
  const bookPages = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.08, 0.48)), bookPageMat)
  bookPages.position.y = 0.04
  bookGroup.add(bookCover, bookPages)
  bookGroup.visible = false
  chestGroup.add(chestBase, chestLidPivot, bookGroup)
  shrineGroup.add(chestGroup)

  group.add(shrineGroup)

  const allLanternsMesh = buildInstanced(unitBox, lanternMat, lanternMats)
  if (allLanternsMesh) group.add(allLanternsMesh)

  // Custom Lumina Crystal Block (pink, lavender & white with engraved clan emblem!)
  const crystalGroup = new THREE.Group()
  crystalGroup.position.set(CRYSTAL_POS.x, CRYSTAL_POS.y, CRYSTAL_POS.z)

  const crystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.luminaCrystal,
      roughness: 0.22,
      metalness: 0.14,
      emissive: new THREE.Color('#c882e8'),
      emissiveMap: textures.luminaCrystal,
      emissiveIntensity: 0.28, // restrained, handcrafted — NO neon overload!
    })
  )
  const crystalCoreGeo = trackGeo(new THREE.BoxGeometry(1.18, 1.18, 1.18))
  const crystalCore = new THREE.Mesh(crystalCoreGeo, crystalMat)
  crystalCore.castShadow = enableShadows
  crystalGroup.add(crystalCore)

  // Progressive 5-stage Minecraft-style crack overlay wrapped tightly around crystal
  const crackTextures = [
    textures.crack1,
    textures.crack2,
    textures.crack3,
    textures.crack4,
    textures.crack5,
  ]
  const crackMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: crackTextures[0],
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  )
  const crackOverlay = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.205, 1.205, 1.205)),
    crackMat
  )
  crackOverlay.visible = false
  crystalCore.add(crackOverlay)

  // Flying crystal chip + shatter burst InstancedMesh pool (1 draw call instead of 36!)
  const MAX_BURSTS = 36
  const burstGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.18, 0.18))
  const burstInstMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }))
  const burstInst = new THREE.InstancedMesh(burstGeo, burstInstMat, MAX_BURSTS)
  const burstPalette = [
    new THREE.Color('#f7a5c8'),
    new THREE.Color('#dfc0f8'),
    new THREE.Color('#ffffff'),
  ]
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0)
  for (let i = 0; i < MAX_BURSTS; i++) {
    burstInst.setMatrixAt(i, zeroMat)
    burstInst.setColorAt(i, burstPalette[i % burstPalette.length])
  }
  burstInst.instanceMatrix.needsUpdate = true
  if (burstInst.instanceColor) burstInst.instanceColor.needsUpdate = true
  burstInst.frustumCulled = false
  group.add(burstInst)

  const burstSlots = Array.from({ length: MAX_BURSTS }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, ax: 0, ay: 0, life: 0, maxLife: 1,
  }))
  let burstCursor = 0
  const spawnCrystalBurst = (origin, count = 6, speed = 2.8) => {
    for (let i = 0; i < count; i++) {
      const s = burstSlots[burstCursor]
      burstCursor = (burstCursor + 1) % MAX_BURSTS
      s.active = true
      s.x = origin.x + (Math.random() - 0.5) * 0.65
      s.y = origin.y + (Math.random() - 0.5) * 0.65
      s.z = origin.z + (Math.random() - 0.5) * 0.65
      const angle = Math.random() * Math.PI * 2
      const hSpeed = (0.35 + Math.random() * 0.85) * speed
      s.vx = Math.cos(angle) * hSpeed
      s.vy = 1.4 + Math.random() * speed
      s.vz = Math.sin(angle) * hSpeed
      s.ax = (Math.random() - 0.5) * 8
      s.ay = (Math.random() - 0.5) * 8
      s.rx = 0
      s.ry = 0
      s.life = 0.65 + Math.random() * 0.35
      s.maxLife = s.life
    }
  }

  // Orbiting mini crystal shards
  const shardGeo = trackGeo(new THREE.BoxGeometry(0.19, 0.34, 0.19))
  const shardMatPink = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f5a5c8',
      roughness: 0.25,
      emissive: '#e57eb0',
      emissiveIntensity: 0.18,
    })
  )
  const shardMatWhite = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f6edff',
      roughness: 0.2,
      emissive: '#c8a6f0',
      emissiveIntensity: 0.18,
    })
  )
  const crystalShards = []
  for (let i = 0; i < 6; i++) {
    const shard = new THREE.Mesh(shardGeo, i % 2 === 0 ? shardMatPink : shardMatWhite)
    shard.userData = { angle: (i / 6) * Math.PI * 2, radius: 1.05 + (i % 2) * 0.18, yOff: (i % 3 - 1) * 0.28 }
    crystalGroup.add(shard)
    crystalShards.push(shard)
  }

  // Soft tapered skyward beacon fading gracefully toward the sky
  const beamGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.24, 15, 6, 1, true))
  const beamMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color('#f7c6e0') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float fade = smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.28, 1.0, vUv.y));
          gl_FragColor = vec4(uColor, fade * 0.24);
        }
      `,
    })
  )
  const beam = new THREE.Mesh(beamGeo, beamMat)
  beam.position.set(CRYSTAL_POS.x, 12.8, CRYSTAL_POS.z)
  group.add(beam)

  // Gentle local shrine light (only 1 point light for mobile friendliness!)
  const shrineLight = new THREE.PointLight('#ffd2e8', 2.4, 9, 1.8)
  shrineLight.position.set(CRYSTAL_POS.x, CRYSTAL_POS.y + 0.2, CRYSTAL_POS.z)
  group.add(shrineLight)
  group.add(crystalGroup)

  // 7) DISTANT FLOATING SKY ISLANDS + WATERFALLS
  const waterfallMats = []
  const waterfallMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.water,
      color: '#8bd8f2',
      transparent: true,
      opacity: 0.72,
    })
  )

  const floatingIslands = [
    { x: -24, y: 12.5, z: -26, r: 4.5, waterfall: true, tree: true },
    { x: 31, y: 15.0, z: -20, r: 4.0, waterfall: true, tree: true },
    { x: -30, y: 10.5, z: 4, r: 3.4, waterfall: false, tree: true },
    { x: 29, y: 11.5, z: 6, r: 3.6, waterfall: true, tree: true },
    { x: -16, y: 20.5, z: -41, r: 3.2, waterfall: false, tree: true },
  ]

  const islandGrassMats = []
  const islandStoneMats = []
  const islandTrunkMats = []
  const islandLeafMats = []

  floatingIslands.forEach((isl, idx) => {
    const r = Math.floor(isl.r)
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dz)
        if (d > isl.r) continue
        islandGrassMats.push(makeMat4(isl.x + dx, isl.y, isl.z + dz))
        const taper = Math.max(0, Math.round((1 - d / isl.r) * 3.8))
        for (let dy = 1; dy <= taper; dy++) {
          islandStoneMats.push(makeMat4(isl.x + dx, isl.y - dy, isl.z + dz))
        }
      }
    }
    if (isl.tree) {
      for (let ty = 1; ty <= 4; ty++) {
        islandTrunkMats.push(makeMat4(isl.x, isl.y + ty, isl.z))
      }
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) + Math.abs(dz) > 3) continue
          islandLeafMats.push(makeMat4(isl.x + dx, isl.y + 4.5, isl.z + dz))
          if (Math.abs(dx) + Math.abs(dz) <= 1) {
            islandLeafMats.push(makeMat4(isl.x + dx, isl.y + 5.5, isl.z + dz))
          }
        }
      }
    }
    if (isl.waterfall) {
      const wfGeo = trackGeo(new THREE.PlaneGeometry(1.4, 24))
      const wf = new THREE.Mesh(wfGeo, waterfallMat)
      wf.position.set(isl.x + (idx % 2 === 0 ? isl.r - 0.6 : -isl.r + 0.6), isl.y - 12, isl.z + 1.2)
      wf.lookAt(0, isl.y - 12, 16)
      group.add(wf)
      waterfallMats.push(wf)
    }
  })

  ;[
    [grassBlockMats, islandGrassMats],
    [stoneMat, islandStoneMats],
    [cherryLogMats, islandTrunkMats],
    [cherryLeafMatA, islandLeafMats],
  ].forEach(([m, list]) => {
    const mesh = buildInstanced(unitBox, m, list)
    if (mesh) group.add(mesh)
  })

  // 8) DISTANT LUMINA KINGDOM CITADEL + MOUNTAIN SILHOUETTES + WAVING CLAN FLAG
  const kingdomGroup = new THREE.Group()
  kingdomGroup.position.set(0, -1.5, -52)

  // Stepped natural voxel mountain ridge framing the kingdom (zero flat-box walls!)
  const ridgeStoneMat = trackMat(new THREE.MeshLambertMaterial({ color: '#78728c' }))
  const ridgeMidMat = trackMat(new THREE.MeshLambertMaterial({ color: '#617a6a' }))
  const ridgeSnowMat = trackMat(new THREE.MeshLambertMaterial({ color: '#f3dfe7' }))
  const mountainPeaks = [
    { x: -36, z: -10, r: 10, h: 16 },
    { x: -21, z: -14, r: 11, h: 24 },
    { x: 0, z: -18, r: 14, h: 27 },
    { x: 22, z: -13, r: 11, h: 22 },
    { x: 37, z: -8, r: 9, h: 15 },
  ]
  const mtnStoneList = []
  const mtnGrassList = []
  const mtnSnowList = []
  mountainPeaks.forEach((p) => {
    const layers = 5
    for (let l = 0; l < layers; l++) {
      const f = 1 - l / layers
      const w = p.r * 1.9 * f
      const d = p.r * 1.35 * f
      const lh = p.h / layers
      const y = l * lh + lh / 2 - 4
      if (l >= layers - 1) mtnSnowList.push(makeMat4(p.x, y, p.z, w, lh + 0.2, d))
      else if (l === layers - 2) mtnGrassList.push(makeMat4(p.x, y, p.z, w, lh + 0.2, d))
      else mtnStoneList.push(makeMat4(p.x, y, p.z, w, lh + 0.2, d))
    }
  })
  ;[
    [ridgeStoneMat, mtnStoneList],
    [ridgeMidMat, mtnGrassList],
    [ridgeSnowMat, mtnSnowList],
  ].forEach(([mat, list]) => {
    const mesh = buildInstanced(unitBox, mat, list)
    if (mesh) kingdomGroup.add(mesh)
  })

  // Tiered Lumina Kingdom Manor / Pagoda Citadel (echoing bg6.webp / bg7.webp!)
  const citadelWallMat = trackMat(new THREE.MeshLambertMaterial({ color: '#f3e7d5' }))
  const windowMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffd98e' }))
  const citadelWindowList = []
  const citadelTimberList = []

  const addTier = (y, w, h, d, roofOverhang = 3.0) => {
    const body = new THREE.Mesh(unitBox, citadelWallMat)
    body.scale.set(w, h, d)
    body.position.set(0, y + h / 2, 0)
    const roof = new THREE.Mesh(unitBox, shrineRoofMat)
    roof.scale.set(w + roofOverhang, 1.25, d + roofOverhang)
    roof.position.set(0, y + h + 0.62, 0)
    const roofPeak = new THREE.Mesh(unitBox, shrineRoofMat)
    roofPeak.scale.set(w - 1.2, 0.85, d - 1.2)
    roofPeak.position.set(0, y + h + 1.5, 0)
    // Gold eave trim strip
    const trim = new THREE.Mesh(unitBox, goldTrimMat)
    trim.scale.set(w + roofOverhang * 0.85, 0.26, d + roofOverhang * 0.85)
    trim.position.set(0, y + h + 0.08, 0)
    kingdomGroup.add(body, roof, roofPeak, trim)

    // Dark timber corner columns
    ;[[-w / 2, d / 2], [w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2]].forEach(([cx, cz]) => {
      citadelTimberList.push(makeMat4(cx, y + h / 2, cz, 0.65, h, 0.65))
    })

    // Warm lit shoji windows batched via InstancedMesh
    for (let wx = -w / 2 + 2; wx <= w / 2 - 2; wx += 3) {
      citadelWindowList.push(makeMat4(wx, y + h * 0.55, d / 2 + 0.08, 1.25, 1.7, 0.25))
    }
  }

  // Citadel foundation terrace
  const keepBase = new THREE.Mesh(unitBox, stoneMat)
  keepBase.scale.set(28, 7, 16)
  keepBase.position.set(0, 3.5, 0)
  kingdomGroup.add(keepBase)

  addTier(7, 18, 5.2, 11, 3.4)
  addTier(13.2, 12.5, 4.6, 8.6, 2.8)
  addTier(18.8, 7.6, 4.2, 6.2, 2.5)

  // Golden citadel spire
  const spire = new THREE.Mesh(unitBox, goldTrimMat)
  spire.scale.set(0.8, 3.8, 0.8)
  spire.position.set(0, 25.4, 0)
  kingdomGroup.add(spire)

  // Twin side cherry towers
  ;[-12, 12].forEach((tx) => {
    const tBody = new THREE.Mesh(unitBox, citadelWallMat)
    tBody.scale.set(4.5, 9.5, 4.5)
    tBody.position.set(tx, 11.5, 2)
    const tRoof = new THREE.Mesh(unitBox, shrineRoofMat)
    tRoof.scale.set(6.8, 1.25, 6.8)
    tRoof.position.set(tx, 16.6, 2)
    const tFinial = new THREE.Mesh(unitBox, goldTrimMat)
    tFinial.scale.set(0.55, 1.5, 0.55)
    tFinial.position.set(tx, 17.9, 2)
    kingdomGroup.add(tBody, tRoof, tFinial)
    citadelWindowList.push(makeMat4(tx, 12.5, 4.3, 1.25, 1.85, 0.25))
    citadelTimberList.push(makeMat4(tx - 2.2, 11.5, 4.2, 0.55, 9.5, 0.55))
    citadelTimberList.push(makeMat4(tx + 2.2, 11.5, 4.2, 0.55, 9.5, 0.55))
  })

  const winInst = buildInstanced(unitBox, windowMat, citadelWindowList)
  const timberInst = buildInstanced(unitBox, darkWoodMat, citadelTimberList)
  if (winInst) kingdomGroup.add(winInst)
  if (timberInst) kingdomGroup.add(timberInst)

  // Animated waving Lumina Clan Flag on citadel roof (uses real /logo.webp & /lumina.webp!)
  const flagPole = new THREE.Mesh(unitBox, darkWoodMat)
  flagPole.scale.set(0.35, 9.2, 0.35)
  flagPole.position.set(6.2, 11.6, 5.8)
  kingdomGroup.add(flagPole)

  const flagGeo = trackGeo(new THREE.PlaneGeometry(5.6, 3.4, 14, 1))
  flagGeo.translate(2.8, 0, 0)
  const flagMat = trackMat(
    new THREE.MeshLambertMaterial({
      map: textures.clanFlag,
      side: THREE.DoubleSide,
    })
  )
  const flagMesh = new THREE.Mesh(flagGeo, flagMat)
  flagMesh.position.set(6.35, 14.3, 5.8)
  kingdomGroup.add(flagMesh)

  group.add(kingdomGroup)

  // 9) DRIFTING BLOCKY CLOUDS
  const cloudMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#fff3f0', transparent: true, opacity: 0.78 })
  )
  const clouds = []
  for (let i = 0; i < 10; i++) {
    const cg = new THREE.Group()
    const w1 = 8 + (i % 3) * 4
    const c1 = new THREE.Mesh(unitBox, cloudMat)
    c1.scale.set(w1, 1.35, 5 + (i % 2) * 2)
    const c2 = new THREE.Mesh(unitBox, cloudMat)
    c2.scale.set(w1 * 0.65, 1.15, 3.8)
    c2.position.set(1.5, 0.9, -0.5)
    cg.add(c1, c2)
    cg.position.set(-68 + i * 16, 26 + (i % 4) * 3.2, -55 + (i % 5) * 22)
    cg.userData.speed = 0.55 + (i % 3) * 0.22
    group.add(cg)
    clouds.push(cg)
  }

  // 10) FALLING CHERRY BLOSSOM PETALS (instanced tumbling sprites — tuned light for smooth 60fps!)
  const petalCount = quality === 'low' ? 42 : quality === 'medium' ? 78 : 118
  const petalGeo = trackGeo(new THREE.PlaneGeometry(0.26, 0.26))
  const petalMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.petal,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    })
  )
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, petalCount)
  const petalData = []
  for (let i = 0; i < petalCount; i++) {
    petalData.push({
      x: (Math.random() - 0.5) * 44,
      y: 2 + Math.random() * 14,
      z: (Math.random() - 0.5) * 44,
      vy: 0.65 + Math.random() * 0.6,
      vx: 0.35 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 2.5,
      scale: 0.65 + Math.random() * 0.65,
    })
  }
  group.add(petalMesh)

  // 11) BUTTERFLIES fluttering around wildflower patches
  const butterflyGeo = trackGeo(new THREE.PlaneGeometry(0.22, 0.18))
  const butterflies = []
  const butterflyColors = ['#ffe07d', '#ff9ec7', '#b8e8ff']
  for (let i = 0; i < 8; i++) {
    const bm = new THREE.Group()
    const wingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: butterflyColors[i % butterflyColors.length],
        side: THREE.DoubleSide,
      })
    )
    const wingL = new THREE.Mesh(butterflyGeo, wingMat)
    wingL.position.x = -0.11
    const wingR = new THREE.Mesh(butterflyGeo, wingMat)
    wingR.position.x = 0.11
    bm.add(wingL, wingR)
    const cx = (hash2(i, 1, 61) - 0.5) * 22
    const cz = -4 + (hash2(i, 2, 62) - 0.2) * 18
    bm.userData = {
      cx,
      cz,
      baseY: getTerrainHeight(cx, cz) + 1.2 + (i % 3) * 0.35,
      radius: 1.5 + (i % 3) * 0.7,
      speed: 0.9 + (i % 4) * 0.25,
      phase: i * 1.1,
      wingL,
      wingR,
    }
    group.add(bm)
    butterflies.push(bm)
  }

  // 12) DISTANT FLOCKING BIRDS (minimalist V-wing silhouettes)
  const birdWingGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.08, 0.22))
  const birdMat = trackMat(new THREE.MeshBasicMaterial({ color: '#3b3348' }))
  const birds = []
  for (let i = 0; i < 7; i++) {
    const bg = new THREE.Group()
    const wL = new THREE.Mesh(birdWingGeo, birdMat)
    wL.position.x = -0.27
    const wR = new THREE.Mesh(birdWingGeo, birdMat)
    wR.position.x = 0.27
    bg.add(wL, wR)
    bg.userData = {
      radius: 16 + (i % 4) * 6,
      height: 18 + (i % 3) * 4,
      speed: 0.14 + (i % 3) * 0.04,
      angle: i * 0.9,
      flapPhase: i * 0.7,
      wL,
      wR,
    }
    group.add(bg)
    birds.push(bg)
  }

  // 13) FOOTSTEP PARTICLES POOL
  const puffPool = []
  const puffGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.14))
  const puffColors = {
    grass: trackMat(new THREE.MeshBasicMaterial({ color: '#8ac866' })),
    stone: trackMat(new THREE.MeshBasicMaterial({ color: '#cfc4b2' })),
    wood: trackMat(new THREE.MeshBasicMaterial({ color: '#bc8a5e' })),
    water: trackMat(new THREE.MeshBasicMaterial({ color: '#d4f4ff' })),
  }
  const activePuffs = []
  const spawnFootstepPuff = (x, y, z, surface = 'grass') => {
    const mat = puffColors[surface] || puffColors.grass
    for (let i = 0; i < 3; i++) {
      let mesh = puffPool.pop()
      if (!mesh) {
        mesh = new THREE.Mesh(puffGeo, mat)
        group.add(mesh)
      } else {
        mesh.material = mat
        mesh.visible = true
      }
      mesh.position.set(x + (Math.random() - 0.5) * 0.35, y + 0.1, z + (Math.random() - 0.5) * 0.35)
      mesh.scale.setScalar(1)
      activePuffs.push({
        mesh,
        vx: (Math.random() - 0.5) * 0.9,
        vy: 1.0 + Math.random() * 0.8,
        vz: (Math.random() - 0.5) * 0.9,
        life: 0.42,
        maxLife: 0.42,
      })
    }
  }

  // Scratch objects reused inside update() — zero GC allocations per frame!
  const dummy = new THREE.Object3D()

  const animateFlag = (mesh, elapsed, amp = 0.22) => {
    const pos = mesh.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const wave = Math.sin(x * 1.4 - elapsed * 3.1) * amp * Math.min(1, x / 2.2)
      pos.setZ(i, wave)
    }
    pos.needsUpdate = true
  }

  return {
    crystalGroup,
    chestGroup,
    craftingTable,
    flagMesh,
    spawnFootstepPuff,
    spawnCrystalBurst,
    setMonumentCount,
    setMiningVisual(progress, broken, chestOpenAmount, elapsed = 0) {
      if (broken) {
        crystalGroup.visible = false
        beam.visible = false
        chestGroup.visible = true
        chestLidPivot.rotation.x = -chestOpenAmount * Math.PI * 0.62
        bookGroup.visible = chestOpenAmount > 0.25
        bookGroup.position.y = 0.82 + chestOpenAmount * 0.72
      } else {
        crystalGroup.visible = true
        beam.visible = true
        chestGroup.visible = false
        if (progress > 0.02) {
          const stageIdx = Math.min(4, Math.floor(progress * 5))
          crackOverlay.visible = true
          if (crackMat.map !== crackTextures[stageIdx]) {
            crackMat.map = crackTextures[stageIdx]
            crackMat.needsUpdate = true
          }
          // Gentle crystal tremor (uses loop elapsed clock, zero performance.now() churn!)
          const shake = progress * 0.03
          crystalCore.position.set(
            Math.sin(elapsed * 52) * shake,
            0,
            Math.cos(elapsed * 47) * shake
          )
        } else {
          crackOverlay.visible = false
          crystalCore.position.set(0, 0, 0)
        }
      }
    },
    update(elapsed, dt) {
      // Sway grass & wildflowers
      grassFoliageMat.userData.uTime.value = elapsed
      flowerMats.forEach((m) => {
        m.userData.uTime.value = elapsed
      })

      // Water scroll ripple
      textures.water.offset.y = (elapsed * 0.08) % 1
      textures.water.offset.x = Math.sin(elapsed * 0.35) * 0.04

      // Custom Lumina Crystal float + rotation + orbiting micro-shards
      if (crystalGroup.visible) {
        crystalGroup.position.y = CRYSTAL_POS.y + Math.sin(elapsed * 1.6) * 0.18
        crystalCore.rotation.y = elapsed * 0.48
        crystalCore.rotation.x = Math.sin(elapsed * 0.7) * 0.08
        crystalShards.forEach((shard, idx) => {
          const a = shard.userData.angle + elapsed * (0.7 + (idx % 2) * 0.25)
          shard.position.set(
            Math.cos(a) * shard.userData.radius,
            shard.userData.yOff + Math.sin(elapsed * 2 + idx) * 0.12,
            Math.sin(a) * shard.userData.radius
          )
          shard.rotation.y = -a
          shard.rotation.z = Math.sin(elapsed * 1.5 + idx) * 0.35
        })
      }

      if (bookGroup.visible) {
        bookGroup.rotation.y = elapsed * 1.15
        bookGroup.position.y += Math.sin(elapsed * 3.0) * 0.002
      }

      // Monument crest + completion ring idle motion
      if (monEmblemGroup.visible) {
        monEmblemGroup.rotation.y = elapsed * 0.55
        monEmblemGroup.position.y = 3.65 + Math.sin(elapsed * 1.5) * 0.16
      }
      if (monCompleteRing.visible) {
        monCompleteRing.rotation.y = -elapsed * 0.65
      }

      // Waving Lumina Clan Flag (backside kingdom only!)
      animateFlag(flagMesh, elapsed, 0.34)

      // Update instanced crystal burst fragments (1 draw call total!)
      let burstDirty = false
      for (let i = 0; i < MAX_BURSTS; i++) {
        const b = burstSlots[i]
        if (!b.active) continue
        burstDirty = true
        b.life -= dt
        if (b.life <= 0) {
          b.active = false
          burstInst.setMatrixAt(i, zeroMat)
          continue
        }
        b.vy -= 11.5 * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.z += b.vz * dt
        if (b.y < 3.05 && Math.hypot(b.x, b.z + 2) < 4) {
          b.y = 3.05
          b.vy = Math.abs(b.vy) * 0.28
          b.vx *= 0.65
          b.vz *= 0.65
        }
        b.rx += b.ax * dt
        b.ry += b.ay * dt
        dummy.position.set(b.x, b.y, b.z)
        dummy.rotation.set(b.rx, b.ry, 0)
        dummy.scale.setScalar(Math.max(0.05, (b.life / b.maxLife) * 0.95))
        dummy.updateMatrix()
        burstInst.setMatrixAt(i, dummy.matrix)
      }
      if (burstDirty) burstInst.instanceMatrix.needsUpdate = true

      // Drifting clouds
      clouds.forEach((c) => {
        c.position.x += c.userData.speed * dt
        if (c.position.x > 78) c.position.x = -78
      })

      // Falling cherry blossom petals
      for (let i = 0; i < petalCount; i++) {
        const p = petalData[i]
        p.y -= p.vy * dt
        p.x += (p.vx + Math.sin(elapsed * 0.8 + p.phase) * 0.35) * dt
        p.z += Math.cos(elapsed * 0.6 + p.phase) * 0.22 * dt
        if (p.y < 1.8) {
          p.y = 12 + Math.random() * 5
          p.x = (Math.random() - 0.5) * 44
          p.z = (Math.random() - 0.5) * 44
        }
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(
          elapsed * p.rotSpeed + p.phase,
          elapsed * p.rotSpeed * 0.7,
          p.phase
        )
        dummy.scale.setScalar(p.scale)
        dummy.updateMatrix()
        petalMesh.setMatrixAt(i, dummy.matrix)
      }
      petalMesh.instanceMatrix.needsUpdate = true

      // Butterflies fluttering
      butterflies.forEach((b) => {
        const d = b.userData
        const a = elapsed * d.speed + d.phase
        b.position.set(
          d.cx + Math.cos(a) * d.radius,
          d.baseY + Math.sin(a * 2.2) * 0.35,
          d.cz + Math.sin(a * 0.9) * d.radius
        )
        b.rotation.y = -a
        const flap = Math.sin(elapsed * 16 + d.phase) * 0.75
        d.wingL.rotation.y = flap
        d.wingR.rotation.y = -flap
      })

      // Distant birds circling the kingdom
      birds.forEach((bird) => {
        const d = bird.userData
        d.angle += d.speed * dt
        bird.position.set(
          Math.cos(d.angle) * d.radius,
          d.height + Math.sin(elapsed * 0.9 + d.flapPhase) * 0.8,
          -14 + Math.sin(d.angle) * d.radius * 0.7
        )
        bird.rotation.y = -d.angle
        const flap = Math.sin(elapsed * 6.5 + d.flapPhase) * 0.55
        d.wL.rotation.z = flap
        d.wR.rotation.z = -flap
      })

      // Update footstep particle puffs
      for (let i = activePuffs.length - 1; i >= 0; i--) {
        const pf = activePuffs[i]
        pf.life -= dt
        if (pf.life <= 0) {
          pf.mesh.visible = false
          puffPool.push(pf.mesh)
          activePuffs.splice(i, 1)
          continue
        }
        pf.vy -= 4.2 * dt
        pf.mesh.position.x += pf.vx * dt
        pf.mesh.position.y += pf.vy * dt
        pf.mesh.position.z += pf.vz * dt
        pf.mesh.scale.setScalar(pf.life / pf.maxLife)
      }
    },
    dispose() {
      disposables.forEach((d) => d?.dispose?.())
      scene.remove(group)
    },
  }
}
