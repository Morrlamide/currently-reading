const { redis } = require("./_lib");

module.exports = async (req, res) => {
  const id = String(req.query.id || "");
  if (!/^[a-f0-9]{12}$/.test(id)) return res.status(400).end();
  try {
    const data = await redis.get(`cover:${id}`);
    const m = typeof data === "string" && /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(data);
    if (!m) return res.status(404).end();
    res.setHeader("Content-Type", m[1]);
    // IDs never change their image, so this can be cached for a long time
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=31536000, immutable");
    return res.status(200).send(Buffer.from(m[2], "base64"));
  } catch (e) {
    return res.status(500).end();
  }
};
