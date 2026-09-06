-- El push nunca habría salido, aunque el usuario diera permiso.
--
-- ── Lo que estaba pasando ────────────────────────────────────────────────
--
-- `alertas.canal.push` tenía `valor_default = false`, así que
-- `fn_sembrar_reglas_alerta` creaba TODAS las reglas con `canal = {in_app}`.
-- Medido en producción antes de esta migración: **22 reglas, 2 espacios, todas
-- `{in_app}` y ninguna con push**.
--
-- Y el despachador es literal:
--
--     if (canales.includes("push")) { ...buscar dispositivos y enviar... }
--
-- O sea: un usuario podía instalar la PWA, pulsar el interruptor de
-- notificaciones, conceder el permiso del navegador, registrar su dispositivo
-- correctamente… y no recibir nada nunca. Para arreglarlo tenía que entrar en
-- `/configuracion/alertas` y encender "Notificación al teléfono" **regla por
-- regla, once veces**. Nadie va a hacer eso, y nada se lo decía.
--
-- Es el mismo patrón de siempre con otro traje: cada pieza por separado
-- reportaba éxito —el permiso concedido, la suscripción guardada, el despacho
-- devolviendo 200— y el conjunto no hacía nada.
--
-- ── Por qué activarlo por defecto es seguro ──────────────────────────────
--
-- Porque **el canal no es la puerta del consentimiento**. La puerta es el
-- permiso del navegador, y esa no se puede abrir desde aquí: `requestPermission`
-- exige un gesto del usuario y ningún API la concede por código. Eso no cambia
-- ni debe cambiar.
--
-- Lo que hace este parámetro es decidir qué pasa DESPUÉS de que el usuario diga
-- que sí. Con `push` en el canal y sin dispositivos suscritos, el despachador
-- consulta `suscripciones_push`, no encuentra ninguna y el bucle no se ejecuta:
-- ni error, ni envío, ni efecto. Para quien nunca conceda el permiso esto es
-- exactamente igual que antes. Para quien lo conceda, funciona sin configurar
-- nada — que es lo que cualquiera espera al pulsar "activar notificaciones".
--
-- ── Por qué el correo NO se activa igual ─────────────────────────────────
--
-- Porque todavía no hay por dónde enviarlo: falta el dominio remitente. Y
-- `alertas_generadas.canal` es HISTÓRICO —se copia de la regla al generar el
-- aviso y no se recalcula—, así que encender `correo` ahora dejaría miles de
-- filas afirmando que debieron salir por un canal que no existía. Se activará
-- cuando Resend esté configurado, no antes.

update parametros_catalogo
   set valor_default = 'true'::jsonb
 where clave = 'alertas.canal.push';

comment on table parametros_catalogo is
  'Catálogo global de parámetros configurables. `alertas.canal.push` nace en true desde 20260906180000: el canal no es la puerta del consentimiento, lo es el permiso del navegador.';

-- ── Relleno de las reglas que ya existen ─────────────────────────────────
--
-- Se añade `push` a las reglas activas que no lo tengan. Esto NO pisa una
-- decisión del usuario: hasta hoy `push` no era ni ofrecible —la pantalla de
-- reglas es de ayer y el canal nacía apagado—, así que un `{in_app}` a secas es
-- el valor sembrado, no algo que nadie eligiera.
--
-- A partir de ahora sí es una decisión: quien apague push en una regla desde
-- `/configuracion/alertas` se queda apagado, porque este relleno es de una sola
-- vez y no hay ningún trabajo que lo repita.
update reglas_alerta
   set canal = array_append(canal, 'push')
 where estado = 'activo'
   and not (canal @> array['push']);

do $$
declare
  v_con_push integer;
  v_total integer;
begin
  select count(*) filter (where canal @> array['push']), count(*)
    into v_con_push, v_total
    from reglas_alerta where estado = 'activo';
  raise notice 'Reglas con canal push: % de %', v_con_push, v_total;
end $$;
