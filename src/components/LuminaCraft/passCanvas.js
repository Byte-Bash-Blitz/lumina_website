import QRCode from 'qrcode'
import { getClanTheme, normalizeDayLabel } from './showcaseConfig'
import { buildQrPayload } from './showcaseService'

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
  const words = String(text ?? '').split(/\s+/)
  let line = ''
  let lineCount = 0
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i]
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lineCount * lineHeight)
      line = words[i]
      lineCount++
      if (lineCount >= maxLines - 1) break
    } else {
      line = test
    }
  }
  if (line && lineCount < maxLines) {
    ctx.fillText(line, x, y + lineCount * lineHeight)
  }
}

function drawBevelRect(ctx, x, y, w, h, borderW, hiColor, loColor) {
  // Top & Left highlight
  ctx.fillStyle = hiColor
  ctx.fillRect(x, y, w, borderW)
  ctx.fillRect(x, y, borderW, h)
  // Bottom & Right shadow
  ctx.fillStyle = loColor
  ctx.fillRect(x, y + h - borderW, w, borderW)
  ctx.fillRect(x + w - borderW, y, borderW, h)
}

/**
 * Render a crisp, authentic Minecraft-themed 1080×1500 PNG collectible pass
 * with sharp pixel bevels, corner studs, subtle Lumina watermark, and scannable QR.
 */
