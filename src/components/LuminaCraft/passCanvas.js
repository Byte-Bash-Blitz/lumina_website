import QRCode from 'qrcode'
import { formatYearDisplay, getClanTheme, getStageLabel } from './showcaseConfig'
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

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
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

/**
 * Render a crisp, Instagram/WhatsApp-ready 1080×1500 PNG collectible pass
 * directly on a 2D <canvas> (reliable on iOS/Android Safari and desktop).
 */
export async function renderPassToBlob(pass, meta = {}) {
  const theme = getClanTheme(pass.clan)
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1500
  const ctx = canvas.getContext('2d')

  // Background gradient matching official clan palette
  const bg = ctx.createLinearGradient(0, 0, 1080, 1500)
  bg.addColorStop(0, theme.bgTop)
  bg.addColorStop(0.55, theme.bgBottom)
  bg.addColorStop(1, '#09070f')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1080, 1500)

  // Subtle voxel pixel grid backdrop
  ctx.strokeStyle = 'rgba(255,255,255,0.04)'
  ctx.lineWidth = 2
  for (let gx = 0; gx < 1080; gx += 48) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, 1500); ctx.stroke()
  }
  for (let gy = 0; gy < 1500; gy += 48) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(1080, gy); ctx.stroke()
  }

  // Outer crystal beveled card frame
  drawRoundedRect(ctx, 56, 56, 968, 1388, 28)
  ctx.strokeStyle = theme.border
  ctx.lineWidth = 10
  ctx.stroke()

  drawRoundedRect(ctx, 78, 78, 924, 1344, 18)
  ctx.strokeStyle = theme.primary + '88'
  ctx.lineWidth = 4
  ctx.stroke()

  // Corner pixel diamonds
  ctx.fillStyle = theme.secondary
  ;[
    [76, 76], [984, 76], [76, 1404], [984, 1404],
  ].forEach(([cx, cy]) => ctx.fillRect(cx - 10, cy - 10, 20, 20))

  // Top Header Strip
  ctx.fillStyle = theme.primary + '25'
  ctx.fillRect(82, 82, 916, 160)

  const mascot = await loadImage('/lumina.webp')
  const logo = await loadImage('/logo.webp')

  if (mascot && theme.id === 'Lumina') {
    ctx.save()
    ctx.beginPath()
    ctx.arc(170, 162, 54, 0, Math.PI * 2)
    ctx.fillStyle = '#07060d'
    ctx.fill()
    ctx.strokeStyle = theme.secondary
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.clip()
    ctx.drawImage(mascot, 118, 110, 104, 104)
    ctx.restore()
  } else {
    ctx.fillStyle = theme.primary
    ctx.fillRect(126, 118, 86, 86)
    ctx.fillStyle = '#0a0712'
    ctx.font = 'bold 46px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(theme.name.slice(0, 1).toUpperCase(), 169, 178)
    ctx.textAlign = 'left'
  }

  ctx.textAlign = 'left'
  ctx.fillStyle = theme.accentText
  ctx.font = 'bold 28px monospace'
  ctx.fillText(`CLAN ${theme.name.toUpperCase()}`, 250, 148)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 40px monospace'
  ctx.fillText('PROJECT SHOWCASE', 250, 198)

  if (logo) {
    ctx.drawImage(logo, 825, 134, 142, 52)
  }

  // Serial Pass ID + Registered Pill
  drawRoundedRect(ctx, 110, 286, 520, 74, 12)
  ctx.fillStyle = '#0b0a12'
  ctx.fill()
  ctx.strokeStyle = theme.primary
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = theme.secondary
  ctx.font = 'bold 34px monospace'
  ctx.fillText(pass.pass_id || 'LUM-2027-0001', 142, 335)

  drawRoundedRect(ctx, 660, 286, 310, 74, 12)
  ctx.fillStyle = '#0f3822'
  ctx.fill()
  ctx.strokeStyle = '#55ff88'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = '#9dffbc'
  ctx.font = 'bold 28px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('● REGISTERED', 815, 334)
  ctx.textAlign = 'left'

  // Project Title Highlight Box
  drawRoundedRect(ctx, 110, 405, 860, 210, 18)
  ctx.fillStyle = 'rgba(0,0,0,0.42)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = theme.primary
  ctx.font = 'bold 24px monospace'
  ctx.fillText((pass.category || 'SHOWCASE BUILD').toUpperCase(), 148, 460)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 46px monospace'
  wrapText(ctx, pass.project_title || 'Untitled Project', 148, 522, 780, 56, 2)

  // Participant Details Grid
  const rows = [
    ['PARTICIPANT', pass.name || '—'],
    ['DEPARTMENT', `${pass.department || '—'} · ${formatYearDisplay(pass.year)}`],
    ['CLAN', pass.clan || '—'],
    ['DAY & SLOT', `${getStageLabel(pass.day || pass.event_id)} · ${pass.slot || 'Pending'}`],
    ['TIME WINDOW', pass.time_window || '07:00 PM – 07:10 PM IST'],
    ['FORMAT', pass.participation_type === 'Team' ? `Team (${pass.team_members || 'Members'})` : 'Individual'],
    ['VENUE', meta.venue || 'Google Meet'],
  ]

  let ry = 678
  rows.forEach(([label, val]) => {
    ctx.fillStyle = theme.accentText + 'bb'
    ctx.font = 'bold 22px monospace'
    ctx.fillText(label, 120, ry)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 28px monospace'
    ctx.textAlign = 'right'
    const clipped = String(val).length > 34 ? String(val).slice(0, 33) + '…' : String(val)
    ctx.fillText(clipped, 960, ry)
    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(255,255,255,0.09)'
    ctx.fillRect(120, ry + 20, 840, 2)
    ry += 62
  })

  // QR Verification Footer Card
  const qrDataUrl = await QRCode.toDataURL(buildQrPayload(pass), {
    width: 260,
    margin: 1,
    color: { dark: '#141020', light: '#fff9f2' },
  })
  const qrImg = await loadImage(qrDataUrl)

  drawRoundedRect(ctx, 110, 1126, 860, 252, 20)
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.fill()
  ctx.strokeStyle = theme.border + '88'
  ctx.lineWidth = 3
  ctx.stroke()

  if (qrImg) {
    drawRoundedRect(ctx, 140, 1152, 200, 200, 12)
    ctx.fillStyle = '#fff9f2'
    ctx.fill()
    ctx.drawImage(qrImg, 148, 1160, 184, 184)
  }

  ctx.fillStyle = theme.secondary
  ctx.font = 'bold 30px monospace'
  ctx.fillText('OFFICIAL EXHIBITOR PASS', 378, 1218)
  ctx.fillStyle = '#e2e8f0'
  ctx.font = '24px monospace'
  ctx.fillText('Scan to open 3D pass & verify.', 378, 1264)
  ctx.fillStyle = theme.accentText + 'aa'
  ctx.font = '22px monospace'
  ctx.fillText('BYTE BASH BLITZ · CLAN LUMINA', 378, 1316)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}
