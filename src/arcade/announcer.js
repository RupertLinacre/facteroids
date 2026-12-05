export const ANNOUNCER_CLIPS = [
  { key: "triple-factor", factors: 3, filename: "triple-factor.mp3" },
  { key: "mega-factor", factors: 4, filename: "mega-factor.mp3" },
  { key: "ultra-factor", factors: 5, filename: "ultra-factor.mp3" },
  { key: "monster-factor", factors: 6, filename: "monster-factor.mp3" },
];

export function announcerFor(factorCount) {
  if (factorCount < 3) return null;
  if (factorCount === 3) return ANNOUNCER_CLIPS[0];
  if (factorCount === 4) return ANNOUNCER_CLIPS[1];
  if (factorCount === 5) return ANNOUNCER_CLIPS[2];
  return ANNOUNCER_CLIPS[3];
}
