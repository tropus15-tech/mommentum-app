// Weltmärkte heute – Scriptable Widget (mittel)
// DAX · Euro Stoxx 50 · S&P 500 · Nasdaq · Nikkei 225 · Hang Seng
// Je Markt: Tagesänderung + Tagesverlauf (gestrichelt = Vortagesschluss).
// ● = Börse offen · ○ = geschlossen. Ist die US-Börse zu, steht beim S&P/Nasdaq die Futures-Veränderung.
// Quelle: Yahoo Finance

const MARKETS = [
  { s: "^GDAXI", n: "DAX" },
  { s: "^STOXX50E", n: "Euro Stoxx 50" },
  { s: "^GSPC", n: "S&P 500", fut: "ES=F" },
  { s: "^IXIC", n: "Nasdaq", fut: "NQ=F" },
  { s: "^N225", n: "Nikkei 225" },
  { s: "^HSI", n: "Hang Seng" },
];
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const GREY = new Color("#8E8E93"), DIM = new Color("#636366"), GREEN = new Color("#30D158"), RED = new Color("#FF453A");
const nf = (x, d) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = x => (x >= 0 ? "+" : "");

async function load(sym, intraday) {
  try {
    const r = new Request(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=${intraday ? "5m" : "1d"}`);
    r.headers = { "User-Agent": UA, "Accept": "application/json" }; r.timeoutInterval = 15;
    const res = (await r.loadJSON()).chart.result[0], m = res.meta;
    const reg = m.currentTradingPeriod && m.currentTradingPeriod.regular;
    const now = Date.now() / 1000;
    const pct = m.regularMarketChangePercent ?? 0;
    const prev = m.regularMarketPrice / (1 + pct / 100);
    const line = intraday ? (res.indicators.quote[0].close || []).filter(x => x != null) : null;
    return { p: m.regularMarketPrice, pct, prev, line, open: !!reg && now >= reg.start && now <= reg.end };
  } catch (e) { return null; }
}

// Tagesverlauf; Skala schließt den Vortagesschluss ein (gestrichelte Linie)
function spark(values, prev, w, h, color) {
  const d = new DrawContext();
  d.size = new Size(w, h); d.opaque = false; d.respectScreenScale = true;
  if (values && values.length > 1) {
    const min = Math.min(prev, ...values), max = Math.max(prev, ...values), rng = max - min || 1;
    const y = v => h - 1.5 - (v - min) / rng * (h - 3);
    const yp = y(prev);
    for (let x = 0; x < w; x += 5) {
      const p = new Path(); p.move(new Point(x, yp)); p.addLine(new Point(Math.min(x + 2.5, w), yp));
      d.addPath(p); d.setStrokeColor(new Color("#8E8E93", 0.5)); d.setLineWidth(1); d.strokePath();
    }
    const p = new Path();
    values.forEach((v, i) => { const pt = new Point(i / (values.length - 1) * w, y(v)); i === 0 ? p.move(pt) : p.addLine(pt); });
    d.addPath(p); d.setStrokeColor(color); d.setLineWidth(1.5); d.strokePath();
  }
  return d.getImage();
}

const data = await Promise.all(MARKETS.map(async x => {
  const q = await load(x.s, true);
  const f = x.fut && q && !q.open ? await load(x.fut, false) : null;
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
const lineW = Math.max(40, cellW - 78);

function cell(parent, e) {
  const c = parent.addStack(); c.layoutVertically(); c.size = new Size(cellW, 0);

  // Zeile 1: Name · offen/zu · Indexstand bzw. Futures
  const top = c.addStack(); top.layoutHorizontally(); top.centerAlignContent();
  const n = top.addText(e.n.toUpperCase()); n.font = Font.semiboldSystemFont(10); n.textColor = GREY; n.lineLimit = 1;
  top.addSpacer(4);
  if (e.q) { const dot = top.addText(e.q.open ? "●" : "○"); dot.font = Font.systemFont(8); dot.textColor = e.q.open ? GREEN : DIM; }
  top.addSpacer();
  if (e.f) {
    const ft = top.addText(`Fut. ${sgn(e.f.pct)}${nf(e.f.pct, 1)}%`); ft.font = Font.semiboldSystemFont(9);
    ft.textColor = e.f.pct >= 0 ? GREEN : RED;
  } else if (e.q) {
    const lv = top.addText(nf(e.q.p, 0)); lv.font = Font.mediumSystemFont(9); lv.textColor = DIM;
  }

  // Zeile 2: Tagesänderung + Tagesverlauf
  const row = c.addStack(); row.layoutHorizontally(); row.centerAlignContent();
  if (!e.q) { const x = row.addText("–"); x.font = Font.boldRoundedSystemFont(17); x.textColor = Color.gray(); return; }
  const col = e.q.pct >= 0 ? GREEN : RED;
  const v = row.addText(`${sgn(e.q.pct)}${nf(e.q.pct, 2)}%`);
  v.font = Font.boldRoundedSystemFont(17); v.textColor = col; v.lineLimit = 1; v.minimumScaleFactor = 0.8;
  row.addSpacer();
  const img = row.addImage(spark(e.q.line, e.q.prev, lineW, 18, col)); img.imageSize = new Size(lineW, 18);
}

for (let r = 0; r < 3; r++) {
  const row = w.addStack(); row.layoutHorizontally();
  cell(row, data[r * 2]); row.addSpacer(16); cell(row, data[r * 2 + 1]);
  w.addSpacer(null);
}

const foot = w.addStack();
const fl = foot.addText("Tagesverlauf · - - Vortag · ● offen ○ zu"); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const fr = foot.addText(`Stand ${tf.string(new Date())}`); fr.font = Font.systemFont(9); fr.textColor = DIM;

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
