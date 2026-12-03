// Athenas Studio · athena-s.net
//
// Medición con PostHog (UE), el SDK entero (posthog-js), con dos modos según las cookies.
// Va por e.athena-s.net, el proxy de PostHog (Cloudflare; 3/12): eu.i.posthog.com lo tapan
// los bloqueadores de anuncios. Sirve también array.js. La ubicación sale igual que directo.
//
// - Sin decidir o rechazadas: persistence "memory", nada guardado en el navegador. Cada
//   página abierta es un visitante anónimo nuevo (no se le sigue de una página a otra).
// - Aceptadas (aviso de abajo): persistence "localStorage+cookie": PostHog reconoce al
//   visitante entre páginas y visitas, y graba la sesión (session replay). Para que grabe,
//   el proyecto tiene que tener las grabaciones encendidas (Settings → Session replay).
//
// Lo que recoge solo: páginas vistas ($pageview), clics ($autocapture), hasta dónde se
// baja y cuánto tiempo se está ($pageleave), mapas de calor, clics que no hacen nada y
// clics repetidos con rabia, rendimiento (web vitals), errores de JS, de dónde se viene
// (referrer y UTM), dispositivo, navegador, idioma y país y ciudad aproximados.
// Lo que se manda a mano, más abajo: web_tienda, web_voto, web_seccion, web_videos,
// web_video_toque y web_cookies. Todos llevan `consentimiento` (si, no o sin_decidir).
//
// En local no se manda nada salvo con ?prueba en la dirección (y entonces lleva prueba: true).

const POSTHOG = {
  host: "https://e.athena-s.net", // el proxy; sin él, https://eu.i.posthog.com
  clave: "phc_x3E34hAhXrRQwdxhRRgyLstk4AHzLnYSDcjSgZsJet3v", // la pública del proyecto de Rutinas
};
const PUBLICADA = /(^|\.)athena-s\.net$/.test(location.hostname);
const PRUEBA = new URLSearchParams(location.search).has("prueba");
const CLAVE_VOTO = "athenas.voto";
const CLAVE_COOKIES = "athenas.cookies"; // "si" o "no": la decisión, que no es una cookie de seguimiento

function leerCookies() {
  try { return localStorage.getItem(CLAVE_COOKIES); } catch { return null; }
}
let cookies = leerCookies(); // "si", "no" o null (sin decidir)

// Hasta que carga posthog-js, los eventos esperan en la cola
const cola = [];
let posthogListo = false;

function enviar(evento, propiedades = {}, opciones) {
  if (!PUBLICADA && !PRUEBA) return;
  if (posthogListo) window.posthog.capture(evento, propiedades, opciones);
  else cola.push([evento, propiedades, opciones]);
}

if (PUBLICADA || PRUEBA) {
  const script = document.createElement("script");
  script.src = `${POSTHOG.host}/static/array.js`;
  script.async = true;
  script.crossOrigin = "anonymous";
  script.addEventListener("load", () => {
    window.posthog.init(POSTHOG.clave, {
      api_host: POSTHOG.host,
      ui_host: "https://eu.posthog.com", // con proxy, los enlaces a PostHog (barra de herramientas) van aquí
      defaults: "2026-08-30",
      persistence: cookies === "si" ? "localStorage+cookie" : "memory",
      person_profiles: "never",          // nunca se identifica a nadie: sin perfiles de persona
      autocapture: true,
      capture_pageview: true,
      capture_pageleave: true,
      capture_heatmaps: true,
      capture_dead_clicks: true,
      rageclick: true,
      capture_performance: { web_vitals: true, network_timing: false },
      capture_exceptions: true,
      disable_session_recording: true,   // sólo con cookies aceptadas: startSessionRecording()
      session_recording: { maskAllInputs: true },
      disable_surveys: true,
      advanced_disable_feature_flags: true, // la web no usa feature flags (sin tocar la configuración remota, que trae las grabaciones)
      loaded: (ph) => {
        registrar(ph);
        if (cookies === "si") ph.startSessionRecording();
        posthogListo = true;
        cola.splice(0).forEach(([evento, propiedades, opciones]) => ph.capture(evento, propiedades, opciones));
      },
    });
  });
  document.head.append(script);
}

function registrar(ph) {
  ph.register({ web: "athena-s.net", consentimiento: cookies ?? "sin_decidir", ...(PRUEBA ? { prueba: true } : {}) });
}

