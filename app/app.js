// Enlace de paso para los anuncios de Rutinas: athena-s.net/app/?utm_source=meta&utm_content=<vídeo>
// Un solo enlace para todos los anuncios. Apunta en PostHog de dónde viene el clic
// (evento web_app, con los UTM) y manda al momento a la tienda de ese móvil:
// App Store en iPhone y iPad, Google Play en Android y, en el ordenador, la página de
// Rutinas (con los mismos UTM). Con location.replace, «atrás» no vuelve aquí.
//
// Aquí no se carga posthog-js (tardaría en saltar a la tienda): un solo evento por la
// API, con la misma clave que web.js (si cambia allí, cambiarla aquí) y, como allí, un
// visitante anónimo nuevo en cada visita, sin perfil y sin guardar nada en el navegador.
// En local no se manda nada salvo con ?prueba.

const POSTHOG = {
  host: "https://e.athena-s.net", // el proxy de PostHog, como web.js
  clave: "phc_x3E34hAhXrRQwdxhRRgyLstk4AHzLnYSDcjSgZsJet3v", // la pública de Rutinas
};
const PUBLICADA = /(^|\.)athena-s\.net$/.test(location.hostname);
const parametros = new URLSearchParams(location.search);
const PRUEBA = parametros.has("prueba");

// Las campañas, también en las tiendas:
// - App Store Connect cuenta descargas por campaña con `ct`, pero sólo junto al
//   «provider token» de la cuenta (`pt`): App Store Connect → Analytics → Fuentes →
//   Enlaces de campaña. Mientras esté vacío, el enlace va sin campaña.
// - Google Play las lee de `referrer` con los UTM (Play Console → Adquisición).
const APPLE_PT = "";
const APP_STORE = "https://apps.apple.com/app/id6762484338";
const GOOGLE_PLAY = "https://play.google.com/store/apps/details?id=com.rezi.rutinas";

const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const utm = Object.fromEntries(UTM.filter((k) => parametros.get(k)).map((k) => [k, parametros.get(k)]));

function sistema() {
  const ua = navigator.userAgent;
  // El iPad con iPadOS se presenta como un Mac, pero con pantalla táctil
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "otro";
}

function destino(so) {
  if (so === "ios") {
    const url = new URL(APP_STORE);
    if (APPLE_PT) {
      url.searchParams.set("pt", APPLE_PT);
      url.searchParams.set("ct", [utm.utm_source, utm.utm_content || utm.utm_campaign].filter(Boolean).join("-").slice(0, 40) || "web");
      url.searchParams.set("mt", "8");
    }
    return { tienda: "app_store", url: url.href };
  }
  if (so === "android") {
    const url = new URL(GOOGLE_PLAY);
    if (Object.keys(utm).length) url.searchParams.set("referrer", new URLSearchParams(utm).toString());
    return { tienda: "google_play", url: url.href };
  }
  // En el ordenador no hay tienda a la que mandar: a la página de Rutinas, con los UTM
  return { tienda: "web", url: new URL("../rutinas/" + location.search, location.href).href };
}

function enviar(propiedades) {
  if (!PUBLICADA && !PRUEBA) return Promise.resolve();
  const cuerpo = {
    api_key: POSTHOG.clave,
    event: "web_app",
    distinct_id: crypto.randomUUID?.() ?? `anon-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    properties: {
      $process_person_profile: false,
      $current_url: location.href,
      $referrer: document.referrer || "$direct",
      $screen_width: screen.width,
      idioma: navigator.language,
      web: "athena-s.net",
      app: "rutinas",
      ...(PRUEBA ? { prueba: true } : {}),
      ...utm,
      ...propiedades,
    },
  };
  try {
    return fetch(`${POSTHOG.host}/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
      keepalive: true, // sigue aunque la página se vaya
    }).catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

const so = sistema();
const { tienda, url } = destino(so);
// Se espera al envío como mucho 400 ms (keepalive no está en todos los navegadores
// integrados de Instagram y Facebook) y se va a la tienda.
const espera = new Promise((listo) => setTimeout(listo, 400));
Promise.race([enviar({ sistema: so, tienda }), espera]).then(() => location.replace(url));
