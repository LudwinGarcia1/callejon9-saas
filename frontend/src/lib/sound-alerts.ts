/**
 * Alertas sonoras sintetizadas con Web Audio API (sin archivos MP3 externos).
 * Se silencian de forma segura en SSR, pruebas sin AudioContext o cuando el
 * navegador aun no ha registrado una interaccion del usuario.
 */

type AudioContextCtor = typeof AudioContext;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function playToneSequence(notes: ReadonlyArray<{ freq: number; start: number; duration: number; gain: number; type?: OscillatorType }>): boolean {
  const ctx = getAudioContext();
  if (!ctx) {
    return false;
  }
  try {
    const base = ctx.currentTime;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = note.type ?? "sine";
      osc.frequency.setValueAtTime(note.freq, base + note.start);
      amp.gain.setValueAtTime(0.0001, base + note.start);
      amp.gain.exponentialRampToValueAtTime(note.gain, base + note.start + 0.02);
      amp.gain.exponentialRampToValueAtTime(0.0001, base + note.start + note.duration);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(base + note.start);
      osc.stop(base + note.start + note.duration + 0.02);
    }
    const maxEnd = Math.max(...notes.map((n) => n.start + n.duration));
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, Math.ceil((maxEnd + 0.15) * 1000));
    return true;
  } catch {
    ctx.close().catch(() => {});
    return false;
  }
}

/** Campana cálida de dos tonos cuando entra una comanda nueva al KDS. */
export function playKitchenOrderChime(): boolean {
  return playToneSequence([
    { freq: 659.25, start: 0, duration: 0.18, gain: 0.18, type: "triangle" }, // E5
    { freq: 880.0, start: 0.16, duration: 0.32, gain: 0.22, type: "triangle" }, // A5
  ]);
}

/** Timbre de servicio nítido cuando una mesa llama al mesero desde el Menú QR. */
export function playWaiterCallChime(): boolean {
  return playToneSequence([
    { freq: 1046.5, start: 0, duration: 0.14, gain: 0.16, type: "sine" }, // C6
    { freq: 1318.5, start: 0.15, duration: 0.14, gain: 0.16, type: "sine" }, // E6
    { freq: 1567.98, start: 0.3, duration: 0.28, gain: 0.18, type: "sine" }, // G6
  ]);
}
