"""Build or verify the GRUS soundtrack from the local 48 kHz stereo WAV masters.

    python tools/assets/music.py build [song-id ...]
    python tools/assets/music.py check

The game ships the Opus files. Re-encoding requires the matching WAV files in
.cache/src/music/<id>.wav. Keep the masters outside public and version control.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import wave

OUT = Path('public/assets/music')
RAW = Path('.cache/src/music')
LIST = OUT / 'songs.json'
SONGS = json.loads(LIST.read_text())
SOURCE = 'AI-generated instrumental created with OpenAI Sound'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def encode(song):
    src = RAW / (song['id'] + '.wav')
    if digest(src) != song['masterSha256']:
        raise ValueError(f'Unexpected master for {src}')
    with wave.open(str(src)) as wav:
        if (wav.getframerate(), wav.getnchannels()) != (48000, 2):
            raise ValueError(f'Expected 48 kHz stereo in {src}')
    target = OUT / song['files'][0]['src']
    tags = {'title': song['title'], 'artist': song['artist'], 'album': song['album'], 'comment': SOURCE}
    # The low slide at 20–28 s in Acid Tunnel otherwise makes the game duck the
    # engine at normal volume. Compensate for the EQ delay to keep the finish cue.
    filters = []
    if song['id'] == 'acid-tunnel':
        filters = ['-af', "firequalizer=gain_entry='entry(0,-5);entry(43,-5);entry(85,0);entry(24000,0)':delay=0.05,"
                   "atrim=start=0.05:duration=120,asetpts=PTS-STARTPTS,volume=1dB,"
                   "alimiter=limit=0.71:attack=5:release=100:level=0:latency=1"]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, *filters, '-map_metadata', '-1',
                    *[arg for k, v in tags.items() for arg in ('-metadata', f'{k}={v}')],
                    '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on', '-cues_to_front', '1', target], check=True)


def check(song):
    path = OUT / song['files'][0]['src']
    info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_format',
                                              '-show_streams', '-of', 'json', path]))
    tags = {k.lower(): v for k, v in info['format']['tags'].items()}
    streams = [(s['codec_name'], s.get('sample_rate'), s.get('channels')) for s in info['streams']]
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-xerror', '-i', path,
                          '-af', 'silencedetect=n=-55dB:d=1,ebur128=peak=true:framelog=quiet',
                          '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    summary = log.split('Summary:')[-1]
    lufs = float(re.search(r'I:\s+(-?[\d.]+)', summary)[1])
    peak = float(re.search(r'Peak:\s+(-?[\d.]+)', summary)[1])
    src = RAW / (song['id'] + '.wav')
    ok = (streams == [('opus', '48000', 2)] and path.stat().st_size < 25_000_000
          and abs(float(info['format']['duration']) - song['seconds']) < .1
          and abs(lufs - song['lufs']) < .3 and abs(lufs + 14) <= .5 and peak <= -1
          and 'silence_start' not in log and tags.get('comment') == SOURCE
          and all(tags.get(k) == song[k] for k in ('title', 'artist', 'album'))
          and (not src.exists() or digest(src) == song['masterSha256']))
    print('ok  ' if ok else 'FAIL', f'{path.name:23} {lufs:.1f} LUFS  {peak:.1f} dBTP', flush=True)
    return ok


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['build', 'check'])
    parser.add_argument('ids', nargs='*')
    args = parser.parse_args()
    unknown = set(args.ids) - {s['id'] for s in SONGS}
    if unknown:
        parser.error(f'Unknown songs: {sorted(unknown)}')
    selected = [s for s in SONGS if not args.ids or s['id'] in args.ids]
    if args.command == 'build':
        for song in selected:
            encode(song)
    if {p.name for p in OUT.glob('*.webm')} != {s['files'][0]['src'] for s in SONGS}:
        sys.exit('Music files and songs.json disagree')
    sys.exit(not all([check(song) for song in selected]))
