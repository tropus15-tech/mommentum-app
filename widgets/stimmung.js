// Stimmung – großes Scriptable-Widget
// Oben: CNN Fear & Greed mit allen 7 Teilindikatoren (je 0–100)
// Unten: AAII Sentiment Survey (wöchentliche Umfrage unter US-Privatanlegern, seit 1987)
// Quellen: production.dataviz.cnn.io (Fear & Greed), www.aaii.com/sentimentsurvey (AAII)

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const GREY = new Color("#8E8E93"), DIM = new Color("#636366"), WHITE = Color.white();
const GREEN = new Color("#30D158"), RED = new Color("#FF453A"), YELLOW = new Color("#FFD60A");
const nf = (x, d = 1) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });

const DE = { "extreme fear": "Extreme Angst", "fear": "Angst", "neutral": "Neutral", "greed": "Gier", "extreme greed": "Extreme Gier" };
const PARTS = [
  ["market_momentum_sp500", "Momentum S&P 500"],
  ["stock_price_strength", "Kursstärke (Hochs/Tiefs)"],
  ["stock_price_breadth", "Marktbreite"],
  ["put_call_options", "Put/Call-Verhältnis"],
  ["market_volatility_vix", "Volatilität (VIX)"],
  ["safe_haven_demand", "Sichere Häfen"],
  ["junk_bond_demand", "Ramschanleihen"],
];

function fgColor(s) {
  if (s == null) return Color.gray();
  if (s < 25) return RED;
  if (s < 45) return new Color("#FF9F0A");
  if (s < 55) return YELLOW;
  if (s < 75) return new Color("#A8D930");
  return GREEN;
}

async function getFG() {
  try {
    const r = new Request("https://production.dataviz.cnn.io/index/fearandgreed/graphdata");
    r.headers = { "User-Agent": UA, "Accept": "application/json", "Referer": "https://edition.cnn.com/", "Origin": "https://edition.cnn.com" };
    r.timeoutInterval = 15;
    return await r.loadJSON();
  } catch (e) { return null; }
}

// AAII: Zahlen aus dem Seitentext lesen (Text nach "Bullish"/"Neutral"/"Bearish")
function parseAAII(raw) {
  const txt = raw.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const grab = label => {
    const m = new RegExp(label + "\\s*([0-9]{1,2}\\.[0-9])\\s*%\\s*(?:Avg\\s*([0-9]{1,2}\\.[0-9])\\s*%)?", "i").exec(txt);
    return m ? { v: parseFloat(m[1]), avg: m[2] ? parseFloat(m[2]) : null } : null;
  };
  const bull = grab("Bullish"), neu = grab("Neutral"), bear = grab("Bearish");
  const week = /Week ending ([A-Za-z]+ [0-9]{1,2}, [0-9]{4})/i.exec(txt);
  return bull && neu && bear ? { bull, neu, bear, week: week ? week[1] : null } : null;
}

const AAII_URL = "https://www.aaii.com/sentimentsurvey";
const fmA = FileManager.local();
const aaiiCache = fmA.joinPath(fmA.documentsDirectory(), "aaii-cache.json");
let aaiiDebug = [];

async function getAAII() {
  // 1) einfacher Abruf der Seite
  try {
    const r = new Request(AAII_URL);
    r.headers = { "User-Agent": UA, "Accept": "text/html" }; r.timeoutInterval = 15;
    const html = await r.loadString();
    aaiiDebug.push(`Abruf: HTTP ${r.response && r.response.statusCode}, ${html.length} Zeichen`);
    const a = parseAAII(html);
    if (a) return a;
  } catch (e) { aaiiDebug.push("Abruf: " + e); }
  // 2) Seite wie ein Browser laden (führt JavaScript aus), dann Text auslesen
  try {
    const wv = new WebView();
    await wv.loadURL(AAII_URL);
    for (let i = 0; i < 6; i++) {
      const text = await wv.evaluateJavaScript("document.body ? document.body.innerText : ''");
      const a = parseAAII(String(text || ""));
      if (a) { aaiiDebug.push("WebView: ok"); return a; }
      await new Promise(res => Timer.schedule(1000, false, res));
    }
    aaiiDebug.push("WebView: keine Zahlen gefunden");
  } catch (e) { aaiiDebug.push("WebView: " + e); }
  return null;
}

