import { SAMPLE_SONGS, cloneSong } from "./songs.js";
import { SongEditor } from "./editor.js";
import { KEYS, renderChordLine, stripChordBrackets, transposeChord } from "./chords.js";
import { RoomSync } from "./sync.js";
import { TempoEngine } from "./tempo.js";

const $ = selector => document.querySelector(selector);
const landing = $("#landing");
const workspace = $("#workspace");
const notice = $("#notice");
const tempo = new TempoEngine();
const sync = new RoomSync();
const STORAGE_KEY = "downbeat-songs-v1";
let songs = loadSongs();
let activeSong = songs[0];
let role = "operator";
let roomCode = "DEMO";
let demoMode = false;
let fullDemoOperator = false;
let sectionIndex = 0;
let selectedSection = 0;
let queuedTransition = null;
let scheduledTransitionId = null;
let currentCue = "";
let cueTimer = null;
let transpose = 0;
let capo = 0;
let nashville = false;
let presenterWindow = null;
let editor;

function loadSongs() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(stored) && stored.every(isSong)) return stored;
  } catch (error) {
    console.warn("Could not load saved Downbeat songs:", error);
  }
  return SAMPLE_SONGS.map(cloneSong);
}

function isSong(song) {
  return song && typeof song.id === "string" && typeof song.title === "string" &&
    song.title.trim().length > 0 && KEYS.includes(song.key) &&
    Number.isFinite(Number(song.bpm)) && Number(song.bpm) >= 40 && Number(song.bpm) <= 200 &&
    ["4/4", "3/4", "6/8"].includes(song.time) &&
    Array.isArray(song.sections) && song.sections.length > 0 &&
    song.sections.every(section => typeof section.name === "string" && section.name.trim().length > 0 && Array.isArray(section.lines) && section.lines.length > 0 &&
      section.lines.every(line => typeof line.lyrics === "string" && Array.isArray(line.chords) &&
        line.chords.every(chord => Number.isInteger(chord.charIndex) && chord.charIndex >= 0 &&
          chord.charIndex <= line.lyrics.length && typeof chord.chord === "string" && chord.chord.trim().length > 0)));
}

function persistSongs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(songs));
  } catch (error) {
    showNotice(`Could not save songs locally: ${error.message}`, true);
  }
}

function showNotice(message, isError = false) {
  notice.textContent = message;
  notice.classList.toggle("error", isError);
  notice.classList.remove("hidden");
  window.clearTimeout(showNotice.timer);
  showNotice.timer = window.setTimeout(() => notice.classList.add("hidden"), 4200);
}

function setConnectionStatus(status) {
  const node = $("#connection-status");
  node.classList.toggle("connected", status === "connected");
  const labels = { connected: "Connected", waiting: "Hosting · waiting", connecting: "Connecting…", disconnected: "Disconnected" };
  node.lastChild && (node.lastChild.textContent = ` ${labels[status] || "Offline"}`);
  if (status === "connected" && role === "operator") showNotice("Team device connected.");
}

function makeInitialState() {
  return {
    type: "STATE",
    song: activeSong,
    sectionIndex,
    tempo: tempo.getConfig(),
    cue: currentCue,
    queuedTransition
  };
}

function publishState() {
  if (role === "operator" && !demoMode) sync.send(makeInitialState());
  renderViews();
  renderSections();
}

function startWorkspace(selectedRole, code, isDemo = false) {
  role = selectedRole;
  roomCode = code.toUpperCase();
  demoMode = isDemo;
  fullDemoOperator = false;
  document.body.classList.toggle("presenter-window", selectedRole === "presenter");
  landing.classList.add("hidden");
  workspace.classList.remove("hidden");
  $("#room-label").textContent = isDemo ? "Demo · local only" : `Room ${roomCode}`;
  $("#operator-view").classList.toggle("hidden", role !== "operator" || demoMode);
  $("#role-view").classList.toggle("hidden", role === "operator" || demoMode);
  $("#demo-view").classList.toggle("hidden", !demoMode);
  $("#home-button").onclick = event => {
    event.preventDefault();
    leaveRoom();
  };

  if (demoMode) {
    role = "operator";
    $("#connection-status").classList.remove("connected");
    $("#connection-status").lastChild.textContent = " Local demo";
    if (tempo.running) tempo.stop(true);
  } else if (role === "operator") {
    setConnectionStatus("waiting");
  } else {
    $("#role-name").textContent = role;
    $("#instrument-controls").classList.toggle("hidden", role !== "instrumentalist");
    setConnectionStatus("connecting");
  }
  setupEditor();
  fillSongSelect();
  setActiveSong(songs[0], false);
  renderViews();
  renderSections();
  if (demoMode) renderDemo();
  else if (role !== "operator") {
    $("#operator-view").classList.add("hidden");
    $("#role-view").classList.remove("hidden");
  }
}

