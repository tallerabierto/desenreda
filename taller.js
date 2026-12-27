/* Crea niveles en segundo plano para no frenar el juego. */
importScripts('motor.js', 'generador.js');
onmessage = e => postMessage({ n: e.data, nivel: Generador.crear(e.data) });
