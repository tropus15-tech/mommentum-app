// Sektor-Heatmap USA – Scriptable Widget (mittel)
// 11 S&P-500-Sektoren (SPDR-Sektor-ETFs), sortiert nach Performance, + S&P 500 als Vergleich (Kachel mit Rahmen)
// Parameter: leer = heute · "1m" = 1 Monat · "3m" = 3 Monate
// Quelle: Yahoo Finance

const SECTORS = [
  ["XLK", "Tech"], ["XLC", "Kommunik."], ["XLY", "Zykl. Konsum"], ["XLP", "Basiskonsum"],
  ["XLV", "Gesundheit"], ["XLF", "Finanzen"], ["XLI", "Industrie"], ["XLE", "Energie"],
  ["XLB", "Rohstoffe"], ["XLU", "Versorger"], ["XLRE", "Immobilien"],
];
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const P = (args.widgetParameter || "").toLowerCase().trim();
const PERIOD = { "1m": { range: "1mo", label: "1 MONAT", scale: 8 }, "3m": { range: "3mo", label: "3 MONATE", scale: 15 } }[P]
  || { range: "5d", label: "HEUTE", scale: 2.5 };   // scale = ab dieser Änderung (in %) volle Farbe

const nf = (x, d = 1) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = x => (x >= 0 ? "+" : "");

async function change(sym) {
  try {
    const r = new Request(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=${PERIOD.range}&interval=1d`);
    r.headers = { "User-Agent": UA, "Accept": "application/json" }; r.timeoutInterval = 15;
    const res = (await r.loadJSON()).chart.result[0], m = res.meta;
    if (PERIOD.range === "5d") return m.regularMarketChangePercent;
    const c = (res.indicators.quote[0].close || []).filter(x => x != null);
    return (m.regularMarketPrice / c[0] - 1) * 100;
  } catch (e) { return null; }
}

// Kachelfarbe: grün/rot, Intensität nach Stärke der Bewegung
function tileColor(v) {
  if (v == null) return new Color("#2C2C2E");
  const a = Math.min(1, Math.abs(v) / PERIOD.scale);
  return v >= 0 ? new Color("#30D158", 0.18 + 0.62 * a) : new Color("#FF453A", 0.18 + 0.62 * a);
}

const [spx, ...vals] = await Promise.all([change("SPY"), ...SECTORS.map(([s]) => change(s))]);
const data = SECTORS.map(([s, n], i) => ({ s, n, v: vals[i] }))
  .sort((a, b) => (b.v ?? -999) - (a.v ?? -999));

const w = new ListWidget();
const bg = new LinearGradient();
bg.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bg.locations = [0, 1];
w.backgroundGradient = bg;
w.setPadding(10, 12, 10, 12);
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
w.url = URLScheme.forRunningScript();

// Kopfzeile: Titel · S&P 500 als Vergleich · Uhrzeit
const head = w.addStack(); head.centerAlignContent();
const t = head.addText(`US-SEKTOREN · ${PERIOD.label}`); t.font = Font.semiboldSystemFont(10); t.textColor = new Color("#8E8E93");
head.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const ts = head.addText(tf.string(new Date())); ts.font = Font.mediumSystemFont(10); ts.textColor = new Color("#636366");
w.addSpacer(6);

// Raster 4 × 3: 11 Sektoren + S&P 500 als Vergleichskachel (Rahmen statt Füllung)
const sw = Math.min(Device.screenSize().width, Device.screenSize().height);
const W = sw * 0.845, H = W * 0.468;               // Größe des mittleren Widgets (geschätzt)
const gap = 4, cols = 4;
const tw = Math.floor((W - 24 - gap * (cols - 1)) / cols);
const th = Math.floor((H - 20 - 14 - 6 - gap * 2) / 3);

const cells = [...data, { n: "S&P 500", v: spx, bench: true }];
for (let r = 0; r < 3; r++) {
  const row = w.addStack(); row.layoutHorizontally();
  row.addSpacer();   // Raster mittig ausrichten
  for (let c = 0; c < cols; c++) {
    const e = cells[r * cols + c];
    if (!e) break;
    const tile = row.addStack(); tile.layoutVertically();
    tile.size = new Size(tw, th); tile.cornerRadius = 6;
    if (e.bench) {
      tile.borderWidth = 1.5;
      tile.borderColor = e.v == null ? new Color("#636366") : (e.v >= 0 ? new Color("#30D158") : new Color("#FF453A"));
      tile.backgroundColor = new Color("#1C1C1E");
    } else tile.backgroundColor = tileColor(e.v);
    tile.setPadding(4, 6, 4, 6);
    const n = tile.addText(e.n); n.font = Font.semiboldSystemFont(10); n.textColor = Color.white();
    n.lineLimit = 1; n.minimumScaleFactor = 0.8;
    tile.addSpacer();
    const v = tile.addText(e.v == null ? "–" : `${sgn(e.v)}${nf(e.v)}%`);
    v.font = Font.boldRoundedSystemFont(14); v.lineLimit = 1;
    v.textColor = e.bench && e.v != null ? (e.v >= 0 ? new Color("#30D158") : new Color("#FF453A")) : Color.white();
    if (c < cols - 1) row.addSpacer(gap);
  }
  row.addSpacer();
  if (r < 2) w.addSpacer(gap);
}

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