function setupEditor() {
  editor = new SongEditor($("#lyric-editor"), $("#chord-picker"), song => {
    activeSong = song;
    persistSongs();
    fillSongSelect();
    publishSong();
    renderViews();
  });
}

function setActiveSong(song, broadcast = true) {
  if (!song) return;
  if (scheduledTransitionId !== null) tempo.cancel(scheduledTransitionId);
  scheduledTransitionId = null;
  queuedTransition = null;
  activeSong = song;
  sectionIndex = Math.min(sectionIndex, song.sections.length - 1);
  selectedSection = sectionIndex;
  tempo.setTempo(song.bpm, song.time || "4/4");
  $("#bpm-input").value = String(song.bpm);
  $("#meter-select").value = song.time || "4/4";
  $("#song-title").textContent = song.title;
  $("#song-meta").textContent = `${song.key} · ${song.bpm} BPM`;
  updateEditor();
  renderSections();
  renderViews();
  updateQueueBadge();
  updateNextPreview();
  if (broadcast) {
    if (role === "operator" && !demoMode) {
      sync.send({ type: "SONG_UPDATE", song });
      sync.send({ type: "TRANSITION_NOW", sectionIndex: 0 });
      sync.send({ type: "TEMPO", tempo: tempo.getConfig() });
    }
    if (demoMode) renderDemo();
  }
}

function publishSong() {
  if (role === "operator" && !demoMode) sync.send({ type: "SONG_UPDATE", song: activeSong });
}

function fillSongSelect() {
  const select = $("#song-select");
  const selectedId = activeSong?.id;
  select.replaceChildren();
  songs.forEach(song => {
    const option = document.createElement("option");
    option.value = song.id;
    option.textContent = song.title;
    select.append(option);
  });
  select.value = selectedId || songs[0]?.id;
}

function updateEditor() {
  if (!editor || !activeSong) return;
  const sectionSelect = $("#edit-section-select");
  const keepName = sectionSelect.value;
  sectionSelect.replaceChildren();
  activeSong.sections.forEach((section, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = section.name;
    sectionSelect.append(option);
  });
  const parsedIndex = Number(keepName);
  const editIndex = Number.isInteger(parsedIndex) && activeSong.sections[parsedIndex] ? parsedIndex : sectionIndex;
  sectionSelect.value = String(editIndex);
  $("#edit-key-select").replaceChildren(...KEYS.map(key => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = key;
    return option;
  }));
  $("#edit-key-select").value = activeSong.key;
  editor.setSong(activeSong, editIndex, activeSong.key);
}

function renderSections() {
  const grid = $("#section-grid");
  if (!grid) return;
  grid.replaceChildren();
  activeSong.sections.forEach((section, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "section-tile";
    button.classList.toggle("current", index === sectionIndex);
    button.classList.toggle("queued", queuedTransition?.targetSlideIndex === index);
    const name = document.createElement("strong");
    name.textContent = section.name;
    const meta = document.createElement("small");
    meta.textContent = `${section.lines.length} lines${index === sectionIndex ? " · Live" : ""}`;
    button.append(name, meta);
    button.addEventListener("click", () => queueSection(index));
    grid.append(button);
  });
}

function queueSection(index) {
  if (!activeSong.sections[index]) return;
  if (scheduledTransitionId !== null) tempo.cancel(scheduledTransitionId);
  selectedSection = index;
  const executeAtTimestamp = tempo.nextDownbeat();
  queuedTransition = { targetSlideIndex: index, executeAtTimestamp };
  scheduledTransitionId = tempo.schedule(executeAtTimestamp, () => {
    applySection(index);
    queuedTransition = null;
    scheduledTransitionId = null;
    if (!demoMode) sync.send({ type: "SECTION", sectionIndex: index, executeAtTimestamp });
    updateQueueBadge();
  });
  if (!demoMode) sync.send({ type: "TRANSITION", targetSlideIndex: index, executeAtTimestamp });
  renderSections();
  updateQueueBadge();
  updateNextPreview();
  if (demoMode) renderDemo();
}