// ── Cookies ─────────────────────────────────────────────
// Aviso pequeño abajo, sin bloquear la página. «Rechazar» y «Aceptar», iguales (lo pide
// la AEPD). Sale si no se ha decidido, y otra vez con «Cookies» del pie para cambiar.
function decidirCookies(decision) {
  cookies = decision;
  try { localStorage.setItem(CLAVE_COOKIES, decision); } catch {}
  const ph = posthogListo ? window.posthog : null;
  if (ph && decision === "si") {
    ph.set_config({ persistence: "localStorage+cookie" }); // el mismo visitante sigue, ahora guardado
    registrar(ph);
    ph.startSessionRecording();
  } else if (ph) {
    ph.stopSessionRecording();
    ph.set_config({ persistence: "memory" });
    ph.reset();            // otro visitante anónimo: lo de antes no se enlaza con lo de después
    borrarRastroPostHog();
    registrar(ph);
  } else if (decision === "no") {
    borrarRastroPostHog();
  }
  enviar("web_cookies", { decision: decision === "si" ? "acepta" : "rechaza" });
}

/** Lo que PostHog guardó con las cookies aceptadas: su cookie y sus claves de localStorage. */
function borrarRastroPostHog() {
  const dominio = location.hostname.replace(/^www\./, "");
  document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter((n) => n.startsWith("ph_")).forEach((n) => {
    for (const d of ["", `; domain=${location.hostname}`, `; domain=.${dominio}`]) document.cookie = `${n}=; Max-Age=0; path=/${d}`;
  });
  for (const almacen of [localStorage, sessionStorage]) {
    try { Object.keys(almacen).filter((k) => k.startsWith("ph_") || k.startsWith("__ph")).forEach((k) => almacen.removeItem(k)); } catch {}
  }
}

function avisoCookies() {
  if (document.querySelector(".aviso-cookies")) return;
  const aviso = document.createElement("section");
  aviso.className = "aviso-cookies";
  aviso.setAttribute("aria-label", "Cookies");
  aviso.innerHTML = `
    <p>¿Aceptas cookies de PostHog para reconocer tus visitas y grabar cómo navegas?
      <a href="/legal/#cookies">Más información</a></p>
    <div class="aviso-cookies-botones">
      <button type="button" data-cookies="no">Rechazar</button>
      <button type="button" data-cookies="si">Aceptar</button>
    </div>`;
  aviso.addEventListener("click", (e) => {
    const boton = e.target.closest("[data-cookies]");
    if (!boton) return;
    decidirCookies(boton.dataset.cookies);
    aviso.remove();
  });
  document.body.prepend(aviso); // el primero del orden del teclado y del lector de pantalla
}
if (cookies === null) avisoCookies();
document.querySelectorAll("[data-abrir-cookies]").forEach((b) => b.addEventListener("click", avisoCookies));

function leerVoto() {
  try { return localStorage.getItem(CLAVE_VOTO); } catch { return null; }
}
function guardarVoto(juego) {
  try { localStorage.setItem(CLAVE_VOTO, juego); } catch {}
}

// ── Tiendas ─────────────────────────────────────────────
// Con la página y la sección del botón: portada, arriba de /rutinas/ o al final
document.querySelectorAll("[data-tienda]").forEach((enlace) => {
  enlace.addEventListener("click", () => enviar("web_tienda", {
    tienda: enlace.dataset.tienda,
    app: "rutinas",
    seccion: enlace.closest("[data-seccion]")?.dataset.seccion ?? null,
  }, { transport: "sendBeacon" })); // la tienda se abre aparte, pero por si el móvil cambia de app
});

// ── Secciones vistas ────────────────────────────────────
// Una vez por página, cuando se ve al menos el 40 % (o media pantalla) de cada
// [data-seccion]: la portada, Rutinas, Juegos, las redes y cada paso de /rutinas/.
// Sirve para ver hasta dónde llega la gente y qué pasos de la app ve.
if ("IntersectionObserver" in window) {
  const vistas = new Set();
  const observadorVistas = new IntersectionObserver((entradas) => {
    entradas.forEach(({ target, isIntersecting, intersectionRatio, intersectionRect, rootBounds }) => {
      const nombre = target.dataset.seccion;
      const bastante = intersectionRatio >= 0.4 || intersectionRect.height >= (rootBounds?.height ?? innerHeight) * 0.5;
      if (!isIntersecting || !bastante || vistas.has(nombre)) return;
      vistas.add(nombre);
      enviar("web_seccion", { seccion: nombre });
    });
  }, { threshold: [0.1, 0.25, 0.4, 0.6] });
  document.querySelectorAll("[data-seccion]").forEach((el) => observadorVistas.observe(el));
}

// ── Votación ────────────────────────────────────────────
const seccion = document.querySelector(".juegos");
const gracias = document.querySelector(".juegos-gracias");
const juegos = [...document.querySelectorAll(".juego")];

function marcarVoto(juego) {
  seccion.dataset.votado = juego;
  juegos.forEach((li) => {
    const elegido = li.dataset.juego === juego;
    li.classList.toggle("elegido", elegido);
    const boton = li.querySelector(".votar");
    boton.disabled = true;
    boton.textContent = elegido ? "Tu voto" : "Votar";
  });
  gracias.textContent = "Gracias por votar.";
}

const votoPrevio = leerVoto();
if (votoPrevio && juegos.some((li) => li.dataset.juego === votoPrevio)) marcarVoto(votoPrevio);

