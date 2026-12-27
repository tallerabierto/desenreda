/* Prueba de resistencia: juega mal al azar, sigue después las pistas y cuenta
   cuántas hacen falta. -1 significa que no han bastado 60. */
(function (g) {
  'use strict';
  const { Mundo } = g.Motor;
  function partida(nivel, movs, rnd = Math.random) {
    const m = Mundo.cargar(nivel.cols, nivel.filas, nivel.cuerdas);
    const mover = (id, e, a) => { const c = m.cuerda(id); m.levantar(c, e); m.llevar(c, e, m.huecos[a].x, m.huecos[a].y); m.asentar(150); m.soltar(c, e, a); m.asentar(420, true); };
    for (let k = 0; k < movs && m.cuerdas.length; k++) {
      const c = m.cuerdas[Math.floor(rnd() * m.cuerdas.length)], e = Math.floor(rnd() * 2); let a;
      do a = Math.floor(rnd() * m.huecos.length); while (m.ocupado(a));
      mover(c.id, e, a);
    }
    let n = 0; m.asentar(200, true);
    while (m.cuerdas.length && n < 60) {
      const plan = m.buscar(); if (!plan) { m.asentar(300, true); n++; continue; }
      const j = plan[0]; mover(j.id, j.e, j.a); n++;
    }
    return m.cuerdas.length ? -1 : n;
  }
  g.Resistencia = { partida };
})(typeof window !== 'undefined' ? window : globalThis);
