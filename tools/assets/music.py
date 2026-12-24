"""
Fetches the soundtrack, brings every song to the same loudness and encodes it once.

    python tools/assets/music.py fetch      download the originals into .cache/src/music (never committed)
    python tools/assets/music.py licences   save what each licence page says today in docs/licences/music
    python tools/assets/music.py build      write public/assets/music/*.webm and songs.json (add song ids to do only those)
    python tools/assets/music.py list       write songs.json again from the table below, without touching the sound files
    python tools/assets/music.py check      loudness, peaks, silence, sizes and tags of the finished files

Only CC0 and CC BY, each with its own licence page. Credits are in CREDITS.md. The gain is only ever turned down as a whole:
no compressor, no limiter. Songs with sharp peaks therefore end up to 1.3 dB below -14 LUFS. Every file is encoded from the original download, never from an encoded copy.

Opus in WebM, not in Ogg: Safari plays Opus in WebM since macOS Safari 16 and iOS 17.4, in Ogg only since macOS 15.4, and there it
gets the playing time wrong (WebKit bug 293310). WebM also tells its length in the first bytes, so nothing has to be read ahead.
"""
import datetime, hashlib, html, json, os, re, subprocess, sys, time
import numpy as np

SR = 48000  # what Opus works with
RAW, OUT, DOCS = '.cache/src/music/', 'public/assets/music/', 'docs/licences/music/'
LUFS, PEAK, KBPS = -14.0, -1.0, 128
FMA, FILES, IA = 'https://freemusicarchive.org/music/', 'https://files.freemusicarchive.org/storage-freemusicarchive-org/', 'https://archive.org/'
TEKNO, KEVIN = 'https://teknoaxe.com/', 'https://incompetech.com/music/royalty-free/'
LICENCES = {'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/'}
CHANGES = 're-encoded, volume adjusted, silence trimmed'
# Seconds. "blue" swells out of nothing for almost four, which after a press on "next" sounds like a fault. "wolf" and "runnin" have an introduction too
# faint for a car at speed, "broken-hustle" and "night-city" a stretch of hiss. Now the first beat, or the first chord, falls at the end of the crossfade.
# The techno songs in the second line have introductions without a full kick, some of them a minute long: they start at the bar where it comes in
START = {'blue': 2.5, 'wolf': 10.4, 'runnin': 5.5, 'broken-hustle': 2.2, 'night-city': 1.05,
         'club-diver': 3.36, 'system-warning': 3.41, 'branky-beat': 6.62, 'heat-grind': 21.37, 'xteq-nasrex': 13.53, 'psychout': 27.39, 'irukandji': 103.23}
# Seconds in the original: the song jumps from the first figure to the second. Both are the first beat of a bar, whole phrases apart, so the beat runs on.
# Takes out breaks without a kick and repeats: what is left keeps its force from start to finish, and the download stays small
CUT = {'kitty-flip': [(163.431, 295.089)], 'tinnitus-dance': [(166.506, 238.507)], 'xteq-nasrex': [(112.297, 246.071)], 'triple-10': [(164.644, 274.358)],
       'psychout': [(102.918, 171.490), (205.775, 233.204)], 'irukandji': [(177.107, 206.620)]}
