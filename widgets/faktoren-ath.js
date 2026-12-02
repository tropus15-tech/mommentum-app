// Welt-Faktoren vom Allzeithoch – Scriptable Widget (groß)
// MSCI-World-Faktor-ETFs (Xtrackers/iShares, thesaurierend) + MSCI World als Vergleich,
// sortiert nach Abstand zum Allzeithoch. Kachel: Rücksetzer · Rendite 1 Jahr · ATH-Datum · Verlauf 6 Monate.
// Berechnung auf Gesamtrendite-Basis (dividendenbereinigte Kurse), alle in € über Xetra.
// Quelle: Yahoo Finance

const LIST = [
  ["XDEM.DE", "Momentum"], ["XDEV.DE", "Value"], ["XDEQ.DE", "Quality"],
  ["IUSN.DE", "Size (Small Caps)"], ["XDEB.DE", "Min. Volatilität"], ["EUNL.DE", "MSCI World"],
];
const BENCH = "MSCI World";

// ---------- gemeinsamer Teil (identisch in faktoren-ath.js) ----------
const ATH_CACHE_HOURS = 12;
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const GREY = new Color("#8E8E93"), DIM = new Color("#636366"), GREEN = new Color("#30D158"), RED = new Color("#FF453A");
const nf = (x, d = 1) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = x => (x >= 0 ? "+" : "");
const fm = FileManager.local();
const dir = fm.joinPath(fm.cacheDirectory(), "ath-total");
if (!fm.fileExists(dir)) fm.createDirectory(dir);

async function chart(sym, q) {
  const r = new Request(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?${q}&interval=1d&events=div`);
  r.headers = { "User-Agent": UA, "Accept": "application/json" }; r.timeoutInterval = 20;
  const res = (await r.loadJSON()).chart.result[0];
  const adj = (res.indicators.adjclose && res.indicators.adjclose[0].adjclose) || res.indicators.quote[0].close;
  return { ts: res.timestamp, adj, meta: res.meta };
}

async function load([sym, name]) {
  try {
    const p = fm.joinPath(dir, sym + ".json");
    let c = null;
    try { if (fm.fileExists(p)) c = JSON.parse(fm.readString(p)); } catch (e) {}
    if (!c || Date.now() - c.fetched > ATH_CACHE_HOURS * 3600 * 1000) {
      const h = await chart(sym, `period1=0&period2=${Math.floor(Date.now() / 1000)}`);
      let ath = -Infinity, athTs = null;
      h.adj.forEach((x, i) => { if (x != null && x > ath) { ath = x; athTs = h.ts[i]; } });
      c = { ath, athTs, fetched: Date.now() };
      fm.writeString(p, JSON.stringify(c));
    }
    const y = await chart(sym, "range=1y");
    const pts = y.adj.map((x, i) => [x, y.ts[i]]).filter(v => v[0] != null);
    const last = pts[pts.length - 1][0], first = pts[0][0];
    if (last > c.ath) { c.ath = last; c.athTs = pts[pts.length - 1][1]; fm.writeString(p, JSON.stringify(c)); }
    const half = pts.filter(v => v[1] >= pts[pts.length - 1][1] - 182 * 86400).map(v => v[0]);
    return { name, dd: (last / c.ath - 1) * 100, y1: (last / first - 1) * 100, athDate: new Date(c.athTs * 1000), line: half, ath: c.ath };
  } catch (e) { return { name, error: true }; }
}

function ddColor(dd) {
  if (dd == null) return Color.gray();
  if (dd > -2) return GREEN;
  if (dd > -5) return new Color("#A8D930");
  if (dd > -10) return new Color("#FFD60A");
  if (dd > -20) return new Color("#FF9F0A");
  return RED;
}
// ---------- Ende gemeinsamer Teil ----------

// Verlauf 6 Monate, feste Skala: oben ATH (gestrichelt), unten −25 %
function spark(values, ath, w, h, color) {
  const d = new DrawContext();
  d.size = new Size(w, h); d.opaque = false; d.respectScreenScale = true;
  if (!values || values.length < 2) return d.getImage();
  const max = Math.max(ath, ...values), min = Math.min(max * 0.75, ...values), rng = max - min || 1;
  const y = v => h - 2 - (v - min) / rng * (h - 4);
  d.setStrokeColor(new Color("#8E8E93", 0.6)); d.setLineWidth(1);
  for (let x = 0; x < w; x += 6) { const p = new Path(); p.move(new Point(x, y(max))); p.addLine(new Point(Math.min(x + 3, w), y(max))); d.addPath(p); d.strokePath(); }
  const p = new Path();
  values.forEach((v, i) => { const pt = new Point(i / (values.length - 1) * w, y(v)); i === 0 ? p.move(pt) : p.addLine(pt); });
  d.addPath(p); d.setStrokeColor(color); d.setLineWidth(2); d.strokePath();
  return d.getImage();
}

const data = (await Promise.all(LIST.map(load))).sort((a, b) => (a.error ? 1 : 0) - (b.error ? 1 : 0) || a.dd - b.dd);

const w = new ListWidget();
const bgc = new LinearGradient();
bgc.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bgc.locations = [0, 1];
w.backgroundGradient = bgc;
w.setPadding(12, 14, 10, 14);
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
w.url = URLScheme.forRunningScript();

const sw = Math.min(Device.screenSize().width, Device.screenSize().height);
const colGap = 16, cellW = Math.floor((sw * 0.845 - 28 - colGap) / 2);
const df = new DateFormatter(); df.dateFormat = "dd.MM.yy";

function tile(parent, e) {
  const t = parent.addStack(); t.layoutVertically(); t.size = new Size(cellW, 0);
  const l = t.addText(e.name.toUpperCase() + (e.name === BENCH ? " · VERGLEICH" : ""));
  l.font = Font.semiboldSystemFont(11); l.textColor = GREY; l.lineLimit = 1; l.minimumScaleFactor = 0.8;
  if (e.error) { const x = t.addText("keine Daten"); x.font = Font.mediumSystemFont(12); x.textColor = GREY; return; }
  const v = t.addText(e.dd > -0.05 ? "ATH" : `${nf(e.dd)}%`); v.font = Font.boldRoundedSystemFont(26); v.textColor = ddColor(e.dd);
  const sub = t.addStack(); sub.layoutHorizontally();
  const a = sub.addText(`1J ${sgn(e.y1)}${nf(e.y1)}%`); a.font = Font.boldRoundedSystemFont(12); a.textColor = e.y1 >= 0 ? GREEN : RED;
  const b = sub.addText(` · ATH ${df.string(e.athDate)}`); b.font = Font.mediumSystemFont(11); b.textColor = GREY; b.lineLimit = 1;
  t.addSpacer(5);
  const img = t.addImage(spark(e.line, e.ath, cellW, 30, ddColor(e.dd))); img.imageSize = new Size(cellW, 30);
}

for (let r = 0; r < 3; r++) {
  const row = w.addStack(); row.layoutHorizontally(); row.topAlignContent();
  tile(row, data[r * 2]); row.addSpacer(colGap); if (data[r * 2 + 1]) tile(row, data[r * 2 + 1]);
  row.addSpacer();
  w.addSpacer(null);
}

const foot = w.addStack();
const fl = foot.addText("Welt-Faktoren · Gesamtrendite in € · 6 Monate · - - ATH"); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const fr = foot.addText(`Stand ${tf.string(new Date())}`); fr.font = Font.systemFont(9); fr.textColor = DIM;

if (config.runsInWidget) Script.setWidget(w);
else await w.presentLarge();
Script.complete();
