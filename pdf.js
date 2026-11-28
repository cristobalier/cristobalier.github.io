/* Dexter · exportar a PDF
   Cargar ANTES de app.js. Genera un PDF "largo" y minimalista, como una libreta: título con la cantidad,
   un resumen arriba y debajo la lista, con un círculo al lado de cada Pokémon (vacío = me falta,
   lleno = lo tengo). En vez de hojas A4 usa páginas angostas y muy largas (se leen bien en el teléfono);
   si la lista es enorme se parte en varias páginas largas.
   La librería (jsPDF, MIT) está en vendor/ y solo se carga cuando se abre "Exportar PDF".
   ExportPDF.crear(spec) arma el documento; spec:
   { titulo, subtitulo, fecha, conDetalle,
     resumen: { tengo, total, grupos: [{ nombre, tengo, total }] },
     grupos: [{ nombre, nota, filas: [{ num, nombre, ok, pre, lista, post, detalle }] }] }
   Cada fila puede llevar una línea de detalle: "pre" + los juegos de "lista" (abreviados y con "+N" si no
   caben) + "post", o un texto suelto en "detalle". */
(function () {
  const W = 110, // ancho de la página (mm)
    M = 10, // margen izquierdo y derecho
    CW = W - 2 * M,
    MAXH = 2400, // alto máximo de una página (mm); el PDF permite hasta ~5000
    BOT = 14; // espacio al final de cada página
  const INK = [34, 34, 34],
    GRAY = [138, 138, 132],
    RULE = [224, 220, 208],
    PAPER = [251, 249, 243],
    TRACK = [232, 228, 216];

  /* La fuente del PDF no tiene algunos símbolos (♀ ♂): se reemplazan, y lo demás se deja pasar */
  const limpia = (s) =>
    String(s == null ? "" : s)
      .replace(/♀/g, " F")
      .replace(/♂/g, " M")
      .replace(/[^\u0000-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]/g, "?");
  /* Nombres cortos de los juegos para que la línea de detalle quepa; los que no son obvios van en la leyenda */
  const CORTO = {
    "Rojo / Azul": "Rojo/Azul",
    "Oro / Plata": "Oro/Plata",
    "Rubí / Zafiro": "Rubí/Zafiro",
    "Rojo Fuego / Verde Hoja": "RF/VH",
    "Diamante / Perla": "Diam./Perla",
    "Oro HeartGold / Plata SoulSilver": "HG/SS",
    "Negro / Blanco": "Negro/Blanco",
    "Negro 2 / Blanco 2": "N2/B2",
    "X / Y": "X/Y",
    "Rubí Omega / Zafiro Alfa": "ROZA",
    "Sol / Luna": "Sol/Luna",
    "Ultrasol / Ultraluna": "USUL",
    "Let's Go Pikachu / Eevee": "Let's Go",
    "Espada / Escudo": "Esp/Esc",
    "Diamante Brillante / Perla Reluciente": "DBPR",
    "Leyendas: Arceus": "Arceus",
    "Escarlata / Púrpura": "Esc/Púr",
    "Leyendas: Z-A": "Z-A",
  };
  const EXPLICAR = new Set(["RF/VH", "Diam./Perla", "HG/SS", "N2/B2", "ROZA", "USUL", "Esp/Esc", "DBPR", "Esc/Púr"]);
  const corto = (g) => CORTO[g] || g;
  const pct = (a, b) => (b ? ((a / b) * 100).toFixed(1).replace(".", ",") : "0,0") + " %";

  let cargando = null;
  function cargar() {
    if (window.jspdf) return Promise.resolve();
    if (cargando) return cargando;
    cargando = new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = "vendor/jspdf.umd.min.js";
      s.onload = () => ok();
      s.onerror = () => {
        cargando = null;
        mal(new Error("No se pudo cargar la librería de PDF"));
      };
      document.head.appendChild(s);
    });
    return cargando;
  }

  function crear(spec) {
    const { jsPDF } = window.jspdf;
    const m = new jsPDF({ unit: "mm", format: [W, 100] }); /* solo para medir textos */
    const fuente = (d, peso, pt, c) => {
      d.setFont("helvetica", peso);
      d.setFontSize(pt);
      d.setTextColor(...(c || INK));
    };
    /* Recorta con "..." para que el texto no se salga de su espacio */
    const ajusta = (s, ancho, peso, pt) => {
      fuente(m, peso, pt);
      s = limpia(s);
      if (m.getTextWidth(s) <= ancho) return s;
      while (s.length > 1 && m.getTextWidth(s + "...") > ancho) s = s.slice(0, -1);
      return s.trimEnd() + "...";
    };
    const envuelve = (s, ancho, peso, pt) => {
      fuente(m, peso, pt);
      return m.splitTextToSize(limpia(s), ancho);
    };

    /* ---- 1) Se reparte el contenido en páginas ---- */
    const paginas = [];
    let pg = null;
    const nueva = () => {
      pg = { items: [], y: 0 };
      paginas.push(pg);
      return pg;
    };
    let alSaltar = null; /* al cambiar de página en medio de un grupo se repite el nombre del grupo */
    const poner = (h, dibuja, forzar, reserva = 0) => {
      if (!pg) nueva();
      if (!forzar && pg.items.length && pg.y + h + reserva + BOT > MAXH) {
        nueva();
        cabeceraCorrida();
        if (alSaltar) alSaltar();
      }
      pg.items.push({ y: pg.y, h, dibuja });
      pg.y += h;
    };
    const usadas = new Set();
    /* Línea de detalle de una fila: lo que cabe de la lista de juegos y "+N" con el resto */
    const detalleDe = (f) => {
      if (!f.lista || !f.lista.length) return f.detalle ? ajusta(f.detalle, CW - 18, "normal", 7) : f.pre || "";
      const cola = f.post ? "  ·  " + f.post : "",
        pre = f.pre ? f.pre + " " : "",
        it = f.lista.map(corto);
      for (let n = it.length; n >= 0; n--) {
        const resto = it.length - n,
          txt = pre + it.slice(0, n).join(", ") + (resto ? (n ? " +" : "+") + resto : "") + cola;
        fuente(m, "normal", 7);
        if (m.getTextWidth(limpia(txt)) <= CW - 18) {
          it.slice(0, n).forEach((x) => usadas.add(x));
          return txt;
        }
      }
      return ajusta(pre + cola, CW - 18, "normal", 7);
    };
    const cabeceraCorrida = () => {
      const n = paginas.length;
      poner(
        14,
        (d, y) => {
          fuente(d, "normal", 7, GRAY);
          d.text(ajusta("Dexter · " + spec.titulo, CW - 14, "normal", 7), M, y + 9);
          d.text("pág. " + n, W - M, y + 9, { align: "right" });
        },
        true,
      );
    };

    nueva();
    /* Cabecera: marca y fecha, título con la cantidad, subtítulo */
    const tit = envuelve(spec.titulo, CW, "bold", 21);
    const sub = spec.subtitulo ? envuelve(spec.subtitulo, CW, "normal", 9.5) : [];
    poner(
      16 + tit.length * 8.6 + (sub.length ? 2 + sub.length * 4.6 : 0) + 6,
      (d, y) => {
        fuente(d, "bold", 7, GRAY);
        d.text("DEXTER", M, y + 11, { charSpace: 0.9 });
        fuente(d, "normal", 7, GRAY);
        d.text(limpia(spec.fecha || ""), W - M, y + 11, { align: "right" });
        fuente(d, "bold", 21);
        tit.forEach((l, i) => d.text(l, M, y + 24 + i * 8.6));
        if (sub.length) {
          fuente(d, "normal", 9.5, GRAY);
          sub.forEach((l, i) => d.text(l, M, y + 24 + (tit.length - 1) * 8.6 + 7 + i * 4.6));
        }
      },
      true,
    );

    /* Resumen */
    const R = spec.resumen;
    if (R) {
      poner(
        32,
        (d, y) => {
          d.setDrawColor(...RULE);
          d.setLineWidth(0.2);
          d.line(M, y + 1, W - M, y + 1);
          fuente(d, "bold", 7, GRAY);
          d.text("RESUMEN", M, y + 8, { charSpace: 0.9 });
          fuente(d, "bold", 22);
          d.text(String(R.tengo), M, y + 18);
          const ancho = d.getTextWidth(String(R.tengo));
          fuente(d, "normal", 11, GRAY);
          d.text(" / " + R.total, M + ancho, y + 18);
          fuente(d, "normal", 11);
          d.text(pct(R.tengo, R.total), W - M, y + 18, { align: "right" });
          d.setFillColor(...TRACK);
          d.roundedRect(M, y + 21, CW, 1.6, 0.8, 0.8, "F");
          if (R.tengo > 0) {
            d.setFillColor(...INK);
            d.roundedRect(M, y + 21, Math.max(1.6, (CW * R.tengo) / R.total), 1.6, 0.8, 0.8, "F");
          }
          fuente(d, "normal", 8, GRAY);
          d.text("Tengo " + R.tengo + "  ·  Faltan " + (R.total - R.tengo), M, y + 28.5);
        },
        true,
      );
      (R.grupos || []).forEach((g) =>
        poner(
          6.4,
          (d, y) => {
            fuente(d, "normal", 9);
            d.text(ajusta(g.nombre, CW - 22, "normal", 9), M, y + 4.4);
            d.text(g.tengo + " / " + g.total, W - M, y + 4.4, { align: "right" });
            d.setDrawColor(...RULE);
            d.setLineWidth(0.12);
            d.line(M, y + 6.4, W - M, y + 6.4);
          },
          true,
        ),
      );
      poner(8, () => {}, true);
    }

    /* Detalle: un círculo por Pokémon (vacío = me falta, lleno = lo tengo) */
    poner(
      10,
      (d, y) => {
        d.setDrawColor(...RULE);
        d.setLineWidth(0.2);
        d.line(M, y + 1, W - M, y + 1);
        fuente(d, "bold", 7, GRAY);
        d.text("DETALLE", M, y + 8, { charSpace: 0.9 });
      },
      true,
    );
    let hay = false;
    (spec.grupos || []).forEach((g) => {
      if (!g.filas.length) return;
      hay = true;
      const cab = (cont) =>
        poner(
          12,
          (d, y) => {
            fuente(d, "bold", 8, INK);
            d.text(
              ajusta(String(g.nombre).toUpperCase() + (cont ? " (CONT.)" : ""), CW - 28, "bold", 8),
              M,
              y + 9,
              { charSpace: 0.4 },
            );
            if (g.nota && !cont) {
              fuente(d, "normal", 7.5, GRAY);
              d.text(limpia(g.nota), W - M, y + 9, { align: "right" });
            }
          },
          cont,
          cont ? 0 : 12.4,
        );
      cab(false);
      alSaltar = () => cab(true);
      g.filas.forEach((f) => {
        const det = spec.conDetalle ? detalleDe(f) : "";
        const h = det ? 12.4 : 8.2;
        poner(h, (d, y) => {
          const cy = y + 3.9;
          d.setLineWidth(0.3);
          d.setDrawColor(...INK);
          if (f.ok) {
            d.setFillColor(...INK);
            d.circle(M + 2.2, cy, 2.2, "FD");
          } else d.circle(M + 2.2, cy, 2.2, "S");
          fuente(d, "normal", 7.5, GRAY);
          d.text(limpia(f.num), M + 7.4, y + 5.1);
          fuente(d, "normal", 10.5);
          d.text(ajusta(f.nombre, CW - 18, "normal", 10.5), M + 18, y + 5.1);
          if (det) {
            fuente(d, "normal", 7, GRAY);
            d.text(det, M + 18, y + 9.4);
          }
          d.setDrawColor(...RULE);
          d.setLineWidth(0.12);
          d.line(M, y + h, W - M, y + h);
        });
      });
    });
    alSaltar = null;
    if (!hay)
      poner(16, (d, y) => {
        fuente(d, "normal", 10, GRAY);
        d.text("No hay nada que mostrar con esta selección.", M, y + 9);
      });
    /* Leyenda de las abreviaturas que se usaron */
    const ley = [...usadas].filter((a) => EXPLICAR.has(a));
    if (ley.length) {
      const nombres = Object.keys(CORTO).filter((k) => ley.includes(CORTO[k]));
      const txt = envuelve(
        "Abreviaturas: " + nombres.map((k) => CORTO[k] + " = " + k).join(" · "),
        CW,
        "normal",
        6.8,
      );
      poner(
        txt.length * 3.4 + 10,
        (d, y) => {
          fuente(d, "normal", 6.8, GRAY);
          txt.forEach((l, i) => d.text(l, M, y + 9 + i * 3.4));
        },
        false,
      );
    }
    poner(
      22,
      (d, y) => {
        fuente(d, "normal", 7.5, GRAY);
        d.text("Hecho con Dexter", W / 2, y + 13, { align: "center" });
      },
      true,
    );

    /* ---- 2) Se dibuja: cada página mide justo lo que ocupa su contenido ---- */
    let doc = null;
    paginas.forEach((p, i) => {
      const h = Math.max(70, Math.ceil(p.y + BOT));
      if (!doc) doc = new jsPDF({ unit: "mm", format: [W, h], compress: true });
      else doc.addPage([W, h], "p");
      doc.setFillColor(...PAPER);
      doc.rect(0, 0, W, h, "F");
      p.items.forEach((it) => it.dibuja(doc, it.y));
    });
    const nombre =
      limpia(spec.titulo + (spec.subtitulo ? " - " + spec.subtitulo : ""))
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase()
        .slice(0, 60) + ".pdf";
    return { doc, nombre, paginas: paginas.length, blob: () => doc.output("blob") };
  }

  function descargar(blob, nombre) {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  /* Abre el menú de compartir del teléfono; si no existe, descarga el archivo */
  async function compartir(blob, nombre) {
    try {
      const f = new File([blob], nombre, { type: "application/pdf" });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        await navigator.share({ files: [f], title: nombre });
        return "compartido";
      }
    } catch (e) {
      if (e && e.name === "AbortError") return "cancelado";
    }
    descargar(blob, nombre);
    return "descargado";
  }

  window.ExportPDF = { cargar, crear, descargar, compartir, limpia };
})();
