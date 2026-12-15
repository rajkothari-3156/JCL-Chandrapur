// Auction-night intro: a bass-heavy announcer over a synthesized trailer score.
// The announcer lines are dry recordings in /public/audio/intro (see scripts/generate-intro-voice.sh);
// everything that makes them sound huge — pitch drop, low-end boost, saturation, stadium reverb and
// echo — happens here with Web Audio, as does all of the music. No audio licensing involved.

export const VOICE_LINES = ['01-ladies', '02-welcome', '03-season', '04-teams', '05-legends', '06-let', '07-begin'] as const
type LineId = (typeof VOICE_LINES)[number]

export type IntroPhase = 'idle' | 'ladies' | 'jcl' | 'season' | 'teams' | 'legends' | 'let' | 'begin' | 'logo' | 'end'
export type IntroCue = { at: number; phase?: IntroPhase; hit?: 'braam' | 'impact' | 'drop' }

// < 1 lowers pitch but also slows delivery; much below ~0.93 the announcer starts to sound tired,
// so the depth comes mostly from the EQ below rather than from slowing the clip down.
const VOICE_RATE = 0.94
const BPM = 128

export function prefetchIntroVoice(base = '/audio/intro'): Promise<Record<string, ArrayBuffer>> {
  return Promise.all(
    VOICE_LINES.map(async (id) => {
      const res = await fetch(`${base}/${id}.m4a`)
      if (!res.ok) throw new Error(`Missing intro voice line ${id}`)
      return [id, await res.arrayBuffer()] as const
    })
  ).then((pairs) => Object.fromEntries(pairs))
}

function distortionCurve(amount: number) {
  const n = 2048
  const curve = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x))
  }
  return curve
}

export class AuctionIntro {
  readonly ctx: AudioContext
  private master: GainNode
  private music: GainNode
  private voiceIn: GainNode
  private analyser: AnalyserNode
  private freq: Uint8Array<ArrayBuffer>
  private noise: AudioBuffer
  private buffers: Partial<Record<LineId, AudioBuffer>> = {}
  private sources: AudioScheduledSourceNode[] = []

