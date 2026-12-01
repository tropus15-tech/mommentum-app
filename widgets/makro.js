// Makro – großes Scriptable-Widget (3 × 3) im Stil der VIX- und ETF-Widgets
//   EUR/USD   · US-Rendite 10 J. · Zinskurve 10J–2J
//   HY-Spread · Öl (Brent)       · Kupfer
//   Gold      · Silber           · Bitcoin
//
// Farbregel (einheitlich, ohne Bezug zum eigenen Depot):
//   grün/rot = Tendenz der Bewegung für Aktien allgemein (US-Zins, Zinskurve, Spread, Öl, Kupfer)
//   weiß ▲▼  = kein eindeutiger Effekt auf Aktien → keine Wertung (EUR/USD, Gold, Silber, Bitcoin)
// Linien: Verlauf 1 Monat. Quellen: Yahoo Finance; FRED (BAMLH0A0HYM2, T10Y2Y – 1 Handelstag Verzug)

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const GREY = new Color("#8E8E93"), DIM = new Color("#636366"), LINE = new Color("#8E8E93");
const GREEN = new Color("#30D158"), RED = new Color("#FF453A"), ORANGE = new Color("#FF9F0A"), WHITE = Color.white();

const nf = (x, d) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const sign = x => (x >= 0 ? "+" : "");
const arrow = x => (x > 0 ? "▲" : x < 0 ? "▼" : "■");

async function yahoo(sym) {
  try {
    const r = new Request(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1mo&interval=1d`);
    r.headers = { "User-Agent": UA, "Accept": "application/json" }; r.timeoutInterval = 15;
    const res = (await r.loadJSON()).chart.result[0], m = res.meta;
    const price = m.regularMarketPrice, pct = m.regularMarketChangePercent ?? 0;
    const closes = (res.indicators.quote[0].close || []).filter(x => x != null);
    return { price, pct, abs: price - price / (1 + pct / 100), series: [...closes.slice(0, -1), price] };
  } catch (e) { return null; }
}

async function fred(id) {
  try {
    const r = new Request(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`);
    r.headers = { "User-Agent": UA }; r.timeoutInterval = 15;
    const rows = (await r.loadString()).trim().split("\n").slice(1)
      .map(l => l.trim().split(",")).filter(x => x[1] && !isNaN(parseFloat(x[1])));
    const v1 = parseFloat(rows[rows.length - 1][1]), v0 = parseFloat(rows[rows.length - 2][1]);
    return { value: v1, bp: Math.round((v1 - v0) * 100), series: rows.slice(-22).map(x => parseFloat(x[1])) };
  } catch (e) { return null; }
}

// Einordnung High-Yield-Spread (eigene Faustregel)
function hyClass(v) {
  if (v < 3) return GREEN;
  if (v < 4) return new Color("#FFD60A");
  if (v < 5) return ORANGE;
  return RED;
}

const [fx, tnx, curve, hy, oil, copper, gold, silver, btc] = await Promise.all([
  yahoo("EURUSD=X"), yahoo("^TNX"), fred("T10Y2Y"), fred("BAMLH0A0HYM2"),
  yahoo("BZ=F"), yahoo("HG=F"), yahoo("GC=F"), yahoo("SI=F"), yahoo("BTC-USD"),
]);

const w = new ListWidget();
const bg = new LinearGradient();
bg.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bg.locations = [0, 1];
w.backgroundGradient = bg;
w.setPadding(12, 14, 10, 14);
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
w.url = URLScheme.forRunningScript();

const sw = Math.min(Device.screenSize().width, Device.screenSize().height);
const GAP = 12, COLS = 3;
const cellW = Math.floor((sw * 0.845 - 28 - GAP * (COLS - 1)) / COLS);

function spark(values, wd, h, color) {
  const d = new DrawContext();
  d.size = new Size(wd, h); d.opaque = false; d.respectScreenScale = true;
  if (values && values.length > 1) {
    const min = Math.min(...values), max = Math.max(...values), rng = max - min || 1;
    const p = new Path();
    values.forEach((v, i) => {
      const pt = new Point(i / (values.length - 1) * wd, h - 1.5 - (v - min) / rng * (h - 3));
      i === 0 ? p.move(pt) : p.addLine(pt);
    });
    d.addPath(p); d.setStrokeColor(color); d.setLineWidth(2); d.strokePath();
  }
  return d.getImage();
}

