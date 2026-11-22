/* Dexter · guardar el progreso en la cuenta de Google (Firebase)
   Si hay sesión iniciada, cada cambio se guarda también en la nube y los cambios hechos
   en otro dispositivo llegan solos.

   Cómo se evita que reaparezca lo que liberaste o desmarcaste:
   - Cada guardado en la nube lleva un número de versión (u).
   - Este dispositivo recuerda en localStorage ("dexter.sync") la versión con la que se
     sincronizó por última vez (base) y si tiene cambios tuyos sin subir (dirty).
   - Al recibir lo que hay en la nube:
       · si no tienes cambios pendientes aquí, la nube manda (así una liberación hecha en otro
         dispositivo se aplica también aquí);
       · si la nube no cambió desde tu última sincronización, manda lo de este dispositivo;
       · solo si cambiaron las dos partes a la vez se comparan Pokémon por Pokémon con la última
         copia sincronizada: lo que solo cambió en un lado se respeta (incluida una liberación)
         y lo que cambió en los dos lados se une sin perder nada;
       · la primera vez que un dispositivo se conecta con cambios propios (sin copia anterior)
         también se une todo. */
(function () {
  firebase.initializeApp({
    apiKey: "AIzaSyBDhItQj-ghTDGf_qfKmiwsO59SQBtHdx8",
    authDomain: "dexter-12fab.firebaseapp.com",
    projectId: "dexter-12fab",
    storageBucket: "dexter-12fab.firebasestorage.app",
    messagingSenderId: "939216433635",
    appId: "1:939216433635:web:fc6c1c98641a85aee170d6",
  });
  const auth = firebase.auth(),
    db = firebase.firestore(),
    gp = new firebase.auth.GoogleAuthProvider();
  const SK = "dexter.sync", // { uid, base, dirty }
    NK = "dexter.sync.copia", // el progreso tal como quedó en la última sincronización
    BK = "dexter.v1.respaldo"; // copia de lo que había en este dispositivo antes de reemplazarlo con la nube
  let user = null,
    cfg = null, // { user, get, apply, merge }
    ready = false, // ya leímos la nube y se puede escribir
    unsub = null,
    timer = null,
    latest = null, // el progreso más reciente conocido
    ver = 0, // sube con cada cambio tuyo
    inflight = null; // versión (u) de la escritura que está en camino

  const ref = () => db.collection("users").doc(user.uid);
  const readSt = () => {
    try {
      return JSON.parse(localStorage.getItem(SK)) || {};
    } catch (e) {
      return {};
    }
  };
  const writeSt = (o) => {
    try {
      localStorage.setItem(SK, JSON.stringify(o));
    } catch (e) {}
  };
  const vacio = (o) => !o || !Object.keys(o).length;
  const guardaCopia = (d) => {
    try {
      localStorage.setItem(NK, JSON.stringify(d));
    } catch (e) {}
  };
  const leeCopia = () => {
    try {
      return JSON.parse(localStorage.getItem(NK)) || undefined;
    } catch (e) {
      return undefined;
    }
  };
  /* Forma comparable de un Pokémon guardado: sin campos vacíos y con los juegos ordenados */
  const canon = (e) =>
    JSON.stringify(
      Object.keys(e)
        .sort()
        .filter((k) => e[k] && !(Array.isArray(e[k]) && !e[k].length))
        .map((k) => [k, Array.isArray(e[k]) ? [...e[k]].sort() : e[k]]),
    );
  /* Une dos versiones que cambiaron a la vez, usando la última copia sincronizada (snap) */
  function merge3(snap, local, remote, merge) {
    const out = {};
    new Set([...Object.keys(snap), ...Object.keys(local), ...Object.keys(remote)]).forEach(
      (k) => {
        const b = snap[k] && canon(snap[k]),
          l = local[k] && canon(local[k]),
          r = remote[k] && canon(remote[k]);
        let v;
        if (l === r) v = local[k] || remote[k];
        else if (l === b) v = remote[k]; /* solo cambió en la nube (incluye liberarlo) */
        else if (r === b) v = local[k]; /* solo cambió aquí */
        else if (local[k] && remote[k])
          v = merge({ [k]: local[k] }, { [k]: remote[k] })[k]; /* cambió en los dos lados */
        else v = local[k] || remote[k]; /* uno lo liberó y el otro lo editó: se queda lo editado */
        if (v) out[k] = v;
      },
    );
    return out;
  }

  /* Decide qué progreso queda. Es una función pura para poder probarla.
     local: progreso de este dispositivo · remote: progreso de la nube (null si no hay)
     ru: versión de la nube (undefined si es un guardado antiguo) · base: versión con la que
     este dispositivo se sincronizó (undefined si nunca) · dirty: hay cambios tuyos sin subir
     snap: progreso de la última sincronización (undefined si no hay) */
  function resolve({ local, remote, ru, base, dirty, merge, snap }) {
    if (remote === null) return { data: local, push: !vacio(local) };
    const conBase = base !== undefined;
    if (conBase && ru === base) return { data: local, push: !!dirty };
    if (!dirty && (conBase || ru !== undefined))
      return { data: remote, push: false, backup: true };
    return {
      data: snap ? merge3(snap, local, remote, merge) : merge(local, remote),
      push: true,
    };
  }

  function push() {
    if (!user || !ready || latest == null) return;
    clearTimeout(timer);
    const v = ver,
      uid = user.uid,
      d = latest,
      st = readSt(),
      u = Math.max(Date.now(), (st.uid === uid && st.base ? st.base : 0) + 1);
    inflight = u;
    ref()
      .set({
        d: JSON.stringify(d),
        u,
        t: firebase.firestore.FieldValue.serverTimestamp(),
      })
      .then(() => {
        /* Si cambiaste algo mientras se guardaba, sigue pendiente */
        if (user && user.uid === uid) {
          writeSt({ uid, base: u, dirty: ver !== v });
          guardaCopia(d);
        }
      })
      .catch((e) => {
        if (inflight === u) inflight = null;
        console.warn("Dexter: no se pudo guardar en la nube", e);
      });
  }

  function onSnap(snap) {
    /* Eco de lo que acabas de escribir tú: no hay nada que resolver */
    if (snap.metadata.hasPendingWrites) return;
    let remote = null,
      ru;
    if (snap.exists) {
      try {
        const x = snap.data();
        remote = JSON.parse(x.d);
        ru = x.u;
      } catch (e) {
        console.warn("Dexter: lo guardado en la nube no se pudo leer", e);
        return; /* no tocamos nada para no pisar tu progreso */
      }
    }
    if (ru !== undefined && ru === inflight) return;
    const st = readSt(),
      mio = st.uid === user.uid,
      local = latest != null ? latest : cfg.get();
    const out = resolve({
      local,
      remote,
      ru,
      base: mio ? st.base : undefined,
      dirty: !!st.dirty,
      merge: cfg.merge,
      snap: mio ? leeCopia() : undefined,
    });
    ready = true;
    latest = out.data;
    if (out.backup && !vacio(local) && JSON.stringify(local) !== JSON.stringify(out.data)) {
      try {
        localStorage.setItem(BK, JSON.stringify({ t: Date.now(), d: local }));
      } catch (e) {}
    }
    if (out.data !== local) cfg.apply(out.data);
    if (out.push) push();
    else if (out.backup) {
      writeSt({ uid: user.uid, base: ru, dirty: false });
      guardaCopia(out.data);
    }
    else if (remote === null) writeSt({ uid: user.uid, dirty: false });
  }

  window.Sync = {
    /* Se llama una vez al abrir la app:
       user(usuario) al iniciar o cerrar sesión · get() devuelve el progreso actual
       apply(progreso) aplica en pantalla lo que llega de la nube · merge(a, b) une dos progresos */
    connect(o) {
      cfg = o;
      return auth.onAuthStateChanged((u) => {
        if (unsub) unsub();
        unsub = null;
        user = u;
        ready = false;
        inflight = null;
        clearTimeout(timer);
        cfg.user(u);
        if (!u) return;
        unsub = ref().onSnapshot(onSnap, (e) =>
          console.warn("Dexter: no se pudo leer la nube", e),
        );
      });
    },
    /* Llamar solo cuando el cambio lo hiciste tú (no cuando llega de la nube) */
    save(data) {
      latest = data;
      ver++;
      const st = readSt();
      if (!st.dirty) writeSt({ ...st, dirty: true });
      clearTimeout(timer);
      timer = setTimeout(push, 1200);
    },
    resolve,
    signIn() {
      auth.signInWithPopup(gp).catch((e) => {
        if (/popup|not-supported/.test(e.code)) auth.signInWithRedirect(gp);
        else if (
          e.code !== "auth/cancelled-popup-request" &&
          e.code !== "auth/popup-closed-by-user"
        )
          alert("No se pudo iniciar sesión: " + e.message);
      });
    },
    signOut() {
      auth.signOut();
    },
  };
})();
