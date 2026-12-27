(function () {
  'use strict';
  const { Mundo, N, R } = Motor, $ = id => document.getElementById(id);
  const CLAVE = 'desenreda.partida', CLAVE_NIVELES = 'desenreda.niveles';
  const BASE = NIVELES.length, RESERVA = 8, REPETIBLES = 50;
  const COLORES = ['#e2453c', '#2f7de1', '#f4b400', '#2ba35a', '#8d4fd3', '#f27f1b', '#1fb5c1', '#e65fa5', '#7b4a2b', '#8f9aa3', '#a8d93f'];
  const mezcla = (hex, k) => { // k<0 oscurece, k>0 aclara
    const n = parseInt(hex.slice(1), 16), o = k < 0 ? 0 : 255, a = Math.abs(k);
    return 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(v + (o - v) * a)).join() + ')';
  };
  const TONOS = COLORES.map(c => ({ base: c, borde: mezcla(c, -0.45), raya: mezcla(c, -0.2), luz: mezcla(c, 0.45) }));

  /* ---------- Partida guardada ---------- */
  const nueva = () => ({ app: 'desenreda', version: 2, maximo: 1, actual: 1, mejores: {}, ajustes: { tiempo: false, sonido: true, vibra: true } });
  function validar(d) {
    if (!d || typeof d !== 'object' || d.app !== 'desenreda') return null;
    const p = nueva(), ent = v => Number.isInteger(v) && v >= 1 && v <= 1e6;
    if (ent(d.maximo)) p.maximo = d.maximo;
    if (ent(d.actual)) p.actual = Math.min(d.actual, p.maximo);
    for (const k in d.mejores || {}) if (ent(+k) && Number.isInteger(d.mejores[k]) && d.mejores[k] >= 0) p.mejores[+k] = d.mejores[k];
    for (const k in p.ajustes) if (d.ajustes && typeof d.ajustes[k] === 'boolean') p.ajustes[k] = d.ajustes[k];
    // La primera versión acababa en el nivel 10 y no apuntaba si se había superado.
    if (d.version === 1 && p.maximo === 10) p.maximo = 11;
    return p;
  }
  let partida;
  try { partida = validar(JSON.parse(localStorage.getItem(CLAVE))) || nueva(); } catch { partida = nueva(); }
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(partida)); } catch { avisar('No se ha podido guardar la partida'); } };

  /* ---------- Niveles infinitos ----------
     Los primeros vienen en niveles.js. Los demás los crea taller.js mientras
     se juega; se guardan los próximos y los últimos para poder repetirlos. */
  let creados = {}, taller = null, creando = 0, esperando = 0;
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE_NIVELES)) || {};
    for (const n in d) if (+n > BASE && d[n] && Array.isArray(d[n].cuerdas) && d[n].par > 0) creados[n] = d[n];
  } catch { /* se vuelven a crear */ }
  const primero = () => Math.max(BASE + 1, partida.maximo - REPETIBLES);
  const obtener = n => NIVELES[n - 1] || creados[n];
  function llegado(n, nivel) {
    creando = 0; creados[n] = nivel;
    for (const k in creados) if (+k < primero() && +k !== partida.actual) delete creados[k];
    try { localStorage.setItem(CLAVE_NIVELES, JSON.stringify(creados)); } catch { /* sin sitio: se crean otra vez al abrir */ }
    if (esperando === n) { esperando = 0; $('dEspera').close(); empezar(n); } else reponer();
  }
  function reponer() {
    if (creando) return;
    let n = 0;
    if (esperando && !obtener(esperando)) n = esperando;
    else for (let k = partida.maximo; k <= partida.maximo + RESERVA; k++) if (!obtener(k)) { n = k; break; }
    if (!n) { if (taller) taller.terminate(); taller = null; return; }
    creando = n;
    const aqui = () => setTimeout(() => llegado(n, Generador.crear(n)), 60); // sin segundo plano
    try {
      if (!taller) {
        taller = new Worker('taller.js');
        taller.onmessage = e => llegado(e.data.n, e.data.nivel);
      }
      taller.onerror = e => { e.preventDefault(); taller = null; aqui(); };
      taller.postMessage(n);
    } catch { taller = null; aqui(); }
  }

  /* ---------- Sonido y avisos ---------- */
  let audio;
  function nota(f, dur, cuando = 0) {
    if (!partida.ajustes.sonido) return;
    try {
      audio = audio || new AudioContext(); audio.resume();
      const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + cuando;
      o.type = 'triangle'; o.frequency.value = f; v.gain.setValueAtTime(0.12, t); v.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(v).connect(audio.destination); o.start(t); o.stop(t + dur);
    } catch { /* sin sonido */ }
  }
  const vibrar = ms => { if (partida.ajustes.vibra && navigator.vibrate) navigator.vibrate(ms); };
  let tAviso;
  function avisar(t) { $('aviso').textContent = t; $('aviso').classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => $('aviso').classList.remove('ver'), 3200); }

  /* ---------- Estado del nivel ---------- */
  let nivel, mundo, historia, movs, ayudas, tijeras, cortando, pista, mano, adioses, fin, resta, activo;
  const despertar = () => { activo = performance.now() + 4000; };
  function empezar(n) {
    partida.actual = n; guardar();
    nivel = obtener(n);
    if (!nivel) { // aún no está listo: tablero vacío mientras llega
      nivel = { cols: 5, filas: 7, cuerdas: [], par: 1 }; esperando = n;
      $('tEspera').textContent = `Creando el nivel ${n}…`; if (!$('dEspera').open) $('dEspera').showModal();
    }
    mundo = Mundo.cargar(nivel.cols, nivel.filas, nivel.cuerdas);
    historia = []; movs = 0; ayudas = 0; tijeras = 1; cortando = false; pista = null; mano = null; adioses = []; fin = !!esperando;
    resta = 30 + 12 * nivel.par;
    medir(); pintarUI(); despertar(); reponer();
    if (n === 1 && !partida.mejores[1]) avisar('Arrastra un extremo a un hueco libre');
  }
  const foto = () => ({ cuerdas: mundo.cuerdas.map(c => [c.id, c.h[0], c.h[1], [...c.x], [...c.y], [...c.z]]), movs, tijeras });
  function deshacer() {
    if (!historia.length || fin) return;
    const f = historia.pop();
    mundo = new Mundo(nivel.cols, nivel.filas);
    for (const [id, a, b, x, y, z] of f.cuerdas) { const c = mundo.anadir(id, a, b); c.x.set(x); c.y.set(y); c.z.set(z); }
    movs = f.movs; tijeras = f.tijeras; mano = null; pista = null; cortando = false; adioses = [];
    pintarUI(); despertar();
  }
  function coger(c, e) { mano = { c, e, de: c.h[e], foto: foto() }; mundo.levantar(c, e); nota(420, 0.08); vibrar(8); }
  function dejar(h) {
    const { c, e, de, foto: f } = mano; mano = null;
    mundo.soltar(c, e, h);
    if (h !== de) { historia.push(f); movs++; pista = null; nota(260, 0.1); vibrar(12); }
    pintarUI(); despertar();
  }
  function retirar(c, cortada) {
    adioses.push({ c, t: performance.now(), cortada });
    mundo.quitar(c.id);
    if (pista && pista.id === c.id) pista = null;
    [523, 659, 784].forEach((f, i) => nota(f, 0.18, i * 0.07)); vibrar(25);
    if (!mundo.cuerdas.length) { fin = true; setTimeout(ganar, 800); }
    pintarUI(); despertar();
  }
  function ganar() {
    if (mundo.cuerdas.length || esperando) return;
    const n = partida.actual, antes = partida.mejores[n], limpio = !ayudas && tijeras === 1;
    if (limpio && (antes === undefined || movs < antes)) partida.mejores[n] = movs;
    partida.maximo = Math.max(partida.maximo, n + 1); guardar();
    const texto = `${movs} ${movs === 1 ? 'movimiento' : 'movimientos'}.` + (limpio ? (antes !== undefined && antes <= movs ? ` Tu récord es ${antes}.` : ' ¡Récord!') : ' Con ayudas no cuenta para el récord.');
    reponer();
    dialogo('¡Desenredado!', texto, 'Siguiente', () => empezar(n + 1), 'Repetir', () => empezar(n));
  }
  function dialogo(titulo, texto, a, fa, b, fb) {
    $('finTitulo').textContent = titulo; $('finTexto').textContent = texto;
    $('finA').textContent = a; $('finB').textContent = b;
    $('finA').onclick = () => { $('dFin').close(); fa(); }; $('finB').onclick = () => { $('dFin').close(); fb(); };
    $('dFin').showModal();
  }
  for (const d of ['dFin', 'dEspera']) $(d).addEventListener('cancel', e => e.preventDefault());

  function pintarUI() {
    $('tNivel').textContent = 'Nivel ' + partida.actual;
    const t = Math.max(0, Math.ceil(resta));
    $('marcador').textContent = (partida.ajustes.tiempo ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} · ` : '') + `${movs} mov.`;
    $('bDeshacer').disabled = !historia.length || fin;
    $('bPista').disabled = fin; $('bTijeras').disabled = !tijeras || fin;
    $('bTijeras').setAttribute('aria-pressed', cortando); $('tTijeras').textContent = tijeras ? 'Tijeras (1)' : 'Tijeras (0)';
  }

  /* ---------- Controles ---------- */
  const lienzo = $('lienzo'), g = lienzo.getContext('2d');
  let sinPintar = true; // el lienzo se ha borrado: hay que dibujarlo aunque todo esté en reposo
  let U = 60, ox = 0, oy = 0, W = 0, H = 0;
  function medir() {
    const r = lienzo.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
    W = r.width; H = r.height; lienzo.width = Math.round(W * d); lienzo.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); sinPintar = true;
    if (!nivel) return;
    U = Math.min((W - 16) / (nivel.cols + 0.1), (H - 16) / (nivel.filas + 0.25), 110);
    ox = (W - (nivel.cols - 1) * U) / 2; oy = (H - (nivel.filas - 1) * U) / 2 + U * 0.06;
    despertar();
  }
  addEventListener('resize', medir);
  document.addEventListener('visibilitychange', () => { sinPintar = true; despertar(); });
  const sx = x => ox + x * U, sy = (y, z) => oy + (y - z * 0.22) * U;
  const punto = ev => { const r = lienzo.getBoundingClientRect(); return { x: (ev.clientX - r.left - ox) / U, y: (ev.clientY - r.top - oy) / U, px: ev.clientX, py: ev.clientY }; };
  function extremo(p) {
    let m = null, md = 0.5;
    for (const c of mundo.cuerdas) for (let e = 0; e < 2; e++) { const d = Math.hypot(c.x[e * N] - p.x, c.y[e * N] - p.y); if (d < md) { md = d; m = { c, e }; } }
    return m;
  }
  function huecoLibre(p, max) {
    let m = -1, md = max;
    mundo.huecos.forEach((h, i) => { const d = Math.hypot(h.x - p.x, h.y - p.y); if (d < md && (!mundo.ocupado(i) || (mano && mano.de === i))) { md = d; m = i; } });
    return m;
  }
  function cuerdaEn(p) {
    let m = null, md = 0.35;
    for (const c of mundo.cuerdas) for (let i = 0; i <= N; i++) { const d = Math.hypot(c.x[i] - p.x, c.y[i] - p.y) - c.z[i] * 0.01; if (d < md) { md = d; m = c; } }
    return m;
  }
  let dedo = null;
  lienzo.addEventListener('pointerdown', ev => {
    if (dedo || fin) return;
    const p = punto(ev); despertar();
    if (cortando) {
      const c = cuerdaEn(p); if (!c) return;
      historia.push(foto()); cortando = false; tijeras = 0; retirar(c, true); return;
    }
    if (mano) { // había un extremo levantado con un toque
      const h = huecoLibre(p, 0.6), otro = extremo(p);
      if (otro && !(otro.c === mano.c && otro.e === mano.e) && h < 0) { dejar(mano.de); }
      else { dejar(h < 0 ? mano.de : h); return; }
    }
    const x = extremo(p); if (!x) return;
    coger(x.c, x.e); dedo = { id: ev.pointerId, px: p.px, py: p.py, movido: false };
    try { lienzo.setPointerCapture(ev.pointerId); } catch { /* evento sintético */ }
  });
  lienzo.addEventListener('pointermove', ev => {
    if (!dedo || ev.pointerId !== dedo.id || !mano) return;
    const p = punto(ev); if (Math.hypot(p.px - dedo.px, p.py - dedo.py) > 10) dedo.movido = true;
    if (dedo.movido) mundo.llevar(mano.c, mano.e, Math.max(-0.4, Math.min(nivel.cols - 0.6, p.x)), Math.max(-0.4, Math.min(nivel.filas - 0.6, p.y)));
    despertar();
  });
  const suelta = ev => {
    if (!dedo || ev.pointerId !== dedo.id) return;
    const movido = dedo.movido; dedo = null; if (!mano) return;
    if (ev.type === 'pointercancel') return dejar(mano.de);
    if (movido) { const h = huecoLibre(punto(ev), 0.75); dejar(h < 0 ? mano.de : h); }
  };
  lienzo.addEventListener('pointerup', suelta); lienzo.addEventListener('pointercancel', suelta);

  const bajar = () => { if (mano) dejar(mano.de); dedo = null; };
  $('bDeshacer').onclick = () => { bajar(); deshacer(); };
  $('bReiniciar').onclick = () => empezar(partida.actual);
  $('bPista').onclick = () => {
    bajar(); cortando = false;
    const plan = mundo.enMovimiento() ? null : mundo.buscar();
    if (!plan) return avisar('Espera un segundo a que se asienten las cuerdas');
    ayudas++; pista = plan[0]; avisar('Lleva el extremo marcado al hueco marcado'); pintarUI(); despertar();
  };
  $('bTijeras').onclick = () => { bajar(); cortando = !cortando; if (cortando) avisar('Toca la cuerda que quieras cortar'); pintarUI(); };
  $('bNiveles').onclick = () => {
    bajar();
    const ns = []; for (let n = 1; n <= partida.maximo; n++) if (n <= BASE || n >= primero()) ns.push(n);
    $('rejilla').replaceChildren(...ns.map(n => {
      const b = document.createElement('button'), m = partida.mejores[n];
      b.textContent = n; b.setAttribute('aria-label', 'Nivel ' + n); if (n === partida.actual) b.setAttribute('aria-current', 'true');
      if (m !== undefined) { b.className = 'hecho'; const s = document.createElement('small'); s.textContent = m + ' mov.'; b.append(s); }
      b.onclick = () => { $('dNiveles').close(); empezar(n); }; return b;
    })); $('dNiveles').showModal();
    const actual = document.querySelector('#rejilla [aria-current]'); if (actual) { actual.focus(); actual.scrollIntoView({ block: 'center' }); }
  };
  const casillas = { aTiempo: 'tiempo', aSonido: 'sonido', aVibra: 'vibra' };
  const verAjustes = () => { for (const k in casillas) $(k).checked = partida.ajustes[casillas[k]]; };
  $('bAjustes').onclick = () => { bajar(); verAjustes(); $('aMensaje').textContent = ''; $('dAjustes').showModal(); };
  for (const k in casillas) $(k).onchange = () => { partida.ajustes[casillas[k]] = $(k).checked; if (k === 'aTiempo') resta = 30 + 12 * nivel.par; guardar(); pintarUI(); };
  $('bExportar').onclick = () => {
    const u = URL.createObjectURL(new Blob([JSON.stringify(partida, null, 1)], { type: 'application/json' })), a = document.createElement('a');
    a.href = u; a.download = 'desenreda-partida.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
  };
  $('bImportar').onclick = () => $('fichero').click();
  $('fichero').onchange = async () => {
    const f = $('fichero').files[0]; $('fichero').value = ''; if (!f) return;
    let p = null; try { p = f.size < 1e5 ? validar(JSON.parse(await f.text())) : null; } catch { /* no es JSON */ }
    if (!p) { $('aMensaje').textContent = 'Ese fichero no es una partida de Desenreda. No se ha cambiado nada.'; return; }
    partida = p; guardar(); empezar(p.actual); verAjustes(); $('aMensaje').textContent = 'Partida importada.';
  };

  /* ---------- Dibujo ---------- */
  function trazos(c, lista, alfa = 1, corte = 0) {
    const S = 3, T = TONOS[c.id % TONOS.length], q = [];
    const cr = (v, i, t) => {
      const a = v[Math.max(0, i - 1)], b = v[i], d = v[i + 1], e = v[Math.min(N, i + 2)];
      return b + t * (d - a) / 2 + t * t * (a - 2.5 * b + 2 * d - e / 2) + t * t * t * (1.5 * b - a / 2 - 1.5 * d + e / 2);
    };
    for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const t = s / S; q.push([cr(c.x, i, t), cr(c.y, i, t), cr(c.z, i, t)]); }
    q.push([c.x[N], c.y[N], c.z[N]]);
    for (let i = 0; i < q.length - 1; i++) {
      const a = q[i], b = q[i + 1];
      if (corte && Math.abs(i / (q.length - 1) - 0.5) < corte / 2) continue;
      const t = { z: (a[2] + b[2]) / 2, ax: sx(a[0]), ay: sy(a[1], a[2]), bx: sx(b[0]), by: sy(b[1], b[2]), i, T, alfa };
      // Tres capas (borde, color y adorno) para que un tramo no tape al siguiente.
      lista.push({ ...t, z: t.z - 0.06, capa: 0 }, { ...t, capa: 1 }, { ...t, z: t.z + 0.06, capa: 2 });
    }
  }
  const linea = (a, b, c, d, w, col, tapa) => { g.lineWidth = w; g.strokeStyle = col; g.lineCap = tapa; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
  function tramo(t) {
    const w = R * 2 * U, dx = t.bx - t.ax, dy = t.by - t.ay, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    g.globalAlpha = t.alfa;
    if (t.capa === 0) return linea(t.ax, t.ay, t.bx, t.by, w, t.T.borde, 'round');
    if (t.capa === 1) return linea(t.ax, t.ay, t.bx, t.by, w * 0.8, t.T.base, 'round');
    if (t.i % 2 === 0) { // fibras en diagonal
      const mx = (t.ax + t.bx) / 2, my = (t.ay + t.by) / 2, k = w * 0.3;
      linea(mx - uy * k - ux * k * 0.6, my + ux * k - uy * k * 0.6, mx + uy * k + ux * k * 0.6, my - ux * k + uy * k * 0.6, w * 0.13, t.T.raya, 'round');
    }
    linea(t.ax - w * 0.1, t.ay - w * 0.18, t.bx - w * 0.1, t.by - w * 0.18, w * 0.13, t.T.luz, 'round');
  }
  const disco = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  function bola(c, e, alfa = 1) {
    const i = e * N, x = sx(c.x[i]), y = sy(c.y[i], Math.max(R, c.z[i])), r = U * 0.235, T = TONOS[c.id % TONOS.length];
    g.globalAlpha = alfa; disco(x, y, r, T.borde); disco(x, y, r * 0.86, T.base); disco(x - r * 0.28, y - r * 0.32, r * 0.24, T.luz);
  }
  function dibujar(ahora) {
    g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    const m = 0.52 * U; g.fillStyle = '#ecdfc6'; g.beginPath();
    g.roundRect(ox - m, oy - m, (nivel.cols - 1) * U + 2 * m, (nivel.filas - 1) * U + 2 * m, U * 0.25); g.fill();
    for (const h of mundo.huecos) { disco(sx(h.x), sy(h.y, 0) + 1, U * 0.2, '#cdbb98'); disco(sx(h.x), sy(h.y, 0) + 3, U * 0.16, '#dccdae'); }
    // sombras
    g.globalAlpha = 0.16; g.lineWidth = R * 2 * U; g.strokeStyle = '#3a2a10'; g.lineCap = g.lineJoin = 'round';
    for (const c of mundo.cuerdas) { g.beginPath(); for (let i = 0; i <= N; i++) g.lineTo(sx(c.x[i] + c.z[i] * 0.12), sy(c.y[i], 0) + c.z[i] * 0.16 * U); g.stroke(); }
    if (mano) { const h = huecoLibre({ x: mano.c.x[mano.e * N], y: mano.c.y[mano.e * N] }, 0.75); if (h >= 0) { g.globalAlpha = 1; aro(mundo.huecos[h].x, mundo.huecos[h].y, 0, U * 0.27, '#17324d'); } }
    const lista = []; for (const c of mundo.cuerdas) trazos(c, lista);
    adioses = adioses.filter(a => ahora - a.t < 650);
    for (const a of adioses) { const k = (ahora - a.t) / 650; trazos(a.c, lista, 1 - k, a.cortada ? k : 0); }
    for (const c of mundo.cuerdas) for (let e = 0; e < 2; e++) lista.push({ z: Math.max(R, c.z[e * N]) + 0.4, c, e });
    lista.sort((a, b) => a.z - b.z);
    for (const t of lista) t.c ? bola(t.c, t.e) : tramo(t);
    for (const a of adioses) { const k = (ahora - a.t) / 650; bola(a.c, 0, 1 - k); bola(a.c, 1, 1 - k); }
    if (pista) {
      const c = mundo.cuerda(pista.id), h = mundo.huecos[pista.a], r = U * (0.29 + 0.03 * Math.sin(ahora / 160)); g.globalAlpha = 1;
      if (c) { aro(c.x[pista.e * N], c.y[pista.e * N], Math.max(R, c.z[pista.e * N]), r, '#17324d'); aro(h.x, h.y, 0, r, '#17324d'); activo = Math.max(activo, ahora + 100); }
    }
    g.globalAlpha = 1;
  }
  function aro(x, y, z, r, col) { g.lineWidth = 7; g.strokeStyle = '#fff'; g.beginPath(); g.arc(sx(x), sy(y, z), r, 0, 7); g.stroke(); g.lineWidth = 3.5; g.strokeStyle = col; g.stroke(); }

  /* ---------- Bucle ---------- */
  let ultimo = 0, deuda = 0, cuenta = 0;
  function avanzar(seg) { // 300 pasos por segundo
    deuda = Math.min(deuda + seg * 300, 12);
    while (deuda >= 1) {
      deuda--; mundo.paso();
      if (++cuenta % 12 === 0 && !mano) for (const c of mundo.sueltas()) retirar(c);
    }
  }
  function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    const dt = Math.min(0.1, (ahora - ultimo) / 1000); ultimo = ahora;
    if (partida.ajustes.tiempo && !fin && !document.querySelector('dialog[open]')) {
      const s = Math.ceil(resta); resta -= dt; if (Math.ceil(resta) !== s) pintarUI();
      if (resta <= 0) {
        bajar(); fin = true; pintarUI();
        dialogo('Se acabó el tiempo', 'Puedes repetir el nivel o seguir sin límite.', 'Repetir', () => empezar(partida.actual), 'Sin límite', () => { partida.ajustes.tiempo = false; guardar(); fin = false; pintarUI(); despertar(); });
      }
    }
    if (W < 50 || H < 50 || (ahora > activo && !sinPintar)) return; // en reposo no gasta batería
    avanzar(dt); dibujar(ahora); sinPintar = false;
  }
  empezar(partida.actual);
  requestAnimationFrame(cuadro);

  // Solo para pruebas en este PC.
  if (location.hostname === 'localhost') window.PRUEBA = {
    get estado() { return { nivel: partida.actual, movs, quedan: mundo.cuerdas.length, listos: Object.keys(creados).map(Number), creando, pista, fin, tijeras, partida }; },
    pos(id, e) { const c = mundo.cuerda(id), r = lienzo.getBoundingClientRect(); return [r.left + sx(c.x[e * N]), r.top + oy + c.y[e * N] * U]; },
    hueco(h) { const r = lienzo.getBoundingClientRect(); return [r.left + sx(mundo.huecos[h].x), r.top + oy + mundo.huecos[h].y * U]; },
    correr(seg) { for (let t = 0; t < seg; t += 0.03) avanzar(0.03); dibujar(performance.now()); }
  };

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo sin conexión */ });
})();
