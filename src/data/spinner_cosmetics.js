export const SPINNER_DEALER_ID = 'spinner_dealer';

export const SPINNER_COSMETICS = [
  { category: 'neon', id: 'neon_stock', name: 'Neon de fábrica', price: 0, cruise: 0x00e5ff, boost: 0xff00ff },
  { category: 'neon', id: 'neon_emerald', name: 'Pulso Esmeralda', price: 850, cruise: 0x25ffaa, boost: 0xaaff36 },
  { category: 'neon', id: 'neon_amber', name: 'Brasa Âmbar', price: 1050, cruise: 0xff9a26, boost: 0xff493c },
  { category: 'neon', id: 'neon_custom', name: 'Neon sob medida', price: 1250, cruise: 0x8dfff1, boost: 0xff49ab, custom: true },
  { category: 'skin', id: 'skin_stock', name: 'Casco de fábrica', price: 0, paint: 0xffffff, gloss: 0 },
  { category: 'skin', id: 'skin_glacier', name: 'Liga Glacial', price: 1400, paint: 0x77bfff, gloss: 42 },
  { category: 'skin', id: 'skin_bronze', name: 'Bronze Noturno', price: 1700, paint: 0xc67840, gloss: 18 },
  { category: 'skin', id: 'skin_custom', name: 'Pintura sob medida', price: 1800, paint: 0xd5a8ff, gloss: 32, custom: true },
  { category: 'engine', id: 'engine_stock', name: 'Motor de fábrica', price: 0, pitch: 1 },
  { category: 'engine', id: 'engine_sub', name: 'Subgrave Industrial', price: 950, pitch: 0.67 },
  { category: 'engine', id: 'engine_pulse', name: 'Pulso de Íons', price: 1150, pitch: 1.55 }
];

export const SPINNER_CATEGORY_LABELS = { neon: 'NEON', skin: 'SKIN', engine: 'SOM DO MOTOR' };

export function getSpinnerLoadout(equipped, colors = {}) {
  const loadout = {};
  for (const item of SPINNER_COSMETICS) {
    if (!loadout[item.category] || equipped[item.category] === item.id) {
      loadout[item.category] = item.custom
        ? { ...item, ...colors[item.category] }
        : item;
    }
  }
  return loadout;
}
