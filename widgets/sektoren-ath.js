// Welt-Sektoren vom Allzeithoch – Scriptable Widget (groß)
// 11 MSCI-World-Sektoren (Xtrackers 1C, Immobilien: iShares Developed Markets Property Yield),
// sortiert nach Abstand zum Allzeithoch (größter Rücksetzer oben) + Rendite 1 Jahr.
// Berechnung auf Gesamtrendite-Basis (dividendenbereinigte Kurse), alle in € über Xetra.
// Quelle: Yahoo Finance

const LIST = [
  ["XDWT.DE", "IT"], ["XWTS.DE", "Kommunikation"], ["XDWC.DE", "Zykl. Konsum"], ["XDWS.DE", "Basiskonsum"],
  ["XDWH.DE", "Gesundheit"], ["XDWF.DE", "Finanzen"], ["XDWI.DE", "Industrie"], ["XDW0.DE", "Energie"],
  ["XDWM.DE", "Rohstoffe"], ["XDWU.DE", "Versorger"], ["IQQ6.DE", "Immobilien"],
];
const TITLE = "WELT-SEKTOREN · ABSTAND ZUM ATH";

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

// Balken: Länge = Rücksetzer (Skala 0 bis −25 %)
function bar(dd, w, h) {
  const d = new DrawContext();
  d.size = new Size(w, h); d.opaque = false; d.respectScreenScale = true;
  const bg = new Path(); bg.addRoundedRect(new Rect(0, 0, w, h), h / 2, h / 2); d.addPath(bg); d.setFillColor(new Color("#2C2C2E")); d.fillPath();
  const f = Math.min(1, Math.abs(Math.min(0, dd)) / 25);
  if (f > 0) { const p = new Path(); p.addRoundedRect(new Rect(0, 0, Math.max(h, w * f), h), h / 2, h / 2); d.addPath(p); d.setFillColor(ddColor(dd)); d.fillPath(); }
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

const head = w.addStack(); head.centerAlignContent();
const ht = head.addText(TITLE); ht.font = Font.semiboldSystemFont(10); ht.textColor = GREY;
head.addSpacer();
const hy = head.addText("1 JAHR"); hy.font = Font.semiboldSystemFont(10); hy.textColor = GREY;
w.addSpacer(null);

const sw = Math.min(Device.screenSize().width, Device.screenSize().height);
const W = sw * 0.845 - 28;
const nameW = Math.floor(W * 0.34), valW = 62, yW = 58, barW = Math.max(40, Math.floor(W - nameW - valW - yW - 24));

data.forEach(e => {
  const row = w.addStack(); row.layoutHorizontally(); row.centerAlignContent();
  const n = row.addText(e.name); n.font = Font.semiboldSystemFont(14); n.textColor = Color.white(); n.lineLimit = 1; n.minimumScaleFactor = 0.8;
  row.addSpacer();
  if (e.error) {
    const x = row.addText("keine Daten"); x.font = Font.mediumSystemFont(12); x.textColor = GREY;
  } else {
    const img = row.addImage(bar(e.dd, barW, 6)); img.imageSize = new Size(barW, 6);
    row.addSpacer(8);
    const vs = row.addStack(); vs.size = new Size(valW, 0);
    vs.addSpacer();
    const v = vs.addText(e.dd > -0.05 ? "ATH" : `${nf(e.dd)}%`); v.font = Font.boldRoundedSystemFont(16); v.textColor = ddColor(e.dd);
    row.addSpacer(4);
    const ys = row.addStack(); ys.size = new Size(yW, 0);
    ys.addSpacer();
    const y = ys.addText(`${sgn(e.y1)}${nf(e.y1)}%`); y.font = Font.mediumSystemFont(12); y.textColor = e.y1 >= 0 ? GREEN : RED;
  }
  w.addSpacer(null);
});

const foot = w.addStack();
const fl = foot.addText("MSCI World · Gesamtrendite in € · größter Rücksetzer oben"); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const fr = foot.addText(`Stand ${tf.string(new Date())}`); fr.font = Font.systemFont(9); fr.textColor = DIM;

if (config.runsInWidget) Script.setWidget(w);
else await w.presentLarge();
Script.complete();
