/* Motor: cuerdas en 3D sobre un tablero plano.
   Un extremo que se mueve va siempre por encima de todo. La solución de cada
   nivel se comprueba simulándola, y las pistas se buscan desde la posición
   real contando las vueltas que da cada cuerda con las demás. */
(function (g) {
  'use strict';
  const N = 24, P = N + 1;       // tramos y puntos por cuerda
  const R = 0.12;                // radio de la cuerda (hueco a hueco = 1)
  const ALTO = 1.3;              // altura de un extremo levantado
  const BASE = -0.1;             // la punta se clava bajo el suelo: nada pasa por debajo
  const TECHO = 0.95;            // nada pasa por encima de un extremo levantado
  const TOPE = 0.045;            // avance máximo de un punto por paso
  const sujetar = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* Corte de los segmentos a-b y c-d: posiciones y sentido del giro. */
  function corte(ax, ay, bx, by, cx, cy, dx, dy) {
    const ux = bx - ax, uy = by - ay, vx = dx - cx, vy = dy - cy, den = ux * vy - uy * vx;
    if (Math.abs(den) < 1e-12) return null;
    const s = ((cx - ax) * vy - (cy - ay) * vx) / den, t = ((cx - ax) * uy - (cy - ay) * ux) / den;
    return s < 0 || s >= 1 || t < 0 || t >= 1 ? null : { s, t, signo: Math.sign(den) };
  }
  function separa(a, b, p) { // distancia de un punto a un segmento
    const dx = b.x - a.x, dy = b.y - a.y, t = sujetar(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
  }

  class Mundo {
    constructor(cols, filas) {
      this.cols = cols; this.filas = filas; this.cuerdas = [];
      this.huecos = [];
      for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) this.huecos.push({ x: c, y: f });
      this.pares = []; this.pasos = 0;
    }
    anadir(id, a, b, pts) {
      const A = this.huecos[a], B = this.huecos[b];
      const c = {
        id, h: [a, b], alto: [false, false], meta: [{ x: A.x, y: A.y }, { x: B.x, y: B.y }],
        x: new Float64Array(P), y: new Float64Array(P), z: new Float64Array(P), libre: 0, neta: 0
      };
      for (let i = 0; i < P; i++) {
        const t = i / N;
        if (pts) { c.x[i] = pts[i * 3] / 100; c.y[i] = pts[i * 3 + 1] / 100; c.z[i] = pts[i * 3 + 2] / 100; }
        else { c.x[i] = A.x + (B.x - A.x) * t; c.y[i] = A.y + (B.y - A.y) * t; c.z[i] = i % N ? R : BASE; }
      }
      this.cuerdas.push(c);
      return c;
    }
    cuerda(id) { return this.cuerdas.find(c => c.id === id); }
    quitar(id) { this.cuerdas = this.cuerdas.filter(c => c.id !== id); }
    ocupado(h) { return this.cuerdas.some(c => c.h[0] === h || c.h[1] === h); }
    levantar(c, e) { c.alto[e] = true; }
    llevar(c, e, x, y) { c.meta[e].x = x; c.meta[e].y = y; }
    soltar(c, e, h) {
      c.h[e] = h; c.alto[e] = false;
      this.llevar(c, e, this.huecos[h].x, this.huecos[h].y);
    }
    enMovimiento() {
      return this.cuerdas.some(c => [0, 1].some(e => {
        const i = e * N;
        return c.alto[e] || c.z[i] > R + 0.01 || Math.hypot(c.x[i] - c.meta[e].x, c.y[i] - c.meta[e].y) > 0.01;
      }));
    }

    paso() {
      this.pasos++;
      // Con un extremo en el aire, el resto espera quieto: así el resultado no
      // depende de cuánto se tarde en soltarlo.
      const vuela = c => c.alto[0] || c.alto[1] || c.z[0] > R || c.z[N] > R || [0, 1].some(e => Math.hypot(c.x[e * N] - c.meta[e].x, c.y[e * N] - c.meta[e].y) > 0.005);
      const alguna = this.cuerdas.some(vuela);
      for (const c of this.cuerdas) c.fija = alguna && !vuela(c);
      for (const c of this.cuerdas) {
        for (let e = 0; e < 2; e++) {
          const i = e * N, dx = c.meta[e].x - c.x[i], dy = c.meta[e].y - c.y[i], d = Math.hypot(dx, dy);
          const arriba = c.alto[e] || d > 0.005;
          if (d > 0 && c.z[i] > ALTO * 0.85) { const k = Math.min(1, 0.1 / d); c.x[i] += dx * k; c.y[i] += dy * k; }
          else if (d <= 0.005) { c.x[i] = c.meta[e].x; c.y[i] = c.meta[e].y; }
          c.z[i] += sujetar((arriba ? ALTO : BASE) - c.z[i], -0.05, 0.08);
        }
        if (c.fija) continue;
        const { x, y, z } = c;
        c.techo = z[0] > R || z[N] > R ? 9 : TECHO;
        for (let n = 1; n < N; n++) {
          const i = this.pasos & 1 ? n : N - n;
          let dx = ((x[i - 1] + x[i + 1]) / 2 - x[i]) * 0.6;
          let dy = ((y[i - 1] + y[i + 1]) / 2 - y[i]) * 0.6;
          let dz = ((z[i - 1] + z[i + 1]) / 2 - z[i]) * 0.6 - 0.006;
          const d = Math.hypot(dx, dy, dz);
          if (d > TOPE) { const k = TOPE / d; dx *= k; dy *= k; dz *= k; }
          x[i] += dx; y[i] += dy; z[i] += dz;
          z[i] = sujetar(z[i], R, c.techo);
        }
      }
      this.buscarPares();
      for (let k = 0; k < 4; k++) this.separar();
    }

    buscarPares() {
      const cs = this.cuerdas, pares = this.pares; pares.length = 0;
      const M = 2 * R + 0.1;
      for (const c of cs) {
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (let i = 0; i < P; i++) {
          if (c.x[i] < x0) x0 = c.x[i]; if (c.x[i] > x1) x1 = c.x[i];
          if (c.y[i] < y0) y0 = c.y[i]; if (c.y[i] > y1) y1 = c.y[i];
        }
        c.caja = [x0 - M, x1 + M, y0 - M, y1 + M];
      }
      for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
        const A = cs[a], B = cs[b], p = A.caja, q = B.caja;
        if (p[0] > q[1] || q[0] > p[1] || p[2] > q[3] || q[2] > p[3]) continue;
        for (let i = 0; i < N; i++) {
          const ax0 = Math.min(A.x[i], A.x[i + 1]) - M, ax1 = Math.max(A.x[i], A.x[i + 1]) + M;
          const ay0 = Math.min(A.y[i], A.y[i + 1]) - M, ay1 = Math.max(A.y[i], A.y[i + 1]) + M;
          if (ax0 > q[1] || ax1 < q[0] || ay0 > q[3] || ay1 < q[2]) continue;
          for (let j = 0; j < N; j++) {
            const u = B.x[j], v = B.x[j + 1], s = B.y[j], t = B.y[j + 1];
            if ((u < ax0 && v < ax0) || (u > ax1 && v > ax1) || (s < ay0 && t < ay0) || (s > ay1 && t > ay1)) continue;
            pares.push(A, i, B, j);
          }
        }
      }
    }

    separar() {
      const pares = this.pares, D = 2 * R;
      for (let k = 0; k < pares.length; k += 4) {
        const A = pares[k], i = pares[k + 1], B = pares[k + 2], j = pares[k + 3];
        const ax = A.x[i], ay = A.y[i], az = A.z[i], bx = B.x[j], by = B.y[j], bz = B.z[j];
        const ux = A.x[i + 1] - ax, uy = A.y[i + 1] - ay, uz = A.z[i + 1] - az;
        const vx = B.x[j + 1] - bx, vy = B.y[j + 1] - by, vz = B.z[j + 1] - bz;
        const wx = ax - bx, wy = ay - by, wz = az - bz;
        const a = ux * ux + uy * uy + uz * uz + 1e-9, e = vx * vx + vy * vy + vz * vz + 1e-9;
        const f = vx * wx + vy * wy + vz * wz, c = ux * wx + uy * wy + uz * wz, b = ux * vx + uy * vy + uz * vz;
        const den = a * e - b * b;
        let s = den > 1e-9 ? sujetar((b * f - c * e) / den, 0, 1) : 0.5;
        let t = (b * s + f) / e;
        if (t < 0) { t = 0; s = sujetar(-c / a, 0, 1); } else if (t > 1) { t = 1; s = sujetar((b - c) / a, 0, 1); }
        let nx = wx + ux * s - vx * t, ny = wy + uy * s - vy * t, nz = wz + uz * s - vz * t;
        const d = Math.hypot(nx, ny, nz);
        if (d >= D || d < 1e-9) continue;
        nx /= d; ny /= d; nz /= d;
        const wa0 = A.fija || i === 0 ? 0 : 1 - s, wa1 = A.fija || i === N - 1 ? 0 : s;
        const wb0 = B.fija || j === 0 ? 0 : 1 - t, wb1 = B.fija || j === N - 1 ? 0 : t;
        const suma = wa0 * (1 - s) + wa1 * s + wb0 * (1 - t) + wb1 * t;
        if (suma < 1e-6) continue;
        const l = Math.min((D - d) / suma, 0.06);
        const mueve = (C, n, w) => {
          if (!w) return;
          C.x[n] += nx * l * w; C.y[n] += ny * l * w; C.z[n] = sujetar(C.z[n] + nz * l * w, R, C.techo);
        };
        mueve(A, i, wa0); mueve(A, i + 1, wa1); mueve(B, j, -wb0); mueve(B, j + 1, -wb1);
      }
    }

    /* Cruces vistos desde arriba. No cuenta el de una cuerda que solo pasa
       por encima del extremo de otra: ahí resbala y se suelta. */
    cruces(A, B) {
      let n = 0;
      const cercaDeExtremo = (C, x, y) =>
        Math.hypot(C.x[0] - x, C.y[0] - y) < 0.28 || Math.hypot(C.x[N] - x, C.y[N] - y) < 0.28;
      for (let i = 0; i < N; i++) {
        const ax = A.x[i], ay = A.y[i], ux = A.x[i + 1] - ax, uy = A.y[i + 1] - ay;
        for (let j = 0; j < N; j++) {
          const bx = B.x[j], by = B.y[j], vx = B.x[j + 1] - bx, vy = B.y[j + 1] - by;
          const den = ux * vy - uy * vx;
          if (Math.abs(den) < 1e-12) continue;
          const s = ((bx - ax) * vy - (by - ay) * vx) / den, t = ((bx - ax) * uy - (by - ay) * ux) / den;
          if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
          const za = A.z[i] + (A.z[i + 1] - A.z[i]) * s, zb = B.z[j] + (B.z[j + 1] - B.z[j]) * t;
          if (!cercaDeExtremo(za > zb ? B : A, ax + ux * s, ay + uy * s)) n++;
        }
      }
      return n;
    }
    crucesDe(c) { let n = 0; for (const o of this.cuerdas) if (o !== c) n += this.cruces(c, o); return n; }

    /* Cuerdas ya libres: las que llevan un rato sin cruzarse con ninguna y las
       que, tras un segundo, no dan ninguna vuelta neta a otra (tres cuerdas
       pueden trabarse sin que haya dos enredadas; no se deja al jugador ahí). */
    sueltas() {
      if (this.enMovimiento()) { for (const c of this.cuerdas) c.libre = c.neta = 0; return []; }
      for (const c of this.cuerdas) {
        c.libre = this.crucesDe(c) ? 0 : c.libre + 1;
        c.neta = c.libre || this.cuerdas.every(o => o === c || !this.vueltas(c, o)) ? c.neta + 1 : 0;
      }
      return this.cuerdas.filter(c => c.libre >= 5 || c.neta >= 25);
    }
    /* Avanza hasta que todo se asienta; con `quitar`, retira las sueltas. */
    asentar(max, quitar) {
      const fuera = [];
      for (let k = 1; k <= max; k++) {
        this.paso();
        if (quitar && k % 12 === 0) for (const c of this.sueltas()) { this.quitar(c.id); fuera.push(c.id); }
      }
      return fuera;
    }

    total() { let n = 0; const c = this.cuerdas; for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) n += this.cruces(c[a], c[b]); return n; }
    /* Medias vueltas entre dos cuerdas (con signo). Es 0 si se pueden separar.
       Al mover A por encima de todo cambia justo lo que cambie el cruce entre
       las rectas que unen los extremos de A y de B. */
    vueltas(A, B) {
      let n = 0;
      for (let i = 0; i < N; i++) {
        const ax = A.x[i], ay = A.y[i], bx = A.x[i + 1], by = A.y[i + 1];
        for (let j = 0; j < N; j++) {
          const q = corte(ax, ay, bx, by, B.x[j], B.y[j], B.x[j + 1], B.y[j + 1]);
          if (q && A.z[i] + (A.z[i + 1] - A.z[i]) * q.s > B.z[j] + (B.z[j + 1] - B.z[j]) * q.t) n += q.signo;
        }
        const r = corte(ax, ay, bx, by, B.x[0], B.y[0], B.x[N], B.y[N]);
        if (r) n -= r.signo;
      }
      const c = corte(A.x[0], A.y[0], A.x[N], A.y[N], B.x[0], B.y[0], B.x[N], B.y[N]);
      return 2 * n + (c ? c.signo : 0);
    }
    /* Plan más corto [{id, e, a}, …] que suelta alguna cuerda. */
    buscar() {
      const H = this.huecos, cs = this.cuerdas, K = cs.length, L = H.length;
      if (K < 2) return null;
      const signo = (a, b, c, d) => { const q = corte(H[a].x, H[a].y, H[b].x, H[b].y, H[c].x, H[c].y, H[d].x, H[d].y); return q ? q.signo : 0; };
      const T0 = new Int8Array(K * K), h0 = [];
      cs.forEach((c, i) => { h0.push(...c.h); cs.forEach((d, j) => { if (i < j) T0[i * K + j] = T0[j * K + i] = this.vueltas(c, d); }); });
      let haz = [{ h: h0, T: T0, plan: [] }];
      const vistos = new Set([h0.join() + '|' + T0.join()]);
      for (let nivel = 0; nivel < 8; nivel++) {
        const sig = []; let gana = null;
        for (const est of haz) {
          const lleno = new Uint8Array(L); for (const h of est.h) lleno[h] = 1;
          for (let i = 0; i < K; i++) for (let e = 0; e < 2; e++) for (let a = 0; a < L; a++) {
            if (lleno[a]) continue;
            const h = est.h.slice(), T = est.T.slice(); h[i * 2 + e] = a;
            const p = h[i * 2], q = h[i * 2 + 1]; let suma = 0, roza = 0;
            for (let j = 0; j < K; j++) if (j !== i) {
              const c = h[j * 2], d = h[j * 2 + 1];
              const v = T[i * K + j] + signo(p, q, c, d) - signo(est.h[i * 2], est.h[i * 2 + 1], c, d);
              T[i * K + j] = T[j * K + i] = v;
              if (separa(H[p], H[q], H[c]) < 0.3 || separa(H[p], H[q], H[d]) < 0.3) roza++;
            }
            let sueltas = 0;
            for (let x = 0; x < K; x++) { let n = 0; for (let y = 0; y < K; y++) n += Math.abs(T[x * K + y]); if (!n) sueltas++; suma += n / 2; }
            const nota = suma + roza * 0.4 + Math.hypot(H[p].x - H[q].x, H[p].y - H[q].y) * 0.05;
            const n = { h, T, plan: [...est.plan, { id: cs[i].id, e, a }], nota };
            if (sueltas) { if (!gana || nota < gana.nota) gana = n; } else sig.push(n);
          }
        }
        if (gana) return gana.plan;
        sig.sort((p, q) => p.nota - q.nota); haz = [];
        for (const n of sig) { const k = n.h.join() + '|' + n.T.join(); if (!vistos.has(k)) { vistos.add(k); haz.push(n); if (haz.length >= 40) break; } }
        if (!haz.length) return null;
      }
      return haz[0].plan;
    }

    guardar() {
      return this.cuerdas.map(c => {
        const p = [];
        for (let i = 0; i < P; i++) p.push(Math.round(c.x[i] * 100), Math.round(c.y[i] * 100), Math.round(c.z[i] * 100));
        return [c.id, c.h[0], c.h[1], p];
      });
    }
    static cargar(cols, filas, cuerdas) {
      const m = new Mundo(cols, filas);
      for (const [id, a, b, p] of cuerdas) m.anadir(id, a, b, p);
      return m;
    }
  }
  g.Motor = { Mundo, N, R, ALTO };
})(typeof window !== 'undefined' ? window : globalThis);
