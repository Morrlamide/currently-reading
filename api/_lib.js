const { Redis } = require("@upstash/redis");

// Vercel's Upstash integration sets these names; the UPSTASH_ ones are a fallback.
const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const ITEMS_KEY = "reading:items";
const TYPES = ["Book", "Manhwa", "Manga", "Comic", "Other"];
const STATUSES = ["current", "paused", "finished"];

async function loadItems() {
  const items = await redis.get(ITEMS_KEY);
  return Array.isArray(items) ? items : [];
}

async function saveItems(items) {
  await redis.set(ITEMS_KEY, items);
}

// "2022" or "2022-05" -> the same string. Blank -> null. Anything else -> undefined (invalid).
function parseMonth(v) {
  if (v == null || String(v).trim() === "") return null;
  const s = String(v).trim();
  const m = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/.exec(s);
  if (!m) return undefined;
  const y = Number(m[1]);
  if (y < 1900 || y > 2100) return undefined;
  return s;
}

// What the outside world is allowed to see about an item.
function publicView(i) {
  return {
    id: i.id,
    title: i.title,
    author: i.author,
    type: i.type,
    status: i.status,
    addedAt: i.addedAt,
    statusAt: i.statusAt || i.finishedAt || i.addedAt,
    finishedOn: i.status === "finished" ? i.finishedOn || null : null,
    cover: i.coverUrl || (i.hasCover ? `/api/cover?id=${i.id}` : null),
  };
}

module.exports = { redis, loadItems, saveItems, publicView, parseMonth, TYPES, STATUSES };
