export interface ProjectConfig {
  name: string
  displayName: string
  icon: string
  accent: string
  accentRgb: string
  tagline: string
  description: string
  tags: string[]
  enabled: boolean
}

export const projects: ProjectConfig[] = [
  {
    name: 'riddleyu',
    displayName: '谜语日',
    icon: '谜',
    accent: '#c0392b',
    accentRgb: '192, 57, 43',
    tagline: 'riddleyu',
    description: 'A daily 成语 puzzle. Decode the ancient four-character idiom from cryptic clues — one chance each day.',
    tags: ['成语', 'daily', 'puzzle'],
    enabled: true,
  },
  {
    name: 'gecijielong',
    displayName: '歌词接龙',
    icon: '龙',
    accent: '#c9a96e',
    accentRgb: '201, 169, 110',
    tagline: 'gecijielong',
    description: 'Chain Mandarin song lyrics together. Each player continues where the last left off — a flowing dragon of verse.',
    tags: ['lyrics', 'chain', 'music'],
    enabled: true,
  },
  {
    name: 'jazz',
    displayName: '爵士和弦',
    icon: '♫',
    accent: '#5b8a72',
    accentRgb: '91, 138, 114',
    tagline: 'jazz',
    description: 'Explore jazz chord progressions through interactive real book analysis and harmonic visualization.',
    tags: ['jazz', 'music', 'chords'],
    enabled: true,
  },
  {
    name: 'longku',
    displayName: '龙库',
    icon: '库',
    accent: '#4a5d8c',
    accentRgb: '74, 93, 140',
    tagline: 'longku',
    description: 'A corpus of every 成语 you know. Dump what you learn and it files each one under its starting syllable — then drill the gaps with 接龙 chains.',
    tags: ['成语', 'corpus', 'jielong'],
    enabled: true,
  },
  {
    name: 'chongfuxi',
    displayName: '重复习',
    icon: '习',
    accent: '#8a4f7d',
    accentRgb: '138, 79, 125',
    tagline: 'chongfuxi',
    description: 'Review built from your Pleco decks. Every word you add unlocks the sentences you can now read — and shows you what each next word would unlock.',
    tags: ['pleco', 'sentences', 'srs'],
    enabled: true,
  },
  {
    name: 'ifakepro',
    displayName: 'iFake Pro',
    icon: '𝄞',
    accent: '#a8402a',
    accentRgb: '168, 64, 42',
    tagline: 'ifakepro',
    description: 'Lead sheets for the band. Import from iReal Pro or the standards, edit charts together, comment on bars, and keep every version — then play the set full-screen.',
    tags: ['charts', 'band', 'ireal'],
    enabled: true,
  },
  {
    name: 'voiceshed',
    displayName: 'Voiceshed',
    icon: '♭',
    accent: '#c98a2b',
    accentRgb: '201, 138, 43',
    tagline: 'voiceshed',
    description: 'Jazz piano voicings, faster. Play, spell and name rootless and drop-2 voicings against the clock, through ii–V–Is and the tunes you play — offline too.',
    tags: ['voicings', 'piano', 'srs'],
    enabled: true,
  },
  {
    name: 'takes',
    displayName: 'Takes',
    icon: '●',
    accent: '#4f7cff',
    accentRgb: '79, 124, 255',
    tagline: 'takes',
    description: 'Record a practice session and get back a timeline: which tunes, how many times through, how fast, and whether it was the head, a solo or comping.',
    tags: ['practice', 'recording', 'piano'],
    enabled: true,
  },
]
