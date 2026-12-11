export const RUNES = [
  { id: 'sprout', name: 'Sprout', shape: 'วงกลม', color: '#a8edac' },
  { id: 'rain', name: 'Rain', shape: 'ตัว V', color: '#9adefb' },
  { id: 'fireflies', name: 'Fireflies', shape: 'ซิกแซ็ก', color: '#f3c4f5' },
] as const

export type Rune = (typeof RUNES)[number]['id']
