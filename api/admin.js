const crypto = require("crypto");
const { redis, loadItems, saveItems, publicView, parseMonth, TYPES, STATUSES } = require("./_lib");

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const clean = (s, max) =>
  String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);

function validCoverUrl(u) {
  if (!u) return null;
  try {
    const url = new URL(String(u));
    if (url.protocol !== "https:" || String(u).length > 500) return null;
    return url.toString();
  } catch (e) {
    return null;
  }
}

const COVER_DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const sorted = (items) => items.map(publicView).sort((a, b) => b.statusAt - a.statusAt);
const BAD_DATE = "Date must look like 2022 or 2022-05 (or leave it blank).";

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected.length < 12) {
    return res.status(500).json({ error: "Admin password is not configured (needs 12+ characters)." });
  }

  try {
    // Slow down password guessing: 8 wrong tries per IP, then a 15 minute pause
    const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
    const rlKey = `rl:${ip}`;
    const fails = Number(await redis.get(rlKey)) || 0;
    if (fails >= 8) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });

    const given = req.headers["x-admin-password"] || "";
    if (!crypto.timingSafeEqual(sha(given), sha(expected))) {
      const n = await redis.incr(rlKey);
      if (n === 1) await redis.expire(rlKey, 900);
      return res.status(401).json({ error: "Wrong password." });
    }
    if (fails) await redis.del(rlKey);

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const items = await loadItems();

    switch (body.action) {
      case "verify":
      case "list":
        return res.status(200).json({ ok: true, items: sorted(items) });

      case "add": {
        const title = clean(body.title, 200);
        if (!title) return res.status(400).json({ error: "Title is required." });
        if (items.length >= 200) return res.status(400).json({ error: "List is full (200 items). Delete some first." });
        const type = TYPES.includes(body.type) ? body.type : "Book";
        const status = STATUSES.includes(body.status) ? body.status : "current";
        let finishedOn = null;
        if (status === "finished") {
          finishedOn = parseMonth(body.finishedOn);
          if (finishedOn === undefined) return res.status(400).json({ error: BAD_DATE });
        }
        const id = crypto.randomBytes(6).toString("hex");
        const now = Date.now();
        const item = { id, title, author: clean(body.author, 150), type, status, addedAt: now, statusAt: now, finishedOn };
        if (body.coverData) {
          if (typeof body.coverData !== "string" || body.coverData.length > 150000 || !COVER_DATA.test(body.coverData)) {
            return res.status(400).json({ error: "Cover image is invalid or too large." });
          }
          await redis.set(`cover:${id}`, body.coverData);
          item.hasCover = true;
        } else {
          const url = validCoverUrl(body.coverUrl);
          if (body.coverUrl && !url) return res.status(400).json({ error: "Cover link must be a valid https:// URL." });
          if (url) item.coverUrl = url;
        }
        items.push(item);
        await saveItems(items);
        return res.status(200).json({ ok: true, items: sorted(items) });
      }

      case "move": {
        const item = items.find((i) => i.id === body.id);
        if (!item) return res.status(404).json({ error: "Not found." });
        if (!STATUSES.includes(body.status)) return res.status(400).json({ error: "Unknown status." });
        let finishedOn = null;
        if (body.status === "finished") {
          finishedOn = parseMonth(body.finishedOn);
          if (finishedOn === undefined) return res.status(400).json({ error: BAD_DATE });
        }
        item.status = body.status;
        item.finishedOn = finishedOn;
        item.finishedAt = null;
        item.statusAt = Date.now();
        await saveItems(items);
        return res.status(200).json({ ok: true, items: sorted(items) });
      }

      case "setdate": {
        const item = items.find((i) => i.id === body.id);
        if (!item) return res.status(404).json({ error: "Not found." });
        if (item.status !== "finished") return res.status(400).json({ error: "Only finished items have a date." });
        const finishedOn = parseMonth(body.finishedOn);
        if (finishedOn === undefined) return res.status(400).json({ error: BAD_DATE });
        item.finishedOn = finishedOn;
        await saveItems(items);
        return res.status(200).json({ ok: true, items: sorted(items) });
      }

      case "delete": {
        const next = items.filter((i) => i.id !== body.id);
        if (next.length === items.length) return res.status(404).json({ error: "Not found." });
        await saveItems(next);
        if (/^[a-f0-9]{12}$/.test(String(body.id))) await redis.del(`cover:${body.id}`);
        return res.status(200).json({ ok: true, items: sorted(next) });
      }

      default:
        return res.status(400).json({ error: "Unknown action." });
    }
  } catch (e) {
    return res.status(500).json({ error: "Server error. Check the database connection." });
  }
};
