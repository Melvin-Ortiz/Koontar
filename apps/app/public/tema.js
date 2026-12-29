// Pinta el fondo del tema elegido antes de que cargue la app, para que no haya un destello
// blanco en oscuro. Los colores salen de packages/tokens (lo comprueba apps/app/src/ui/tema.test.ts).
(function () {
  var claro = '#ECF0F7';
  var oscuro = '#0F1626';
  var tema = 'sistema';
  try {
    tema = JSON.parse(localStorage.getItem('koontar.preferencias.v1') || '{}').tema || tema;
  } catch (e) {
    // Sin almacenamiento: vale lo que diga el equipo.
  }
  var noche =
    tema === 'oscuro' || (tema !== 'claro' && matchMedia('(prefers-color-scheme: dark)').matches);
  var fondo = noche ? oscuro : claro;
  document.documentElement.style.backgroundColor = fondo;
  document.documentElement.style.colorScheme = noche ? 'dark' : 'light';
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', fondo);
})();
