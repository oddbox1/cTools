import { diatonicChords } from "./chords.js";

export class SongEditor {
  constructor(container, picker, onChange) {
    this.container = container;
    this.picker = picker;
    this.onChange = onChange;
    this.song = null;
    this.sectionIndex = 0;
    this.key = "C";
  }

  setSong(song, sectionIndex, key = song?.key || "C") {
    this.song = song;
    this.sectionIndex = sectionIndex;
    this.key = key;
    this.render();
  }

  section() {
    return this.song?.sections?.[this.sectionIndex];
  }

  render() {
    this.container.replaceChildren();
    const section = this.section();
    if (!section) return;
    section.lines.forEach((line, lineIndex) => {
      const row = document.createElement("div");
      row.className = "editor-line-wrap";
      const preview = document.createElement("div");
      preview.className = "edit-line";
      const lyrics = document.createElement("span");
      lyrics.className = "lyric-text";
      const chars = [];
      for (let index = 0; index < line.lyrics.length; index++) {
        const char = document.createElement("span");
        char.className = "edit-char";
        char.dataset.index = String(index);
        char.textContent = line.lyrics[index];
        lyrics.append(char);
        chars.push(char);
      }
      if (!line.lyrics) {
        const placeholder = document.createElement("span");
        placeholder.className = "muted";
        placeholder.textContent = "Click here to add a chord position";
        lyrics.append(placeholder);
      }
      preview.append(lyrics);
      for (const chord of line.chords || []) {
        const badge = document.createElement("button");
        badge.type = "button";
        badge.className = "chord-badge";
        badge.draggable = true;
        badge.textContent = chord.chord;
        badge.dataset.index = String(chord.charIndex);
        badge.setAttribute("aria-label", `Change chord ${chord.chord}`);
        badge.addEventListener("click", event => {
          event.stopPropagation();
          this.openPicker(event.currentTarget, lineIndex, chord.charIndex, chord.chord);
        });
        badge.addEventListener("dragstart", event => {
          event.dataTransfer.setData("text/plain", String(chord.charIndex));
          event.dataTransfer.effectAllowed = "move";
        });
        preview.append(badge);
      }
      preview.addEventListener("click", event => {
        if (event.target.closest(".chord-badge")) return;
        const char = event.target.closest(".edit-char");
        const index = char ? Number(char.dataset.index) : line.lyrics.length;
        this.openPicker(event, lineIndex, index, null);
      });
      preview.addEventListener("dragover", event => {
        if (event.target.closest(".edit-char")) event.preventDefault();
      });
      preview.addEventListener("drop", event => {
        const char = event.target.closest(".edit-char");
        if (!char) return;
        event.preventDefault();
        const from = Number(event.dataTransfer.getData("text/plain"));
        const to = Number(char.dataset.index);
        const moved = line.chords.find(item => item.charIndex === from);
        if (!moved) return;
        moved.charIndex = to;
        line.chords = line.chords.filter((item, index, all) => item.charIndex !== to || all.indexOf(item) === all.indexOf(moved)).sort((a, b) => a.charIndex - b.charIndex);
        this.onChange(this.song);
        this.render();
      });
      row.append(preview);
      const textarea = document.createElement("textarea");
      textarea.className = "line-input";
      textarea.rows = 1;
      textarea.value = line.lyrics;
      textarea.setAttribute("aria-label", `Lyrics, line ${lineIndex + 1}`);
      textarea.addEventListener("input", () => {
        const selectionStart = textarea.selectionStart;
        const selectionEnd = textarea.selectionEnd;
        line.lyrics = textarea.value;
        line.chords = (line.chords || []).filter(chord => chord.charIndex <= line.lyrics.length);
        this.onChange(this.song);
        this.render();
        const replacement = this.container.querySelectorAll(".line-input")[lineIndex];
        replacement?.focus();
        replacement?.setSelectionRange(selectionStart, selectionEnd);
      });
      row.append(textarea);
      const remove = document.createElement("button");
      remove.className = "button quiet small";
      remove.type = "button";
      remove.textContent = "Remove line";
      remove.addEventListener("click", () => {
        if (section.lines.length <= 1) return;
        section.lines.splice(lineIndex, 1);
        this.onChange(this.song);
        this.render();
      });
      row.append(remove);
      this.container.append(row);
      requestAnimationFrame(() => {
        const lineRect = preview.getBoundingClientRect();
        for (const badge of preview.querySelectorAll(".chord-badge")) {
          const index = Number(badge.dataset.index);
          const anchor = chars[index] || chars.at(-1);
          if (anchor) {
            const rect = anchor.getBoundingClientRect();
            badge.style.left = `${rect.left - lineRect.left + rect.width / 2}px`;
          } else badge.style.left = "12px";
        }
      });
    });
    const addLine = document.createElement("button");
    addLine.className = "button quiet small";
    addLine.type = "button";
    addLine.textContent = "＋ Add lyric line";
    addLine.addEventListener("click", () => {
      section.lines.push({ lyrics: "", chords: [] });
      this.onChange(this.song);
      this.render();
      this.container.querySelector(".line-input:last-of-type")?.focus();
    });
    this.container.append(addLine);
  }