# Seconds taken off the end: these die away for so long that the next song would begin after a hole. Now a second and a half is left behind the last beat, as long as a crossfade
END = {'club-diver': .5, 'system-warning': 6, 'blown-away': 4.5, 'branky-beat': 4.5, 'heat-grind': 1.5, 'xteq-nasrex': 3, 'triple-10': 7}
# Seconds in the finished file where a song starts at the finish line: a tenth before the hardest hit after a quiet spot, because the player fades in for that long
DROP = {'string-theory': 84.4, 'dreique-le-mar': 12.91, 'heat-grind': 64.01, 'drown-in-noise': 82.19, 'unrighteous': 53.57, 'invincible': 52.86, 'all-star': 47.92}
# Beats per minute. A beat that is half as fast fits just as well, so for hip-hop the measuring starts here: the artist's own figure, or for
# broken-hustle, slick-bypass and wolf, where there is none, the stronger of the two. The two drum and bass songs would else be taken for half as fast
TEMPO = {'kitty-flip': 175, 'heat-grind': 180, 'night-city': 90, 'heavyweights': 91, 'unrighteous': 85, 'broken-hustle': 84, 'rogue': 150, 'runnin': 145, 'dope': 140, 'slick-bypass': 154, 'wolf': 150, 'invincible': 140, 'all-star': 120}
changes = lambda i: CHANGES + (', quiet start shortened' if i in START else '') + (', a middle part cut out' if i in CUT else '') + (', end shortened' if i in END else '')
JMHBM = ('The artist is Johnathon M. Horner, also called Beat Mekanik, by his own account a producer for over 25 years. Next to this song he names himself and the programs he made it with. '
    'Next to another one (One More) he wrote "I don\'t normally use samples. But when I do...magic", so nothing points to a sample here, but it is no promise either. One other song of his is marked as made with AI (Suno), this one is marked as not. '
    'The comment inside the file says "All Rights Reserved", the page and its description both give the Creative Commons licence. A web search shows his Bandcamp page (https://johnathonhorner.bandcamp.com), where he sells beats made to order, but not this song under other terms, on a label or in Content ID. Next to a few older songs he names a shop of his own (www.beatmekanik.com), which did not answer.')
HOLIZNA = ('The artist gives all music on this page away as public domain and thanks everyone who names him, so the game does. A second account of his (HoliznaRAPS) says "I produce my own beats and rap." Two other albums (Orphaned Media) are made of samples from old public domain records; nothing says so here. '
    'In 2023 a listener wrote under another beat (Flat Lining) that a stranger claims it in Content ID; nothing like that was found for this song.')
GRUMPLE = 'The artist page says "I make music for fun. Use it for anything you like, I would be honored." Nothing about this artist was found outside the archive.'
LAVA = ('One of the names of the French musician behind Loyalty Freak Music and Soft and Furious, whose own site has the album as CC0 (https://loyaltyfreakmusic.com/music/la-boum-2020/). The artist page says "I needed Disco Noise, noise which you can dance on. So I made some." '
    'As a composer under French law the artist would like to be named, so the game does. The FAQ on that site warns that strangers have registered this music with Content ID; such claims are false.')
MACLEOD = ('The composer\'s own site. Its page about licences offers two ways: Creative Commons for nothing, if the music is credited, or a paid licence without a credit; the game takes the first. He asks for a credit with title, name, site and licence, and the game gives it. '
    'Much of his music is also on sale at Apple Music. ')
