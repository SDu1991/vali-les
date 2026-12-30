"""Записывает голоса игры: реплики из src/data/voices.ts превращаются в src/assets/voices/<id>.mp3.

Запуск: см. README.md рядом. Без аргументов записывает только новые и изменённые реплики,
с аргументами (часть id) перезаписывает подходящие: python record.py hero-seeWolf
"""
import hashlib, json, re, struct, subprocess, sys, tempfile
from pathlib import Path

import numpy as np
import parselmouth
import sherpa_onnx
import soundfile as sf
from parselmouth.praat import call
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt
from silero_stress import load_accentor

HERE = Path(__file__).parent
OUT = HERE.parent.parent / 'src/assets/voices'
CACHE = HERE / 'takes.local'  # Удачные дубли, в git не попадают.
MODEL = Path(sys.argv[1])  # Папка с моделью Supertonic 3
LISTENER = Path(sys.argv[2])  # Папка с распознавателем речи: он проверяет разборчивость
ONLY = sys.argv[3:]
RATE = 44100
TAKES = 4

# voice: доли голосов модели (0…9), pitch и formant: ниже 1 голос ниже и крупнее, range: размах интонации,
# pause: множитель пауз, room: сколько комнаты вокруг.
CAST = {
    'hero':      dict(voice={7: .7, 9: .3}, speed=.97, pitch=.95, formant=.97, range=1.12, pause=1.0, room=.05),
    'kuzmich':   dict(voice={8: 1}, speed=.98, pitch=1.0, formant=1.03, range=1.3, pause=.9, room=.05, age=.6),
    'arkhip':    dict(voice={9: 1}, speed=.86, pitch=.9, formant=.95, range=1.05, pause=1.35, room=.06, age=.4),
    'savely':    dict(voice={5: .75, 8: .25}, speed=.92, pitch=1.06, formant=1.05, range=1.35, pause=1.15, room=.06, age=.7),
    'zoya':      dict(voice={4: .8, 2: .2}, speed=1.0, pitch=.96, formant=.98, range=1.15, pause=.95, room=.04),
    'stepanych': dict(voice={6: 1}, speed=1.0, pitch=.94, formant=.93, range=1.15, pause=.9, room=.09, age=.2),
    'grandpa':   dict(voice={9: .6, 8: .4}, speed=.78, pitch=.72, formant=.82, range=1.15, pause=1.6, room=.26, age=.45, big=True),
}

# Ударения, в которых словарь ошибается.
FIXES = {'гл+аза': 'глаз+а', 'д+ожили': 'дож+или', 'ст+ою': 'сто+ю', 'сп+ина подтвердит': 'спин+а подтвердит'}
FIXES_BY_ID = {'hero-seeMoose-1': ('Ст+оит', 'Сто+ит'), 'hero-bigSale-0': ('Сп+ина', 'Спин+а')}
accentor = load_accentor()


def spoken(line):
    """Текст для диктора: ударения значками, лишние знаки убраны."""
    text = accentor(line['text'])
    if line['id'] in FIXES_BY_ID:
        text = text.replace(*FIXES_BY_ID[line['id']])
    for wrong, right in FIXES.items():
        text = re.sub(wrong.replace('+', r'\+'), right, text, flags=re.I)
    def word(m):
        w = m.group()
        if len(re.findall('[аеёиоуыэюя]', w, re.I)) < 2 or 'ё' in w.lower():
            return w.replace('+', '')
        return re.sub(r'\+(.)', '\\1\u0301', w)
    text = re.sub(r'[\w+]+', word, text)
    return text.replace('«', '').replace('»', '').replace('…', '...').replace('?..', '?')


def phrases(text):
    """Делит реплику на фразы: между ними диктор держит паузу. Совсем короткие склеивает."""
    parts = re.findall(r'[^.!?]+[.!?]+', text) or [text]
    out = []
    for part in (p.strip() for p in parts):
        if out and (len(out[-1].replace('\u0301', '')) < 9 or len(part.replace('\u0301', '')) < 7):
            out[-1] += ' ' + part
        else:
            out.append(part)
    return out


def blend_voices():
    """Смешивает голоса модели в новых персонажей и кладёт их рядом с исходной моделью."""
    raw = (MODEL / 'voice.bin').read_bytes()
    head = struct.unpack('<6q', raw[:48])
    data = np.frombuffer(raw[48:], np.float32)
    n, a, b, _, c, d = head
    ttl, dp = data[:n * a * b].reshape(n, -1), data[n * a * b:].reshape(n, -1)
    mix = lambda m, v: sum(m[i] * w for i, w in v.items())
    ttl = np.stack([mix(ttl, c_['voice']) for c_ in CAST.values()])
    dp = np.stack([mix(dp, c_['voice']) for c_ in CAST.values()])
    path = Path(tempfile.gettempdir()) / 'vali-les-voices.bin'
    path.write_bytes(struct.pack('<6q', len(CAST), a, b, len(CAST), c, d) + ttl.astype('<f4').tobytes() + dp.astype('<f4').tobytes())
    return path


