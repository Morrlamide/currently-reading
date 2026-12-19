const { Redis } = require("@upstash/redis");

// Vercel's Upstash integration sets these names; the UPSTASH_ ones are a fallback.
const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const ITEMS_KEY = "reading:items";
const TYPES = ["Book", "Manhwa", "Manga", "Comic", "Other"];

async function loadItems() {
  const items = await redis.get(ITEMS_KEY);
  return Array.isArray(items) ? items : [];
}

async function saveItems(items) {
  await redis.set(ITEMS_KEY, items);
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
    finishedAt: i.finishedAt || null,
    cover: i.coverUrl || (i.hasCover ? `/api/cover?id=${i.id}` : null),
  };
}

module.exports = { redis, loadItems, saveItems, publicView, TYPES };
