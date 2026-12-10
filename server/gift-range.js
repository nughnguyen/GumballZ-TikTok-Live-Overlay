// A "gift_range" rule fires on any gift whose value falls between two numbers.
// The pair is stored in the existing event_value text column as "min-max" so no
// schema change is needed; an empty max means "no upper limit", which is how a
// rule like "anything from 5000 diamonds up" is written.
//
// Value means the value of the whole gifting action: the gift's diamond price
// multiplied by the combo count. Streakable gifts only raise one event, at the
// end of the streak, carrying the final count — so this is exactly what the
// viewer spent in that one act, which is what a tier of effects should react to.
function parseRange(value) {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(\d+)\s*-\s*(\d*)$/);
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] === "" ? Infinity : Number(match[2]);
  if (!Number.isFinite(min) || min < 0) return null;
  if (max !== Infinity && (!Number.isFinite(max) || max < min)) return null;
  return { min, max };
}

function formatRange(min, max) {
  const hasMax = max !== null && max !== undefined && max !== "" && Number(max) > 0;
  return `${Number(min) || 0}-${hasMax ? Number(max) : ""}`;
}

function inRange(total, range) {
  if (!range) return false;
  return total >= range.min && total <= range.max;
}

module.exports = { parseRange, formatRange, inRange };
