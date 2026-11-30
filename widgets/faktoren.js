// Was läuft gerade besser? – Faktor-Duelle, Scriptable Widget (groß empfohlen, mittel = 4 Duelle)
// Neutral, ohne Bezug zum eigenen Depot: Für jedes Duell steht, wer vorne liegt und um wie viel.
// Linie = Vorsprung der führenden Seite (steigt = Vorsprung wächst). Gestrichelt = Startwert.
//
// Parameter: Zeitraum "1m", "3m" (Standard) oder "6m"
// Quelle: Yahoo Finance (US-ETFs als Stellvertreter für die Faktoren)

const DUELS = [
  { a: "IWF",  b: "IWD",  left: "Wachstum",  right: "Value",      label: "WACHSTUM VS. VALUE", risk: true },
  { a: "MTUM", b: "SPY",  left: "Momentum",  right: "Markt",      label: "MOMENTUM VS. MARKT", risk: true },
  { a: "RSP",  b: "SPY",  left: "Breite", right: "Mega", leftLong: "breiten Markt", rightLong: "Mega-Caps", label: "GLEICH- VS. MARKTGEWICHT" },
  { a: "IWM",  b: "SPY",  left: "Klein", right: "Groß", leftLong: "Nebenwerte", rightLong: "Standardwerte", label: "KLEIN VS. GROSS", risk: true },
  { a: "XLY",  b: "XLP",  left: "Zyklisch",  right: "Defensiv",   label: "ZYKLISCH VS. DEFENSIV", risk: true },
  { a: "SPY",  b: "ACWX", left: "USA",       right: "Welt", rightLong: "Welt ex USA", label: "USA VS. REST DER WELT" },
];
const PER = { "1m": ["1mo", "1 Monat"], "3m": ["3mo", "3 Monate"], "6m": ["6mo", "6 Monate"] };
const [RANGE, PLABEL] = PER[(args.widgetParameter || "3m").toLowerCase().trim()] || PER["3m"];

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const GREY = new Color("#8E8E93"), DIM = new Color("#636366");
// Führende Seite weiß, unterlegene grau; Linie und Wert in einer ruhigen Farbe (keine Wertung)
const ACCENT = new Color("#64D2FF"), WHITE = Color.white();
// risk: true = linke Seite offensiv, rechte defensiv → zählt für die Zusammenfassung oben
const nf = (x, d = 1) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });

