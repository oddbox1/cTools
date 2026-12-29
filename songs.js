// Songs are stored as plain lyric text with chord positions, never inline chord markup.
export const SAMPLE_SONGS = [
  {
    id: "morning-mercy",
    title: "Morning Mercy",
    key: "G",
    bpm: 88,
    time: "4/4",
    sections: [
      { name: "Verse 1", lines: [
        { lyrics: "When the dawn breaks through the quiet", chords: [{ charIndex: 0, chord: "G" }, { charIndex: 27, chord: "Em" }] },
        { lyrics: "You are faithful, You are near", chords: [{ charIndex: 0, chord: "C" }, { charIndex: 19, chord: "D" }] },
        { lyrics: "Every breath becomes a promise", chords: [{ charIndex: 0, chord: "G" }, { charIndex: 21, chord: "Em" }] },
        { lyrics: "Every day, Your mercies clear", chords: [{ charIndex: 0, chord: "C" }, { charIndex: 19, chord: "D" }] }
      ] },
      { name: "Chorus", lines: [
        { lyrics: "Great is Your love, it carries us", chords: [{ charIndex: 0, chord: "G" }, { charIndex: 14, chord: "D" }] },
        { lyrics: "Strong is Your hand, it leads us home", chords: [{ charIndex: 0, chord: "Em" }, { charIndex: 16, chord: "C" }] },
        { lyrics: "We lift our eyes, our hope is new", chords: [{ charIndex: 0, chord: "G" }, { charIndex: 19, chord: "D" }] },
        { lyrics: "Morning by morning, we sing to You", chords: [{ charIndex: 0, chord: "C" }, { charIndex: 23, chord: "G" }] }
      ] },
      { name: "Bridge", lines: [
        { lyrics: "Through every season, You remain", chords: [{ charIndex: 0, chord: "Em" }, { charIndex: 18, chord: "C" }] },
        { lyrics: "Our song will rise again", chords: [{ charIndex: 0, chord: "G" }, { charIndex: 15, chord: "D" }] }
      ] }
    ]
  },
  {
    id: "open-hands",
    title: "Open Hands",
    key: "D",
    bpm: 72,
    time: "3/4",
    sections: [
      { name: "Verse 1", lines: [
        { lyrics: "We bring the weight we carry", chords: [{ charIndex: 0, chord: "D" }, { charIndex: 18, chord: "A" }] },
        { lyrics: "We lay it at Your feet", chords: [{ charIndex: 0, chord: "Bm" }, { charIndex: 15, chord: "G" }] },
        { lyrics: "You meet us in the waiting", chords: [{ charIndex: 0, chord: "D" }, { charIndex: 18, chord: "A" }] },
        { lyrics: "You make the weary sing", chords: [{ charIndex: 0, chord: "G" }, { charIndex: 16, chord: "D" }] }
      ] },
      { name: "Chorus", lines: [
        { lyrics: "With open hands, we worship", chords: [{ charIndex: 0, chord: "D" }, { charIndex: 17, chord: "A" }] },
        { lyrics: "With open hearts, we trust", chords: [{ charIndex: 0, chord: "Bm" }, { charIndex: 18, chord: "G" }] },
        { lyrics: "All that we are is Yours", chords: [{ charIndex: 0, chord: "D" }, { charIndex: 15, chord: "A" }] }
      ] },
      { name: "Bridge", lines: [
        { lyrics: "You are enough, You are enough", chords: [{ charIndex: 0, chord: "G" }, { charIndex: 15, chord: "D" }] },
        { lyrics: "Our hearts are safe with You", chords: [{ charIndex: 0, chord: "Bm" }, { charIndex: 18, chord: "A" }] }
      ] }
    ]
  },
  {
    id: "steadfast-light",
    title: "Steadfast Light",
    key: "A",
    bpm: 104,
    time: "6/8",
    sections: [
      { name: "Verse 1", lines: [
        { lyrics: "Across the hills, Your light is rising", chords: [{ charIndex: 0, chord: "A" }, { charIndex: 21, chord: "E" }] },
        { lyrics: "A steady flame against the night", chords: [{ charIndex: 0, chord: "F#m" }, { charIndex: 20, chord: "D" }] },
        { lyrics: "The road is held within Your keeping", chords: [{ charIndex: 0, chord: "A" }, { charIndex: 22, chord: "E" }] },
        { lyrics: "We walk by faith and not by sight", chords: [{ charIndex: 0, chord: "D" }, { charIndex: 20, chord: "A" }] }
      ] },
      { name: "Chorus", lines: [
        { lyrics: "Shine on, steadfast light", chords: [{ charIndex: 0, chord: "A" }, { charIndex: 12, chord: "E" }] },
        { lyrics: "Lead us through the night", chords: [{ charIndex: 0, chord: "F#m" }, { charIndex: 12, chord: "D" }] },
        { lyrics: "Hope is rising, hearts awake", chords: [{ charIndex: 0, chord: "A" }, { charIndex: 18, chord: "E" }] },
        { lyrics: "In Your love, we find our way", chords: [{ charIndex: 0, chord: "D" }, { charIndex: 19, chord: "A" }] }
      ] },
      { name: "Bridge", lines: [
        { lyrics: "Faithful through the changing seasons", chords: [{ charIndex: 0, chord: "F#m" }, { charIndex: 23, chord: "D" }] },
        { lyrics: "Your light will never fade", chords: [{ charIndex: 0, chord: "A" }, { charIndex: 16, chord: "E" }] }
      ] }
    ]
  }
];

export function cloneSong(song) {
  return JSON.parse(JSON.stringify(song));
}
