/* Dexter · ItemDex: objetos que has conseguido
   Cargar ANTES de app.js (que la usa con window.UI.ItemDex). Los objetos están en datos/objetos.js.
   Se guarda como { "<nombre PokéAPI>": { own: true } } y solo existe la entrada de lo que tienes. */
(function () {
  const { useState } = React;
  const html = htm.bind(React.createElement);
  const IMG =
    "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/";
  const FILTROS = [
    ["all", "Todos"],
    ["miss", "Faltan"],
    ["got", "Los tengo"],
  ];

  /* Imagen del objeto; si no se encuentra, se muestra su inicial */
  function ItemSprite({ slug, name }) {
    const [bad, setBad] = useState(false);
    return bad
      ? html`<div class="sp it ph">${name[0]}</div>`
      : html`<img
          class="sp it"
          loading="lazy"
          alt=""
          src=${IMG + slug + ".png"}
          onError=${() => setBad(true)}
        />`;
  }

  function ItemDex({ cats, items, setItems, chrome, hide, norm, anim }) {
    const [q, setQ] = useState("");
    const [f, setF] = useState("all");
    const dq = q.trim() ? norm(q.trim()) : "";
    const own = (s) => !!items[s];
    const total = cats.reduce((n, c) => n + c.l.length, 0);
    const owned = cats.reduce((n, c) => n + c.l.filter(([s]) => own(s)).length, 0);
    const pct = total ? ((owned / total) * 100).toFixed(1) : 0;
    const show = ([s, n]) =>
      (!dq || norm(n).includes(dq)) &&
      (f === "all" || (f === "got" ? own(s) : !own(s)));
    const toggle = (s, ev) => {
      if (!own(s)) anim(ev.currentTarget.querySelector(".sp"));
      setItems((g) => {
        const r = { ...g };
        if (r[s]) delete r[s];
        else r[s] = { own: true };
        return r;
      });
    };
    const groups = cats
      .map((c) => ({ c, list: c.l.filter(show) }))
      .filter((g) => g.list.length);
    return html`<div>
      <header class=${hide ? "hide" : ""}>
        ${chrome}
        <div class="top">
          <span>ItemDex</span
          ><span>${owned} / ${total} · ${pct} %</span>
        </div>
        <div class="bar"><i style=${{ width: pct + "%" }}></i></div>
        <input
          style=${{ marginTop: 8 }}
          type="search"
          placeholder="Buscar objeto…"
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
      ${groups.length
        ? groups.map(
            ({ c, list }) =>
              html`<div key=${c.c}>
                <h2>
                  <span>${c.c}</span
                  ><span>${c.l.filter(([s]) => own(s)).length}/${c.l.length}</span>
                </h2>
                <div class="list">
                  ${list.map(
                    ([s, n]) =>
                      html`<div
                        class="row"
                        key=${s}
                        onClick=${(ev) => toggle(s, ev)}
                      >
                        <${ItemSprite} slug=${s} name=${n} />
                        <div class="nm">
                          <b class=${own(s) ? "" : "mu"}>${n}</b>
                        </div>
                        <span class=${"ck" + (own(s) ? " on" : "")}
                          >${own(s) ? "✓" : ""}</span
                        >
                      </div>`,
                  )}
                </div>
              </div>`,
          )
        : html`<div class="empty">Sin resultados.</div>`}
    </div>`;
  }

  window.UI = Object.assign(window.UI || {}, { ItemDex });
})();