export async function renderPassToBlob(pass, meta = {}) {
  const theme = getClanTheme(pass.clan)
  const dayLabel = normalizeDayLabel(pass.day || pass.event_id)
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1500
  const ctx = canvas.getContext('2d')

  // Deep obsidian backdrop
  ctx.fillStyle = '#09060f'
  ctx.fillRect(0, 0, 1080, 1500)

  // Inner plaque surface
  const px = 56
  const py = 56
  const pw = 968
  const ph = 1388
  const bg = ctx.createLinearGradient(px, py, px + pw, py + ph)
  bg.addColorStop(0, theme.bgTop)
  bg.addColorStop(0.62, theme.bgBottom)
  bg.addColorStop(1, '#0b0712')
  ctx.fillStyle = bg
  ctx.fillRect(px, py, pw, ph)

  // Subtle voxel block grid
  ctx.strokeStyle = 'rgba(255,255,255,0.04)'
  ctx.lineWidth = 2
  for (let gx = px; gx <= px + pw; gx += 44) {
    ctx.beginPath()
    ctx.moveTo(gx, py)
    ctx.lineTo(gx, py + ph)
    ctx.stroke()
  }
  for (let gy = py; gy <= py + ph; gy += 44) {
    ctx.beginPath()
    ctx.moveTo(px, gy)
    ctx.lineTo(px + pw, gy)
    ctx.stroke()
  }

  const mascot = await loadImage('/lumina.webp')
  const wordmark = await loadImage('/logo.webp')
  const bbbLogo = await loadImage('/byte-bash-blitz.png')

  // Transparent Lumina cat watermark (screen blend removes black background seamlessly)
  if (mascot) {
    ctx.save()
    ctx.globalAlpha = 0.13
    ctx.globalCompositeOperation = 'screen'
    ctx.drawImage(mascot, 360, 480, 620, 620)
    ctx.restore()
  }

  // Subtle rotated LUMINA wordmark watermark
  if (wordmark) {
    ctx.save()
    ctx.globalAlpha = 0.08
    ctx.translate(540, 740)
    ctx.rotate(-0.2)
    ctx.drawImage(wordmark, -340, -110, 680, 220)
    ctx.restore()
  }

  // Outer gold/clan pixel border + authentic 3D Minecraft bevel
  ctx.strokeStyle = theme.border
  ctx.lineWidth = 10
  ctx.strokeRect(px - 10, py - 10, pw + 20, ph + 20)
  drawBevelRect(ctx, px, py, pw, ph, 14, theme.primary, '#0a0710')

  // Pixel corner studs
  ctx.fillStyle = theme.secondary
  ;[
    [px + 24, py + 24],
    [px + pw - 48, py + 24],
    [px + 24, py + ph - 48],
    [px + pw - 48, py + ph - 48],
  ].forEach(([cx, cy]) => {
    ctx.fillRect(cx, cy, 24, 24)
    ctx.strokeStyle = '#09060d'
    ctx.lineWidth = 4
    ctx.strokeRect(cx, cy, 24, 24)
  })

  // Header strip
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)'
  ctx.fillRect(98, 98, 884, 152)
  drawBevelRect(ctx, 98, 98, 884, 152, 6, 'rgba(255,255,255,0.16)', 'rgba(0,0,0,0.6)')

  if (bbbLogo) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.fillRect(128, 126, 96, 96)
    ctx.strokeStyle = theme.secondary
    ctx.lineWidth = 5
    ctx.strokeRect(128, 126, 96, 96)
    ctx.drawImage(bbbLogo, 134, 132, 84, 84)
  } else if (mascot && theme.hasLogo) {
    ctx.save()
    ctx.fillStyle = 'rgba(0,0,0,0.65)'
    ctx.fillRect(128, 126, 96, 96)
    ctx.strokeStyle = theme.secondary
    ctx.lineWidth = 5
    ctx.strokeRect(128, 126, 96, 96)
    ctx.globalCompositeOperation = 'screen'
    ctx.drawImage(mascot, 134, 132, 84, 84)
    ctx.restore()
  } else {
    ctx.fillStyle = theme.primary
    ctx.fillRect(128, 126, 96, 96)
    ctx.strokeStyle = theme.secondary
    ctx.lineWidth = 5
    ctx.strokeRect(128, 126, 96, 96)
    ctx.fillStyle = '#0b0712'
    ctx.font = 'bold 52px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(theme.name.slice(0, 1).toUpperCase(), 176, 192)
    ctx.textAlign = 'left'
  }

  ctx.textAlign = 'left'
  ctx.fillStyle = theme.accentText
  ctx.font = 'bold 26px monospace'
  ctx.fillText('BYTE BASH BLITZ', 252, 160)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 44px monospace'
  ctx.fillText('PROJECT SHOWCASE', 252, 212)

  // Status badge
  ctx.fillStyle = '#0f3822'
  ctx.fillRect(722, 140, 232, 68)
  ctx.strokeStyle = '#4ade80'
  ctx.lineWidth = 5
  ctx.strokeRect(722, 140, 232, 68)
  ctx.fillStyle = '#bbf7d0'
  ctx.font = 'bold 26px monospace'
  ctx.textAlign = 'center'
  ctx.fillText(pass.checked_in ? 'ATTENDED' : 'REGISTERED', 838, 184)
  ctx.textAlign = 'left'

  // Project Title Plaque
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)'
  ctx.fillRect(108, 294, 864, 168)
  drawBevelRect(ctx, 108, 294, 864, 168, 6, 'rgba(0,0,0,0.65)', 'rgba(255,255,255,0.16)')
  ctx.fillStyle = theme.primary
  ctx.font = 'bold 22px monospace'
  ctx.fillText('PROJECT', 144, 344)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 46px monospace'
  wrapText(ctx, pass.project_title || 'Untitled Project', 144, 404, 790, 52, 2)

  // Recessed Inventory Slot Rows
  const drawSlotBox = (x, y, w, h, label, value) => {
    ctx.fillStyle = 'rgba(8, 6, 14, 0.62)'
    ctx.fillRect(x, y, w, h)
    drawBevelRect(ctx, x, y, w, h, 5, 'rgba(0,0,0,0.68)', 'rgba(255,255,255,0.14)')
    ctx.fillStyle = 'rgba(255,255,255,0.58)'
    ctx.font = 'bold 22px monospace'
    ctx.fillText(label.toUpperCase(), x + 28, y + 40)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 34px monospace'
    const clipped = String(value || '—').length > 26 && w < 500
      ? String(value).slice(0, 25) + '…'
      : String(value || '—').length > 42
      ? String(value).slice(0, 41) + '…'
      : String(value || '—')
    ctx.fillText(clipped, x + 28, y + 86)
  }

  drawSlotBox(108, 496, 420, 118, 'Name', pass.name)
  drawSlotBox(552, 496, 420, 118, 'Clan', pass.clan)
  drawSlotBox(108, 636, 420, 118, 'Pass ID', pass.pass_id || 'LUM-2027-0001')
  drawSlotBox(552, 636, 420, 118, 'Date & Slot', `${dayLabel} · ${pass.slot || 'Slot 01'}`)
  drawSlotBox(108, 776, 864, 118, 'Tech Stack', pass.tech_stack || '—')
  drawSlotBox(
    108,
    916,
    864,
    118,
    `Time Slot · ${meta.venue || 'Google Meet'}`,
    pass.time_window || '07:10 PM – 07:20 PM IST'
  )

  // QR Verification Footer Plaque
  const qrDataUrl = await QRCode.toDataURL(buildQrPayload(pass), {
    width: 260,
    margin: 1,
    color: { dark: '#120d1b', light: '#fffaf2' },
  })
  const qrImg = await loadImage(qrDataUrl)

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.fillRect(108, 1084, 864, 246)
  drawBevelRect(ctx, 108, 1084, 864, 246, 6, theme.secondary, 'rgba(0,0,0,0.65)')

  if (qrImg) {
    ctx.fillStyle = '#fffaf2'
    ctx.fillRect(142, 1110, 194, 194)
    ctx.strokeStyle = theme.primary
    ctx.lineWidth = 6
    ctx.strokeRect(142, 1110, 194, 194)
    ctx.drawImage(qrImg, 152, 1120, 174, 174)
  }

  ctx.fillStyle = theme.secondary
  ctx.font = 'bold 34px monospace'
  ctx.fillText(`${dayLabel.toUpperCase()}, 2027`, 374, 1172)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 28px monospace'
  ctx.fillText(pass.slot || 'Slot 01', 374, 1218)
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '24px monospace'
  ctx.fillText('Scan to open your pass.', 374, 1268)

  if (wordmark) {
    ctx.save()
    ctx.globalAlpha = 0.85
    ctx.drawImage(wordmark, 430, 1362, 220, 62)
    ctx.restore()
  }

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}
