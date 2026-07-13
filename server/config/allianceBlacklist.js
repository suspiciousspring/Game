/**
 * Blacklist for alliance names, tags, usernames, and country/display names (case-insensitive substring match).
 */
const ALLIANCE_NAME_BLACKLIST = [
  'nigger', 'nigga', 'faggot', 'fag ', ' fag', 'retard', 'retarded', 'tranny',
  'nazi', 'hitler', 'kkk', 'rape', 'rapist', 'pedo', 'pedophile', 'n1gger',
  'f4ggot', 'fagg0t', 'n1gga', 'nigg3r', 'r3tard', 'n4zi', 'h1tler'
];

function isDisplayNameAllowed(...values) {
  for (const raw of values) {
    const s = raw != null ? String(raw).toLowerCase().trim() : '';
    for (const word of ALLIANCE_NAME_BLACKLIST) {
      if (s.includes(word)) return false;
    }
  }
  return true;
}

function isAllianceNameAllowed(name, tag) {
  if (!name || !tag) return false;
  return isDisplayNameAllowed(name, tag);
}

module.exports = { ALLIANCE_NAME_BLACKLIST, isAllianceNameAllowed, isDisplayNameAllowed };
