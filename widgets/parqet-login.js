// Parqet-Anmeldung für Scriptable-Widgets (Modul)
// In Scriptable GENAU unter dem Namen "parqet-login" speichern.
// Widgets laden es mit:  const parqet = importModule('parqet-login');
//
// Ablauf: OAuth 2.0 Authorization Code mit PKCE (laut Parqet Developer Hub), Scope nur "portfolio:read".
// Beim ersten Start in der App: Client-ID eingeben (aus developer.parqet.com → Integration), dann Parqet-Login.
// Die Schlüssel liegen im iOS-Schlüsselbund; das Modul erneuert sie selbst. Kein Passwort im Skript.

const ISSUER = 'https://connect.parqet.com';
const REDIRECT = 'http://localhost:3000/callback';   // muss exakt der Redirect URI der Integration entsprechen
const KC_CLIENT = 'parqet_client_id';
const KC_TOKENS = 'parqet_tokens';

const kcGet = k => (Keychain.contains(k) ? Keychain.get(k) : null);

// ---------- SHA-256 (für PKCE S256) ----------
function sha256(bytes) {
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const l = bytes.length, withPad = ((l + 9 + 63) >> 6) << 6, m = new Array(withPad).fill(0);
  for (let i = 0; i < l; i++) m[i] = bytes[i];
  m[l] = 0x80;
  const bits = l * 8;
  for (let i = 0; i < 8; i++) m[withPad - 1 - i] = Math.floor(bits / Math.pow(2, 8 * i)) & 0xff;
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < withPad; o += 64) {
    const w = new Array(64);
    for (let i = 0; i < 16; i++) w[i] = (m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H = [a, b, c, d, e, f, g, h].map((v, i) => (H[i] + v) | 0);
  }
  const out = [];
  H.forEach(v => out.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff));
  return out;
}
const b64url = bytes => Data.fromBytes(bytes).toBase64String().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomString = () => [UUID.string(), UUID.string(), UUID.string()].join('').replace(/-/g, '').toLowerCase(); // 96 Zeichen
const asciiBytes = s => Array.from(s).map(c => c.charCodeAt(0));
const param = (url, name) => { const m = new RegExp('[?&]' + name + '=([^&#]*)').exec(url); return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null; };
const form = obj => Object.entries(obj).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

async function tokenRequest(body) {
  const r = new Request(`${ISSUER}/oauth2/token`);
  r.method = 'POST';
  r.headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
  r.body = form(body);
  const j = await r.loadJSON();
  if (!j.access_token) throw new Error('Parqet-Token: ' + (j.error_description || j.error || r.response.statusCode));
  const t = {
    access: j.access_token,
    refresh: j.refresh_token || (body.refresh_token ?? null),
    exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000,
  };
  Keychain.set(KC_TOKENS, JSON.stringify(t));
  return t;
}

async function askClientId() {
  const a = new Alert();
  a.title = 'Parqet verbinden';
  a.message = 'Client-ID aus developer.parqet.com → deine Integration einfügen.';
  a.addTextField('Client-ID', kcGet(KC_CLIENT) || '');
  a.addAction('Weiter'); a.addCancelAction('Abbrechen');
  if (await a.present() < 0) throw new Error('Abgebrochen');
  const id = a.textFieldValue(0).trim();
  if (!/^[0-9a-f-]{20,}$/i.test(id)) throw new Error('Client-ID ungültig');
  Keychain.set(KC_CLIENT, id);
  return id;
}

// Einmalige Anmeldung im eingebauten Browser
async function login() {
  if (config.runsInWidget) throw new Error('Parqet: einmal in Scriptable anmelden');
  const clientId = kcGet(KC_CLIENT) || await askClientId();
  const verifier = randomString(), state = randomString().slice(0, 32);
  const challenge = b64url(sha256(asciiBytes(verifier)));
  const url = `${ISSUER}/oauth2/authorize?` + form({
    client_id: clientId, redirect_uri: REDIRECT, response_type: 'code', scope: 'portfolio:read',
    code_challenge: challenge, code_challenge_method: 'S256', state,
  });
  let code = null, err = null;
  const wv = new WebView();
  wv.shouldAllowRequest = req => {
    if (req.url.startsWith(REDIRECT)) {
      if (param(req.url, 'state') !== state) err = 'state stimmt nicht';
      else { code = param(req.url, 'code'); err = param(req.url, 'error'); }
      wv.loadHTML('<meta name="viewport" content="width=device-width"><body style="font:20px -apple-system;padding:40px;text-align:center">'
        + (code ? '✅ Mit Parqet verbunden.<br><br>Oben auf <b>Schließen</b> tippen.' : '❌ Nicht verbunden: ' + (err || 'unbekannt')) + '</body>');
      return false;
    }
    return true;
  };
  await wv.loadURL(url);
  await wv.present(false);
  if (!code) throw new Error('Parqet-Anmeldung nicht abgeschlossen' + (err ? `: ${err}` : ''));
  return tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: clientId, code_verifier: verifier });
}

// Gültiges Zugangs-Token holen (erneuert automatisch, meldet bei Bedarf neu an)
async function token() {
  let t = null;
  try { t = JSON.parse(kcGet(KC_TOKENS) || 'null'); } catch (e) {}
  if (t && t.exp > Date.now()) return t.access;
  if (t && t.refresh) {
    try { return (await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: kcGet(KC_CLIENT) })).access; }
    catch (e) { /* Erneuerung abgelaufen → neu anmelden */ }
  }
  return (await login()).access;
}

async function api(path, body) {
  const r = new Request(`${ISSUER}${path}`);
  r.headers = { Authorization: `Bearer ${await token()}`, Accept: 'application/json' };
  if (body) { r.method = 'POST'; r.headers['Content-Type'] = 'application/json'; r.body = JSON.stringify(body); }
  const j = await r.loadJSON();
  const code = r.response.statusCode;
  if (code === 401) { Keychain.remove(KC_TOKENS); throw new Error('Parqet: Anmeldung abgelaufen'); }
  if (code >= 400) throw new Error(`Parqet-API ${code}`);
  return j;
}

function logout() { [KC_TOKENS, KC_CLIENT].forEach(k => { if (Keychain.contains(k)) Keychain.remove(k); }); }

module.exports = { api, token, login, logout };

// Direkt gestartet (nicht per importModule): Verbindung herstellen und testen
if (!config.runsInWidget && Script.name() === 'parqet-login') {
  (async () => {
    try {
      await login();
      const p = await api('/portfolios');
      const a = new Alert(); a.title = 'Parqet verbunden';
      a.message = (p.items || []).map(x => `• ${x.name}`).join('\n') || 'Keine Depots freigegeben';
      a.addAction('OK'); await a.present();
    } catch (e) {
      const a = new Alert(); a.title = 'Parqet'; a.message = String(e.message || e); a.addAction('OK'); await a.present();
    }
    Script.complete();
  })();
}
