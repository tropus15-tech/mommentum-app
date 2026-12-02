// Sparziel-Fortschritt mit Parqet-Daten – Scriptable Widget (klein oder mittel)
// Depotwert und Tagesänderung kommen live aus Parqet (Connect API, nur lesend) – keine Stückzahlen pflegen.
// Benötigt das Modul "parqet-login" (einmal starten, um Parqet zu verbinden).
// Prognose: Monate bis zum Ziel bei monatlicher Sparrate und angenommener Rendite (Zinseszins, monatlich)
//
// Einstellungen per Widget-Parameter, z. B.:  ziel=100000; rate=1600; rendite=6
// Mehrere Depots in Parqet werden zusammengezählt. Wert = ETFs + Cash (Verrechnungskonto), wie in Parqet.

const parqet = importModule('parqet-login');

const DEF = { ziel: 100000, rate: 1000, rendite: 6 };
const cfg = { ...DEF };
(args.widgetParameter || "").split(/[;,\n]/).forEach(kv => {
  const [k, v] = kv.split("=").map(x => x && x.trim().toLowerCase());
  if (k in cfg && v && !isNaN(parseFloat(v.replace(",", ".")))) cfg[k] = parseFloat(v.replace(",", "."));
});

const GREY = new Color("#8E8E93"), DIM = new Color("#636366"), GREEN = new Color("#30D158"), RED = new Color("#FF453A"), BLUE = new Color("#0A84FF");
const eur = x => x.toLocaleString("de-DE", { maximumFractionDigits: 0 }) + " €";

// Monate bis zum Ziel: FV(n) = PV·(1+i)^n + R·((1+i)^n − 1)/i
function monthsToGoal(pv, goal, rate, yearly) {
  if (pv >= goal) return 0;
  const i = Math.pow(1 + yearly / 100, 1 / 12) - 1;
  let v = pv;
  for (let n = 1; n <= 1200; n++) { v = v * (1 + i) + rate; if (v >= goal) return n; }
  return null;
}

let value = null, dayChg = null, cash = null, errMsg = "keine Daten";
try {
  const ids = ((await parqet.api('/portfolios')).items || []).map(p => p.id);
  if (!ids.length) throw new Error('Kein Depot freigegeben');
  // Zeitraum = heute (ab 0:00 Uhr) bis jetzt. Das relative Intervall "1d" umfasst laut Parqet-Daten
  // zwei Handelstage (ab Vorvortag), daher absolut – so stimmt "heute" mit der Parqet-App überein.
  const now = new Date(), pad = n => String(n).padStart(2, '0');
  const start = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T00:00:00.000Z`;
  const perf = await parqet.api('/performance', {
    portfolioIds: ids, currency: 'EUR',
    interval: { type: 'absolute', start, end: now.toISOString() },
  });
  const v = perf.performance && perf.performance.valuation;
  value = v.atIntervalEnd;
  // Cash = Verrechnungskonto (Positionen vom Typ "cash")
  cash = (perf.holdings || []).filter(h => h.asset && h.asset.type === 'cash')
    .reduce((sum, h) => sum + ((h.position && h.position.currentValue) || 0), 0);
  // Tagesgewinn wie in Parqet: Kursgewinne + realisierte Gewinne + Dividenden (ohne Einzahlungen/Käufe)
  const P = perf.performance, g = k => (P[k] && P[k].inInterval && Number(P[k].inInterval.gainNet)) || 0;
  dayChg = (P.unrealizedGains || P.realizedGains) ? g('unrealizedGains') + g('realizedGains') + g('dividends')
    : v.atIntervalEnd - v.atIntervalStart;
} catch (e) { errMsg = String(e.message || e); }

const fam = config.widgetFamily || "small";
const w = new ListWidget();
const bg = new LinearGradient();
bg.colors = [new Color("#1C1C1E"), new Color("#0B0B0C")]; bg.locations = [0, 1];
w.backgroundGradient = bg;
w.setPadding(12, 14, 10, 14);
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
w.url = URLScheme.forRunningScript();

const l = w.addText(`SPARZIEL ${eur(cfg.ziel)}`); l.font = Font.semiboldSystemFont(12); l.textColor = GREY; l.lineLimit = 1; l.minimumScaleFactor = 0.8;

if (value == null) {
  const e = w.addText(errMsg); e.font = Font.mediumSystemFont(12); e.textColor = RED; e.lineLimit = 3;
} else {
  const frac = Math.min(1, value / cfg.ziel);
  const v = w.addText(eur(value)); v.font = Font.boldRoundedSystemFont(fam === "small" ? 28 : 32); v.textColor = Color.white();
  v.lineLimit = 1; v.minimumScaleFactor = 0.7;
  const c = w.addText(`${dayChg >= 0 ? "+" : ""}${eur(dayChg)} heute`); c.font = Font.boldRoundedSystemFont(13);
  c.textColor = dayChg >= 0 ? GREEN : RED;
  w.addSpacer(8);

  // Fortschrittsbalken
  const bw = fam === "small" ? 130 : 300, bh = 12;
  const d = new DrawContext(); d.size = new Size(bw, bh); d.opaque = false; d.respectScreenScale = true;
  const bgp = new Path(); bgp.addRoundedRect(new Rect(0, 0, bw, bh), 6, 6); d.addPath(bgp); d.setFillColor(new Color("#3A3A3C")); d.fillPath();
  const fp = new Path(); fp.addRoundedRect(new Rect(0, 0, Math.max(bh, bw * frac), bh), 6, 6); d.addPath(fp); d.setFillColor(BLUE); d.fillPath();
  const img = w.addImage(d.getImage()); img.imageSize = new Size(bw, bh);
  w.addSpacer(3);
  const pr = w.addText(`${Math.round(frac * 100)} % erreicht · fehlen ${eur(Math.max(0, cfg.ziel - value))}`);
  pr.font = Font.mediumSystemFont(12); pr.textColor = GREY; pr.lineLimit = 1; pr.minimumScaleFactor = 0.7;
  if (cash != null) {
    const pct = value ? cash / value * 100 : 0;
    const cs = w.addText(`davon Cash ${eur(cash)} (${pct.toLocaleString("de-DE", { maximumFractionDigits: 1 })} %)`);
    cs.font = Font.mediumSystemFont(12); cs.textColor = GREY; cs.lineLimit = 1; cs.minimumScaleFactor = 0.7;
  }

  w.addSpacer(6);
  const n = monthsToGoal(value, cfg.ziel, cfg.rate, cfg.rendite);
  const when = n == null ? "über 100 Jahre" : n === 0 ? "erreicht 🎉" : (() => {
    const dt = new Date(); dt.setMonth(dt.getMonth() + n);
    const df = new DateFormatter(); df.dateFormat = "MM/yy";
    return `${Math.floor(n / 12)} J. ${n % 12} M. · ${df.string(dt)}`;
  })();
  const z = w.addText(`Ziel in ${when}`); z.font = Font.boldSystemFont(15); z.textColor = Color.white(); z.lineLimit = 1; z.minimumScaleFactor = 0.7;
  const a = w.addText(`bei ${eur(cfg.rate)}/Monat · ${String(cfg.rendite).replace(".", ",")} % p. a.`);
  a.font = Font.systemFont(11); a.textColor = DIM; a.lineLimit = 1; a.minimumScaleFactor = 0.8;
}
w.addSpacer();

if (config.runsInWidget) Script.setWidget(w);
else if (fam === "small") await w.presentSmall(); else await w.presentMedium();
Script.complete();
