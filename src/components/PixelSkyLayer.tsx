import { useEffect, useRef } from 'react'
import { PIX_SKY_GLSL, pixSkyTime } from '@/newhero/pixelSky'
import { getTuner } from '@/newhero/tuner'

/**
 * ฟ้าพิกเซล dither + เมฆก้อนพิกเซลแบบ agentes.chat เต็มกล่องแม่ (Joe 2026-12-05: "update sky ตามแบบ agentes"
 * แล้ว "มันมี cloud แบบเค้าอยู่ เปลี่ยนไปใช้แบบเค้า") — พื้นฟ้าของ What I do (sections/skystory)
 *
 * สูตรเดียวกับฟ้าของ hero และ FallSky (newhero/pixelSky) เวลาเดียวกัน (นาฬิกาของหน้า) — FallSky ขึ้นทับแล้ว
 * ฟ้ากับเมฆตรงกันเป๊ะ · WebGL ดิบหนึ่งแผ่น บัฟเฟอร์ = px CSS (ช่องพิกเซลคมเอง) · วาดเฉพาะตอนอยู่บนจอ ~30 fps
 */
const VS = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'
const FS = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform float uPx;
uniform float uSkyT;
uniform float uTime;
uniform float uDith;
${PIX_SKY_GLSL}
void main() {
  vec2 cell = floor(vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx);
  vec2 cc = (cell + 0.5) * uPx;
  vec3 c = ps_sky(cell, uPx, uRes.y, uSkyT, vec2(0.0), uDith);
  vec4 cl = ps_clouds(cc, cell, uRes, uTime, 0.0);
  gl_FragColor = vec4(mix(c, cl.rgb, cl.a), 1.0);
}
`

export function PixelSkyLayer({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = ref.current
    const gl = cv?.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false })
    if (!cv || !gl) return
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const prog = gl.createProgram()!
    const vs = sh(gl.VERTEX_SHADER, VS)
    const fs = sh(gl.FRAGMENT_SHADER, FS)
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (import.meta.env.DEV) console.error('PixelSkyLayer', gl.getShaderInfoLog(fs))
      return
    }
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(prog, n)
    const uRes = U('uRes')
    const uPx = U('uPx')
    const uSkyT = U('uSkyT')
    const uTime = U('uTime')
    const uDith = U('uDith')

    let raf = 0
    let last = 0
    let vis = false
    const draw = (now: number) => {
      raf = vis ? requestAnimationFrame(draw) : 0
      if (now - last < 32) return
      last = now
      const w = Math.max(1, cv.clientWidth)
      const h = Math.max(1, cv.clientHeight)
      if (cv.width !== w || cv.height !== h) {
        cv.width = w
        cv.height = h
        gl.viewport(0, 0, w, h)
      }
      const t = getTuner()
      gl.uniform2f(uRes, w, h)
      gl.uniform1f(uPx, Math.max(1, t.vecPx))
      gl.uniform1f(uSkyT, pixSkyTime(t.skyCloudDrift))
      gl.uniform1f(uTime, performance.now() / 1000)
      gl.uniform1f(uDith, t.vecDither)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const io = new IntersectionObserver(([e]) => {
      vis = e.isIntersecting
      if (vis && !raf) raf = requestAnimationFrame(draw)
    })
    io.observe(cv)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [])

  return <canvas ref={ref} className={className} style={{ imageRendering: 'pixelated' }} aria-hidden />
}
