/* =========================================================
   reporte.js · Reporte de Excel con diseño TAGSA (ExcelJS)

   API:  window.armarReporte(ExcelJS, datos, logo) -> Workbook
   - datos: lo arma exportar() en app.js.  logo: ArrayBuffer del PNG o null.
   - Hojas: Resumen, Bitácora, Unidades y hojas de datos
     (Arrastre, Pilotos, Proveedores, Productos, Buque) que se pueden
     volver a importar.
   ========================================================= */
(function () {
  "use strict";
  const AZUL = "FF1F5AA6",
    AZUL2 = "FF2A6CB4",
    NARANJA = "FFE5842F",
    NEGRO = "FF0D0D0D",
    GRIS = "FF5C6673",
    CLARO = "FFF2F5F9",
    LINEA = "FFDFE6EE",
    BLANCO = "FFFFFFFF",
    AZULCLARO = "FFE6EEF8",
    NARANJACLARO = "FFFCEBDD",
    VERDE = "FF15804C",
    ROJO = "FFD63C3C";
  const fill = c => ({ type: "pattern", pattern: "solid", fgColor: { argb: c } });
  const borde = (c = LINEA) => ({
    top: { style: "thin", color: { argb: c } },
    bottom: { style: "thin", color: { argb: c } },
    left: { style: "thin", color: { argb: c } },
    right: { style: "thin", color: { argb: c } },
  });
  const F_TM = "#,##0.00#", // TM exactas: 2 o 3 decimales, sin redondear
    F_ENT = "#,##0",
    F_PCT = "0.0%",
    F_FH = "dd/mm/yyyy hh:mm",
    F_H = "hh:mm";
  const fmtTM = v =>
    new Intl.NumberFormat("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(v || 0);
  const FUENTE = "Calibri";

  function armarReporte(ExcelJS, d, logo) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "TAGSA · Control de descarga";
    wb.created = new Date();
    const logoId = logo ? wb.addImage({ buffer: logo, extension: "png" }) : null;

    // ---------- utilidades ----------
    const encabezado = (ws, cols, titulo, sub) => {
      ws.properties.defaultRowHeight = 18;
      ws.views = [{ showGridLines: false }];
      const ult = cols;
      ws.getRow(1).height = 30;
      ws.getRow(2).height = 20;
      ws.getRow(3).height = 18;
      ws.getRow(4).height = 8;
      if (logoId != null) ws.addImage(logoId, { tl: { col: 0.15, row: 0.15 }, ext: { width: 84, height: 72 } });
      ws.mergeCells(1, 2, 1, ult);
      ws.mergeCells(2, 2, 2, ult);
      ws.mergeCells(3, 2, 3, ult);
      const t = ws.getCell(1, 2);
      t.value = titulo;
      t.font = { name: FUENTE, size: 20, bold: true, color: { argb: NEGRO } };
      t.alignment = { vertical: "middle" };
      const s = ws.getCell(2, 2);
      s.value = sub;
      s.font = { name: FUENTE, size: 12, color: { argb: GRIS } };
      const g = ws.getCell(3, 2);
      g.value = "Generado el " + d.generadoTxt + " · TAGSA, Transporte a Granel, S.A.";
      g.font = { name: FUENTE, size: 10, italic: true, color: { argb: GRIS } };
      // franja azul, naranja y negro
      for (let c = 1; c <= ult; c++) {
        const k = ws.getCell(4, c);
        const f = (c - 1) / ult;
        k.fill = fill(f < 0.45 ? AZUL : f < 0.75 ? NARANJA : NEGRO);
      }
      ws.getRow(5).height = 10;
      return 6;
    };
    const seccion = (ws, fila, cols, texto) => {
      ws.mergeCells(fila, 1, fila, cols);
      const c = ws.getCell(fila, 1);
      c.value = texto.toUpperCase();
      c.font = { name: FUENTE, size: 12, bold: true, color: { argb: BLANCO } };
      c.fill = fill(AZUL);
      c.alignment = { vertical: "middle", indent: 1 };
      ws.getRow(fila).height = 24;
      for (let k = 2; k <= cols; k++) ws.getCell(fila, k).fill = fill(AZUL);
      return fila + 1;
    };
    // tabla: columnas [{h, k, f, w, al}] ; filas: objetos ; total: objeto opcional
    const tabla = (ws, fila, cols, filas, total, opts = {}) => {
      const hr = ws.getRow(fila);
      hr.height = 32;
      cols.forEach((c, i) => {
        const x = hr.getCell(i + 1);
        x.value = c.h;
        x.font = { name: FUENTE, bold: true, size: 11, color: { argb: AZUL } };
        x.fill = fill(AZULCLARO);
        x.border = { bottom: { style: "medium", color: { argb: AZUL } } };
        x.alignment = { vertical: "middle", horizontal: c.f && c.f !== "txt" ? "right" : "left", wrapText: true };
      });
      let r = fila + 1;
      filas.forEach((o, j) => {
        const row = ws.getRow(r);
        cols.forEach((c, i) => {
          const x = row.getCell(i + 1);
          let v = typeof c.k === "function" ? c.k(o, j) : o[c.k];
          x.value = v == null || v === "" ? null : v;
          x.font = { name: FUENTE, size: 11, bold: !!c.b, color: { argb: c.color ? c.color(o) || NEGRO : NEGRO } };
          if (c.f && c.f !== "txt") x.numFmt = c.f;
          x.alignment = {
            vertical: c.wrap ? "top" : "middle",
            wrapText: !!c.wrap,
            horizontal: c.al || (c.f && c.f !== "txt" ? "right" : "left"),
          };
          x.border = { bottom: { style: "thin", color: { argb: LINEA } } };
          if (j % 2) x.fill = fill(CLARO);
          if (c.fillFn) {
            const fc = c.fillFn(o);
            if (fc) x.fill = fill(fc);
          }
        });
        r++;
      });
      if (total) {
        const row = ws.getRow(r);
        row.height = 20;
        cols.forEach((c, i) => {
          const x = row.getCell(i + 1);
          const v = total[c.k] ?? (i === 0 ? "Total" : null);
          x.value = v;
          x.font = { name: FUENTE, bold: true, size: 11 };
          if (c.f && c.f !== "txt") x.numFmt = c.f;
          x.alignment = { horizontal: c.f && c.f !== "txt" ? "right" : "left" };
          x.border = { top: { style: "medium", color: { argb: NEGRO } } };
          x.fill = fill(NARANJACLARO);
        });
        r++;
      }
      if (!filas.length) {
        ws.mergeCells(r, 1, r, cols.length);
        const x = ws.getCell(r, 1);
        x.value = opts.vacio || "Sin datos";
        x.font = { name: FUENTE, italic: true, color: { argb: GRIS } };
        r++;
      }
      return r + 1;
    };
    const anchos = (ws, w) => w.forEach((x, i) => (ws.getColumn(i + 1).width = x));
    const barra = p => {
      const n = Math.round(Math.max(0, Math.min(1, p)) * 20);
      return "█".repeat(n) + "░".repeat(20 - n);
    };

    // ---------- Resumen ----------
    {
      const ws = wb.addWorksheet("Resumen", {
        pageSetup: {
          orientation: "landscape",
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
        },
        properties: { tabColor: { argb: NARANJA } },
      });
      anchos(ws, [24, 16, 13, 14, 13, 15, 15, 34]);
      let f = encabezado(
        ws,
        8,
        "Reporte de descarga · " + (d.buque.nombre || "Buque"),
        [d.buque.viaje, d.buque.muelle, d.productos.map(p => p.nombre).join(", ")].filter(Boolean).join(" · ")
      );
      // Avance grande
      ws.mergeCells(f, 1, f + 1, 2);
      const pc = ws.getCell(f, 1);
      pc.value = d.avance;
      pc.numFmt = F_PCT;
      pc.font = { name: FUENTE, size: 34, bold: true, color: { argb: NARANJA } };
      pc.alignment = { vertical: "middle", horizontal: "center" };
      ws.mergeCells(f, 3, f, 8);
      const br = ws.getCell(f, 3);
      br.value = barra(d.avance);
      br.font = { name: "Consolas", size: 16, color: { argb: NARANJA } };
      br.alignment = { vertical: "bottom" };
      ws.mergeCells(f + 1, 3, f + 1, 8);
      const bt = ws.getCell(f + 1, 3);
      bt.value =
        `${fmtTM(d.k.desc)} de ${fmtTM(d.k.total)} TM descargadas` +
        (d.k.durTxt ? ` · ${d.k.durTxt}` : d.k.horas ? ` · ${d.k.horas.toFixed(1)} h de operación` : "") +
        (d.k.ultimo ? ` · último viaje ${d.k.ultimo}` : "");
      bt.font = { name: FUENTE, size: 11, color: { argb: GRIS } };
      ws.getRow(f).height = 30;
      ws.getRow(f + 1).height = 22;
      f += 3;
      // Tarjetas de cifras (4 por fila, 2 columnas cada una)
      const tarjetas = [
        ["Carga total", d.k.total, F_TM, " TM", NEGRO],
        ["Descargado", d.k.desc, F_TM, " TM", AZUL],
        ["Quedan en el buque", d.k.rest, F_TM, " TM", NARANJA],
        ["Despachadas", d.k.viajes, F_ENT, "", NEGRO],
        [d.k.acabo ? "Unidades activas" : "Unidades en circuito", d.k.circ, F_ENT, "", NEGRO],
        [d.k.acabo ? "Ritmo total" : "Ritmo", d.k.acabo ? d.k.ritmoTot : d.k.ritmo, F_ENT, " TM/h", AZUL],
        d.k.acabo
          ? ["Último camión", d.k.ultCamion || "—", null, "", NEGRO]
          : ["Fin estimado", d.k.eta || "—", null, "", NEGRO],
        ["Transportes", d.transportes.length, F_ENT, "", NEGRO],
      ];
      for (let i = 0; i < tarjetas.length; i += 4) {
        const fl = ws.getRow(f),
          fv = ws.getRow(f + 1);
        fl.height = 18;
        fv.height = 32;
        tarjetas.slice(i, i + 4).forEach(([l, v, nf, suf, col], j) => {
          const c0 = 1 + j * 2;
          ws.mergeCells(f, c0, f, c0 + 1);
          ws.mergeCells(f + 1, c0, f + 1, c0 + 1);
          const a = ws.getCell(f, c0),
            b = ws.getCell(f + 1, c0);
          a.value = l;
          a.font = { name: FUENTE, size: 10, color: { argb: GRIS } };
          a.alignment = { indent: 1, vertical: "bottom" };
          b.value = v;
          if (nf && typeof v === "number") b.numFmt = nf + (suf ? `"${suf}"` : "");
          b.font = { name: FUENTE, size: 18, bold: true, color: { argb: col } };
          b.alignment = { indent: 1, vertical: "middle", horizontal: "left" };
          for (const [rr, cc] of [
            [f, c0],
            [f, c0 + 1],
            [f + 1, c0],
            [f + 1, c0 + 1],
          ]) {
            const x = ws.getCell(rr, cc);
            x.fill = fill(CLARO);
          }
          ws.getCell(f, c0).border = {
            top: { style: "medium", color: { argb: col === NEGRO ? AZUL : col } },
            left: { style: "thin", color: { argb: BLANCO } },
          };
          ws.getCell(f, c0 + 1).border = { top: { style: "medium", color: { argb: col === NEGRO ? AZUL : col } } };
        });
        f += 3;
      }
      // Por transporte
      f = seccion(ws, f, 8, "Por transporte");
      f = tabla(
        ws,
        f,
        [
          { h: "Transporte", k: "t", b: true },
          { h: "Unidades (viajes)", k: "n", f: F_ENT },
          { h: "Camiones", k: "camiones", f: F_ENT },
          { h: "TM", k: "tm", f: F_TM },
          { h: "% del total", k: "pct", f: F_PCT },
          { h: "Prom. TM por viaje", k: "prom", f: F_TM },
          { h: "Prom. TM por unidad", k: "promU", f: F_TM },
          { h: "La que más lleva", k: "top" },
        ],
        d.transportes,
        d.transportes.length
          ? {
              t: "Total",
              n: sum(d.transportes, "n"),
              camiones: sum(d.transportes, "camiones"),
              tm: sum(d.transportes, "tm"),
              pct: 1,
            }
          : null,
        { vacio: "Sin viajes en el arrastre" }
      );
      // Por bodega
      f = seccion(ws, f, 8, "Por bodega");
      f = tabla(
        ws,
        f,
        [
          { h: "Bodega", k: o => "B" + o.b, b: true },
          { h: "Cantidad TM", k: "tot", f: F_TM },
          { h: "Descargado TM", k: "desc", f: F_TM },
          { h: "Queda TM", k: "rest", f: F_TM },
          { h: "Avance", k: "pct", f: F_PCT, color: o => (o.pct >= 1 ? VERDE : null) },
          {
            h: "",
            k: o =>
              barra(o.pct)
                .slice(0, 10)
                .replace(/./g, (c, i) => (i < Math.round(o.pct * 10) ? "█" : "░")),
            color: () => NARANJA,
          },
        ],
        d.bodegas,
        null
      );
      // Unidades fuera de operación
      f = seccion(ws, f, 8, "Unidades fuera de operación (más de 4 h sin aparecer en el arrastre)");
      f = tabla(
        ws,
        f,
        [
          { h: "Transporte", k: "t", b: true },
          { h: "Núm.", k: o => (o.n ? "#" + o.n : ""), al: "center", color: () => AZUL, b: true },
          { h: "Placa", k: "placa", b: true },
          { h: "Piloto", k: "piloto" },
          { h: "Último viaje", k: "ult", f: "dd/mm hh:mm" },
          { h: "Horas fuera", k: "horas", f: '0.0" h"', color: o => (o.horas >= 6 ? ROJO : NARANJA) },
        ],
        d.fuera,
        null,
        { vacio: "Ningún transporte ha sacado unidades." }
      );
      ws.headerFooter.oddFooter = "&L&8TAGSA · Reporte de descarga&R&8Página &P de &N";
    }

    // ---------- Bitácora ----------
    {
      const ws = wb.addWorksheet("Bitácora", {
        pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
        properties: { tabColor: { argb: AZUL } },
      });
      anchos(ws, [14, 14, 24, 11, 10, 12, 70]);
      let f = encabezado(
        ws,
        7,
        "Bitácora cada 4 horas",
        (d.buque.nombre || "") + " · qué transporte sacó cuántas unidades"
      );
      const dias = [...new Set(d.bitacora.map(x => x.fecha))];
      if (!dias.length) {
        ws.getCell(f, 1).value = "Sin viajes en el arrastre";
      }
      for (const dia of dias) {
        f = seccion(ws, f, 7, dia);
        const filas = d.bitacora.filter(x => x.fecha === dia);
        f = tabla(
          ws,
          f,
          [
            { h: "Bloque", k: "bloque", b: true },
            { h: "Total bloque", k: o => (o.primero ? o.totBloque : null), f: F_TM },
            { h: "Transporte", k: "t" },
            { h: "Unidades activas", k: "u", f: F_ENT },
            { h: "Viajes", k: "n", f: F_ENT },
            { h: "TM", k: "tm", f: F_TM },
            { h: "Placas (hora)", k: "placas", wrap: true },
          ],
          filas,
          { bloque: "Total del día", n: sum(filas, "n"), tm: sum(filas, "tm") }
        );
      }
    }

    // ---------- Unidades ----------
    {
      const ws = wb.addWorksheet("Unidades", { properties: { tabColor: { argb: AZUL2 } } });
      anchos(ws, [13, 14, 24, 22, 16, 10, 12, 18, 14]);
      let f = encabezado(ws, 9, "Unidades", "Viajes y TM de cada unidad de tus listados");
      const h0 = f;
      f = tabla(
        ws,
        f,
        [
          { h: "Núm.", k: o => (o.n ? "#" + o.n : ""), al: "center", color: () => AZUL, b: true },
          { h: "Placa", k: "placa", b: true },
          { h: "Piloto", k: "piloto" },
          { h: "Transporte", k: "t" },
          {
            h: "Estado",
            k: "est",
            color: o =>
              o.est === "En circuito" || o.est === "Terminó" ? VERDE : o.est === "Sin cerrar peso" ? NARANJA : GRIS,
          },
          { h: "Viajes", k: "viajes", f: F_ENT },
          { h: "TM", k: "tm", f: F_TM },
          { h: "Último viaje", k: "ult", f: F_FH },
          { h: "Vuelta prom. (h)", k: "vuelta", f: "0.0" },
        ],
        d.unidades,
        d.unidades.length ? { n: null, viajes: sum(d.unidades, "viajes"), tm: sum(d.unidades, "tm") } : null
      );
      ws.views = [{ state: "frozen", ySplit: h0, showGridLines: false }];
      if (d.unidades.length)
        ws.autoFilter = { from: { row: h0, column: 1 }, to: { row: h0 + d.unidades.length, column: 9 } };
    }

    // ---------- Salidas y regresos (más de 4 h sin aparecer en el arrastre) ----------
    if (d.salidas) {
      const ws = wb.addWorksheet("Salidas y regresos", { properties: { tabColor: { argb: ROJO } } });
      anchos(ws, [10, 22, 9, 13, 30, 14, 18, 18, 14, 14]);
      let f = encabezado(
        ws,
        10,
        "Salidas y regresos",
        "Unidades que pasaron más de 4 h sin aparecer en el arrastre: cuándo salieron y si regresaron"
      );
      const h0 = f;
      f = tabla(
        ws,
        f,
        [
          { h: "Día", k: "dia", b: true },
          { h: "Transporte", k: "t" },
          { h: "Núm.", k: o => (o.n ? "#" + o.n : ""), al: "center", color: () => AZUL, b: true },
          { h: "Placa", k: "placa", b: true },
          { h: "Piloto", k: "piloto" },
          { h: "Viajes hasta salir", k: "viajes", f: F_ENT },
          { h: "Salió (última carga)", k: "salio", f: F_FH },
          { h: "Regresó", k: "volvio", f: F_FH },
          { h: "Estado", k: "estado", b: true, color: o => (o.volvio ? VERDE : ROJO) },
          { h: "Tiempo fuera", k: "fuera" },
        ],
        d.salidas,
        null,
        { vacio: "Ninguna unidad se salió de la operación por más de 4 h." }
      );
      ws.views = [{ state: "frozen", ySplit: h0, showGridLines: false }];
    }

    // ---------- Demoras y tiempos ----------
    if (d.cierre) {
      const c = d.cierre,
        ws = wb.addWorksheet("Demoras", { properties: { tabColor: { argb: NARANJA } } });
      anchos(ws, [24, 20, 20, 14, 40]);
      let f = encabezado(
        ws,
        5,
        "Demoras y tiempos",
        `Horas operadas: ${c.operadasTxt || c.operadas + " h"} · Tiempo no operado: ${c.paradoTxt || c.parado + " h"} · Ritmo: ${c.tmh} TM por hora operada`
      );
      const h0 = f;
      f = tabla(
        ws,
        f,
        [
          { h: "Motivo", k: "motivo", b: true },
          { h: "Inicio", k: "ini", f: F_FH },
          { h: "Fin", k: "fin", f: F_FH },
          { h: "Minutos", k: "min", f: F_ENT },
          { h: "Observación", k: "obs" },
        ],
        c.demoras,
        c.demoras.length ? { motivo: "Total", min: sum(c.demoras, "min") } : null
      );
      ws.views = [{ state: "frozen", ySplit: h0, showGridLines: false }];
    }

    // ---------- Hojas de datos (se pueden volver a importar) ----------
    const hojaDatos = (nombre, cols, filas, color) => {
      const ws = wb.addWorksheet(nombre, { properties: { tabColor: { argb: color || GRIS } } });
      ws.columns = cols.map(c => ({ header: c.h, key: c.h, width: c.w || 14 }));
      filas.forEach(o => ws.addRow(cols.map(c => (o[c.k] == null || o[c.k] === "" ? null : o[c.k]))));
      const hr = ws.getRow(1);
      hr.height = 22;
      hr.eachCell(x => {
        x.font = { name: FUENTE, bold: true, color: { argb: BLANCO } };
        x.fill = fill(NEGRO);
        x.alignment = { vertical: "middle" };
        x.border = { bottom: { style: "medium", color: { argb: NARANJA } } };
      });
      ws.eachRow((row, i) => {
        if (i === 1) return;
        row.eachCell({ includeEmpty: true }, (x, j) => {
          x.font = { name: FUENTE, size: 11 };
          const c = cols[j - 1];
          if (c && c.f) x.numFmt = c.f;
          if (i % 2 === 1) x.fill = fill(CLARO);
          x.border = { bottom: { style: "thin", color: { argb: LINEA } } };
        });
      });
      ws.views = [{ state: "frozen", ySplit: 1 }];
      if (filas.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
      return ws;
    };
    hojaDatos(
      "Arrastre",
      [
        { h: "#", k: "i", w: 7 },
        { h: "Ciclo", k: "ciclo", w: 9 },
        { h: "Pase", k: "boleta", w: 12 },
        { h: "Núm.", k: "num", w: 7 },
        { h: "Placa", k: "placa", w: 13 },
        { h: "Piloto", k: "piloto", w: 22 },
        { h: "Transporte", k: "transporte", w: 20 },
        { h: "Fecha", k: "fecha", f: F_FH, w: 18 },
        { h: "Peso", k: "tm", f: F_TM, w: 11 },
        { h: "Saldo Acum.", k: "saldo", f: F_TM, w: 13 },
        { h: "Pendiente", k: "pendiente", f: F_TM, w: 13 },
        { h: "Bultos", k: "bultos", w: 9 },
        { h: "Proveedor", k: "proveedor", w: 20 },
        { h: "Producto", k: "producto", w: 16 },
      ],
      d.arrastre,
      NARANJA
    );
    hojaDatos(
      "Pilotos",
      [
        { h: "Transporte", k: "t", w: 22 },
        { h: "Núm.", k: "n", w: 7 },
        { h: "Piloto", k: "piloto", w: 26 },
        { h: "Placa", k: "placa", w: 13 },
        { h: "Licencia", k: "licencia", w: 14 },
        { h: "Teléfono", k: "telefono", w: 14 },
        { h: "Viajes", k: "viajes", w: 9 },
        { h: "TM", k: "tm", f: F_TM, w: 11 },
      ],
      d.pilotos,
      AZUL
    );
    hojaDatos(
      "Proveedores",
      [
        { h: "Proveedor", k: "nombre", w: 26 },
        { h: "Producto", k: "producto", w: 18 },
        { h: "Bodega", k: "bodega", w: 9 },
        { h: "Asignado TM", k: "asignado", f: F_TM, w: 14 },
        { h: "Descargado TM", k: "descargado", f: F_TM, w: 15 },
        { h: "Despachadas", k: "despachadas", w: 13 },
        { h: "En circuito", k: "circuito", w: 12 },
      ],
      d.proveedores
    );
    hojaDatos(
      "Productos",
      [
        { h: "Producto", k: "nombre", w: 22 },
        { h: "Color", k: "color", w: 12 },
      ],
      d.productos
    );
    hojaDatos(
      "Buque",
      [
        { h: "Campo", k: "campo", w: 26 },
        { h: "Valor", k: "valor", w: 30 },
      ],
      d.buqueFilas
    );
    return wb;
  }
  const sum = (a, k) => a.reduce((s, o) => s + (+o[k] || 0), 0);
  const fmt = n => new Intl.NumberFormat("es-GT", { maximumFractionDigits: 0 }).format(n || 0);
  window.armarReporte = armarReporte;
})();
