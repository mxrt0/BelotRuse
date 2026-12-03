"""Turn raw voice recordings into the table's short, evenly matched MP3 clips.

Each recording is converted to mono with rumble and hiss filtered out, cut to the spoken
word (found relative to the clip's own loudest moment, so clicks and room noise are
ignored), softened at the edges, gently compressed, matched to one average level and
encoded as a small MP3. Every clip in frontend/public/sounds/ went through this, so new
clips sound like the rest.

Requires ffmpeg and ffprobe. Usage (one "Recording=clip-name" pair per file):

    python -I frontend/scripts/audio/process-voice.py <recordings dir> frontend/public/sounds \
        Pass=pass Tierce=tierce 50=fifty

Recordings may be any format ffmpeg reads (.m4a from Windows Sound Recorder works).
Set FFMPEG_BIN to the folder holding ffmpeg/ffprobe if they are not on PATH.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

TARGET_RMS_DB = -17.0        # every word ends up at the same average level
PEAK_LIMIT = 0.84            # about -1.5 dBFS
PAD_BEFORE, PAD_AFTER = 0.05, 0.11
MIN_SEGMENT, MERGE_GAP, RELATIVE_DB = 0.09, 0.25, 22.0
FRAME_SAMPLES, SAMPLE_RATE = 960, 48000


def tool(name: str) -> str:
    folder = os.environ.get("FFMPEG_BIN")
    found = shutil.which(str(Path(folder) / name)) if folder else shutil.which(name)
    if not found:
        sys.exit(f"{name} not found; install ffmpeg or set FFMPEG_BIN")
    return found


FFMPEG, FFPROBE = tool("ffmpeg"), tool("ffprobe")


def run(*args) -> str:
    return subprocess.run([str(a) for a in args], capture_output=True, text=True, check=True).stderr


def stat(path: Path, key: str) -> float:
    text = run(FFMPEG, "-hide_banner", "-nostats", "-i", path, "-af", "astats=metadata=0:reset=0", "-f", "null", "-")
    overall = text.split("Overall")[-1]
    return float(re.search(rf"{key}:\s*(-?[\d.]+|-inf)", overall).group(1).replace("-inf", "-200"))


def find_recording(folder: Path, name: str) -> Path:
    matches = sorted(path for path in folder.iterdir() if path.stem == name)
    if not matches:
        sys.exit(f"no recording named {name!r} in {folder}")
    return matches[0]


def word_span(lifted: Path) -> tuple[float, float, float]:
    """20 ms frames within RELATIVE_DB of the loudest frame; bridge gaps between syllables,
    drop clicks, keep the stretch carrying the most energy. Returns (start, end, duration)."""
    text = run(FFMPEG, "-hide_banner", "-nostats", "-i", lifted, "-af",
               f"asetnsamples={FRAME_SAMPLES},astats=metadata=1:reset=1,"
               "ametadata=print:key=lavfi.astats.Overall.RMS_level", "-f", "null", "-")
    levels = [-120.0 if v == "-inf" else float(v) for v in re.findall(r"RMS_level=(-?[\d.]+|-inf)", text)]
    frame = FRAME_SAMPLES / SAMPLE_RATE
    threshold = max(levels) - RELATIVE_DB
    segments: list[list[float]] = []
    for index, level in enumerate(levels):
        if level < threshold:
            continue
        time = index * frame
        if segments and time - segments[-1][1] < MERGE_GAP:
            segments[-1][1] = time + frame
            segments[-1][2] += 10 ** (level / 10)
        else:
            segments.append([time, time + frame, 10 ** (level / 10)])
    words = [s for s in segments if s[1] - s[0] >= MIN_SEGMENT] or segments
    start, end, _ = max(words, key=lambda s: s[2])
    return start, end, len(levels) * frame


def process(recording: Path, output: Path, work: Path) -> tuple:
    raw, lifted, shaped = work / "raw.wav", work / "lifted.wav", work / "shaped.wav"
    # Mono, no rumble or hiss, peak raised to -3 dB so word detection is relative to the voice.
    run(FFMPEG, "-y", "-hide_banner", "-i", recording, "-ac", "1", "-ar", SAMPLE_RATE,
        "-af", "highpass=f=90,lowpass=f=12000", raw)
    run(FFMPEG, "-y", "-hide_banner", "-i", raw, "-af", f"volume={-3 - stat(raw, 'Peak level dB')}dB", lifted)

    start, end, duration = word_span(lifted)
    begin, finish = max(0.0, start - PAD_BEFORE), min(duration, end + PAD_AFTER)
    length = finish - begin
    run(FFMPEG, "-y", "-hide_banner", "-i", lifted, "-af",
        f"atrim=start={begin:.3f}:end={finish:.3f},asetpts=PTS-STARTPTS,"
        f"afade=t=in:d=0.012,afade=t=out:st={max(0, length - 0.05):.3f}:d=0.05,"
        "acompressor=threshold=-22dB:ratio=3:attack=4:release=90:makeup=1", shaped)

    gain = TARGET_RMS_DB - stat(shaped, "RMS level dB")
    run(FFMPEG, "-y", "-hide_banner", "-i", shaped, "-af",
        f"volume={gain:.2f}dB,alimiter=limit={PEAK_LIMIT}:attack=2:release=40:level=disabled",
        "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "64k", output)
    return (f"{start:.2f}-{end:.2f}s", f"{length:.2f}s", f"{stat(output, 'RMS level dB'):.1f}",
            f"{stat(output, 'Peak level dB'):.1f}", output.stat().st_size)


def main() -> None:
    if len(sys.argv) < 4 or any("=" not in pair for pair in sys.argv[3:]):
        sys.exit(__doc__)
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    target.mkdir(parents=True, exist_ok=True)
    print(f"{'recording':10} {'clip':12} {'word':12} {'length':7} {'rms':>6} {'peak':>6} {'bytes':>6}")
    with tempfile.TemporaryDirectory() as work:
        for pair in sys.argv[3:]:
            name, clip = pair.split("=", 1)
            row = process(find_recording(source, name), target / f"{clip}.mp3", Path(work))
            print(f"{name:10} {clip + '.mp3':12} {row[0]:12} {row[1]:7} {row[2]:>6} {row[3]:>6} {row[4]:>6}")


if __name__ == "__main__":
    main()
