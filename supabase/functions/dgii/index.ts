// Función de Supabase. Se publica con: supabase functions deploy dgii
// (con la comprobación de sesión activada: solo la llama alguien que entró a la app).
// No usa la base, no lleva secretos y no guarda ni escribe en los registros lo que consulta.
import { atender } from './logica.ts';

Deno.serve((pedido: Request) => atender(pedido, { pedir: fetch }));
