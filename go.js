/* Dexter · Pokémon GO (va aparte de la Living Dex)
   Cargar ANTES de app.js (que lo usa con window.UI.GoDex).
   Lo que registras aquí NO se suma a la Living Dex ni a los juegos: se guarda en su propio
   espacio. Cada Pokémon capturado es { caught: true } más las marcas que le pongas
   (solo existen las que están activas). Para agregar otra marca, súmala a MARCAS. */
(function () {
  const { useState } = React;
  const html = htm.bind(React.createElement);
  /* [campo guardado, etiqueta, nombre completo] */
  const MARCAS = [
    ["shiny", null, "Shiny"],
    ["lucky", "☘ Suerte", "Suerte"],
    ["shadow", "S Sombra", "Sombra"],
    ["purified", "✚ Purificado", "Purificado"],
    ["hundo", "100 %", "100 % IV"],
  ];
  const FILTROS = [
    ["all", "Todos"],
    ["miss", "Faltan"],
    ["got", "Capturados"],
    ["shiny", "Shiny"],
  ];

  function GoDex({ groups, forms, go, setGo, num, Sprite, sprite, Shiny, anim, chrome, hide, norm }) {
    const [q, setQ] = useState("");
    const [f, setF] = useState("all");
    const dq = q.trim() ? norm(q.trim()) : "";
    const got = (x) => !!go[x.k];
    const total = groups.reduce((n, g) => n + g.list.length, 0);
    const owned = groups.reduce((n, g) => n + g.list.filter(got).length, 0);
    const pct = total ? ((owned / total) * 100).toFixed(1) : 0;
    const marcas = (m) => Object.values(go).filter((e) => e[m]).length;
    const show = (x) => {
      if (dq) {
        const n = Number(dq);
        if (!(norm(x.k).includes(dq) || (n && num[x.b] === n))) return false;
      }
      const e = go[x.k];
      return f === "all" || (f === "miss" ? !e : f === "got" ? !!e : !!(e && e.shiny));
    };
    const set = (k, fn) =>
      setGo((g) => {
        const e = fn(g[k]),
          r = { ...g };
        if (e) r[k] = e;
        else delete r[k];
        return r;
      });
    /* Tocar la fila: capturado / no capturado. Si ya tiene marcas, se pide confirmar antes de quitarlo */
    const toggle = (x, ev) => {
      const e = go[x.k];
      if (!e) {
        anim(ev.currentTarget.querySelector(".sp"));
        return set(x.k, () => ({ caught: true }));
      }
      if (
        MARCAS.some(([m]) => e[m]) &&
        !window.confirm("¿Quitar " + x.k + " de tu Pokémon GO? Se borrarán también sus marcas.")
      )
        return;
      set(x.k, () => null);
    };
    const mark = (x, m) =>
      set(x.k, (e) => {
        const n = { caught: true, ...(e || {}) };
        if (n[m]) delete n[m];
        else n[m] = true;
        return n;
      });
    const row = (x) => {
      const e = go[x.k];
      return html`<div class="row" key=${x.k} onClick=${(ev) => toggle(x, ev)}>
        <${Sprite}
          key=${x.s + (e && e.shiny ? "-s" : "")}
          name=${x.k}
          src=${sprite(x, e)}
        />
        <div class="nm">
          <b class=${e ? "" : "mu"}
            ><span class="num">#${String(num[x.b]).padStart(4, "0")}</span>${x.k}</b
          >
          ${e
            ? html`<div class="gom" onClick=${(ev) => ev.stopPropagation()}>
                ${MARCAS.map(
                  ([m, lab, nom]) =>
                    html`<button
                      key=${m}
                      class=${e[m] ? "on" : ""}
                      title=${nom}
                      aria-pressed=${!!e[m]}
                      onClick=${() => mark(x, m)}
                    >
                      ${lab || html`<${Shiny} /> Shiny`}
                    </button>`,
                )}
              </div>`
            : null}
        </div>
        <span class=${"ck" + (e ? " on" : "")}>${e ? "✓" : ""}</span>
      </div>`;
    };
    const lista = groups
      .map((g) => ({ ...g, vis: g.list.filter(show) }))
      .filter((g) => g.vis.length);
    const fvis = forms.filter(show);
    return html`<div>
      <header class=${hide ? "hide" : ""}>
        ${chrome}
        <div class="top">
          <span>Pokémon GO</span
          ><span>${owned} / ${total} · ${pct} %</span>
        </div>
        <div class="bar"><i style=${{ width: pct + "%" }}></i></div>
        <input
          style=${{ marginTop: 8 }}
          type="search"
          placeholder="Buscar Pokémon o número…"
          value=${q}
          onInput=${(e) => setQ(e.target.value)}
          autocomplete="off"
          autocorrect="off"
          autocapitalize="none"
        />
        <div class="chips">
          ${FILTROS.map(
            ([k, t]) =>
              html`<button
                key=${k}
                class=${f === k ? "on" : ""}
                onClick=${() => setF(k)}
              >
                ${t}
              </button>`,
          )}
        </div>
      </header>
      <p class="hint pg">
        Aquí registras lo que capturas en Pokémon GO. Va aparte: no se suma a tu Living Dex ni a tus
        juegos.
      </p>
      <p class="hint pg">
        ${MARCAS.map(([m, , nom]) => nom + " " + marcas(m)).join(" · ")}
      </p>
      ${lista.length || fvis.length
        ? html`${lista.map(
              ({ name, list, vis }) =>
                html`<div key=${name}>
                  <h2>
                    <span>${name}</span><span>${list.filter(got).length}/${list.length}</span>
                  </h2>
                  <div class="list">${vis.map(row)}</div>
                </div>`,
            )}${fvis.length
              ? html`<div key="formas">
                  <h2>
                    <span>Formas regionales</span
                    ><span>${forms.filter(got).length}/${forms.length}</span>
                  </h2>
                  <p class="hint pg">No cuentan en el total.</p>
                  <div class="list">${fvis.map(row)}</div>
                </div>`
              : null}`
        : html`<div class="empty">Sin resultados.</div>`}
    </div>`;
  }

  window.UI = Object.assign(window.UI || {}, { GoDex });
})();
