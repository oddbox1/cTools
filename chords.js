const CHROMATIC = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = { "C#": "Db", "D#": "Eb", "F#": "Gb", "G#": "Ab", "A#": "Bb" };
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const MAJOR_QUALITIES = ["", "m", "m", "", "", "m", "dim"];
const CHORD_COLORS = ["#ffca70", "#8fceff", "#ff9fba", "#b7a2ff", "#70d9c0", "#ffad78", "#a8d878", "#f28fbc", "#7fc7ff", "#e7d36f", "#a7aaff", "#8de0a1"];
export const KEYS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

function rootIndex(root) {
  const normalized = root.replace("♭", "b").replace("♯", "#");
  const index = CHROMATIC.indexOf(normalized);
  if (index !== -1) return index;
  return CHROMATIC.findIndex(note => FLAT_NAMES[note] === normalized);
}

function parseChord(chord) {
  const match = /^([A-G](?:#|b|♯|♭)?)(.*)$/.exec(chord.trim());
  if (!match) return null;
  const index = rootIndex(match[1]);
  return index < 0 ? null : { root: index, suffix: match[2] };
}

function spell(index, preferFlat = false) {
  const note = CHROMATIC[((index % 12) + 12) % 12];
  return preferFlat ? FLAT_NAMES[note] || note : note;
}

export function transposeChord(chord, semitones = 0, capo = 0) {
  const parts = chord.split("/");
  const parsed = parseChord(parts[0]);
  if (!parsed) return chord;
  const shift = Number(semitones) - Number(capo);
  const preferFlat = /b/.test(parts[0]);
  let result = `${spell(parsed.root + shift, preferFlat)}${parsed.suffix}`;
  if (parts[1]) {
    const bass = parseChord(parts[1]);
    if (bass) result += `/${spell(bass.root + shift, /b/.test(parts[1]))}`;
  }
  return result;
}

export function diatonicChords(key) {
  const tonic = rootIndex(key);
  if (tonic < 0) return ["C", "Dm", "Em", "F", "G", "Am", "Bdim"];
  return MAJOR_SCALE.map((step, index) => `${spell(tonic + step, /b/.test(key))}${MAJOR_QUALITIES[index]}`);
}

export function toNashville(chord, key) {
  const parsed = parseChord(chord);
  const tonic = rootIndex(key);
  if (!parsed || tonic < 0) return chord;
  const relative = (parsed.root - tonic + 12) % 12;
  const degrees = new Map(MAJOR_SCALE.map((step, index) => [step, String(index + 1)]));
  const degree = degrees.get(relative);
  if (!degree) return chord;
  const minor = /^(?:m(?!aj)|min)/i.test(parsed.suffix);
  const diminished = /^(?:dim|°)/i.test(parsed.suffix);
  const augmented = /^(?:aug|\+)/i.test(parsed.suffix);
  const suffix = parsed.suffix.replace(/^(?:min|m(?!aj)|dim|aug|\+|°)/i, "");
  return `${degree}${minor ? "m" : ""}${diminished ? "°" : augmented ? "+" : ""}${suffix}`;
}

export function renderChordLine(line, options = {}) {
  const lyrics = String(line?.lyrics || "");
  const chordPositions = [...(line?.chords || [])].filter(item => Number.isInteger(item.charIndex) && item.charIndex >= 0 && item.charIndex <= lyrics.length).sort((a, b) => a.charIndex - b.charIndex);
  const wrapper = document.createElement("div");
  wrapper.className = "lyric-line";
  let cursor = 0;
  const appendText = text => {
    if (text) {
      const span = document.createElement("span");
      span.className = "lyric-piece";
      span.textContent = text;
      wrapper.append(span);
    }
  };
  for (const position of chordPositions) {
    if (position.charIndex < cursor) continue;
    appendText(lyrics.slice(cursor, position.charIndex));
    const span = document.createElement("span");
    span.className = "chord-render";
    const chord = document.createElement("b");
    chord.className = "rendered-chord";
    const transposed = transposeChord(position.chord, options.transpose || 0, options.capo || 0);
    chord.textContent = options.nashville ? toNashville(transposed, transposeChord(options.key || "C", (options.transpose || 0) - (options.capo || 0))) : transposed;
    chord.style.color = CHORD_COLORS[parseChord(transposed)?.root || 0];
    span.append(chord);
    const char = document.createElement("span");
    char.className = "lyric-piece";
    char.textContent = lyrics.charAt(position.charIndex) || " ";
    span.append(char);
    wrapper.append(span);
    cursor = position.charIndex + (position.charIndex < lyrics.length ? 1 : 0);
  }
  appendText(lyrics.slice(cursor));
  return wrapper;
}

export function stripChordBrackets(text) {
  return String(text || "").replace(/\[[^\]]*\]/g, "");
}