// c = { label, value, valueColor, sub, subColor, series, lineColor }
function cell(parent, c) {
  const s = parent.addStack(); s.layoutVertically(); s.size = new Size(cellW, 0);
  const l = s.addText(c.label); l.font = Font.semiboldSystemFont(11); l.textColor = GREY; l.lineLimit = 1; l.minimumScaleFactor = 0.8;
  const v = s.addText(c.value); v.font = Font.boldRoundedSystemFont(24); v.textColor = c.valueColor || WHITE;
  v.lineLimit = 1; v.minimumScaleFactor = 0.7;
  const t = s.addText(c.sub); t.font = Font.boldRoundedSystemFont(14); t.textColor = c.subColor || GREY; t.lineLimit = 1; t.minimumScaleFactor = 0.8;
  if (c.series) {
    s.addSpacer(6);
    const img = s.addImage(spark(c.series, cellW, 30, c.lineColor || LINE)); img.imageSize = new Size(cellW, 30);
  }
}

const NA = label => ({ label, value: "–", valueColor: Color.gray(), sub: "keine Daten" });
// neutral: weiß, Pfeil, keine Wertung
// Änderungen, die gerundet 0 ergeben, neutral grau als „±0,0 %“ statt „-0,0 %“ in Rot/Grün
const flat = (x, pd) => Math.abs(x) < 0.5 * Math.pow(10, -pd);
const neutral = (q, label, d, pd = 1) => q ? { label, value: nf(q.price, d),
  sub: flat(q.pct, pd) ? `■ ±${nf(0, pd)}%` : `${arrow(q.pct)} ${sign(q.pct)}${nf(q.pct, pd)}%`,
  subColor: flat(q.pct, pd) ? GREY : WHITE, series: q.series } : NA(label);
// bewertet: steigt gut (upGood) oder schlecht für Aktien
const judged = (q, label, d, upGood) => q ? {
  label, value: nf(q.price, d), sub: flat(q.pct, 1) ? "±0,0%" : `${sign(q.pct)}${nf(q.pct, 1)}%`,
  subColor: flat(q.pct, 1) ? GREY : ((q.pct >= 0) === upGood ? GREEN : RED), series: q.series,
} : NA(label);

const cells = [
  neutral(fx, "EUR/USD", 4, 2),
  // steigende Rendite = Belastung für Aktien
  tnx ? { label: "US 10 J.", value: `${nf(tnx.price, 2)}%`, sub: `${sign(tnx.abs)}${Math.round(tnx.abs * 100)} bp`,
          subColor: tnx.abs <= 0 ? GREEN : RED, series: tnx.series } : NA("US 10 J."),
  // Zinskurve: steigt = normaler (gut), negativ = invertiert (Rezessionswarnung) → Wert orange
  curve ? { label: "ZINSKURVE 10–2", value: `${sign(curve.value)}${nf(curve.value, 2)}`, valueColor: curve.value < 0 ? ORANGE : WHITE,
            sub: `${curve.value < 0 ? "invertiert" : "normal"} · ${sign(curve.bp)}${curve.bp} bp`,
            subColor: curve.bp >= 0 ? GREEN : RED, series: curve.series } : NA("ZINSKURVE 10–2"),

  // Spread: Wertfarbe = Stufe; steigt = mehr Stress
  hy ? { label: "HY-SPREAD", value: `${nf(hy.value, 2)}%`, valueColor: hyClass(hy.value), sub: `${sign(hy.bp)}${hy.bp} bp`,
         subColor: hy.bp <= 0 ? GREEN : RED, series: hy.series, lineColor: hyClass(hy.value) } : NA("HY-SPREAD"),
  judged(oil, "ÖL BRENT $", 2, false),     // steigt = Inflationsdruck
  judged(copper, "KUPFER $/lb", 2, true),  // steigt = Konjunktursignal

  neutral(gold, "GOLD $", 0),
  neutral(silver, "SILBER $", 2),
  neutral(btc, "BITCOIN $", 0),
];

for (let r = 0; r < 3; r++) {
  const row = w.addStack(); row.layoutHorizontally(); row.topAlignContent();
  for (let c = 0; c < COLS; c++) { cell(row, cells[r * COLS + c]); if (c < COLS - 1) row.addSpacer(GAP); }
  row.addSpacer();
  w.addSpacer(null);
}

const foot = w.addStack();
const fl = foot.addText("grün/rot = Tendenz für Aktien · ▲▼ neutral · 1 Monat"); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const ft = foot.addText(`Stand ${tf.string(new Date())}`); ft.font = Font.systemFont(9); ft.textColor = DIM;

if (config.runsInWidget) Script.setWidget(w);
else await w.presentLarge();
Script.complete();