function fireNow(index = queuedTransition?.targetSlideIndex ?? selectedSection) {
  if (!activeSong.sections[index]) return;
  if (scheduledTransitionId !== null) tempo.cancel(scheduledTransitionId);
  scheduledTransitionId = null;
  queuedTransition = null;
  applySection(index);
  if (!demoMode) sync.send({ type: "TRANSITION_NOW", sectionIndex: index });
  updateQueueBadge();
  if (demoMode) renderDemo();
}

function applySection(index) {
  if (!activeSong.sections[index]) return;
  sectionIndex = index;
  selectedSection = index;
  queuedTransition = null;
  renderSections();
  renderViews();
}

function updateQueueBadge() {
  const badge = $("#queue-badge");
  if (!queuedTransition || role !== "operator" || (demoMode && !fullDemoOperator)) {
    badge?.classList.add("hidden");
    return;
  }
  badge.classList.remove("hidden");
  const section = activeSong.sections[queuedTransition.targetSlideIndex];
  $("#queue-text").textContent = `Next up: ${section?.name || "Section"}`;
  const remain = Math.max(0, queuedTransition.executeAtTimestamp - (Date.now() + tempo.clockOffset));
  $("#queue-countdown").textContent = `${(remain / 1000).toFixed(1)}s`;
}

function updateNextPreview() {
  const preview = $("#next-preview");
  if (!preview || role === "presenter") return;
  if (role === "operator") {
    preview.classList.add("hidden");
    return;
  }
  const nextIndex = queuedTransition?.targetSlideIndex ?? (sectionIndex + 1) % activeSong.sections.length;
  const section = activeSong.sections[nextIndex];
  if (!section) {
    preview.classList.add("hidden");
    return;
  }
  preview.classList.remove("hidden");
  $("#next-preview span").textContent = queuedTransition ? "UP NEXT" : "NEXT SECTION";
  const firstChord = role === "instrumentalist" ? section.lines[0]?.chords?.[0]?.chord : "";
  const displayedChord = firstChord ? ` · ${transposeChord(firstChord, transpose, capo)}` : "";
  $("#next-preview-text").textContent = `${section.name}${displayedChord}`;
  const remain = queuedTransition ? Math.max(0, queuedTransition.executeAtTimestamp - (Date.now() + tempo.clockOffset)) : 0;
  $("#next-preview-time").textContent = queuedTransition ? `Downbeat in ${(remain / 1000).toFixed(1)}s` : "";
}

function renderRoleContent(target, selectedRole) {
  if (!target) return;
  target.replaceChildren();
  const section = activeSong.sections[sectionIndex];
  if (!section) return;
  if (selectedRole !== "presenter") {
    const title = document.createElement("div");
    title.className = "section-title";
    title.textContent = section.name;
    target.append(title);
  }
  const options = { key: activeSong.key, transpose, capo, nashville };
  for (const line of section.lines) {
    target.append(selectedRole === "instrumentalist" ? renderChordLine(line, options) : makePlainLine(stripChordBrackets(line.lyrics)));
  }
}

function makePlainLine(text) {
  const line = document.createElement("div");
  line.className = "lyric-line";
  line.textContent = text;
  return line;
}

function renderViews() {
  if (!activeSong) return;
  if (role === "operator") {
    $("#song-title").textContent = activeSong.title;
    $("#song-meta").textContent = `${activeSong.key} · ${activeSong.bpm} BPM`;
    $("#role-view").classList.toggle("presenter", false);
    return;
  }
  const roleView = $("#role-view");
  roleView.classList.toggle("presenter", role === "presenter");
  roleView.classList.toggle("vocalist", role === "vocalist");
  roleView.classList.toggle("instrumentalist", role === "instrumentalist");
  $("#role-name").textContent = role;
  $("#role-song-info").textContent = role === "vocalist"
    ? `${activeSong.title} · Vocal key ${transposeChord(activeSong.key, transpose)} · Starting note ${transposeChord(activeSong.key, transpose)}`
    : `${activeSong.title} · ${activeSong.key} · ${activeSong.bpm} BPM · ${activeSong.time || "4/4"}`;
  $("#instrument-controls").classList.toggle("hidden", role !== "instrumentalist");
  $("#transpose-label").textContent = `${transpose >= 0 ? "+" : ""}${transpose} semitones`;
  $("#capo-select").value = String(capo);
  $("#nashville-toggle").checked = nashville;
  renderRoleContent($("#role-content"), role);
  const cue = $("#remote-cue");
  cue.textContent = currentCue;
  cue.classList.toggle("hidden", !currentCue || role === "presenter");
  updateNextPreview();
}

