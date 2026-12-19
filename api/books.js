const { loadItems, publicView } = require("./_lib");

const dateKey = (s) => {
  if (!s) return 0;
  const [y, m] = s.split("-");
  return Number(y) * 100 + (m ? Number(m) : 0);
};
// On hold first, then finished items that have a date, then finished items without one
const group = (i) => (i.status === "paused" ? 0 : i.finishedOn ? 1 : 2);

module.exports = async (req, res) => {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  // Short cache so many visitors do not each hit the database
  res.setHeader("Cache-Control", "public, s-maxage=10, stale-while-revalidate=30");
  try {
    const items = (await loadItems()).map(publicView);
    const current = items.filter((i) => i.status === "current").sort((a, b) => b.statusAt - a.statusAt);
    const history = items
      .filter((i) => i.status !== "current")
      .sort((a, b) => {
        const ga = group(a), gb = group(b);
        if (ga !== gb) return ga - gb;
        if (ga === 1) return dateKey(b.finishedOn) - dateKey(a.finishedOn) || b.statusAt - a.statusAt;
        return b.statusAt - a.statusAt;
      })
      .slice(0, 100);
    return res.status(200).json({ current, history });
  } catch (e) {
    return res.status(200).json({ current: [], history: [], error: true });
  }
};