ONMIX = ('Put online by the net label itself (ON-Mix, Sneek, the Netherlands), which has a collection of its own on archive.org; the file names the label as publisher and says "c%s" with no terms beside it, which goes with a Creative Commons licence. Nothing is said about samples, for or against. Nothing about this song was found outside the archive.')
# id: title, artist, style and scenes, licence, page, file, what was found outside the licence page
SONGS = {
    '256x-oversampling': ('256x Oversampling', 'sdacfn', 'techno home', 'CC0 1.0', FMA + 'sdacfn/single/256x-oversampling/', FILES + 'tracks/BEe52oirkkuFMXm1dUo9RPUTbZjAccttxN2Txin4.mp3',
        'The artist page says "I don\'t use AI." The same artist publishes other tracks as CC0 on archive.org. The song is from November 2026, so it has no long history.'),
    'blue': ('Blue', 'Of Far Different Nature', 'techno home', 'CC BY 4.0', IA + 'details/ofdn-escape', IA + 'download/ofdn-escape/Of%20Far%20Different%20Nature%20-%20Escape%20-%2007%20-%20Blue.wav',
        'Uploaded from the artist\'s own account, all eleven songs of the album under one licence. A web search shows the same licence on the artist\'s itch.io page (https://fardifferent.itch.io/escape), which asks for the credit "Music from \'ESCAPE\' by Of Far Different Nature"; CREDITS.md names the album. The artist also sold tracks on AudioJungle; whether this song was among them is not known.'),
    'string-theory': ('String Theory', 'Andre Jetson', 'techno home finish', 'CC BY 4.0', FMA + 'Andre_Jetson/single/Andre_Jetson_-_String_Theory/', FILES + 'music/none_given/Andre_Jetson/Andre_Jetson_-_Singles/Andre_Jetson_-_Andre_Jetson_-_String_Theory.mp3',
        'The artist wrote on his archive page on 20 July 2018: "Fell free to share, upload and use my music guys!" Two later songs (Realization, Redemption, 2020) are on Jamendo as CC BY-NC-ND; this one was not found there. No label release of it was found.'),
    'club-diver': ('Club Diver', 'Kevin MacLeod', 'techno home', 'CC BY 4.0', KEVIN + 'index.html?isrc=USUAN1200020', KEVIN + 'mp3-royaltyfree/Club%20Diver.mp3',
        MACLEOD + 'About this song he writes "Almost like euro club meets industrial vampires".'),
    'drown-in-noise': ('Drown in noise', 'Dancefloor is Lava', 'techno home finish', 'CC0 1.0', FMA + 'Dancefloor_is_Lava/La_Boum_2020/Dancefloor_is_Lava_-_La_Boum_2020_-_04_Drown_in_noise/', FILES + 'music/no_curator/Dancefloor_is_Lava/La_Boum_2020/Dancefloor_is_Lava_-_04_-_Drown_in_noise.mp3', LAVA),
    'system-warning': ('system warning', 'wekont', 'techno home', 'CC BY 4.0', FMA + 'wekont/single/system-warning/', FILES + 'tracks/wlMz3SDhVwUHVw3d8itQkJ8mDgn6jX5TgKMqQ66Y.mp3',
        'The artist himself writes "free use with attribution" and names games as a use. The artist page links to a page for supporters (Boosty). The song is marked as not made with AI. Nothing about this song was found outside the archive.'),
    'irukandji': ('Irukandji', 'Woopekken on Babbochjas', 'techno home', 'CC BY 3.0', IA + 'details/onmp180', IA + 'download/onmp180/05_Woopekken_on_Babbochjas_Irukandji.mp3', ONMIX % 2011),
    'storm-chase': ('Storm Chase', 'Grumplefunk', 'techno drive', 'CC BY 4.0', FMA + 'grumplefunk/single/storm-chase/', FILES + 'tracks/FoTE62VEFDCdyG1wxjGkBOBfPZMqsmoYjVYzyQnT.mp3', GRUMPLE),
    'dreique-le-mar': ('Dreique Le Mar', 'Grumplefunk', 'techno drive finish', 'CC BY 4.0', FMA + 'grumplefunk/single/dreique-le-mar/', FILES + 'tracks/F5g8caudb64wiwHC1oyOtFxBjRPOrUng3BEsYg9H.mp3', GRUMPLE),
    'pressurized': ('Pressurized', 'Grumplefunk', 'techno drive', 'CC BY 4.0', FMA + 'grumplefunk/single/pressurized/', FILES + 'tracks/OitOVNVtyHb1OVT0OUeN5yt90fmTcJc0eRCMQ6ZR.mp3', GRUMPLE),
    'cyborg-ninja': ('Cyborg Ninja', 'Kevin MacLeod', 'techno drive', 'CC BY 4.0', KEVIN + 'index.html?isrc=USUAN1600008', KEVIN + 'mp3-royaltyfree/Cyborg%20Ninja.mp3',
        MACLEOD + 'He calls this song "Action, Bouncy, Driving".'),
    'blown-away': ('Blown Away', 'Kevin MacLeod', 'techno drive', 'CC BY 4.0', KEVIN + 'index.html?isrc=USUAN1200100', KEVIN + 'mp3-royaltyfree/Blown%20Away.mp3',
        MACLEOD + 'About this song he writes "it might be punk-electronic. It is certainly high energy and loud and fast."'),
    'kitty-flip': ('Kitty Flip', 'Grumplefunk', 'techno drive', 'CC BY 4.0', FMA + 'grumplefunk/single/kitty-flip/', FILES + 'tracks/7kpHVD9w0423WGxzenCyaQiVOTxg4jNOqXHm9DKg.mp3', GRUMPLE),
    'branky-beat': ('Branky Beat', 'Grumplefunk', 'techno drive', 'CC BY 4.0', FMA + 'grumplefunk/single/branky-beat/', FILES + 'tracks/z6Pf9b9m5c29wsWAiZMCXoGnxSkvZVnWCZ5Uo7iX.mp3', GRUMPLE),
    'tinnitus-dance': ('Tinnitus Dance', 'Dancefloor is Lava', 'techno drive', 'CC0 1.0', FMA + 'Dancefloor_is_Lava/La_Boum_2020/Dancefloor_is_Lava_-_La_Boum_2020_-_03_Tinnitus_Dance/', FILES + 'music/no_curator/Dancefloor_is_Lava/La_Boum_2020/Dancefloor_is_Lava_-_03_-_Tinnitus_Dance.mp3', LAVA),
    'heat-grind': ('Heat Grind', 'TeknoAXE', 'techno drive finish', 'CC BY 4.0', TEKNO + 'Link_Code_3.php?q=1743', TEKNO + 'direct_download.php?file=Heat_Grind.mp3',
        'The composer\'s own site, where every song has the same line about its licence. A web search shows his forum, where he wrote in 2013 that what he posts as royalty free music stays open for public use for good; the forum itself did not answer.'),
    'xteq-nasrex': ('Xteq Nasrex', 'Sentna', 'techno drive', 'CC BY 3.0', IA + 'details/PSTRO2', IA + 'download/PSTRO2/05_-_sentna-xteq_nasrex.wav',
        'Uploaded from the artist\'s own account, all seven songs of the album (Tech Nald, 2009) under one licence. A web search shows the name Apostolis Karalis, a producer from Greece. A later album (Monotonic Function Of Theta) is on ektoplazm.com as CC BY-NC-SA; this one is not there.'),
    'psychout': ('Psychout', 'Computer Music All-stars', 'techno drive', 'CC BY 4.0', FMA + 'Computer_Music_All-Stars/CPlaylistsRandom/Psychout/', FILES + 'music/Music_for_Video/Computer_Music_All-stars/CPlaylistsRandom/Computer_Music_All-stars_-_Psychout.mp3',
        'The artist page calls the group "literal pets who love to make music", so who made the song is not known. The file itself carries the same licence as the page. Nothing about this song was found outside the archive.'),
    'triple-10': ("Triple 10 (Mr.Devo!'s hit it hard mix)", 'Ekim', 'techno drive', 'CC BY 3.0', IA + 'details/onmp201', IA + 'download/onmp201/01_Ekim_Triple_10_Mr_Devo_s_hit_it_hard_mix.mp3', ONMIX % 2012 + ' Mr.Devo! is the label\'s own producer, and Ekim\'s first record came out there too.'),
    'night-city': ('Night City', 'JMHBM', 'hiphop home', 'CC BY 4.0', FMA + 'beat-mekanik/single/night-city/', FILES + 'tracks/CshhcQqqebATAgdZj4IkA7DfpbvRjDkDbCAtofLo.mp3', JMHBM),
    'heavyweights': ('Heavyweights', 'JMHBM', 'hiphop home', 'CC BY 4.0', FMA + 'beat-mekanik/single/heavyweights/', FILES + 'tracks/lnVCeT3OpE4DIEnvsJUG944rpnEeIyx6BQnm2B9g.mp3', JMHBM),
    'unrighteous': ('Unrighteous', 'JMHBM', 'hiphop home finish', 'CC BY 4.0', FMA + 'beat-mekanik/single/unrighteous/', FILES + 'tracks/NgQO9ode7EbalLrEtLktNV7uUIpXd6y0BNB0WGlB.mp3', JMHBM),
    'broken-hustle': ('Broken Hustle', 'HoliznaCC0', 'hiphop home', 'CC0 1.0', FMA + 'holiznacc0/all-the-years-ive-haunted-part-3/broken-hustle/', FILES + 'tracks/4L4dpsAd0slU3S9n0tF4ogOs3677rnizbhhlPMmi.mp3',
        HOLIZNA + ' The album is described as "original songs and rewrites from basically every project I\'ve ever been a part of"; whether somebody else had a hand in this one is not known. Its first three seconds hold faint hiss and clicks, cut off in the game: that can be an effect or the sound of a record.'),
    'rogue': ('Rogue', 'JMHBM', 'hiphop drive', 'CC BY 4.0', FMA + 'beat-mekanik/single/rogue-2/', FILES + 'tracks/oUTpFyXmwrhDAN6NOZchgQTMT52KLdXt2acEZAaJ.mp3', JMHBM + ' The song is from October 2026, so it has no long history.'),
    'runnin': ("Runnin'", 'JMHBM', 'hiphop drive', 'CC BY 4.0', FMA + 'beat-mekanik/single/runnin/', FILES + 'tracks/cWTwHwm5F7QpIK6zT0cNyzumSJ5FU4aMufjPGF4P.mp3', JMHBM),
    'dope': ('Dope', 'JMHBM', 'hiphop drive', 'CC BY 4.0', FMA + 'beat-mekanik/single/dope/', FILES + 'tracks/C4Pp2JCb80bWtJN9nPVblrT0U3hHBXml4L2U59IY.mp3', JMHBM),
    'slick-bypass': ('Slick Bypass', 'ROZKOL', 'hiphop drive', 'CC BY 4.0', FMA + 'ROZKOL/demos-oneiron/slick-bypass/', FILES + 'tracks/6GUx7XLefgZmag1jazMaYtom54RoSS32fKz7G633.mp3',
        'The artist page says "I\'m a solo industrial musician"; a web search gives the name Austin Moffa and ten albums since 2016, sold on Bandcamp (https://rozkol.bandcamp.com) at a price the buyer chooses. Nothing is said about samples, for or against. This song was not found outside the archive.'),
    'wolf': ('WOLF', 'HoliznaCC0', 'hiphop drive', 'CC0 1.0', FMA + 'holiznacc0/after-dark/wolf-1/', FILES + 'tracks/hXcpgOBg71KLAbelqk3SXarzWsSdDHbBEArC0MV7.mp3',
        HOLIZNA + ' The album is described as "dark trap beats inspired by my city at night". It is from October 2026, so it has no long history. The song is marked as not made with AI; the artist has put out at least ten albums in 2026, which is a lot for one person.'),
    'invincible': ('Invincible', 'JMHBM', 'hiphop finish', 'CC BY 4.0', FMA + 'beat-mekanik/single/invincible-1/', FILES + 'tracks/OwXBHk4SRw61frNrWIEWJqDdeQHZzBQ77LFSUcBY.mp3', JMHBM),
    'all-star': ('All-Star', 'JMHBM', 'hiphop finish', 'CC BY 4.0', FMA + 'beat-mekanik/single/all-star/', FILES + 'tracks/iegho9ATYsDXcEUVZDxwLfMhjdjO0V6o80tMeNDH.mp3', JMHBM + ' The song is from May 2026, so it has no long history.'),
}
AGENT = 'asset-fetch/1.0'
# The day somebody last looked for a song outside its licence page
seen_on = lambda i: '2026-12-23' if SONGS[i][2].startswith('hiphop') or i in ('256x-oversampling', 'blue', 'string-theory', 'storm-chase', 'dreique-le-mar', 'pressurized') else '2026-12-24'
raw = lambda i: RAW + i + os.path.splitext(SONGS[i][5])[1]
sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()


