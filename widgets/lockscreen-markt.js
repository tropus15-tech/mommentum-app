// Sperrbildschirm-Widget: VIX · Fear & Greed · größter ETF-Rücksetzer (Scriptable)
//
// Formate (Sperrbildschirm anpassen → Widgets → Scriptable):
//   rund       → Ringanzeige. Parameter "fg" (Standard) oder "vix"
//   rechteckig → VIX + F&G + ETF mit dem größten Abstand zum Allzeithoch
//   über der Uhr (inline) → "VIX 22,1 · F&G 31 Angst"
// Teilt sich den ATH-Cache mit dem ETF-Widget (etf-ath-drawdown.js).

const ETFS = [
  ["VWCE.DE", "All-World"], ["SXR8.DE", "S&P 500"], ["XNAS.DE", "Nasdaq"],
  ["QDVE.DE", "S&P IT"], ["XDEM.DE", "Momentum"], ["VDIV.DE", "Dividende"],
];
const ATH_CACHE_HOURS = 12;
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const fam = config.widgetFamily || "accessoryRectangular";
const param = (args.widgetParameter || "fg").toLowerCase().trim();
const nf = (x, d) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const fgDE = { "extreme fear": "Extreme Angst", "fear": "Angst", "neutral": "Neutral", "greed": "Gier", "extreme greed": "Extreme Gier" };

async function getJSON(url, headers = {}) {
  const r = new Request(url);
  r.headers = { "User-Agent": UA, "Accept": "application/json", ...headers };
  r.timeoutInterval = 15;
  return await r.loadJSON();
}

async function getVIX() {
  try {
    const m = (await getJSON("https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?range=5d&interval=1d")).chart.result[0].meta;
    return { v: m.regularMarketPrice, chg: m.regularMarketChangePercent };
  } catch (e) { return null; }
}

async function getFG() {
  try {
    const f = (await getJSON("https://production.dataviz.cnn.io/index/fearandgreed/graphdata",
      { "Referer": "https://edition.cnn.com/", "Origin": "https://edition.cnn.com" })).fear_and_greed;
    return { v: Math.round(f.score), r: fgDE[f.rating] || f.rating };
  } catch (e) { return null; }
}

// --- ETF-Rücksetzer (gleicher Cache wie im ETF-Widget) ---
const fm = FileManager.local();
const cacheDir = fm.joinPath(fm.cacheDirectory(), "etf-ath");
if (!fm.fileExists(cacheDir)) fm.createDirectory(cacheDir);
const cPath = s => fm.joinPath(cacheDir, s.replace(/[^A-Z0-9.]/g, "_") + ".json");

async function drawdown([sym, name]) {
  try {
    let c = null;
    try { if (fm.fileExists(cPath(sym))) c = JSON.parse(fm.readString(cPath(sym))); } catch (e) {}
    if (!c || Date.now() - c.fetched > ATH_CACHE_HOURS * 3600 * 1000) {
      const now = Math.floor(Date.now() / 1000);
      const r = (await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?period1=0&period2=${now}&interval=1d`)).chart.result[0];
      const cl = r.indicators.quote[0].close, ts = r.timestamp;
      let ath = -Infinity, athTs = null;
      cl.forEach((x, i) => { if (x != null && x > ath) { ath = x; athTs = ts[i]; } });
      c = { ath, athTs, fetched: Date.now() };
      fm.writeString(cPath(sym), JSON.stringify(c));
    }
    const m = (await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=1d&interval=1d`)).chart.result[0].meta;
    return { name, dd: (m.regularMarketPrice / Math.max(c.ath, m.regularMarketPrice) - 1) * 100 };
  } catch (e) { return null; }
}

// --- Ringanzeige für das runde Format ---
function gauge(value, min, max, text, label) {
  const S = 120, d = new DrawContext();
  d.size = new Size(S, S); d.opaque = false; d.respectScreenScale = true;
  const cx = S / 2, cy = S / 2, r = 50, start = 135, sweep = 270;
  const arc = (from, to, color, width) => {
    const p = new Path();
    for (let a = from; a <= to; a += 3) {
      const rad = a * Math.PI / 180, pt = new Point(cx + r * Math.cos(rad), cy + r * Math.sin(rad));
      a === from ? p.move(pt) : p.addLine(pt);
    }
    d.addPath(p); d.setStrokeColor(color); d.setLineWidth(width); d.strokePath();
  };
  arc(start, start + sweep, new Color("#FFFFFF", 0.25), 10);
  if (value != null) {
    const f = Math.max(0, Math.min(1, (value - min) / (max - min)));
    arc(start, start + Math.max(3, sweep * f), Color.white(), 10);
  }
  d.setTextAlignedCenter();
  d.setTextColor(Color.white());
  d.setFont(Font.boldRoundedSystemFont(36));
  d.drawTextInRect(text, new Rect(0, 30, S, 46));
  d.setFont(Font.semiboldSystemFont(16));
  d.drawTextInRect(label, new Rect(0, 84, S, 22));
  return d.getImage();
}

// --- Aufbau ---
const w = new ListWidget();
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
w.url = URLScheme.forRunningScript();

if (fam === "accessoryCircular") {
  w.setPadding(0, 0, 0, 0);
  if (param === "vix") {
    const v = await getVIX();
    w.addImage(gauge(v?.v, 10, 40, v ? nf(v.v, 0) : "–", "VIX")).centerAlignImage();
  } else {
    const f = await getFG();
    w.addImage(gauge(f?.v, 0, 100, f ? String(f.v) : "–", "F&G")).centerAlignImage();
  }

} else if (fam === "accessoryInline") {
  const [v, f] = await Promise.all([getVIX(), getFG()]);
  w.addText(`VIX ${v ? nf(v.v, 1) : "–"} · F&G ${f ? `${f.v} ${f.r}` : "–"}`);

} else {
  // rechteckig
  const [v, f, ...dds] = await Promise.all([getVIX(), getFG(), ...ETFS.map(drawdown)]);
  const worst = dds.filter(Boolean).sort((a, b) => a.dd - b.dd)[0];
  w.setPadding(2, 4, 2, 4);

  const top = w.addStack(); top.layoutHorizontally(); top.bottomAlignContent();
  const cell = (label, val) => {
    const s = top.addStack(); s.layoutHorizontally(); s.bottomAlignContent();
    const l = s.addText(label + " "); l.font = Font.semiboldSystemFont(11); l.textOpacity = 0.7;
    const t = s.addText(val); t.font = Font.boldRoundedSystemFont(20);
  };
  cell("VIX", v ? nf(v.v, 1) : "–");
  top.addSpacer();
  cell("F&G", f ? String(f.v) : "–");

  const sub = w.addText(
    `${v ? `VIX ${v.chg >= 0 ? "+" : ""}${nf(v.chg, 1)}%` : ""}${v && f ? " · " : ""}${f ? f.r : ""}`);
  sub.font = Font.mediumSystemFont(11); sub.textOpacity = 0.8; sub.lineLimit = 1;

  const dd = w.addText(worst ? `${worst.name} ${nf(worst.dd, 1)}% vom ATH` : "ETF-Daten fehlen");
  dd.font = Font.semiboldSystemFont(12); dd.lineLimit = 1; dd.minimumScaleFactor = 0.8;
}

if (config.runsInWidget) Script.setWidget(w);
else if (fam === "accessoryCircular") await w.presentAccessoryCircular();
else if (fam === "accessoryInline") await w.presentAccessoryInline();
else await w.presentAccessoryRectangular();
Script.complete();
