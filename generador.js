/* Crea niveles enredando cuerdas sueltas y comprueba que se resuelven con las pistas. */
(function (g) {
  'use strict';
  const { Mundo } = g.Motor;
  const azar = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const lado = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const cruzan = (a, b, c, d) => lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0;
  const dist = (a, b, p) => {
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
  };
  function despejada(m, a, b, salvo) {
    const H = m.huecos;
    return m.cuerdas.every(c => c === salvo || c.h.every(h => dist(H[a], H[b], H[h]) > 0.3));
  }
  function mover(m, id, e, a) {
    const c = m.cuerda(id);
    m.levantar(c, e); m.llevar(c, e, m.huecos[a].x, m.huecos[a].y); m.asentar(80); m.soltar(c, e, a); m.asentar(420, true);
  }
  /* Sigue las pistas hasta el final y devuelve cuántas ha necesitado. */
  function resolver(m) {
    m.asentar(200, true);
    for (let n = 0; n < 60; n++) {
      if (!m.cuerdas.length) return n;
      const plan = m.buscar();
      if (plan) mover(m, plan[0].id, plan[0].e, plan[0].a); else m.asentar(300, true);
    }
    return m.cuerdas.length ? -1 : 60;
  }
  function intento(cols, filas, n, movs, semilla) {
    const rnd = azar(semilla), m = new Mundo(cols, filas), H = m.huecos, al = k => Math.floor(rnd() * k);
    for (let i = 0, t = 0; i < n; t++) {
      if (t > 3000) return null;
      const a = al(H.length), b = al(H.length), l = Math.hypot(H[a].x - H[b].x, H[a].y - H[b].y);
      if (a === b || l > 2.3 || m.ocupado(a) || m.ocupado(b) || !despejada(m, a, b)) continue;
      if (m.cuerdas.some(c => cruzan(H[a], H[b], H[c.h[0]], H[c.h[1]]) || dist(H[c.h[0]], H[c.h[1]], H[a]) < 0.3 || dist(H[c.h[0]], H[c.h[1]], H[b]) < 0.3)) continue;
      m.anadir(i++, a, b);
    }
    const mov = []; let ultimo = -1;
    for (let t = 0; mov.length < movs; t++) {
      if (t > 4000) return null;
      const c = m.cuerdas[al(n)], e = al(2), a = al(H.length), otro = c.h[1 - e];
      if (c.id === ultimo || m.ocupado(a)) continue;
      // Primero se mueven las cuerdas que aún no se han enredado.
      if (t < 2000 && mov.length < n && mov.includes(c.id)) continue;
      const l = Math.hypot(H[a].x - H[otro].x, H[a].y - H[otro].y);
      if (l < 1.4 || l > Math.max(cols, filas) * 0.85 || !despejada(m, a, otro, c)) continue;
      if (!m.cuerdas.some(o => o !== c && cruzan(H[a], H[otro], H[o.h[0]], H[o.h[1]]))) continue;
      mov.push(c.id); ultimo = c.id;
      m.levantar(c, e); m.asentar(20); m.soltar(c, e, a); m.asentar(260);
    }
    m.asentar(400);
    if (m.cuerdas.some(c => !m.crucesDe(c))) return null;
    // `par`: movimientos que necesita quien siga las pistas.
    const nivel = { cols, filas, cuerdas: m.guardar() };
    nivel.par = resolver(Mundo.cargar(cols, filas, nivel.cuerdas));
    return nivel.par >= Math.min(movs, n) * 0.6 ? nivel : null;
  }
  /* Tablero, cuerdas y movimientos de enredo según el tamaño. */
  const TALLAS = {
    5: [4, 6, 5, 7], 6: [4, 6, 6, 8], 7: [5, 6, 7, 10], 8: [5, 6, 8, 12],
    9: [5, 7, 9, 14], 10: [5, 7, 10, 15], 11: [5, 8, 11, 17]
  };
  // Del 11 al 30 sube con descansos; después se repite un ciclo variado.
  const SUBIDA = [6, 7, 7, 8, 5, 7, 8, 8, 9, 6, 8, 9, 9, 10, 6, 9, 9, 10, 10, 7];
  const CICLO = [8, 9, 6, 10, 7, 9, 11, 5, 8, 10];
  const talla = n => n <= 30 ? SUBIDA[Math.max(0, n - 11)] : CICLO[(n - 31) % CICLO.length];
  /* El mismo número da siempre la misma semilla. Si una talla no sale, prueba
     con una cuerda menos, para no dejar nunca al jugador sin nivel. */
  function crear(n) {
    for (let k = talla(n); ; k = Math.max(5, k - 1)) for (let s = 0; s < 25; s++) {
      const nivel = intento(...TALLAS[k], (n * 104729 + s * 7919 + k * 31) | 0); if (nivel) return nivel;
    }
  }
  g.Generador = { crear, mover, resolver, talla };
})(typeof window !== 'undefined' ? window : globalThis);
