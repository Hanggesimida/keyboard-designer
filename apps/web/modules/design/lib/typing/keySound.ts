/**
 * 机械键盘按键音：Web Audio 实时合成（无音频资源），
 * 由带通噪声「咔哒」+ 下滑三角波「闷响」组成，每次带少量随机抖动。
 */

export type KeySoundKind = "key" | "space" | "enter" | "backspace"

interface SoundProfile {
  click: number
  body: number
  decay: number
  gain: number
}

const PROFILES: Readonly<Record<KeySoundKind, SoundProfile>> = {
  key: { click: 3600, body: 190, decay: 0.045, gain: 0.85 },
  space: { click: 2000, body: 115, decay: 0.075, gain: 1 },
  enter: { click: 2500, body: 135, decay: 0.065, gain: 1 },
  backspace: { click: 2900, body: 160, decay: 0.055, gain: 0.9 },
}

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null
let master: GainNode | null = null

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor({ latencyHint: "interactive" })
    const length = Math.floor(ctx.sampleRate * 0.1)
    noise = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    master = ctx.createGain()
    master.gain.value = 0.45
    master.connect(ctx.destination)
  }
  if (ctx.state === "suspended") void ctx.resume()
  return ctx
}

export function keySoundKindForCode(code: string): KeySoundKind {
  if (code === "Space") return "space"
  if (code === "Enter" || code === "NumpadEnter") return "enter"
  if (code === "Backspace") return "backspace"
  return "key"
}

/** 需在用户手势（keydown 等）中调用，浏览器才允许出声 */
export function playKeySound(kind: KeySoundKind): void {
  const ac = ensureContext()
  if (!ac || !noise || !master) return
  const p = PROFILES[kind]
  const t = ac.currentTime
  const jitter = 0.9 + Math.random() * 0.2

  const src = ac.createBufferSource()
  src.buffer = noise
  const band = ac.createBiquadFilter()
  band.type = "bandpass"
  band.frequency.value = p.click * jitter
  band.Q.value = 1.3
  const clickGain = ac.createGain()
  clickGain.gain.setValueAtTime(0.0001, t)
  clickGain.gain.exponentialRampToValueAtTime(0.55 * p.gain, t + 0.002)
  clickGain.gain.exponentialRampToValueAtTime(0.0001, t + p.decay * 0.6)
  src.connect(band).connect(clickGain).connect(master)
  src.start(t)
  src.stop(t + p.decay)

  const osc = ac.createOscillator()
  osc.type = "triangle"
  osc.frequency.setValueAtTime(p.body * 1.7 * jitter, t)
  osc.frequency.exponentialRampToValueAtTime(p.body * jitter, t + 0.03)
  const bodyGain = ac.createGain()
  bodyGain.gain.setValueAtTime(0.0001, t)
  bodyGain.gain.exponentialRampToValueAtTime(0.32 * p.gain, t + 0.003)
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + p.decay)
  osc.connect(bodyGain).connect(master)
  osc.start(t)
  osc.stop(t + p.decay + 0.01)
}