juegos.forEach((li) => {
  li.querySelector(".votar").addEventListener("click", () => {
    if (seccion.dataset.votado) return;
    const juego = li.dataset.juego;
    enviar("web_voto", { juego, segundos_vistos: Math.round(visto[juego] ?? 0) });
    guardarVoto(juego);
    marcarVoto(juego);
    li.classList.add("recien"); // sólo para la animación del botón
  });
});

// ── Cabecera: al bajar, la píldora flotante ─────────────
// Cuando la franja de arriba de la portada (.centinela) sale de la pantalla.
const cabecera = document.querySelector(".cabecera");
const centinela = document.querySelector(".centinela");
if (cabecera && centinela && "IntersectionObserver" in window) { // sólo en la portada
  new IntersectionObserver(([{ isIntersecting }]) => {
    cabecera.toggleAttribute("data-flotante", !isIntersecting);
  }).observe(centinela);
}

// ── Menú: resalta la sección en la que estás ────────────
// Chrome 140+ lo hace solo con scroll-target-group y :target-current (CSS); aquí
// sólo se copia a aria-current para los lectores de pantalla. En el resto, la
// clase .target-current la pone el observador. Nunca las dos cosas a la vez: si
// la clase se quedara puesta mientras :target-current avanza, se encenderían dos.
const enlacesMenu = [...document.querySelectorAll(".cabecera-barra a")]; // el busto es «Inicio»
function marcarSeccion(actual, { conClase }) {
  enlacesMenu.forEach((enlace) => {
    const es = enlace === actual;
    if (conClase) enlace.classList.toggle("target-current", es);
    if (es) enlace.setAttribute("aria-current", "true");
    else enlace.removeAttribute("aria-current");
  });
}
if (CSS.supports("scroll-target-group: auto")) {
  const sincronizar = () => marcarSeccion(document.querySelector(".cabecera-barra a:target-current"), { conClase: false });
  sincronizar();
  document.addEventListener("scrollend", sincronizar);
} else if ("IntersectionObserver" in window) {
  // La sección que cruza la línea del medio de la pantalla; en la portada, ninguna.
  const enMedio = new Set();
  const observadorSecciones = new IntersectionObserver((entradas) => {
    entradas.forEach(({ target, isIntersecting }) => (isIntersecting ? enMedio.add(target.id) : enMedio.delete(target.id)));
    marcarSeccion(enlacesMenu.find((enlace) => enMedio.has(enlace.hash.slice(1))) ?? null, { conClase: true });
  }, { rootMargin: "-50% 0px -50% 0px" });
  enlacesMenu.forEach((enlace) => {
    const seccion = document.querySelector(enlace.hash);
    if (seccion) observadorSecciones.observe(seccion);
  });
}

// ── Vídeos: se reproducen sólo mientras se ven ──────────
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;
const videos = [...document.querySelectorAll(".juego video")];

// Segundos de cada juego que se han visto de verdad (reproduciéndose). Al salir de la
// página van en un solo evento, web_videos, y el del juego votado también en web_voto:
// así se ve qué vídeo engancha y si se vota lo que más se mira.
const visto = {};
let videosEnviados = false;
videos.forEach((video) => {
  const juego = video.closest(".juego").dataset.juego;
  let ultimo = null;
  video.addEventListener("timeupdate", () => {
    const ahora = video.currentTime;
    if (ultimo !== null && ahora > ultimo && ahora - ultimo < 1.5) visto[juego] = (visto[juego] ?? 0) + (ahora - ultimo);
    ultimo = ahora; // al volver a empezar (loop) o al saltar, no se suma el salto
  });
  video.addEventListener("pause", () => { ultimo = null; });

  // Tocar el vídeo lo pausa o lo reanuda (con movimiento reducido, es la única forma de verlo).
  video.addEventListener("click", () => {
    const accion = video.paused ? "reanuda" : "pausa";
    if (video.paused) video.play().catch(() => {});
    else video.pause();
    enviar("web_video_toque", { juego, accion });
  });
});
function enviarVideos() {
  if (videosEnviados || !videos.length) return;
  const segundos = Object.fromEntries(Object.entries(visto).map(([juego, s]) => [juego, Math.round(s)]));
  if (!Object.values(segundos).some((s) => s > 0)) return;
  videosEnviados = true;
  enviar("web_videos", { ...Object.fromEntries(Object.entries(segundos).map(([j, s]) => [`segundos_${j}`, s])) }, { transport: "sendBeacon" });
}
addEventListener("pagehide", enviarVideos);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") enviarVideos(); });

if (!sinMovimiento && "IntersectionObserver" in window) {
  const observador = new IntersectionObserver(
    (entradas) => entradas.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) target.play().catch(() => {});
      else target.pause();
    }),
    { threshold: 0.4 },
  );
  videos.forEach((video) => observador.observe(video));
}
