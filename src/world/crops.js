export const CROPS = {
  wheat: { name: 'Wheat', seed: 'seeds', days: 3 },
  turnip: { name: 'Turnip', seed: 'turnip_seeds', days: 2 },
  pumpkin: { name: 'Pumpkin', seed: 'pumpkin_seeds', days: 5 },
  carrot: { name: 'Carrot', seed: 'carrot_seeds', days: 3 },
  potato: { name: 'Potato', seed: 'potato_seeds', days: 3 },
  corn: { name: 'Corn', seed: 'corn_seeds', days: 4 },
  tomato: { name: 'Tomato', seed: 'tomato_seeds', days: 4 },
};

export function cropFor(soil) { return CROPS[soil.species] ?? CROPS.wheat; }
