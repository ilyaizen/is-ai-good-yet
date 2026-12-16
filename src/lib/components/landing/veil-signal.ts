/**
 * Original ASCII signal-field renderer for the V1 intro veil.
 *
 * Every frame projects a small 3D double-strand signal into the character grid, keeps the
 * nearest point per cell with a z-buffer, and maps density to a glyph ramp. The mark's
 * clearance opens while the field thins; the handoff cuts to ground and reveals the prompt
 * through a ragged radial wavefront. No reference code or assets are used.
 */

export interface SignalPalette {
  ground: string
  bright: string
  mid: string
  dim: string
}

export interface SignalGrid {
  cols: number
  rows: number
  cellW: number
  cellH: number
  fontSize: number
}

const DENSITY_RAMP = " .,:;+=*xX#%@"
const REVEAL_GLYPHS = "░▒▓█#*+=·"

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function smoothstep(value: number): number {
  const v = clamp01(value)
  return v * v * (3 - 2 * v)
}

function easeOutCubic(value: number): number {
  const v = clamp01(value)
  return 1 - (1 - v) ** 3
}

export function signalGrid(width: number, height: number): SignalGrid {
  const cols = Math.max(28, Math.min(84, Math.round(width / 14)))
  const rows = Math.max(18, Math.min(46, Math.round(height / 22)))
  const cellW = width / cols
  const cellH = height / rows
  const fontSize = Math.max(9, Math.min(cellH * 0.86, cellW * 1.15))
  return { cols, rows, cellW, cellH, fontSize }
}

function hash(index: number): number {
  const v = Math.sin(index * 12.9898 + 78.233) * 43758.5453
  return v - Math.floor(v)
}

export function drawSignalGenesis(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
  timeMs: number,
  palette: SignalPalette
): void {
  const p = clamp01(progress)
  const grid = signalGrid(width, height)
  const { cols, rows, cellW, cellH, fontSize } = grid
  const brightness = new Float32Array(cols * rows)
  const depth = new Float32Array(cols * rows).fill(Number.POSITIVE_INFINITY)

  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = palette.ground
  ctx.fillRect(0, 0, width, height)

  const t = timeMs / 1000
  const grow = easeOutCubic(clamp01(p / 0.26))
  const fold = smoothstep((p - 0.24) / 0.42)
  const resolve = smoothstep((p - 0.62) / 0.24)
  const open = smoothstep((p - 0.84) / 0.16)
  const fieldScale = (0.5 + 0.5 * grow) * (1 - 0.56 * resolve - 0.24 * open)
  const density = 1 - 0.4 * resolve - 0.42 * open
  const cx = cols / 2
  const cy = rows / 2
  const scaleX = cols * 0.38 * fieldScale
  const scaleY = rows * 0.45 * fieldScale
  const rotY = t * 0.55 + fold * 0.5
  const tilt = 0.32 + 0.22 * Math.sin(t * 0.4) + fold * 0.35
  const cosY = Math.cos(rotY)
  const sinY = Math.sin(rotY)
  const cosX = Math.cos(tilt)
  const sinX = Math.sin(tilt)
  const perspective = 3.8

  const clearHalfX = cols * 0.5 * (0.2 + 0.16 * resolve)
  const clearHalfY = rows * 0.5 * (0.23 + 0.16 * resolve)

  function project(x: number, y: number, z: number, weight: number): void {
    const x1 = x * cosY - z * sinY
    const z1 = x * sinY + z * cosY
    const y1 = y * cosX - z1 * sinX
    const z2 = y * sinX + z1 * cosX
    const zz = z2 + perspective
    if (zz <= 0.25) return
    const k = perspective / zz
    const gx = Math.round(cx + x1 * k * scaleX)
    const gy = Math.round(cy + y1 * k * scaleY)
    if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return
    const index = gy * cols + gx
    if (z2 > depth[index]) return
    depth[index] = z2
    let value = weight

    if (resolve > 0) {
      const nx = Math.abs(gx - cx) / Math.max(1, clearHalfX)
      const ny = Math.abs(gy - cy) / Math.max(1, clearHalfY)
      const outside = smoothstep((Math.max(nx, ny) - 1) / 0.9)
      value *= 1 - 0.96 * resolve * (1 - outside)
    }

    brightness[index] = Math.min(1, value * density)
  }

  // Two twisted strands: the sentiment signal folding around its own axis.
  const helixCount = 1700
  for (let i = 0; i < helixCount; i += 1) {
    const u = i / helixCount
    const strand = i % 2 === 0 ? 0 : Math.PI
    const angle = u * Math.PI * 4 + strand + t * 0.35
    const radius = (0.62 + 0.2 * Math.sin(angle * 0.75 + t * 0.8)) * (1 + 0.22 * fold) * (1 - 0.18 * open)
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    const y = (u - 0.5) * 1.46 + 0.12 * Math.sin(angle * 2.1 + t) * fold
    project(x, y, z, 0.9)
  }

  // Three slow orbit rings frame the form during excitation and fold.
  const orbitFade = (1 - 0.72 * resolve - 0.25 * open) * grow
  if (orbitFade > 0.02) {
    const tilts = [
      [0.5, 0.2],
      [-0.7, 1.2],
      [1.15, -0.5],
    ] as const
    for (let ring = 0; ring < tilts.length; ring += 1) {
      const radius = 0.8 + ring * 0.16
      const [ax, az] = tilts[ring]
      const spin = t * (0.32 + ring * 0.08) * (ring % 2 === 0 ? 1 : -1)
      for (let i = 0; i < 110; i += 1) {
        const a = (i / 110) * Math.PI * 2 + spin
        const x0 = Math.cos(a) * radius
        const z0 = Math.sin(a) * radius
        const y0 = Math.sin(a * 2 + ring) * 0.12
        const y1 = y0 * Math.cos(ax) - z0 * Math.sin(ax)
        const z1 = y0 * Math.sin(ax) + z0 * Math.cos(az)
        project(x0, y1, z1, 0.46 * orbitFade)
      }
    }
  }

  // Sparse dust keeps the field alive while the form resolves into the mark.
  const dustFade = (1 - 0.7 * open) * grow
  for (let i = 0; i < 60; i += 1) {
    const a = hash(i * 3.1) * Math.PI * 2 + t * 0.25 * (i % 2 === 0 ? 1 : -1)
    const b = hash(i * 7.7 + 4) * Math.PI - Math.PI / 2
    const radius = 0.96 + hash(i * 5.3) * 0.32
    const x = Math.cos(a) * Math.cos(b) * radius
    const y = Math.sin(b) * radius
    const z = Math.sin(a) * Math.cos(b) * radius
    project(x, y, z, 0.28 * dustFade)
  }

  ctx.font = `${fontSize}px "Share Tech Mono", "IBM Plex Mono", ui-monospace, monospace`
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"

  for (let gy = 0; gy < rows; gy += 1) {
    const py = gy * cellH + cellH / 2
    for (let gx = 0; gx < cols; gx += 1) {
      const value = brightness[gy * cols + gx]
      if (value < 0.12) continue
      const level = Math.min(DENSITY_RAMP.length - 1, Math.floor(value * DENSITY_RAMP.length))
      const glyph = DENSITY_RAMP[level]
      if (glyph === " ") continue
      ctx.fillStyle = value > 0.62 ? palette.bright : value > 0.32 ? palette.mid : palette.dim
      ctx.fillText(glyph, gx * cellW + cellW / 2, py)
    }
  }
}

