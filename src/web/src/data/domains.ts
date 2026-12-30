// Facts about every place on the map that read the same in any language. Texts: locales/<language>/domains.json. Sources and open doubts: research/.
export interface Cinema {
  /** film = spoken or confirmed by a director; press = identified by the press only. */
  certainty: 'film' | 'press';
  url: string;
  source: string;
}
export interface Domain {
  n: number;
  slug: string;
  name: string;
  src: string;
  cinema?: Cinema;
  /** Terrain ramp: low, mid, high. */
  ramp: [string, string, string];
}

const atlas = (s: string) => `https://multiverseatlas.app/territories/${s}/`;

export const DOMAINS: Domain[] = [
  { n: 1, slug: 'greenland', name: 'Greenland', src: atlas('greenland'), ramp: ['#1f5a34', '#4f9a3c', '#b9cf6a'],
    cinema: { certainty: 'film', url: 'https://screenrant.com/avengers-doomsday-post-credits-scene-red-hulk-secret-wars-russo-brothers/', source: 'ScreenRant' } },
  { n: 2, slug: 'dystopia', name: 'Dystopia', src: atlas('dystopia'), ramp: ['#3b4a45', '#6f7f63', '#b3a77a'] },
  { n: 3, slug: 'domain-of-apocalypse', name: 'Domain of Apocalypse', src: atlas('domain-of-apocalypse'), ramp: ['#33204a', '#6a3f7d', '#b98aa8'] },
  { n: 4, slug: 'egyptia', name: 'Egyptia', src: atlas('egyptia'), ramp: ['#5a4478', '#a07a9a', '#e0b896'] },
  { n: 5, slug: 'technopolis', name: 'Technopolis', src: atlas('technopolis'), ramp: ['#7c1f22', '#c4402f', '#f0b65a'],
    cinema: { certainty: 'press', url: 'https://thedirect.com/article/doctor-doom-battleworld-avengers-secret-wars-domain-barons', source: 'The Direct' } },
  { n: 6, slug: 'valley-of-doom', name: 'Valley of Doom', src: atlas('valley-of-doom'), ramp: ['#8a4a2a', '#c67b45', '#ecc48a'] },
  { n: 7, slug: 'spider-island', name: 'Spider-Island', src: atlas('spider-island'), ramp: ['#3d2a5c', '#7b4d99', '#c9a7d8'] },
  { n: 8, slug: 'the-regency', name: 'The Regency', src: atlas('the-regency'), ramp: ['#7d1f4c', '#c2476f', '#efb0a8'] },
  { n: 9, slug: 'king-james-england', name: "King James' England", src: atlas('king-james-england'), ramp: ['#5b5a26', '#a08a3a', '#e0c878'] },
  { n: 10, slug: 'weirdworld', name: 'Weirdworld', src: atlas('weirdworld'), ramp: ['#1f6f6b', '#d0527c', '#f7c95e'] },
  { n: 11, slug: 'kun-lun', name: "K'un-Lun", src: atlas('kun-lun'), ramp: ['#3f6b58', '#8fae8a', '#eef0e2'] },
  { n: 12, slug: 'utopolis', name: 'Utopolis', src: atlas('utopolis'), ramp: ['#5c7fa8', '#c9a6b8', '#f6ead8'] },
  { n: 13, slug: 'new-mars', name: 'New Mars', src: atlas('new-mars'), ramp: ['#7e2f1c', '#c9562f', '#f0a565'] },
  { n: 14, slug: 'doomgard', name: 'Doomgard', src: atlas('doomgard'), ramp: ['#33506e', '#7f9db4', '#e8e3cf'] },
  { n: 15, slug: 'higher-avalon', name: 'Higher Avalon', src: atlas('higher-avalon'), ramp: ['#2f4f7a', '#6d8f6a', '#d6d2a4'],
    cinema: { certainty: 'film', url: 'https://nerdist.com/article/avengers-doomsday-3-battleworld-domains-explained-secret-wars/', source: 'Nerdist' } },
  { n: 16, slug: 'arachnia', name: 'Arachnia', src: atlas('arachnia'), ramp: ['#8a3a1e', '#dd7a3a', '#f8d39a'] },
  { n: 17, slug: 'marville', name: 'Marville', src: atlas('marville'), ramp: ['#58a88c', '#a9dcb4', '#fbe7a1'] },
  { n: 18, slug: 'eye-of-agamotto', name: 'The Eye of Agamotto', src: atlas('isle-of-agamotto'), ramp: ['#3f7a4b', '#d9b13c', '#fff0ae'] },
  { n: 19, slug: 'doomstadt', name: 'Doomstadt', src: atlas('doomstadt'), ramp: ['#16382c', '#2f6b4d', '#9fb58a'],
    cinema: { certainty: 'press', url: 'https://comicbook.com/movies/list/every-battleworld-realm-in-secret-wars-explained-and-which-ones-we-know-already-exist-in-the-mcu/', source: 'ComicBook.com' } },
  { n: 20, slug: 'manhattan', name: 'Manhattan', src: atlas('kingdom-of-manhattan'), ramp: ['#4e5a66', '#8f9aa0', '#e2ddcc'] },
  { n: 21, slug: 'the-city', name: 'The City', src: atlas('the-city'), ramp: ['#9a8460', '#d8c49a', '#f6ecd2'] },
  { n: 22, slug: 'the-warzone', name: 'The Warzone', src: atlas('the-warzone'), ramp: ['#3c4a33', '#77805a', '#c4b78a'] },
  { n: 23, slug: 'new-quack-city', name: 'New Quack City', src: atlas('new-quack-city'), ramp: ['#4a3f6b', '#b85c86', '#f3c6a0'] },
  { n: 24, slug: 'the-far-east', name: 'The Far East', src: atlas('the-far-east'), ramp: ['#4b5a24', '#8d8a3c', '#d9bf7c'] },
  { n: 25, slug: 'valley-of-flame', name: 'Valley of Flame', src: atlas('valley-of-flame'), ramp: ['#2e3a3f', '#8a3b2a', '#f0893e'] },
  { n: 26, slug: 'hydra-empire', name: 'The Hydra Empire', src: atlas('hydra-empire'), ramp: ['#23412c', '#5d6b3d', '#c9b75c'] },
  { n: 27, slug: '2099', name: '2099', src: atlas('2099'), ramp: ['#24335e', '#4f7fa6', '#b7e0dc'] },
  { n: 28, slug: 'hala-field', name: 'Hala Field', src: atlas('hala-field'), ramp: ['#8c2f33', '#c98f5a', '#f2dca6'] },
  { n: 29, slug: 'monarchy-of-m', name: 'The Monarchy of M', src: atlas('monarchy-of-m'), ramp: ['#5a1530', '#a8324a', '#e6b3a0'] },
  { n: 30, slug: 'sentinel-territories', name: 'Sentinel Territories', src: atlas('sentinel-territories'), ramp: ['#4a3f55', '#8b7796', '#d8c7d0'] },
  { n: 31, slug: 'the-wastelands', name: 'The Wastelands', src: atlas('the-wastelands'), ramp: ['#9a5428', '#d58f4c', '#f2d29a'] },
  { n: 32, slug: 'mutopia', name: 'Mutopia', src: atlas('mutopia'), ramp: ['#1e5f5a', '#4fa588', '#d6e59a'] },
  { n: 33, slug: 'westchester', name: 'Westchester', src: atlas('westchester'), ramp: ['#2d5f3a', '#7fae4a', '#f4d95c'] },
  { n: 34, slug: 'killville', name: 'Killville', src: atlas('killville'), ramp: ['#43265e', '#a3487a', '#f0b24f'] },
  { n: 35, slug: 'arcadia', name: 'Arcadia', src: atlas('arcadia'), ramp: ['#2f8a78', '#8fcf8e', '#fbf0b8'] },
  { n: 36, slug: 'bar-sinister', name: 'Bar Sinister', src: atlas('bar-sinister'), ramp: ['#2b1430', '#8c1f3f', '#e8dfe0'] },
  { n: 37, slug: 'limbo', name: 'Limbo', src: atlas('limbo'), ramp: ['#2a0d12', '#8e1d1a', '#f0742c'] },
  { n: 38, slug: 'the-deadlands', name: 'The Deadlands', src: atlas('the-deadlands'), ramp: ['#2f3530', '#66705a', '#a9a88c'] },
  { n: 39, slug: 'perfection', name: 'Perfection', src: atlas('perfection'), ramp: ['#4b535c', '#97a1a8', '#e6e9e6'] },
  { n: 40, slug: 'new-xandar', name: 'New Xandar', src: atlas('new-xandar'), ramp: ['#3a2a66', '#8a5aa6', '#f0b9d0'] },
  { n: 41, slug: 'the-shield', name: 'The Shield', src: atlas('the-shield'), ramp: ['#8a4a1c', '#cf7f33', '#f0b565'] },
  { n: 42, slug: 'knowhere', name: 'Knowhere', src: 'https://en.wikipedia.org/wiki/Battleworld', ramp: ['#5b5a6b', '#a39aa0', '#e0cfa8'] },
];
export const byN = new Map(DOMAINS.map((d) => [d.n, d]));