def make_speaker():
    f = lambda name: str(MODEL / name)
    config = sherpa_onnx.OfflineTtsSupertonicModelConfig(
        duration_predictor=f('duration_predictor.int8.onnx'), text_encoder=f('text_encoder.int8.onnx'),
        vector_estimator=f('vector_estimator.int8.onnx'), vocoder=f('vocoder.int8.onnx'), tts_json=f('tts.json'),
        unicode_indexer=f('unicode_indexer.bin'), voice_style=str(blend_voices()))
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(supertonic=config, num_threads=2)))


def make_listener():
    f = lambda name: str(next(LISTENER.glob(name)))
    return sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=f('encoder*.onnx'), decoder=f('decoder*.onnx'), joiner=f('joiner*.onnx'), tokens=f('tokens.txt'),
        num_threads=2, model_type='nemo_transducer')


def plain(text):
    text = re.sub('[\u0301+]', '', text.lower()).replace('ё', 'е')
    return re.sub('[^а-я]', '', text)


def mistakes(want, got):
    """Доля неверно услышанных букв."""
    a, b = plain(want), plain(got)
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        previous, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            previous, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, previous + (x != y))
    return row[-1] / max(1, len(a))


def hear(listener, sound):
    stream = listener.create_stream()
    stream.accept_waveform(16000, np.pad(resample_poly(sound, 160, 441), 4000).astype(np.float32))
    listener.decode_stream(stream)
    return stream.result.text


def trim(sound):
    level = np.convolve(np.abs(sound), np.ones(441) / 441, 'same')
    loud = np.flatnonzero(level > level.max() * .025)
    a, b = max(0, loud[0] - 900), min(len(sound), loud[-1] + 2600)
    sound = sound[a:b].copy()
    fade = 700
    sound[:200] *= np.linspace(0, 1, 200)
    sound[-fade:] *= np.linspace(1, 0, fade)
    return sound


def act(speaker, listener, text, index, cast):
    """Несколько дублей одной фразы, остаётся самый разборчивый и живой."""
    urgent = '!' in text
    config = sherpa_onnx.GenerationConfig()
    config.sid, config.num_steps = index, 14
    config.speed = cast['speed'] * (1.08 if urgent else .93 if '...' in text else 1)
    config.extra['lang'] = 'ru'
    best = None
    for _ in range(TAKES):
        sound = trim(np.array(speaker.generate(text, config).samples, np.float32))
        error = mistakes(text, hear(listener, sound))
        pitch = parselmouth.Sound(sound.astype(np.float64), RATE).to_pitch(pitch_floor=55, pitch_ceiling=400).selected_array['frequency']
        voiced = pitch[pitch > 0]
        life = np.std(12 * np.log2(voiced)) if len(voiced) > 4 else 0  # Размах интонации, полутоны.
        score = error * 12 - min(life, 4) * .25
        if best is None or score < best[0]:
            best = (score, error, sound)
    return best[2], best[1]


def reshape(sound, cast, urgent):
    """Меняет рост и возраст голоса: высота, форманты и размах интонации."""
    s = parselmouth.Sound(sound.astype(np.float64), RATE)
    pitch = call(s, 'To Pitch', 0, 55, 420)
    median = call(pitch, 'Get quantile', 0, 0, .5, 'Hertz')
    if not median or np.isnan(median):
        return sound
    low = 55 if median < 170 else 90
    s = call(s, 'Change gender', low, 420, cast['formant'], median * cast['pitch'] * (1.07 if urgent else 1),
             cast['range'] * (1.15 if urgent else 1), 1)
    return s.values[0].astype(np.float32)


def shelf(sound, frequency, gain, high=False):
    a = 10 ** (gain / 40)
    w = 2 * np.pi * frequency / RATE
    c, al = np.cos(w), np.sin(w) / 2 * np.sqrt(2)
    s = -1 if high else 1
    k = 2 * np.sqrt(a) * al
    b = [a * ((a + 1) - s * (a - 1) * c + k), s * 2 * a * ((a - 1) - s * (a + 1) * c), a * ((a + 1) - s * (a - 1) * c - k)]
    d = [(a + 1) + s * (a - 1) * c + k, -s * 2 * ((a - 1) + s * (a + 1) * c), (a + 1) + s * (a - 1) * c - k]
    return lfilter(np.array(b) / d[0], np.array(d) / d[0], sound)


def bell(sound, frequency, gain, q=1.0):
    a = 10 ** (gain / 40)
    w = 2 * np.pi * frequency / RATE
    al = np.sin(w) / (2 * q)
    b = np.array([1 + al * a, -2 * np.cos(w), 1 - al * a])
    d = np.array([1 + al / a, -2 * np.cos(w), 1 - al / a])
    return lfilter(b / d[0], d / d[0], sound)


def compress(sound, threshold, ratio):
    level = np.sqrt(np.maximum(1e-9, lfilter([1 - .9985], [1, -.9985], sound ** 2)))
    over = np.maximum(0, 20 * np.log10(level) - threshold)
    return sound * 10 ** (-over * (1 - 1 / ratio) / 20)