function renderDemo() {
  renderRoleContent($("#demo-presenter-content"), "presenter");
  $("#demo-presenter-content").classList.add("demo-presenter");
  renderRoleContent($("#demo-vocal-content"), "vocalist");
  renderRoleContent($("#demo-instrument-content"), "instrumentalist");
  renderDemoOperator();
}

function renderDemoOperator() {
  const target = $("#demo-operator-content");
  target.replaceChildren();
  const controls = document.createElement("div");
  controls.className = "demo-controls";
  const songSelect = document.createElement("select");
  for (const song of songs) {
    const option = document.createElement("option");
    option.value = song.id;
    option.textContent = song.title;
    songSelect.append(option);
  }
  songSelect.value = activeSong.id;
  songSelect.addEventListener("change", () => {
    const nextSong = songs.find(song => song.id === songSelect.value);
    sectionIndex = 0;
    setActiveSong(nextSong);
  });
  const bpm = document.createElement("input");
  bpm.type = "number";
  bpm.min = "40";
  bpm.max = "200";
  bpm.value = String(tempo.bpm);
  bpm.setAttribute("aria-label", "Tempo BPM");
  bpm.style.width = "76px";
  bpm.addEventListener("change", () => updateTempo(Number(bpm.value), tempo.meter));
  const tap = document.createElement("button");
  tap.className = "button quiet small";
  tap.textContent = "Tap";
  tap.addEventListener("click", () => tapTempo());
  const pulse = document.createElement("button");
  pulse.className = "button quiet small";
  pulse.textContent = tempo.running ? "Stop" : "Pulse";
  pulse.addEventListener("click", () => toggleTempo());
  const fire = document.createElement("button");
  fire.className = "button fire small";
  fire.textContent = "Fire now";
  fire.addEventListener("click", () => fireNow());
  controls.append(songSelect, bpm, tap, pulse, fire);
  target.append(controls);
  const grid = document.createElement("div");
  grid.className = "section-grid";
  activeSong.sections.forEach((section, index) => {
    const button = document.createElement("button");
    button.className = "section-tile";
    button.classList.toggle("current", index === sectionIndex);
    button.classList.toggle("queued", queuedTransition?.targetSlideIndex === index);
    const name = document.createElement("strong");
    name.textContent = section.name;
    const hint = document.createElement("small");
    hint.textContent = queuedTransition?.targetSlideIndex === index ? "Queued" : `${section.lines.length} lines`;
    button.append(name, hint);
    button.addEventListener("click", () => queueSection(index));
    grid.append(button);
  });
  target.append(grid);
  $("#demo-vocal-content").prepend(makeDemoCue(currentCue));
  $("#demo-instrument-content").prepend(makeDemoCue(currentCue));
}

function makeDemoCue(text) {
  const cue = document.createElement("div");
  cue.className = "cue-banner";
  cue.textContent = text || "Stage cues appear here";
  cue.style.margin = "0 auto 12px";
  cue.style.width = "fit-content";
  cue.classList.toggle("hidden", !text);
  return cue;
}

function updateTempo(bpm, meter) {
  tempo.setTempo(bpm, meter);
  activeSong.bpm = tempo.bpm;
  activeSong.time = tempo.meter;
  persistSongs();
  $("#bpm-input").value = String(tempo.bpm);
  $("#meter-select").value = tempo.meter;
  $("#song-meta").textContent = `${activeSong.key} · ${activeSong.bpm} BPM`;
  if (role === "operator" && !demoMode) {
    sync.send({ type: "SONG_UPDATE", song: activeSong });
    sync.send({ type: "TEMPO", tempo: tempo.getConfig() });
  }
  const queuedTarget = queuedTransition?.targetSlideIndex;
  if (queuedTarget !== undefined) queueSection(queuedTarget);
  renderViews();
  if (demoMode) renderDemo();
}

