// Pinta el fondo del tema elegido antes de que cargue la app, para que no haya un destello
// blanco en oscuro. Los colores salen de packages/tokens (lo comprueba apps/app/src/ui/tema.test.ts).
(function () {
  var claro = '#ECF0F7';
  var oscuro = '#1A2236';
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
  document.documentElement.style.setProperty('--fondo', fondo);
  document.documentElement.style.colorScheme = noche ? 'dark' : 'light';
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', fondo);

  // En las pantallas más angostas (un plegable cerrado, un iPhone pequeño) los nombres no caben:
  // la página se dibuja un poco más ancha y el teléfono la achica entera.
  var MINIMO = 344;
  var vista = document.querySelector('meta[name="viewport"]');
  var original = vista && vista.getAttribute('content');
  function ajustar() {
    var giro = screen.orientation && screen.orientation.type;
    var acostado = giro ? giro.indexOf('landscape') === 0 : Math.abs(window.orientation) === 90;
    var lados = [screen.width, screen.height];
    var ancho = Math[acostado ? 'max' : 'min'].apply(null, lados);
    var estrecho = ancho < MINIMO;
    var nuevo = estrecho
      ? original.replace('width=device-width, initial-scale=1', 'width=' + MINIMO)
      : original;
    if (vista.getAttribute('content') !== nuevo) vista.setAttribute('content', nuevo);
  }
  if (vista) {
    ajustar();
    window.addEventListener('orientationchange', ajustar);
  }

  // Lo que muestra el iPhone mientras abre la app instalada, a la medida exacta de su pantalla.
  if (/iPhone/.test(navigator.userAgent)) {
    var medida = Math.min(screen.width, screen.height) * devicePixelRatio;
    medida += 'x' + Math.max(screen.width, screen.height) * devicePixelRatio;
    ['claro', 'oscuro'].forEach(function (cual) {
      var enlace = document.createElement('link');
      enlace.rel = 'apple-touch-startup-image';
      enlace.media = '(prefers-color-scheme: ' + (cual === 'claro' ? 'light' : 'dark') + ')';
      enlace.href = '/iconos/arranque/' + medida + '-' + cual + '.png';
      document.head.appendChild(enlace);
    });
  }

  // Chrome ofrece instalar antes de que cargue la app: se guarda para el botón de Instalar.
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.koontarInstalar = e;
    window.dispatchEvent(new Event('koontar-instalar'));
  });
})();
