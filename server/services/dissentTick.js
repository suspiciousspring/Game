/** Shared dissent clock (also used by /auth/me for display). */

const DISSENT_MAX = 100;
const DISSENT_PER_HOUR = 0.35;

function tickUserDissent(user) {
  if (!user) return;
  const now = new Date();
  const last = user.lastDissentTickAt ? new Date(user.lastDissentTickAt) : now;
  const hours = Math.max(0, (now - last) / (3600 * 1000));
  if (hours <= 0) return;
  let d = typeof user.dissent === 'number' ? user.dissent : 0;
  d = Math.min(DISSENT_MAX, d + hours * DISSENT_PER_HOUR);
  user.dissent = Math.round(d * 1000) / 1000;
  user.lastDissentTickAt = now;
}

module.exports = { tickUserDissent, DISSENT_MAX, DISSENT_PER_HOUR };