async function toggleTempo() {
  if (tempo.running) tempo.stop();
  else await tempo.start();
  $("#tempo-toggle").textContent = tempo.running ? "Stop pulse" : "Start pulse";
  if (role === "operator" && !demoMode) sync.send({ type: "TEMPO", tempo: tempo.getConfig() });
  if (demoMode) renderDemo();
}

function tapTempo() {
  const bpm = tempo.tap();
  if (bpm) {
    updateTempo(bpm, tempo.meter);
    $("#tap-button").textContent = `${bpm} BPM`;
  } else {
    $("#tap-button").textContent = "Tap again…";
    window.setTimeout(() => { $("#tap-button").textContent = "Tap tempo"; }, 1300);
  }
}

function showCue(cueText) {
  currentCue = cueText;
  renderViews();
  if (demoMode) renderDemo();
  if (cueTimer) window.clearTimeout(cueTimer);
  cueTimer = window.setTimeout(() => {
    currentCue = "";
    renderViews();
    if (demoMode) renderDemo();
    if (role === "operator" && !demoMode) sync.send({ type: "CUE", cue: "" });
  }, 9000);
  if (role === "operator" && !demoMode) sync.send({ type: "CUE", cue: cueText });
}

function handleRemoteTransition(message) {
  const index = Number(message.targetSlideIndex ?? message.sectionIndex);
  if (!Number.isInteger(index) || !activeSong.sections[index]) return;
  if (scheduledTransitionId !== null) tempo.cancel(scheduledTransitionId);
  if (message.type === "TRANSITION_NOW" || !Number.isFinite(message.executeAtTimestamp)) {
    queuedTransition = null;
    applySection(index);
    return;
  }
  queuedTransition = { targetSlideIndex: index, executeAtTimestamp: message.executeAtTimestamp };
  scheduledTransitionId = tempo.schedule(message.executeAtTimestamp, () => {
    applySection(index);
    queuedTransition = null;
    scheduledTransitionId = null;
  });
  updateNextPreview();
}

function handleSyncMessage(message) {
  if (message.type === "HELLO" && role === "operator") {
    sync.sendTo(message.from, makeInitialState());
    return;
  }
  if (role === "operator") return;
  switch (message.type) {
    case "STATE":
      if (isSong(message.song)) {
        activeSong = message.song;
        sectionIndex = Number(message.sectionIndex) || 0;
      }
      if (message.tempo) {
        tempo.setClockOffset(tempo.clockOffset);
        tempo.syncConfig(message.tempo);
      }
      currentCue = message.cue || "";
      queuedTransition = message.queuedTransition || null;
      if (queuedTransition) handleRemoteTransition({ type: "TRANSITION", ...queuedTransition });
      renderViews();
      break;
    case "SONG_UPDATE":
      if (isSong(message.song)) {
        activeSong = message.song;
        sectionIndex = Math.min(sectionIndex, activeSong.sections.length - 1);
        renderViews();
      }
      break;
    case "TEMPO":
      if (message.tempo) tempo.syncConfig(message.tempo);
      break;
    case "TRANSITION":
    case "TRANSITION_NOW":
      handleRemoteTransition(message);
      break;
    case "SECTION":
      if (Number.isInteger(message.sectionIndex)) applySection(message.sectionIndex);
      break;
    case "CANCEL_TRANSITION":
      if (scheduledTransitionId !== null) tempo.cancel(scheduledTransitionId);
      scheduledTransitionId = null;
      queuedTransition = null;
      updateNextPreview();
      break;
    case "CUE":
      currentCue = message.cue || "";
      renderViews();
      break;
    default:
      break;
  }
}

function leaveRoom() {
  sync.close();
  if (scheduledTransitionId !== null) tempo.cancel(scheduledTransitionId);
  scheduledTransitionId = null;
  queuedTransition = null;
  currentCue = "";
  if (cueTimer) window.clearTimeout(cueTimer);
  cueTimer = null;
  tempo.stop();
  tempo.anchorTimestamp = Date.now() + tempo.clockOffset;
  if (presenterWindow && !presenterWindow.closed) presenterWindow.close();
  workspace.classList.add("hidden");
  landing.classList.remove("hidden");
  demoMode = false;
}

