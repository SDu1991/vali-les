// Печатает все реплики игры в JSON: отсюда их берёт record.py.
const { VOICE_LINES } = await import('../../src/data/voices.ts');
console.log(JSON.stringify(VOICE_LINES, null, 1));
