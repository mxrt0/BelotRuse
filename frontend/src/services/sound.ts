import { getSettings } from "./settings.ts";
import { t } from "./i18n.ts";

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

// A short, airy whoosh as a card glides onto the felt: the same family as the trick sweep,
// but quicker, higher and lighter so the two stay distinct.
export function playCardSound(): void {
    const audio = ready();
    if (!audio) return;
    swoosh(audio, audio.currentTime, { duration: 0.24, from: 3400, to: 1100, q: 0.9, peak: 0.2, attack: 0.05 });
}

// A longer, falling slide as a finished trick is swept to its winner.
export function playCollectSound(): void {
    const audio = ready();
    if (!audio) return;
    swoosh(audio, audio.currentTime, { duration: 0.55, from: 2600, to: 380, q: 0.8, peak: 0.32, attack: 0.14 });
}

// A single chip tick: a very short, narrow burst high in the spectrum.
function click(audio: AudioContext, start: number, frequency: number, peak: number) {
    swoosh(audio, start, { duration: 0.045, from: frequency, to: frequency * 0.8, q: 7, peak, attack: 0.003 });
}

// Chips landing in the pot: a few quick ticks, or a longer spill for an all-in.
export function playChipSound(heavy = false): void {
    const audio = ready();
    if (!audio) return;
    const now = audio.currentTime;
    const ticks = heavy ? [0, 0.04, 0.075, 0.12, 0.15, 0.2, 0.26, 0.33] : [0, 0.045, 0.085];
    ticks.forEach((offset, index) => click(audio, now + offset, [4200, 3500, 4800, 3900][index % 4], heavy ? 0.24 : 0.2));
}

// Two soft knocks on the felt.
export function playCheckSound(): void {
    const audio = ready();
    if (!audio) return;
    for (const offset of [0, 0.13])
        swoosh(audio, audio.currentTime + offset, { duration: 0.09, from: 700, to: 380, q: 1.4, peak: 0.45, attack: 0.004 });
}

// Cards pushed away face down: lower and quieter than a card being played.
export function playFoldSound(): void {
    const audio = ready();
    if (!audio) return;
    swoosh(audio, audio.currentTime, { duration: 0.3, from: 1500, to: 520, q: 0.8, peak: 0.12, attack: 0.06 });
}

// A pot raked in: a cascade of chips that slows down as it settles.
export function playWinSound(): void {
    const audio = ready();
    if (!audio) return;
    let offset = 0;
    for (let index = 0; index < 11; index++) {
        click(audio, audio.currentTime + offset, [4600, 3800, 4200, 3400][index % 4], 0.22 - index * 0.012);
        offset += 0.035 + index * 0.009;
    }
}

function tone(audio: AudioContext, start: number, frequency: number, duration: number, peak: number) {
    const oscillator = audio.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
}

// A gentle rising two-note chime when it becomes your turn.
export function playTurnChime(): void {
    const audio = ready();
    if (!audio) return;
    tone(audio, audio.currentTime, 659, 0.22, 0.12);
    tone(audio, audio.currentTime + 0.14, 880, 0.3, 0.12);
}

export type BidSoundKind = "Bid" | "Pass" | "Contra" | "Recontra";
export type AnnouncementSoundKind = "Sequence" | "FourOfAKind" | "Belote";

// Recorded voice clips in public/sounds/, trimmed to the word and matched in loudness
// with scripts/audio/process-voice.py.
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

// Declarations speak their name: терца, 50, 100 (five cards or more), каре, белот.
const sequenceSoundFiles: Record<number, string> = {
    3: "/sounds/tierce.mp3",
    4: "/sounds/fifty.mp3",
    5: "/sounds/hundred.mp3"
};
const otherAnnouncementFiles = { FourOfAKind: "/sounds/carre.mp3", Belote: "/sounds/belote.mp3" };

export function bidSoundFile(kind: BidSoundKind, contract?: string | null): string | undefined {
    return kind === "Bid" ? (contract ? contractSoundFiles[contract] : undefined) : actionSoundFiles[kind];
}

export function announcementSoundFile(kind: AnnouncementSoundKind, cardCount?: number | null): string | undefined {
    if (kind !== "Sequence") return otherAnnouncementFiles[kind];
    return cardCount && cardCount >= 3 ? sequenceSoundFiles[Math.min(cardCount, 5)] : undefined;
}

// Plays clips one after another so several calls on one card (терца and белот, two терци)
// or a quick run of bids never talk over each other. A long backlog drops its oldest clips.
export function createVoiceQueue(play: (file: string) => Promise<void>, gapMs = 70, maxPending = 4) {
    const pending: string[] = [];
    let busy = false;
    async function drain() {
        busy = true;
        while (pending.length) {
            await play(pending.shift()!).catch(() => undefined);
            if (pending.length) await new Promise(resolve => setTimeout(resolve, gapMs));
        }
        busy = false;
    }
    return {
        enqueue(file: string) {
            pending.push(file);
            if (pending.length > maxPending) pending.splice(0, pending.length - maxPending);
            if (!busy) void drain();
        },
        get pending() { return pending.length; }
    };
}

const VOICE_VOLUME = 0.85;
const LONGEST_CLIP_MS = 2500;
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

// Resolves when the clip ends, fails or (as a safety net) after the longest clip's length.
function playClip(file: string): Promise<void> {
    return new Promise(resolve => {
        const clip = voiceClip(file);
        const done = () => {
            clip.removeEventListener("ended", done);
            clip.removeEventListener("error", done);
            window.clearTimeout(timer);
            resolve();
        };
        const timer = window.setTimeout(done, LONGEST_CLIP_MS);
        clip.addEventListener("ended", done);
        clip.addEventListener("error", done);
        clip.currentTime = 0;
        clip.play().catch(done);
    });
}

const voiceQueue = createVoiceQueue(playClip);

function speak(file: string | undefined): void {
    if (!file || !getSettings().sound || typeof Audio === "undefined") return;
    voiceQueue.enqueue(file);
}

// Fetch the clips ahead of time so the first call is not delayed.
export function preloadVoiceClips(): void {
    if (typeof Audio === "undefined") return;
    [...Object.values(actionSoundFiles), ...Object.values(contractSoundFiles),
        ...Object.values(sequenceSoundFiles), ...Object.values(otherAnnouncementFiles)].forEach(voiceClip);
}

export function playBidSound(kind: BidSoundKind, contract?: string | null): void {
    speak(bidSoundFile(kind, contract));
}

export function playAnnouncementSound(kind: AnnouncementSoundKind, cardCount?: number | null): void {
    speak(announcementSoundFile(kind, cardCount));
}

export function vibrate(pattern: number | number[]): void {
    if (getSettings().vibration && typeof navigator !== "undefined" && "vibrate" in navigator)
        navigator.vibrate(pattern);
}

// Flashes the tab title while the page is in the background; returns a stop function.
export function startTitleAlert(message = t("● Твой ход!")): () => void {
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