$("#join-form").addEventListener("submit", async event => {
  event.preventDefault();
  const code = $("#room-code").value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) {
    showNotice("Enter a four-letter room code.", true);
    return;
  }
  const selectedRole = $("#role-select").value;
  startWorkspace(selectedRole, code);
  try {
    await sync.connect(code, selectedRole);
  } catch (error) {
    showNotice(error.message, true);
    setConnectionStatus("disconnected");
  }
});

$("#demo-button").addEventListener("click", () => startWorkspace("operator", "DEMO", true));
$("#leave-button").addEventListener("click", leaveRoom);
$("#song-select").addEventListener("change", () => {
  const song = songs.find(item => item.id === $("#song-select").value);
  sectionIndex = 0;
  setActiveSong(song);
});
$("#bpm-input").addEventListener("change", () => updateTempo(Number($("#bpm-input").value), tempo.meter));
$("#meter-select").addEventListener("change", () => updateTempo(tempo.bpm, $("#meter-select").value));
$("#tap-button").addEventListener("click", tapTempo);
$("#tempo-toggle").addEventListener("click", toggleTempo);
$("#fire-now-button").addEventListener("click", () => fireNow());
$("#cancel-queue").addEventListener("click", () => {
  if (scheduledTransitionId !== null) tempo.cancel(scheduledTransitionId);
  scheduledTransitionId = null;
  queuedTransition = null;
  if (!demoMode) sync.send({ type: "CANCEL_TRANSITION" });
  renderSections();
  updateQueueBadge();
  updateNextPreview();
});
$("#cue-buttons").addEventListener("click", event => {
  const button = event.target.closest("[data-cue]");
  if (!button) return;
  const cue = button.dataset.cue;
  showCue(cue);
  if (cue === "Repeat Chorus") {
    const chorus = activeSong.sections.findIndex(section => /chorus/i.test(section.name));
    if (chorus >= 0) queueSection(chorus);
  }
});
$("#edit-section-select").addEventListener("change", () => editor?.setSong(activeSong, Number($("#edit-section-select").value), activeSong.key));
$("#edit-key-select").addEventListener("change", () => {
  activeSong.key = $("#edit-key-select").value;
  $("#song-meta").textContent = `${activeSong.key} · ${activeSong.bpm} BPM`;
  editor?.setSong(activeSong, Number($("#edit-section-select").value), activeSong.key);
  persistSongs();
  publishSong();
  renderViews();
});
$("#add-section-button").addEventListener("click", () => {
  const name = window.prompt("Section name", "Verse 2");
  if (!name?.trim()) return;
  activeSong.sections.push({ name: name.trim(), lines: [{ lyrics: "", chords: [] }] });
  updateEditor();
  renderSections();
  persistSongs();
  publishSong();
});
$("#add-song-button").addEventListener("click", () => {
  const title = window.prompt("New song title");
  if (!title?.trim()) return;
  const newSong = { id: `song-${Date.now()}`, title: title.trim(), key: "C", bpm: 96, time: "4/4", sections: [{ name: "Verse 1", lines: [{ lyrics: "", chords: [] }] }] };
  songs.push(newSong);
  activeSong = newSong;
  sectionIndex = 0;
  persistSongs();
  fillSongSelect();
  setActiveSong(newSong);
});
$("#json-editor-toggle").addEventListener("click", () => {
  $("#song-json").value = JSON.stringify(activeSong, null, 2);
  $("#json-editor").classList.remove("hidden");
  $("#lyric-editor").classList.add("hidden");
});
$("#cancel-json-button").addEventListener("click", () => {
  $("#json-editor").classList.add("hidden");
  $("#lyric-editor").classList.remove("hidden");
});
$("#save-json-button").addEventListener("click", () => {
  try {
    const parsed = JSON.parse($("#song-json").value);
    if (!isSong(parsed)) throw new Error("Expected song JSON with a title, key, BPM, sections, and line chord arrays.");
    const priorIndex = songs.findIndex(song => song.id === activeSong.id);
    if (parsed.id !== activeSong.id && songs.some(song => song.id === parsed.id)) throw new Error("Song IDs must be unique.");
    songs[priorIndex] = parsed;
    activeSong = parsed;
    sectionIndex = 0;
    persistSongs();
    fillSongSelect();
    setActiveSong(parsed);
    updateEditor();
    $("#json-editor").classList.add("hidden");
    $("#lyric-editor").classList.remove("hidden");
    showNotice("Song saved.");
  } catch (error) {
    showNotice(`Song JSON was not saved: ${error.message}`, true);
  }
});
$("#transpose-down").addEventListener("click", () => {
  transpose = Math.max(-6, transpose - 1);
  renderViews();
});
$("#transpose-up").addEventListener("click", () => {
  transpose = Math.min(6, transpose + 1);
  renderViews();
});
$("#capo-select").addEventListener("change", () => {
  capo = Number($("#capo-select").value);
  renderViews();
});
$("#nashville-toggle").addEventListener("change", () => {
  nashville = $("#nashville-toggle").checked;
  renderViews();
});
$("#popout-button").addEventListener("click", () => {
  const url = new URL(window.location.href);
  url.searchParams.set("room", roomCode);
  url.searchParams.set("role", "presenter");
  presenterWindow = window.open(url.href, "downbeat-presenter", "popup,width=1200,height=800");
  if (!presenterWindow) showNotice("Allow pop-ups to open the Presenter window.", true);
});
$("#demo-full-operator").addEventListener("click", () => {
  fullDemoOperator = true;
  $("#demo-view").classList.add("hidden");
  $("#operator-view").classList.remove("hidden");
  $("#back-to-demo").classList.remove("hidden");
});
$("#back-to-demo").addEventListener("click", () => {
  fullDemoOperator = false;
  $("#operator-view").classList.add("hidden");
  $("#demo-view").classList.remove("hidden");
  $("#back-to-demo").classList.add("hidden");
  renderDemo();
});
$("#chord-picker").addEventListener("click", event => {
  if (event.target === $("#chord-picker")) $("#chord-picker").classList.add("hidden");
});
document.addEventListener("click", event => {
  if (!event.target.closest("#chord-picker,.edit-line")) $("#chord-picker").classList.add("hidden");
});
document.addEventListener("keydown", event => {
  if (role === "presenter" && event.key === "Escape") leaveRoom();
});

