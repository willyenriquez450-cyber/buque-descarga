/* =========================================================
   barco.js · Escena del buque granelero en un <svg>

   API:  window.dibujarBarco(svg, datos)
   - El barco se diseña en unidades fijas (1000 de eslora) y se
     escala al tamaño real de la pantalla (nítido en cualquier resolución).
   - Cielo según la hora (amanecer, día, atardecer, noche); ?cielo= para probar.
   - B1 va en la proa; las 4 grúas trabajan de B1 a B4.
   ========================================================= */
(function () {
  const esc = v =>
    String(v ?? "").replace(
      /[&<>"']/g,
      c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );
  const nf = new Intl.NumberFormat("es-GT", { maximumFractionDigits: 0 });
  const ntm = new Intl.NumberFormat("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 3 });

  // Números pseudoaleatorios fijos (para estrellas y siluetas que no "brinquen")
  function rnd(seed) {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }

  /**
   * svg: elemento <svg>
   * d: { bodegas:[{b,tot,rest,capas:[{color,tm}],activa}], carga: 0..1 (lo que queda), nombre }
   */
  function dibujarBarco(svg, d) {
    // B1 va en la proa (punta del barco, a la derecha) y la última junto al puente
    d = Object.assign({}, d, { bodegas: [...(d.bodegas || [])].reverse() });
    const W = svg.clientWidth,
      H = svg.clientHeight;
    if (!W || !H) return;
    const narrow = W < 600;
    const F = faseCielo(d.hora, d.clima),
      C = PAL[F];
    // Clima de Puerto Quetzal (o ?clima=lluvia para probar)
    const CL = (location.search.match(/[?&]clima=(\w+)/) || [])[1] || (d.clima && d.clima.tipo) || "despejado",
      gris = { nublado: 0.32, niebla: 0.28, llovizna: 0.38, lluvia: 0.48, tormenta: 0.6 }[CL] || 0,
      gotas = { llovizna: 70, lluvia: 150, tormenta: 190 }[CL] || 0;

    // ---- Escala y posición ----
    const k = Math.min((W - 20) / 1040, (H * 0.76) / 275);
    const ox = (W - 1000 * k) / 2;
    const seaY = H * 0.8;
    const wl = 46 + 52 * d.carga; // calado: más carga = más hundido
    const oy = seaY - wl * k;
    // Muelle detrás del barco: más bajo que la cubierta aunque el barco vaya lleno
    const qh = Math.max(8, Math.min(H * 0.07, 40 * k)),
      qy = seaY - qh;
    const P = (x, y) => [ox + x * k, oy + y * k]; // de unidades del barco a píxeles

    let o = `<defs>
      <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.cielo[0]}"/><stop offset=".7" stop-color="${C.cielo[1]}"/><stop offset="1" stop-color="${C.cielo[2]}"/></linearGradient>
      <radialGradient id="halo" cx=".5" cy="1" r=".6"><stop offset="0" stop-color="${C.halo}" stop-opacity="${C.haloOp}"/><stop offset="1" stop-color="#f28a2a" stop-opacity="0"/></radialGradient>
      <linearGradient id="mar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.mar[0]}" stop-opacity=".9"/><stop offset=".4" stop-color="${C.mar[1]}" stop-opacity=".95"/><stop offset="1" stop-color="${C.mar[2]}"/></linearGradient>
      <linearGradient id="casco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26323b"/><stop offset=".5" stop-color="#151d23"/><stop offset="1" stop-color="#0c1115"/></linearGradient>
      <linearGradient id="fondo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c0392b"/><stop offset="1" stop-color="#7d1f15"/></linearGradient>
      <linearGradient id="blanco" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfd8de"/><stop offset=".35" stop-color="#f4f7f9"/><stop offset="1" stop-color="#dfe6ea"/></linearGradient>
      <linearGradient id="sombra" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
      <linearGradient id="grua" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c86a14"/><stop offset=".5" stop-color="#f6a04a"/><stop offset="1" stop-color="#d9741a"/></linearGradient>
      <radialGradient id="luna"><stop offset=".3" stop-color="${C.astro}" stop-opacity="${C.astroGlow}"/><stop offset="1" stop-color="${C.astro}" stop-opacity="0"/></radialGradient>
      <linearGradient id="foco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a8" stop-opacity=".55"/><stop offset="1" stop-color="#ffe7a8" stop-opacity=".04"/></linearGradient>
      <linearGradient id="bruma" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe5ea" stop-opacity="0"/><stop offset=".55" stop-color="#dfe5ea" stop-opacity=".6"/><stop offset="1" stop-color="#dfe5ea" stop-opacity=".15"/></linearGradient>
      <linearGradient id="horiz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.cielo[2]}" stop-opacity="0"/><stop offset="1" stop-color="${C.cielo[2]}" stop-opacity=".55"/></linearGradient>
      <pattern id="grano" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".9" fill="#000" opacity=".18"/><circle cx="4.5" cy="4" r=".7" fill="#fff" opacity=".22"/></pattern>
    </defs>`;

    // ---- Cielo, estrellas, luna, puerto al fondo ----
    o += `<rect width="${W}" height="${seaY}" fill="url(#cielo)"/>`;
    if (gris)
      o += `<rect width="${W}" height="${seaY}" fill="${F === "noche" ? "#0b1118" : "#66737f"}" opacity="${gris}"/>`;
    const r = rnd(7);
    for (let i = 0; i < 70; i++) {
      const cx = r() * W,
        cy = r() * seaY * 0.55,
        rr = r() * 1.1 + 0.3,
        op = r() * 0.6 + 0.15;
      if (C.estrellas) o += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#fff" opacity="${op * C.estrellas}"/>`;
    }
    // Sol o luna: de día arriba, al amanecer y atardecer cerca del horizonte
    const ax = W * (F === "amanecer" ? 0.14 : F === "atardecer" ? 0.86 : 0.9),
      ay = F === "dia" || F === "noche" ? H * 0.13 : seaY * 0.62,
      ar = Math.max(14, H * (F === "noche" ? 0.045 : 0.055));
    if (gris < 0.3)
      o += `<circle cx="${ax}" cy="${ay}" r="${H * (F === "noche" ? 0.12 : 0.22)}" fill="url(#luna)"/><circle cx="${ax}" cy="${ay}" r="${ar}" fill="${C.astro}" opacity="${F === "noche" ? 0.9 : 1}"/>`;
    // Nubes de día y en los cambios de luz
    const nNubes =
        { despejado: 4, parcial: 7, nublado: 12, niebla: 8, llovizna: 12, lluvia: 14, tormenta: 15 }[CL] || 5,
      colNube = gris ? (F === "noche" ? "#28313c" : CL === "tormenta" ? "#5a636c" : "#9aa6b1") : C.nubes;
    if (colNube && (C.nubes || gris)) {
      const rn = rnd(11);
      for (let i = 0; i < nNubes; i++) {
        const nx = rn() * W,
          ny = H * (0.08 + rn() * 0.3),
          nw = W * (0.06 + rn() * 0.06);
        o += `<g fill="${colNube}" opacity="${0.55 + rn() * 0.3 + gris * 0.4}"><ellipse cx="${nx}" cy="${ny}" rx="${nw}" ry="${nw * 0.22}"/><ellipse cx="${nx - nw * 0.35}" cy="${ny - nw * 0.12}" rx="${nw * 0.45}" ry="${nw * 0.25}"/><ellipse cx="${nx + nw * 0.25}" cy="${ny - nw * 0.16}" rx="${nw * 0.5}" ry="${nw * 0.3}"/></g>`;
      }
    }
    o += `<ellipse cx="${W * 0.5}" cy="${seaY}" rx="${W * 0.7}" ry="${H * 0.22}" fill="url(#halo)"/>`;
    // Fondo del puerto: bodegas, silos de granos, contenedores y torres de luz, difuminados por la distancia
    {
      const vb = seaY - H * 0.02,
        col = C.volcan,
        op = 0.75 - gris * 0.5;
      let p = "";
      // Bodega con techo a dos aguas
      const bodega = (x, w, h) =>
        `<path d="M${x},${vb} V${vb - h} L${x + w / 2},${vb - h - h * 0.28} L${x + w},${vb - h} V${vb} Z"/>`;
      // Grupo de silos con su torre de elevador
      const silos = (x, n, w, h) => {
        let g = "";
        for (let i = 0; i < n; i++) {
          const sx = x + i * w * 1.08;
          g += `<rect x="${sx}" y="${vb - h}" width="${w}" height="${h}"/><path d="M${sx},${vb - h} L${sx + w / 2},${vb - h - w * 0.35} L${sx + w},${vb - h} Z"/>`;
        }
        const tx = x + n * w * 1.08;
        g += `<rect x="${tx}" y="${vb - h * 1.35}" width="${w * 0.55}" height="${h * 1.35}"/>`;
        g += `<rect x="${x}" y="${vb - h - w * 0.5}" width="${tx - x + w * 0.55}" height="${Math.max(2, h * 0.04)}"/>`;
        return g;
      };
      // Contenedores apilados
      const conts = (x, cols, filas, cw, ch) => {
        let g = "";
        for (let c = 0; c < cols; c++)
          for (let f = 0; f < filas - (c % 3 === 2 ? 1 : 0); f++)
            g += `<rect x="${x + c * cw * 1.04}" y="${vb - (f + 1) * ch * 1.06}" width="${cw}" height="${ch}"/>`;
        return g;
      };
      // Torre de iluminación
      const torre = (x, h) =>
        `<rect x="${x - 1.2}" y="${vb - h}" width="2.4" height="${h}"/><rect x="${x - W * 0.008}" y="${vb - h - 5}" width="${W * 0.016}" height="5" rx="1"/>`;
      p += bodega(W * 0.2, W * 0.11, H * 0.12);
      p += bodega(W * 0.32, W * 0.09, H * 0.1);
      p += silos(W * 0.43, 4, W * 0.024, H * 0.26);
      p += conts(W * 0.6, 7, 3, W * 0.018, H * 0.035);
      p += bodega(W * 0.75, W * 0.12, H * 0.11);
      p += silos(W * 0.89, 2, W * 0.022, H * 0.2);
      p += torre(W * 0.39, H * 0.34) + torre(W * 0.72, H * 0.3) + torre(W * 0.98, H * 0.28);
      o += `<g fill="${col}" opacity="${op}">${p}</g>`;
      if (C.luces)
        o += `<g fill="#ffe7a8" opacity=".85">${[0.39, 0.72, 0.98].map(f => `<circle cx="${W * f}" cy="${vb - H * (f === 0.39 ? 0.34 : f === 0.72 ? 0.3 : 0.28) - 2.5}" r="1.6"/>`).join("")}</g>`;
      // Bruma del horizonte para dar distancia
      o += `<rect y="${seaY - H * 0.16}" width="${W}" height="${H * 0.16}" fill="url(#horiz)"/>`;
    }
    // Silos y grúas del puerto (silueta)
    const sil = C.sil;
    let x = W * 0.04;
    for (let i = 0; i < 4; i++) {
      const h = H * (0.18 + (i % 2) * 0.05);
      o += `<rect x="${x}" y="${seaY - h}" width="${W * 0.028}" height="${h}" fill="${sil}"/><ellipse cx="${x + W * 0.014}" cy="${seaY - h}" rx="${W * 0.014}" ry="${W * 0.005}" fill="${sil}"/>`;
      x += W * 0.03;
    }
    o += `<rect x="${W * 0.03}" y="${seaY - H * 0.27}" width="${W * 0.14}" height="${H * 0.02}" fill="${sil}"/>`;
    // Grúas móviles del muelle (al fondo, detrás del barco): torre, cabina, pluma de celosía y cable
    {
      const k2 = Math.max(0.55, Math.min(1.25, H / 320)),
        qb = seaY - Math.max(8, Math.min(H * 0.07, 40 * Math.min((W - 20) / 1040, (H * 0.76) / 275)));
      const grua = (x, dir, alto, ang) => {
        const th = alto * H,
          tx = x,
          ty = qb - th,
          bl = H * 0.42,
          bx = tx + Math.cos(ang) * bl * dir,
          by = ty - Math.sin(ang) * bl,
          col = C.pgrua,
          bw = 15 * k2;
        let g = `<g>`;
        // Chasis con patas estabilizadoras
        g += `<path d="M${tx - 26 * k2},${qb} L${tx - 18 * k2},${qb - 10 * k2} H${tx + 18 * k2} L${tx + 26 * k2},${qb} Z" fill="${C.pgruaB}"/>`;
        g += `<rect x="${tx - 30 * k2}" y="${qb - 3 * k2}" width="${60 * k2}" height="${3 * k2}" fill="${C.pgruaB}"/>`;
        // Torre
        g += `<path d="M${tx - 6 * k2},${qb - 10 * k2} L${tx - 4 * k2},${ty} H${tx + 4 * k2} L${tx + 6 * k2},${qb - 10 * k2} Z" fill="${col}"/>`;
        for (let yy = qb - 18 * k2; yy > ty + 6; yy -= 12 * k2)
          g += `<line x1="${tx - 5 * k2}" y1="${yy}" x2="${tx + 5 * k2}" y2="${yy - 8 * k2}" stroke="${C.pgruaB}" stroke-width=".8" opacity=".6"/>`;
        // Cabina y contrapeso
        g += `<rect x="${tx - 12 * k2 - dir * 8 * k2}" y="${ty - 10 * k2}" width="${24 * k2}" height="${12 * k2}" rx="${2 * k2}" fill="${col}"/>`;
        g += `<rect x="${tx + (dir > 0 ? 6 : -14) * k2}" y="${ty - 8 * k2}" width="${8 * k2}" height="${5 * k2}" rx="1" fill="${C.luces ? "#ffd27a" : "#24394d"}"/>`;
        g += `<rect x="${tx - dir * 26 * k2 - 7 * k2}" y="${ty - 6 * k2}" width="${14 * k2}" height="${9 * k2}" fill="${C.pgruaB}"/>`;
        // Pluma de celosía
        const nx = -Math.sin(ang) * dir,
          ny = -Math.cos(ang);
        const p1 = [tx, ty - 4 * k2],
          p2 = [bx, by];
        g += `<path d="M${p1[0] + (nx * bw) / 2},${p1[1] + (ny * bw) / 2} L${p2[0]},${p2[1]} L${p1[0] - (nx * bw) / 2},${p1[1] - (ny * bw) / 2}" fill="none" stroke="${col}" stroke-width="${2.6 * k2}" stroke-linejoin="round"/>`;
        const pasos = 14;
        for (let i = 0; i < pasos; i++) {
          const f1 = i / pasos,
            f2 = (i + 1) / pasos,
            w1 = (bw / 2) * (1 - f1),
            w2 = (bw / 2) * (1 - f2),
            s1 = i % 2 ? 1 : -1;
          const xA = p1[0] + (p2[0] - p1[0]) * f1 + nx * w1 * s1,
            yA = p1[1] + (p2[1] - p1[1]) * f1 + ny * w1 * s1,
            xB = p1[0] + (p2[0] - p1[0]) * f2 - nx * w2 * s1,
            yB = p1[1] + (p2[1] - p1[1]) * f2 - ny * w2 * s1;
          g += `<line x1="${xA}" y1="${yA}" x2="${xB}" y2="${yB}" stroke="${col}" stroke-width="${1.2 * k2}"/>`;
        }
        // Tirantes, cable y gancho
        g += `<path d="M${tx},${ty - 22 * k2} L${tx - dir * 4 * k2},${ty - 4 * k2} M${tx},${ty - 22 * k2} L${bx},${by}" stroke="${C.pgruaB}" stroke-width="${0.7 * k2}" fill="none"/>`;
        g += `<line x1="${bx}" y1="${by}" x2="${bx}" y2="${by + H * 0.16}" stroke="${C.pgruaB}" stroke-width="${0.7 * k2}"/><rect x="${bx - 4 * k2}" y="${by + H * 0.16}" width="${8 * k2}" height="${5 * k2}" fill="${C.pgruaB}"/>`;
        // Luz de aviso roja en la punta (de noche parpadea)
        if (C.luces)
          g += `<circle class="aviso" cx="${bx}" cy="${by}" r="${2.2 * k2}" fill="#ff4d4d"/><circle class="aviso" cx="${tx}" cy="${ty - 22 * k2}" r="${1.8 * k2}" fill="#ff4d4d"/>`;
        return g + `</g>`;
      };
      o += grua(W * 0.57, 1, 0.3, 0.5) + grua(W * 0.79, -1, 0.27, 0.58);
    }
    for (let i = 0; i < 26; i++) {
      const lx = r() * W,
        ly = seaY - r() * H * 0.12,
        lo = r() * 0.6 + 0.3;
      if (C.luces) o += `<circle cx="${lx}" cy="${ly}" r="1.4" fill="#ffcf7a" opacity="${lo * C.luces}"/>`;
    }

    // ---- Barco (unidades fijas: 1000 de eslora, 125 de puntal) ----
    const hull =
      "M0,-9 L52,-9 L52,-5 L880,-4 L884,-22 L958,-24 Q984,-26 1000,-31 L987,38 Q979,76 991,92 Q1007,106 989,119 Q966,128 934,125 L82,125 Q52,123 40,104 L26,64 L5,52 Z";
    let b = `<g transform="translate(${ox},${oy}) scale(${k})">`;
    b += `<defs><clipPath id="cc"><path d="${hull}"/></clipPath>
      <linearGradient id="pedestal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b85d10"/><stop offset=".45" stop-color="#ffab55"/><stop offset="1" stop-color="#c8650f"/></linearGradient>
      <linearGradient id="jib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb066"/><stop offset="1" stop-color="#d06a12"/></linearGradient>
      <linearGradient id="relieve" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
      <linearGradient id="curva" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".07" stop-color="#000" stop-opacity="0"/><stop offset=".9" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>
      <linearGradient id="vidrio" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d6f8f"/><stop offset="1" stop-color="#0e2433"/></linearGradient></defs>`;
    // Amarras de proa y popa hasta las bitas del muelle (detrás del casco)
    {
      const qyU = (qy - oy) / k,
        amarra = (x1, y1, x2) => {
          const mx = (x1 + x2) / 2,
            my = Math.max(y1, qyU) + 10;
          return `<path d="M${x1},${y1} Q${mx},${my} ${x2},${qyU - 2}" stroke="#d9c9a3" stroke-width="1.6" fill="none" opacity=".9"/>`;
        };
      b += amarra(8, -8, -70) + amarra(20, -9, -36) + amarra(990, -29, 1075) + amarra(975, -27, 1040);
      for (const bx of [-70, -36, 1040, 1075])
        b += `<rect x="${bx - 3}" y="${qyU - 7}" width="6" height="7" rx="1.5" fill="#2b3238"/><rect x="${bx - 4.5}" y="${qyU - 8}" width="9" height="2.5" rx="1" fill="#3a434a"/>`;
    }
    // Timón y hélice
    b += `<path d="M18,84 L40,84 L42,124 L22,124 Z" fill="#1c2329"/><ellipse cx="54" cy="108" rx="4.5" ry="15" fill="#a9843a"/><ellipse cx="54" cy="108" rx="2.4" ry="6" fill="#d9b562"/>`;
    // Casco con fondo rojo (se ve más rojo conforme el barco se vacía)
    b += `<path d="${hull}" fill="url(#casco)"/>`;
    b += `<rect x="-5" y="50" width="1020" height="90" fill="url(#fondo)" clip-path="url(#cc)"/>`;
    b += `<rect x="-5" y="47" width="1020" height="3.5" fill="#eef2f4" clip-path="url(#cc)"/>`;
    // Relieve del casco: luz arriba, sombra abajo, costuras de las planchas y ojos de buey en proa
    b += `<path d="${hull}" fill="url(#relieve)"/>`;
    b += `<rect x="-5" y="-40" width="1015" height="170" fill="url(#curva)" clip-path="url(#cc)"/>`;
    for (let px = 70; px < 980; px += 22)
      b += `<line x1="${px}" y1="0" x2="${px}" y2="46" stroke="#000" stroke-opacity=".07" clip-path="url(#cc)"/>`;
    b += `<line x1="0" y1="-2" x2="1000" y2="-2" stroke="#fff" stroke-opacity=".18" stroke-width=".8" clip-path="url(#cc)"/>`;
    for (let px = 900; px < 975; px += 11)
      b += `<circle cx="${px}" cy="-12" r="1.6" fill="#0b1116" stroke="#8796a0" stroke-width=".5"/>`;
    b += `<text x="300" y="40" font-family="Barlow" font-weight="600" font-size="6" letter-spacing="1" fill="#fff" opacity=".35">IMO 9${String(((d.nombre || "").length * 731) % 1000000).padStart(6, "0")}</text>`;
    for (const sy of [14, 30])
      b += `<line x1="0" y1="${sy}" x2="1000" y2="${sy}" stroke="#fff" stroke-opacity=".05" clip-path="url(#cc)"/>`;
    for (let px = 90; px < 960; px += 44)
      b += `<line x1="${px}" y1="-4" x2="${px}" y2="124" stroke="#fff" stroke-opacity=".028" clip-path="url(#cc)"/>`;
    b += `<path d="M0,-9 L52,-9 L52,-5 L880,-4 L884,-22 L958,-24 Q984,-26 1000,-31" stroke="#6d808c" stroke-width="1.6" fill="none"/>`;
    b += `<path d="M2,-5 L880,0" stroke="#000" stroke-opacity=".35" stroke-width="3"/>`;
    // Escobén y ancla, hélice de proa, marca Plimsoll
    b += `<ellipse cx="950" cy="-6" rx="7" ry="5" fill="#070a0c" stroke="#56666f"/><path d="M950,-1 v13 m-7,-5 q7,9 14,0" stroke="#8796a0" stroke-width="2" fill="none"/>`;
    b += `<circle cx="958" cy="62" r="6" fill="none" stroke="#e8edf0" stroke-width="1.2"/><path d="M953,57 l10,10 m0,-10 l-10,10" stroke="#e8edf0" stroke-width="1.2"/>`;
    if (k > 0.65)
      for (let i = 0; i < 6; i++) {
        const y = 118 - i * 15;
        b += `<text x="972" y="${y}" font-size="7.5" font-family="Barlow" font-weight="600" fill="#fff" opacity=".75">${2 + i * 2}M</text><text x="44" y="${y}" font-size="7.5" font-family="Barlow" font-weight="600" fill="#fff" opacity=".65">${2 + i * 2}M</text>`;
      }
    // Nombre en proa y popa
    b += `<text x="915" y="18" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" letter-spacing="1.5" font-size="10" fill="#f1f4f6">${esc((d.nombre || "").toUpperCase())}</text>`;
    b += `<text x="115" y="24" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" letter-spacing="2" font-size="12" fill="#f1f4f6">${esc((d.nombre || "").toUpperCase())}</text>`;

    // Bodegas (corte para ver el grano)
    const n = d.bodegas.length,
      hx0 = 232,
      hx1 = 860,
      g = 9;
    const w = (hx1 - hx0 - g * (n - 1)) / n,
      top = 6,
      bot = 110,
      ih = bot - top;
    b += `<rect x="${hx0 - 5}" y="${top - 3}" width="${hx1 - hx0 + 10}" height="${ih + 10}" fill="#091015"/>`;
    const labels = [];
    d.bodegas.forEach((h, i) => {
      const x = hx0 + i * (w + g);
      b += `<path d="M${x},${top} H${x + w} V${bot - 10} L${x + w - 10},${bot} H${x + 10} L${x},${bot - 10} Z" fill="#0f1920"/>`;
      for (let fx = x + 7; fx < x + w; fx += 9)
        b += `<line x1="${fx}" y1="${top}" x2="${fx}" y2="${bot}" stroke="#fff" stroke-opacity=".03"/>`;
      b += `<clipPath id="hb${i}"><path d="M${x},${top} H${x + w} V${bot - 10} L${x + w - 10},${bot} H${x + 10} L${x},${bot - 10} Z"/></clipPath><g clip-path="url(#hb${i})">`;
      const full = h.tot || 1;
      let y = bot;
      const capas = h.capas.filter(c => c.tm > 0);
      capas.forEach((c, ci) => {
        const lh = (ih * c.tm) / full,
          yb = y;
        y -= lh;
        if (ci === capas.length - 1) {
          const prog = h.tot ? 1 - h.rest / h.tot : 0;
          const sl = Math.min(7, lh * 0.5),
            dip = prog > 0.02 ? Math.min(14, ih * 0.13, lh * 0.9) : -Math.min(7, lh * 0.3);
          const yt = Math.max(top, y - sl);
          const pth = `M${x},${yb} L${x},${yt} Q${x + w * 0.25},${y} ${x + w * 0.4},${y + dip * 0.7} Q${x + w * 0.5},${y + dip} ${x + w * 0.6},${y + dip * 0.7} Q${x + w * 0.75},${y} ${x + w},${yt} L${x + w},${yb} Z`;
          b += `<path d="${pth}" fill="${esc(c.color)}"/><path d="${pth}" fill="url(#grano)"/>`;
        } else {
          b += `<rect x="${x}" y="${y}" width="${w}" height="${lh}" fill="${esc(c.color)}"/><rect x="${x}" y="${y}" width="${w}" height="${lh}" fill="url(#grano)"/><line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" stroke="#000" stroke-opacity=".2"/>`;
        }
      });
      b += `<rect x="${x}" y="${top}" width="${w}" height="${ih}" fill="url(#sombra)"/></g>`;
      // Brazola con refuerzos y tapas plegables
      const cx0 = x + w * 0.1,
        cw = w * 0.8;
      b += `<rect x="${cx0}" y="-17" width="${cw}" height="17" fill="#2c3a44"/><rect x="${cx0}" y="-17" width="${cw}" height="2.5" fill="#55697a"/>`;
      for (let sx = cx0 + 6; sx < cx0 + cw - 3; sx += 9)
        b += `<line x1="${sx}" y1="-14" x2="${sx}" y2="0" stroke="#1d272e" stroke-width="1.2"/>`;
      if ((h.tot && h.rest <= 0) || h.sinCarga) {
        for (let pnl = 0; pnl < 4; pnl++)
          b += `<path d="M${cx0 + (pnl * cw) / 4},-17 l${cw / 8},-6 l${cw / 8},6 Z" fill="${pnl % 2 ? "#1659a8" : "#2f86de"}"/>`;
      } else {
        for (const ex of [cx0 - 3, cx0 + cw - 9])
          for (let s = 0; s < 4; s++)
            b += `<rect x="${ex + (s % 2) * 1.5}" y="${-22 - s * 6}" width="12" height="6" fill="${s % 2 ? "#1659a8" : "#2f86de"}" stroke="#0b2a4d" stroke-width=".6"/>`;
      }
      labels.push({ x: x + w / 2, top, bot, w, h });
    });

    // Barandal y ventiladores de cubierta
    let rail = `M190,-11 H880`;
    for (let px = 190; px <= 880; px += 10) rail += ` M${px},-11 v7`;
    b += `<path d="${rail}" stroke="#8a9da8" stroke-width=".9" fill="none" opacity=".75"/>`;
    for (let i = 0; i <= n; i++) {
      const vx = hx0 + i * (w + g) - g / 2 + (i === 0 ? -10 : i === n ? 10 : 18);
      b += `<rect x="${vx - 1.5}" y="-12" width="3" height="10" fill="#c9d2d7"/><ellipse cx="${vx}" cy="-12" rx="4.5" ry="2.5" fill="#e3e9ec"/>`;
    }

    // Superestructura de popa: 5 cubiertas, puente con alerones
    const sx0 = 58,
      sx1 = 172;
    b += `<rect x="${sx0 - 4}" y="-13" width="${sx1 - sx0 + 8}" height="6" fill="#d4dce1"/>`;
    for (let lvl = 0; lvl < 5; lvl++) {
      const y0 = -13 - (lvl + 1) * 17,
        inset = lvl * 1.5;
      b += `<rect x="${sx0 + inset}" y="${y0}" width="${sx1 - sx0 - inset * 2}" height="17" fill="url(#blanco)"/><rect x="${sx0 + inset - 2}" y="${y0}" width="${sx1 - sx0 - inset * 2 + 4}" height="2" fill="#f7f9fa"/><rect x="${sx0 + inset}" y="${y0 + 15}" width="${sx1 - sx0 - inset * 2}" height="2" fill="#000" opacity=".12"/>`;
      for (let wx = sx0 + inset + 8; wx < sx1 - inset - 8; wx += 12)
        b += `<rect x="${wx}" y="${y0 + 5}" width="7" height="6" rx="1" fill="${C.luces && (lvl * 3 + wx) % 4 ? "#ffd27a" : "url(#vidrio)"}" opacity="${C.luces ? 0.92 : 1}"/>${C.luces ? "" : `<rect x="${wx}" y="${y0 + 5}" width="7" height="2" rx="1" fill="#fff" opacity=".28"/>`}`;
    }
    // Puente de mando
    const by = -13 - 5 * 17 - 22;
    b += `<path d="M${sx0 - 22},${by + 22} L${sx0 - 18},${by} L${sx1 + 20},${by} L${sx1 + 26},${by + 22} Z" fill="url(#blanco)"/>`;
    b += `<path d="M${sx0 - 17},${by + 5} L${sx1 + 21},${by + 5} L${sx1 + 23},${by + 14} L${sx0 - 19},${by + 14} Z" fill="url(#vidrio)"/>`;
    for (let wx = sx0 - 12; wx < sx1 + 18; wx += 9)
      b += `<line x1="${wx}" y1="${by + 5}" x2="${wx - 0.6}" y2="${by + 14}" stroke="#dfe6ea" stroke-width="1.2"/>`;
    b += `<rect x="${sx0 - 24}" y="${by - 3}" width="${sx1 - sx0 + 52}" height="4" fill="#eef2f4"/>`;
    // Chimenea con colores TAGSA
    b += `<path d="M66,${by - 3} L70,${by - 46} L112,${by - 46} L114,${by - 3} Z" fill="#1d2a33"/><path d="M69,${by - 34} L111,${by - 34} L111.6,${by - 24} L68.4,${by - 24} Z" fill="#f28a2a"/><path d="M68.4,${by - 24} L111.6,${by - 24} L112,${by - 18} L68,${by - 18} Z" fill="#2f86de"/><rect x="69" y="${by - 50}" width="44" height="5" fill="#0a0f12"/>`;
    // Mástil de radar y antenas
    b += `<line x1="150" y1="${by - 3}" x2="150" y2="${by - 52}" stroke="#d8e0e4" stroke-width="2.4"/><rect x="134" y="${by - 30}" width="32" height="3" rx="1" fill="#d8e0e4"/><rect x="138" y="${by - 44}" width="24" height="2.5" rx="1" fill="#d8e0e4"/><circle cx="150" cy="${by - 54}" r="2.4" fill="#ff5252"/><line x1="128" y1="${by - 3}" x2="128" y2="${by - 22}" stroke="#d8e0e4" stroke-width="1.2"/><ellipse cx="128" cy="${by - 24}" rx="4" ry="3" fill="#eef2f4"/>`;
    // Bote salvavidas de caída libre en rampa de popa
    b += `<path d="M4,-42 L42,-22 L46,-28 L9,-49 Z" fill="#f28a2a"/><path d="M8,-46 L44,-26" stroke="#fff" stroke-opacity=".5" stroke-width="1.4"/><path d="M0,-30 L52,-2" stroke="#8a989f" stroke-width="2.2"/><path d="M0,-30 L0,-9" stroke="#8a989f" stroke-width="2"/>`;
    // Castillo de proa: molinete, mástil, luz
    b += `<rect x="900" y="-34" width="20" height="10" rx="2" fill="#2f86de"/><rect x="926" y="-33" width="12" height="9" rx="2" fill="#2f86de"/><line x1="968" y1="-26" x2="968" y2="-92" stroke="#d8e0e4" stroke-width="2.4"/><rect x="962" y="-70" width="12" height="2.5" fill="#d8e0e4"/><circle cx="968" cy="-94" r="2.6" fill="#fff6d0"/><path d="M968,-90 L1000,-31 M968,-90 L888,-22" stroke="#8a989f" stroke-width=".6"/>`;
    let frail = "M884,-30 L1000,-37";
    for (let px = 886; px <= 996; px += 9) frail += ` M${px},${-30 - ((px - 884) * 7) / 116} v7`;
    b += `<path d="${frail}" stroke="#8a9da8" stroke-width=".9" fill="none" opacity=".75"/>`;

    // Grúas de cubierta (pedestal, caseta, pluma y cuchara)
    // Hay una grúa menos que bodegas: las grúas siempre trabajan de B1 en adelante (B1 a B4 en un barco de 5)
    const salta = 0;
    for (let i = 0; i < n - 1; i++) {
      const cx = hx0 + (i + 1) * (w + g) - g / 2;
      const servirDer = i >= salta;
      const t = labels[servirDer ? i + 1 : i];
      const dir = servirDer ? 1 : -1;
      // Grúa de cubierta tipo buque granelero: pedestal, caseta giratoria, pluma de celosía, cables y cuchara
      const hxj = cx + dir * 9,
        hyj = -60,
        tipX = t.x - dir * w * 0.05,
        tipY = -126;
      const ax = cx - dir * 4,
        ay = -100; // punta del marco A (de ahí salen los cables de la pluma)
      // Pedestal cilíndrico con anillos y escalera
      b += `<rect x="${cx - 8}" y="-40" width="16" height="40" fill="url(#pedestal)"/><rect x="${cx - 9.5}" y="-3" width="19" height="3" fill="#7d3f08"/>`;
      b += `<rect x="${cx - 8}" y="-26" width="16" height="1.2" fill="#000" opacity=".18"/><rect x="${cx - 8}" y="-14" width="16" height="1.2" fill="#000" opacity=".18"/>`;
      b += `<path d="M${cx - dir * 11},-1 V-40 M${cx - dir * 14},-1 V-40" stroke="#c9d2d7" stroke-width=".7"/>`;
      for (let ly = -4; ly > -40; ly -= 4)
        b += `<line x1="${cx - dir * 14}" y1="${ly}" x2="${cx - dir * 11}" y2="${ly}" stroke="#c9d2d7" stroke-width=".6"/>`;
      // Anillo de giro y caseta con maquinaria
      b += `<rect x="${cx - 12}" y="-44" width="24" height="5" rx="1" fill="#8f4709"/><rect x="${cx - 12}" y="-44" width="24" height="1.4" fill="#ffbf80" opacity=".5"/>`;
      b += `<path d="M${cx - 17},-44 L${cx + 17},-44 L${cx + 16},-68 L${cx - 16},-68 Z" fill="url(#pedestal)"/><path d="M${cx - 17},-44 L${cx + 17},-44 L${cx + 17},-47 L${cx - 17},-47 Z" fill="#000" opacity=".2"/>`;
      for (let vx = cx - 13; vx < cx + 13; vx += 4)
        b += `<line x1="${vx}" y1="-64" x2="${vx}" y2="-59" stroke="#7d3f08" stroke-width=".8"/>`;
      b += `<path d="M${cx + dir * 17},-49 L${cx + dir * 25},-49 L${cx + dir * 27},-63 L${cx + dir * 17},-64 Z" fill="url(#pedestal)" stroke="#8f4709" stroke-width=".5"/>`;
      b += `<path d="M${cx + dir * 18.5},-52 L${cx + dir * 24.5},-52 L${cx + dir * 25.6},-61 L${cx + dir * 18.5},-61.5 Z" fill="url(#vidrio)"/><rect x="${cx + dir * 22 - 0.4}" y="-61" width=".8" height="9" fill="#dfe6ea" opacity=".6"/>`;
      // Marco A
      b += `<path d="M${cx - 10},-68 L${ax},${ay} L${cx + 10},-68" fill="none" stroke="#d06a12" stroke-width="3.2" stroke-linejoin="round"/><path d="M${cx - 6},-80 H${cx + 6}" stroke="#d06a12" stroke-width="1.6"/>`;
      b += `<circle cx="${ax}" cy="${ay}" r="2.6" fill="#8f4709"/><circle cx="${ax}" cy="${ay}" r="1.1" fill="#ffd9b0"/>`;
      // Lo que se mueve: la pluma sube y baja un poco, y el cable y la cuchara bajan y suben (cada grúa a su ritmo)
      const dl = (-(i * 1.7)).toFixed(1),
        per = (7 + (i % 3) * 1.1).toFixed(1);
      const luff = `<animateTransform attributeName="transform" type="rotate" values="0 ${hxj} ${hyj};${(-dir * 4).toFixed(1)} ${hxj} ${hyj};${(dir * 1.5).toFixed(1)} ${hxj} ${hyj};0 ${hxj} ${hyj}" keyTimes="0;.35;.7;1" dur="${per}s" begin="${dl}s" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1"/>`;
      b += `<g>`;
      // Pluma de celosía: dos cordones que se angostan hacia la punta, con diagonales
      const ang = Math.atan2(tipY - hyj, tipX - hxj),
        nx = -Math.sin(ang),
        ny = Math.cos(ang);
      const P1 = f => [hxj + (tipX - hxj) * f, hyj + (tipY - hyj) * f],
        ancho = f => 5.5 - 3.8 * f;
      const tp = [],
        bt = [];
      for (let s = 0; s <= 10; s++) {
        const f = s / 10,
          [px, py] = P1(f),
          a = ancho(f);
        tp.push([px + nx * a, py + ny * a]);
        bt.push([px - nx * a, py - ny * a]);
      }
      const ln = arr => arr.map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" L");
      b += `<path d="M${ln(tp)} L${ln(bt.slice().reverse())} Z" fill="#e5842f" opacity=".16"/>`;
      let lat = "";
      for (let s = 0; s < 10; s++) {
        const A = s % 2 ? tp : bt,
          B = s % 2 ? bt : tp;
        lat += `M${A[s][0].toFixed(1)},${A[s][1].toFixed(1)} L${B[s + 1][0].toFixed(1)},${B[s + 1][1].toFixed(1)} `;
      }
      b += `<path d="${lat}" stroke="#e98a35" stroke-width="1" fill="none"/>`;
      b += `<path d="M${ln(tp)}" stroke="#ffab55" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M${ln(bt)}" stroke="#c8650f" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
      b += `<circle cx="${hxj}" cy="${hyj}" r="3" fill="#8f4709"/><circle cx="${tipX}" cy="${tipY}" r="3" fill="#6b3606"/><circle cx="${tipX}" cy="${tipY}" r="1.3" fill="#c9d2d7"/>`;
      // Cables de la pluma (del marco A a la punta)
      b += `<path d="M${ax},${ay} L${tipX},${tipY} M${ax},${ay + 2.5} L${tipX},${tipY + 2}" stroke="#aab4ba" stroke-width=".7"/>`;
      // Cables de izado (dos) y cuchara de almeja
      b += `<g class="wire" style="animation-delay:${dl}s;animation-duration:${per}s"><line x1="${tipX - 1.2}" y1="${tipY}" x2="${tipX - 1.2}" y2="${tipY + 52}" stroke="#c7d0d5" stroke-width=".8"/><line x1="${tipX + 1.2}" y1="${tipY}" x2="${tipX + 1.2}" y2="${tipY + 52}" stroke="#c7d0d5" stroke-width=".8"/></g>`;
      b +=
        `<g class="grab" style="animation-delay:${dl}s;animation-duration:${per}s"><rect x="${tipX - 4}" y="${tipY + 50}" width="8" height="4" rx="1" fill="#4a5258"/>` +
        `<path d="M${tipX - 3},${tipY + 54} L${tipX - 7},${tipY + 59} M${tipX + 3},${tipY + 54} L${tipX + 7},${tipY + 59}" stroke="#4a5258" stroke-width="1.2"/>` +
        `<path d="M${tipX},${tipY + 55} L${tipX - 11},${tipY + 59} Q${tipX - 12.5},${tipY + 68} ${tipX - 1.5},${tipY + 71} L${tipX},${tipY + 71} Z" fill="#f2b632" stroke="#7a5a10" stroke-width=".7"/>` +
        `<path d="M${tipX},${tipY + 55} L${tipX + 11},${tipY + 59} Q${tipX + 12.5},${tipY + 68} ${tipX + 1.5},${tipY + 71} L${tipX},${tipY + 71} Z" fill="#dc9c1e" stroke="#7a5a10" stroke-width=".7"/>` +
        `<path d="M${tipX - 9},${tipY + 61} h18 M${tipX - 10},${tipY + 65} h20" stroke="#7a5a10" stroke-width=".5" opacity=".7"/></g>`;
      b += `${luff}</g>`;
    }
    // Luces de cubierta
    for (const lx of [200, 420, 640, 860])
      b += `<circle cx="${lx}" cy="-14" r="1.6" fill="#ffe7a8"/><circle cx="${lx}" cy="-14" r="6" fill="#ffe7a8" opacity=".12"/>`;
    b += `</g>`;
    // Etiquetas de bodega en píxeles (se leen igual en celular)
    let lb = "";
    const fs = narrow ? 13 : 17;
    labels.forEach(L => {
      const [lx, ly] = P(L.x, L.top),
        [, lyb] = P(0, L.bot),
        pw = L.w * k;
      const pc = L.h.tot ? Math.round((1 - L.h.rest / L.h.tot) * 100) : null;
      const halo = `stroke="#05090c" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round"`;
      lb += `<text x="${lx}" y="${ly + fs + 4}" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" font-size="${fs + 3}" fill="#fff" ${halo}>B${L.h.b}</text>`;
      if (pw > 44)
        lb += `<text x="${lx}" y="${ly + fs * 2 + 9}" text-anchor="middle" font-family="Barlow" font-weight="600" font-size="${fs - 3}" fill="#ffd9b0" ${halo}>${L.h.sinCarga ? "sin carga" : pc === null ? "vacía" : pc + "% desc."}</text>`;
      if (!narrow && L.h.tot && pw > 86)
        lb += `<text x="${lx}" y="${lyb - 8}" text-anchor="middle" font-family="Barlow" font-weight="600" font-size="13" fill="#fff" ${halo}>${ntm.format(L.h.rest)} TM</text>`;
    });

    // Muelle: losa de concreto con borde amarillo, defensas de hule, tolvas y postes de luz
    {
      o += `<rect x="0" y="${qy}" width="${W}" height="${seaY - qy + 2}" fill="${C.muelle}"/>`;
      o += `<rect x="0" y="${qy}" width="${W}" height="${Math.max(1.5, qh * 0.12)}" fill="#e9b824" opacity="${C.luces ? 0.7 : 0.95}"/>`;
      o += `<rect x="0" y="${qy + qh * 0.55}" width="${W}" height="${qh * 0.45 + 2}" fill="#000" opacity=".18"/>`;
      for (let fx = W * 0.02; fx < W; fx += Math.max(26, W * 0.035))
        o += `<rect x="${fx}" y="${qy + qh * 0.22}" width="${Math.max(3, qh * 0.28)}" height="${qh * 0.7}" rx="1.5" fill="#15191c"/>`;
      // Tolvas de descarga frente a las bodegas que tienen grúa
      const th = Math.max(16, seaY - (oy - 40 * k) - (seaY - qy)),
        tw = Math.max(14, 48 * k);
      for (let i = 0; i < Math.min(2, n); i++) {
        const [cx] = P(hx1 - (i + 0.5) * (w + g), 0),
          ty0 = qy - th;
        o +=
          `<g opacity="${C.luces ? 0.85 : 1}"><path d="M${cx - tw * 0.42},${qy} L${cx - tw * 0.3},${ty0 + th * 0.55} M${cx + tw * 0.42},${qy} L${cx + tw * 0.3},${ty0 + th * 0.55}" stroke="${C.tolvaP}" stroke-width="${Math.max(1.5, 3 * k)}"/>` +
          `<path d="M${cx - tw / 2},${ty0} H${cx + tw / 2} L${cx + tw * 0.18},${ty0 + th * 0.55} H${cx - tw * 0.18} Z" fill="${C.tolva}"/>` +
          `<rect x="${cx - tw / 2 - 1}" y="${ty0 - Math.max(2, 3 * k)}" width="${tw + 2}" height="${Math.max(2, 3 * k)}" fill="${C.tolvaP}"/>` +
          `<rect x="${cx - tw * 0.12}" y="${ty0 + th * 0.55}" width="${tw * 0.24}" height="${th * 0.12}" fill="${C.tolvaP}"/></g>`;
      }
      // Postes de luz
      const ph = Math.min(H * 0.2, Math.max(14, 60 * k));
      for (const fx of [0.05, 0.27, 0.5, 0.73, 0.95]) {
        const lx = W * fx;
        o += `<path d="M${lx},${qy} V${qy - ph} h${Math.max(5, ph * 0.12)}" stroke="${C.poste}" stroke-width="1.6" fill="none"/><rect x="${lx + Math.max(5, ph * 0.12) - 3}" y="${qy - ph - 1}" width="7" height="3" rx="1" fill="${C.luces ? "#fff3c4" : C.poste}"/>`;
        if (C.luces)
          o += `<path d="M${lx + Math.max(5, ph * 0.12) - 3},${qy - ph + 2} L${lx + Math.max(5, ph * 0.12) - ph * 0.28},${qy} H${lx + Math.max(5, ph * 0.12) + ph * 0.28} L${lx + Math.max(5, ph * 0.12) + 4},${qy - ph + 2} Z" fill="url(#foco)" opacity="${0.5 * C.luces}"/><circle cx="${lx + Math.max(5, ph * 0.12) + 0.5}" cy="${qy - ph + 1}" r="5" fill="#fff3c4" opacity="${0.35 * C.luces}"/>`;
      }
    }
    // Camiones que van y vienen por el muelle, al fondo
    {
      const ty = qy - 1,
        ts = Math.max(0.6, Math.min(1.1, H / 300));
      const cam = c =>
        `<g transform="scale(${ts})"><rect x="0" y="-13" width="26" height="11" rx="1.5" fill="${C.sil}" stroke="${c}" stroke-width=".8"/><path d="M27,-2 V-11 h6 l4,5 V-2 Z" fill="${c}"/><circle cx="6" cy="-1" r="2.4" fill="#0b1116"/><circle cx="20" cy="-1" r="2.4" fill="#0b1116"/><circle cx="32" cy="-1" r="2.4" fill="#0b1116"/>${C.luces ? `<circle cx="37" cy="-5" r="1.3" fill="#fff3c4"/>` : ""}</g>`;
      o +=
        `<g class="trucks">` +
        [
          ["#e5842f", 0],
          ["#2a6cb4", -5],
          ["#e5842f", -10],
        ]
          .map(
            ([c, dl]) =>
              `<g transform="translate(0,${ty})"><g class="drive" style="animation-delay:${dl}s">${cam(c)}</g></g>`
          )
          .join("") +
        `</g>`;
    }
    let wv = `M0,${seaY}`;
    for (let wx = 0; wx <= W + 40; wx += 40) wv += ` q10,-4 20,0 t20,0`;
    o += `<path d="${wv} V${H} H0 Z" fill="url(#mar)"/>`; // mar detrás
    o += `<g class="bob">${b}</g>`;
    o += `<path d="${wv} V${H} H0 Z" fill="${C.frente}" opacity=".5"/>`; // agua al frente, transparente
    o += `<g class="bob">${lb}</g>`;

    // ---- Mar ----
    o += `<path d="${wv}" stroke="${C.ola}" stroke-opacity=".5" fill="none"/>`;
    for (let i = 0; i < 18; i++) {
      const yy = seaY + 10 + r() * (H - seaY - 14);
      o += `<line x1="0" y1="${yy}" x2="${W}" y2="${yy}" stroke="${C.ola}" stroke-opacity=".14" stroke-dasharray="${20 + r() * 40} ${60 + r() * 80}" stroke-dashoffset="${r() * 200}"/>`;
    }
    // Reflejo del sol o la luna en el agua (camino de luz que titila)
    if (gris < 0.3) {
      const rg2 = rnd(31);
      let gl = "";
      for (let i = 0; i < 26; i++) {
        const yy = seaY + 6 + rg2() * (H - seaY - 8),
          ww = (6 + rg2() * 22) * (0.6 + (yy - seaY) / (H - seaY));
        gl += `<rect x="${ax - ww / 2 + (rg2() - 0.5) * 40}" y="${yy}" width="${ww}" height="1.6" rx=".8"/>`;
      }
      o += `<g class="brillo" fill="${C.astro}" opacity="${F === "noche" ? 0.35 : 0.55}">${gl}</g>`;
    }
    // Aves sobre el puerto (de día y sin lluvia)
    if (F !== "noche" && !gotas) {
      const ave = (x, y, sc, dl) =>
        `<g class="ave" style="animation-delay:${dl}s"><path transform="translate(${x},${y}) scale(${sc})" d="M-6,0 Q-3,-3 0,0 Q3,-3 6,0" stroke="${F === "dia" ? "#2b3a48" : "#3a2f3f"}" stroke-width="1.4" fill="none"/></g>`;
      o += ave(W * 0.2, H * 0.22, 1.2, 0) + ave(W * 0.24, H * 0.25, 0.9, -3) + ave(W * 0.62, H * 0.15, 1, -6);
    }
    const [rx] = P(120, 0);
    for (let i = 0; i < 5; i++) {
      const qx = rx - 30 + r() * 60,
        qw = 20 + r() * 30;
      if (C.luces)
        o += `<rect x="${qx}" y="${seaY + 8 + i * 7}" width="${qw}" height="2" fill="#ffcf6e" opacity="${(0.35 - i * 0.05) * C.luces}"/>`;
    }
    // Neblina sobre el horizonte
    if (CL === "niebla") o += `<rect y="${seaY - H * 0.35}" width="${W}" height="${H * 0.5}" fill="url(#bruma)"/>`;
    // Lluvia: gotas que caen sin cortes (dos copias, una arriba de la otra)
    if (gotas) {
      const rg = rnd(23);
      let gl = "";
      for (let i = 0; i < gotas; i++) {
        const gx = rg() * (W + 60) - 30,
          gy = rg() * H,
          gl2 = 8 + rg() * 10;
        gl += `<line x1="${gx}" y1="${gy}" x2="${gx - gl2 * 0.25}" y2="${gy + gl2}"/>`;
      }
      o += `<g class="lluvia" stroke="${F === "noche" ? "#9fb6cc" : "#e8f0f6"}" stroke-width="1.1" opacity="${CL === "llovizna" ? 0.4 : 0.6}" style="--h:${H}px"><g>${gl}</g><g transform="translate(0,${-H})">${gl}</g></g>`;
    }
    if (CL === "tormenta")
      o += `<rect class="rayo" width="${W}" height="${H}" fill="#eef4ff"/><path class="rayo" d="M${W * 0.72},0 l-${W * 0.02},${H * 0.18} h${W * 0.012} l-${W * 0.025},${H * 0.2}" stroke="#fff" stroke-width="2" fill="none"/>`;
    svg.dataset.fase = F;
    svg.dataset.clima = CL;
    // Los colores de la escena quedan en variables para que el Resumen combine con el buque
    const R = document.documentElement.style;
    R.setProperty("--esc-c0", C.cielo[0]);
    R.setProperty("--esc-c1", C.cielo[1]);
    R.setProperty("--esc-m0", C.mar[0]);
    R.setProperty("--esc-m1", C.mar[1]);
    R.setProperty("--esc-m2", C.mar[2]);
    R.setProperty("--esc-halo", C.halo);
    document.documentElement.dataset.fase = F;

    svg.innerHTML = o;
  }

  // ---- Día, amanecer, atardecer y noche según la hora del equipo ----
  const PAL = {
    noche: {
      cielo: ["#07111c", "#0c2440", "#1c4a6e"],
      halo: "#f28a2a",
      haloOp: 0.35,
      mar: ["#11507e", "#0b3658", "#061a2c"],
      frente: "#0d4a78",
      ola: "#7fb8e6",
      astro: "#f4efe2",
      astroGlow: 0.12,
      estrellas: 1,
      nubes: "",
      volcan: "#0f2236",
      pgrua: "#2b3c52",
      pgruaB: "#1a2635",
      sil: "#173a58",
      muelle: "#1b2a38",
      tolva: "#8a6d1c",
      tolvaP: "#5a4a1a",
      poste: "#33475a",
      luces: 1,
    },
    amanecer: {
      cielo: ["#2a3f6e", "#d9826a", "#ffc98a"],
      halo: "#ffb15e",
      haloOp: 0.55,
      mar: ["#3c6f97", "#1d4b72", "#0b2a45"],
      frente: "#26618f",
      ola: "#ffd9a8",
      astro: "#ffd27a",
      astroGlow: 0.4,
      estrellas: 0.35,
      nubes: "#f5b9a0",
      volcan: "#5a5f80",
      pgrua: "#c4b3ad",
      pgruaB: "#5c5568",
      sil: "#3d4f6e",
      muelle: "#5b6474",
      tolva: "#b8901e",
      tolvaP: "#6d5a20",
      poste: "#4c5568",
      luces: 0.6,
    },
    dia: {
      cielo: ["#3f8fd6", "#8cc8ef", "#d6ecf8"],
      halo: "#ffffff",
      haloOp: 0.25,
      mar: ["#2f8bc9", "#1c6aa3", "#0d3f66"],
      frente: "#2a7fbd",
      ola: "#e6f4ff",
      astro: "#ffe08a",
      astroGlow: 0.45,
      estrellas: 0,
      nubes: "#ffffff",
      volcan: "#8aa3b8",
      pgrua: "#e4e9ee",
      pgruaB: "#3d6b9a",
      sil: "#7d97ad",
      muelle: "#a9adae",
      tolva: "#e2b12a",
      tolvaP: "#8a6a14",
      poste: "#6b7480",
      luces: 0,
    },
    atardecer: {
      cielo: ["#28305e", "#c8604a", "#f9a65a"],
      halo: "#ff8a3d",
      haloOp: 0.6,
      mar: ["#3a5f8a", "#1b3f66", "#0a2440"],
      frente: "#24557f",
      ola: "#ffc690",
      astro: "#ffb35c",
      astroGlow: 0.45,
      estrellas: 0.25,
      nubes: "#e98a6e",
      volcan: "#4a4566",
      pgrua: "#9d8f9c",
      pgruaB: "#4b4562",
      sil: "#3a3f62",
      muelle: "#565466",
      tolva: "#b08a22",
      tolvaP: "#6a5520",
      poste: "#474a63",
      luces: 0.8,
    },
  };
  // Minutos desde la medianoche en hora de Guatemala (UTC-6 todo el año), sin importar el reloj del equipo
  const minGT = t => ((((t - 6 * 3600e3) % 864e5) + 864e5) % 864e5) / 6e4;
  function faseCielo(hora, clima) {
    const q = (location.search.match(/[?&]cielo=(\w+)/) || [])[1];
    if (q && PAL[q]) return q; // para probar: ?cielo=dia
    const h = minGT(hora ? new Date(hora).getTime() : Date.now());
    // Con la salida y puesta del sol de hoy en Puerto Quetzal; si no hay clima, horas típicas de la costa sur
    const sale = clima && clima.sale ? minGT(clima.sale) : 6 * 60 + 10,
      pone = clima && clima.pone ? minGT(clima.pone) : 17 * 60 + 45;
    if (h >= sale - 40 && h < sale + 45) return "amanecer";
    if (h >= sale + 45 && h < pone - 40) return "dia";
    if (h >= pone - 40 && h < pone + 35) return "atardecer";
    return "noche";
  }
  window.faseCielo = faseCielo;
  window.dibujarBarco = dibujarBarco;
})();
