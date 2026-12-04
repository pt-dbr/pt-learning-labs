'use strict';

const studioAudio = (() => {
  let context, output, noise, piano;
  const pianoBuffers = new Map();
  let volume = .35;
  const active = new Set();
  async function start() {
    if (!context) {
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = volume * .48;
      const compressor = context.createDynamicsCompressor();
      output.connect(compressor).connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (context.state !== 'running') await context.resume();
  }
  function voice(source, time, length, level, attack, filter, sustain = false) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001, level), time + attack);
    if (sustain) gain.gain.setValueAtTime(level, time + Math.max(attack, length - .09));
    gain.gain.exponentialRampToValueAtTime(.0001, time + length);
    if (filter) source.connect(filter).connect(gain);
    else source.connect(gain);
    gain.connect(output);
    const stop = () => {
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(.0001, now, .008);
      try { source.stop(now + .03); } catch {}
    };
    active.add(stop);
    source.onended = () => { active.delete(stop); source.disconnect(); filter?.disconnect(); gain.disconnect(); };
    source.start(time);
    source.stop(time + length + .01);
    return stop;
  }
  function tone(frequency, time, length, level, wave = 'sine', end = frequency) {
    const source = context.createOscillator();
    source.type = wave;
    source.frequency.setValueAtTime(frequency, time);
    source.frequency.exponentialRampToValueAtTime(end, time + length * .55);
    return voice(source, time, length, level, .008);
  }
  function burst(time, length, level, frequency, type = 'highpass') {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    return voice(source, time, length, level, .004, filter);
  }
  function drum(id, time, level) {
    const n = level * .7;
    switch (id) {
      case 'kick': tone(145, time, .28, n, 'sine', 45); break;
      case 'snare': burst(time, .20, n, 900); tone(180, time, .1, n * .36, 'triangle', 120); break;
      case 'closed': burst(time, .065, n * .45, 6800); break;
      case 'open': burst(time, .29, n * .44, 6400); break;
      case 'clap': for (const delay of [0, .012, .023]) burst(time + delay, .10, n * .39, 1300, 'bandpass'); break;
      case 'tom': tone(190, time, .22, n * .64, 'sine', 93); break;
      case 'cymbal': burst(time, .75, n * .46, 4100); break;
      case 'shaker': burst(time, .12, n * .44, 3900, 'bandpass'); break;
      case 'click': tone(level > .5 ? 1350 : 880, time, .075, .19); break;
    }
  }
  function keys(midi, time, length) {
    const root = [...pianoBuffers.keys()].sort((a,b) => Math.abs(a-midi) - Math.abs(b-midi))[0];
    if (root !== undefined) {
      const source = context.createBufferSource();
      source.buffer = pianoBuffers.get(root);
      source.playbackRate.value = 2 ** ((midi - root) / 12);
      return voice(source, time, length, .56, .005, undefined, true);
    }
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const base = tone(frequency, time, length, .32);
    const harmonic = tone(frequency * 2, time, Math.min(.34, length), .10, 'triangle');
    return () => { base(); harmonic(); };
  }
  return {
    start, drum, keys,
    preparePiano() {
      piano ??= Promise.all(Object.entries(pianoSamples).map(async ([note, encoded]) => {
        const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
        const buffer = await context.decodeAudioData(bytes.buffer);
        pianoBuffers.set(Number(note), buffer);
      }));
      return piano;
    },
    now: () => context.currentTime,
    stop: () => { for (const end of active) end(); },
    volume(value) { volume = value; if (context) output.gain.setTargetAtTime(volume * .48, context.currentTime, .02); },
  };
})();
