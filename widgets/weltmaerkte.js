// Weltmärkte heute – Scriptable Widget (mittel)
// DAX · Euro Stoxx 50 · S&P 500 · Nasdaq · Nikkei 225 · Schwellenländer (EEM)
// ● = Börse offen · ○ = geschlossen. Ist die US-Börse zu, steht darunter die Futures-Veränderung.
// Quelle: Yahoo Finance

const MARKETS = [
  { s: "^GDAXI", n: "DAX" },
  { s: "^STOXX50E", n: "Euro Stoxx 50" },
  { s: "^GSPC", n: "S&P 500", fut: "ES=F" },
  { s: "^IXIC", n: "Nasdaq", fut: "NQ=F" },
  { s: "^N225", n: "Nikkei 225" },
  { s: "EEM", n: "Schwellenländer" },
];
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const GREY = new Color("#8E8E93"), DIM = new Color("#636366"), GREEN = new Color("#30D158"), RED = new Color("#FF453A");
const nf = (x, d) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = x => (x >= 0 ? "+" : "");

async function meta(sym) {
  try {
    const r = new Request(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=1d`);
    r.headers = { "User-Agent": UA, "Accept": "application/json" }; r.timeoutInterval = 15;
    const m = (await r.loadJSON()).chart.result[0].meta;
    const reg = m.currentTradingPeriod && m.currentTradingPeriod.regular;
    const now = Date.now() / 1000;
    return { p: m.regularMarketPrice, pct: m.regularMarketChangePercent ?? 0, open: !!reg && now >= reg.start && now <= reg.end };
  } catch (e) { return null; }
}

const data = await Promise.all(MARKETS.map(async x => {
  const q = await meta(x.s);
  let f = null;
  if (x.fut && q && !q.open) f = await meta(x.fut);
  return { ...x, q, f };
}));

const w = new ListWidget();
const bg = new LinearGradient();
bg.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bg.locations = [0, 1];
w.backgroundGradient = bg;
w.setPadding(10, 14, 8, 14);
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
w.url = URLScheme.forRunningScript();

const sw = Math.min(Device.screenSize().width, Device.screenSize().height);
const cellW = Math.floor((sw * 0.845 - 28 - 16) / 2);

function cell(parent, e) {
  const c = parent.addStack(); c.layoutVertically(); c.size = new Size(cellW, 0);
  const top = c.addStack(); top.layoutHorizontally(); top.centerAlignContent();
  const n = top.addText(e.n.toUpperCase()); n.font = Font.semiboldSystemFont(10); n.textColor = GREY; n.lineLimit = 1; n.minimumScaleFactor = 0.8;
  top.addSpacer(4);
  if (e.q) { const dot = top.addText(e.q.open ? "●" : "○"); dot.font = Font.systemFont(8); dot.textColor = e.q.open ? GREEN : DIM; }
  top.addSpacer();

  const row = c.addStack(); row.layoutHorizontally(); row.bottomAlignContent();
  if (!e.q) { const x = row.addText("–"); x.font = Font.boldRoundedSystemFont(18); x.textColor = Color.gray(); return; }
  const v = row.addText(`${sgn(e.q.pct)}${nf(e.q.pct, 2)}%`);
  v.font = Font.boldRoundedSystemFont(18); v.textColor = e.q.pct >= 0 ? GREEN : RED; v.lineLimit = 1;
  row.addSpacer(6);
  const sub = e.f ? `Fut. ${sgn(e.f.pct)}${nf(e.f.pct, 1)}%` : nf(e.q.p, e.q.p > 1000 ? 0 : 2);
  const s = row.addText(sub); s.font = Font.mediumSystemFont(10);
  s.textColor = e.f ? (e.f.pct >= 0 ? GREEN : RED) : GREY; s.lineLimit = 1;
  row.addSpacer();
}

for (let r = 0; r < 3; r++) {
  const row = w.addStack(); row.layoutHorizontally();
  cell(row, data[r * 2]); row.addSpacer(16); cell(row, data[r * 2 + 1]);
  w.addSpacer(null);
}

const foot = w.addStack();
const fl = foot.addText("● offen · ○ zu · Fut. = US-Futures"); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const fr = foot.addText(`Stand ${tf.string(new Date())}`); fr.font = Font.systemFont(9); fr.textColor = DIM;

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