// Wochenwerte zwischenspeichern: schlägt der Abruf fehl, gelten die letzten Werte weiter
async function getAAIICached() {
  const live = await getAAII();
  if (live) { fmA.writeString(aaiiCache, JSON.stringify({ ...live, saved: Date.now() })); return live; }
  try { if (fmA.fileExists(aaiiCache)) return { ...JSON.parse(fmA.readString(aaiiCache)), cached: true }; } catch (e) {}
  return null;
}

function bar(score, w, h, color) {
  const d = new DrawContext(); d.size = new Size(w, h); d.opaque = false; d.respectScreenScale = true;
  const bg = new Path(); bg.addRoundedRect(new Rect(0, 0, w, h), h / 2, h / 2); d.addPath(bg); d.setFillColor(new Color("#2C2C2E")); d.fillPath();
  if (score != null) {
    const p = new Path(); p.addRoundedRect(new Rect(0, 0, Math.max(h, w * score / 100), h), h / 2, h / 2); d.addPath(p); d.setFillColor(color); d.fillPath();
  }
  return d.getImage();
}

// gestapelter Balken Bullen | Neutral | Bären
function stack(a, w, h) {
  const d = new DrawContext(); d.size = new Size(w, h); d.opaque = false; d.respectScreenScale = true;
  const tot = a.bull.v + a.neu.v + a.bear.v || 100;
  let x = 0;
  [[a.bull.v, GREEN], [a.neu.v, new Color("#8E8E93")], [a.bear.v, RED]].forEach(([v, c]) => {
    const wd = w * v / tot; d.setFillColor(c); d.fillRect(new Rect(x, 0, wd - 1, h)); x += wd;
  });
  return d.getImage();
}

const [fg, aaii] = await Promise.all([getFG(), getAAIICached()]);

const w = new ListWidget();
const bg = new LinearGradient();
bg.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bg.locations = [0, 1];
w.backgroundGradient = bg;
w.setPadding(12, 14, 10, 14);
w.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
w.url = URLScheme.forRunningScript();

const sw = Math.min(Device.screenSize().width, Device.screenSize().height);
const W = Math.floor(sw * 0.845 - 28);

// ---------- Fear & Greed ----------
const head = w.addStack(); head.centerAlignContent();
const ht = head.addText("FEAR & GREED IM DETAIL"); ht.font = Font.semiboldSystemFont(11); ht.textColor = GREY;
head.addSpacer();
if (fg && fg.fear_and_greed) {
  const s = Math.round(fg.fear_and_greed.score);
  const v = head.addText(`${s} · ${DE[fg.fear_and_greed.rating] || fg.fear_and_greed.rating}`);
  v.font = Font.boldRoundedSystemFont(15); v.textColor = fgColor(s);
}
w.addSpacer(8);

const labelW = Math.floor(W * 0.42), rateW = 84, barW = Math.max(40, W - labelW - rateW - 12);
PARTS.forEach(([key, label]) => {
  const part = fg && fg[key];
  const s = part && part.score != null ? Math.round(part.score) : null;
  const row = w.addStack(); row.layoutHorizontally(); row.centerAlignContent();
  const ls = row.addStack(); ls.size = new Size(labelW, 0);
  const l = ls.addText(label); l.font = Font.mediumSystemFont(12); l.textColor = WHITE; l.lineLimit = 1; l.minimumScaleFactor = 0.8;
  ls.addSpacer();
  row.addSpacer(6);
  const img = row.addImage(bar(s, barW, 7, fgColor(s))); img.imageSize = new Size(barW, 7);
  row.addSpacer(6);
  const rs = row.addStack(); rs.size = new Size(rateW, 0); rs.addSpacer();
  const r = rs.addText(s == null ? "–" : (DE[part.rating] || part.rating)); r.font = Font.semiboldSystemFont(11); r.textColor = fgColor(s); r.lineLimit = 1; r.minimumScaleFactor = 0.8;
  w.addSpacer(null);
});