export function drawSignalBeat(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: SignalPalette
): void {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = palette.ground
  ctx.fillRect(0, 0, width, height)
}

export function drawSignalReveal(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
  palette: SignalPalette
): void {
  const p = clamp01(progress)
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = palette.ground
  ctx.fillRect(0, 0, width, height)
  if (p <= 0) return

  const centerX = width * 0.5
  const centerY = height * 0.44
  const maxRadius = Math.hypot(width * 0.5, height * 0.5) * 1.02
  const radius = easeOutCubic(p) * maxRadius
  const segments = 180

  ctx.save()
  ctx.globalCompositeOperation = "destination-out"
  ctx.beginPath()
  for (let i = 0; i <= segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2
    const ragged = (hash(i + 17) - 0.5) * 22 + Math.sin(angle * 5 + p * 6) * 10
    const r = Math.max(0, radius + ragged * (0.4 + 0.6 * (1 - p)))
    const x = centerX + Math.cos(angle) * r
    const y = centerY + Math.sin(angle) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  if (radius > 4) {
    const glyphSize = Math.max(11, Math.min(18, width / 62))
    ctx.font = `${glyphSize}px "Share Tech Mono", "IBM Plex Mono", ui-monospace, monospace`
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    const ringCount = Math.min(180, Math.floor((Math.PI * 2 * radius) / (glyphSize * 1.35)))
    for (let i = 0; i < ringCount; i += 1) {
      const angle = (i / ringCount) * Math.PI * 2
      const ragged = (hash(i + 53) - 0.5) * 16 + Math.sin(angle * 5 + p * 6) * 8
      const r = Math.max(0, radius + ragged * (0.4 + 0.6 * (1 - p)))
      const glyph = REVEAL_GLYPHS[Math.floor(hash(i + 91) * REVEAL_GLYPHS.length)]
      ctx.fillStyle = i % 3 === 0 ? palette.bright : i % 2 === 0 ? palette.mid : palette.dim
      ctx.globalAlpha = 0.85 * (1 - p * 0.35)
      ctx.fillText(glyph, centerX + Math.cos(angle) * r, centerY + Math.sin(angle) * r)
    }
    ctx.globalAlpha = 1
  }
}
