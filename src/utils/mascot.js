const REACTION_SEQUENCE = ['senyum', 'tertawa', 'kedip', 'antusias', 'penasaran'];

const CHARACTER_ASSETS = {
  kara: {
    success: '/maskot/05-Ekspresi/kara-gembira.svg',
    surprised: '/maskot/05-Ekspresi/kara-kaget.svg',
  },
  gana: {
    success: '/maskot/05-Ekspresi/gana-puas.svg',
    surprised: '/maskot/05-Ekspresi/gana-terkejut.svg',
  },
};

export const getMascotMood = (source = '') => {
  if (source.includes('pengumuman')) return 'announcement';
  if (source.includes('apresiasi')) return 'appreciation';
  if (source.includes('kaget') || source.includes('terkejut')) return 'surprised';
  if (source.includes('gembira') || source.includes('puas')) return 'success';
  const expression = REACTION_SEQUENCE.find(item => source.includes(item));
  if (expression) return expression;
  if (source.includes('sedih')) return 'sedih';
  if (source.includes('mengantuk')) return 'mengantuk';
  if (source.includes('berpikir')) return 'berpikir';
  return 'senyum';
};

export const getMascotAsset = (character, mood) => {
  if (mood === 'announcement' || mood === 'appreciation') {
    return mood === 'announcement'
      ? `/maskot/05-Ekspresi/${character}-antusias.svg`
      : CHARACTER_ASSETS[character].success;
  }
  if (mood === 'success' || mood === 'surprised') return CHARACTER_ASSETS[character][mood];
  return `/maskot/05-Ekspresi/${character}-${mood}.svg`;
};

export { REACTION_SEQUENCE };
