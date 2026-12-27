/* Prueba de resistencia: juega mal al azar, sigue después las pistas y cuenta
   cuántas hacen falta. -1 significa que no han bastado 60. */
(function (g) {
  'use strict';
  const { Mundo } = g.Motor, { mover, resolver } = g.Generador;
  function partida(nivel, movs) {
    const m = Mundo.cargar(nivel.cols, nivel.filas, nivel.cuerdas), al = k => Math.floor(Math.random() * k);
    for (let k = 0; k < movs && m.cuerdas.length; k++) {
      const c = m.cuerdas[al(m.cuerdas.length)]; let a;
      do a = al(m.huecos.length); while (m.ocupado(a));
      mover(m, c.id, al(2), a);
    }
    return resolver(m);
  }
  g.Resistencia = { partida };
})(window);
