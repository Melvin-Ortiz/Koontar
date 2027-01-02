// Las compras de todos los días → la categoría donde van. Gana lo más concreto de la frase:
// «corte de pelo» antes que «pelo», «comida del perro» es del perro.
import { normal } from '../importar/lectura/valores';

type Palabras = {
  categoria: string;
  /** Dicen por sí solas qué se compró. Van antes que el nombre del comercio. */
  claras: string;
  /** Orientan, pero un comercio conocido sabe más: «comida» en Uber Eats es comer fuera. */
  vagas?: string;
  /** De quién es pesa más que qué es: la medicina del perro va en Mascotas. */
  peso?: number;
};

// Separadas por comas, en singular y sin tildes: el plural sale solo. Con «=» va tal cual.
const GASTO: Palabras[] = [
  {
    categoria: 'Colmado y comida',
    claras:
      'colmado, platano, guineo, hielo, botellon, botellon de agua, botella de agua, refresco, jugo, arroz, habichuela, huevo, leche, queso, salami, salchichon, jamon, pan, pan de agua, galleta, yogur, yogurt, mantequilla, azucar, sal, aceite, vinagre, pasta, espagueti, harina, avena, cereal, carne, carne molida, res, cerdo, chuleta, pescado, bacalao, camaron, atun, sardina, yuca, name, batata, yautia, papas, tomate, cebolla, ajo, aji, lechuga, repollo, zanahoria, aguacate, limon, naranja, pina, mango, lechosa, melon, sandia, fruta, vegetal, verdura, vivere, sazonador, chocolate, dulce, chicle, mentas, picadera, malta, funda de hielo, panaderia, carniceria, fruteria, pollo entero, libra de pollo, libra de carne',
    vagas: 'comida, pollo, agua, compra de comida',
  },
  {
    categoria: 'Supermercado',
    claras:
      'supermercado, super, compra del mes, compra de la quincena, compra de la semana, compra de la casa, hipermercado, papel de bano, papel toalla, servilleta',
    vagas: 'mercado',
  },
  {
    categoria: 'Comer fuera',
    claras:
      'restaurante, almuerzo, desayuno, cena, merienda, comedor, plato del dia, bandera, chimi, taco, burrito, nacho, hamburguesa, pizza, hot dog, perro caliente, papas fritas, papita, sandwich, sanduche, empanada, pastelito, quipe, yaniqueque, pica pollo, picapollo, pollo frito, alitas, sushi, mofongo, sancocho, tostada, cafe, capuchino, te frio, batida, smoothie, helado, postre, bizcocho, dona, comida china, chino, comida rapida, delivery, cafeteria, heladeria, pizzeria, propina',
  },
  {
    categoria: 'Salidas',
    claras:
      'cerveza, romo, trago, vino, whisky, bebida, bar, discoteca, teteo, fiesta, cine, entrada, boleta, concierto, teatro, museo, estadio, juego de pelota, karaoke, billar, bolera, parque, piscina, pasadia, paseo, hookah, hooka',
    vagas: 'salida, diversion',
  },
  {
    categoria: 'Combustible',
    claras:
      'gasolina, gasoil, diesel, tanque de gasolina, llene el tanque, lleno el tanque, llenar el tanque, llene tanque, glp, gas del carro, gas para el carro, gas de carro, gas del motor, combustible',
    vagas: 'tanque',
  },
  {
    categoria: 'Transporte',
    claras:
      'motoconcho, concho, guagua, pasaje, taxi, metro, teleferico, carro publico, autobus, parqueo, parqueador, peaje, ticket del metro, tarjeta del metro, paso rapido, transporte',
    vagas: 'motor',
  },
  {
    categoria: 'Vehículo',
    claras:
      'mecanico, taller, goma, goma del carro, gomero, gomera, neumatico, aro, cambio de aceite, aceite del carro, aceite de motor, aceite para el carro, bateria del carro, bateria de carro, pieza del carro, repuesto, freno, banda de freno, bujia, alineacion, balanceo, lavado del carro, lavado de carro, lavado del motor, lavado de motor, lavar el carro, lave el carro, car wash, carwash, desabolladura, pintura del carro, gruero, grua, inspeccion del carro, arreglo del carro, arreglar el carro, mantenimiento del carro, limpiavidrio, casco',
    vagas: 'carro, vehiculo, moto, jeepeta, yipeta',
  },
  {
    categoria: 'Ropa y zapatos',
    claras:
      'ropa, camisa, camiseta, poloche, polo, poloshirt, t-shirt, tshirt, blusa, pantalon, jean, jeans, short, bermuda, falda, vestido, traje, chaqueta, abrigo, sueter, hoodie, saco, chaleco, corbata, correa, cinturon, gorra, sombrero, media, calcetin, panty, panti, boxer, calzoncillo, brasier, sosten, ropa interior, pijama, traje de bano, zapato, zapatilla, tenis, sandalia, chancleta, chancla, bota, tacon, cartera, bolso, reloj, cadena, pulsera, arete, anillo, collar, lentes de sol, gafas de sol, costurera, sastre, modista, lavanderia, tintoreria',
  },
  {
    categoria: 'Cuidado personal',
    claras:
      'barberia, barbero, recorte, recortarme, corte de pelo, pelo, cabello, salon, salon de belleza, peluqueria, lavado de pelo, secado, tinte, keratina, extension, trenza, pelada, manicura, manicure, pedicura, pedicure, las unas, mis unas, unas acrilicas, pintarme las unas, cejas, pestana, depilacion, cera, facial, masaje, spa, maquillaje, pintalabios, labial, base, rimel, crema, perfume, colonia, desodorante, champu, shampoo, acondicionador, gel, pasta de dientes, pasta dental, cepillo de dientes, enjuague bucal, rasuradora, afeitadora, gillette, toalla sanitaria, kotex, tampon, jabon de bano, jabon, protector solar, tatuaje, piercing',
  },
  {
    categoria: 'Salud y farmacia',
    claras:
      'farmacia, pastilla, medicina, medicamento, receta medica, vitamina, jarabe, antibiotico, acetaminofen, ibuprofeno, curita, alcohol, inyeccion, vacuna, suero, doctor, doctora, medico, consulta, consulta medica, dentista, limpieza dental, ortodoncia, brackets, analisis, laboratorio, radiografia, sonografia, resonancia, clinica, hospital, emergencia, terapia, terapia fisica, psicologo, psicologa, psiquiatra, oculista, lentes, espejuelos, ginecologa, ginecologo, pediatra, copago, diferencia del seguro',
  },
  {
    categoria: 'Recargas',
    claras: 'recarga, paquetico, paquete de datos, minutos, tarjeta de llamada',
  },
  { categoria: 'Luz', claras: 'luz, electricidad, factura de luz, inversor', vagas: 'corriente' },
  {
    categoria: 'Agua',
    claras:
      'factura del agua, pago del agua, pago de agua, agua de la casa, recibo del agua, camion de agua, cisterna',
  },
  {
    categoria: 'Internet y teléfono',
    claras: 'internet, wifi, telefono, plan de datos, factura del celular, telecable, cable',
    vagas: 'celular, plan',
  },
  {
    categoria: 'Alquiler o hipoteca',
    claras:
      'alquiler, renta, hipoteca, cuota de la casa, mensualidad de la casa, mantenimiento del edificio, mantenimiento del apartamento, condominio, deposito del alquiler',
    vagas: 'la casa, apartamento',
  },
  {
    categoria: 'Colegio y estudios',
    claras:
      'colegio, escuela, universidad, matricula, inscripcion, mensualidad del colegio, libro, cuaderno, mascota de escribir, libreta, lapiz, lapices, lapicero, boligrafo, marcador, goma de borrar, cartulina, utiles, utiles escolares, mochila, uniforme, curso, diplomado, maestria, clases, profesor particular, sala de tarea, tutoria, fotocopia, impresion, copias, examen, credito universitario',
  },
  {
    categoria: 'Niños y bebé',
    claras:
      'pampers, panal, formula de bebe, leche de bebe, leche del bebe, leche de nino, biberon, bobo, cuna, coche de bebe, coche del bebe, toallita humeda, wipes, juguete, muneca, guarderia, estancia infantil, ninera, nana, canguro, ropa de bebe, ropa del bebe, ropa de nino, ropa de los ninos, pension alimenticia, manutencion',
    vagas: 'bebe, nino, nina',
  },
  {
    categoria: 'Mascotas',
    peso: 8,
    claras:
      'perro, perra, perrito, perrita, gato, gata, gatito, gatita, cachorro, mascota, veterinario, veterinaria, comida de perro, comida de gato, arena de gato, pecera',
  },
  {
    categoria: 'Hogar',
    claras:
      'detergente, limpieza, cloro, mistolin, desinfectante, suavizante, escoba, suape, zafacon, funda de basura, basura, esponja, lavaplatos, insecticida, bombillo, abanico, nevera, lavadora, secadora, estufa, horno, microondas, licuadora, freidora, air fryer, plancha, aire acondicionado, ferreteria, pintura, cemento, tornillo, martillo, taladro, herramienta, mueble, sofa, mesa, silla, cama, colchon, almohada, sabana, toalla, cortina, alfombra, espejo, gavetero, closet, lampara, plato, vaso, olla, sarten, caldero, cubierto, cocina, gas, gas de cocina, tanque de gas, cilindro de gas, plomero, plomeria, electricista, albanil, pintor, carpintero, cerrajero, llave de la casa, jardinero, jardin, planta, fumigacion, senora de limpieza, trabajadora domestica, domestica, muchacha de la casa, decoracion, vela',
  },
  {
    categoria: 'Tecnología',
    claras:
      'computadora, laptop, tablet, ipad, iphone, samsung, celular nuevo, telefono nuevo, un celular, un telefono, pantalla del celular, pantalla de celular, arreglo del celular, arreglar el celular, audifono, airpods, bocina, cargador, cable usb, cable hdmi, cover, mica, memoria, memoria usb, disco duro, teclado, mouse, monitor, impresora, tinta de impresora, tinta, router, camara, television, televisor, smart tv, tv, consola, videojuego, control de play, dron, smartwatch, power bank, electronico',
  },
  {
    categoria: 'Gimnasio y deporte',
    claras:
      'gimnasio, gym, entrenador, proteina, creatina, pesas, mancuerna, bicicleta, balon, pelota, guante, bate, cancha, liga, carrera, yoga, pilates, crossfit, natacion, karate, zumba',
  },
  {
    categoria: 'Viajes',
    claras:
      'viaje, hotel, resort, airbnb, hospedaje, vuelo, pasaje de avion, boleto de avion, boleto aereo, avion, maleta, pasaporte, visado, visa americana, cita de la visa, excursion, tour, alquiler de carro, renta de carro, aeropuerto, crucero, vacaciones',
  },
  {
    categoria: 'Suscripciones',
    claras:
      'suscripcion, membresia, netflix, spotify, disney, hbo, youtube premium, icloud, chatgpt',
  },
  {
    categoria: 'Seguros',
    claras: 'seguro, seguro medico, seguro del carro, seguro de carro, seguro de vida, poliza',
  },
  {
    categoria: 'Marbete e impuestos',
    claras:
      'marbete, impuesto, multa, licencia, renovar la licencia, acta de nacimiento, cedula, notario, abogado, legalizacion, certificacion, itbis, dgii',
  },
  {
    categoria: 'Iglesia y donaciones',
    claras: 'ofrenda, diezmo, donacion, iglesia, limosna, colecta, primicia, templo',
  },
  {
    categoria: 'Regalos',
    claras:
      'regalo, cumpleanos, flores, ramo, tarjeta de regalo, baby shower, boda, angelito, intercambio de regalos, amigo secreto',
  },
  {
    categoria: 'Ayuda a la familia',
    claras: 'ayuda a mi mama, ayuda a mi papa, ayuda a la familia, envio a la familia',
    vagas:
      '=mama, =mami, =papa, =papi, hijo, hija, abuelo, abuela, hermano, hermana, tio, tia, primo, prima, sobrino, sobrina, familia',
  },
];