// Trennlinie
const sep = w.addStack(); sep.size = new Size(W, 1); sep.backgroundColor = new Color("#3A3A3C");
w.addSpacer(null);

// ---------- AAII ----------
const ah = w.addStack(); ah.centerAlignContent();
const at = ah.addText("AAII-UMFRAGE · US-PRIVATANLEGER"); at.font = Font.semiboldSystemFont(11); at.textColor = GREY;
ah.addSpacer();
if (aaii && aaii.week) {
  const d = new Date(aaii.week);
  const df = new DateFormatter(); df.dateFormat = "dd.MM.";
  const wk = ah.addText(isNaN(d) ? aaii.week : `Woche bis ${df.string(d)}`); wk.font = Font.mediumSystemFont(10); wk.textColor = DIM;
}
w.addSpacer(6);

if (!aaii) {
  const x = w.addText("AAII-Daten nicht abrufbar"); x.font = Font.mediumSystemFont(12); x.textColor = GREY;
} else {
  const cols = w.addStack(); cols.layoutHorizontally();
  [["BULLEN", aaii.bull, GREEN], ["NEUTRAL", aaii.neu, GREY], ["BÄREN", aaii.bear, RED]].forEach(([n, x, c], i) => {
    const s = cols.addStack(); s.layoutVertically(); s.size = new Size(Math.floor((W - 16) / 3), 0);
    const l = s.addText(n); l.font = Font.semiboldSystemFont(10); l.textColor = c;
    const v = s.addText(`${nf(x.v)}%`); v.font = Font.boldRoundedSystemFont(20); v.textColor = WHITE;
    if (x.avg != null) {
      const diff = x.v - x.avg;
      const a = s.addText(`Ø ${nf(x.avg)}% · ${diff >= 0 ? "+" : ""}${nf(diff)}`); a.font = Font.mediumSystemFont(10); a.textColor = GREY;
    }
    if (i < 2) cols.addSpacer(8);
  });
  w.addSpacer(6);
  const img = w.addImage(stack(aaii, W, 6)); img.imageSize = new Size(W, 6);
  w.addSpacer(4);
  // nur Fakten: aktueller Abstand Bullen − Bären vs. langjähriger Durchschnitt (laut AAII), keine Wertung
  const spread = aaii.bull.v - aaii.bear.v;
  const avgSpread = aaii.bull.avg != null && aaii.bear.avg != null ? aaii.bull.avg - aaii.bear.avg : null;
  const sp = w.addText(`Bullen − Bären: ${spread >= 0 ? "+" : ""}${nf(spread)} Pkt`
    + (avgSpread != null ? ` · Ø seit 1987: ${avgSpread >= 0 ? "+" : ""}${nf(avgSpread)} Pkt` : ""));
  sp.font = Font.semiboldSystemFont(11); sp.textColor = WHITE; sp.lineLimit = 1; sp.minimumScaleFactor = 0.7;
}

w.addSpacer(null);
const foot = w.addStack();
const fl = foot.addText("CNN Fear & Greed · AAII (wöchentlich, donnerstags)"); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const fr = foot.addText(`Stand ${tf.string(new Date())}`); fr.font = Font.systemFont(9); fr.textColor = DIM;

if (!config.runsInWidget && (!aaii || aaii.cached)) {
  const al = new Alert(); al.title = "AAII-Diagnose"; al.message = aaiiDebug.join("\n") || "–"; al.addAction("OK"); await al.present();
}
if (config.runsInWidget) Script.setWidget(w);
else await w.presentLarge();
Script.complete();
