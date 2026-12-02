// Parqet verbinden – einmal in Scriptable mit ▶︎ starten
// Benötigt das Modul "parqet-login" (gleicher Ordner in Scriptable).
// Fragt die Client-ID ab, öffnet die Parqet-Anmeldung und zeigt danach die freigegebenen Depots.

// Schritt 0: sofort sichtbares Lebenszeichen + Modul laden (Fehler werden angezeigt statt still zu scheitern)
let parqet;
try {
  parqet = importModule('parqet-login');
} catch (e) {
  const m = new Alert();
  m.title = 'Modul nicht gefunden';
  m.message = 'Das Skript „parqet-login“ fehlt oder hat einen Fehler:\n\n' + String(e.message || e)
    + '\n\nIn Scriptable muss es exakt „parqet-login“ heißen (ohne Leerzeichen, klein geschrieben).';
  m.addAction('OK');
  await m.present();
  Script.complete();
  throw e;
}

const a = new Alert();
a.title = 'Parqet verbinden';
a.message = 'Neu anmelden (z. B. beim ersten Mal) oder nur die bestehende Verbindung testen?';
a.addAction('Neu anmelden');
a.addAction('Nur testen');
a.addCancelAction('Abbrechen');
const choice = await a.present();

if (choice >= 0) {
  try {
    if (choice === 0) await parqet.login();
    const p = await parqet.api('/portfolios');
    const ok = new Alert();
    ok.title = '✅ Parqet verbunden';
    ok.message = (p.items || []).map(x => `• ${x.name}`).join('\n') || 'Keine Depots freigegeben';
    ok.addAction('OK');
    await ok.present();
  } catch (e) {
    const err = new Alert();
    err.title = 'Parqet';
    err.message = String(e.message || e);
    err.addAction('OK');
    await err.present();
  }
}
Script.complete();
