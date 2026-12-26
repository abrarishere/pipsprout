export function createSoundPlayer(sounds) {
  let audioContext = null;

  return (name, enabled = true) => {
    if (!enabled) return;
    const notes = sounds[name];
    if (!notes) throw new RangeError("Unknown sound: " + name);

    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return;
    if (!audioContext) audioContext = new AudioContextConstructor();

    const startAt = audioContext.currentTime;
    notes.forEach(([frequency, offset, duration, type, volume]) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type || "triangle";
      oscillator.frequency.setValueAtTime(frequency, startAt + offset);
      gain.gain.setValueAtTime(0.0001, startAt + offset);
      gain.gain.exponentialRampToValueAtTime(volume || 0.025, startAt + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(startAt + offset);
      oscillator.stop(startAt + offset + duration + 0.01);
    });
  };
}