const INGRESO: Palabras[] = [
  { categoria: 'Regalía', claras: 'regalia, doble sueldo, sueldo 13, salario 13' },
  {
    categoria: 'Sueldo',
    claras: 'quincena, sueldo, salario, nomina, mensualidad',
    vagas: '=pagaron, =cobre',
  },
  {
    categoria: 'Trabajos extra',
    claras:
      'chiripa, chiripeo, trabajito, trabajo extra, horas extra, freelance, proyecto, cliente, comision, propina, bono, incentivo, dieta, viatico',
    vagas: 'trabajo',
  },
  {
    categoria: 'Negocio y ventas',
    claras: '=vendi, venta, venta del negocio, negocio, ganancia, pedido',
  },
  { categoria: 'Remesas recibidas', claras: 'remesa, =enviaron de, =mandaron de, western union' },
  {
    categoria: 'Alquiler que cobras',
    claras: 'alquiler, renta, inquilino, inquilina',
  },
  {
    categoria: 'Intereses ganados',
    claras: 'interes, intereses, rendimiento, dividendo, certificado',
  },
  {
    categoria: 'Regalos y ayuda',
    claras: 'regalo, =regalaron, =regalo, ayuda, beca, premio, loteria, =gane, subsidio, =san',
    vagas: '=mama, =papa, hijo, hija, hermano, hermana, tio, tia, abuelo, abuela',
  },
];