def get(url): time.sleep(1.5); return subprocess.run(['curl', '-sfL', '--retry', '2', '-m', '60', '-A', AGENT, url], capture_output=True, check=True).stdout
def fetch(ids):
    os.makedirs(RAW, exist_ok=True)
    for i in ids:
        if not (os.path.exists(raw(i)) and os.path.getsize(raw(i))): open(raw(i), 'wb').write(get(SONGS[i][5])); print('ok', i)


def plain(page):
    """A page as text, one line per block, with licence links kept."""
    s = re.sub(r'<(script|style|svg)\b.*?</\1>', '', page, flags=re.S); s = s[max(0, s.find('<h1')):]; s = re.sub(r'<a [^>]*href="([^"]*creativecommons[^"]*)"[^>]*>', r' (\1) ', s)
    s = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(br|p|div|h\d|li)\b[^>]*>', '\n', s))); return [t for t in (re.sub(r'\s+', ' ', l).strip() for l in s.split('\n')) if t]
def licences(ids):
    os.makedirs(DOCS, exist_ok=True)
    for i in ids:
        title, artist, _, lic, page, url, found = SONGS[i]; seen = {}
        if page.startswith(FMA):
            t = plain(get(page).decode('utf8', 'replace')); k = next(n for n, l in enumerate(t) if 'is licensed under' in l); by = t.index('by', k - 3); after = lambda w: t[t.index(w) + 1] if w in t else 'not stated'
            says, shown = f'"{" ".join([t[by - 1], "by", t[by + 1], t[k]])}"', (t[by - 1], t[by + 1]); seen = {'Released': after('Released'), 'AI generated?': after('AI generated?')}
            if 'Description' in t[k:]: d = t.index('Description', k); seen['Description'] = ' '.join(t[d + 1:next(n for n in range(d, len(t)) if t[n] in ('Genres', 'Album', 'Sign in to comment'))])
        elif page.startswith(TEKNO):
            t = plain(get(page).decode('utf8', 'replace')); says, shown = t[next(n for n, l in enumerate(t) if 'licensed under' in l)], (t[0], 'TeknoAXE')
        elif page.startswith(KEVIN):  # the page is filled in by a script: the credit it shows stands in its source, title and artist in the catalogue it reads
            c = re.search(r'"\$\{[^}]*title[^}]*\}" (Kevin MacLeod) \(incompetech\.com\)(.*?)</tt>', get(page).decode('utf8', 'replace'), re.S); p = next(q for q in json.loads(get(KEVIN + 'pieces.json')) if q['isrc'] == page.split('isrc=')[1])
            says, shown = f'"{p["title"]}" Kevin MacLeod (incompetech.com) ' + re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', c[2])).strip(), (p['title'], c[1]); seen = {'Put online': p['uploaded'], 'Description': re.sub(r'\s+', ' ', p['description']), 'Feel': p['feel']}
        else:
            m = json.loads(get(page.replace('/details/', '/metadata/')))['metadata']; says, shown = f'licenseurl: {m["licenseurl"]}', (title, m['creator']); seen = {'Item': m['title'], 'Released': m['date'], 'Put online': m['publicdate'], 'Description': re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', m['description'])).strip()}
        # A page that says anything else must stop the build, not be written down as fine
        assert re.sub('^https?', '', LICENCES[lic]).rstrip('/') in says, f'{i}: {says}'; assert title.lower() in shown[0].lower() and artist.lower() == shown[1].lower(), f'{i}: {shown}'
        own = probe(raw(i)); word = lambda w: re.sub('[^a-z0-9]', '', w.lower()); assert word(title) in word(own.get('title', title)), f'{i}: the file says {own["title"]}'
        tag, note = own.get('copyright') or 'none', own.get('comment', ''); assert not re.search(r'-(nc|nd|sa)|noncommercial|noderiv|sharealike', tag.lower()), f'{i}: {tag}'
        lines = [f'{title} by {artist}', '', f'Licence:       {lic}, {LICENCES[lic]}', f'Page:          {page}', f'File:          {url}', f'SHA-256:       {sha(raw(i))}', f'Read on:       {datetime.date.today()}', '', 'What the page says', f'  {says}', *[f'  {a}: {b}' for a, b in seen.items()], '', f'Copyright field inside the file: {tag}', *([f'Comment inside the file: {note}'] if 'copyright' in note.lower() else []), '', f'Checked elsewhere on {seen_on(i)}', f'  {found}', '', f'Changes made for the game: {changes(i)}.', '']
        open(f'{DOCS}{i}.txt', 'w').write('\n'.join(lines)); print('ok', i, '|', says, '| file:', tag)


def probe(p): return {k.lower(): v for k, v in json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_format', '-of', 'json', p], capture_output=True, check=True).stdout)['format'].get('tags', {}).items()}
def load(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-map', '0:a:0', '-af', f'aresample={SR}:resampler=soxr:precision=28', '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2)
def loudness(x):
    """Integrated loudness and true peak, as in EBU R 128."""
    e = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128=peak=true', '-f', 'null', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True).stderr.decode(); e = e[e.rfind('Summary'):]
    return float(re.search(r'I:\s+(-?[\d.]+)', e)[1]), float(re.search(r'Peak:\s+(-?[\d.]+)', e)[1])
def level(x, ms=20): k = SR * ms // 1000; m = len(x) // k; return 20 * np.log10(np.sqrt((x[:m * k].reshape(m, -1) ** 2).mean(1)) + 1e-9), k
def trim(x, start=0, end=0):
    """Cuts silence. A start or an end that would click gets a fade, everything else stays as the artist made it."""
    l, k = level(x); on = np.flatnonzero(l > -50); a, b = max(int(start * SR), max(0, on[0] - 1) * k), min(len(x), (np.flatnonzero(l > -60)[-1] + 2) * k) - int(end * SR); y = x[a:b].copy()
    n = SR * (50 if start else 4) // 1000; y[:n] *= np.linspace(0, 1, n)[:, None]  # 4 ms: no click, and a first beat keeps its edge
    m = int(SR * (1.2 if end or l[on[-1] - 5:on[-1] + 1].max() > -30 else .05)); y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m))[:, None] ** 2; return y, a / SR, (len(x) - b) / SR, m / SR