  openPicker(anchor, lineIndex, charIndex, existingChord) {
    const section = this.section();
    if (!section) return;
    const rect = anchor instanceof Element
      ? anchor.getBoundingClientRect()
      : { left: anchor.clientX, top: anchor.clientY };
    const picker = this.picker;
    picker.replaceChildren();
    const title = document.createElement("div");
    title.className = "picker-title";
    title.textContent = existingChord ? `Chord at character ${charIndex + 1}` : `Place chord at character ${charIndex + 1}`;
    picker.append(title);
    const options = document.createElement("div");
    options.className = "chord-options";
    const chords = [...new Set([...diatonicChords(this.key), "Dsus", "Asus", "Cadd9", "Em7", "G/B"])];
    for (const chord of chords) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chord-option";
      button.textContent = chord;
      button.addEventListener("click", () => this.setChord(section, lineIndex, charIndex, chord));
      options.append(button);
    }
    picker.append(options);
    const custom = document.createElement("form");
    custom.className = "picker-custom";
    const input = document.createElement("input");
    input.placeholder = "Custom chord";
    input.setAttribute("aria-label", "Custom chord");
    input.maxLength = 12;
    const use = document.createElement("button");
    use.className = "button small";
    use.textContent = "Use";
    custom.append(input, use);
    custom.addEventListener("submit", event => {
      event.preventDefault();
      if (input.value.trim()) this.setChord(section, lineIndex, charIndex, input.value.trim());
    });
    picker.append(custom);
    if (existingChord) {
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "button quiet small";
      clear.textContent = "Remove chord";
      clear.style.marginTop = "8px";
      clear.addEventListener("click", () => this.setChord(section, lineIndex, charIndex, null));
      picker.append(clear);
    }
    picker.classList.remove("hidden");
    const left = Math.max(12, Math.min(window.innerWidth - picker.offsetWidth - 12, rect.left));
    const top = Math.max(12, Math.min(window.innerHeight - picker.offsetHeight - 12, rect.top + (anchor instanceof Element && anchor.classList.contains("edit-line") ? 14 : 0)));
    picker.style.left = `${left}px`;
    picker.style.top = `${top}px`;
    input.focus();
  }

  setChord(section, lineIndex, charIndex, chord) {
    const line = section.lines[lineIndex];
    line.chords = (line.chords || []).filter(item => item.charIndex !== charIndex);
    if (chord) line.chords.push({ charIndex, chord });
    line.chords.sort((a, b) => a.charIndex - b.charIndex);
    this.picker.classList.add("hidden");
    this.onChange(this.song);
    this.render();
  }
}
