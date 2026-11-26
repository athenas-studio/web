// Página de Rutinas: se cierra como un modal, con la X de arriba, con «Volver a Athenas
// Studio» de abajo (los dos llevan data-cerrar) o con Escape.
// Si se llegó desde la portada, vuelve atrás en el historial (al mismo sitio de la
// portada, y con la transición al revés); si no, va a la portada, a la sección de Rutinas.

const cerrar = document.querySelector(".cerrar");

function vieneDeLaPortada() {
  try {
    const origen = new URL(document.referrer);
    return origen.origin === location.origin && !origen.pathname.includes("/rutinas") && history.length > 1;
  } catch {
    return false;
  }
}

function volver(evento) {
  if (vieneDeLaPortada()) {
    evento?.preventDefault();
    history.back();
  } else if (!evento) {
    location.href = cerrar.href;
  }
}

document.querySelectorAll("[data-cerrar]").forEach((enlace) => enlace.addEventListener("click", volver));
document.addEventListener("keydown", (evento) => {
  if (evento.key === "Escape" && !evento.defaultPrevented) volver();
});