def cut(x, jumps):
    """Leaves out the middle parts named in CUT. The two beats are laid on each other to the sample, and the change is done two hundredths before the beat, so its kick stays whole."""
    out, at = [], 0; m = x.mean(1); w, r, f = SR // 5, SR // 100, SR // 100
    for a, b in jumps:
        a, b = int(a * SR), int(b * SR); p = m[a - w:a + w]; q = m[b - w - r:b + w + r]; c = np.correlate(q, p, 'valid') / np.sqrt(np.convolve(q * q, np.ones(len(p)), 'valid') * (p @ p) + 1e-9); k = int(np.argmax(c)); b += k - r; same = float(c[k])
        e = a - f; g = np.linspace(0, 1, f)[:, None]; n = np.sqrt(g * g + (1 - g) ** 2 + 2 * max(0, same) * g * (1 - g)); out += [x[at:e - f], (x[e - f:e] * (1 - g) + x[b - 2 * f:b - f] * g) / n]; at = b - f
        print(f'  jump {a / SR:.3f} -> {b / SR:.3f} s, alike {same:.2f}, moved by {(k - r) / SR * 1000:+.1f} ms')
    return np.concatenate([*out, x[at:]])
def tempo(x, near=None):
    """Beats per minute from how the spectrum jumps, between 100 and 200 or close to a given figure. The kick counts double: it tells 135 from 180."""
    m = x[::2].mean(1); n, h, fr = 1024, 256, SR / 2 / 256; M = np.concatenate([np.log1p(50 * np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(m[i:i + (1 << 20) + n - h], n)[::h] * np.hanning(n)))).astype('f4') for i in range(0, len(m) - n, 1 << 20)])
    up = np.maximum(0, np.diff(M, axis=0)); A = 0
    for o, w in ((up.sum(1), 1), (up[:, 1:6].sum(1), 2)): o = o - np.convolve(o, np.ones(172) / 172, 'same'); c = np.fft.irfft(np.abs(np.fft.rfft(o, 1 << 18)) ** 2)[:int(fr * 90)]; A = A + w * c / c[0]
    t = np.arange(len(A)); s = lambda b, beats: sum(np.interp(k * 60 * fr / b, t, A) for k in beats); b = max(np.arange(near - 2, near + 2, .05) if near else np.arange(100, 200, .05), key=lambda b: s(b, (1, 1, 2, 4, 8)))
    return round(float(max(np.arange(b - .4, b + .4, .005), key=lambda q: s(q, (16, 32, 64, 128)))), 1)