const plural = (p: string) =>
  p.startsWith('=')
    ? p.slice(1)
    : p
        .split(' ')
        .map((x) => (x.length > 2 && !/^(?:del?|las?|los|para|mis)$/.test(x) ? `${x}(?:e?s)?` : x))
        .join(' ');

type Regla = { categoria: string; re: RegExp; peso: number };
function reglas(lista: readonly Palabras[], cuales: 'claras' | 'vagas'): Regla[] {
  return lista.flatMap((c) => {
    const palabras = (c[cuales] ?? '')
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      // La más larga primero: «corte de pelo» no se queda en «pelo».
      .sort((a, b) => b.length - a.length);
    if (palabras.length === 0) return [];
    const re = new RegExp(`(?:^|[^a-z0-9])(${palabras.map(plural).join('|')})(?![a-z0-9])`, 'g');
    return [{ categoria: c.categoria, re, peso: c.peso ?? 0 }];
  });
}
const REGLAS = {
  gasto: { claras: reglas(GASTO, 'claras'), vagas: reglas(GASTO, 'vagas') },
  ingreso: { claras: reglas(INGRESO, 'claras'), vagas: reglas(INGRESO, 'vagas') },
};

/** ¿Es una de las que trae Koontar? */
export const conPalabras = (nombre: string) =>
  [...GASTO, ...INGRESO].some((c) => normal(c.categoria) === normal(nombre));

/** Las categorías que nombra un texto, de la más concreta a la que menos. */
export function cotidianas(
  texto: string,
  tipo: 'gasto' | 'ingreso',
  cuales: 'claras' | 'vagas',
): { categoria: string; fuerza: number }[] {
  const t = normal(texto);
  return REGLAS[tipo][cuales]
    .flatMap(({ categoria, re, peso }) => {
      const halladas = [...t.matchAll(re)].map((m) => m[1]!.length + peso);
      return halladas.length > 0 ? [{ categoria, fuerza: Math.max(...halladas) }] : [];
    })
    .sort((a, b) => b.fuerza - a.fuerza);
}
