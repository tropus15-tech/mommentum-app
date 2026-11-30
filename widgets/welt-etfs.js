// Welt-ETFs – Scriptable Widget (mittel)
// Oben der Gesamtmarkt (FTSE All-World), darunter MSCI World und die Regionen.
// Je ETF: Tagesänderung + Tagesverlauf (gestrichelt = Vortagesschluss) + seit Jahresbeginn.
// Alle Kurse in Euro von Xetra (thesaurierende ETFs, daher Rendite inkl. Dividenden).
// Quelle: Yahoo Finance

const TOP = { s: "VWCE.DE", n: "FTSE All-World" };
const PARTS = [
  { s: "EUNL.DE", n: "MSCI World" },
  { s: "SXR8.DE", n: "S&P 500" },
  { s: "LYP6.DE", n: "Stoxx Europe 600" },
  { s: "IS3N.DE", n: "Schwellenländer" },
];
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const GREY = new Color("#8E8E93"), DIM = new Color("#636366"), GREEN = new Color("#30D158"), RED = new Color("#FF453A");
const nf = (x, d) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = x => (x >= 0 ? "+" : "");

async function json(url) {
  const r = new Request(url);
  r.headers = { "User-Agent": UA, "Accept": "application/json" }; r.timeoutInterval = 15;
  return (await r.loadJSON()).chart.result[0];
}

async function load(sym) {
  try {
    const [d, y] = await Promise.all([
      json(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=1d&interval=5m`),
      json(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=ytd&interval=1d`),
    ]);
    const m = d.meta, pct = m.regularMarketChangePercent ?? 0;
    const reg = m.currentTradingPeriod && m.currentTradingPeriod.regular, now = Date.now() / 1000;
    return {
      p: m.regularMarketPrice, pct, prev: m.regularMarketPrice / (1 + pct / 100),
      line: (d.indicators.quote[0].close || []).filter(x => x != null),
      ytd: (y.meta.regularMarketPrice / y.meta.chartPreviousClose - 1) * 100,   // chartPreviousClose = letzter Schluss des Vorjahres
      open: !!reg && now >= reg.start && now <= reg.end,
    };
  } catch (e) { return null; }
}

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

const [top, ...parts] = await Promise.all([TOP, ...PARTS].map(async x => ({ ...x, q: await load(x.s) })));

const w = new ListWidget();
const bg = new LinearGradient();
bg.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bg.locations = [0, 1];
w.backgroundGradient = bg;
w.setPadding(10, 14, 8, 14);
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
w.url = URLScheme.forRunningScript();

const sw = Math.min(Device.screenSize().width, Device.screenSize().height);
const fullW = Math.floor(sw * 0.845 - 28);
const cellW = Math.floor((fullW - 16) / 2);

function cell(parent, e, width, big) {
  const c = parent.addStack(); c.layoutVertically(); c.size = new Size(width, 0);
  const t = c.addStack(); t.layoutHorizontally(); t.centerAlignContent();
  const n = t.addText(e.n.toUpperCase()); n.font = Font.semiboldSystemFont(10); n.textColor = GREY; n.lineLimit = 1;
  if (e.q) {
    t.addSpacer(4);
    const dot = t.addText(e.q.open ? "●" : "○"); dot.font = Font.systemFont(8); dot.textColor = e.q.open ? GREEN : DIM;
  }
  t.addSpacer();
  if (e.q) {
    const y = t.addText(`${big ? "seit 1.1. " : "YTD "}${sgn(e.q.ytd)}${nf(e.q.ytd, 1)}%`);
    y.font = Font.semiboldSystemFont(9); y.textColor = e.q.ytd >= 0 ? GREEN : RED; y.lineLimit = 1;
  }

  const row = c.addStack(); row.layoutHorizontally(); row.centerAlignContent();
  if (!e.q) { const x = row.addText("–"); x.font = Font.boldRoundedSystemFont(17); x.textColor = Color.gray(); return; }
  const col = e.q.pct >= 0 ? GREEN : RED;
  const v = row.addText(`${sgn(e.q.pct)}${nf(e.q.pct, 2)}%`);
  v.font = Font.boldRoundedSystemFont(big ? 20 : 17); v.textColor = col; v.lineLimit = 1; v.minimumScaleFactor = 0.8;
  if (big) {
    row.addSpacer(8);
    const pr = row.addText(`${nf(e.q.p, 2)} €`); pr.font = Font.mediumSystemFont(10); pr.textColor = DIM;
  }
  row.addSpacer();
  const lw = big ? Math.max(60, width - 190) : Math.max(40, width - 78);
  const img = row.addImage(spark(e.q.line, e.q.prev, lw, big ? 22 : 18, col)); img.imageSize = new Size(lw, big ? 22 : 18);
}

// Gesamtmarkt oben, volle Breite
const r0 = w.addStack(); cell(r0, top, fullW, true);
w.addSpacer(null);
// Trennlinie
const sep = w.addStack(); sep.size = new Size(fullW, 1); sep.backgroundColor = new Color("#3A3A3C");
w.addSpacer(null);
// Bausteine 2 × 2
for (let r = 0; r < 2; r++) {
  const row = w.addStack(); row.layoutHorizontally();
  cell(row, parts[r * 2], cellW, false); row.addSpacer(16); cell(row, parts[r * 2 + 1], cellW, false);
  w.addSpacer(null);
}

const foot = w.addStack();
const fl = foot.addText("Xetra · in € · Tagesverlauf · - - Vortag"); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const fr = foot.addText(`Stand ${tf.string(new Date())}`); fr.font = Font.systemFont(9); fr.textColor = DIM;

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
