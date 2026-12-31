export type SoundscapeType = 'off' | 'rain' | 'fireplace' | 'library' | 'wind';

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sourceNodes: AudioNode[] = [];
  private crackleTimer: number | null = null;
  private current: SoundscapeType = 'off';
  private volume = 0.35;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createNoiseBuffer(type: 'pink' | 'brown' | 'white', seconds = 4): AudioBuffer {
    const ctx = this.ctx!;
    const bufferSize = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'white') {
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } else if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }
    } else {
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 1.8;
      }
    }
    return buffer;
  }

  stop() {
    if (this.crackleTimer !== null) {
      window.clearInterval(this.crackleTimer);
      this.crackleTimer = null;
    }
    for (const node of this.sourceNodes) {
      try {
        if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
          (node as AudioBufferSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped audio nodes
      }
    }
    this.sourceNodes = [];
    this.current = 'off';
  }

  setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  play(type: SoundscapeType, volume?: number) {
    if (typeof volume === 'number') {
      this.volume = Math.max(0, Math.min(1, volume));
    }
    if (type === 'off') {
      this.stop();
      return;
    }
    this.stop();
    try {
      this.ensureContext();
    } catch {
      return;
    }
    const ctx = this.ctx!;
    const master = this.masterGain!;
    master.gain.setValueAtTime(this.volume, ctx.currentTime);
    this.current = type;

    if (type === 'rain') {
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer('pink', 5);
      noise.loop = true;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 380;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 2600;

      const gain = ctx.createGain();
      gain.gain.value = 0.72;

      noise.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(master);
      noise.start();
      this.sourceNodes.push(noise, highpass, lowpass, gain);
    } else if (type === 'library') {
      // Soft room tone (filtered brown noise + faint warm low hum)
      const brown = ctx.createBufferSource();
      brown.buffer = this.createNoiseBuffer('brown', 6);
      brown.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;

      const gain = ctx.createGain();
      gain.gain.value = 0.65;

      brown.connect(lp);
      lp.connect(gain);
      gain.connect(master);
      brown.start();
      this.sourceNodes.push(brown, lp, gain);
    } else if (type === 'wind') {
      const pink = ctx.createBufferSource();
      pink.buffer = this.createNoiseBuffer('pink', 5);
      pink.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 1.6;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;

      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      const gain = ctx.createGain();
      gain.gain.value = 0.78;

      pink.connect(bp);
      bp.connect(gain);
      gain.connect(master);
      pink.start();
      lfo.start();
      this.sourceNodes.push(pink, bp, lfo, lfoGain, gain);
    } else if (type === 'fireplace') {
      const rumble = ctx.createBufferSource();
      rumble.buffer = this.createNoiseBuffer('brown', 4);
      rumble.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 190;

      const rGain = ctx.createGain();
      rGain.gain.value = 0.55;

      rumble.connect(lp);
      lp.connect(rGain);
      rGain.connect(master);
      rumble.start();
      this.sourceNodes.push(rumble, lp, rGain);

      // Gentle random hearth pops
      this.crackleTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || this.current !== 'fireplace') return;
        if (Math.random() > 0.42) return;
        const popBuf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.018), this.ctx.sampleRate);
        const ch = popBuf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) {
          const env = Math.pow(1 - i / ch.length, 3);
          ch[i] = (Math.random() * 2 - 1) * env * 0.4;
        }
        const pop = this.ctx.createBufferSource();
        pop.buffer = popBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 1400 + Math.random() * 1800;
        const g = this.ctx.createGain();
        g.gain.value = 0.25 + Math.random() * 0.35;
        pop.connect(hp);
        hp.connect(g);
        g.connect(this.masterGain);
        pop.start();
      }, 260);
    }
  }

  getCurrent() {
    return this.current;
  }
}

export const ambientAudio = new AmbientAudioEngine();
