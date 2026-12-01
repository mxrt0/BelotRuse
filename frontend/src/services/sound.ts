import { getSettings } from "./settings.ts";

// Card sounds are synthesized from filtered noise, so no audio files are needed.
let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;

// Browsers start audio suspended until the page is tapped; call this from a user gesture.
export function unlockAudio(): void {
    if (typeof window === "undefined" || !("AudioContext" in window)) return;
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
}

function noiseBuffer(audio: AudioContext): AudioBuffer {
    if (!noise) {
        noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.8), audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    return noise;
}

interface Swoosh {
    duration: number;
    from: number;
    to: number;
    q: number;
    peak: number;
    attack: number;
}

function swoosh(audio: AudioContext, start: number, shape: Swoosh) {
    const source = audio.createBufferSource();
    source.buffer = noiseBuffer(audio);
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = shape.q;
    filter.frequency.setValueAtTime(shape.from, start);
    filter.frequency.exponentialRampToValueAtTime(shape.to, start + shape.duration);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(shape.peak, start + shape.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + shape.duration);
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(start);
    source.stop(start + shape.duration + 0.02);
}

function ready(): AudioContext | null {
    return getSettings().sound && context?.state === "running" ? context : null;
}

// A quick, bright flick of a card onto the felt, ending in a soft tap.
export function playCardSound(): void {
    const audio = ready();
    if (!audio) return;
    const now = audio.currentTime;
    swoosh(audio, now, { duration: 0.13, from: 2400, to: 5600, q: 1.3, peak: 0.36, attack: 0.01 });
    // A light, high click rather than a low thump, so the card lands without bass.
    const tap = audio.createOscillator();
    const tapGain = audio.createGain();
    tap.frequency.setValueAtTime(720, now + 0.11);
    tap.frequency.exponentialRampToValueAtTime(380, now + 0.15);
    tapGain.gain.setValueAtTime(0.0001, now + 0.11);
    tapGain.gain.exponentialRampToValueAtTime(0.05, now + 0.114);
    tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    tap.connect(tapGain).connect(audio.destination);
    tap.start(now + 0.11);
    tap.stop(now + 0.18);
}

// A longer, falling slide as a finished trick is swept to its winner.
export function playCollectSound(): void {
    const audio = ready();
    if (!audio) return;
    swoosh(audio, audio.currentTime, { duration: 0.55, from: 2600, to: 380, q: 0.8, peak: 0.32, attack: 0.14 });
}

export type BidSoundKind = "Bid" | "Pass" | "Contra" | "Recontra";

// Recorded voice clips in public/sounds/, trimmed to the word and matched in loudness.
const actionSoundFiles: Partial<Record<BidSoundKind, string>> = {
    Pass: "/sounds/pass.mp3",
    Contra: "/sounds/contra.mp3",
    Recontra: "/sounds/recontra.mp3"
};

// A bid speaks its contract.
const contractSoundFiles: Record<string, string> = {
    Clubs: "/sounds/clubs.mp3",
    Diamonds: "/sounds/diamonds.mp3",
    Hearts: "/sounds/hearts.mp3",
    Spades: "/sounds/spades.mp3",
    NoTrump: "/sounds/no-trump.mp3",
    AllTrump: "/sounds/all-trump.mp3"
};

const VOICE_VOLUME = 0.85;
const voiceClips = new Map<string, HTMLAudioElement>();

function voiceClip(file: string): HTMLAudioElement {
    let clip = voiceClips.get(file);
    if (!clip) {
        clip = new Audio(file);
        clip.preload = "auto";
        clip.volume = VOICE_VOLUME;
        voiceClips.set(file, clip);
    }
    return clip;
}

export function bidSoundFile(kind: BidSoundKind, contract?: string | null): string | undefined {
    return kind === "Bid" ? (contract ? contractSoundFiles[contract] : undefined) : actionSoundFiles[kind];
}

// Fetch the clips ahead of time so the first bid is not delayed.
export function preloadBidSounds(): void {
    if (typeof Audio === "undefined") return;
    [...Object.values(actionSoundFiles), ...Object.values(contractSoundFiles)].forEach(voiceClip);
}

export function playBidSound(kind: BidSoundKind, contract?: string | null): void {
    const file = bidSoundFile(kind, contract);
    if (!file || !getSettings().sound || typeof Audio === "undefined") return;
    const clip = voiceClip(file);
    clip.currentTime = 0;
    void clip.play().catch(() => undefined);
}

export function vibrate(pattern: number | number[]): void {
    if (getSettings().vibration && typeof navigator !== "undefined" && "vibrate" in navigator)
        navigator.vibrate(pattern);
}

// Flashes the tab title while the page is in the background; returns a stop function.
export function startTitleAlert(message = "● Ваш ход!"): () => void {
    const original = document.title;
    let timer: number | undefined;
    let flashing = false;

    const stop = () => {
        if (timer !== undefined) window.clearInterval(timer);
        timer = undefined;
        flashing = false;
        document.title = original;
    };
    const update = () => {
        if (!document.hidden) return stop();
        if (timer !== undefined) return;
        const tick = () => {
            flashing = !flashing;
            document.title = flashing ? `${message} — ${original}` : original;
        };
        tick();
        timer = window.setInterval(tick, 1000);
    };

    document.addEventListener("visibilitychange", update);
    update();
    return () => {
        document.removeEventListener("visibilitychange", update);
        stop();
    };
}
