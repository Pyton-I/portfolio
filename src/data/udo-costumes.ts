// Костюмы UDO: страница → костюм. Нет строки - обычный жёлтый UDO.
// file: имя в public/models/costumes без .glb. body: цвет тела, линейный RGB из Blender, подогнанный под его рендер (нет - жёлтый сайта).
// hide: какой глаз убрать под повязку или визор: 'L' (на экране справа), 'R' (слева), 'LR' (оба). 'legs' - убрать ноги.
// fit: [масштаб, подъём] - для костюмов, у которых что-то ниже ступней: конь, бутсы, мантия.
export type Costume = { file: string; body?: [number, number, number]; hide?: 'L' | 'R' | 'LR' | 'legs'; fit?: [number, number] };
export const COSTUMES: Record<string, Costume> = {
  // Graphic Design
  'taxatecka': { file: 'astronaut', body: [.3, .89, .13] },
  'guardians-of-order': { file: 'detective' },
  'incognito': { file: 'cyborg', body: [.504, .504, .504], hide: 'LR' },
  'cossacks': { file: 'horse', fit: [.68, .38] },
  'tarot': { file: 'witch', body: [.2, .87, .11] },
  'spody': { file: 'artist' },
  'dolci-verdi-brand-guideline': { file: 'chef', body: [.908, .37, .09] },
  'kopiya-other-projects': { file: 'soccer', hide: 'legs', fit: [.88, .09] },
  // 3D Design
  'vagrek': { file: 'pirate', body: [.94, .125, .25], hide: 'L' },
  'viking-axe': { file: 'knight' },
  'thryos-half-tiefling': { file: 'vampire', body: [.41, .54, .78], hide: 'legs', fit: [.82, .235] },
  'elf-archer': { file: 'flower', body: [.94, .125, .25] },
  'cowboy': { file: 'ninja', body: [.908, .44, .085] },
  'ecto-1-ghostbusters': { file: 'traveller', body: [.31, .15, .92] },
  'other': { file: 'sculptor' },
};
