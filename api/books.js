const { loadItems, publicView } = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  // Short cache so many visitors do not each hit the database
  res.setHeader("Cache-Control", "public, s-maxage=10, stale-while-revalidate=30");
  try {
    const items = (await loadItems()).map(publicView);
    const current = items
      .filter((i) => i.status === "current")
      .sort((a, b) => b.addedAt - a.addedAt);
    const history = items
      .filter((i) => i.status === "finished")
      .sort((a, b) => b.finishedAt - a.finishedAt)
      .slice(0, 50);
    return res.status(200).json({ current, history });
  } catch (e) {
    return res.status(200).json({ current: [], history: [], error: true });
  }
};
