// Реплики UDO по проектам: [когда, текст, настроение, прыжок?].
// Когда: 'start' - приземлился в углу, число - прокручено столько % страницы (100 - конец), иначе - точный текст заголовка.
// Настроение: одно имя или пара «глаза рот», например 'serious happy'.
export type Line = [when: string | number, text: string, mood: string, jump?: true];
export const LINES: Record<string, Line[]> = {
  'taxatecka': [
    ['start', 'Shh. Very long dogs ahead.', 'serious'],
    [35, 'One dog farts in space. Science!', 'wow', true],
    [75, 'A disco dog. A vampire dog. I want both.', 'happy'],
    [100, "That smell wasn't me. I'm only clay.", 'neutral'],
  ],
  'udo-clay': [
    ['start', 'Oh! This page is about me.', 'happy'],
    ['Introduction', "Over 100,000 sold in one month. I'm blushing orange.", 'wow', true],
    ['Logo and Character design', 'U means you. DO means do. Together: me.', 'calm'],
    ['Sketches of my Colleagues', "My baby pictures. Please don't laugh.", 'scared'],
    ['Dream Zoo (Ліпотусики) Series', "Half cat, half macaron. Please don't bite.", 'serious happy'],
    ['Christmas Bundle', 'Penguins, presents and me. Best box ever.', 'happy'],
    [100, 'Pirate, ninja, chef... Anton, when is my day off?', 'angry'],
  ],
  'guardians-of-order': [
    ['start', 'Made for students and recruits, to teach teamwork.', 'serious'],
    [50, 'Six units, one team. Nobody plays alone.', 'calm'],
    [81, 'Everyone wins together. I like that rule.', 'happy'],
    [100, 'Big respect to everyone who keeps people safe.', 'calm'],
  ],
  'incognito': [
    ['start', 'Shh. One of us is a Hacker.', 'serious'],
    [30, 'Trust only yourself. And me, of course.', 'serious happy'],
    [67, 'The font had no Cyrillic. So Anton added it.', 'happy'],
    [100, "I'd be a terrible spy. Look at these ears.", 'neutral'],
  ],
  'cossacks': [
    ['start', "Horses, castles, big mustaches. I'm ready.", 'happy'],
    [44, "Trade or fight? I'd trade. I'm soft.", 'serious'],
    [78, "Twelve kinds of troops. I'll guard the windmill.", 'scared', true],
    [100, 'The whole map is hexagons. Bees would love it.', 'calm'],
  ],
  'tarot': [
    ['start', 'The cards say: you will scroll down.', 'serious'],
    [50, 'Blue is spirit. Pink is feelings. Green is a witch.', 'happy'],
    ['Preview version', "All 78 cards. That's the real magic.", 'wow', true],
    [100, 'My future is clear: more clay.', 'calm'],
  ],
  'spody': [
    ['start', 'The very first issue, from 2021. Be gentle.', 'happy'],
    [25, 'Every page here wants to be the cover.', 'calm'],
    [50, 'A magazine never needs charging. Smart.', 'serious'],
    [74, 'An article about mascots! Finally, real news.', 'wow', true],
    [100, 'The end. Now I want issue two.', 'happy'],
  ],
  'dolci-verdi-brand-guideline': [
    ['start', "Dolci Verdi means green sweets. I'm hungry already.", 'happy'],
    ['Logotype', 'Look closely. The leaf hides two letters: D, V.', 'serious'],
    ['Pattern', 'One leaf, many times. A tiny salad.', 'calm'],
    ['Brand style and products', 'Bags, boxes, even a truck. Everyone wears green.', 'happy'],
    ['Mobile application', 'Cakes live in the phone now? Amazing.', 'wow', true],
  ],
  'kopiya-other-projects': [
    ['start', 'Fluffy toys! Could be my cousins.', 'happy'],
    ['«Хто я?»', "Who am I? Easy. I'm U'DO.", 'calm'],
    ['Odesa Opera', 'Opera house, cut by laser. Very quiet opera.', 'wow', true],
    ['«Крок до ліжка»', 'Um... this one is 18+. Nice weather today!', 'scared'],
    ['«Sherlock»', 'Yes-or-no questions only. Is it clay? Yes.', 'serious'],
  ],
  'vagrek': [
    ['start', 'A pirate with a crab claw. Stay close.', 'scared'],
    ['Sculpting', 'He started as a lump. Same as me.', 'calm'],
    ['Retopology, UV, Bake', 'Baked five times. Still not crispy.', 'happy'],
    ['Render and Reference', 'Crab for dinner. Crab shell for a house.', 'wow', true],
    [100, 'I asked the crab for comment. No answer.', 'neutral'],
  ],
  'viking-axe': [
    ['start', 'An axe. Why is it an axe?', 'scared'],
    ['Render result', 'Eight hours next to an axe. Brave Anton.', 'happy'],
    ['Retopology and LODs', 'Three versions? One axe was plenty!', 'angry', true],
    ['Highpoly model', "Pretty pattern. I'm looking from far away.", 'scared happy'],
    [100, "We survived. Let's look at something round.", 'calm'],
  ],
  'thryos-half-tiefling': [
    ['start', 'Horns, a tail and an axe. Oh dear.', 'scared'],
    ['Retopology Grid', '100k triangles. I tried counting. Got to nine.', 'calm'],
    ['UV, Texel Density and Textures', 'The axe has its own texture. Of course.', 'angry'],
    ['Rigs and Skinning', 'He can move now?! Everybody act natural.', 'wow', true],
    [100, 'Not finished yet, says Anton. Please, no second axe.', 'scared'],
  ],
  'elf-archer': [
    ['start', 'Finally, someone else with proper ears.', 'happy'],
    [48, "The picture's link got lost. The elf didn't.", 'calm'],
    [88, 'It began as just a face. Then legs happened.', 'wow', true],
    [100, 'He never smiles. I checked every side.', 'neutral'],
  ],
  'cowboy': [
    ['start', "Howdy! My ears won't fit that hat.", 'happy'],
    [48, "Don't point that at me. I'm squishy.", 'scared', true],
    [76, 'Ekaterina drew him. Anton gave him a back.', 'calm'],
    [100, 'This page is big enough for both of us.', 'serious'],
  ],
  'ecto-1-ghostbusters': [
    ['start', "The Ghostbusters' car. So... where are the ghosts?", 'scared'],
    [35, 'So much stuff on the roof. Moving day?', 'happy'],
    [75, "Clay goosebumps. I didn't know I had those.", 'wow', true],
    [100, 'No ghosts found. Good job, everyone.', 'calm'],
  ],
  'other': [
    ['start', 'Small things from a mobile game. My size!', 'happy'],
    ['UkraMarine', "A tiny office for the boss's birthday. Better than socks.", 'wow', true],
    ['Mobile Tower Defense', "Monsters from level one to ten. I'm level zero.", 'scared'],
    ['Forging Visualization', 'Iron gates from a flat picture. Sneaky shortcut, Anton.', 'serious happy'],
    ['Paw Patrol bas-relief', 'This puppy will be gypsum. Clay was busy.', 'calm'],
  ],
};