def fixed(i):
    """What is known about a song without its sound. `use` is where it stands in the menu, `uses` are all scenes that may play it."""
    title, artist, use, lic, page, _, _ = SONGS[i]; style, *uses = use.split()
    return {'id': i, 'title': title, 'artist': artist, 'licence': lic, 'licenceUrl': LICENCES[lic], 'pageUrl': page, 'files': [{'src': i + '.webm', 'type': 'audio/webm; codecs="opus"'}], 'style': style, 'use': 'home' if 'home' in uses else 'drive', 'uses': uses, **({'drop': DROP[i]} if 'finish' in uses else {}), 'changes': changes(i)}
def write(done): json.dump([{**fixed(k), **{q: done[k][q] for q in ('seconds', 'bpm', 'lufs')}} for k in SONGS if k in done], open(OUT + 'songs.json', 'w'), indent=1, ensure_ascii=False)
def songs(): return {s['id']: s for s in json.load(open(OUT + 'songs.json'))} if os.path.exists(OUT + 'songs.json') else {}
def table(_): write(songs())
def build(ids):
    os.makedirs(OUT, exist_ok=True); done = songs()
    for i in ids:
        title, artist, _, lic, page, _, _ = SONGS[i]; x, a, b, f = trim(cut(load(raw(i)), CUT.get(i, [])), START.get(i, 0), END.get(i, 0)); l, pk = loudness(x); g = min(LUFS - l, PEAK - .3 - pk); assert g <= 0, f'{i} would have to be turned up'
        name, tags = i + '.webm', {'title': title, 'artist': artist, 'copyright': f'{lic}, {LICENCES[lic]}', 'comment': f'{page} Changes: {changes(i)}.'}
        while True:  # packing rounds single peaks up a little: then once more from the original, a touch quieter
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', *[q for k, v in tags.items() for q in ('-metadata', f'{k}={v}')], '-c:a', 'libopus', '-b:a', f'{KBPS}k', '-vbr', 'on', '-application', 'audio', '-frame_duration', '20', '-cues_to_front', '1', OUT + name], input=(x * 10 ** (g / 20)).astype('<f4').tobytes(), check=True)
            y = load(OUT + name); ly, py = loudness(y)
            if py <= PEAK: break
            g -= max(.05, py - PEAK)
        done[i] = {'seconds': round(len(y) / SR, 2), 'bpm': tempo(x, TEMPO.get(i)), 'lufs': ly}
        print(f'{i:18} {len(y) / SR:6.1f} s  {done[i]["bpm"]:5.1f} BPM  {l:6.1f} -> {ly:5.1f} LUFS ({g:+.1f} dB)  peak {pk:+.1f} -> {py:+.1f} dBTP  cut {a:.2f} s and {b:.2f} s, end fade {f:.2f} s  {os.path.getsize(OUT + name) / 1e6:.2f} MB', flush=True)
        write(done)