def room(size, seed=3):
    rng = np.random.default_rng(seed)
    t = np.arange(int(RATE * size)) / RATE
    tail = rng.normal(size=len(t)) * np.exp(-t * 6.9 / size)
    tail = sosfilt(butter(2, [220, 4200], 'bandpass', fs=RATE, output='sos'), tail)
    tail[:int(.008 * RATE)] = 0
    return tail / np.sqrt(np.sum(tail ** 2))


def film(sound, cast):
    """Звук как в кино: близкий микрофон, плотный низ, ясные согласные, чуть комнаты."""
    age = cast.get('age', 0)
    if age:
        # Старый голос чуть дрожит и хрипит.
        t = np.arange(len(sound)) / RATE
        rng = np.random.default_rng(len(sound))
        flutter = sosfilt(butter(2, 11, fs=RATE, output='sos'), rng.normal(size=len(sound)))
        flutter /= np.abs(flutter).max() + 1e-9
        sound = sound * (1 + age * (.07 * np.sin(2 * np.pi * 5.3 * t) + .12 * flutter))
        rough = sosfilt(butter(2, [900, 5200], 'bandpass', fs=RATE, output='sos'), rng.normal(size=len(sound)))
        level = np.sqrt(np.maximum(0, lfilter([.004], [1, -.996], sound ** 2)))
        sound = sound + rough * level * .035 * age
    sound = sosfilt(butter(2, 45 if cast.get('big') else 70, 'highpass', fs=RATE, output='sos'), sound)
    sound = sound / (np.sqrt(np.mean(sound[np.abs(sound) > .01] ** 2)) + 1e-9) * .12
    sound = shelf(sound, 180, 3)
    sound = bell(sound, 380, -2.5, .9)
    sound = bell(sound, 2900, 2, .8)
    sound = shelf(sound, 7500, -2.5, high=True)
    sound = compress(sound, -24, 3.2)
    sound = np.tanh(sound * 2.4) / 2.4  # Лёгкое насыщение, как у плёнки.
    tail = 1.5 if cast.get('big') else .32
    wet = fftconvolve(np.pad(sound, (0, int(RATE * tail))), room(tail))[:len(sound) + int(RATE * tail)]
    return np.pad(sound, (0, len(wet) - len(sound))) + wet * cast['room'] * 2.2


def save(sound, path):
    with tempfile.NamedTemporaryFile(suffix='.wav') as wav:
        sf.write(wav.name, sound / (np.abs(sound).max() + 1e-9) * .9, RATE, subtype='PCM_24')
        subprocess.run(
            ['ffmpeg', '-y', '-loglevel', 'error', '-i', wav.name, '-af', 'loudnorm=I=-17:TP=-1.5:LRA=9', '-ar', '32000',
             '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', str(path)], check=True)


def main():
    lines = json.loads(subprocess.run(['node', '--experimental-strip-types', str(HERE / 'lines.mjs')], capture_output=True, text=True, check=True).stdout)
    OUT.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(exist_ok=True)
    marks_file = HERE / 'recorded.json'
    marks = json.loads(marks_file.read_text()) if marks_file.exists() else {}
    for old in OUT.glob('*.mp3'):
        if old.stem not in {l['id'] for l in lines}:
            old.unlink()
            marks.pop(old.stem, None)
    speaker, listener = make_speaker(), make_listener()
    names = list(CAST)
    for line in lines:
        cast, text = CAST[line['who']], spoken(line)
        mark = hashlib.md5((text + json.dumps(cast, sort_keys=True)).encode()).hexdigest()[:10]
        path = OUT / f"{line['id']}.mp3"
        chosen = any(o in line['id'] for o in ONLY)
        if (ONLY and not chosen) or (not ONLY and path.exists() and marks.get(line['id']) == mark):
            continue
        parts, worst = [], 0
        for phrase in phrases(text):
            key = hashlib.md5(f"{phrase}{cast['voice']}{cast['speed']}".encode()).hexdigest()[:16]
            take = CACHE / f'{key}.npy'
            if take.exists() and not chosen:
                sound, error = np.load(take), 0
            else:
                sound, error = act(speaker, listener, phrase, names.index(line['who']), cast)
                np.save(take, sound)
            worst = max(worst, error)
            parts.append(reshape(sound, cast, '!' in phrase))
            pause = .62 if '...' in phrase[-4:] else .2 if '!' in phrase[-2:] else .34
            parts.append(np.zeros(int(RATE * pause * cast['pause']), np.float32))
        sound = film(np.concatenate(parts[:-1]).astype(np.float64), cast)
        save(sound, path)
        heard = hear(listener, resample_poly(sf.read(path)[0], 441, 320).astype(np.float32))
        final = mistakes(text, heard)
        marks[line['id']] = mark
        marks_file.write_text(json.dumps(marks, indent=0, sort_keys=True) + '\n')
        print(f"{'!!' if final > .12 else 'ok'} {line['id']} {len(sound) / RATE:.1f}с ошибок {final:.2f} | {line['text'][:60]} | {heard[:80]}", flush=True)


main()
