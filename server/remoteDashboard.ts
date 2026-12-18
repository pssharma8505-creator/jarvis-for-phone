export function renderRemoteLoginHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>JARVIS — Remote Pairing</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --bg: #07090f;
      --card: rgba(255,255,255,0.04);
      --border: rgba(255,255,255,0.08);
      --accent: #00d4ff;
      --adim: rgba(0,212,255,0.15);
      --text: #dde3ed;
      --muted: #5e6a7e;
    }
    html, body {
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .card {
      width: 340px;
      padding: 44px 36px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 22px;
      text-align: center;
    }
    .logo { font-size: 28px; font-weight: 700; letter-spacing: 10px; margin-bottom: 6px; }
    .logo em { color: var(--accent); font-style: normal; }
    .sub { font-size: 11px; color: var(--muted); letter-spacing: 3px; text-transform: uppercase; margin-bottom: 10px; }
    .hint { font-size: 12px; color: var(--muted); line-height: 1.55; margin-bottom: 28px; }
    .key-wrap { position: relative; margin-bottom: 16px; }
    .key-input {
      width: 100%;
      padding: 18px 14px;
      background: rgba(255,255,255,0.05);
      border: 1.5px solid var(--border);
      border-radius: 14px;
      color: var(--text);
      font-size: 26px;
      font-weight: 700;
      font-family: 'Courier New', monospace;
      text-align: center;
      letter-spacing: 8px;
      text-transform: uppercase;
      outline: none;
    }
    .key-input:focus {
      border-color: var(--accent);
      background: var(--adim);
    }
    .err { font-size: 12px; color: #f87171; min-height: 18px; margin-bottom: 14px; }
    .btn {
      width: 100%;
      padding: 14px;
      background: var(--accent);
      color: #00060a;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 3px;
      border: none;
      border-radius: 12px;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo"><em>J</em>ARVIS</div>
    <div class="sub">MARK LVIII · REMOTE</div>
    <div class="hint">Enter the 8-character pairing code shown in your HUD Remote Control panel.</div>
    <div class="key-wrap">
      <input id="key" class="key-input" maxlength="8" placeholder="••••••••" autocomplete="off">
    </div>
    <div id="err" class="err"></div>
    <button class="btn" onclick="doLogin()">PAIR DEVICE</button>
  </div>
  <script>
    const inp = document.getElementById('key');
    const params = new URLSearchParams(location.search);
    if (params.get('key')) {
      inp.value = params.get('key').toUpperCase();
      doLogin();
    }
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
    async function doLogin() {
      const key = inp.value.trim().toUpperCase();
      document.getElementById('err').textContent = '';
      if (!key) return;
      const res = await fetch('/api/remote/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, label: navigator.userAgent.slice(0, 48) })
      });
      const data = await res.json();
      if (!res.ok) {
        document.getElementById('err').textContent = data.error || 'Pairing failed.';
        return;
      }
      sessionStorage.setItem('jarvis_remote_token', data.token);
      location.replace('/remote');
    }
  </script>
</body>
</html>`;
}

export function renderRemoteAppHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>JARVIS — Remote Control</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --bg: #07090f;
      --surface: rgba(255,255,255,0.04);
      --border: rgba(255,255,255,0.09);
      --accent: #00d4ff;
      --adim: rgba(0,212,255,0.14);
      --text: #dde3ed;
      --muted: #5e6a7e;
      --green: #00ff88;
    }
    html, body {
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      display: flex;
      flex-direction: column;
    }
    header {
      padding: 14px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      gap: 10px;
      background: rgba(7,9,15,0.95);
    }
    .logo { font-size: 16px; font-weight: 700; letter-spacing: 5px; }
    .logo em { color: var(--accent); font-style: normal; }
    .pill {
      display: flex; align-items: center; gap: 6px;
      font-size: 11px; padding: 4px 10px; border-radius: 99px;
      border: 1px solid rgba(0,255,136,0.3); color: var(--green);
      background: rgba(0,255,136,0.08);
    }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--green); }
    main {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .msg {
      max-width: 84%;
      padding: 10px 14px;
      border-radius: 14px;
      font-size: 14px;
      line-height: 1.5;
    }
    .msg-j { align-self: flex-start; background: var(--adim); border: 1px solid rgba(0,212,255,0.22); }
    .msg-u { align-self: flex-end; background: var(--surface); border: 1px solid var(--border); }
    .msg-sys { align-self: center; font-size: 11px; color: var(--muted); }
    .lbl { font-size: 9px; font-weight: 700; letter-spacing: 2px; opacity: 0.6; margin-bottom: 4px; }
    footer {
      padding: 10px 14px;
      border-top: 1px solid var(--border);
      display: flex;
      gap: 8px;
      background: rgba(7,9,15,0.95);
    }
    #inp {
      flex: 1;
      padding: 11px 14px;
      background: var(--surface);
      border: 1.5px solid var(--border);
      border-radius: 12px;
      color: var(--text);
      font-size: 14px;
      outline: none;
    }
    #inp:focus { border-color: var(--accent); }
    .btn {
      padding: 11px 16px;
      background: var(--accent);
      color: #00060a;
      border: none;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1.5px;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <header>
    <div class="logo"><em>J</em>ARVIS</div>
    <div class="pill"><span class="dot"></span><span id="st">LINKED</span></div>
  </header>
  <main id="feed"></main>
  <footer>
    <input id="inp" placeholder="Send a command to JARVIS..." autocomplete="off">
    <button class="btn" onclick="doSend()">SEND</button>
  </footer>
  <script>
    const token = sessionStorage.getItem('jarvis_remote_token');
    if (!token) location.replace('/remote/login');
    const feed = document.getElementById('feed');
    const inp = document.getElementById('inp');
    function addMsg(cls, label, text) {
      const d = document.createElement('div');
      d.className = 'msg ' + cls;
      if (label) {
        const l = document.createElement('div');
        l.className = 'lbl';
        l.textContent = label;
        d.appendChild(l);
      }
      const p = document.createElement('div');
      p.textContent = text;
      d.appendChild(p);
      feed.appendChild(d);
      feed.scrollTop = feed.scrollHeight;
    }
    addMsg('msg-sys', '', 'Encrypted link established to Mark LVIII HUD.');
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(proto + '//' + location.host + '/ws/remote?token=' + encodeURIComponent(token));
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'log' && msg.text) {
          if (msg.text.startsWith('YOU:')) addMsg('msg-u', 'YOU', msg.text.slice(4).trim());
          else if (msg.text.startsWith('SYS:')) addMsg('msg-sys', '', msg.text.slice(4).trim());
          else addMsg('msg-j', 'J.A.R.V.I.S', msg.text.replace(/^[A-Z.]+:/, '').trim());
        }
      } catch {}
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') doSend(); });
    async function doSend() {
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      addMsg('msg-u', 'YOU', text);
      await fetch('/api/remote/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ text })
      });
    }
  </script>
</body>
</html>`;
}
