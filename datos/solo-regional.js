/* Dexter · especies que en ciertos juegos solo existen en su forma regional
   Cargar ANTES de app.js (cualquier lugar después de datos/regiones.js).
   Cada línea: [especie, región de la forma, [juegos donde NO se puede conseguir la forma original]].
   Índices de juego: 14 Sol/Luna · 15 Ultrasol/Ultraluna · 17 Espada/Escudo · 19 Leyendas: Arceus.
   Efecto: en esos juegos la especie base no se puede marcar (no la tienes, solo tienes la forma regional)
   y en la Pokédex de ese juego su casilla la ocupa la forma regional. Así Zigzagoon, Linoone o Corsola no
   quedan como completos en la Living Dex por haber capturado solo los de Galar.
   Para sumar o quitar una especie basta editar esta lista. */
(function (D) {
  const SOL = [14, 15],
    SOL_LUNA = [14],
    SWSH = [17],
    LA = [19];
  D.SOLO_REG = [
    /* Alola: en Sol/Luna todos son de Alola; en Ultrasol/Ultraluna también, salvo Raichu, Exeggutor y
       Marowak (en el Ultraespacio sí evolucionan a su forma original) */
    ...["Rattata", "Raticate", "Sandshrew", "Sandslash", "Vulpix", "Ninetales", "Diglett", "Dugtrio",
      "Meowth", "Persian", "Geodude", "Graveler", "Golem", "Grimer", "Muk"].map((n) => [n, "Alola", SOL]),
    ...["Raichu", "Exeggutor", "Marowak"].map((n) => [n, "Alola", SOL_LUNA]),
    /* Galar: en Espada/Escudo solo se consiguen en su forma de Galar */
    ...["Zigzagoon", "Linoone", "Corsola", "Ponyta", "Rapidash", "Farfetch’d", "Weezing"].map((n) => [
      n,
      "Galar",
      SWSH,
    ]),
    /* Hisui: en Leyendas: Arceus todos son de Hisui */
    ...["Growlithe", "Arcanine", "Voltorb", "Electrode", "Typhlosion", "Qwilfish", "Sneasel", "Samurott",
      "Lilligant", "Zorua", "Zoroark", "Braviary", "Sliggoo", "Goodra", "Avalugg", "Decidueye"].map((n) => [
      n,
      "Hisui",
      LA,
    ]),
  ];
})(window.DATA);
