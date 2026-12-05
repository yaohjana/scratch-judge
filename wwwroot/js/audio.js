(function () {
  // Note name -> Frequency (Hz) lookup builder
  const SEMI = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  function N(name) {
    const m = /^([A-G][#b]?)(-?\d)$/.exec(String(name || ''));
    if (!m) return 0;
    const midi = (Number(m[2]) + 1) * 12 + SEMI[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // ==================== 5 FULL 4-MOVEMENT SYMPHONIC COMPOSITIONS (16 BARS / 128 STEPS EACH) ====================
  // Each bar: chord [bass, mid1, mid2, high], arp (8 steps), mel: [[note, step0..7, durBeats, inst]]
  const SYMPHONIES = {
    zone0: {
      label: '🎻 晨曦森林交響詩',
      stepMs: 230,
      bars: [
        // Movement I: Pastoral Morning in Forest (Bars 1-4: Flute & Harp)
        { chord: ['G2', 'G3', 'B3', 'D4'], arp: ['G4', 'B4', 'D5', 'G5', 'D5', 'B4', 'A4', 'B4'], mel: [['B4', 0, 3, 'flute'], ['D5', 3, 1, 'flute'], ['G5', 4, 4, 'flute']], timp: false },
        { chord: ['D2', 'F#3', 'A3', 'D4'], arp: ['D4', 'F#4', 'A4', 'D5', 'A4', 'F#4', 'E4', 'F#4'], mel: [['F#5', 0, 3, 'flute'], ['E5', 3, 1, 'flute'], ['D5', 4, 4, 'flute']], timp: false },
        { chord: ['E2', 'E3', 'G3', 'B3'], arp: ['E4', 'G4', 'B4', 'E5', 'B4', 'G4', 'B4', 'E5'], mel: [['B4', 0, 2, 'flute'], ['C5', 2, 2, 'flute'], ['D5', 4, 2, 'flute'], ['E5', 6, 2, 'flute']], timp: false },
        { chord: ['C2', 'G3', 'C4', 'E4'], arp: ['C4', 'E4', 'G4', 'C5', 'D5', 'C5', 'G4', 'E4'], mel: [['E5', 0, 4, 'violin'], ['D5', 4, 4, 'violin']], timp: false },

        // Movement II: Noble Journey & Strings Swell (Bars 5-8: Violin + French Horn Counterpoint)
        { chord: ['G2', 'G3', 'B3', 'D4'], arp: ['G4', 'D5', 'G5', 'B5', 'G5', 'D5', 'B4', 'G4'], mel: [['G5', 0, 3, 'violin'], ['A5', 3, 1, 'violin'], ['B5', 4, 4, 'violin'], ['D4', 0, 4, 'horn']], timp: true },
        { chord: ['B2', 'F#3', 'B3', 'D4'], arp: ['B4', 'D5', 'F#5', 'B5', 'F#5', 'D5', 'B4', 'F#4'], mel: [['A5', 0, 2, 'violin'], ['F#5', 2, 2, 'violin'], ['D5', 4, 4, 'violin']], timp: false },
        { chord: ['C3', 'E3', 'G3', 'C4'], arp: ['C4', 'G4', 'C5', 'E5', 'C5', 'G4', 'E4', 'C4'], mel: [['E5', 0, 2, 'violin'], ['G5', 2, 2, 'violin'], ['F#5', 4, 2, 'violin'], ['E5', 6, 2, 'violin'], ['C4', 0, 4, 'horn']], timp: true },
        { chord: ['D2', 'A3', 'D4', 'F#4'], arp: ['D4', 'A4', 'D5', 'F#5', 'A5', 'F#5', 'D5', 'A4'], mel: [['D5', 0, 6, 'violin'], ['C5', 6, 2, 'flute'], ['A3', 0, 6, 'horn']], timp: false },

        // Movement III: sunlit Brook Intermezzo (Bars 9-12: Lyrical E minor -> Cmaj7 -> D)
        { chord: ['E2', 'G3', 'B3', 'E4'], arp: ['E4', 'B4', 'E5', 'G5', 'B5', 'G5', 'E5', 'B4'], mel: [['B4', 0, 3, 'flute'], ['E5', 3, 1, 'flute'], ['G5', 4, 3, 'flute'], ['F#5', 7, 1, 'flute']], timp: false },
        { chord: ['C2', 'G3', 'B3', 'E4'], arp: ['C4', 'G4', 'B4', 'E5', 'G5', 'E5', 'B4', 'G4'], mel: [['E5', 0, 4, 'violin'], ['B4', 4, 2, 'flute'], ['D5', 6, 2, 'flute']], timp: false },
        { chord: ['A2', 'E3', 'A3', 'C4'], arp: ['A4', 'C5', 'E5', 'A5', 'E5', 'C5', 'A4', 'E4'], mel: [['C5', 0, 3, 'violin'], ['D5', 3, 1, 'violin'], ['E5', 4, 2, 'violin'], ['G5', 6, 2, 'violin']], timp: false },
        { chord: ['D2', 'A3', 'C4', 'F#4'], arp: ['D4', 'A4', 'C5', 'F#5', 'A5', 'F#5', 'D5', 'A4'], mel: [['F#5', 0, 4, 'horn'], ['D5', 4, 2, 'violin'], ['E5', 6, 2, 'violin']], timp: true },

        // Movement IV: Grand Dawn Finale (Bars 13-16: Full Symphony Tutti & Timpani)
        { chord: ['G2', 'B3', 'D4', 'G4'], arp: ['G4', 'B4', 'D5', 'G5', 'B5', 'G5', 'D5', 'B4'], mel: [['G5', 0, 3, 'violin'], ['A5', 3, 1, 'violin'], ['B5', 4, 4, 'violin'], ['G4', 0, 4, 'horn']], timp: true },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'C5', 'G4'], mel: [['C6', 0, 2, 'violin'], ['B5', 2, 2, 'violin'], ['A5', 4, 2, 'violin'], ['G5', 6, 2, 'violin'], ['E4', 0, 4, 'horn']], timp: false },
        { chord: ['D2', 'A3', 'D4', 'F#4'], arp: ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'F#5', 'D5'], mel: [['A5', 0, 4, 'violin'], ['F#5', 4, 2, 'horn'], ['D5', 6, 2, 'horn']], timp: true },
        { chord: ['G2', 'B3', 'D4', 'G4'], arp: ['G4', 'B4', 'D5', 'G5', 'B5', 'G5', 'D5', 'G4'], mel: [['G5', 0, 8, 'violin'], ['G4', 0, 8, 'horn']], timp: true }
      ]
    },

    zone1: {
      label: '🎻 星砂海洋圓舞曲',
      stepMs: 245,
      bars: [
        // Movement I: Turquoise Lagoon Ripples in F Major
        { chord: ['F2', 'A3', 'C4', 'F4'], arp: ['F4', 'A4', 'C5', 'F5', 'A5', 'F5', 'C5', 'A4'], mel: [['C5', 0, 3, 'flute'], ['D5', 3, 1, 'flute'], ['F5', 4, 4, 'flute']], timp: false },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C4', 'E4', 'G4', 'C5', 'E5', 'C5', 'G4', 'E4'], mel: [['E5', 0, 3, 'flute'], ['D5', 3, 1, 'flute'], ['C5', 4, 4, 'flute']], timp: false },
        { chord: ['D2', 'A3', 'D4', 'F4'], arp: ['D4', 'F4', 'A4', 'D5', 'F5', 'D5', 'A4', 'F4'], mel: [['A4', 0, 2, 'violin'], ['Bb4', 2, 2, 'violin'], ['C5', 4, 2, 'violin'], ['D5', 6, 2, 'violin']], timp: false },
        { chord: ['Bb2', 'F3', 'Bb3', 'D4'], arp: ['Bb3', 'D4', 'F4', 'Bb4', 'D5', 'Bb4', 'F4', 'D4'], mel: [['D5', 0, 4, 'violin'], ['C5', 4, 4, 'flute']], timp: false },

        // Movement II: Sailing the Starlight Seas (Horns & Lush Strings)
        { chord: ['F2', 'C4', 'F4', 'A4'], arp: ['F4', 'C5', 'F5', 'A5', 'C6', 'A5', 'F5', 'C5'], mel: [['A5', 0, 3, 'violin'], ['G5', 3, 1, 'violin'], ['F5', 4, 4, 'violin'], ['C4', 0, 4, 'horn']], timp: true },
        { chord: ['G2', 'Bb3', 'D4', 'F4'], arp: ['G4', 'Bb4', 'D5', 'F5', 'D5', 'Bb4', 'G4', 'D4'], mel: [['G5', 0, 2, 'violin'], ['F5', 2, 2, 'violin'], ['D5', 4, 4, 'horn']], timp: false },
        { chord: ['Bb2', 'F3', 'Bb3', 'D4'], arp: ['Bb4', 'D5', 'F5', 'Bb5', 'F5', 'D5', 'Bb4', 'F4'], mel: [['F5', 0, 2, 'violin'], ['G5', 2, 2, 'violin'], ['A5', 4, 2, 'violin'], ['G5', 6, 2, 'violin']], timp: true },
        { chord: ['C2', 'G3', 'Bb3', 'E4'], arp: ['C4', 'G4', 'Bb4', 'E5', 'G5', 'E5', 'C5', 'G4'], mel: [['E5', 0, 6, 'horn'], ['C5', 6, 2, 'flute']], timp: false },

        // Movement III: Deep Sea Crystal Cavern (Dm -> Bbmaj7 -> Gm7 -> A7)
        { chord: ['D2', 'A3', 'D4', 'F4'], arp: ['D4', 'A4', 'E5', 'F5', 'A5', 'F5', 'E5', 'A4'], mel: [['F5', 0, 3, 'flute'], ['E5', 3, 1, 'flute'], ['D5', 4, 4, 'flute']], timp: false },
        { chord: ['Bb2', 'F3', 'A3', 'D4'], arp: ['Bb4', 'D5', 'F5', 'A5', 'F5', 'D5', 'Bb4', 'F4'], mel: [['D5', 0, 3, 'violin'], ['F5', 3, 1, 'violin'], ['A5', 4, 4, 'violin']], timp: false },
        { chord: ['G2', 'D3', 'Bb3', 'F4'], arp: ['G4', 'Bb4', 'D5', 'F5', 'D5', 'Bb4', 'G4', 'D4'], mel: [['G5', 0, 4, 'violin'], ['F5', 4, 2, 'flute'], ['E5', 6, 2, 'flute']], timp: false },
        { chord: ['C3', 'G3', 'Bb3', 'E4'], arp: ['C4', 'G4', 'Bb4', 'E5', 'G5', 'Bb5', 'G5', 'E5'], mel: [['E5', 0, 4, 'horn'], ['G5', 4, 4, 'violin']], timp: true },

        // Movement IV: Harbor Celebration Tutti
        { chord: ['F2', 'A3', 'C4', 'F4'], arp: ['F4', 'A4', 'C5', 'F5', 'A5', 'C6', 'A5', 'F5'], mel: [['A5', 0, 3, 'violin'], ['Bb5', 3, 1, 'violin'], ['C6', 4, 4, 'violin'], ['F4', 0, 4, 'horn']], timp: true },
        { chord: ['Bb2', 'F3', 'Bb3', 'D4'], arp: ['Bb4', 'D5', 'F5', 'Bb5', 'F5', 'D5', 'Bb4', 'F4'], mel: [['Bb5', 0, 2, 'violin'], ['A5', 2, 2, 'violin'], ['G5', 4, 2, 'violin'], ['F5', 6, 2, 'violin']], timp: false },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C4', 'G4', 'C5', 'E5', 'G5', 'C6', 'G5', 'E5'], mel: [['G5', 0, 4, 'horn'], ['E5', 4, 2, 'flute'], ['G5', 6, 2, 'flute']], timp: true },
        { chord: ['F2', 'A3', 'C4', 'F4'], arp: ['F4', 'A4', 'C5', 'F5', 'A5', 'F5', 'C5', 'F4'], mel: [['F5', 0, 8, 'violin'], ['F4', 0, 8, 'horn']], timp: true }
      ]
    },

    zone2: {
      label: '🎺 赤焰皇家進行曲',
      stepMs: 210,
      bars: [
        // Movement I: Clockwork Foundry Gates in D Minor (Horn Fanfare + Timpani)
        { chord: ['D2', 'A3', 'D4', 'F4'], arp: ['D4', 'A4', 'D5', 'F5', 'D5', 'A4', 'F4', 'A4'], mel: [['D4', 0, 3, 'horn'], ['F4', 3, 1, 'horn'], ['A4', 4, 4, 'horn']], timp: true },
        { chord: ['Bb2', 'F3', 'Bb3', 'D4'], arp: ['Bb3', 'F4', 'Bb4', 'D5', 'Bb4', 'F4', 'D4', 'F4'], mel: [['Bb4', 0, 3, 'horn'], ['A4', 3, 1, 'horn'], ['G4', 4, 4, 'horn']], timp: false },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C4', 'G4', 'C5', 'E5', 'C5', 'G4', 'E4', 'G4'], mel: [['E4', 0, 2, 'horn'], ['G4', 2, 2, 'horn'], ['C5', 4, 4, 'violin']], timp: true },
        { chord: ['A2', 'E3', 'A3', 'C#4'], arp: ['A3', 'E4', 'A4', 'C#5', 'E5', 'C#5', 'A4', 'E4'], mel: [['A4', 0, 6, 'horn'], ['G4', 6, 2, 'flute']], timp: false },

        // Movement II: Advancing Steam Titans (Full Brass & Driving Strings)
        { chord: ['D2', 'A3', 'D4', 'F4'], arp: ['D5', 'A4', 'F4', 'D4', 'A4', 'D5', 'F5', 'A5'], mel: [['D5', 0, 2, 'violin'], ['E5', 2, 2, 'violin'], ['F5', 4, 3, 'violin'], ['G5', 7, 1, 'violin'], ['D4', 0, 4, 'horn']], timp: true },
        { chord: ['G2', 'D3', 'G3', 'Bb3'], arp: ['G4', 'Bb4', 'D5', 'G5', 'D5', 'Bb4', 'G4', 'D4'], mel: [['G5', 0, 3, 'violin'], ['F5', 3, 1, 'violin'], ['E5', 4, 2, 'violin'], ['D5', 6, 2, 'violin']], timp: false },
        { chord: ['Bb2', 'F3', 'Bb3', 'D4'], arp: ['Bb4', 'D5', 'F5', 'Bb5', 'F5', 'D5', 'Bb4', 'F4'], mel: [['F5', 0, 2, 'horn'], ['G5', 2, 2, 'violin'], ['A5', 4, 4, 'violin']], timp: true },
        { chord: ['A2', 'E3', 'A3', 'C#4'], arp: ['A4', 'C#5', 'E5', 'A5', 'E5', 'C#5', 'A4', 'E4'], mel: [['E5', 0, 4, 'horn'], ['C#5', 4, 4, 'horn']], timp: true },

        // Movement III: Ember Citadel Bridge (Modulation to F Major nobility)
        { chord: ['F2', 'A3', 'C4', 'F4'], arp: ['F4', 'C5', 'F5', 'A5', 'F5', 'C5', 'A4', 'C5'], mel: [['A5', 0, 4, 'flute'], ['G5', 4, 2, 'flute'], ['F5', 6, 2, 'flute']], timp: false },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C4', 'G4', 'C5', 'E5', 'G5', 'E5', 'C5', 'G4'], mel: [['E5', 0, 3, 'violin'], ['F5', 3, 1, 'violin'], ['G5', 4, 4, 'violin']], timp: false },
        { chord: ['Bb2', 'F3', 'Bb3', 'D4'], arp: ['Bb4', 'D5', 'F5', 'Bb5', 'F5', 'D5', 'Bb4', 'F4'], mel: [['D5', 0, 4, 'violin'], ['F5', 4, 4, 'horn']], timp: false },
        { chord: ['A2', 'E3', 'A3', 'C#4'], arp: ['A4', 'C#5', 'E5', 'A5', 'G5', 'E5', 'C#5', 'A4'], mel: [['E5', 0, 4, 'horn'], ['A5', 4, 4, 'violin']], timp: true },

        // Movement IV: Picardy Third Royal Finale (Dm -> D Major triumph)
        { chord: ['D2', 'A3', 'D4', 'F4'], arp: ['D4', 'A4', 'D5', 'F5', 'A5', 'F5', 'D5', 'A4'], mel: [['F5', 0, 3, 'violin'], ['G5', 3, 1, 'violin'], ['A5', 4, 4, 'violin'], ['D4', 0, 4, 'horn']], timp: true },
        { chord: ['Bb2', 'F3', 'Bb3', 'D4'], arp: ['Bb4', 'D5', 'F5', 'Bb5', 'F5', 'D5', 'Bb4', 'F4'], mel: [['Bb5', 0, 3, 'violin'], ['A5', 3, 1, 'violin'], ['G5', 4, 4, 'violin'], ['F4', 0, 4, 'horn']], timp: false },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'C5', 'G4'], mel: [['G5', 0, 4, 'horn'], ['A5', 4, 4, 'violin']], timp: true },
        { chord: ['D2', 'A3', 'D4', 'F#4'], arp: ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6', 'A5'], mel: [['A5', 0, 8, 'violin'], ['D5', 0, 8, 'horn']], timp: true }
      ]
    },

    zone3: {
      label: '🌌 蒼穹星界交響曲',
      stepMs: 255,
      bars: [
        // Movement I: Astral Nocturne (Lush A minor 9 + Celesta/Harp)
        { chord: ['A2', 'E3', 'A3', 'B3'], arp: ['A4', 'E5', 'B5', 'C6', 'B5', 'E5', 'A4', 'E4'], mel: [['E5', 0, 4, 'flute'], ['B5', 4, 4, 'flute']], timp: false },
        { chord: ['F2', 'C4', 'E4', 'A4'], arp: ['F4', 'C5', 'E5', 'A5', 'C6', 'A5', 'E5', 'C5'], mel: [['A5', 0, 3, 'violin'], ['G5', 3, 1, 'violin'], ['E5', 4, 4, 'violin']], timp: false },
        { chord: ['G2', 'D4', 'G4', 'B4'], arp: ['G4', 'D5', 'G5', 'B5', 'D6', 'B5', 'G5', 'D5'], mel: [['D5', 0, 2, 'flute'], ['E5', 2, 2, 'flute'], ['G5', 4, 4, 'violin']], timp: false },
        { chord: ['E2', 'B3', 'E4', 'G4'], arp: ['E4', 'B4', 'E5', 'G5', 'B5', 'G5', 'E5', 'B4'], mel: [['E5', 0, 8, 'violin']], timp: false },

        // Movement II: Celestial Ascension in C Major
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'C5', 'G4'], mel: [['C5', 0, 3, 'horn'], ['E5', 3, 1, 'horn'], ['G5', 4, 4, 'violin']], timp: true },
        { chord: ['G2', 'D4', 'G4', 'B4'], arp: ['G4', 'D5', 'G5', 'B5', 'G5', 'D5', 'B4', 'G4'], mel: [['B5', 0, 3, 'violin'], ['A5', 3, 1, 'violin'], ['G5', 4, 4, 'violin']], timp: false },
        { chord: ['A2', 'E3', 'A3', 'C4'], arp: ['A4', 'C5', 'E5', 'A5', 'C6', 'A5', 'E5', 'C5'], mel: [['A5', 0, 2, 'violin'], ['G5', 2, 2, 'violin'], ['F5', 4, 2, 'violin'], ['E5', 6, 2, 'violin'], ['C4', 0, 4, 'horn']], timp: true },
        { chord: ['E2', 'B3', 'E4', 'G#4'], arp: ['E4', 'B4', 'E5', 'G#5', 'B5', 'G#5', 'E5', 'B4'], mel: [['E5', 0, 6, 'horn'], ['B4', 6, 2, 'flute']], timp: false },

        // Movement III: Starlight Sanctuary Adagio (Fmaj7 - Dm9 - Em7 - Am)
        { chord: ['F2', 'C4', 'E4', 'A4'], arp: ['F4', 'A4', 'C5', 'E5', 'A5', 'E5', 'C5', 'A4'], mel: [['C5', 0, 4, 'violin'], ['A5', 4, 4, 'violin']], timp: false },
        { chord: ['D2', 'A3', 'E4', 'F4'], arp: ['D4', 'A4', 'E5', 'F5', 'A5', 'F5', 'E5', 'A4'], mel: [['F5', 0, 3, 'flute'], ['E5', 3, 1, 'flute'], ['D5', 4, 4, 'flute']], timp: false },
        { chord: ['G2', 'D4', 'F4', 'B4'], arp: ['G4', 'D5', 'G5', 'B5', 'D6', 'B5', 'G5', 'D5'], mel: [['D5', 0, 2, 'violin'], ['G5', 2, 2, 'violin'], ['B5', 4, 4, 'violin']], timp: false },
        { chord: ['E2', 'B3', 'E4', 'G#4'], arp: ['E4', 'B4', 'E5', 'G#5', 'B5', 'E6', 'B5', 'G#5'], mel: [['G#5', 0, 4, 'horn'], ['B5', 4, 4, 'violin']], timp: true },

        // Movement IV: Grand Astral Finale
        { chord: ['A2', 'E3', 'A3', 'C4'], arp: ['A4', 'C5', 'E5', 'A5', 'C6', 'A5', 'E5', 'C5'], mel: [['C6', 0, 3, 'violin'], ['B5', 3, 1, 'violin'], ['A5', 4, 4, 'violin'], ['A4', 0, 4, 'horn']], timp: true },
        { chord: ['F2', 'C4', 'F4', 'A4'], arp: ['F4', 'A4', 'C5', 'F5', 'A5', 'F5', 'C5', 'A4'], mel: [['A5', 0, 2, 'violin'], ['B5', 2, 2, 'violin'], ['C6', 4, 4, 'violin']], timp: false },
        { chord: ['G2', 'D4', 'G4', 'B4'], arp: ['G4', 'B4', 'D5', 'G5', 'B5', 'D6', 'B5', 'G5'], mel: [['B5', 0, 4, 'horn'], ['G5', 4, 2, 'violin'], ['B5', 6, 2, 'violin']], timp: true },
        { chord: ['A2', 'E3', 'A3', 'C#4'], arp: ['A4', 'C#5', 'E5', 'A5', 'C#6', 'E6', 'A5', 'E5'], mel: [['A5', 0, 8, 'violin'], ['E4', 0, 8, 'horn']], timp: true }
      ]
    },

    arena: {
      label: '🎼 勇者試煉交響序曲',
      stepMs: 215,
      bars: [
        // Movement I: Heroic Preparation in E Minor / G Major
        { chord: ['E2', 'B3', 'E4', 'G4'], arp: ['E4', 'B4', 'E5', 'G5', 'B5', 'G5', 'E5', 'B4'], mel: [['E5', 0, 3, 'violin'], ['F#5', 3, 1, 'violin'], ['G5', 4, 4, 'violin']], timp: true },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C4', 'G4', 'C5', 'E5', 'G5', 'E5', 'C5', 'G4'], mel: [['G5', 0, 3, 'violin'], ['F#5', 3, 1, 'violin'], ['E5', 4, 4, 'violin'], ['C4', 0, 4, 'horn']], timp: false },
        { chord: ['D2', 'A3', 'D4', 'F#4'], arp: ['D4', 'A4', 'D5', 'F#5', 'A5', 'F#5', 'D5', 'A4'], mel: [['F#5', 0, 2, 'horn'], ['G5', 2, 2, 'horn'], ['A5', 4, 4, 'violin']], timp: true },
        { chord: ['B2', 'F#3', 'B3', 'D#4'], arp: ['B4', 'D#5', 'F#5', 'B5', 'F#5', 'D#5', 'B4', 'F#4'], mel: [['F#5', 0, 6, 'horn'], ['B4', 6, 2, 'flute']], timp: false },

        // Movement II: Courageous Dialogue
        { chord: ['E2', 'G3', 'B3', 'E4'], arp: ['E4', 'G4', 'B4', 'E5', 'G5', 'E5', 'B4', 'G4'], mel: [['B4', 0, 2, 'flute'], ['E5', 2, 2, 'flute'], ['G5', 4, 2, 'flute'], ['B5', 6, 2, 'violin']], timp: true },
        { chord: ['A2', 'E3', 'A3', 'C4'], arp: ['A4', 'C5', 'E5', 'A5', 'E5', 'C5', 'A4', 'E4'], mel: [['A5', 0, 4, 'violin'], ['E5', 4, 4, 'horn']], timp: false },
        { chord: ['C3', 'E3', 'G3', 'C4'], arp: ['C4', 'G4', 'C5', 'E5', 'G5', 'E5', 'C5', 'G4'], mel: [['G5', 0, 2, 'violin'], ['F#5', 2, 2, 'violin'], ['E5', 4, 4, 'violin']], timp: true },
        { chord: ['D2', 'A3', 'D4', 'F#4'], arp: ['D4', 'F#4', 'A4', 'D5', 'F#5', 'D5', 'A4', 'F#4'], mel: [['D5', 0, 8, 'horn']], timp: false },

        // Movement III: Reflective Strategy Bridge in G Major
        { chord: ['G2', 'B3', 'D4', 'G4'], arp: ['G4', 'B4', 'D5', 'G5', 'D5', 'B4', 'G4', 'D4'], mel: [['D5', 0, 3, 'flute'], ['E5', 3, 1, 'flute'], ['G5', 4, 4, 'flute']], timp: false },
        { chord: ['D2', 'F#3', 'A3', 'D4'], arp: ['D4', 'F#4', 'A4', 'D5', 'A4', 'F#4', 'D4', 'A3'], mel: [['F#5', 0, 4, 'violin'], ['D5', 4, 4, 'flute']], timp: false },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C4', 'E4', 'G4', 'C5', 'E5', 'C5', 'G4', 'E4'], mel: [['E5', 0, 2, 'violin'], ['G5', 2, 2, 'violin'], ['A5', 4, 4, 'violin']], timp: false },
        { chord: ['B2', 'F#3', 'B3', 'D#4'], arp: ['B4', 'D#5', 'F#5', 'B5', 'F#5', 'D#5', 'B4', 'F#4'], mel: [['B5', 0, 4, 'horn'], ['F#5', 4, 4, 'horn']], timp: true },

        // Movement IV: Glorious Breakthrough Finale
        { chord: ['G2', 'B3', 'D4', 'G4'], arp: ['G4', 'B4', 'D5', 'G5', 'B5', 'G5', 'D5', 'B4'], mel: [['G5', 0, 2, 'violin'], ['A5', 2, 2, 'violin'], ['B5', 4, 4, 'violin'], ['G4', 0, 4, 'horn']], timp: true },
        { chord: ['C3', 'G3', 'C4', 'E4'], arp: ['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'C5', 'G4'], mel: [['C6', 0, 3, 'violin'], ['B5', 3, 1, 'violin'], ['A5', 4, 4, 'violin']], timp: false },
        { chord: ['D2', 'A3', 'D4', 'F#4'], arp: ['D4', 'A4', 'D5', 'F#5', 'A5', 'F#5', 'D5', 'A4'], mel: [['A5', 0, 4, 'horn'], ['B5', 4, 4, 'violin']], timp: true },
        { chord: ['G2', 'B3', 'D4', 'G4'], arp: ['G4', 'B4', 'D5', 'G5', 'B5', 'D6', 'G5', 'B4'], mel: [['G5', 0, 8, 'violin'], ['G4', 0, 8, 'horn']], timp: true }
      ]
    }
  };

  const state = {
    ctx: null,
    masterGain: null,
    compressor: null,
    dryBus: null,
    wetBus: null,
    reverbNode: null,
    waves: null,
    noiseBuffer: null,
    shimmerNoiseBuffer: null,
    bgmEnabled: true,
    sfxEnabled: true,
    bgmPlaying: false,
    currentTheme: 'zone0',
    stepIndex: 0,
    bgmTimer: null
  };

  function createConcertHallReverb(ctx) {
    const length = Math.floor(ctx.sampleRate * 2.3);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / ctx.sampleRate;
        const env = Math.pow(1 - i / length, 2.5);
        // Subtle early hall reflections at ~18ms & ~42ms + warm stereo diffusion tail
        const early = (i === Math.floor(ctx.sampleRate * (0.018 + ch * 0.006)) || i === Math.floor(ctx.sampleRate * (0.041 + ch * 0.008))) ? 0.35 : 0;
        const tail = (Math.random() * 2 - 1) * env * (t < 0.05 ? 0.4 : 1.0);
        data[i] = early + tail * 0.45;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  function createOrchestralWaves(ctx) {
    // Rich warm bowed string spectrum (gentle 1/n^1.35 harmonic rolloff)
    const strReal = new Float32Array(13);
    const strImag = new Float32Array(13);
    for (let n = 1; n <= 12; n++) {
      strImag[n] = (1 / Math.pow(n, 1.35)) * (n % 2 === 0 ? 0.85 : 1.0);
    }

    // French Horn mellow brass harmonics (strong 1-3, soft tail)
    const hornWeights = [0, 1.0, 0.72, 0.44, 0.22, 0.10, 0.04, 0.02];
    const hornReal = new Float32Array(hornWeights.length);
    const hornImag = new Float32Array(hornWeights);

    // Expressive woodwind / orchestral flute harmonics
    const windWeights = [0, 1.0, 0.28, 0.48, 0.14, 0.18, 0.06];
    const windReal = new Float32Array(windWeights.length);
    const windImag = new Float32Array(windWeights);

    return {
      strings: ctx.createPeriodicWave(strReal, strImag, { disableNormalization: false }),
      horn: ctx.createPeriodicWave(hornReal, hornImag, { disableNormalization: false }),
      flute: ctx.createPeriodicWave(windReal, windImag, { disableNormalization: false })
    };
  }

  function initMasterBus(ctx) {
    if (state.masterGain) return;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, ctx.currentTime);
    comp.knee.setValueAtTime(18, ctx.currentTime);
    comp.ratio.setValueAtTime(4, ctx.currentTime);
    comp.attack.setValueAtTime(0.015, ctx.currentTime);
    comp.release.setValueAtTime(0.24, ctx.currentTime);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.76, ctx.currentTime);

    const dryBus = ctx.createGain();
    dryBus.gain.setValueAtTime(0.66, ctx.currentTime);

    const wetBus = ctx.createGain();
    wetBus.gain.setValueAtTime(0.42, ctx.currentTime);

    const revFilter = ctx.createBiquadFilter();
    revFilter.type = 'lowpass';
    revFilter.frequency.setValueAtTime(3400, ctx.currentTime);

    const reverb = createConcertHallReverb(ctx);

    dryBus.connect(comp);
    wetBus.connect(reverb);
    reverb.connect(revFilter);
    revFilter.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);

    // Pre-build short mallet noise buffer & 1.4s cymbal shimmer noise buffer
    const nbLen = Math.floor(ctx.sampleRate * 0.08);
    const nb = ctx.createBuffer(1, nbLen, ctx.sampleRate);
    const nbData = nb.getChannelData(0);
    for (let i = 0; i < nbLen; i++) {
      nbData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / nbLen, 2.2);
    }

    const shLen = Math.floor(ctx.sampleRate * 1.4);
    const sh = ctx.createBuffer(2, shLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const shData = sh.getChannelData(ch);
      for (let i = 0; i < shLen; i++) {
        shData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / shLen, 2.1);
      }
    }

    state.compressor = comp;
    state.masterGain = master;
    state.dryBus = dryBus;
    state.wetBus = wetBus;
    state.reverbNode = reverb;
    state.noiseBuffer = nb;
    state.shimmerNoiseBuffer = sh;
    state.waves = createOrchestralWaves(ctx);
  }

  function ensureContext() {
    if (!state.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      state.ctx = new AudioCtx();
    }
    if (state.ctx.state === 'suspended') {
      state.ctx.resume().catch(() => {});
    }
    initMasterBus(state.ctx);
    return state.ctx;
  }

  function routeVoice(node, dryLevel = 0.65, wetLevel = 0.75) {
    const ctx = state.ctx;
    if (!ctx || !state.dryBus || !state.wetBus) return;
    const d = ctx.createGain();
    d.gain.value = dryLevel;
    const w = ctx.createGain();
    w.gain.value = wetLevel;
    node.connect(d);
    node.connect(w);
    d.connect(state.dryBus);
    w.connect(state.wetBus);
  }

  // ===== 5 ORCHESTRAL INSTRUMENT VOICES =====

  // 1. Lush Bowed Strings Ensemble Pad (chorus detune + slow attack + reverb wash)
  function playStringsChord(freqs, duration, volume = 0.05, delay = 0) {
    const ctx = ensureContext();
    if (!ctx || !freqs.length || !state.waves) return;
    const now = ctx.currentTime + delay;
    const perNoteVol = volume / Math.max(1, freqs.length * 1.4);

    freqs.forEach(freq => {
      if (!freq) return;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(750, now);
      filter.frequency.linearRampToValueAtTime(1950, now + Math.min(0.45, duration * 0.45));
      filter.frequency.exponentialRampToValueAtTime(920, now + duration);

      const tAtk = Math.min(0.32, duration * 0.32);
      const tHold = Math.max(tAtk + 0.04, duration - 0.35);
      const tEnd = Math.max(tHold + 0.06, duration + 0.25);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(perNoteVol, now + tAtk);
      env.gain.setValueAtTime(perNoteVol * 0.88, now + tHold);
      env.gain.exponentialRampToValueAtTime(0.0001, now + tEnd);

      [-7, 7].forEach(cents => {
        const osc = ctx.createOscillator();
        osc.setPeriodicWave(state.waves.strings);
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(cents, now);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + duration + 0.32);
      });

      filter.connect(env);
      routeVoice(env, 0.45, 0.92);
    });
  }

  // 2 & 3. Expressive Solo Violin, French Horn, or Woodwind Flute with Vibrato
  function playSoloVoice(freq, duration, volume = 0.075, instrument = 'violin', delay = 0) {
    const ctx = ensureContext();
    if (!ctx || !freq || !state.waves) return;
    const now = ctx.currentTime + delay;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const env = ctx.createGain();

    let attack = 0.08;
    let peakFilter = 2600;
    let wave = state.waves.strings;
    let detunes = [0];

    if (instrument === 'horn') {
      wave = state.waves.horn;
      attack = 0.11;
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(1900, now + Math.min(0.22, duration * 0.4));
      filter.frequency.exponentialRampToValueAtTime(980, now + duration + 0.15);
      detunes = [-3, 3];
    } else if (instrument === 'flute') {
      wave = state.waves.flute;
      attack = 0.07;
      peakFilter = 3100;
      filter.frequency.setValueAtTime(peakFilter, now);
      detunes = [0];
    } else {
      // solo / section violin
      wave = state.waves.strings;
      attack = 0.095;
      filter.frequency.setValueAtTime(1250, now);
      filter.frequency.linearRampToValueAtTime(3200, now + Math.min(0.28, duration * 0.5));
      filter.frequency.exponentialRampToValueAtTime(1750, now + duration + 0.15);
      detunes = [-4, 4];
    }

    // Gentle expressive vibrato starting after bow/breath catches
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(instrument === 'flute' ? 5.5 : 5.0, now);
    lfoGain.gain.setValueAtTime(0, now);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.0055, now + Math.min(0.26, duration * 0.45));
    lfo.connect(lfoGain);
    lfo.start(now);
    lfo.stop(now + duration + 0.35);

    const noteGainPeak = volume / detunes.length;
    const tAtk = Math.min(attack, duration * 0.35);
    const tHold = Math.max(tAtk + 0.02, duration * 0.72);
    const tEnd = Math.max(tHold + 0.04, duration + 0.24);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(noteGainPeak, now + tAtk);
    env.gain.setValueAtTime(noteGainPeak * 0.85, now + tHold);
    env.gain.exponentialRampToValueAtTime(0.0001, now + tEnd);

    detunes.forEach(c => {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(c, now);
      lfoGain.connect(osc.frequency);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.3);
    });

    filter.connect(env);
    routeVoice(env, 0.62, 0.88);
  }

  // 4. Orchestral Harp / Celesta Pluck
  function playHarpNote(freq, delay = 0, duration = 1.45, volume = 0.042) {
    const ctx = ensureContext();
    if (!ctx || !freq) return;
    const now = ctx.currentTime + delay;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.26, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3600, now);
    filter.frequency.exponentialRampToValueAtTime(950, now + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(env);
    routeVoice(env, 0.55, 0.95);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  // 5. Contrabass Sustain & Concert Timpani
  function playContrabass(freq, duration, volume = 0.068) {
    const ctx = ensureContext();
    if (!ctx || !freq || !state.waves) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.setPeriodicWave(state.waves.strings);
    osc.frequency.setValueAtTime(freq, now);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, now);

    const subMix = ctx.createGain();
    subMix.gain.value = 0.65;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(460, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.11);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.2);

    osc.connect(filter);
    sub.connect(subMix);
    subMix.connect(filter);
    filter.connect(env);
    routeVoice(env, 0.78, 0.35);

    osc.start(now);
    sub.start(now);
    osc.stop(now + duration + 0.25);
    sub.stop(now + duration + 0.25);
  }

  function playTimpani(freq, volume = 0.095, delay = 0) {
    const ctx = ensureContext();
    if (!ctx || !freq || !state.noiseBuffer) return;
    const now = ctx.currentTime + delay;

    // Pitched kettle drum body
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(freq * 1.07, now);
    body.frequency.exponentialRampToValueAtTime(freq, now + 0.14);

    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.0001, now);
    bodyEnv.gain.linearRampToValueAtTime(volume, now + 0.012);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    body.connect(bodyEnv);
    routeVoice(bodyEnv, 0.72, 0.65);
    body.start(now);
    body.stop(now + 0.78);

    // Felt mallet transient
    const hit = ctx.createBufferSource();
    hit.buffer = state.noiseBuffer;
    const hitFilter = ctx.createBiquadFilter();
    hitFilter.type = 'lowpass';
    hitFilter.frequency.setValueAtTime(340, now);
    const hitGain = ctx.createGain();
    hitGain.gain.setValueAtTime(volume * 0.55, now);
    hitGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    hit.connect(hitFilter);
    hitFilter.connect(hitGain);
    routeVoice(hitGain, 0.7, 0.45);
    hit.start(now);
  }

  // ===== ORCHESTRAL PERCUSSION & RPG FOLEY SFX SYNTHESIZERS =====
  function playPizzicato(freq, delay = 0, volume = 0.075, endFreq = null) {
    const ctx = ensureContext();
    if (!ctx || !freq) return;
    const now = ctx.currentTime + delay;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);
    if (endFreq && endFreq > 0) {
      osc1.frequency.exponentialRampToValueAtTime(endFreq, now + 0.16);
      osc2.frequency.exponentialRampToValueAtTime(endFreq * 2, now + 0.16);
    }

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.32, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.22);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc1.connect(filter);
    osc2.connect(overGain);
    overGain.connect(filter);
    filter.connect(env);
    routeVoice(env, 0.75, 0.65);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.28);
    osc2.stop(now + 0.28);
  }

  function playMarimbaSnap(freq, delay = 0, volume = 0.08) {
    const ctx = ensureContext();
    if (!ctx || !freq) return;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    osc.type = 'sine';
    harmonic.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    harmonic.frequency.setValueAtTime(freq * 3.98, now);

    const harmEnv = ctx.createGain();
    harmEnv.gain.setValueAtTime(volume * 0.35, now);
    harmEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.0001, now);
    bodyEnv.gain.linearRampToValueAtTime(volume, now + 0.005);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(bodyEnv);
    harmonic.connect(harmEnv);
    harmEnv.connect(bodyEnv);
    routeVoice(bodyEnv, 0.8, 0.45);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 0.22);
    harmonic.stop(now + 0.09);

    if (state.noiseBuffer) {
      const knock = ctx.createBufferSource();
      knock.buffer = state.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.Q.setValueAtTime(3.2, now);
      const kEnv = ctx.createGain();
      kEnv.gain.setValueAtTime(volume * 0.45, now);
      kEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      knock.connect(bp);
      bp.connect(kEnv);
      routeVoice(kEnv, 0.7, 0.35);
      knock.start(now);
    }
  }

  function playTubularBell(freq, delay = 0, duration = 2.0, volume = 0.048) {
    const ctx = ensureContext();
    if (!ctx || !freq) return;
    const now = ctx.currentTime + delay;
    const ratios = [1.0, 2.0, 2.92, 4.16];
    const weights = [1.0, 0.48, 0.24, 0.14];

    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * r, now);
      const env = ctx.createGain();
      const d = duration / (1 + idx * 0.45);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(volume * weights[idx], now + 0.009);
      env.gain.exponentialRampToValueAtTime(0.0001, now + d);
      osc.connect(env);
      routeVoice(env, 0.45, 0.95);
      osc.start(now);
      osc.stop(now + d + 0.05);
    });
  }

  function playCymbalShimmer(delay = 0, duration = 1.25, volume = 0.045) {
    const ctx = ensureContext();
    if (!ctx || !state.shimmerNoiseBuffer) return;
    const now = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = state.shimmerNoiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4800, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + Math.min(0.12, duration * 0.15));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(hp);
    hp.connect(env);
    routeVoice(env, 0.38, 0.92);
    src.start(now);
    src.stop(now + duration + 0.05);
  }

  // ==================== SYMPHONIC SEQUENCER ENGINE ====================
  function tickSymphony() {
    if (!state.bgmEnabled || !state.bgmPlaying) return;
    const sym = SYMPHONIES[state.currentTheme] || SYMPHONIES.zone0;
    const totalSteps = sym.bars.length * 8;
    const step = state.stepIndex % totalSteps;
    const barIdx = Math.floor(step / 8);
    const subIdx = step % 8;
    const bar = sym.bars[barIdx];
    const stepSec = sym.stepMs / 1000;
    const movement = Math.floor(barIdx / 4); // 0..3

    // Downbeat of each bar: Contrabass, Strings Ensemble Pad & Optional Timpani
    if (subIdx === 0 && bar) {
      const barDurSec = stepSec * 7.85;
      const chordFreqs = bar.chord.slice(1).map(N).filter(Boolean);
      const padVol = movement === 3 ? 0.068 : movement === 1 ? 0.056 : 0.044;
      playStringsChord(chordFreqs, barDurSec, padVol);

      const bassFreq = N(bar.chord[0]);
      if (bassFreq) {
        playContrabass(bassFreq, barDurSec * 0.92, movement >= 1 ? 0.072 : 0.05);
        if (bar.timp && movement >= 1) {
          playTimpani(bassFreq, movement === 3 ? 0.11 : 0.082);
        }
      }
    } else if (subIdx === 4 && bar && bar.timp && movement === 3) {
      // Grand Finale bar-mid soft timpani swell
      const bassFreq = N(bar.chord[0]);
      if (bassFreq) playTimpani(bassFreq * 1.5, 0.055);
    }

    // Orchestral Harp / Celesta arpeggio pulse
    if (bar && bar.arp && bar.arp[subIdx]) {
      const arpFreq = N(bar.arp[subIdx]);
      if (arpFreq) {
        const arpVol = movement === 2 ? 0.046 : 0.036;
        playHarpNote(arpFreq, 0, stepSec * 5.2, arpVol);
      }
    }

    // Legato Symphonic Melody & Counter-Melody Voices
    if (bar && bar.mel) {
      for (const evt of bar.mel) {
        if (evt[1] === subIdx) {
          const melFreq = N(evt[0]);
          const durSec = Math.max(0.25, (evt[2] || 2) * stepSec * 0.96);
          const inst = evt[3] || 'violin';
          const vol = inst === 'horn' ? 0.068 : inst === 'flute' ? 0.064 : 0.074;
          playSoloVoice(melFreq, durSec, vol, inst);

          // Grand Finale (Movement IV): Violin adds subtle octave brilliance
          if (movement === 3 && inst === 'violin' && melFreq < 750) {
            playSoloVoice(melFreq * 2, durSec, 0.024, 'flute');
          }
        }
      }
    }

    state.stepIndex = (step + 1) % totalSteps;
    state.bgmTimer = setTimeout(tickSymphony, sym.stepMs);
  }

  function startBgmLoop() {
    if (!state.bgmEnabled || state.bgmPlaying) return;
    const ctx = ensureContext();
    if (!ctx) return;
    state.bgmPlaying = true;
    tickSymphony();
    updateAudioUi();
  }

  function stopBgmLoop() {
    state.bgmPlaying = false;
    clearTimeout(state.bgmTimer);
    state.bgmTimer = null;
    updateAudioUi();
  }

  function updateAudioUi() {
    const bgmBtn = document.getElementById('btn-bgm-toggle');
    const sfxBtn = document.getElementById('btn-sfx-toggle');
    const trackLbl = document.getElementById('bgm-track-label');
    const eqBars = document.getElementById('bgm-eq-bars');
    const sym = SYMPHONIES[state.currentTheme] || SYMPHONIES.zone0;

    if (trackLbl) {
      trackLbl.textContent = state.bgmEnabled ? sym.label : '🔇 配樂已靜音';
    }
    if (bgmBtn) {
      bgmBtn.classList.toggle('active', state.bgmEnabled);
      bgmBtn.classList.toggle('muted', !state.bgmEnabled);
    }
    if (eqBars) {
      eqBars.classList.toggle('paused', !state.bgmEnabled || !state.bgmPlaying);
    }
    if (sfxBtn) {
      sfxBtn.classList.toggle('active', state.sfxEnabled);
      sfxBtn.classList.toggle('muted', !state.sfxEnabled);
      sfxBtn.textContent = state.sfxEnabled ? '🔊 音效' : '🔇 靜音';
    }
  }

  function bindAutoStart() {
    const unlock = () => {
      ensureContext();
      if (state.bgmEnabled && !state.bgmPlaying) {
        startBgmLoop();
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  bindAutoStart();

  window.ScratchAudio = {
    toggleBgm() {
      state.bgmEnabled = !state.bgmEnabled;
      if (state.bgmEnabled) {
        startBgmLoop();
        if (state.sfxEnabled) playHarpNote(N('G5'), 0, 0.9, 0.06);
      } else {
        stopBgmLoop();
      }
      updateAudioUi();
    },

    toggleSfx() {
      state.sfxEnabled = !state.sfxEnabled;
      if (state.sfxEnabled) {
        playHarpNote(N('D5'), 0, 0.7, 0.06);
      }
      updateAudioUi();
    },

    setZoneBgm(themeKey) {
      const nextKey = typeof themeKey === 'number' ? `zone${Math.max(0, Math.min(3, themeKey))}` : String(themeKey || 'zone0');
      if (!SYMPHONIES[nextKey] || state.currentTheme === nextKey) {
        updateAudioUi();
        return;
      }
      state.currentTheme = nextKey;
      state.stepIndex = 0;
      if (state.bgmPlaying) {
        clearTimeout(state.bgmTimer);
        tickSymphony();
      }
      updateAudioUi();
    },

    playStep(idx = 0) {
      if (!state.sfxEnabled) return;
      const scale = ['G4', 'A4', 'B4', 'D5', 'E5', 'G5', 'A5', 'B5'];
      const n = scale[Math.abs(idx) % scale.length];
      const f = N(n);
      playPizzicato(f, 0, 0.068);
      playMarimbaSnap(f * 0.5, 0.012, 0.042);
      if (idx % 2 === 1) {
        playHarpNote(f * 2, 0.03, 0.38, 0.028);
      }
    },

    playZoneSwitch(zoneIdx = 0) {
      if (!state.sfxEnabled) return;
      if (zoneIdx === 0) {
        // 🌿 Forest: Flute grace trill + emerald Harp glissando
        playSoloVoice(N('B4'), 0.25, 0.055, 'flute', 0);
        playSoloVoice(N('D5'), 0.5, 0.06, 'flute', 0.08);
        ['G4', 'B4', 'D5', 'G5', 'B5'].forEach((n, i) => playHarpNote(N(n), i * 0.045, 1.4, 0.055));
      } else if (zoneIdx === 1) {
        // 💎 Archipelago: Celesta ocean cascade + warm Marimba swell
        ['F4', 'A4', 'C5', 'F5', 'A5'].forEach((n, i) => playMarimbaSnap(N(n), i * 0.045, 0.055));
        playTubularBell(N('F5'), 0.1, 1.8, 0.042);
        playStringsChord([N('F4'), N('A4'), N('C5')], 1.1, 0.045, 0.02);
      } else if (zoneIdx === 2) {
        // ⚙️ Citadel: Royal French Horn fifths + Timpani strike
        playTimpani(N('D2'), 0.095, 0);
        playCymbalShimmer(0.02, 0.9, 0.032);
        ['D4', 'A4', 'D5'].forEach((n, i) => playSoloVoice(N(n), 0.75, 0.062, 'horn', i * 0.05));
      } else {
        // 🌌 Sanctuary: Astral Tubular Bell + Ethereal Strings swell
        playTubularBell(N('A5'), 0, 2.3, 0.05);
        playTubularBell(N('E5'), 0.09, 2.0, 0.04);
        playStringsChord([N('A3'), N('E4'), N('B4'), N('C5')], 1.4, 0.052, 0.02);
        ['A4', 'E5', 'B5', 'C6'].forEach((n, i) => playHarpNote(N(n), 0.06 + i * 0.055, 1.5, 0.045));
      }
    },

    playEnterStage() {
      if (!state.sfxEnabled) return;
      playTimpani(N('G2'), 0.09, 0);
      playCymbalShimmer(0.02, 1.0, 0.038);
      playStringsChord([N('G3'), N('D4'), N('B4')], 1.05, 0.052, 0);
      playSoloVoice(N('D4'), 0.65, 0.065, 'horn', 0.04);
      playSoloVoice(N('G4'), 0.75, 0.068, 'horn', 0.10);
      ['G4', 'B4', 'D5', 'G5', 'B5'].forEach((n, i) => playHarpNote(N(n), i * 0.045, 1.3, 0.055));
    },

    playBlockSnap() {
      if (!state.sfxEnabled) return;
      // Tactile 2-stage wood/marimba block lock click
      playMarimbaSnap(N('C5'), 0, 0.065);
      playMarimbaSnap(N('G5'), 0.032, 0.058);
    },

    playSummonSkill(tier = 1) {
      if (!state.sfxEnabled) return;
      if (tier === 1) {
        // 🗡️ 小打一下: nimble wind-blade swish + pizzicato strike
        playSoloVoice(N('D5'), 0.22, 0.055, 'flute', 0);
        playPizzicato(N('G5'), 0.05, 0.075);
        playMarimbaSnap(N('B5'), 0.09, 0.06);
      } else if (tier === 2) {
        // ⚔️ 普通攻擊: steel bell + noble horn fifth + crisp timpani
        playTimpani(N('D2'), 0.085, 0);
        playMarimbaSnap(N('A4'), 0.02, 0.065);
        playTubularBell(N('D5'), 0.05, 1.4, 0.045);
        ['D4', 'A4'].forEach((n, i) => playSoloVoice(N(n), 0.55, 0.06, 'horn', 0.04 + i * 0.04));
      } else {
        // ☄️ 大絕招: grand arcane shimmer + tubular bell + full symphony swell
        playTimpani(N('A2'), 0.11, 0);
        playCymbalShimmer(0.02, 1.35, 0.055);
        playTubularBell(N('E5'), 0.04, 2.1, 0.055);
        playStringsChord([N('A3'), N('E4'), N('A4'), N('C#5')], 1.25, 0.058, 0.02);
        ['A4', 'C#5', 'E5', 'A5', 'C#6'].forEach((n, i) => playHarpNote(N(n), 0.05 + i * 0.045, 1.5, 0.052));
      }
    },

    playDialogueAdvance(charKey = 'hero') {
      if (!state.sfxEnabled) return;
      if (charKey === 'hero') {
        playPizzicato(N('E5'), 0, 0.048, N('G5'));
      } else if (String(charKey).includes('Beginner')) {
        playHarpNote(N('B5'), 0, 0.45, 0.04);
      } else if (String(charKey).includes('Basic') || String(charKey).includes('Intermediate')) {
        playMarimbaSnap(N('D5'), 0, 0.052);
      } else if (String(charKey).includes('Advanced')) {
        playTubularBell(N('A5'), 0, 0.75, 0.026);
      } else if (String(charKey).includes('guardian_boss')) {
        playTimpani(N('D2'), 0.065, 0);
      } else {
        playMarimbaSnap(N('G4'), 0, 0.048);
      }
    },

    playAchievementUnlock(rarity = 'Common') {
      if (!state.sfxEnabled) return;
      if (rarity === 'Legendary' || rarity === 'Epic') {
        playCymbalShimmer(0.02, 1.4, 0.048);
        playTubularBell(N('G5'), 0, 2.2, 0.055);
        playTubularBell(N('D6'), 0.11, 2.2, 0.05);
        ['G4', 'B4', 'D5', 'G5', 'B5'].forEach((n, i) => playHarpNote(N(n), 0.05 + i * 0.05, 1.5, 0.05));
        if (rarity === 'Legendary') {
          playSoloVoice(N('G4'), 0.8, 0.065, 'horn', 0.06);
        }
      } else {
        playTubularBell(N('E5'), 0, 1.4, 0.042);
        playHarpNote(N('B5'), 0.08, 1.1, 0.05);
      }
    },

    playMonsterPoke(type = 'slime') {
      if (!state.sfxEnabled) return;
      if (type === 'slime') {
        // Liquid spring bubble pop + joyful pizzicato hop
        playPizzicato(N('C5'), 0, 0.075, N('A5'));
        playHarpNote(N('E5'), 0.05, 0.65, 0.055);
        playMarimbaSnap(N('G5'), 0.09, 0.048);
      } else if (type === 'mushroom') {
        // Forest flute trill + marimba bounce
        playMarimbaSnap(N('G4'), 0, 0.07);
        playSoloVoice(N('B4'), 0.22, 0.055, 'flute', 0.02);
        playSoloVoice(N('E5'), 0.28, 0.062, 'flute', 0.10);
      } else if (type === 'crab') {
        // Double castanet/woodblock pincer clack + crystal chime
        playMarimbaSnap(N('A5'), 0, 0.07);
        playMarimbaSnap(N('E6'), 0.065, 0.068);
        playTubularBell(N('C6'), 0.09, 1.0, 0.032);
      } else if (type === 'clockwork') {
        // Brass ratchet ticks + anvil bell resonance
        [0, 0.045, 0.09].forEach((d, i) => playMarimbaSnap(N(['D5', 'F#5', 'A5'][i]), d, 0.055));
        playTubularBell(N('D5'), 0.12, 1.4, 0.042);
        playSoloVoice(N('D4'), 0.45, 0.06, 'horn', 0.11);
      } else if (type === 'wyrm') {
        // Dragon Timpani thunder + brass roar
        playTimpani(N('A2'), 0.11, 0);
        playCymbalShimmer(0.03, 1.1, 0.04);
        playSoloVoice(N('A3'), 0.6, 0.072, 'horn', 0.03);
        playSoloVoice(N('E4'), 0.6, 0.068, 'horn', 0.09);
      } else {
        // Treasure Chest: lock snap + radiant Lydian harp & tubular bell sparkle
        playMarimbaSnap(N('D5'), 0, 0.065);
        playTubularBell(N('G5'), 0.05, 1.6, 0.045);
        ['G4', 'B4', 'D5', 'F#5', 'A5'].forEach((n, i) => playHarpNote(N(n), 0.04 + i * 0.05, 1.25, 0.055));
      }
    },

    playAcFanfare(masteryRank = 'S+') {
      if (!state.sfxEnabled) return;
      // Grand Symphonic Brass + Strings + Timpani + Cymbal + Tubular Bell Fanfare
      const fanfare = [
        ['G4', 0.0, 0.22, 'horn'],
        ['G4', 0.18, 0.22, 'horn'],
        ['G4', 0.36, 0.22, 'horn'],
        ['B4', 0.54, 0.45, 'horn'],
        ['A4', 0.92, 0.35, 'horn'],
        ['B4', 1.22, 0.35, 'horn'],
        ['D5', 1.52, 1.15, 'violin'],
        ['G5', 1.52, 1.25, 'violin'],
        ['G4', 1.52, 1.15, 'horn']
      ];
      fanfare.forEach(([n, d, dur, inst]) => playSoloVoice(N(n), dur, 0.082, inst, d));
      playStringsChord([N('G3'), N('B3'), N('D4'), N('G4')], 1.45, 0.062, 1.50);
      ['G4', 'B4', 'D5', 'G5', 'B5', 'D6'].forEach((n, i) => playHarpNote(N(n), 1.52 + i * 0.05, 1.6, 0.055));
      playTimpani(N('G2'), 0.11, 0.0);
      playTimpani(N('D2'), 0.10, 0.54);
      playTimpani(N('G2'), 0.13, 1.52);
      playCymbalShimmer(1.50, 1.35, 0.048);

      if (masteryRank === 'S+' || masteryRank === 'S') {
        playTubularBell(N('G5'), 1.52, 2.2, 0.055);
        playTubularBell(N('D6'), 1.66, 2.2, 0.048);
      }
    },

    playFailBuzzer() {
      if (!state.sfxEnabled) return;
      // Sympathetic Orchestral Minor Cadence (non-jarring, encouraging retry)
      playTimpani(N('E2'), 0.08, 0);
      playStringsChord([N('E3'), N('G3'), N('B3')], 0.75, 0.04, 0.02);
      playSoloVoice(N('G4'), 0.26, 0.06, 'horn', 0.03);
      playSoloVoice(N('F#4'), 0.28, 0.06, 'horn', 0.20);
      playSoloVoice(N('E4'), 0.52, 0.062, 'horn', 0.38);
    },

    updateUi: updateAudioUi
  };

  window.launchVictoryConfetti = function () {
    let layer = document.querySelector('.confetti-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'confetti-layer';
      document.body.appendChild(layer);
    }
    const colors = ['#facc15', '#38bdf8', '#22c55e', '#f97316', '#e879f9', '#f43f5e'];
    const total = 55;
    for (let i = 0; i < total; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      const startX = 10 + Math.random() * 80;
      const driftX = (Math.random() - 0.5) * 240;
      const rot = Math.round((Math.random() - 0.5) * 720);
      const delay = (Math.random() * 0.35).toFixed(2);
      const dur = (1.7 + Math.random() * 0.7).toFixed(2);
      piece.style.left = `${startX}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.setProperty('--drift-x', `${driftX.toFixed(0)}px`);
      piece.style.setProperty('--rot', `${rot}deg`);
      piece.style.animationDelay = `${delay}s`;
      piece.style.animationDuration = `${dur}s`;
      if (i % 5 === 0) {
        piece.style.borderRadius = '50%';
      }
      layer.appendChild(piece);
      setTimeout(() => piece.remove(), 2550);
    }
  };
})();