sync.addEventListener("status", event => setConnectionStatus(event.detail.status));
sync.addEventListener("error", event => {
  setConnectionStatus("disconnected");
  showNotice(event.detail.message, true);
});
sync.addEventListener("message", event => handleSyncMessage(event.detail));
sync.addEventListener("clock", event => tempo.setClockOffset(event.detail.offset));
sync.addEventListener("client", event => {
  if (event.detail.connected) showNotice(`${event.detail.role} connected.`);
});
tempo.addEventListener("tempo", () => {
  const indicator = $("#beat-indicator");
  const count = tempo.beatsPerBar;
  [indicator, $("#instrument-beat-indicator"), $("#demo-beat-indicator")].forEach(node => {
    if (node && node.childElementCount !== count) node.replaceChildren(...Array.from({ length: count }, () => document.createElement("span")));
  });
  $("#tempo-toggle").textContent = tempo.running ? "Stop pulse" : "Start pulse";
  $("#beat-label").textContent = tempo.running ? `${tempo.bpm} BPM · ${tempo.meter}` : "Pulse stopped";
});
tempo.addEventListener("beat", event => {
  document.querySelectorAll("#beat-indicator span,#instrument-beat-indicator span,#demo-beat-indicator span").forEach(node => {
    const indicator = node.parentElement;
    const beatIndex = Array.prototype.indexOf.call(indicator.children, node);
    node.classList.toggle("active", tempo.running && beatIndex === event.detail.beat);
  });
  $("#beat-label").textContent = tempo.running ? `Beat ${event.detail.beat + 1} of ${tempo.beatsPerBar} · ${tempo.bpm} BPM` : "Pulse stopped";
});
window.setInterval(() => {
  updateQueueBadge();
  updateNextPreview();
}, 100);

const params = new URLSearchParams(window.location.search);
const autoRoom = params.get("room");
const autoRole = params.get("role");
if (autoRoom && /^[A-Za-z]{4}$/.test(autoRoom) && ["operator", "presenter", "vocalist", "instrumentalist"].includes(autoRole)) {
  $("#room-code").value = autoRoom.toUpperCase();
  $("#role-select").value = autoRole;
  $("#join-form").requestSubmit();
}