const cache = {};
function series(sym) {
  if (!cache[sym]) cache[sym] = (async () => {
    const r = new Request(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=${RANGE}&interval=1d`);
    r.headers = { "User-Agent": UA, "Accept": "application/json" }; r.timeoutInterval = 15;
    const res = (await r.loadJSON()).chart.result[0], map = {};
    res.timestamp.forEach((t, i) => {
      const c = res.indicators.quote[0].close[i];
      if (c != null) map[new Date(t * 1000).toISOString().slice(0, 10)] = c;
    });
    const days = Object.keys(map).sort();
    map[days[days.length - 1]] = res.meta.regularMarketPrice;   // letzter Punkt = aktueller Kurs
    return map;
  })();
  return cache[sym];
}

async function duel(d) {
  try {
    const [A, B] = await Promise.all([series(d.a), series(d.b)]);
    const days = Object.keys(A).filter(x => B[x] != null).sort();
    const r = days.map(x => A[x] / B[x]);
    const ch = (r[r.length - 1] / r[0] - 1) * 100;
    // Linie immer aus Sicht der führenden Seite: steigt = Vorsprung wächst (passt zum +%)
    const lead = ch >= 0 ? r : r.map(x => 1 / x);
    return { ...d, r: lead, ch: ch >= 0 ? ch : (lead[lead.length - 1] / lead[0] - 1) * 100 * -1 };
  } catch (e) { return { ...d, error: true }; }
}

function spark(values, w, h, color) {
  const dc = new DrawContext();
  dc.size = new Size(w, h); dc.opaque = false; dc.respectScreenScale = true;
  if (values && values.length > 1) {
    const min = Math.min(...values), max = Math.max(...values), rng = max - min || 1;
    const y = v => h - 2 - (v - min) / rng * (h - 4);
    const y0 = y(values[0]);
    for (let x = 0; x < w; x += 6) {
      const p = new Path(); p.move(new Point(x, y0)); p.addLine(new Point(Math.min(x + 3, w), y0));
      dc.addPath(p); dc.setStrokeColor(new Color("#8E8E93", 0.5)); dc.setLineWidth(1); dc.strokePath();
    }
    const p = new Path();
    values.forEach((v, i) => { const pt = new Point(i / (values.length - 1) * w, y(v)); i === 0 ? p.move(pt) : p.addLine(pt); });
    dc.addPath(p); dc.setStrokeColor(color); dc.setLineWidth(2); dc.strokePath();
  }
  return dc.getImage();
}

const fam = config.widgetFamily || "large";
const all = await Promise.all(DUELS.map(duel));
const data = fam === "large" || fam === "extraLarge" ? all : all.filter(d => d.risk);

// Zusammenfassung: wie viele der offensiv/defensiv-Duelle führt die defensive Seite?
const riskD = all.filter(d => d.risk && !d.error);
const def = riskD.filter(d => d.ch < 0).length, n = riskD.length;
const mood = n === 0 ? "" : def === n ? "Markt defensiv" : def === 0 ? "Markt offensiv"
  : def > n / 2 ? "eher defensiv" : def < n / 2 ? "eher offensiv" : "gemischt";

const w = new ListWidget();
const bg = new LinearGradient();
bg.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bg.locations = [0, 1];
w.backgroundGradient = bg;
w.setPadding(12, 14, 10, 14);
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
w.url = URLScheme.forRunningScript();

const head = w.addStack();
head.centerAlignContent();
const ht = head.addText(`WAS LÄUFT BESSER? · ${PLABEL.toUpperCase()}`); ht.font = Font.semiboldSystemFont(10); ht.textColor = GREY;
head.addSpacer();
if (n) { const hm = head.addText(`${mood} · ${def} von ${n} defensiv`); hm.font = Font.semiboldSystemFont(11); hm.textColor = WHITE; }
w.addSpacer(null);

const big = fam === "large" || fam === "extraLarge";
data.forEach(e => {
  const row = w.addStack(); row.layoutHorizontally(); row.centerAlignContent();
  const left = row.addStack(); left.layoutVertically();
  if (big) { const l = left.addText(e.label); l.font = Font.semiboldSystemFont(9); l.textColor = GREY; l.lineLimit = 1; }

  if (e.error) {
    const x = left.addText("keine Daten"); x.font = Font.semiboldSystemFont(13); x.textColor = GREY;
  } else {
    const leftWins = e.ch >= 0;
    const col = ACCENT;
    // Führende Seite hell und farbig, unterlegene Seite grau
    const st = left.addStack(); st.layoutHorizontally(); st.bottomAlignContent();
    const a = st.addText(e.left); a.font = Font.semiboldSystemFont(big ? 14 : 12); a.textColor = leftWins ? WHITE : DIM; a.lineLimit = 1;
    const vs = st.addText("  vs.  "); vs.font = Font.systemFont(big ? 11 : 10); vs.textColor = DIM;
    const b = st.addText(e.right); b.font = Font.semiboldSystemFont(big ? 14 : 12); b.textColor = leftWins ? DIM : WHITE; b.lineLimit = 1;

    row.addSpacer();
    if (big) { const img = row.addImage(spark(e.r, 70, 22, col)); img.imageSize = new Size(70, 22); row.addSpacer(10); }

    const right = row.addStack(); right.layoutVertically(); right.size = new Size(big ? 82 : 74, 0);
    const v = right.addText(`+${nf(Math.abs(e.ch))}%`);
    v.font = Font.boldRoundedSystemFont(big ? 17 : 14); v.textColor = col; v.rightAlignText(); v.lineLimit = 1;
    const who = right.addText(`für ${leftWins ? (e.leftLong || e.left) : (e.rightLong || e.right)}`);
    who.font = Font.mediumSystemFont(9); who.textColor = GREY; who.rightAlignText(); who.lineLimit = 1; who.minimumScaleFactor = 0.7;
  }
  w.addSpacer(null);
});

const foot = w.addStack();
const fl = foot.addText(`Vorsprung über ${PLABEL} · Linie = Vorsprung des Führenden`); fl.font = Font.systemFont(9); fl.textColor = DIM;
foot.addSpacer();
const tf = new DateFormatter(); tf.useShortTimeStyle();
const fr = foot.addText(`Stand ${tf.string(new Date())}`); fr.font = Font.systemFont(9); fr.textColor = DIM;

if (config.runsInWidget) Script.setWidget(w);
else if (big) await w.presentLarge(); else await w.presentMedium();
Script.complete();
