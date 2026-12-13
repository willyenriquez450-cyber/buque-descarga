/* =========================================================
   app.js · Tablero de descarga de buque (TAGSA)

   Responsabilidades
   - Estado de la operación (buque, proveedores, productos,
     transportes con sus listados de pilotos, arrastre e historial).
   - Lectura del arrastre general (pegado o Excel) y cálculos:
     TM descargadas, ritmo, unidades en circuito, alertas y fin estimado.
   - Pintar las 4 ventanas: Resumen, Unidades, Avance y Configuración.
   - Guardado: localStorage del equipo y, con llave, publicación en
     GitHub (data/estado.json) para que todos vean lo mismo.
   - Excel: importar (SheetJS) y exportar reporte (ExcelJS, ver reporte.js).

   Secciones
   Utilidades · Regiones · Datos de ejemplo · Estado · Viajes que cuentan ·
   Transportes y pilotos · Arrastre → proveedores · Leer arrastre · Cálculos ·
   Pintar pantalla · Historial de buques · Panel del gerente · Guardar ·
   Compartir · Eventos · Excel (importar / exportar) · Inicio
   ========================================================= */
{
  // ---------- Utilidades ----------
  const $ = s => document.querySelector(s);
  const esc = v =>
    String(v ?? "").replace(
      /[&<>"']/g,
      c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );
  const nf = new Intl.NumberFormat("es-GT", { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat("es-GT", { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // TM por piloto, como el arrastre
  // TM con el dato exacto (sin redondear): 379.25, 179.07, 680.00
  const ntm = new Intl.NumberFormat("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const num = v => {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    let t = String(v ?? "").replace(/[^\d.,-]/g, "");
    if (/,\d{3}(\D|$)/.test(t) || (t.includes(",") && t.includes("."))) t = t.replace(/,/g, "");
    else t = t.replace(",", ".");
    const n = parseFloat(t);
    return isFinite(n) ? n : 0;
  };
  const pad = n => String(n).padStart(2, "0");
  const fechaLocal = d =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  // Todas las horas se muestran en hora de Guatemala, en 24 h con a. m. / p. m. (05:21 a. m., 13:00 p. m.)
  const ZONA = "America/Guatemala";
  const fmtHora = new Intl.DateTimeFormat("es-GT", {
    timeZone: ZONA,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const fmtDia = new Intl.DateTimeFormat("es-GT", {
    timeZone: ZONA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  // Mañana: 05:21 a. m. · Tarde: 13:00 p. m., 14:00 p. m.
  const ampm = t => (+fmtHora.format(new Date(t)).slice(0, 2) < 12 ? " a. m." : " p. m.");
  const hm24 = t => fmtHora.format(new Date(t));
  const hm = t => hm24(t) + ampm(t);
  const diaHora = t => {
    const dia = fmtDia.format(new Date(t));
    return (dia === fmtDia.format(new Date()) ? "Hoy" : dia.slice(0, 5)) + " " + hm(t);
  };
  const PALETA = ["#e9b824", "#c79a55", "#8a5530", "#6f9a3c", "#e06a2c", "#8a6bb5", "#2f9dab", "#c24d6a"];
  const PAL_TRANS = ["#2f86de", "#f28a2a", "#46b07a", "#b07ae0", "#c9a21c", "#e05a6a", "#2aa5b8", "#6b7785"];
  const uid = () => Math.random().toString(36).slice(2, 9);
  const norm = s =>
    String(s ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]/g, "");
  // ---------- Regiones: cada plan guarda sus propios datos ----------
  const REGIONES = {
    pacifico: {
      id: "pacifico",
      nombre: "Plan Pacífico",
      puerto: "Puerto Quetzal",
      clave: "tagsa-buque-estado",
      archivo: "data/estado.json",
    },
    atlantico: {
      id: "atlantico",
      nombre: "Plan Atlántico",
      puerto: "Santo Tomás de Castilla",
      clave: "tagsa-buque-estado-atlantico",
      archivo: "data/estado-atlantico.json",
    },
  };
  const CON_REGIONES = false; // poner en true para mostrar Plan Pacífico / Plan Atlántico
  const REG = !CON_REGIONES
    ? REGIONES.pacifico
    : (() => {
        const q = (location.search.match(/[?&]region=(\w+)/) || [])[1];
        if (q && REGIONES[q]) return REGIONES[q];
        let u = null;
        try {
          u = localStorage.getItem("tagsa-region");
        } catch (e) {}
        return REGIONES[u] || REGIONES.pacifico;
      })();
  try {
    localStorage.setItem("tagsa-region", REG.id);
  } catch (e) {}
  const CLAVE = REG.clave;

  // ---------- Datos de ejemplo ----------
  function ejemplo(reg = REG) {
    const atl = reg.id === "atlantico";
    const inicio = new Date(Date.now() - 26 * 3600e3);
    inicio.setMinutes(0, 0, 0);
    const S = {
      v: 2,
      muestra: true,
      buque: atl
        ? {
            nombre: "MV Atlantic Pearl",
            viaje: "V-031",
            muelle: "Santo Tomás · Muelle 2",
            total: 28000,
            bodegas: 5,
            capBodegas: [],
            inicio: fechaLocal(inicio),
          }
        : {
            nombre: "MV Ocean Grace",
            viaje: "V-024",
            muelle: "Puerto Quetzal · Muelle 3",
            total: 35000,
            bodegas: 5,
            capBodegas: [],
            inicio: fechaLocal(inicio),
          },
      productos: [
        { id: "p1", nombre: "Maíz amarillo", color: "#e9b824" },
        { id: "p2", nombre: "Soya", color: "#c79a55" },
        { id: "p3", nombre: "DDGS", color: "#8a5530" },
      ],
      proveedores: [
        {
          id: "a1",
          nombre: "Granos del Norte",
          prod: "p1",
          bodega: 1,
          asignado: 0,
          descargado: 0,
          despachadas: 0,
          circuito: 6,
        },
        {
          id: "a2",
          nombre: "Avícola La Ceiba",
          prod: "p1",
          bodega: 2,
          asignado: 0,
          descargado: 0,
          despachadas: 0,
          circuito: 5,
        },
        {
          id: "a3",
          nombre: "Molinos del Centro",
          prod: "p2",
          bodega: 3,
          asignado: 0,
          descargado: 0,
          despachadas: 0,
          circuito: 7,
        },
        {
          id: "a4",
          nombre: "Pecuaria El Sauce",
          prod: "p2",
          bodega: 4,
          asignado: 0,
          descargado: 0,
          despachadas: 0,
          circuito: 3,
        },
        {
          id: "a5",
          nombre: "Nutrimix",
          prod: "p3",
          bodega: 5,
          asignado: 0,
          descargado: 0,
          despachadas: 0,
          circuito: 2,
        },
      ],
      viajes: [],
      arrastre: { actualizado: Date.now(), conCircuito: true },
    };
    if (atl) {
      S.proveedores[0].nombre = "Harinas de Oriente";
      S.proveedores[1].nombre = "Avícola Izabal";
      S.proveedores[3].nombre = "Concentrados del Motagua";
    }
    let seed = atl ? 29 : 11;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const trans = atl
      ? ["Transportes TAGSA", "Fletes del Caribe", "Transportes Izabal"]
      : ["Transportes TAGSA", "Fletes del Pacífico", "Transportes Ixchel", "Carga Pesada Quetzal"];
    const plan = atl
      ? [
          [0, 160, 0],
          [1, 90, 4],
          [2, 70, 8],
          [3, 25, 16],
          [4, 0, 26],
        ]
      : [
          [0, 230, 0],
          [1, 130, 6],
          [2, 170, 3],
          [3, 30, 18],
          [4, 0, 26],
        ]; // proveedor, viajes, hora en que empieza
    let boleta = 10001;
    for (const [pi, cant, desde] of plan) {
      const p = S.proveedores[pi];
      for (let i = 0; i < cant; i++) {
        const t = inicio.getTime() + (desde + ((26 - desde) * (i + r() * 0.8)) / cant) * 3600e3;
        const ti = Math.floor(r() * trans.length);
        S.viajes.push({
          boleta: String(boleta++),
          hora: Math.min(t, Date.now() - 6e4),
          transporte: trans[ti],
          placa: `C-${ti + 1}${pad(Math.floor(r() * 26))}BCD`,
          proveedor: p.nombre,
          producto: S.productos.find(x => x.id === p.prod).nombre,
          bodega: p.bodega,
          tm: Math.round((28 + r() * 6) * 100) / 100,
        });
      }
    }
    S.viajes.sort((a, b) => a.hora - b.hora);
    // Algunas unidades adentro que todavía no cierran peso
    {
      const ultP = {};
      for (const v of S.viajes) ultP[v.placa] = v;
      const cand = Object.values(ultP).filter(v => Date.now() - v.hora > 50 * 6e4 && Date.now() - v.hora < 3 * 3600e3);
      cand.slice(0, 5).forEach((v, i) =>
        S.viajes.push({
          boleta: String(boleta++),
          entrada: Date.now() - (15 + i * 17) * 6e4,
          hora: null,
          sinPeso: true,
          transporte: v.transporte,
          placa: v.placa,
          proveedor: v.proveedor,
          producto: v.producto,
          bodega: v.bodega,
          tm: 0,
        })
      );
    }
    // Listados de pilotos de ejemplo (uno por transporte)
    const nom = [
        "Juan",
        "Carlos",
        "Luis",
        "José",
        "Mario",
        "Pedro",
        "Edgar",
        "Byron",
        "Selvin",
        "Marvin",
        "Óscar",
        "Erick",
      ],
      ape = [
        "López",
        "García",
        "Pérez",
        "Morales",
        "Ramírez",
        "Hernández",
        "Cifuentes",
        "Ajú",
        "Chávez",
        "Orellana",
        "Barrios",
        "Tzul",
      ];
    S.transportes = trans.map((t, ti) => ({
      id: "t" + ti,
      nombre: t,
      archivo: "ejemplo.xlsx",
      fecha: Date.now(),
      pilotos: [...new Set(S.viajes.filter(v => v.transporte === t).map(v => v.placa))].map(pl => ({
        piloto: `${nom[Math.floor(r() * nom.length)]} ${ape[Math.floor(r() * ape.length)]}`,
        placa: pl,
        licencia: "A-" + (100000 + Math.floor(r() * 899999)),
        telefono: "",
      })),
    }));
    for (const v of S.viajes) {
      const t = S.transportes.find(x => x.nombre === v.transporte);
      const pl = t && t.pilotos.find(x => x.placa === v.placa);
      if (pl) v.piloto = pl.piloto;
    }
    // Historial de ejemplo: buques ya terminados
    const hist = atl
      ? [
          ["MV Caribbean Star", "V-029", 26500, 41, 18],
          ["MV Izabal Trader", "V-027", 31000, 50, 34],
          ["MV Golfo Dulce", "V-025", 24800, 44, 55],
        ]
      : [
          ["MV Pacific Dawn", "V-023", 33200, 46, 9],
          ["MV Santa Lucía", "V-022", 36800, 58, 24],
          ["MV Nordic Grain", "V-021", 30500, 44, 41],
          ["MV Ocean Pride", "V-020", 34100, 53, 60],
        ];
    S.historial = hist.map(([nombre, viaje, tm, horas, dias], i) => {
      const fin = Date.now() - dias * 864e5,
        ini = fin - horas * 3600e3,
        n = Math.round(tm / 31);
      const reparto = trans.map((t, j) => ({ t, w: 1 + ((i + j * 3) % 4) * 0.35 })),
        sw = reparto.reduce((a, x) => a + x.w, 0);
      return {
        id: "h" + i,
        ejemplo: true,
        cerrado: fin,
        region: reg.id,
        resumen: {
          nombre,
          viaje,
          muelle: S.buque.muelle,
          total: tm,
          desc: tm,
          viajes: n,
          inicio: ini,
          fin,
          horas,
          ritmo: tm / horas,
          porT: reparto.map(x => ({ t: x.t, n: Math.round((n * x.w) / sw), tm: Math.round((tm * x.w) / sw) })),
          porP: S.productos.map((pr, j) => ({
            p: pr.nombre,
            color: pr.color,
            tm: Math.round(tm * [0.5, 0.3, 0.2][j]),
          })),
        },
        datos: null,
      };
    });
    return S;
  }

  // ---------- Estado de la página ----------
  let S = ejemplo();
  let ultimoCompartido = 0, // hora (t) de los últimos datos compartidos que ya tenemos
    sinPublicar = false; // hay cambios de este equipo esperando a publicarse
  let historial = [],
    art = null,
    soloLectura = false,
    timer = null,
    dl = null,
    fechaSel = null,
    bloqueSel = null;

  const toast = m => {
    const t = $("#toast");
    t.textContent = m;
    t.classList.add("on");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove("on"), 3400);
  };
  const estado = (m, sucio) => {
    const p = $("#st");
    p.textContent = m;
    p.classList.toggle("dirty", !!sucio);
  };
  const prod = id => S.productos.find(p => p.id === id) || { nombre: "Sin producto", color: "#777" };
  const nBodegas = () => Math.max(1, Math.min(9, Math.round(num(S.buque.bodegas)) || 1));
  // ---------- Viajes que cuentan: solo tus listados y su transporte ----------
  // Solo cuentan los viajes de las placas/pilotos de tus listados (si hay listados y está activado)
  const hayListados = () => (S.transportes || []).some(t => t.pilotos && t.pilotos.length);
  const filtrando = () => hayListados(); // con listados, solo cuentan tus pilotos
  // Nombre de transporte sin palabras de relleno: "Transportes Reyes Aldana, S.A." = "Reyes Aldana"
  const claveTransporte = t =>
    norm(
      String(t ?? "")
        .toLowerCase()
        .replace(/\b(transportes?|trans|s\.?\s?a\.?|sociedad an[oó]nima|ltda|cia)\b\.?/g, " ")
    );
  // Con listados de pilotos, un viaje cuenta solo si su placa está en un listado
  // y el transporte del arrastre es el mismo de ese listado (avance, unidades, bitácora y alertas)
  function viajesVis() {
    const vs = S.viajes || [];
    if (!filtrando()) return vs;
    const porPlaca = new Map(),
      porPiloto = new Map();
    for (const t of S.transportes)
      for (const p of t.pilotos || []) {
        if (p.placa) porPlaca.set(norm(p.placa), t.nombre);
        if (p.piloto) porPiloto.set(norm(p.piloto), t.nombre);
      }
    const mismoTransporte = (lista, v) => {
      const arr = claveTransporte(v.trArr || v.transporte);
      lista = claveTransporte(lista);
      return !lista || !arr || lista === arr || lista.includes(arr) || arr.includes(lista);
    };
    return vs.filter(v => {
      const k = v.placa ? norm(v.placa) : "";
      if (k && porPlaca.has(k)) return mismoTransporte(porPlaca.get(k), v);
      const pk = !v.placa && v.piloto ? norm(v.piloto) : "";
      return !!pk && porPiloto.has(pk) && mismoTransporte(porPiloto.get(pk), v);
    });
  }
  // Índice del transporte con listado al que corresponde un nombre del arrastre (o -1)
  function listaDeTransporte(nombre) {
    const arr = claveTransporte(nombre);
    if (!arr) return -1;
    return (S.transportes || []).findIndex(t => {
      const c = claveTransporte(t.nombre);
      return (t.pilotos || []).length && c && (c === arr || c.includes(arr) || arr.includes(c));
    });
  }
  // Placas del arrastre de un transporte con listado que no están en ese listado
  function placasNuevas() {
    const enLista = new Set();
    for (const t of S.transportes || []) for (const p of t.pilotos || []) if (p.placa) enLista.add(norm(p.placa));
    const m = new Map();
    for (const v of S.viajes || []) {
      if (!v.placa || enLista.has(norm(v.placa))) continue;
      const i = listaDeTransporte(v.trArr || v.transporte);
      if (i < 0) continue;
      const k = norm(v.placa),
        o = m.get(k) || { i, placa: v.placa, piloto: v.piloto || "", n: 0, tm: 0, last: 0 };
      o.n++;
      o.tm += v.tm || 0;
      o.last = Math.max(o.last, v.hora || 0);
      m.set(k, o);
    }
    return [...m.values()];
  }
  const salidos = () => viajesVis().filter(v => v.tm > 0);
  const todos = () => viajesVis().filter(v => v.tm > 0); // lo que cuenta para el avance (tus listados, si hay)
  const todoArrastre = () => (S.viajes || []).filter(v => v.tm > 0);
  const conArrastre = () => (S.viajes || []).length > 0;
  const colorTrans = (() => {
    const m = {};
    return nombre => {
      const k = norm(nombre);
      if (!(k in m)) m[k] = PAL_TRANS[Object.keys(m).length % PAL_TRANS.length];
      return m[k];
    };
  })();
  const colorProdNombre = nm => (S.productos.find(p => norm(p.nombre) === norm(nm)) || { color: "#c9a24a" }).color;

  // ---------- Transportes y pilotos ----------
  function slots() {
    S.transportes = S.transportes || [];
    while (S.transportes.length < 5) S.transportes.push({ id: uid(), nombre: "", archivo: "", fecha: 0, pilotos: [] });
    return S.transportes.slice(0, 5);
  }
  const nombreSlot = (t, i) => t.nombre || `Transporte ${i + 1}`;
  // Número de unidad: el orden de la placa en el listado de su transporte (#1, #2…)
  let _mpCache = null,
    _mpKey = "";
  function numUnidad(placa) {
    if (!placa) return 0;
    const key = (S.transportes || []).map(t => (t.pilotos || []).length + (t.fecha || 0)).join("|");
    if (key !== _mpKey) {
      _mpKey = key;
      _mpCache = {};
      slots().forEach(t =>
        t.pilotos.forEach((p, j) => {
          if (p.placa) _mpCache[norm(p.placa)] = j + 1;
        })
      );
    }
    return _mpCache[norm(placa)] || 0;
  }
  const conNum = placa => {
    const n = numUnidad(placa);
    return n ? `#${n} · ${placa}` : placa || "";
  };
  const numHtml = placa => {
    const n = numUnidad(placa);
    return n ? `<em class="un">#${n}</em>` : "";
  };
  function mapaPlacas() {
    const m = {};
    slots().forEach((t, i) => {
      for (const p of t.pilotos) if (p.placa) m[norm(p.placa)] = { i, t, p };
    });
    return m;
  }
  function leerPilotos(matriz) {
    const hi = matriz.findIndex(r => r && r.filter(c => String(c ?? "").trim()).length >= 2);
    if (hi < 0) return [];
    const h = matriz[hi].map(c => norm(c));
    const col = ks => h.findIndex(x => x && ks.some(k => x.startsWith(k) || (k.length > 4 && x.includes(k))));
    const cPil = col(["piloto", "nombre", "conductor", "chofer", "motorista"]),
      cPla = col(["placa", "cabezal", "camion", "unidad"]),
      cLic = col(["licencia"]),
      cTel = col(["telefono", "tel", "celular", "cel"]);
    if (cPil < 0 && cPla < 0) return null;
    return matriz
      .slice(hi + 1)
      .filter(r => r && r.some(c => String(c ?? "").trim()))
      .map(r => ({
        piloto: cPil >= 0 ? String(r[cPil] ?? "").trim() : "",
        placa:
          cPla >= 0
            ? String(r[cPla] ?? "")
                .trim()
                .toUpperCase()
            : "",
        licencia: cLic >= 0 ? String(r[cLic] ?? "").trim() : "",
        telefono: cTel >= 0 ? String(r[cTel] ?? "").trim() : "",
      }))
      .filter(p => p.piloto || p.placa);
  }

  // ---------- Arrastre → proveedores ----------
  function productoPorNombre(nm) {
    nm = String(nm ?? "").trim();
    if (!nm) return null;
    let p = S.productos.find(x => norm(x.nombre) === norm(nm));
    if (!p) {
      p = { id: uid(), nombre: nm, color: PALETA[S.productos.length % PALETA.length] };
      S.productos.push(p);
    }
    return p;
  }
  // Si el arrastre no trae proveedor ni producto y solo hay un proveedor (o un producto),
  // los viajes son de ese proveedor / producto (caso normal: un consignatario por buque)
  const esDelProveedor = (v, p) =>
    v.proveedor ? norm(v.proveedor) === norm(p.nombre) : S.proveedores.length === 1 && S.proveedores[0] === p;
  function esDelProducto(v, pr) {
    if (v.producto) return norm(v.producto) === norm(pr.nombre);
    const f = S.proveedores.filter(x => x.prod === pr.id);
    if (v.proveedor) return f.some(x => norm(x.nombre) === norm(v.proveedor));
    const usados = [...new Set(S.proveedores.map(x => x.prod).filter(Boolean))];
    return usados.length ? usados.length === 1 && usados[0] === pr.id : S.productos.length === 1;
  }
  function aplicarArrastre() {
    if (!conArrastre()) return;
    const mp = mapaPlacas();
    for (const v of S.viajes) {
      if (v.trArr == null) v.trArr = v.transporte || "";
      const m = v.placa && mp[norm(v.placa)];
      if (!m) {
        v.transporte = v.trArr || v.transporte;
        continue;
      }
      // La placa está en un listado: el transporte es el del listado
      const nom = String(m.t.nombre || "").trim();
      v.transporte = nom || (v.trArr && v.trArr !== "Sin transporte" ? v.trArr : nombreSlot(m.t, m.i));
      if (!v.piloto && m.p.piloto) v.piloto = m.p.piloto;
    }
    const sal = salidos();
    for (const v of viajesVis()) {
      if (!v.proveedor) continue;
      if (!S.proveedores.some(p => norm(p.nombre) === norm(v.proveedor))) {
        const pr = productoPorNombre(v.producto);
        S.proveedores.push({
          id: uid(),
          nombre: v.proveedor,
          prod: pr ? pr.id : S.productos[0]?.id || "",
          bodega: num(v.bodega) || 0,
          asignado: 0,
          descargado: 0,
          despachadas: 0,
          circuito: 0,
        });
      } else if (v.producto) productoPorNombre(v.producto);
    }
    for (const p of S.proveedores) {
      const mios = sal.filter(v => esDelProveedor(v, p));
      p.descargado = Math.round(mios.reduce((a, v) => a + v.tm, 0) * 100) / 100;
      p.despachadas = mios.length;
      if (S.arrastre.conCircuito) p.circuito = viajesVis().filter(v => !(v.tm > 0) && esDelProveedor(v, p)).length;
      if (!num(p.bodega)) {
        const b = mios.find(v => num(v.bodega));
        if (b) p.bodega = num(b.bodega);
      }
    }
    const mb = Math.max(0, ...S.proveedores.map(p => num(p.bodega)), ...S.viajes.map(v => num(v.bodega)));
    if (mb > num(S.buque.bodegas)) S.buque.bodegas = Math.min(9, mb);
    if (!S.buque.inicio && sal.length) S.buque.inicio = fechaLocal(new Date(sal[0].hora));
  }

  // ---------- Leer arrastre (pegado o Excel) ----------
  const CAMPOS = {
    boleta: ["pase", "boleta", "ticket", "guia", "envio", "correlativo"],
    ciclo: ["ciclo"],
    saldo: ["saldo", "acumulado"],
    pendiente: ["pendiente", "pordescargar", "restante"],
    bultos: ["bultos", "sacos"],
    fechahora: ["fechahora", "fechayhora", "fechasalida", "horasalida", "salida", "hora"],
    fecha: ["fecha"],
    entrada: ["horaentrada", "entrada", "ingreso"],
    transporte: ["transporte", "transportista", "empresa", "linea", "fletero"],
    placa: ["placa", "camion", "unidad", "cabezal"],
    piloto: ["piloto", "conductor", "chofer", "motorista"],
    proveedor: ["proveedor", "cliente", "consignatario", "importador", "dueno"],
    producto: ["producto", "grano", "mercaderia"],
    bodega: ["bodega", "hold"],
    neto: ["pesoneto", "neto", "tm", "toneladas", "peso"],
    bruto: ["pesobruto", "bruto"],
    tara: ["tara"],
  };
  function mapearEncabezados(headers) {
    const m = {},
      usados = new Set();
    const orden = [
      "entrada",
      "bruto",
      "tara",
      "saldo",
      "pendiente",
      "bultos",
      "ciclo",
      "fechahora",
      "fecha",
      "boleta",
      "transporte",
      "placa",
      "piloto",
      "proveedor",
      "producto",
      "bodega",
      "neto",
    ];
    for (const campo of orden) {
      for (let i = 0; i < headers.length; i++) {
        if (usados.has(i)) continue;
        const h = norm(headers[i]);
        if (!h) continue;
        if (CAMPOS[campo].some(k => h.startsWith(k) || (k.length > 4 && h.includes(k)))) {
          m[campo] = i;
          usados.add(i);
          break;
        }
      }
    }
    m.kg = [m.neto, m.bruto].some(i => i != null && /kg|kilo/i.test(String(headers[i])));
    return m;
  }
  function aFecha(v, base) {
    if (v instanceof Date) return isNaN(v) ? null : v.getTime();
    if (typeof v === "number") {
      // número de serie de Excel
      if (v > 20000) {
        const utc = (v - 25569) * 864e5;
        return Math.round(utc + new Date(utc).getTimezoneOffset() * 6e4);
      }
      if (v >= 0 && v < 1 && base != null) {
        const d = new Date(base);
        d.setHours(0, 0, 0, 0);
        return d.getTime() + Math.round(v * 864e5);
      }
      return null;
    }
    const s = String(v ?? "").trim();
    if (!s) return null;
    let m = s.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
    m = s.match(
      /(?<!\d)(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?\s*m\.?)?)?/i
    );
    if (m) {
      let [, d, mo, y, h = 0, mi = 0, se = 0, ap] = m;
      y = +y < 100 ? 2000 + +y : +y;
      h = +h;
      if (ap && /p/i.test(ap) && h < 12) h += 12;
      if (ap && /a/i.test(ap) && h === 12) h = 0;
      return new Date(y, mo - 1, d, h, mi, se).getTime();
    }
    m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s*m\.?)?$/i);
    if (m) {
      let h = +m[1];
      if (m[3] && /p/i.test(m[3]) && h < 12) h += 12;
      if (m[3] && /a/i.test(m[3]) && h === 12) h = 0;
      const d = base != null ? new Date(base) : new Date();
      d.setHours(h, +m[2], 0, 0);
      return d.getTime();
    }
    return null;
  }
  function filasAViajes(matriz) {
    const hi = matriz.findIndex(r => r && r.filter(c => String(c ?? "").trim()).length >= 3);
    if (hi < 0) return { viajes: [], faltan: ["encabezados"] };
    const m = mapearEncabezados(matriz[hi].map(c => String(c ?? "")));
    const faltan = [];
    if (m.neto == null && m.bruto == null) faltan.push("Peso neto");
    if (m.transporte == null) faltan.push("Transporte");
    const viajes = [];
    for (const r of matriz.slice(hi + 1)) {
      if (!r || !r.some(c => String(c ?? "").trim())) continue;
      const g = k => (m[k] != null ? r[m[k]] : "");
      const fechaBase = m.fecha != null ? aFecha(g("fecha")) : null;
      let hora = m.fechahora != null ? aFecha(g("fechahora"), fechaBase) : fechaBase;
      const entrada = m.entrada != null ? aFecha(g("entrada"), fechaBase) : null;
      let tm = m.neto != null ? num(g("neto")) : 0;
      if (!tm && m.bruto != null) tm = num(g("bruto")) - num(g("tara"));
      if (m.kg || tm > 200) tm = tm / 1000;
      tm = Math.round(tm * 1000) / 1000;
      if (!(tm > 0) && !entrada) {
        // pase sin peso: la unidad entró pero no ha cerrado peso
        if (hora != null && String(g("placa") ?? "").trim()) {
          viajes.push({
            boleta: String(g("boleta") ?? "").trim(),
            ciclo: String(g("ciclo") ?? "").trim(),
            hora: null,
            entrada: hora,
            sinPeso: true,
            tm: 0,
            transporte: (s => (s && s === s.toLowerCase() ? s.replace(/\b\p{L}/gu, c => c.toUpperCase()) : s))(
              String(g("transporte") || "Sin transporte")
                .trim()
                .replace(/\s+/g, " ")
            ),
            placa: String(g("placa")).trim(),
            piloto: String(g("piloto") ?? "").trim(),
          });
        }
        continue;
      }
      if (tm > 0 && hora == null) hora = entrada ?? Date.now();
      const tr = String(g("transporte") || "Sin transporte")
        .trim()
        .replace(/\s+/g, " ");
      viajes.push({
        boleta: String(g("boleta") ?? "").trim(),
        ciclo: String(g("ciclo") ?? "").trim(),
        saldo: m.saldo != null ? num(g("saldo")) : null,
        pendiente: m.pendiente != null ? num(g("pendiente")) : null,
        bultos: m.bultos != null ? num(g("bultos")) : null,
        hora: tm > 0 ? hora : null,
        entrada,
        transporte:
          tr === tr.toLowerCase() || tr === tr.toUpperCase()
            ? tr.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())
            : tr,
        placa: String(g("placa") ?? "").trim(),
        piloto: String(g("piloto") ?? "").trim(),
        proveedor: String(g("proveedor") ?? "").trim(),
        producto: String(g("producto") ?? "").trim(),
        bodega: num(String(g("bodega") ?? "").replace(/\D/g, "")),
        tm: tm > 0 ? tm : 0,
      });
    }
    return { viajes, faltan, conCircuito: m.entrada != null || viajes.some(v => v.sinPeso) };
  }
  // Algunos sistemas sacan el arrastre en hora UTC (6 h adelante de Guatemala).
  // Si los viajes quedan después de la hora en que se cargó el arrastre, se corrigen
  // restando la diferencia de zona horaria. Devuelve lo que se restó (ms) o 0.
  function corregirHoras(viajes, ref) {
    const hs = viajes.map(v => v.hora).filter(Boolean);
    if (!hs.length || !ref) return 0;
    const max = Math.max(...hs),
      zona = new Date(max).getTimezoneOffset() * 6e4,
      margen = 15 * 6e4;
    if (max <= ref + margen || zona <= 0 || max - zona > ref + margen) return 0;
    for (const v of viajes) {
      if (v.hora) v.hora -= zona;
      if (v.entrada) v.entrada -= zona;
    }
    return zona;
  }
  function cargarViajes(res, origen) {
    if (!res.viajes.length) {
      toast(
        res.faltan.length ? `No encontré columnas: ${res.faltan.join(", ")}.` : "No encontré viajes en lo que pegaste."
      );
      return;
    }
    foto();
    if (S.muestra) {
      S.viajes = [];
      S.proveedores = [];
      S.buque.inicio = "";
      S.historial = (S.historial || []).filter(h => !h.ejemplo);
      S.transportes = (S.transportes || []).filter(t => t.archivo !== "ejemplo.xlsx");
    }
    const agregar = $("#agregar").checked && !S.muestra;
    let nuevos = res.viajes;
    const corrida = corregirHoras(nuevos, Date.now());
    if (agregar) {
      const clave = v =>
        v.boleta ? "b" + norm(v.boleta).replace(/^0+/, "") : `${norm(v.transporte)}|${norm(v.placa)}|${v.hora}|${v.tm}`;
      const ya = new Set(S.viajes.filter(v => v.tm > 0).map(clave));
      nuevos = res.viajes.filter(v => !ya.has(clave(v)));
      S.viajes = S.viajes.filter(v => v.tm > 0).concat(nuevos);
    } else S.viajes = nuevos;
    S.viajes.sort((a, b) => (a.hora ?? a.entrada ?? 0) - (b.hora ?? b.entrada ?? 0));
    const eraMuestra = S.muestra;
    S.arrastre = { actualizado: Date.now(), conCircuito: !!res.conCircuito, totalBuque: 0 };
    const conSaldo = S.viajes.filter(v => v.saldo != null && v.pendiente != null && v.tm > 0);
    if (conSaldo.length) {
      const u = conSaldo.reduce((a, v) => (v.saldo > a.saldo ? v : a));
      S.arrastre.totalBuque = Math.round((u.saldo + u.pendiente) * 100) / 100;
      if (eraMuestra) S.buque.total = 0;
    }
    S.muestra = false;
    fechaSel = null;
    bloqueSel = null;
    aplicarArrastre();
    guardarLocal();
    render(true);
    programarGuardado();
    const sal = nuevos.filter(v => v.tm > 0);
    toast(
      `${origen}: ${sal.length} viajes, ${ntm.format(sal.reduce((a, v) => a + v.tm, 0))} TM` +
        (res.faltan.length ? ` · faltó: ${res.faltan.join(", ")}` : "") +
        (corrida ? ` · horas pasadas a hora de Guatemala (−${corrida / 3600e3} h)` : "")
    );
  }

  // ---------- Cálculos ----------
  function cargaTotal() {
    const t = num(S.buque.total);
    if (t > 0) return t;
    if (S.arrastre && S.arrastre.totalBuque > 0) return S.arrastre.totalBuque;
    const caps = (S.buque.capBodegas || []).slice(0, nBodegas()).reduce((a, v) => a + num(v), 0);
    if (caps > 0) return caps;
    return S.proveedores.reduce((a, p) => a + num(p.asignado), 0);
  }
  // Unidades (camiones) a partir del arrastre y los listados
  // Bloques de 4 horas: 00–04, 04–08, … 20–24
  const bloqueDe = t => {
    const d = new Date(t),
      h = Math.floor(d.getHours() / 4) * 4;
    return [
      new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime(),
      new Date(d.getFullYear(), d.getMonth(), d.getDate(), h + 4).getTime(),
    ];
  };
  function rangoUltimo() {
    const sal = salidos();
    return bloqueDe(sal.length ? Math.max(...sal.map(v => v.hora)) : Date.now());
  }
  function rangoSel() {
    if (!fechaSel || bloqueSel == null) return rangoUltimo();
    const [y, m, d] = fechaSel.split("-").map(Number);
    return [new Date(y, m - 1, d, bloqueSel * 4).getTime(), new Date(y, m - 1, d, bloqueSel * 4 + 4).getTime()];
  }
  function unidades(rango) {
    const vis = viajesVis(),
      sal = vis.filter(v => v.tm > 0);
    const [ra, rb] = rango || rangoUltimo();
    const ult = sal.length ? Math.max(...sal.map(v => v.hora)) : Date.now();
    // Referencia: la hora de salida más reciente del arrastre (no el reloj del equipo)
    const ref = ult;
    const m = {};
    const clave = (placa, piloto) => (placa ? "p" + norm(placa) : "n" + norm(piloto));
    slots().forEach((t, i) => {
      for (const p of t.pilotos) {
        const k = clave(p.placa, p.piloto);
        if (!m[k])
          m[k] = { placa: p.placa, piloto: p.piloto, transporte: nombreSlot(t, i), salidas: [], tm: 0, entrada: null };
      }
    });
    for (const v of vis) {
      const k = clave(v.placa, v.piloto);
      if (k === "p" || k === "n") continue;
      const u =
        m[k] ||
        (m[k] = { placa: v.placa, piloto: v.piloto, transporte: v.transporte, salidas: [], tm: 0, entrada: null });
      if (!u.piloto && v.piloto) u.piloto = v.piloto;
      if ((!u.transporte || u.transporte === "Sin transporte") && v.transporte) u.transporte = v.transporte;
      if (v.tm > 0) {
        u.salidas.push(v.hora);
        (u.viajes || (u.viajes = [])).push({ hora: v.hora, tm: v.tm });
        u.tm += v.tm;
      } else if (v.entrada) u.entrada = Math.max(u.entrada || 0, v.entrada);
    }
    const lista = Object.values(m).map(u => {
      u.salidas.sort((a, b) => a - b);
      u.last = u.salidas[u.salidas.length - 1] || 0;
      const difs = [];
      for (let i = 1; i < u.salidas.length; i++) {
        const d = u.salidas[i] - u.salidas[i - 1];
        if (d > 5 * 6e4 && d < 12 * 3600e3) difs.push(d);
      }
      u.vuelta = difs.length ? difs.reduce((a, d) => a + d, 0) / difs.length : 0;
      u.enB = u.salidas.filter(h => h >= ra && h < rb);
      u.tmB = 0;
      const enRango = u.entrada && u.entrada >= ra && u.entrada < rb && u.entrada > (u.enB[u.enB.length - 1] || 0);
      u.abierta = !!(u.entrada && u.entrada > u.last);
      // En circuito: salió en el arrastre en las últimas 4 h. Si pasan 4 h sin salir, va a Alertas.
      const reciente = u.last && u.last <= ref && ref - u.last <= 4 * 3600e3;
      u.est = enRango || (u.abierta && ref - u.entrada <= 4 * 3600e3) ? "d" : reciente ? "c" : "f";
      u.parada = !u.abierta && u.last && ref - u.last > 4 * 3600e3 && ref - u.last < 24 * 3600e3;
      return u;
    });
    const vueltas = lista.filter(u => u.vuelta).map(u => u.vuelta);
    for (const v of sal)
      if (v.hora >= ra && v.hora < rb) {
        const u = m[clave(v.placa, v.piloto)];
        if (u) u.tmB += v.tm;
      }
    return {
      lista,
      ref,
      ra,
      rb,
      vuelta: vueltas.length ? vueltas.reduce((a, d) => a + d, 0) / vueltas.length : 0,
      conEntrada: vis.some(v => v.entrada),
    };
  }
  const dur = ms => {
    const h = Math.floor(ms / 3600e3),
      mi = Math.round((ms % 3600e3) / 6e4);
    return h ? `${h} h ${pad(mi)} min` : `${mi} min`;
  };

  function totales() {
    const T = { asig: cargaTotal(), desc: 0, desp: 0, circ: 0 };
    for (const p of S.proveedores) T.circ += num(p.circuito);
    if (conArrastre()) {
      const s = todos(),
        mi = salidos();
      T.desc = s.reduce((a, v) => a + v.tm, 0);
      T.desp = s.length;
      T.ultima = s.length ? Math.max(...s.map(v => v.hora)) : null;
      T.mioTm = mi.reduce((a, v) => a + v.tm, 0);
      T.mioN = mi.length;
      const U = unidades();
      T.circ = U.lista.filter(u => u.est !== "f").length;
    } else
      for (const p of S.proveedores) {
        T.desc += num(p.descargado);
        T.desp += num(p.despachadas);
      }
    T.rest = Math.max(T.asig - T.desc, 0);
    T.pct = T.asig ? Math.min(1, T.desc / T.asig) : 0;
    const ini = S.buque.inicio ? new Date(S.buque.inicio) : null;
    T.horas = ini && !isNaN(ini) ? (Date.now() - ini) / 3600e3 : 0;
    T.ritmo = T.horas > 0.25 && T.desc > 0 ? T.desc / T.horas : 0;
    if (conArrastre()) {
      // Ritmo real: TM de tus viajes en las últimas 3 h entre el tiempo que de verdad lleva esa ventana.
      // Si la descarga empezó hace menos de 3 h, se divide entre lo que lleva (mínimo 30 min).
      const sal = todos(),
        // "Ahora" = cuando se actualizó el arrastre (lo último que se sabe), así el fin no se corre solo con el reloj
        ahora = Math.max(T.ultima || 0, (S.arrastre && S.arrastre.actualizado) || 0) || Date.now(),
        primero = sal.length ? Math.min(...sal.map(v => v.hora)) : ahora,
        desde = Math.max(ahora - 3 * 3600e3, primero),
        horasV = Math.max(0.5, (ahora - desde) / 3600e3),
        tm3 = sal.filter(v => v.hora >= desde && v.hora <= ahora).reduce((a, v) => a + v.tm, 0);
      if (tm3) {
        T.ritmo = tm3 / horasV;
        T.ritmo3 = true;
        T.etaBase = ahora;
      } else if (sal.length) {
        // Sin viajes en las últimas 3 h: promedio desde el primer viaje del arrastre
        T.ritmo = T.desc / Math.max(0.5, (ahora - primero) / 3600e3);
        T.etaBase = ahora;
      }
    }
    // Fin = (hora del último arrastre) + TM que faltan / ritmo. Solo cambia cuando se pega un arrastre nuevo.
    if (T.ritmo && T.rest) {
      const falta = (T.rest / T.ritmo) * 3600e3,
        base = T.etaBase || Date.now();
      T.eta = new Date(base + falta);
    } else T.eta = null;
    return T;
  }
  // Bodegas: capacidad opcional; si no hay, se reparte el total parejo.
  // Bodegas que traen tu producto (vacío = todas)
  const bodegaUsada = b => {
    const sel = S.buque.bodSel || [];
    return !sel.length || sel.includes(b);
  };
  function bodegas() {
    const n = nBodegas(),
      T = totales(),
      caps = [],
      descs = [],
      mezcla = [];
    const capsMan = S.buque.capBodegas || [];
    const viajesConBodega = todos().some(v => num(v.bodega));
    for (let b = 1; b <= n; b++) {
      const provs = S.proveedores.filter(p => +p.bodega === b);
      let cap = num(capsMan[b - 1]) || provs.reduce((a, p) => a + num(p.asignado), 0) || null;
      if (!bodegaUsada(b)) cap = 0; // esta bodega no trae tu producto
      caps.push(cap);
      let d = viajesConBodega
        ? todos()
            .filter(v => num(v.bodega) === b)
            .reduce((a, v) => a + v.tm, 0)
        : provs.reduce((a, p) => a + num(p.descargado), 0);
      descs.push(d);
      const mx = {};
      if (viajesConBodega)
        for (const v of todos().filter(v => num(v.bodega) === b))
          mx[colorProdNombre(v.producto)] = (mx[colorProdNombre(v.producto)] || 0) + v.tm;
      for (const p of provs) mx[prod(p.prod).color] = (mx[prod(p.prod).color] || 0) + (num(p.asignado) || 1);
      mezcla.push(mx);
    }
    // Reparto de lo que no tiene capacidad
    const conocida = caps.reduce((a, c) => a + (c || 0), 0),
      sinCap = caps.filter(c => c === null).length;
    const parte = sinCap ? Math.max(T.asig - conocida, 0) / sinCap : 0;
    for (let i = 0; i < n; i++) if (caps[i] === null) caps[i] = parte;
    // Lo descargado que no se sabe de qué bodega salió se reparte según lo que queda
    const sinAsignar = Math.max(T.desc - descs.reduce((a, d) => a + d, 0), 0);
    if (sinAsignar > 0) {
      const restos = caps.map((c, i) => Math.max(c - descs[i], 0)),
        sr = restos.reduce((a, r) => a + r, 0) || 1;
      for (let i = 0; i < n; i++) descs[i] += (sinAsignar * restos[i]) / sr;
    }
    // Mezcla general por si la bodega no tiene datos
    const general = {};
    for (const v of todos()) general[colorProdNombre(v.producto)] = (general[colorProdNombre(v.producto)] || 0) + v.tm;
    if (!Object.keys(general).length)
      for (const p of S.proveedores) general[prod(p.prod).color] = (general[prod(p.prod).color] || 0) + 1;
    if (!Object.keys(general).length) general[S.productos[0]?.color || "#e9b824"] = 1;
    const recientes = todos().filter(v => v.hora >= Date.now() - 3600e3);
    return caps.map((cap, i) => {
      const b = i + 1,
        rest = Math.max(cap - descs[i], 0);
      const mx = Object.keys(mezcla[i]).length ? mezcla[i] : general,
        sm = Object.values(mx).reduce((a, v) => a + v, 0) || 1;
      const provs = S.proveedores.filter(p => +p.bodega === b);
      const activa =
        provs.some(p => num(p.circuito) > 0) ||
        recientes.some(v => num(v.bodega) === b) ||
        (!provs.length && !viajesConBodega && (T.circ > 0 || recientes.length > 0));
      return {
        b,
        tot: cap,
        desc: Math.min(descs[i], cap),
        rest,
        activa: activa && bodegaUsada(b),
        sinCarga: !bodegaUsada(b),
        capas: Object.entries(mx).map(([color, w]) => ({ color, tm: (rest * w) / sm })),
      };
    });
  }
  function dibujar() {
    const T = totales();
    window.dibujarBarco($("#ship"), {
      bodegas: bodegas(),
      carga: T.asig ? T.rest / T.asig : 0,
      nombre: S.buque.nombre,
    });
  }

  // ---------- Pintar pantalla ----------
  function render(todo = true) {
    const T = totales(),
      b = S.buque;
    $("#ttl").textContent = b.nombre || "Descarga de buque";
    renderRegiones(T);
    renderHistorial();
    document.title = (b.nombre ? b.nombre + " · " : "") + "Descarga de buque · TAGSA";
    const prods = S.productos
      .filter(p => S.proveedores.some(x => x.prod === p.id) || todos().some(v => norm(v.producto) === norm(p.nombre)))
      .map(p => p.nombre)
      .join(", ");
    $("#sub").textContent = [b.viaje, b.muelle, prods].filter(Boolean).join(" · ");
    const activa = !!T.asig && T.rest > 0 && !!(T.circ || salidos().some(v => v.hora >= Date.now() - 3600e3));
    $("#estado").textContent = !T.asig
      ? "Pon la carga total del buque"
      : T.rest <= 0
        ? "Descarga terminada"
        : activa
          ? "Descarga activa"
          : "Descarga en pausa";
    $("#estado").parentElement.classList.toggle("ok", activa || (!!T.asig && T.rest <= 0));
    $("#pct").innerHTML = `${esc(nf1.format(T.pct * 100))}<small>%</small>`;
    $("#pg").style.width = T.pct * 100 + "%";
    $("#pgt").textContent =
      `${ntm.format(T.desc)} de ${ntm.format(T.asig)} TM descargadas` +
      (T.horas > 0 ? ` · ${nf1.format(T.horas)} h de operación` : "") +
      (T.ultima ? ` · último viaje ${diaHora(T.ultima)}` : "") +
      (filtrando() && T.mioN != null ? ` · ${nf.format(T.mioN)} viajes de tus transportes` : "");
    $("#smp").hidden = !S.muestra;
    const eta = T.eta
      ? T.eta.toLocaleString("es-GT", {
          timeZone: ZONA,
          weekday: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }) + ampm(T.eta)
      : "—";
    $("#kpis").innerHTML = [
      [ntm.format(T.rest) + " TM", "Quedan en el buque"],
      [nf.format(T.desp), "Unidades despachadas"],
      [nf.format(T.circ), "Unidades en circuito"],
      [T.ritmo ? nf.format(T.ritmo) + " TM/h" : "—", T.ritmo3 ? "Ritmo últimas 3 h" : "Ritmo promedio"],
      [T.desp ? nf2.format(T.desc / T.desp) + " TM" : "—", "Promedio por viaje"],
      [eta, "Fin estimado"],
    ]
      .map(k => `<div class="kpi"><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`)
      .join("");

    {
      const U0 = unidades(),
        enc = U0.lista.filter(u => u.est === "c" || u.est === "d").length,
        bu = $("#bd-unidades");
      bu.hidden = !enc;
      bu.textContent = enc;
      const nh = (S.historial || []).length,
        ba = $("#bd-avance");
      ba.hidden = !nh;
      ba.textContent = nh;
    }
    $("#fNom").textContent = b.nombre || "Descarga de buque";
    $("#fSub").textContent = $("#estado").textContent;
    $("#fPct").textContent = nf1.format(T.pct * 100) + "%";
    $("#fPg").style.width = T.pct * 100 + "%";
    $("#fRest").textContent = ntm.format(T.rest) + " TM";
    $("#fCirc").textContent = nf.format(T.circ);
    $("#fEta").textContent = eta;
    if (!render.yaAnimo) {
      render.yaAnimo = true;
      animarCifras([$("#pct"), ...document.querySelectorAll("#kpis .kpi b, #regiones b")]);
    }
    renderArrastre(T);
    renderUnidades();
    renderGerente(T);

    // Por producto: lo descargado (y contra lo asignado si lo hay)
    const porProd = S.productos
      .map(p => {
        const f = S.proveedores.filter(x => x.prod === p.id),
          a = f.reduce((s, x) => s + num(x.asignado), 0);
        const d = conArrastre()
          ? todos()
              .filter(v => esDelProducto(v, p))
              .reduce((s, v) => s + v.tm, 0)
          : f.reduce((s, x) => s + num(x.descargado), 0);
        return { p, a, d };
      })
      .filter(x => x.a || x.d);
    const maxD = Math.max(1, ...porProd.map(x => x.d));
    $("#byp").innerHTML = porProd.length
      ? porProd
          .map(x => {
            const w = x.a ? Math.min(100, (x.d / x.a) * 100) : (x.d / maxD) * 100;
            return `<div class="row"><div><span class="sw" style="background:${esc(x.p.color)}"></span>${esc(x.p.nombre)}</div><div class="bar"><i style="width:${w}%;background:${esc(x.p.color)}"></i></div><small>${x.a ? `${ntm.format(x.d)} / ${ntm.format(x.a)} TM · ${nf.format(w)}%` : `${ntm.format(x.d)} TM descargadas`}</small></div>`;
          })
          .join("")
      : `<div class="empty">Aún no hay producto descargado.</div>`;
    $("#byb").innerHTML = T.asig
      ? bodegas()
          .filter(h => !h.sinCarga)
          .map(h => {
            const pc = h.tot ? (h.desc / h.tot) * 100 : 0;
            return `<div class="row"><div>Bodega ${h.b}</div><div class="bar"><i style="width:${pc}%;background:var(--blue)"></i></div><small>${ntm.format(h.desc)} / ${ntm.format(h.tot)} TM · ${nf.format(pc)}%</small></div>`;
          })
          .join("") +
        (num(b.total) &&
        !(b.capBodegas || []).some(v => num(v)) &&
        !S.proveedores.some(p => num(p.asignado)) &&
        (S.buque.bodSel || []).length !== 1
          ? `<p class="note">Bodegas repartidas parejo del total. Puedes poner la cantidad de cada una en “Buque y operación”.</p>`
          : "")
      : `<div class="empty">Pon la carga total del buque en “Buque y operación”.</div>`;

    const enC = S.proveedores.filter(p => num(p.circuito) > 0);
    $("#circ").innerHTML = enC.length
      ? enC
          .map(
            p =>
              `<div class="row"><div>${esc(p.nombre)}<br><small>${esc(prod(p.prod).nombre)}</small></div><div class="trk" style="color:${esc(prod(p.prod).color)}">${'<svg aria-hidden="true"><use href="#truck"/></svg>'.repeat(Math.min(num(p.circuito), 20))}${num(p.circuito) > 20 ? "<small>+más</small>" : ""}</div><span class="cnt">${nf.format(num(p.circuito))}</span></div>`
          )
          .join("")
      : `<div class="empty">No hay camiones en el circuito.</div>`;

    if (todo) {
      renderTabla();
      renderForm();
      renderSlots();
    } else actualizarSlots();
    dibujar();
  }

  // Cifras que suben de 0 a su valor al abrir la página
  function animarCifras(els) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const el of els) {
      const n = el.firstChild;
      if (!n || n.nodeType !== 3) continue;
      const txt = n.nodeValue,
        m = txt.match(/^(\d[\d,]*)(\.\d+)?(.*)$/);
      if (!m) continue;
      const fin = parseFloat((m[1] + (m[2] || "")).replace(/,/g, "")),
        dec = m[2] ? m[2].length - 1 : 0,
        resto = m[3];
      const fmt = new Intl.NumberFormat("es-GT", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      const t0 = performance.now(),
        dur = 1300;
      const paso = t => {
        const k = Math.min(1, (t - t0) / dur),
          e = 1 - Math.pow(1 - k, 3);
        if (el.firstChild !== n) return;
        n.nodeValue = fmt.format(fin * e) + resto;
        if (k < 1) requestAnimationFrame(paso);
        else n.nodeValue = txt;
      };
      requestAnimationFrame(paso);
    }
  }
  // Reloj en vivo en el encabezado
  function reloj() {
    const el = $("#reloj");
    if (!el) return;
    const d = new Date();
    el.querySelector("b").textContent =
      d.toLocaleTimeString("es-GT", {
        timeZone: ZONA,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }) + ampm(d);
    const f = d.toLocaleDateString("es-GT", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
    el.querySelector("span").textContent = f.charAt(0).toUpperCase() + f.slice(1);
  }
  setInterval(reloj, 15000);
  setTimeout(reloj, 0);

  // ---------- Historial de buques ----------
  function resumenActual() {
    const T = totales(),
      sal = todos(),
      b = S.buque;
    const ini = b.inicio ? new Date(b.inicio).getTime() : sal.length ? Math.min(...sal.map(v => v.hora)) : Date.now();
    const fin = T.ultima || Date.now(),
      horas = Math.max(0, (fin - ini) / 3600e3);
    const porT = {},
      porP = {};
    for (const v of sal) {
      const o = porT[v.transporte || "Sin transporte"] || (porT[v.transporte || "Sin transporte"] = { n: 0, tm: 0 });
      o.n++;
      o.tm += v.tm;
    }
    for (const p of S.proveedores) {
      const pr = prod(p.prod);
      const o = porP[pr.nombre] || (porP[pr.nombre] = { color: pr.color, tm: 0 });
      o.tm += num(p.descargado);
    }
    return {
      nombre: b.nombre || "Buque sin nombre",
      viaje: b.viaje,
      muelle: b.muelle,
      total: T.asig,
      desc: T.desc,
      viajes: T.desp,
      inicio: ini,
      fin,
      horas,
      ritmo: horas > 0.25 ? T.desc / horas : 0,
      porT: Object.entries(porT)
        .map(([t, o]) => ({ t, n: o.n, tm: Math.round(o.tm * 100) / 100 }))
        .sort((a, b) => b.tm - a.tm),
      porP: Object.entries(porP)
        .filter(([, o]) => o.tm > 0)
        .map(([p, o]) => ({ p, color: o.color, tm: Math.round(o.tm * 100) / 100 }))
        .sort((a, b) => b.tm - a.tm),
    };
  }
  function cerrarBuque() {
    const R = resumenActual();
    if (!R.desc && !S.viajes.length) {
      toast("Este buque todavía no tiene descarga para guardar.");
      return;
    }
    if (
      !confirm(
        `¿Terminar ${R.nombre} y guardarlo en el historial?\n\n${ntm.format(R.desc)} TM · ${nf.format(R.viajes)} viajes.\nEl tablero queda listo para el siguiente buque (tus listados de pilotos se quedan).`
      )
    )
      return;
    foto();
    const datos = JSON.parse(JSON.stringify(S));
    delete datos.historial;
    S.historial = [{ id: uid(), cerrado: Date.now(), region: REG.id, resumen: R, datos }].concat(
      (S.historial || []).filter(h => !h.ejemplo || S.muestra)
    );
    S.buque = {
      nombre: "",
      viaje: "",
      muelle: S.buque.muelle,
      total: "",
      bodegas: S.buque.bodegas,
      capBodegas: [],
      inicio: "",
      meta: "",
    };
    S.viajes = [];
    S.proveedores = [];
    S.arrastre = { actualizado: Date.now(), conCircuito: false, totalBuque: 0 };
    S.muestra = false;
    fechaSel = null;
    bloqueSel = null;
    guardarLocal();
    render(true);
    programarGuardado();
    toast(`${R.nombre} guardado en el historial`);
    irTab("avance");
  }
  const fechaCorta = t =>
    new Date(t).toLocaleDateString("es-GT", { timeZone: ZONA, day: "numeric", month: "short", year: "numeric" });
  function renderHistorial() {
    const el = $("#histL");
    if (!el) return;
    const H = (S.historial || []).slice().sort((a, b) => b.cerrado - a.cerrado);
    const q = norm($("#histBus").value);
    const L = q ? H.filter(h => norm(h.resumen.nombre + " " + (h.resumen.viaje || "")).includes(q)) : H;
    const tm = H.reduce((a, h) => a + h.resumen.desc, 0),
      rp = H.filter(h => h.resumen.ritmo),
      rprom = rp.length ? rp.reduce((a, h) => a + h.resumen.ritmo, 0) / rp.length : 0;
    const mejor = rp.slice().sort((a, b) => b.resumen.ritmo - a.resumen.ritmo)[0];
    $("#histN").innerHTML = [
      [nf.format(H.length), H.length === 1 ? "Buque terminado" : "Buques terminados"],
      [ntm.format(tm) + " TM", "Descargadas en total"],
      [rprom ? nf.format(rprom) + " TM/h" : "—", "Ritmo promedio"],
      [
        mejor ? esc(mejor.resumen.nombre) : "—",
        mejor ? `Mejor ritmo: ${nf.format(mejor.resumen.ritmo)} TM/h` : "Mejor ritmo",
      ],
    ]
      .map(([b, t], i) => `<div${i === 3 ? ' class="best"' : ""}><b>${b}</b><span>${t}</span></div>`)
      .join("");
    const maxR = Math.max(1, ...H.map(h => h.resumen.ritmo || 0));
    el.innerHTML = L.length
      ? L.map(h => {
          const R = h.resumen;
          const tt = R.porT
            .map(
              x =>
                `<div class="hl"><span>${esc(x.t)}</span><span class="n">${nf.format(x.n)} unid.</span><span class="n">${ntm.format(x.tm)} TM</span><span class="n">${nf1.format(R.desc ? (x.tm / R.desc) * 100 : 0)}%</span></div>`
            )
            .join("");
          const pp = R.porP
            .map(
              x =>
                `<div class="hl"><span><i class="sw" style="background:${esc(x.color)}"></i>${esc(x.p)}</span><span class="n">${ntm.format(x.tm)} TM</span></div>`
            )
            .join("");
          return `<details class="hb" data-h="${esc(h.id)}"><summary>
        <div class="hn"><b>${esc(R.nombre)}</b><span>${[R.viaje, R.muelle].filter(Boolean).map(esc).join(" · ")}</span><span>${fechaCorta(R.inicio)} → ${fechaCorta(R.fin)}</span></div>
        <div class="hk"><b>${ntm.format(R.desc)}</b><span>TM</span></div>
        <div class="hk"><b>${nf.format(R.viajes)}</b><span>viajes</span></div>
        <div class="hk"><b>${R.horas ? dur(R.horas * 3600e3) : "—"}</b><span>duración</span></div>
        <div class="hk hr2"><b>${R.ritmo ? nf.format(R.ritmo) : "—"}</b><span>TM/h</span><i class="rb"><i style="width:${((R.ritmo || 0) / maxR) * 100}%"></i></i></div>
      </summary><div class="hd">
        <div><h3>Por transporte</h3>${tt || '<p class="note">Sin datos de transporte.</p>'}</div>
        <div><h3>Por producto</h3>${pp || '<p class="note">Sin datos de producto.</p>'}</div>
        <div class="acts">${h.datos ? `<button data-ha="xl">Excel de este buque</button><button data-ha="ver">Abrir en el tablero</button>` : `<span class="note">Buque de ejemplo</span>`}<button data-ha="del" class="del2">Borrar</button></div>
      </div></details>`;
        }).join("")
      : `<div class="empty">${H.length ? "No hay buques con ese nombre." : "Aún no hay buques terminados. Cuando termines uno, dale “Terminar buque y guardar”."}</div>`;
  }

  // Pestañas de región con el avance de cada plan
  function estadoDe(reg) {
    if (reg.id === REG.id) return S;
    let x = null;
    try {
      x = JSON.parse(localStorage.getItem(reg.clave) || "null");
    } catch (e) {}
    return x && x.buque && x.v >= 2 ? x : estadoDe.cache[reg.id] || (estadoDe.cache[reg.id] = ejemplo(reg));
  }
  estadoDe.cache = {};
  function renderRegiones(T) {
    const el = $("#regiones");
    if (!el) return;
    if (!CON_REGIONES) {
      el.hidden = true;
      return;
    }
    el.innerHTML = Object.values(REGIONES)
      .map(reg => {
        let t = T,
          nom = S.buque.nombre;
        if (reg.id !== REG.id) {
          const guard = S;
          try {
            S = estadoDe(reg);
            S.viajes = S.viajes || [];
            S.arrastre = S.arrastre || {};
            S.buque.capBodegas = S.buque.capBodegas || [];
            S.transportes = S.transportes || [];
            nom = S.buque.nombre;
            t = totales();
          } catch (e) {
            t = null;
          }
          S = guard;
        }
        const pc = t && t.asig ? Math.min(100, (t.desc / t.asig) * 100) : 0;
        return `<a class="reg${reg.id === REG.id ? " on" : ""}" href="?region=${reg.id}"${reg.id === REG.id ? ' aria-current="page"' : ""}>
        <span class="rn">${esc(reg.nombre)}</span><span class="rp">${esc(reg.puerto)} · ${esc(nom || "Sin buque")}</span>
        <span class="rb"><i style="width:${pc}%"></i></span><b>${nf1.format(pc)}%</b></a>`;
      })
      .join("");
  }

  function renderArrastre(T) {
    const sal = salidos();
    const fuera = filtrando() ? (S.viajes || []).filter(v => v.tm > 0).length - sal.length : 0;

    $("#arrInfo").textContent = conArrastre()
      ? `${nf.format(sal.length)} viajes de ${filtrando() ? "tus transportes" : "todos"} · ${ntm.format(T.desc)} TM` +
        (fuera > 0 ? ` · ${nf.format(fuera)} fuera de tus listados no cuentan` : "") +
        ` · actualizado ${diaHora(S.arrastre.actualizado)}`
      : "Sin arrastre cargado";
    if (!sal.length) {
      $("#trans").innerHTML =
        `<div class="empty">Pega el arrastre general arriba para ver cuántas unidades y TM lleva cada transporte.</div>`;
      $("#horas").innerHTML = "";
      $("#horas").hidden = true;
      $("#bita").innerHTML =
        `<div class="empty">Aquí verás, hora por hora, qué transporte sacó cuántas unidades.</div>`;
      return;
    }
    const fin = Math.max(...sal.map(v => v.hora)),
      hace1 = fin - 3600e3;
    const porT = {};
    for (const v of sal) {
      const k = v.transporte || "Sin transporte";
      const o = porT[k] || (porT[k] = { n: 0, tm: 0, ult: 0, h1: 0, placas: new Set(), pp: {} });
      o.n++;
      o.tm += v.tm;
      o.ult = Math.max(o.ult, v.hora);
      if (v.hora > hace1) o.h1++;
      if (v.placa) {
        o.placas.add(v.placa);
        const q = o.pp[v.placa] || (o.pp[v.placa] = { placa: v.placa, piloto: v.piloto, n: 0, tm: 0 });
        q.n++;
        q.tm += v.tm;
        if (!q.piloto && v.piloto) q.piloto = v.piloto;
      }
    }
    const lista = Object.entries(porT).sort((a, b) => b[1].tm - a[1].tm),
      maxTm = lista[0][1].tm;
    $("#trans").innerHTML = lista
      .map(
        ([t, o]) =>
          `<div class="row rt"><div><span class="sw" style="background:${colorTrans(t)}"></span>${esc(t)}<br><small>último ${esc(diaHora(o.ult))}${o.placas.size ? ` · ${o.placas.size} ${o.placas.size === 1 ? "camión" : "camiones"}` : ""}</small></div><div class="bar"><i style="width:${(o.tm / maxTm) * 100}%;background:${colorTrans(t)}"></i></div><small><b class="cnt" style="font-size:22px">${nf.format(o.n)}</b> unid. · ${nf2.format(o.tm)} TM<br>${o.h1} en la última hora</small>${(() => {
            const top = Object.values(o.pp).sort((a, b) => b.tm - a.tm)[0],
              u = o.placas.size;
            return `<div class="tst"><span><b>${ntm.format(o.tm / o.n)} TM</b> promedio por viaje</span>${u ? `<span><b>${ntm.format(o.tm / u)} TM</b> promedio por unidad</span>` : ""}${top ? `<span class="top" title="Unidad que más lleva"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v3a5 5 0 0 1-10 0zM5 5H3v1a4 4 0 0 0 4 4M19 5h2v1a4 4 0 0 1-4 4M12 12v4M8 20h8M9 16h6v4H9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>La que más lleva: <b>${esc(conNum(top.placa))}</b>${top.piloto ? ` · ${esc(top.piloto)}` : ""} · ${nf.format(top.n)} viajes · ${nf2.format(top.tm)} TM</span>` : ""}</div>`;
          })()}</div>`
      )
      .join("");
    $("#transNota").textContent = "Toda la operación";
    // Bitácora cada 4 horas del día elegido
    const ymd = t => {
      const d = new Date(t);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };
    const dias = [...new Set(sal.map(v => ymd(v.hora)))].sort();
    const fi = $("#fechaBita");
    fi.min = dias[0];
    fi.max = dias[dias.length - 1];
    if (!fechaSel || !fi.value) fechaSel = dias[dias.length - 1];
    if (document.activeElement !== fi) fi.value = fechaSel;
    const [yy, mm, dd] = fechaSel.split("-").map(Number),
      d0 = new Date(yy, mm - 1, dd).getTime();
    const bloques = [];
    for (let i = 0; i < 6; i++) {
      const ini = new Date(yy, mm - 1, dd, i * 4).getTime(),
        fin4 = new Date(yy, mm - 1, dd, i * 4 + 4).getTime();
      bloques.push({ ini, fin: fin4, tm: 0, n: 0, por: {} });
    }
    for (const v of sal) {
      const blq = bloques.find(b => v.hora >= b.ini && v.hora < b.fin);
      if (!blq) continue;
      blq.tm += v.tm;
      blq.n++;
      const o = blq.por[v.transporte] || (blq.por[v.transporte] = { n: 0, tm: 0, vs: [] });
      o.n++;
      o.tm += v.tm;
      o.vs.push(v);
    }
    const mx = Math.max(1, ...bloques.map(c => c.tm));
    $("#horas").hidden = false;
    $("#horas").innerHTML = bloques
      .map(
        c =>
          `<div title="${esc(hm24(c.ini))}–${esc(hm24(c.fin))} · ${c.n} unidades · ${esc(ntm.format(c.tm))} TM" style="--h:${(c.tm / mx) * 100}%"><i style="height:${(c.tm / mx) * 100}%"></i>${c.n ? `<b>${esc(ntm.format(c.tm))}</b>` : ""}<span>${esc(hm24(c.ini))}–${c.fin - c.ini === 4 * 3600e3 && new Date(c.fin).getHours() === 0 ? "24:00" : esc(hm24(c.fin))}</span></div>`
      )
      .join("");
    const conDatos = bloques.filter(b => b.n).reverse();
    const totDia = bloques.reduce((a, b) => a + b.tm, 0),
      nDia = bloques.reduce((a, b) => a + b.n, 0);
    const fechaTxt = new Date(d0).toLocaleDateString("es-GT", {
      timeZone: ZONA,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    $("#bita").innerHTML =
      `<p class="note" style="margin:0 0 4px">${esc(fechaTxt)} · ${nf.format(nDia)} unidades · ${esc(ntm.format(totDia))} TM</p>` +
      (conDatos.length
        ? `<div class="bita">` +
          conDatos
            .map(b => {
              const ts = Object.entries(b.por).sort((a, c) => c[1].n - a[1].n);
              return (
                `<div class="hr"><span>${esc(hm24(b.ini))} – ${new Date(b.fin).getHours() === 0 ? "24:00" : esc(hm24(b.fin))}</span><small>${b.n} unidades · ${esc(ntm.format(b.tm))} TM</small></div>` +
                ts
                  .map(
                    ([t, o]) =>
                      `<details class="bt"><summary class="ln"><span class="sw" style="background:${colorTrans(t)}"></span><span>${esc(t)} sacó <b>${o.n}</b> ${o.n === 1 ? "unidad" : "unidades"}</span><small>${esc(ntm.format(o.tm))} TM</small></summary><div class="uls">${o.vs
                        .sort((a, c) => a.hora - c.hora)
                        .map(
                          v =>
                            `<span title="${esc(v.piloto || "")}${v.boleta ? " · boleta " + esc(v.boleta) : ""}"><b>${esc(hm(v.hora))}</b> ${numHtml(v.placa)}${esc(v.placa || "s/placa")}${v.piloto ? ` · ${esc(v.piloto)}` : ""} <i>${esc(ntm.format(v.tm))} TM</i></span>`
                        )
                        .join("")}</div></details>`
                  )
                  .join("")
              );
            })
            .join("") +
          `</div>`
        : `<div class="empty">No hay viajes en esa fecha.</div>`);
  }

  // ---------- Panel del gerente ----------
  function renderGerente(T) {
    const U = unidades(),
      L = U.lista,
      sal = salidos(),
      al = [];
    const ahora = U.ref;
    // Ritmo: últimas 2 h contra las 2 h anteriores
    const tmEn = (a, b) => sal.filter(v => v.hora > a && v.hora <= b).reduce((s, v) => s + v.tm, 0);
    const r1 = tmEn(ahora - 2 * 3600e3, ahora) / 2,
      r0 = tmEn(ahora - 4 * 3600e3, ahora - 2 * 3600e3) / 2;
    // Semáforo por transporte
    const porT = {};
    for (const u of L) {
      const k = u.transporte || "Sin transporte";
      const o = porT[k] || (porT[k] = { lst: 0, act: 0, trab: 0, par: [], vueltas: [], tm3: 0 });
      o.lst++;
      if (u.est !== "f") o.act++;
      if (u.salidas.length) o.trab++;
      if (u.vuelta) o.vueltas.push(u.vuelta);
      if (u.parada) o.par.push(u);
      if (u.abierta) (o.abi || (o.abi = [])).push(u);
    }
    for (const v of sal)
      if (v.hora > ahora - 3 * 3600e3) {
        const o = porT[v.transporte];
        if (o) o.tm3 += v.tm;
      }
    const filas = Object.entries(porT)
      .filter(([, o]) => o.trab || hayListados())
      .sort((a, b) => b[1].tm3 - a[1].tm3);
    $("#sema").innerHTML = filas.length
      ? filas
          .map(([t, o]) => {
            const base = hayListados() ? o.lst : Math.max(o.trab, 1),
              util = base ? o.act / base : 0;
            const k = util >= 0.7 && !o.par.length ? "v" : util >= 0.4 ? "a" : "r";
            const vp = o.vueltas.length ? o.vueltas.reduce((a, d) => a + d, 0) / o.vueltas.length : 0;
            return `<div class="sem ${k}"><span class="dot"></span><div>${esc(t)}<small>${o.act} de ${base} activas · vuelta ${vp ? esc(dur(vp)) : "—"}${o.par.length ? ` · <b style="color:#d63c3c">${o.par.length} fuera</b>` : ""}</small></div><div class="num">${esc(nf.format(o.tm3 / 3))}<small> TM/h</small></div><div class="mbar"><i style="width:${Math.min(100, util * 100)}%"></i></div></div>`;
          })
          .join("")
      : `<div class="empty">Sube listados y arrastre para ver cómo va cada transporte.</div>`;
    // Alertas
    for (const [t, o] of filas)
      if (o.par.length)
        al.push([
          "r",
          `${t} sacó ${o.par.length} ${o.par.length === 1 ? "unidad" : "unidades"} de la operación`,
          "Más de 4 h sin aparecer en el arrastre",
          o.par
            .sort((a, b) => a.last - b.last)
            .map(u => {
              const h = (ahora - u.last) / 3600e3;
              return {
                n: numUnidad(u.placa),
                placa: u.placa || u.piloto,
                t: dur(ahora - u.last),
                sub: "último " + hm(u.last),
                k: h >= 10 ? "x" : h >= 6 ? "r" : "a",
              };
            }),
        ]);
    for (const [t, o] of filas)
      if (o.abi && o.abi.length) {
        const L = o.abi.sort((a, b) => a.entrada - b.entrada),
          viejo = ahora - L[0].entrada;
        al.push([
          viejo > 2 * 3600e3 ? "r" : "a",
          `${t}: ${L.length} ${L.length === 1 ? "unidad no ha" : "unidades no han"} cerrado peso`,
          `Entraron a la operación y todavía no salen: ` +
            L.slice(0, 6)
              .map(u => `${u.placa || u.piloto} (entró ${hm(u.entrada)}, hace ${dur(ahora - u.entrada)})`)
              .join(", ") +
            (L.length > 6 ? "…" : ""),
        ]);
      }
    if (r0 > 0 && r1 < r0 * 0.8)
      al.push([
        "r",
        `El ritmo bajó ${nf.format((1 - r1 / r0) * 100)}% en las últimas 2 h`,
        `${nf.format(r1)} TM/h ahora contra ${nf.format(r0)} TM/h antes.`,
      ]);
    else if (r0 > 0 && r1 > r0 * 1.15)
      al.push([
        "v",
        `El ritmo subió ${nf.format((r1 / r0 - 1) * 100)}% en las últimas 2 h`,
        `${nf.format(r1)} TM/h ahora contra ${nf.format(r0)} TM/h antes.`,
      ]);
    const meta = S.buque.meta ? new Date(S.buque.meta).getTime() : null;
    if (meta && T.rest > 0) {
      if (!T.eta) al.push(["a", "Sin ritmo suficiente para calcular el fin", "Pega el arrastre actualizado."]);
      else if (T.eta.getTime() > meta)
        al.push([
          "r",
          `Vamos tarde: con este ritmo terminamos ${dur(T.eta.getTime() - meta)} después de la meta`,
          `Fin estimado ${diaHora(T.eta.getTime())} · meta ${diaHora(meta)}.`,
        ]);
      else
        al.push([
          "v",
          `Vamos a tiempo: terminamos ${dur(meta - T.eta.getTime())} antes de la meta`,
          `Fin estimado ${diaHora(T.eta.getTime())}.`,
        ]);
    }
    for (const h of bodegas()) {
      const pc = h.tot ? h.desc / h.tot : 0;
      if (pc >= 0.9 && h.rest > 0)
        al.push([
          "a",
          `Bodega ${h.b} al ${nf.format(pc * 100)}%: quedan ${ntm.format(h.rest)} TM`,
          "Prepara el cambio de grúa o de bodega.",
        ]);
    }
    for (const [t, o] of filas) {
      const sin = o.lst - o.trab;
      if (hayListados() && o.lst && sin / o.lst >= 0.3)
        al.push([
          "i",
          `${t}: ${sin} unidades del listado no han hecho ningún viaje`,
          "Revisa si están disponibles o si faltan en el arrastre.",
        ]);
    }
    if (filtrando() && todoArrastre().length && !sal.length)
      al.push([
        "r",
        "Ninguna placa del arrastre coincide con tus listados de pilotos",
        "Revisa que las placas del listado estén escritas igual que en el arrastre (ej. C-786BGK), o desmarca “Solo mis pilotos”.",
      ]);
    {
      const tb = num(S.buque.total),
        ta = S.arrastre && S.arrastre.totalBuque;
      if (tb > 0 && ta > 0 && Math.abs(tb - ta) > Math.max(5, ta * 0.005))
        al.push([
          "i",
          `El total del buque (${ntm.format(tb)} TM) no cuadra con el arrastre (${ntm.format(ta)} TM)`,
          "El arrastre dice Saldo + Pendiente = " +
            ntm.format(ta) +
            " TM. Borra el total en Buque y operación para usar el del arrastre.",
        ]);
    }
    if (conArrastre() && Date.now() - S.arrastre.actualizado > 2 * 3600e3)
      al.push([
        "a",
        "El arrastre no se actualiza desde " + diaHora(S.arrastre.actualizado),
        "Pega el arrastre más reciente para que las cifras estén al día.",
      ]);
    if (!al.length)
      al.push([
        "v",
        "Todo en orden",
        conArrastre()
          ? "No hay unidades paradas ni bajas de ritmo."
          : "Pega el arrastre para empezar a vigilar la operación.",
      ]);
    // Solo se muestran las unidades que cada transporte sacó de la operación
    al.splice(0, al.length, ...al.filter(x => /sacó \d+ unidad/.test(x[1])));
    // Placas nuevas de un transporte con listado: avisar para agregarlas
    {
      const nuevas = placasNuevas(),
        porT = {};
      for (const o of nuevas) (porT[o.i] || (porT[o.i] = [])).push(o);
      for (const [i, L] of Object.entries(porT)) {
        const t = nombreSlot(S.transportes[i], +i).trim();
        al.unshift([
          "a",
          `${t}: ${L.length} ${L.length === 1 ? "placa nueva que no está" : "placas nuevas que no están"} en tu listado`,
          "Salen en el arrastre con este transporte pero no cuentan hasta que las agregues. Toca “Agregar” para meterla al listado.",
          L.map(o => ({
            placa: o.placa,
            t: `${o.n} ${o.n === 1 ? "viaje" : "viajes"} · ${nf2.format(o.tm)} TM`,
            sub: o.last ? "último " + hm(o.last) : "",
            k: "a",
            add: `${i}|${o.placa}|${o.piloto}`,
          })),
        ]);
      }
    }
    if (!al.length)
      al.push([
        "v",
        "Ningún transporte ha sacado unidades",
        conArrastre()
          ? "Todas las unidades que trabajan han aparecido en el arrastre en las últimas 4 h."
          : "Pega el arrastre para empezar a vigilar la operación.",
      ]);
    const orden = { r: 0, a: 1, i: 2, v: 3 };
    al.sort((a, b) => orden[a[0]] - orden[b[0]]);
    {
      const n = al.filter(a => a[0] === "r").length;
      $("#alN").textContent = n ? `${n} ${n === 1 ? "transporte" : "transportes"}` : "";
    }
    {
      const u = $("#alUpd");
      if (!conArrastre()) {
        u.hidden = true;
      } else {
        const act = S.arrastre.actualizado,
          todo = todos(),
          ultV = todo.length ? Math.max(...todo.map(v => v.hora)) : 0,
          viejo = Date.now() - act > 2 * 3600e3;
        u.hidden = false;
        u.classList.toggle("viejo", viejo);
        u.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>Arrastre actualizado <b>${esc(diaHora(act))}</b> (hace ${esc(dur(Math.max(0, Date.now() - act)))})${ultV ? ` · último viaje en el arrastre <b>${esc(diaHora(ultV))}</b>` : ""}</span>`;
      }
    }
    $("#alertas").innerHTML = al
      .map(
        ([k, t, d, ch]) =>
          `<li class="${k}"><div><b>${esc(t)}</b><span>${esc(d)}</span>${
            ch
              ? `<div class="pchips">${ch
                  .slice(0, 14)
                  .map(
                    c =>
                      `<span class="pc ${c.k}" title="${esc(c.sub)}">${c.n ? `<em>#${c.n}</em>` : ""}<b>${esc(c.placa)}</b><i>${esc(c.t)}</i><small>${esc(c.sub)}</small>${c.add ? `<button type="button" class="pcadd" data-add="${esc(c.add)}">+ Agregar</button>` : ""}</span>`
                  )
                  .join("")}${ch.length > 14 ? `<span class="pc mas">+${ch.length - 14} más</span>` : ""}</div>`
              : ""
          }</div></li>`
      )
      .join("");
    // Meta
    const mi = $("#meta");
    if (document.activeElement !== mi) mi.value = S.buque.meta || "";
    if (!meta) {
      $("#metaOut").innerHTML =
        `<div class="mo"><span>Pon la hora meta y te digo qué ritmo y cuántas unidades hacen falta.</span></div>`;
      return;
    }
    const horas = (meta - Date.now()) / 3600e3;
    if (horas <= 0) {
      $("#metaOut").innerHTML =
        `<div class="mo r"><b>Meta vencida</b><span>Quedan ${ntm.format(T.rest)} TM por descargar.</span></div>`;
      return;
    }
    const need = T.rest / horas,
      act = T.ritmo || 0;
    // Unidades necesarias = ritmo necesario ÷ lo que mueve cada unidad por hora.
    // Cada unidad mueve (TM promedio por viaje) ÷ (vuelta promedio medida en el arrastre).
    // Si todavía ninguna unidad ha dado 2 viajes, no hay vuelta real y no se inventa.
    const tmViaje = sal.length ? sal.reduce((a, v) => a + v.tm, 0) / sal.length : 0,
      vu = U.vuelta || 0,
      porUnidad = tmViaje && vu ? tmViaje / (vu / 3600e3) : 0,
      unidNec = porUnidad ? Math.ceil(need / porUnidad) : 0,
      activas = L.filter(u => u.est !== "f").length;
    const unid = porUnidad
      ? `<div class="mo ${activas >= unidNec ? "v" : "r"}"><b>${nf.format(unidNec)} unidades</b><span>necesarias en circuito · hoy hay ${nf.format(activas)}${unidNec > activas ? `, faltan ${nf.format(unidNec - activas)}` : ""}</span></div>`
      : `<div class="mo"><b>${nf.format(activas)} unidades</b><span>en circuito · las necesarias se calculan cuando alguna unidad dé su 2.ª vuelta</span></div>`;
    $("#metaOut").innerHTML =
      `<div class="mo ${act >= need ? "v" : "r"}"><b>${nf.format(need)} TM/h</b><span>ritmo necesario · ahora vamos a ${nf.format(act)} TM/h</span></div>
      ${unid}
      <div class="mo"><b>${esc(dur(horas * 3600e3))}</b><span>para la meta${porUnidad ? ` · cada unidad lleva ~${ntm.format(tmViaje)} TM por viaje y tarda ${esc(dur(vu))} en volver (~${nf1.format(porUnidad)} TM/h)` : tmViaje ? ` · cada unidad lleva ~${ntm.format(tmViaje)} TM por viaje` : ""}</span></div>`;
  }

  function renderUnidades() {
    const vacio = $("#uvac");
    if (!conArrastre() && !hayListados()) {
      $("#unums").innerHTML = "";
      $("#utb").innerHTML = "";
      vacio.hidden = false;
      vacio.textContent =
        "Sube los listados de pilotos y pega el arrastre para ver aquí cada unidad, si está en circuito y a qué horas salió.";
      $("#unidRef").textContent = "";
      return;
    }
    vacio.hidden = true;
    // Fecha y bloque elegidos
    const sal = salidos(),
      ymd = t => {
        const d = new Date(t);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      };
    if (!fechaSel && sal.length) fechaSel = ymd(Math.max(...sal.map(v => v.hora)));
    const uf = $("#ufecha");
    if (document.activeElement !== uf) uf.value = fechaSel || "";
    if (bloqueSel == null) {
      const [a] = rangoUltimo();
      bloqueSel = fechaSel === ymd(a) ? new Date(a).getHours() / 4 : 0;
    }
    const U = unidades(rangoSel()),
      L = U.lista;
    const [fy, fm, fd] = (fechaSel || ymd(Date.now())).split("-").map(Number);
    $("#ublq").innerHTML = [0, 1, 2, 3, 4, 5]
      .map(i => {
        const a = new Date(fy, fm - 1, fd, i * 4).getTime(),
          b = a + 4 * 3600e3;
        const n = new Set(sal.filter(v => v.hora >= a && v.hora < b).map(v => norm(v.placa || v.piloto))).size;
        return `<button data-bq="${i}" aria-pressed="${i === bloqueSel}">${pad(i * 4)}:00–${i === 5 ? "24" : pad(i * 4 + 4)}:00<small>${n ? n + " unid." : "—"}</small></button>`;
      })
      .join("");
    const nC = L.filter(u => u.est === "c").length,
      nD = L.filter(u => u.est === "d").length,
      nT = L.filter(u => u.salidas.length).length;
    $("#unidRef").textContent =
      `En circuito = unidades de tus listados que salieron en el arrastre en las últimas 4 h (contando desde la última salida del arrastre, ${diaHora(U.ref)}). Si pasan 4 h sin salir, aparecen en Alertas. Los bloques muestran los viajes de cada 4 h.`;
    $("#unums").innerHTML = [
      ["on", nC + nD, "En circuito ahora"],
      ...(U.conEntrada ? [["", nD, "Adentro, sin cerrar peso"]] : []),
      ["", nT, "Trabajaron en la operación"],
      ["", L.length, hayListados() ? "Unidades en listados" : "Unidades en el arrastre"],
      ["", U.vuelta ? dur(U.vuelta) : "—", "Vuelta promedio"],
    ]
      .map(x => `<div class="${x[0]}"><b>${esc(x[1])}</b><span>${esc(x[2])}</span></div>`)
      .join("");
    const sel = $("#utra"),
      cur = sel.value,
      ts = [...new Set(L.map(u => u.transporte).filter(Boolean))].sort();
    sel.innerHTML =
      `<option value="">Todos los transportes</option>` +
      ts.map(t => `<option${t === cur ? " selected" : ""}>${esc(t)}</option>`).join("");
    const q = norm($("#ubus").value),
      fe = $("#uest").value,
      ft = sel.value;
    $("#uFecha").textContent = "";
    const orden = { d: 0, c: 1, f: 2 };
    const filas = L.filter(
      u =>
        (!q || norm(u.placa).includes(q) || norm(u.piloto).includes(q) || String(numUnidad(u.placa)) === q) &&
        (!fe || u.est === fe) &&
        (!ft || u.transporte === ft)
    ).sort((a, b) => orden[a.est] - orden[b.est] || b.last - a.last);
    const etiqueta = { c: "En circuito", d: "Sin cerrar peso", f: "Sin salidas" };
    $("#utb").innerHTML =
      filas
        .slice(0, 400)
        .map(u => {
          // Al tocar: cada salida con su hora, las TM de ese viaje y cuánto tardó en volver a salir cargado
          const vs = (u.viajes || []).slice().sort((a, b) => a.hora - b.hora);
          const ch = vs.length
            ? `<details class="sals"><summary><span>Última salida</span><b>${esc(hm(vs[vs.length - 1].hora))}</b><small>Ver detalle</small></summary><ol>${vs
                .map(
                  (v, i) =>
                    `<li><b>${esc(diaHora(v.hora))}</b><span>${esc(nf2.format(v.tm))} TM</span><i>${i ? "vuelta aprox. " + esc(dur(v.hora - vs[i - 1].hora)) : "primera salida"}</i></li>`
                )
                .reverse()
                .join("")}</ol></details>`
            : `<em>—</em>`;
          return `<tr><td class="c-est"><span class="est ${u.est}"><i></i>${etiqueta[u.est]}</span></td><td class="pl">${numHtml(u.placa)}${esc(u.placa || "—")}</td><td class="c-pil">${esc(u.piloto || "—")}</td><td class="c-tr"><span class="sw" style="background:${colorTrans(u.transporte || "")}"></span>${esc(u.transporte || "—")}</td><td class="n c-m" data-l="Viajes bloque"><b>${u.enB.length}</b></td><td class="n c-m" data-l="Viajes total">${u.salidas.length}</td><td class="n c-m" data-l="Total TM">${esc(nf2.format(u.tm))}</td><td class="c-m" data-l="Última salida">${u.last ? esc(diaHora(u.last)) : u.entrada ? "entró " + esc(hm(u.entrada)) : "—"}</td><td class="n c-m" data-l="Vuelta prom.">${u.vuelta ? esc(dur(u.vuelta)) : "—"}</td><td class="c-ch"><div class="chips">${ch}</div></td></tr>`;
        })
        .join("") || `<tr><td colspan="10" class="note">Ninguna unidad coincide con el filtro.</td></tr>`;
  }

  function statsSlot(t, i) {
    const placas = new Set(t.pilotos.map(p => norm(p.placa)).filter(Boolean)),
      nm = norm(nombreSlot(t, i));
    const mios = salidos().filter(
      v => (v.placa && placas.has(norm(v.placa))) || (t.nombre && norm(v.transporte) === nm)
    );
    const porPlaca = {};
    for (const v of mios) {
      const k = norm(v.placa);
      const o = porPlaca[k] || (porPlaca[k] = { n: 0, tm: 0, ult: 0 });
      o.n++;
      o.tm += v.tm;
      o.ult = Math.max(o.ult, v.hora);
    }
    return {
      viajes: mios.length,
      tm: mios.reduce((a, v) => a + v.tm, 0),
      activos: t.pilotos.filter(p => porPlaca[norm(p.placa)]).length,
      porPlaca,
    };
  }
  function htmlStats(t, i) {
    const st = statsSlot(t, i);
    return `<div><b>${nf.format(t.pilotos.length)}</b><span>pilotos</span></div><div><b>${nf.format(st.activos)}</b><span>con viajes</span></div><div><b>${nf.format(st.viajes)}</b><span>viajes</span></div>`;
  }
  function htmlLista(t, i) {
    if (!t.pilotos.length) return "";
    const st = statsSlot(t, i);
    const filas = t.pilotos
      .map(p => ({ p, o: st.porPlaca[norm(p.placa)] || { n: 0, tm: 0, ult: 0 } }))
      .sort((a, b) => b.o.n - a.o.n);
    return `<details><summary>Ver listado (${t.pilotos.length})</summary><div class="pilw"><table class="pil"><thead><tr><th>Piloto</th><th>Placa</th><th class="n">Viajes</th><th class="n">TM</th><th>Último</th></tr></thead><tbody>${filas.map(({ p, o }) => `<tr><td>${esc(p.piloto)}</td><td>${esc(p.placa)}</td><td class="n">${o.n}</td><td class="n">${esc(nf2.format(o.tm))}</td><td>${o.ult ? esc(diaHora(o.ult)) : "—"}</td></tr>`).join("")}</tbody></table></div></details>`;
  }
  function renderSlots() {
    if (document.activeElement?.dataset?.tn != null) {
      actualizarSlots();
      return;
    }
    $("#slots").innerHTML = slots()
      .map(
        (t, i) => `<div class="slot" data-i="${i}" style="--c:${colorTrans(nombreSlot(t, i))}">
      <span class="n">Transporte ${i + 1}</span>
      <input data-tn="${i}" value="${esc(t.nombre)}" placeholder="Nombre del transporte" aria-label="Nombre del transporte ${i + 1}">
      <div class="st">${htmlStats(t, i)}</div>
      <small class="note">${t.archivo ? `${esc(t.archivo)} · ${esc(diaHora(t.fecha))}` : "Sin listado de pilotos"}</small>
      <div class="acts"><button data-sl="${i}" title="Agregar Excel de pilotos"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6z" fill="#1d7a46"/><path d="M15 2v5h5" fill="#5fbf86"/><path d="M9 11l5 7m0-7l-5 7" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg> ${t.pilotos.length ? "Cambiar Excel" : "Agregar Excel"}</button>${t.pilotos.length ? `<button data-qs="${i}">Quitar</button>` : ""}</div>
      <div class="lista">${htmlLista(t, i)}</div></div>`
      )
      .join("");
  }
  function actualizarSlots() {
    slots().forEach((t, i) => {
      const el = document.querySelector(`.slot[data-i="${i}"]`);
      if (!el) return;
      el.querySelector(".st").innerHTML = htmlStats(t, i);
      el.style.setProperty("--c", colorTrans(nombreSlot(t, i)));
    });
  }

  function avance(p) {
    return num(p.asignado) ? Math.min(100, (num(p.descargado) / num(p.asignado)) * 100) : null;
  }
  function renderTabla() {
    const nb = nBodegas(),
      auto = conArrastre(),
      dis = auto ? ' disabled title="Viene del arrastre general"' : "",
      disC = auto && S.arrastre.conCircuito ? ' disabled title="Viene del arrastre general"' : "";
    $("#provNota").textContent = auto
      ? "Asignado es opcional. Descargado y despachadas vienen del arrastre general."
      : "Sin arrastre cargado: puedes escribir descargado y despachadas a mano. Asignado es opcional.";
    $("#noprov").hidden = S.proveedores.length > 0;
    $("#tb").innerHTML = S.proveedores
      .map(p => {
        const av = avance(p);
        return `<tr data-id="${esc(p.id)}">
      <td><input data-k="nombre" value="${esc(p.nombre)}" aria-label="Proveedor"></td>
      <td><select data-k="prod" aria-label="Producto">${S.productos.map(x => `<option value="${esc(x.id)}"${x.id === p.prod ? " selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></td>
      <td style="width:88px"><select data-k="bodega" aria-label="Bodega"><option value="0">—</option>${Array.from({ length: nb }, (_, i) => `<option value="${i + 1}"${+p.bodega === i + 1 ? " selected" : ""}>B${i + 1}</option>`).join("")}</select></td>
      <td style="width:130px"><input data-k="asignado" type="number" min="0" step="any" value="${num(p.asignado) ? esc(p.asignado) : ""}" placeholder="—" aria-label="Asignado TM"></td>
      <td style="width:120px"><input data-k="descargado" type="number" min="0" step="any" value="${esc(p.descargado)}" aria-label="Descargado TM"${dis}></td>
      <td><div class="mini"><i style="width:${av ?? 0}%"></i></div><small class="note">${av === null ? "—" : nf.format(av) + "%"}</small></td>
      <td style="width:100px"><input data-k="despachadas" type="number" min="0" step="1" value="${esc(p.despachadas)}" aria-label="Despachadas"${dis}></td>
      <td style="width:100px"><input data-k="circuito" type="number" min="0" step="1" value="${esc(p.circuito)}" aria-label="En circuito"${disC}></td>
      <td><button class="del" data-a="del" aria-label="Eliminar proveedor">✕</button></td></tr>`;
      })
      .join("");
  }
  function renderForm() {
    for (const i of document.querySelectorAll("[data-b]"))
      if (document.activeElement !== i)
        i.value = S.buque[i.dataset.b] || (i.dataset.b === "total" ? "" : (S.buque[i.dataset.b] ?? ""));
    const caps = S.buque.capBodegas || [];
    {
      const sel = S.buque.bodSel || [];
      $("#bodSel").innerHTML =
        Array.from(
          { length: nBodegas() },
          (_, i) =>
            `<button type="button" data-bs="${i + 1}" aria-pressed="${!sel.length || sel.includes(i + 1)}">B${i + 1}</button>`
        ).join("") +
        `<span class="note">${sel.length ? `Tu producto va en ${sel.map(b => "B" + b).join(", ")}. Las demás bodegas salen como “sin carga”.` : "Todas las bodegas traen tu producto."}</span>`;
    }
    if (!document.activeElement?.dataset?.cap)
      $("#capb").innerHTML = Array.from(
        { length: nBodegas() },
        (_, i) =>
          `<label>Bodega ${i + 1} (TM)<input type="number" min="0" step="any" data-cap="${i}" value="${num(caps[i]) ? esc(caps[i]) : ""}" placeholder="${bodegaUsada(i + 1) ? "Parejo" : "Sin carga"}"${bodegaUsada(i + 1) ? "" : " disabled"}></label>`
      ).join("");
    $("#pl").innerHTML = S.productos
      .map(
        p =>
          `<div data-pid="${esc(p.id)}"><input type="color" data-pk="color" value="${esc(p.color)}" aria-label="Color"><input data-pk="nombre" value="${esc(p.nombre)}" aria-label="Nombre del producto"><button class="del" data-a="dpr" aria-label="Eliminar producto">✕</button></div>`
      )
      .join("");
  }

  // ---------- Guardar ----------
  let ultimaFoto = 0;
  function foto() {
    historial.push(JSON.stringify(S));
    if (historial.length > 30) historial.shift();
  }
  function guardarLocal() {
    S.t = Date.now();
    try {
      localStorage.setItem(CLAVE, JSON.stringify(S));
    } catch (e) {}
  }
  function cambio(todo, suave) {
    if (!suave || Date.now() - ultimaFoto > 4000) {
      foto();
      ultimaFoto = Date.now();
    }
    S.muestra = false;
    guardarLocal();
    render(todo);
    programarGuardado();
  }
  // ---------- Compartir con todos (se publica en GitHub y el link lo lee) ----------
  const GH = {
    api: "https://api.github.com/repos/willyenriquez450-cyber/buque-descarga/contents/" + REG.archivo,
    rama: "main",
  };
  const ghTok = () => {
    try {
      return localStorage.getItem("tagsa-gh-token") || "";
    } catch (e) {
      return "";
    }
  };
  const b64 = str => {
    const by = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < by.length; i += 0x8000) bin += String.fromCharCode.apply(null, by.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  function ghEstado(m) {
    const e = $("#ghEst");
    if (e) e.textContent = m;
  }
  async function guardarEnGitHub() {
    const tok = ghTok();
    if (!tok) return;
    estado("Publicando…", true);
    ghEstado("Publicando…");
    const h = { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json" };
    try {
      let sha;
      const g = await fetch(GH.api + "?ref=" + GH.rama + "&t=" + Date.now(), { headers: h, cache: "no-store" });
      if (g.ok) sha = (await g.json()).sha;
      else if (g.status !== 404) throw g.status;
      const datos = JSON.stringify(S);
      const r = await fetch(GH.api, {
        method: "PUT",
        headers: h,
        body: JSON.stringify({
          message: "Datos del buque " + new Date().toLocaleString("es-GT", { timeZone: ZONA }),
          content: b64(datos),
          branch: GH.rama,
          ...(sha ? { sha } : {}),
        }),
      });
      if (!r.ok) throw r.status;
      ultimoCompartido = Math.max(ultimoCompartido, S.t || 0);
      sinPublicar = false;
      estado("Compartido " + hm(Date.now()));
      ghEstado("Encendido · último envío " + hm(Date.now()) + " (los demás lo ven en 1 a 2 min)");
    } catch (c) {
      if (c === 401 || c === 403) {
        estado("Llave no válida", true);
        ghEstado("La llave no sirve o no tiene permiso de Contents. Revisa los pasos.");
      } else if (c === 409) {
        clearTimeout(timer);
        timer = setTimeout(guardarEnGitHub, 3000);
      } else {
        estado("Sin internet, reintentando", true);
        ghEstado("No se pudo publicar, reintento en 20 s");
        clearTimeout(timer);
        timer = setTimeout(guardarEnGitHub, 20000);
      }
    }
  }
  $("#ghOn").onclick = () => {
    const v = $("#ghTok").value.trim();
    if (!v && !ghTok()) {
      toast("Pega primero tu llave de GitHub.");
      return;
    }
    if (v)
      try {
        localStorage.setItem("tagsa-gh-token", v);
      } catch (e) {}
    $("#ghTok").value = "";
    $("#ghTok").placeholder = "Llave guardada en este equipo";
    toast("Compartir encendido. Publicando…");
    marcaComp();
    guardarEnGitHub();
  };
  $("#ghOff").onclick = () => {
    try {
      localStorage.removeItem("tagsa-gh-token");
    } catch (e) {}
    $("#ghTok").placeholder = "Pega aquí tu llave de GitHub (github_pat_…)";
    ghEstado("Apagado");
    estado("Guardado en este equipo");
    toast("Compartir apagado en este equipo.");
    marcaComp();
  };
  $("#comp").onclick = () => {
    const d = $("#dlgComp");
    if (d.showModal) d.showModal();
    else d.setAttribute("open", "");
  };
  const marcaComp = () => $("#comp").classList.toggle("on", !!ghTok());
  if (ghTok()) {
    $("#ghTok").placeholder = "Llave guardada en este equipo";
    ghEstado("Encendido");
  }
  marcaComp();

  function programarGuardado() {
    S.editado = Date.now();
    try {
      localStorage.setItem(CLAVE, JSON.stringify(S));
    } catch (e) {}
    if (ghTok()) {
      sinPublicar = true;
      estado("Sin publicar…", true);
      clearTimeout(timer);
      timer = setTimeout(guardarEnGitHub, 3000);
      return;
    }
    if (!art || soloLectura) {
      estado("Guardado solo en este equipo (sin llave de Compartir)", true);
      return;
    }
    estado("Sin guardar…", true);
    clearTimeout(timer);
    timer = setTimeout(guardarEnLinea, 2500);
  }
  async function guardarEnLinea() {
    if (!art || soloLectura) return;
    estado("Guardando…", true);
    try {
      await art.publish({ [REG.archivo]: { content: JSON.stringify(S), contentType: "application/json" } });
      estado("Guardado");
    } catch (e) {
      const c = e && e.code;
      if (["not_writer", "not_granted", "capability_disabled", "not_declared"].includes(c)) {
        soloLectura = true;
        estado("Guardado en este equipo");
      } else if (c === "conflict") estado("Actualizando…");
      else {
        estado("No se pudo guardar, reintentando", true);
        timer = setTimeout(guardarEnLinea, 8000);
      }
    }
  }

  // Agregar al listado una placa nueva desde Alertas
  $("#alertas").addEventListener("click", e => {
    const bt = e.target.closest("button[data-add]");
    if (!bt) return;
    const [i, placa, piloto] = bt.dataset.add.split("|"),
      t = S.transportes[+i];
    if (!t || (t.pilotos || []).some(p => norm(p.placa) === norm(placa))) return;
    t.pilotos.push({ piloto: piloto || "", placa, licencia: "", telefono: "" });
    aplicarArrastre();
    cambio(true);
    toast(`${placa} agregada al listado de ${nombreSlot(t, +i)}`);
  });
  // ---------- Eventos ----------
  $("#tb").addEventListener("input", e => {
    const t = e.target,
      p = S.proveedores.find(x => x.id === t.closest("tr")?.dataset.id);
    if (!p || !t.dataset.k) return;
    const prev = p.nombre;
    p[t.dataset.k] = t.type === "number" || t.dataset.k === "bodega" ? num(t.value) : t.value;
    if (t.dataset.k === "nombre" && conArrastre())
      for (const v of S.viajes) if (norm(v.proveedor) === norm(prev)) v.proveedor = p.nombre;
    cambio(t.tagName === "SELECT", t.tagName !== "SELECT");
    if (t.type === "number") {
      const r = t.closest("tr"),
        av = avance(p);
      r.querySelector(".mini i").style.width = (av ?? 0) + "%";
      r.querySelector(".mini + small").textContent = av === null ? "—" : nf.format(av) + "%";
    }
  });
  $("#tb").addEventListener("click", e => {
    const bt = e.target.closest("button[data-a=del]");
    if (!bt) return;
    const i = S.proveedores.findIndex(x => x.id === bt.closest("tr").dataset.id);
    S.proveedores.splice(i, 1);
    toast("Proveedor eliminado. Puedes deshacer.");
    cambio(true);
  });
  $("#addp").onclick = () => {
    S.proveedores.push({
      id: uid(),
      nombre: "Nuevo proveedor",
      prod: S.productos[0]?.id || "",
      bodega: 0,
      asignado: 0,
      descargado: 0,
      despachadas: 0,
      circuito: 0,
    });
    cambio(true);
    const r = $("#tb").lastElementChild?.querySelector("input");
    if (r) {
      r.focus();
      r.select();
    }
  };
  $("#bf").addEventListener("input", e => {
    const k = e.target.dataset.b;
    if (!k) return;
    S.buque[k] = e.target.type === "number" ? num(e.target.value) : e.target.value;
    cambio(k === "bodegas", true);
  });
  $("#bodSel").addEventListener("click", e => {
    const bt = e.target.closest("button[data-bs]");
    if (!bt) return;
    const b = +bt.dataset.bs,
      n = nBodegas();
    let sel = (S.buque.bodSel || []).length ? S.buque.bodSel.slice() : Array.from({ length: n }, (_, i) => i + 1);
    sel = sel.includes(b) ? sel.filter(x => x !== b) : sel.concat(b).sort((a, c) => a - c);
    if (!sel.length) {
      toast("Deja al menos una bodega con producto.");
      return;
    }
    S.buque.bodSel = sel.length === n ? [] : sel;
    cambio(true);
  });
  $("#capb").addEventListener("input", e => {
    const i = e.target.dataset.cap;
    if (i == null) return;
    S.buque.capBodegas = S.buque.capBodegas || [];
    S.buque.capBodegas[+i] = num(e.target.value);
    cambio(false, true);
  });
  $("#pl").addEventListener("input", e => {
    const p = S.productos.find(x => x.id === e.target.closest("[data-pid]")?.dataset.pid);
    if (!p) return;
    p[e.target.dataset.pk] = e.target.value;
    cambio(false, true);
    renderTabla();
  });
  $("#pl").addEventListener("click", e => {
    if (e.target.dataset.a !== "dpr") return;
    const id = e.target.closest("[data-pid]").dataset.pid;
    if (S.proveedores.some(p => p.prod === id)) {
      toast("Ese producto tiene proveedores: cámbialos primero.");
      return;
    }
    S.productos = S.productos.filter(p => p.id !== id);
    cambio(true);
  });
  $("#addpr").onclick = () => {
    S.productos.push({ id: uid(), nombre: "Nuevo producto", color: PALETA[S.productos.length % PALETA.length] });
    cambio(true);
  };
  $("#undo").onclick = () => {
    const h = historial.pop();
    if (!h) {
      toast("Nada que deshacer");
      return;
    }
    S = JSON.parse(h);
    guardarLocal();
    render(true);
    programarGuardado();
    toast("Cambio deshecho");
  };

  // Arrastre pegado o importado
  $("#procesar").onclick = () => {
    const txt = $("#pega").value;
    if (!txt.trim()) {
      toast("Primero pega las filas del arrastre.");
      $("#pega").focus();
      return;
    }
    const lineas = txt
      .replace(/\r/g, "")
      .split("\n")
      .filter(l => l.trim());
    const sep = lineas[0].includes("\t") ? "\t" : lineas[0].includes(";") ? ";" : ",";
    cargarViajes(filasAViajes(lineas.map(l => l.split(sep))), "Arrastre pegado");
    $("#pega").value = "";
    $("#pegaPanel").hidden = true;
    $("#abrirPega").setAttribute("aria-expanded", "false");
  };
  $("#fiArr").addEventListener("change", async e => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!window.XLSX) {
      toast("El lector de Excel necesita internet. Intenta de nuevo.");
      return;
    }
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
      const nom = wb.SheetNames.find(x => norm(x).startsWith("arrastre")) || wb.SheetNames[0];
      cargarViajes(
        filasAViajes(XLSX.utils.sheet_to_json(wb.Sheets[nom], { header: 1, defval: "", raw: true })),
        "Arrastre importado"
      );
    } catch (err) {
      toast("No pude leer ese archivo. ¿Es un Excel válido?");
    }
  });
  $("#ubus").addEventListener("input", () => renderUnidades());
  $("#ublq").addEventListener("click", e => {
    const b = e.target.closest("button[data-bq]");
    if (!b) return;
    bloqueSel = +b.dataset.bq;
    renderUnidades();
  });
  $("#ufecha").addEventListener("change", e => {
    if (!e.target.value) return;
    fechaSel = e.target.value;
    bloqueSel = 0;
    const [y, m, d] = fechaSel.split("-").map(Number);
    const sal = salidos().filter(
      v => v.hora >= new Date(y, m - 1, d).getTime() && v.hora < new Date(y, m - 1, d + 1).getTime()
    );
    if (sal.length) bloqueSel = (new Date(Math.max(...sal.map(v => v.hora))).getHours() / 4) | 0;
    render(false);
  });
  $("#meta").addEventListener("change", e => {
    S.buque.meta = e.target.value;
    cambio(false, true);
  });
  const ponerPres = on => {
    document.body.classList.toggle("pres", on);
    $("#pres span").textContent = on ? "Salir de presentación" : "Presentación";
    dibujar();
  };
  $("#pres").onclick = () => {
    const on = !document.body.classList.contains("pres");
    if (on) irTab("resumen", true);
    ponerPres(on);
    try {
      history.replaceState(null, "", on ? "#presentacion" : location.pathname + location.search);
    } catch (e) {}
    if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  if (location.hash === "#presentacion") ponerPres(true);
  $("#utra").addEventListener("change", () => renderUnidades());
  $("#uest").addEventListener("change", () => renderUnidades());
  $("#fechaBita").addEventListener("change", e => {
    if (e.target.value) {
      fechaSel = e.target.value;
      bloqueSel = 0;
      const [y, m, d] = fechaSel.split("-").map(Number);
      const sal = salidos().filter(
        v => v.hora >= new Date(y, m - 1, d).getTime() && v.hora < new Date(y, m - 1, d + 1).getTime()
      );
      if (sal.length) bloqueSel = (new Date(Math.max(...sal.map(v => v.hora))).getHours() / 4) | 0;
      render(false);
    }
  });
  $("#abrirPega").onclick = () => {
    const p = $("#pegaPanel"),
      abrir = p.hidden;
    p.hidden = !abrir;
    $("#abrirPega").setAttribute("aria-expanded", abrir);
    if (abrir) $("#pega").focus();
  };
  $("#borrarArr").onclick = () => {
    if (!conArrastre()) {
      toast("No hay arrastre cargado.");
      return;
    }
    foto();
    S.viajes = [];
    S.arrastre = { actualizado: Date.now(), conCircuito: false };
    S.muestra = false;
    for (const p of S.proveedores) {
      p.descargado = 0;
      p.despachadas = 0;
    }
    guardarLocal();
    render(true);
    programarGuardado();
    toast("Arrastre borrado. Puedes deshacer.");
  };

  // Transportes: nombre, Excel de pilotos, quitar
  let slotSel = 0;
  $("#slots").addEventListener("input", e => {
    const i = e.target.dataset.tn;
    if (i == null) return;
    const t = slots()[+i],
      antes = nombreSlot(t, +i);
    t.nombre = e.target.value;
    const ahora = nombreSlot(t, +i);
    for (const v of S.viajes || []) if (norm(v.transporte) === norm(antes)) v.transporte = ahora;
    aplicarArrastre();
    cambio(false, true);
  });
  $("#slots").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.sl != null) {
      slotSel = +b.dataset.sl;
      $("#fiPil").click();
    }
    if (b.dataset.qs != null) {
      const t = slots()[+b.dataset.qs];
      foto();
      t.pilotos = [];
      t.archivo = "";
      aplicarArrastre();
      cambio(true);
      toast("Listado quitado. Puedes deshacer.");
    }
  });
  $("#fiPil").addEventListener("change", async e => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!window.XLSX) {
      toast("El lector de Excel necesita internet. Intenta de nuevo.");
      return;
    }
    try {
      const wb = XLSX.read(await f.arrayBuffer());
      const pil = leerPilotos(
        XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false })
      );
      if (!pil) {
        toast("No encontré columnas de Piloto o Placa en ese Excel.");
        return;
      }
      if (!pil.length) {
        toast("Ese Excel no trae pilotos.");
        return;
      }
      foto();
      const t = slots()[slotSel];
      t.pilotos = pil;
      t.archivo = f.name;
      t.fecha = Date.now();
      if (!t.nombre)
        t.nombre = f.name
          .replace(/\.(xlsx|xls|csv)$/i, "")
          .replace(/[_-]+/g, " ")
          .trim();
      S.muestra = false;
      aplicarArrastre();
      guardarLocal();
      render(true);
      programarGuardado();
      toast(`${nombreSlot(t, slotSel)}: ${pil.length} pilotos cargados`);
    } catch (err) {
      toast("No pude leer ese archivo. ¿Es un Excel válido?");
    }
  });
  // Excel de proveedores (agrega o actualiza, no borra)
  $("#fiProv").addEventListener("change", async e => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!window.XLSX) {
      toast("El lector de Excel necesita internet. Intenta de nuevo.");
      return;
    }
    try {
      const wb = XLSX.read(await f.arrayBuffer());
      const k = wb.SheetNames.find(x => norm(x).startsWith("proveedor")) || wb.SheetNames[0];
      const filas = XLSX.utils.sheet_to_json(wb.Sheets[k], { defval: "" });
      foto();
      let nuevos = 0,
        act = 0;
      for (const r of filas) {
        const nm = String(tomar(r, "proveedor", "nombre", "cliente")).trim();
        if (!nm) continue;
        const pr = productoPorNombre(tomar(r, "producto", "grano")),
          bod = num(String(tomar(r, "bodega")).replace(/\D/g, "")),
          asig = num(tomar(r, "asignado", "cantidad", "tm"));
        let p = S.proveedores.find(x => norm(x.nombre) === norm(nm));
        if (!p) {
          p = {
            id: uid(),
            nombre: nm,
            prod: pr ? pr.id : S.productos[0]?.id || "",
            bodega: 0,
            asignado: 0,
            descargado: 0,
            despachadas: 0,
            circuito: 0,
          };
          S.proveedores.push(p);
          nuevos++;
        } else act++;
        if (pr) p.prod = pr.id;
        if (bod) p.bodega = bod;
        if (asig) p.asignado = asig;
      }
      if (!nuevos && !act) {
        historial.pop();
        toast("No encontré la columna Proveedor en ese Excel.");
        return;
      }
      S.muestra = false;
      aplicarArrastre();
      guardarLocal();
      render(true);
      programarGuardado();
      toast(`Proveedores: ${nuevos} nuevos, ${act} actualizados`);
    } catch (err) {
      toast("No pude leer ese archivo. ¿Es un Excel válido?");
    }
  });

  // ---------- Excel: importar datos del tablero ----------
  const tomar = (r, ...ks) => {
    for (const k of Object.keys(r)) if (ks.some(x => norm(k).startsWith(x))) return r[k];
    return "";
  };
  $("#fi").addEventListener("change", async e => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!window.XLSX) {
      toast("El lector de Excel necesita internet. Intenta de nuevo.");
      return;
    }
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
      const hoja = n => {
        const k = wb.SheetNames.find(x => norm(x).startsWith(n));
        return k ? XLSX.utils.sheet_to_json(wb.Sheets[k], { defval: "" }) : null;
      };
      const filas = hoja("proveedor"),
        arrK = wb.SheetNames.find(x => norm(x).startsWith("arrastre"));
      if (!filas && !arrK && !hoja("buque")) {
        cargarViajes(
          filasAViajes(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: true })),
          "Arrastre importado"
        );
        return;
      }
      foto();
      if (S.muestra) {
        S.viajes = [];
        S.arrastre = { actualizado: Date.now(), conCircuito: false };
      }
      for (const r of hoja("producto") || []) {
        const p = productoPorNombre(tomar(r, "producto", "nombre"));
        const col = String(tomar(r, "color")).trim();
        if (p && /^#[0-9a-f]{6}$/i.test(col)) p.color = col;
      }
      const mapa = {
        nombre: "nombre",
        buque: "nombre",
        viaje: "viaje",
        muelle: "muelle",
        bodegas: "bodegas",
        numerodebodegas: "bodegas",
        cargatotaltm: "total",
        cargatotaldelbuquetm: "total",
        cargatotal: "total",
        totaltm: "total",
        iniciodedescarga: "inicio",
        inicio: "inicio",
      };
      for (const r of hoja("buque") || []) {
        const c = norm(tomar(r, "campo")),
          v = tomar(r, "valor"),
          m = c.match(/^bodega(\d)/);
        if (m) {
          S.buque.capBodegas = S.buque.capBodegas || [];
          S.buque.capBodegas[+m[1] - 1] = num(v);
          continue;
        }
        const key = mapa[c];
        if (key)
          S.buque[key] = key === "bodegas" || key === "total" ? num(v) : v instanceof Date ? fechaLocal(v) : String(v);
      }
      if (filas)
        S.proveedores = filas
          .map(r => {
            const nm = String(tomar(r, "proveedor", "nombre")).trim();
            if (!nm) return null;
            const p = productoPorNombre(tomar(r, "producto"));
            return {
              id: uid(),
              nombre: nm,
              prod: p ? p.id : S.productos[0]?.id || "",
              bodega: num(String(tomar(r, "bodega")).replace(/\D/g, "")),
              asignado: num(tomar(r, "asignado")),
              descargado: num(tomar(r, "descargado")),
              despachadas: num(tomar(r, "despachada")),
              circuito: num(tomar(r, "encircuito", "circuito")),
            };
          })
          .filter(Boolean);
      {
        const pil = hoja("piloto");
        if (pil && pil.length) {
          const g = {};
          for (const r of pil) {
            const t = String(tomar(r, "transporte") || "").trim(),
              pl = String(tomar(r, "placa") || "").trim(),
              pi = String(tomar(r, "piloto") || "").trim();
            if (!t || (!pl && !pi)) continue;
            (g[t] ||= []).push({
              piloto: pi,
              placa: pl,
              licencia: String(tomar(r, "licencia") || ""),
              telefono: String(tomar(r, "telefono") || ""),
            });
          }
          const ts = Object.entries(g).slice(0, 5);
          if (ts.length)
            S.transportes = ts.map(([nombre, pilotos]) => ({
              id: uid(),
              nombre,
              archivo: f.name,
              fecha: Date.now(),
              pilotos,
            }));
        }
      }
      if (arrK) {
        const res = filasAViajes(XLSX.utils.sheet_to_json(wb.Sheets[arrK], { header: 1, defval: "", raw: true }));
        S.viajes = res.viajes;
        S.arrastre = { actualizado: Date.now(), conCircuito: !!res.conCircuito };
      }
      S.muestra = false;
      aplicarArrastre();
      guardarLocal();
      render(true);
      programarGuardado();
      toast(`Importado: ${S.proveedores.length} proveedores` + (conArrastre() ? `, ${salidos().length} viajes` : ""));
    } catch (err) {
      toast("No pude leer ese archivo. ¿Es un Excel válido?");
    }
  });

  // ---------- Excel: exportar reporte con diseño TAGSA ----------
  const cargarScript = src =>
    new Promise((ok, mal) => {
      const sc = document.createElement("script");
      sc.src = src;
      sc.onload = ok;
      sc.onerror = mal;
      document.head.appendChild(sc);
    });
  async function exportar() {
    // Todo lo del buque se lee antes de esperar nada (el historial cambia S solo por un momento)
    const T = totales(),
      b = S.buque,
      r2 = x => Math.round((x || 0) * 100) / 100,
      sal = salidos();
    const xd = t => {
      const d0 = new Date(t);
      return new Date(t - d0.getTimezoneOffset() * 6e4);
    }; // Excel guarda la hora local tal cual
    const U = unidades(),
      ahora = Date.now();
    const etiqueta = { c: "En circuito", d: "Sin cerrar peso", f: "Sin salidas" };
    const porT = {};
    for (const v of sal) {
      const k = v.transporte || "Sin transporte";
      const o = porT[k] || (porT[k] = { n: 0, tm: 0, pp: {} });
      o.n++;
      o.tm += v.tm;
      if (v.placa) {
        const q = o.pp[v.placa] || (o.pp[v.placa] = { n: 0, tm: 0 });
        q.n++;
        q.tm += v.tm;
      }
    }
    const totTm = Object.values(porT).reduce((a, o) => a + o.tm, 0) || 1;
    const transportes = Object.entries(porT)
      .sort((a, c) => c[1].tm - a[1].tm)
      .map(([t, o]) => {
        const pl = Object.entries(o.pp).sort((a, c) => c[1].tm - a[1].tm)[0],
          cam = Object.keys(o.pp).length;
        return {
          t,
          n: o.n,
          camiones: cam,
          tm: r2(o.tm),
          pct: o.tm / totTm,
          prom: r2(o.tm / o.n),
          promU: cam ? r2(o.tm / cam) : null,
          top: pl ? `${conNum(pl[0])} · ${pl[1].n} viajes · ${ntm.format(pl[1].tm)} TM` : "",
        };
      });
    // Bitácora por día y bloque de 4 h
    const bit = [],
      dias = {};
    for (const v of sal) {
      const dd = new Date(v.hora),
        k = fechaLocal(dd).slice(0, 10),
        bq = (dd.getHours() / 4) | 0;
      ((dias[k] ||= {})[bq] ||= []).push(v);
    }
    for (const k of Object.keys(dias).sort().reverse()) {
      const [y, m, dn] = k.split("-").map(Number),
        nomDia = new Date(y, m - 1, dn).toLocaleDateString("es-GT", {
          timeZone: ZONA,
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        });
      for (const bq of Object.keys(dias[k])
        .map(Number)
        .sort((a, c) => c - a)) {
        const vs = dias[k][bq],
          tb = r2(vs.reduce((a, v) => a + v.tm, 0)),
          pt = {};
        for (const v of vs) (pt[v.transporte || "Sin transporte"] ||= []).push(v);
        Object.entries(pt)
          .sort((a, c) => c[1].length - a[1].length)
          .forEach(([t, l], idx) =>
            bit.push({
              fecha: nomDia.charAt(0).toUpperCase() + nomDia.slice(1),
              bloque: `${pad(bq * 4)}:00–${pad(bq * 4 + 4)}:00`,
              primero: idx === 0,
              totBloque: tb,
              t,
              n: l.length,
              tm: r2(l.reduce((a, v) => a + v.tm, 0)),
              placas: l
                .sort((a, c) => a.hora - c.hora)
                .map(v => `${hm(v.hora)} ${conNum(v.placa || "s/placa")}`)
                .join(", "),
            })
          );
      }
    }
    const fuera = U.lista
      .filter(u => u.parada)
      .sort((a, c) => a.last - c.last)
      .map(u => ({
        t: u.transporte,
        n: numUnidad(u.placa) || null,
        placa: u.placa,
        piloto: u.piloto,
        ult: xd(u.last),
        horas: (ahora - u.last) / 3600e3,
      }));
    const unidadesX = U.lista
      .slice()
      .sort((a, c) => (a.transporte || "").localeCompare(c.transporte || "") || numUnidad(a.placa) - numUnidad(c.placa))
      .map(u => ({
        n: numUnidad(u.placa) || null,
        placa: u.placa,
        piloto: u.piloto,
        t: u.transporte,
        est: u.abierta ? "Sin cerrar peso" : etiqueta[u.est] || "",
        viajes: u.salidas.length,
        tm: r2(u.tm),
        ult: u.last ? xd(u.last) : null,
        vuelta: u.vuelta ? u.vuelta / 3600e3 : null,
      }));
    const pilotos = [];
    slots().forEach((t, i) => {
      const st = statsSlot(t, i);
      t.pilotos.forEach((p, j) => {
        const o = st.porPlaca[norm(p.placa)] || { n: 0, tm: 0 };
        pilotos.push({
          t: nombreSlot(t, i),
          n: j + 1,
          piloto: p.piloto,
          placa: p.placa,
          licencia: p.licencia,
          telefono: p.telefono,
          viajes: o.n,
          tm: r2(o.tm),
        });
      });
    });
    const filasB = [
      ["Nombre", b.nombre],
      ["Viaje", b.viaje],
      ["Muelle", b.muelle],
      ["Carga total TM", num(b.total) || ""],
      ["Bodegas", b.bodegas],
      ["Inicio de descarga", b.inicio],
    ];
    (b.capBodegas || []).forEach((c, i) => {
      if (num(c)) filasB.push([`Bodega ${i + 1} TM`, num(c)]);
    });
    const datos = {
      generadoTxt:
        new Date().toLocaleString("es-GT", {
          timeZone: ZONA,
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }) + ampm(Date.now()),
      buque: { nombre: b.nombre, viaje: b.viaje, muelle: b.muelle },
      productos: S.productos.map(p => ({ nombre: p.nombre, color: p.color })),
      avance: T.pct || 0,
      k: {
        total: T.asig,
        desc: T.desc,
        rest: T.rest,
        viajes: T.desp,
        circ: T.circ,
        ritmo: Math.round(T.ritmo || 0),
        eta: T.eta
          ? T.eta.toLocaleString("es-GT", {
              timeZone: ZONA,
              weekday: "short",
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            }) + ampm(T.eta)
          : "",
        horas: T.horas,
        ultimo: T.ultima ? diaHora(T.ultima) : "",
      },
      transportes,
      bodegas: bodegas()
        .filter(h => !h.sinCarga)
        .map(h => ({ b: h.b, tot: r2(h.tot), desc: r2(h.desc), rest: r2(h.rest), pct: h.tot ? h.desc / h.tot : 0 })),
      bitacora: bit,
      fuera,
      unidades: unidadesX,
      pilotos,
      arrastre: (S.viajes || [])
        .filter(v => v.tm > 0 || v.sinPeso)
        .map((v, i) => ({
          i: i + 1,
          ciclo: v.ciclo,
          boleta: v.boleta,
          num: numUnidad(v.placa) || null,
          placa: v.placa,
          piloto: v.piloto,
          transporte: v.transporte,
          fecha: xd(v.hora || v.entrada),
          tm: v.tm || null,
          saldo: v.saldo,
          pendiente: v.pendiente,
          bultos: v.bultos,
          proveedor: v.proveedor,
          producto: v.producto,
        })),
      proveedores: S.proveedores.map(p => ({
        nombre: p.nombre,
        producto: prod(p.prod).nombre,
        bodega: p.bodega ? `B${p.bodega}` : "",
        asignado: num(p.asignado) || null,
        descargado: r2(num(p.descargado)),
        despachadas: num(p.despachadas),
        circuito: num(p.circuito),
      })),
      buqueFilas: filasB.map(([campo, valor]) => ({ campo, valor })),
    };
    const nombre = `Reporte ${(b.nombre || "buque").replace(/[\\/:*?"<>|]/g, "")} ${fechaLocal(new Date()).slice(0, 10)}.xlsx`;
    if (!window.ExcelJS) {
      try {
        toast("Preparando el Excel…");
        await cargarScript("https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js");
      } catch (e) {}
    }
    if (!window.ExcelJS || !window.armarReporte) {
      toast("El generador de Excel necesita internet. Intenta de nuevo.");
      return;
    }
    let logo = null;
    try {
      logo = await (await fetch("img/logo-tagsa.png")).arrayBuffer();
    } catch (e) {}
    let blob;
    try {
      const wb = window.armarReporte(window.ExcelJS, datos, logo);
      blob = new Blob([await wb.xlsx.writeBuffer()], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
    } catch (e) {
      console.error(e);
      toast("No se pudo armar el Excel.");
      return;
    }
    if (dl) {
      // dentro de Claude
      try {
        await dl.save({ filename: nombre, data: blob });
        toast("Excel listo");
      } catch (e) {
        if (e && e.code !== "declined")
          toast(
            e.code === "host_unavailable"
              ? "Abre la página en un navegador para descargar."
              : "No se pudo descargar el Excel."
          );
      }
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
    toast("Excel descargado");
  }
  $("#ex").onclick = () => exportar();
  // Menú del celular
  const menu = $("#menuActs"),
    mb = $("#menuBtn");
  const cerrarMenu = () => {
    menu.classList.remove("open");
    mb.setAttribute("aria-expanded", "false");
  };
  mb.onclick = e => {
    e.stopPropagation();
    const on = !menu.classList.contains("open");
    menu.classList.toggle("open", on);
    mb.setAttribute("aria-expanded", on);
  };
  document.addEventListener("click", e => {
    if (!menu.contains(e.target) && e.target !== mb) cerrarMenu();
    else if (e.target.closest("#menuActs button")) setTimeout(cerrarMenu, 150);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") cerrarMenu();
  });
  // Barra fija: aparece cuando el avance ya no se ve
  // Ventanas (pestañas)
  const TABS = ["resumen", "unidades", "avance", "config"];
  let tabAct = "resumen",
    statsVisible = true;
  const ponerFija = () => {
    const on = tabAct !== "resumen" || !statsVisible;
    $("#fija").classList.toggle("on", on);
    $("#fija").setAttribute("aria-hidden", !on);
  };
  function irTab(t, sinScroll) {
    if (!TABS.includes(t) || (t === "config" && document.body.classList.contains("pres"))) t = "resumen";
    tabAct = t;
    document.body.dataset.tab = t;
    for (const el of document.querySelectorAll("[data-v]")) el.hidden = el.dataset.v !== t;
    for (const b of document.querySelectorAll(".tab")) b.setAttribute("aria-selected", b.dataset.tab === t);
    try {
      localStorage.setItem("tagsa-tab", t);
      history.replaceState(null, "", location.pathname + location.search + (t === "resumen" ? "" : "#" + t));
    } catch (e) {}
    if (!sinScroll) {
      const nav = $("#tabs");
      const y = t === "resumen" ? 0 : nav.offsetTop;
      if (scrollY > y) scrollTo({ top: y, behavior: "smooth" });
    }
    ponerFija();
    if (t === "resumen") requestAnimationFrame(dibujar);
  }
  $("#tabs").addEventListener("click", e => {
    const b = e.target.closest(".tab");
    if (b) irTab(b.dataset.tab);
  });
  $("#tabs").addEventListener("keydown", e => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const vis = [...document.querySelectorAll(".tab")].filter(b => b.offsetParent);
    const k = vis.findIndex(b => b.dataset.tab === tabAct);
    const n = vis[(k + (e.key === "ArrowRight" ? 1 : vis.length - 1)) % vis.length];
    irTab(n.dataset.tab);
    n.focus();
  });
  // La franja con el avance aparece cuando la barra de ventanas queda pegada arriba, o fuera de Resumen
  if ("IntersectionObserver" in window)
    new IntersectionObserver(([en]) => {
      statsVisible = en.isIntersecting || en.boundingClientRect.top > 0;
      ponerFija();
    }).observe($("#navSentinel"));
  {
    const h = location.hash.slice(1);
    let g = null;
    try {
      g = localStorage.getItem("tagsa-tab");
    } catch (e) {}
    irTab(TABS.includes(h) ? h : h === "presentacion" ? "resumen" : g || "resumen", true);
  }
  $("#cerrar").onclick = cerrarBuque;
  $("#cerrar2").onclick = cerrarBuque;
  $("#histBus").addEventListener("input", renderHistorial);
  $("#histL").addEventListener("click", e => {
    const bt = e.target.closest("button[data-ha]");
    if (!bt) return;
    const h = (S.historial || []).find(x => x.id === bt.closest("[data-h]").dataset.h);
    if (!h) return;
    if (bt.dataset.ha === "del") {
      if (!confirm(`¿Borrar ${h.resumen.nombre} del historial?`)) return;
      foto();
      S.historial = S.historial.filter(x => x !== h);
      guardarLocal();
      renderHistorial();
      programarGuardado();
      toast("Buque borrado del historial");
    } else if (bt.dataset.ha === "xl" && h.datos) {
      const g = S;
      S = h.datos;
      S.historial = [];
      try {
        exportar();
      } finally {
        S = g;
      }
    } else if (bt.dataset.ha === "ver" && h.datos) {
      if (
        S.viajes.length &&
        !confirm("El buque actual también se va a guardar en el historial antes de abrir este. ¿Seguimos?")
      )
        return;
      foto();
      const resto = S.historial.filter(x => x !== h);
      if (S.viajes.length) {
        const datos = JSON.parse(JSON.stringify(S));
        delete datos.historial;
        resto.unshift({ id: uid(), cerrado: Date.now(), region: REG.id, resumen: resumenActual(), datos });
      }
      S = JSON.parse(JSON.stringify(h.datos));
      S.historial = resto;
      fechaSel = null;
      bloqueSel = null;
      guardarLocal();
      render(true);
      programarGuardado();
      irTab("resumen");
      toast(`${h.resumen.nombre} abierto en el tablero`);
    }
  });

  // ---------- Inicio ----------
  aplicarArrastre();
  const obs = new ResizeObserver(() => dibujar());
  obs.observe($("#fig"));
  setInterval(() => render(false), 60000);
  render(true);
  estado("Guardado en este equipo");
  (async () => {
    let enLinea = null,
      local = null;
    const leer = async () => {
      try {
        const r = await fetch(REG.archivo + "?t=" + Date.now(), { cache: "no-store" });
        if (r.ok) return await r.json();
      } catch (e) {}
      return null;
    };
    const leerGitHub = async () => {
      try {
        const h = { Accept: "application/vnd.github.raw+json" };
        if (ghTok()) h.Authorization = "Bearer " + ghTok();
        const r = await fetch(GH.api + "?ref=" + GH.rama + "&t=" + Date.now(), { headers: h, cache: "no-store" });
        if (r.ok) return await r.json();
      } catch (e) {}
      return null;
    };
    enLinea = (await leerGitHub()) || (await leer());
    try {
      local = JSON.parse(localStorage.getItem(CLAVE) || "null");
    } catch (e) {}
    const valido = x => x && x.buque && x.v >= 2;
    let pendiente = false;
    if (valido(enLinea)) S = enLinea;
    // Quien solo mira (sin llave) ve siempre lo compartido; quien publica usa lo más nuevo
    const tCompartido = valido(enLinea) ? enLinea.t || 0 : 0;
    const localNuevo =
      valido(local) &&
      (!valido(enLinea) || (local.editado || 0) > tCompartido || (ghTok() && (local.t || 0) > tCompartido));
    if (localNuevo) {
      S = local;
      pendiente = valido(enLinea) || !!window.claude || !!ghTok();
    }
    if (valido(enLinea) && !ghTok() && !localNuevo) estado("Datos compartidos · " + hm(enLinea.t || Date.now()));
    else if (localNuevo && valido(enLinea) && !ghTok())
      estado("Guardado solo en este equipo (sin llave de Compartir)", true);
    // En vivo: cada 8 s (y al volver a la pestaña) se revisa si hay datos compartidos más nuevos.
    // Se toman si no hay cambios tuyos esperando a publicarse.
    ultimoCompartido = valido(enLinea) ? enLinea.t || 0 : 0;
    // Se lee directo de GitHub (al instante después de publicar). Con ETag: si no cambió,
    // GitHub contesta 304 y no gasta el límite de consultas. Si falla, se lee la copia de la página.
    let etag = "";
    const leerVivo = async () => {
      try {
        const h = { Accept: "application/vnd.github.raw+json" };
        if (etag) h["If-None-Match"] = etag;
        if (ghTok()) h.Authorization = "Bearer " + ghTok();
        const r = await fetch(GH.api + "?ref=" + GH.rama, { headers: h, cache: "no-store" });
        if (r.status === 304) return null;
        if (r.ok) {
          etag = r.headers.get("ETag") || "";
          return await r.json();
        }
      } catch (e) {}
      return await leer();
    };
    const revisarCompartido = async () => {
      if (sinPublicar || document.hidden) return;
      const n = await leerVivo();
      if (!valido(n) || (n.t || 0) <= ultimoCompartido || sinPublicar) return;
      ultimoCompartido = n.t || 0;
      S = n;
      S.historial = S.historial || [];
      S.viajes = S.viajes || [];
      S.buque.capBodegas = S.buque.capBodegas || [];
      if (S.arrastre && S.arrastre.actualizado) corregirHoras(S.viajes, S.arrastre.actualizado);
      aplicarArrastre();
      fechaSel = null;
      bloqueSel = null;
      try {
        localStorage.setItem(CLAVE, JSON.stringify(S));
      } catch (e) {}
      render(true);
      estado((ghTok() ? "Compartido · " : "Datos compartidos · ") + hm(n.t));
      toast("Datos actualizados");
    };
    setInterval(revisarCompartido, 8000);
    // Versión nueva de la página: se recarga sola (mismo link de siempre, sin cambiar nada)
    const miVersion = document.querySelector('meta[name="version"]')?.content || "";
    const revisarVersion = async () => {
      if (sinPublicar || !miVersion || miVersion === "0") return;
      try {
        const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
        if (!r.ok) return;
        const { v } = await r.json();
        if (v && String(v) !== miVersion) location.replace(location.pathname + "?v=" + v + location.hash);
      } catch (e) {}
    };
    setInterval(revisarVersion, 60000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        revisarCompartido();
        revisarVersion();
      }
    });
    if (pendiente && ghTok()) programarGuardado();
    S.historial = S.historial || [];
    S.viajes = S.viajes || [];
    S.arrastre = S.arrastre || { actualizado: Date.now(), conCircuito: false };
    S.buque.capBodegas = S.buque.capBodegas || [];
    // Arrastres guardados con hora UTC: se corrigen al abrir
    if (S.arrastre.actualizado && corregirHoras(S.viajes, S.arrastre.actualizado)) {
      guardarLocal();
      if (ghTok()) programarGuardado();
    }
    aplicarArrastre(); // recalcula proveedores y transportes con los datos cargados
    fechaSel = null; // la fecha y el bloque se toman de los datos cargados, no de los de ejemplo
    bloqueSel = null;
    render(true);
    if (window.claude && typeof window.claude.use === "function") {
      try {
        dl = await window.claude.use("downloads");
      } catch (e) {}
      try {
        art = await window.claude.use("artifact");
      } catch (e) {}
      if (art) {
        if (pendiente) programarGuardado();
        else estado("Guardado");
      }
    }
  })();
}
