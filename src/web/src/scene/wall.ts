/** Centre line of the Shield; mirrors wallLat in scripts/layout.ts. */
export const wallLatitude = (lon: number) => 90 - ((862 + 54 * (lon / 180) ** 2 - 25) / 1015) * 180;