def check(_):
    l = list(songs().values()); total = 0; bad = int([s['id'] for s in l] != list(SONGS))
    for s in l:
        f = OUT + s['files'][0]['src']; x = load(f); v, pk = loudness(x); q, _ = level(x); size = os.path.getsize(f); total += size; t = probe(f); streams = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', f], capture_output=True, text=True, check=True).stdout.split()
        ok = -1.4 <= v - LUFS <= .5 and pk <= PEAK and q[:15].max() > -50 and q[-25:].max() > -65 and size < 25e6 and streams == ['audio'] and t.get('title') == s['title'] and t.get('artist') == s['artist'] and s['licenceUrl'] in t.get('copyright', '') and s.get('drop', 0) < s['seconds'] - 60 and abs(len(x) / SR - s['seconds']) < .1; bad += not ok
        if os.path.exists(raw(s['id'])): ok2 = sha(raw(s['id'])) in open(f'{DOCS}{s["id"]}.txt').read(); bad += not ok2; ok = ok and ok2
        print('ok  ' if ok else 'FAIL', f'{s["id"]:18} {v:.1f} LUFS, {pk:+.1f} dBTP, {len(x) / SR:.1f} s, {size / 1e6:.2f} MB, {size * 8 / len(x) * SR / 1000:.0f} kbit/s', flush=True)
    print(f'{len(l)} songs, {total / 1e6:.1f} MB,', 'all fine' if not bad else f'{bad} problems'); sys.exit(bool(bad))


if __name__ == '__main__':
    a = sys.argv[1:] or ['build']; {'fetch': fetch, 'licences': licences, 'list': table, 'check': check}.get(a[0], build)([i for i in a[1:] if i in SONGS] or list(SONGS))
