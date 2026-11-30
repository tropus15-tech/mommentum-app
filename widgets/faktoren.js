// Faktor-Rotation – Scriptable Widget (mittel)
// Drei Verhältnisse über 3 Monate (Linie = Verhältnis der beiden Kurse):
//   Wachstum vs. Substanz   IWF / IWD   (Russell 1000 Growth / Value)
//   Momentum vs. Markt      MTUM / SPY
//   Gleich- vs. Marktgewicht RSP / SPY  (breiter Markt vs. Mega-Caps)
// Farbe = Wirkung auf dein Depot (Tech-, Momentum- und Mega-Cap-lastig): grün = Rückenwind
// Quelle: Yahoo Finance

const PAIRS = [
  { a: "IWF", b: "IWD", label: "WACHSTUM VS. SUBSTANZ", up: "Wachstum führt", down: "Substanz führt", goodWhenUp: true },
  { a: "MTUM", b: "SPY", label: "MOMENTUM VS. MARKT", up: "Momentum führt", down: "Momentum hinkt", goodWhenUp: true },
  { a: "RSP", b: "SPY", label: "GLEICH- VS. MARKTGEWICHT", up: "Breiter Markt führt", down: "Mega-Caps führen", goodWhenUp: false },
];
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const GREY = new Color("#8E8E93"), DIM = new Color("#636366"), GREEN = new Color("#30D158"), RED = new Color("#FF453A");
const nf = (x, d = 1) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = x => (x >= 0 ? "+" : "");

const cache = {};
async function series(sym) {
  if (cache[sym]) return cache[sym];
  cache[sym] = (async () => {
    const r = new Request(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=3mo&interval=1d`);
    r.headers = { "User-Agent": UA, "Accept": "application/json" }; r.timeoutInterval = 15;
    const res = (await r.loadJSON()).chart.result[0];
    const map = {};
    res.timestamp.forEach((t, i) => {
      const c = res.indicators.quote[0].close[i];
      if (c != null) map[new Date(t * 1000).toISOString().slice(0, 10)] = c;
    });
    // letzter Wert = aktueller Kurs
    const days = Object.keys(map).sort();
    map[days[days.length - 1]] = res.meta.regularMarketPrice;
    return map;
  })();
  return cache[sym];
}

async function ratio(p) {
  try {
    const [A, B] = await Promise.all([series(p.a), series(p.b)]);
    const days = Object.keys(A).filter(d => B[d] != null).sort();
    const r = days.map(d => A[d] / B[d]);
    const last = r[r.length - 1];
    const m1 = r[Math.max(0, r.length - 22)];
    return { ...p, r, ch3: (last / r[0] - 1) * 100, ch1: (last / m1 - 1) * 100 };
  } catch (e) { return { ...p, error: true }; }
}

function spark(values, w, h, color) {
  const d = new DrawContext();
  d.size = new Size(w, h); d.opaque = false; d.respectScreenScale = true;
  if (values && values.length > 1) {
    const min = Math.min(...values), max = Math.max(...values), rng = max - min || 1;
    // Mittellinie = Startwert (Verhältnis zu Beginn des Zeitraums)
    const y0 = h - 2 - (values[0] - min) / rng * (h - 4);
    for (let x = 0; x < w; x += 6) {
      const p = new Path(); p.move(new Point(x, y0)); p.addLine(new Point(Math.min(x + 3, w), y0));
      d.addPath(p); d.setStrokeColor(new Color("#8E8E93", 0.5)); d.setLineWidth(1); d.strokePath();
    }
    const p = new Path();
    values.forEach((v, i) => {
      const pt = new Point(i / (values.length - 1) * w, h - 2 - (v - min) / rng * (h - 4));
      i === 0 ? p.move(pt) : p.addLine(pt);
    });
    d.addPath(p); d.setStrokeColor(color); d.setLineWidth(2); d.strokePath();
  }
  return d.getImage();
}

const data = await Promise.all(PAIRS.map(ratio));

const w = new ListWidget();
const bg = new LinearGradient();
bg.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bg.locations = [0, 1];
w.backgroundGradient = bg;
w.setPadding(10, 14, 8, 14);
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
w.url = URLScheme.forRunningScript();

data.forEach((e, i) => {
  const row = w.addStack(); row.layoutHorizontally(); row.centerAlignContent();
  const left = row.addStack(); left.layoutVertically(); left.size = new Size(140, 0);
  const l = left.addText(e.label); l.font = Font.semiboldSystemFont(9); l.textColor = GREY; l.lineLimit = 1; l.minimumScaleFactor = 0.8;
  const good = e.error ? null : ((e.ch3 >= 0) === e.goodWhenUp);
  const col = e.error ? Color.gray() : (good ? GREEN : RED);
  const v = left.addText(e.error ? "keine Daten" : (e.ch3 >= 0 ? e.up : e.down));
  v.font = Font.semiboldSystemFont(13); v.textColor = Color.white(); v.lineLimit = 1; v.minimumScaleFactor = 0.8;

  row.addSpacer();
  if (!e.error) { const img = row.addImage(spark(e.r, 80, 24, col)); img.imageSize = new Size(80, 24); }
  row.addSpacer(10);

  const right = row.addStack(); right.layoutVertically(); right.size = new Size(58, 0);
  const big = right.addText(e.error ? "–" : `${sgn(e.ch3)}${nf(e.ch3)}%`);
  big.font = Font.boldRoundedSystemFont(16); big.textColor = col; big.rightAlignText(); big.lineLimit = 1; big.minimumScaleFactor = 0.8;
  const sm = right.addText(e.error ? "" : `1M ${sgn(e.ch1)}${nf(e.ch1)}%`);
  sm.font = Font.mediumSystemFont(9); sm.textColor = GREY; sm.rightAlignText();

  if (i < data.length - 1) w.addSpacer(null);
});

w.addSpacer(6);
const foot = w.addStack();
const fl = foot.addText("Verhältnis 3 Monate · grün = Rückenwind fürs Depot"); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const fr = foot.addText(`Stand ${tf.string(new Date())}`); fr.font = Font.systemFont(9); fr.textColor = DIM;

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
