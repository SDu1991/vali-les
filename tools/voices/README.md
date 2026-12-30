# Как перезаписать голоса

Текст всех реплик лежит в `src/data/voices.ts` (герой, приветствия, пролог) и рядом, в `neighbours.ts`
и `phrases.ts`. Поменял или дописал фразу, запусти запись: новые и изменённые реплики
запишутся сами, остальные останутся как есть.

```bash
pip install sherpa-onnx silero-stress praat-parselmouth soundfile scipy   # ещё нужны node и ffmpeg
```

Две модели скачай со страницы https://github.com/k2-fsa/sherpa-onnx/releases и распакуй:

- `sherpa-onnx-supertonic-3-tts-int8-2026-05-11` говорит (раздел tts-models);
- `sherpa-onnx-nemo-transducer-giga-am-v2-russian-2025-04-19` слушает и проверяет, разборчиво ли вышло (раздел asr-models).

```bash
python tools/voices/record.py ПАПКА_ДИКТОРА ПАПКА_СЛУШАТЕЛЯ            # новые и изменённые
python tools/voices/record.py ПАПКА_ДИКТОРА ПАПКА_СЛУШАТЕЛЯ hero-seeWolf   # переписать заново
```

Характер голосов задан в `CAST` внутри `record.py`: высота, темп, паузы, возраст, эхо.
Если ударение неверное, поправь его в `FIXES`. Строка с `!!` в выводе значит, что реплику стоит переслушать.