  constructor() {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    const ctx: AudioContext = new AC()
    this.ctx = ctx

    // master: glue compressor → brick-wall-ish limiter → analyser → speakers
    const glue = ctx.createDynamicsCompressor()
    glue.threshold.value = -14
    glue.ratio.value = 3
    glue.attack.value = 0.01
    glue.release.value = 0.25
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -3
    limiter.knee.value = 0
    limiter.ratio.value = 20
    limiter.attack.value = 0.002
    limiter.release.value = 0.15
    this.master = ctx.createGain()
    this.master.gain.value = 0.9
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 1024
    this.analyser.smoothingTimeConstant = 0.6
    this.freq = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount))
    this.master.connect(glue).connect(limiter).connect(this.analyser).connect(ctx.destination)

    this.music = ctx.createGain()
    this.music.connect(this.master)

    // stadium reverb shared by voice and music hits
    const reverb = ctx.createConvolver()
    reverb.buffer = this.impulse(3.2, 2.6)
    const reverbOut = ctx.createGain()
    reverbOut.gain.value = 0.55
    reverb.connect(reverbOut).connect(this.master)

    // voice chain: rumble cut → big low shelf → chest bump → presence → warm saturation → heavy comp
    this.voiceIn = ctx.createGain()
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 55
    const shelf = ctx.createBiquadFilter()
    shelf.type = 'lowshelf'
    shelf.frequency.value = 220
    shelf.gain.value = 11
    const chest = ctx.createBiquadFilter()
    chest.type = 'peaking'
    chest.frequency.value = 110
    chest.Q.value = 0.9
    chest.gain.value = 5
    const boxy = ctx.createBiquadFilter()
    boxy.type = 'peaking'
    boxy.frequency.value = 500
    boxy.Q.value = 1.2
    boxy.gain.value = -3
    const presence = ctx.createBiquadFilter()
    presence.type = 'peaking'
    presence.frequency.value = 3200
    presence.Q.value = 1
    presence.gain.value = 4
    const sat = ctx.createWaveShaper()
    sat.curve = distortionCurve(4)
    sat.oversample = '4x'
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -30
    comp.ratio.value = 6
    comp.attack.value = 0.004
    comp.release.value = 0.2
    const voiceOut = ctx.createGain()
    voiceOut.gain.value = 2.2
    this.voiceIn.connect(hp).connect(shelf).connect(chest).connect(boxy).connect(presence).connect(sat).connect(comp).connect(voiceOut)
    voiceOut.connect(this.master)

    const send = ctx.createGain()
    send.gain.value = 0.45
    voiceOut.connect(send).connect(reverb)

    // slap-back "PA in a ground" echo
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.29
    const fb = ctx.createGain()
    fb.gain.value = 0.3
    const echoTone = ctx.createBiquadFilter()
    echoTone.type = 'lowpass'
    echoTone.frequency.value = 2200
    const echoOut = ctx.createGain()
    echoOut.gain.value = 0.28
    voiceOut.connect(delay)
    delay.connect(echoTone).connect(fb).connect(delay)
    echoTone.connect(echoOut).connect(this.master)

    this.noise = this.makeNoise(2)
  }

  async load(raw: Record<string, ArrayBuffer>) {
    await Promise.all(
      VOICE_LINES.map(async (id) => {
        // decodeAudioData detaches the buffer, so hand it a copy (StrictMode / replays reuse raw)
        this.buffers[id] = await this.ctx.decodeAudioData(raw[id].slice(0))
      })
    )
  }

  /** 0..1 energy in the low end, for audio-reactive visuals. */
  bass() {
    this.analyser.getByteFrequencyData(this.freq)
    let sum = 0
    for (let i = 1; i <= 8; i++) sum += this.freq[i]
    return sum / (8 * 255)
  }

  stop() {
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(this.master.gain.value, now)
    this.master.gain.linearRampToValueAtTime(0, now + 0.4)
    setTimeout(() => this.ctx.close().catch(() => {}), 600)
  }

  /** Schedules the whole show. Returns visual cues in AudioContext time, plus the end time. */
  start(): { cues: IntroCue[]; end: number } {
    const len = (id: LineId) => (this.buffers[id]?.duration ?? 1.5) / VOICE_RATE
    const T = this.ctx.currentTime + 0.15
    const beat = 60 / BPM

    const tLadies = T + 2.2
    const tBraam1 = tLadies + len('01-ladies') + 0.7
    const tWelcome = tBraam1 + 1.0
    const tBraam2 = tWelcome + len('02-welcome') + 0.6
    const tSeason = tBraam2 + 0.8
    const tTeams = tSeason + len('03-season') + 0.7
    const tLegends = tTeams + len('04-teams') + 0.5
    const tLet = tLegends + len('05-legends') + 0.8
    const tDrop = tLet + len('06-let') + 0.55
    const anthemBeats = 32
    const tOutro = tDrop + anthemBeats * beat
    const end = tOutro + 4

    // --- music ---
    this.drone(T, tLet - 0.1)
    for (let t = T + 0.5; t < tLegends; t += 1.15) this.heartbeat(t, 0.8)
    // the build: heartbeat speeds up under "tonight, legends will be bought"
    let gap = 0.6
    for (let t = tLegends; t < tLet - 0.15; t += gap, gap = Math.max(0.16, gap * 0.9)) this.kick(t, 0.85)
    this.braam(tBraam1, 1)
    this.braam(tBraam2, 1.1)
    this.impact(tTeams, 0.7)
    this.riser(tLegends, tDrop - 0.3)
    this.braam(tDrop, 1.3, 5)
    this.impact(tDrop, 1.2)
    this.crash(tDrop, 0.55)
    this.anthem(tDrop, anthemBeats, beat)
    this.braam(tOutro, 1.1, 4)
    this.crash(tOutro, 0.45)
    this.kick(tOutro, 1.2)

    // --- voice, with the music ducking underneath ---
    const say = (id: LineId, t: number) => {
      this.voice(id, t)
      const g = this.music.gain
      g.setTargetAtTime(0.5, t - 0.05, 0.05)
      g.setTargetAtTime(1, t + len(id), 0.25)
    }
    say('01-ladies', tLadies)
    say('02-welcome', tWelcome)
    say('03-season', tSeason)
    say('04-teams', tTeams)
    say('05-legends', tLegends)
    say('06-let', tLet)
    this.voice('07-begin', tDrop - 0.04) // over the drop, no ducking

    const cues: IntroCue[] = [
      { at: tLadies - 0.3, phase: 'ladies' },
      { at: tBraam1, phase: 'jcl', hit: 'braam' },
      { at: tBraam2, phase: 'season', hit: 'braam' },
      { at: tTeams, phase: 'teams', hit: 'impact' },
      { at: tLegends, phase: 'legends' },
      { at: tLet - 0.2, phase: 'let' },
      { at: tDrop, phase: 'begin', hit: 'drop' },
      { at: tOutro, phase: 'logo', hit: 'braam' }, // the JCL logo lands on the closing braam
      { at: tOutro + 3.6, phase: 'end' },
    ]
    return { cues, end }
  }

  // ---------- building blocks ----------

  private track<T extends AudioScheduledSourceNode>(n: T) {
    this.sources.push(n)
    return n
  }

  private makeNoise(seconds: number) {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    return b
  }

  private impulse(seconds: number, decay: number) {
    const rate = this.ctx.sampleRate
    const b = this.ctx.createBuffer(2, rate * seconds, rate)
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, decay)
    }
    return b
  }

  private noiseSrc(t: number, dur: number) {
    const s = this.track(this.ctx.createBufferSource())
    s.buffer = this.noise
    s.loop = true
    s.start(t)
    s.stop(t + dur)
    return s
  }

  private voice(id: LineId, t: number) {
    const buf = this.buffers[id]
    if (!buf) return
    // main voice plus two slightly detuned doubles panned wide = a thicker, bigger announcer
    const layers: Array<[number, number, number]> = [
      [VOICE_RATE, 0, 1],
      [VOICE_RATE * 0.994, -0.6, 0.3],
      [VOICE_RATE * 1.006, 0.6, 0.3],
    ]
    for (const [rate, pan, gain] of layers) {
      const s = this.track(this.ctx.createBufferSource())
      s.buffer = buf
      s.playbackRate.value = rate
      const g = this.ctx.createGain()
      g.gain.value = gain
      const p = this.ctx.createStereoPanner()
      p.pan.value = pan
      s.connect(g).connect(p).connect(this.voiceIn)
      s.start(t + (pan === 0 ? 0 : 0.012))
    }
  }

  kick(t: number, vol = 1) {
    const o = this.track(this.ctx.createOscillator())
    o.frequency.setValueAtTime(160, t)
    o.frequency.exponentialRampToValueAtTime(40, t + 0.16)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55)
    o.connect(g).connect(this.music)
    o.start(t)
    o.stop(t + 0.6)
  }

  private heartbeat(t: number, vol: number) {
    this.kick(t, vol)
    this.kick(t + 0.24, vol * 0.7)
  }

  private hat(t: number, vol = 0.12) {
    const s = this.noiseSrc(t, 0.08)
    const f = this.ctx.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.value = 7500
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06)
    s.connect(f).connect(g).connect(this.music)
  }

  private crash(t: number, vol = 0.4) {
    const s = this.noiseSrc(t, 3.2)
    const f = this.ctx.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.value = 4500
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 3)
    s.connect(f).connect(g).connect(this.music)
  }

  /** Low thud + noise body: the punch under a scene change. */
  private impact(t: number, vol = 1) {
    this.kick(t, vol * 1.2)
    const sub = this.track(this.ctx.createOscillator())
    sub.frequency.setValueAtTime(55, t)
    sub.frequency.exponentialRampToValueAtTime(28, t + 2)
    const sg = this.ctx.createGain()
    sg.gain.setValueAtTime(vol * 0.9, t)
    sg.gain.exponentialRampToValueAtTime(0.001, t + 2.2)
    sub.connect(sg).connect(this.music)
    sub.start(t)
    sub.stop(t + 2.3)

    const n = this.noiseSrc(t, 1.2)
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(1800, t)
    f.frequency.exponentialRampToValueAtTime(120, t + 1)
    const ng = this.ctx.createGain()
    ng.gain.setValueAtTime(vol * 0.5, t)
    ng.gain.exponentialRampToValueAtTime(0.001, t + 1.1)
    n.connect(f).connect(ng).connect(this.music)
  }

  /** The trailer "BRAAAM": detuned saws on A, filter blooming open, driven hard. */
  private braam(t: number, vol = 1, dur = 3.6) {
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.Q.value = 2
    f.frequency.setValueAtTime(120, t)
    f.frequency.exponentialRampToValueAtTime(1500, t + 0.22)
    f.frequency.exponentialRampToValueAtTime(220, t + dur)
    const drive = this.ctx.createWaveShaper()
    drive.curve = distortionCurve(25)
    drive.oversample = '4x'
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.32 * vol, t + 0.05)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    f.connect(drive).connect(g).connect(this.music)

    for (const hz of [55, 55.35, 54.7, 82.41, 110, 110.4]) {
      const o = this.track(this.ctx.createOscillator())
      o.type = 'sawtooth'
      o.frequency.value = hz
      o.connect(f)
      o.start(t)
      o.stop(t + dur + 0.1)
    }
    // clean sub underneath so the distortion doesn't eat the low end
    const sub = this.track(this.ctx.createOscillator())
    sub.frequency.value = 55
    const sg = this.ctx.createGain()
    sg.gain.setValueAtTime(0.0001, t)
    sg.gain.exponentialRampToValueAtTime(0.7 * vol, t + 0.04)
    sg.gain.exponentialRampToValueAtTime(0.001, t + dur)
    sub.connect(sg).connect(this.music)
    sub.start(t)
    sub.stop(t + dur + 0.1)
  }

  private drone(t0: number, t1: number) {
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(160, t0)
    f.frequency.linearRampToValueAtTime(900, t1)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0, t0)
    g.gain.linearRampToValueAtTime(0.16, t0 + 4)
    g.gain.setValueAtTime(0.16, t1 - 0.25)
    g.gain.linearRampToValueAtTime(0, t1)
    f.connect(g).connect(this.music)
    for (const [hz, type] of [
      [55, 'sawtooth'],
      [55.25, 'sawtooth'],
      [82.41, 'sawtooth'],
      [110.3, 'sawtooth'],
      [55, 'sine'],
    ] as const) {
      const o = this.track(this.ctx.createOscillator())
      o.type = type
      o.frequency.value = hz
      o.connect(f)
      o.start(t0)
      o.stop(t1 + 0.1)
    }
  }

  private riser(t0: number, t1: number) {
    const n = this.noiseSrc(t0, t1 - t0)
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 2.5
    bp.frequency.setValueAtTime(250, t0)
    bp.frequency.exponentialRampToValueAtTime(9000, t1)
    const ng = this.ctx.createGain()
    ng.gain.setValueAtTime(0.0001, t0)
    ng.gain.exponentialRampToValueAtTime(0.5, t1)
    ng.gain.setValueAtTime(0, t1)
    n.connect(bp).connect(ng).connect(this.music)

    const o = this.track(this.ctx.createOscillator())
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(110, t0)
    o.frequency.exponentialRampToValueAtTime(1320, t1)
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2500
    const og = this.ctx.createGain()
    og.gain.setValueAtTime(0.0001, t0)
    og.gain.exponentialRampToValueAtTime(0.09, t1)
    og.gain.setValueAtTime(0, t1)
    o.connect(lp).connect(og).connect(this.music)
    o.start(t0)
    o.stop(t1 + 0.05)
  }

  /** Post-drop anthem: four-on-the-floor, pumping Am–F–C–G stabs, driving bass. */
  private anthem(t0: number, beats: number, beat: number) {
    const chords = [
      [220, 261.63, 329.63],
      [174.61, 220, 261.63],
      [196, 261.63, 329.63],
      [196, 246.94, 293.66],
    ]
    const roots = [55, 43.65, 65.41, 49]
    const bars = Math.ceil(beats / 4)

    const pad = this.ctx.createGain()
    const padTone = this.ctx.createBiquadFilter()
    padTone.type = 'lowpass'
    padTone.frequency.setValueAtTime(900, t0)
    padTone.frequency.linearRampToValueAtTime(3200, t0 + beats * beat)
    padTone.connect(pad).connect(this.music)

    const bass = this.ctx.createBiquadFilter()
    bass.type = 'lowpass'
    bass.frequency.value = 320
    bass.connect(this.music)

    for (let bar = 0; bar < bars; bar++) {
      const tb = t0 + bar * 4 * beat
      const ci = bar % 4
      for (const hz of chords[ci]) {
        for (const det of [-6, 6]) {
          const o = this.track(this.ctx.createOscillator())
          o.type = 'sawtooth'
          o.frequency.value = hz
          o.detune.value = det
          o.connect(padTone)
          o.start(tb)
          o.stop(tb + 4 * beat)
        }
      }
      for (let e = 0; e < 8; e++) {
        const te = tb + (e * beat) / 2
        const o = this.track(this.ctx.createOscillator())
        o.type = 'sawtooth'
        o.frequency.value = roots[ci] * (e % 2 ? 2 : 1)
        const g = this.ctx.createGain()
        g.gain.setValueAtTime(0.0001, te)
        g.gain.linearRampToValueAtTime(0.38, te + 0.01)
        g.gain.exponentialRampToValueAtTime(0.001, te + beat / 2)
        o.connect(g).connect(bass)
        o.start(te)
        o.stop(te + beat / 2 + 0.02)
      }
    }
    for (let b = 0; b < beats; b++) {
      const tb = t0 + b * beat
      // sidechain pump on the pad
      pad.gain.setValueAtTime(0.02, tb)
      pad.gain.linearRampToValueAtTime(0.13, tb + beat * 0.7)
      this.kick(tb, b === 0 ? 1.3 : 1)
      this.hat(tb + beat / 2, 0.14)
      if (b % 8 === 7) this.hat(tb + beat * 0.75, 0.1)
    }
    pad.gain.setValueAtTime(0.13, t0 + beats * beat)
    pad.gain.exponentialRampToValueAtTime(0.001, t0 + beats * beat + 3)
  }
}
