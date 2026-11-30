import type { LonLat } from './geo.ts';
import { millasEn, nudosEn, posicionEn, trazoEn, type Punto } from './derrota.ts';
import { minuto, type Minuto } from './tiempo.ts';

export { NMI_KM, type Punto } from './derrota.ts';
export { fechaDe, fechaLarga, horaCorta, minuto, type Minuto } from './tiempo.ts';

/**
 * El viaje inaugural del RMS Titanic, 10–15 de abril de 1912, como datos
 * puros: puertos, derrota con horarios y bitácora. Nada aquí sabe de mapas.
 *
 * Las horas, posiciones y citas vienen de las dos investigaciones de 1912 (la
 * del Senado de EE. UU. y la británica): los mensajes de hielo tal como se
 * recibieron, el diario del Californian, el testimonio de Rostron y de Lord.
 */

// ---- puertos --------------------------------------------------------------

export type Puerto = {
	id: string;
	nombre: string;
	pais: string;
	lonLat: LonLat;
	/** Qué pasó ahí en una línea. */
	nota: string;
	/** Nunca llegó: se dibuja como destino, no como escala. */
	destino?: boolean;
};

const SOUTHAMPTON: LonLat = [-1.4044, 50.8965];
const CHERBURGO: LonLat = [-1.6222, 49.6456];
const QUEENSTOWN: LonLat = [-8.2945, 51.8503];
/** El muelle 59 de la White Star, en el Hudson. */
const MUELLE_59: LonLat = [-74.0103, 40.7466];

export const PUERTOS: Puerto[] = [
	{
		id: 'southampton',
		nombre: 'Southampton',
		pais: 'Inglaterra',
		lonLat: SOUTHAMPTON,
		nota: 'Salida del muelle 44, miércoles 10 de abril al mediodía.'
	},
	{
		id: 'cherbourg',
		nombre: 'Cherburgo',
		pais: 'Francia',
		lonLat: CHERBURGO,
		nota: 'Fondeado en la rada; 274 pasajeros suben en los tenders Nomadic y Traffic.'
	},
	{
		id: 'queenstown',
		nombre: 'Queenstown (Cobh)',
		pais: 'Irlanda',
		lonLat: QUEENSTOWN,
		nota: 'Última escala. Suben 123 pasajeros; bajan 7 y un fogonero que desertó.'
	},
	{
		id: 'nueva-york',
		nombre: 'Nueva York',
		pais: 'Estados Unidos',
		lonLat: MUELLE_59,
		nota: 'Muelle 59 de la White Star Line. La llegada estaba prevista el miércoles 17.',
		destino: true
	}
];

// ---- la derrota ----------------------------------------------------------

/** Donde el Titanic se detuvo para siempre: el pecio, 41°43′32″N, 49°56′49″W. */
export const PECIO: LonLat = [-49.9469, 41.7256];

/** Ya en el río, frente al New York: ahí espera casi una hora mientras lo vuelven a amarrar. */
const FRENTE_AL_NEW_YORK: LonLat = [-1.4075, 50.8945];

/**
 * La derrota real, fechada. Las horas de las escalas, del incidente del New
 * York y del choque son las de los registros; las de paso por la costa,
 * aproximadas.
 */
export const DERROTA: Punto[] = [
	{ t: minuto('1912-04-10T12:00'), lonLat: SOUTHAMPTON, nombre: 'Southampton' },
	{ t: minuto('1912-04-10T12:10'), lonLat: FRENTE_AL_NEW_YORK, nombre: 'Frente al New York' },
	{ t: minuto('1912-04-10T13:10'), lonLat: FRENTE_AL_NEW_YORK, nombre: 'Frente al New York' },
	{ t: minuto('1912-04-10T13:45'), lonLat: [-1.31, 50.805], nombre: 'Calshot' },
	{ t: minuto('1912-04-10T14:30'), lonLat: [-0.95, 50.66], nombre: 'Nab' },
	{ t: minuto('1912-04-10T18:30'), lonLat: CHERBURGO, nombre: 'Cherburgo' },
	{ t: minuto('1912-04-10T20:10'), lonLat: CHERBURGO, nombre: 'Cherburgo' },
	{ t: minuto('1912-04-11T06:30'), lonLat: [-5.75, 49.75], nombre: 'Land’s End' },
	{ t: minuto('1912-04-11T11:30'), lonLat: QUEENSTOWN, nombre: 'Queenstown' },
	{ t: minuto('1912-04-11T13:30'), lonLat: QUEENSTOWN, nombre: 'Queenstown' },
	{ t: minuto('1912-04-11T15:40'), lonLat: [-9.6, 51.36], nombre: 'Fastnet' },
	{ t: minuto('1912-04-14T17:50'), lonLat: [-47.0, 42.0], nombre: 'La Esquina' },
	{ t: minuto('1912-04-14T23:40'), lonLat: PECIO, nombre: 'Choque' }
];

/** El buque faro de Nantucket: hacia donde apuntaba la ruta después de la Esquina. */
export const NANTUCKET: LonLat = [-69.6167, 40.6167];

/** Lo que quedaba por navegar: la ruta prevista hasta Nueva York, nunca recorrida. */
export const RUTA_PREVISTA: LonLat[] = [
	PECIO,
	NANTUCKET,
	[-73.8, 40.45], // buque faro de Ambrose
	[-74.045, 40.607], // los Narrows
	MUELLE_59
];

export const SALIDA: Minuto = DERROTA[0].t;
export const CHOQUE: Minuto = minuto('1912-04-14T23:40');
export const HUNDIMIENTO: Minuto = minuto('1912-04-15T02:20');
/** El relato acaba con el Carpathia ya rumbo a Nueva York y el Californian buscando. */
export const FIN: Minuto = minuto('1912-04-15T10:00');
/** Hasta que el Titanic deja atrás Southampton y al New York, ya rumbo a Calshot. */
export const EN_PUERTO: Minuto = minuto('1912-04-10T13:45');
/** El primer aviso de hielo por radio (Caronia): desde aquí el relato es entre barcos. */
export const AVISOS: Minuto = minuto('1912-04-14T09:00');
/**
 * Donde empieza la noche del hundimiento: el aviso del Californian, el primer
 * barco del relato que está a la vista en el mapa. Desde aquí, todo lo que
 * pasa ocurre en unas pocas decenas de millas.
 */
export const NOCHE: Minuto = minuto('1912-04-14T19:30');
/** Phillips trabaja con Cape Race: de las 23:00 al choque. */
export const CON_CAPE_RACE: Minuto = minuto('1912-04-14T23:00');
/** La estación de radio de Cape Race, en la punta sureste de Terranova. */
export const CAPE_RACE: LonLat = [-53.0736, 46.6587];

/** Dónde va el Titanic en `t`. Tras el choque ya no se mueve. */
export const posicion = (t: Minuto): LonLat => posicionEn(DERROTA, t);
/** Nudos en `t` (la media del tramo). */
export const nudos = (t: Minuto): number => nudosEn(DERROTA, t);
/** Millas náuticas desde Southampton hasta `t`. */
export const millas = (t: Minuto): number => millasEn(DERROTA, t);
/** Lo navegado hasta `t`, densificado. */
export const estelaHasta = (t: Minuto): LonLat[] => trazoEn(DERROTA, SALIDA, t);
/** La derrota completa (salida → choque), densificada. */
export const DERROTA_COMPLETA: LonLat[] = trazoEn(DERROTA, SALIDA, CHOQUE);

// ---- hielo -----------------------------------------------------------------

/**
 * Lo que reporta un aviso de hielo, tal como lo dice el mensaje: un punto con
 * sus icebergs, una franja a lo largo de un paralelo o una zona entre dos
 * paralelos y dos meridianos. De los barcos que avisaron no quedó registrada
 * su propia posición; del hielo que vieron, sí.
 */
export type Hielo =
	| { forma: 'punto'; en: LonLat; icebergs: number; etiqueta: string }
	| { forma: 'franja'; de: LonLat; a: LonLat; etiqueta: string }
	| { forma: 'zona'; sw: LonLat; ne: LonLat; etiqueta: string };

export function puntosDelHielo(h: Hielo): LonLat[] {
	switch (h.forma) {
		case 'punto':
			return [h.en];
		case 'franja':
			return [h.de, h.a];
		case 'zona':
			return [h.sw, h.ne];
	}
}

// ---- bitácora --------------------------------------------------------------

export type Clase = 'escala' | 'navegacion' | 'hielo' | 'choque' | 'rescate';

export type Evento = {
	t: Minuto;
	clase: Clase;
	titulo: string;
	detalle: string;
	/** Los otros barcos que salen en este hecho, por id (ver `barcos.ts`). */
	barcos?: string[];
	/**
	 * Un mensaje por radio: de quién a quién, 'titanic' o el id de un barco.
	 * Sin `a`, es una llamada a todos: el CQD.
	 */
	radio?: { de: string; a?: string };
	/** Otro enlace de radio en el mismo hecho (el Titanic con Cape Race). */
	radio2?: { de: string; a?: string };
	/** Lo que reporta, si es un aviso de hielo. */
	hielo?: Hielo;
};

export const EVENTOS: Evento[] = [
	{
		t: minuto('1912-04-10T12:00'),
		clase: 'escala',
		titulo: 'Zarpa de Southampton',
		detalle: 'Seis remolcadores lo sacan del muelle 44 con 922 pasajeros a bordo.'
	},
	{
		t: minuto('1912-04-10T12:10'),
		clase: 'navegacion',
		titulo: 'Casi choca con el New York',
		detalle:
			'Al pasar, su succión revienta las amarras del New York, parado en el puerto por la huelga del carbón, que se le viene encima y queda a poco más de un metro. Un remolcador lo aparta; la salida se retrasa casi una hora.',
		barcos: ['new-york']
	},
	{
		t: minuto('1912-04-10T18:30'),
		clase: 'escala',
		titulo: 'Fondea en Cherburgo',
		detalle:
			'Con una hora de retraso. El puerto no tiene muelle para su calado: los pasajeros llegan en dos tenders. Entre ellos, los Astor y Margaret Brown.'
	},
	{
		t: minuto('1912-04-10T20:10'),
		clase: 'escala',
		titulo: 'Zarpa de Cherburgo',
		detalle: 'Rumbo oeste por el Canal, de noche, hacia Irlanda.'
	},
	{
		t: minuto('1912-04-11T11:30'),
		clase: 'escala',
		titulo: 'Fondea en Queenstown',
		detalle: 'A dos millas de Roche’s Point. Suben 123 pasajeros, casi todos de tercera clase, y 1,385 sacas de correo.'
	},
	{
		t: minuto('1912-04-11T13:30'),
		clase: 'escala',
		titulo: 'Zarpa de Queenstown',
		detalle: 'Última vez que toca tierra. A bordo, cerca de 2,224 personas.'
	},
	{
		t: minuto('1912-04-12T12:00'),
		clase: 'navegacion',
		titulo: 'Singladura: 386 millas',
		detalle: 'Primer día completo de mar. Mar en calma, tiempo claro.'
	},
	{
		t: minuto('1912-04-13T12:00'),
		clase: 'navegacion',
		titulo: 'Singladura: 519 millas',
		detalle: 'Se encienden más calderas: cada día va más rápido.'
	},
	{
		t: minuto('1912-04-14T09:00'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Caronia',
		detalle:
			'«Vapores rumbo oeste reportan icebergs, growlers y campo de hielo en 42°N, de 49° a 51°W.» Smith acusa recibo y lo pone a la vista de sus oficiales.',
		barcos: ['caronia'],
		radio: { de: 'caronia', a: 'titanic' },
		hielo: { forma: 'franja', de: [-49, 42], a: [-51, 42], etiqueta: 'Hielo · Caronia' }
	},
	{
		t: minuto('1912-04-14T12:00'),
		clase: 'navegacion',
		titulo: 'Singladura: 546 millas',
		detalle: 'La mejor del viaje: unos 22 nudos de media.'
	},
	{
		t: minuto('1912-04-14T13:42'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Baltic',
		detalle:
			'Retransmite al vapor griego Athenai: icebergs y mucho campo de hielo en 41°51′N, 49°52′W. Smith se lo da a Ismay, que lo lleva en el bolsillo hasta la noche.',
		barcos: ['baltic'],
		radio: { de: 'baltic', a: 'titanic' },
		hielo: { forma: 'punto', en: [-49.8667, 41.85], icebergs: 2, etiqueta: 'Hielo · Athenai, vía Baltic' }
	},
	{
		t: minuto('1912-04-14T13:45'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Amerika',
		detalle:
			'«El Amerika pasó dos grandes icebergs en 41°27′N, 50°8′W.» Va para la Oficina Hidrográfica de Washington: el Titanic solo lo retransmite y nunca llega al puente.',
		barcos: ['amerika'],
		radio: { de: 'amerika', a: 'titanic' },
		hielo: { forma: 'punto', en: [-50.1333, 41.45], icebergs: 2, etiqueta: '2 icebergs · Amerika' }
	},
	{
		t: minuto('1912-04-14T17:50'),
		clase: 'navegacion',
		titulo: 'Vira en «la Esquina»',
		detalle: 'En 42°N, 47°W la ruta tuerce hacia el oeste, directo al buque faro de Nantucket.'
	},
	{
		t: minuto('1912-04-14T19:30'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Californian',
		detalle:
			'«Tres grandes icebergs cinco millas al sur de nosotros», en 42°3′N, 49°9′W. Iba para el Antillian; el Titanic lo capta y Bride lo sube al puente.',
		barcos: ['californian'],
		radio: { de: 'californian', a: 'titanic' },
		hielo: { forma: 'punto', en: [-49.15, 41.9667], icebergs: 3, etiqueta: '3 icebergs' }
	},
	{
		t: minuto('1912-04-14T21:40'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Mesaba',
		detalle:
			'«Mucho hielo pesado y gran número de grandes icebergs, también campo de hielo», entre 42° y 41°25′N, 49° y 50°30′W: justo en la derrota. Phillips, saturado de telegramas de pasajeros, lo deja a un lado.',
		barcos: ['mesaba'],
		radio: { de: 'mesaba', a: 'titanic' },
		hielo: { forma: 'zona', sw: [-50.5, 41.4167], ne: [-49, 42], etiqueta: 'Hielo pesado · Mesaba' }
	},
	{
		t: minuto('1912-04-14T22:20'),
		clase: 'hielo',
		titulo: 'El Californian se para',
		detalle:
			'Lord detiene las máquinas frente a un campo de hielo y decide esperar a que amanezca. Su posición, según él: 42°5′N, 50°7′W.',
		barcos: ['californian']
	},
	{
		t: minuto('1912-04-14T23:00'),
		clase: 'hielo',
		titulo: 'El Californian avisa que está parado entre hielo',
		detalle:
			'«Cállate, cállate, estoy trabajando con Cape Race», le contesta Phillips. Evans, el único radiotelegrafista del Californian, apaga la radio a las 23:30 y se acuesta.',
		barcos: ['californian'],
		radio: { de: 'californian', a: 'titanic' },
		radio2: { de: 'titanic', a: 'cape-race' }
	},
	{
		t: CHOQUE,
		clase: 'choque',
		titulo: 'Choca con el iceberg',
		detalle:
			'Fleet lo ve desde la cofa a unos 450 m. Murdoch ordena caer a babor y atrás toda; el casco roza el hielo por estribor y el agua entra en los cinco primeros compartimentos.'
	},
	{
		t: minuto('1912-04-15T00:05'),
		clase: 'rescate',
		titulo: 'Orden de descubrir los botes',
		detalle: 'Andrews calcula una hora, hora y media. Hay botes para 1,178 personas.'
	},
	{
		t: minuto('1912-04-15T00:15'),
		clase: 'rescate',
		titulo: 'Primer CQD',
		detalle:
			'Phillips llama a todos con la posición que calculó Boxhall: 41°46′N, 50°14′W. Estaba unas 13 millas al oeste de donde el barco se hundió.',
		radio: { de: 'titanic' }
	},
	{
		t: minuto('1912-04-15T00:25'),
		clase: 'rescate',
		titulo: 'El Carpathia oye el CQD',
		detalle:
			'Cottam, su único radiotelegrafista, lo capta cuando estaba por acostarse. Rostron, a 58 millas, pone rumbo N 52° W y exige 17½ nudos, muy por encima de su marcha normal.',
		barcos: ['carpathia'],
		radio: { de: 'titanic', a: 'carpathia' }
	},
	{
		t: minuto('1912-04-15T00:45'),
		clase: 'rescate',
		titulo: 'Primer bote al agua',
		detalle: 'El bote 7, con 28 personas en un bote para 65. Se lanza el primer cohete de socorro.'
	},
	{
		t: minuto('1912-04-15T01:10'),
		clase: 'rescate',
		titulo: 'El Californian ve cohetes',
		detalle:
			'Stone, de guardia, ve cohetes blancos sobre un vapor que tienen al sur y avisa por el tubo acústico a Lord, que está acostado. Lord pregunta si son señales de compañía. Nadie despierta a Evans.',
		barcos: ['californian']
	},
	{
		t: minuto('1912-04-15T02:05'),
		clase: 'rescate',
		titulo: 'Último bote: el plegable D',
		detalle: 'La proa ya está bajo el agua. Smith releva a los radiotelegrafistas.'
	},
	{
		t: HUNDIMIENTO,
		clase: 'choque',
		titulo: 'Se hunde',
		detalle: 'Se parte entre la tercera y la cuarta chimenea. Mueren cerca de 1,500 personas; el agua está a -2 °C.'
	},
	{
		t: minuto('1912-04-15T04:10'),
		clase: 'rescate',
		titulo: 'Llega el Carpathia',
		detalle:
			'Rostron para a las 4:05 y sube el bote 2, el de Boxhall, que lo guiaba con bengalas verdes. Los demás están repartidos en cuatro o cinco millas, entre icebergs.',
		barcos: ['carpathia']
	},
	{
		t: minuto('1912-04-15T06:00'),
		clase: 'rescate',
		titulo: 'El Californian se entera',
		detalle:
			'Despiertan a Evans, que enciende la radio: el Virginian le confirma el hundimiento. Lord arranca a toda máquina, a través del hielo, hacia la posición del CQD.',
		barcos: ['californian']
	},
	{
		t: minuto('1912-04-15T07:30'),
		clase: 'rescate',
		titulo: 'El Californian, en la posición del CQD',
		detalle:
			'No hay restos: el Titanic se hundió lejos de la posición que transmitió. Hacia las 8:00 avista al Carpathia, más al este, y va hacia él.',
		barcos: ['californian']
	},
	{
		t: minuto('1912-04-15T08:30'),
		clase: 'rescate',
		titulo: 'Último bote; llega el Californian',
		detalle:
			'El Carpathia sube el bote 12; Lightoller es el último superviviente en subir. El Californian para a su lado: «8.30, parado junto al Carpathia», anota su diario.',
		barcos: ['carpathia', 'californian']
	},
	{
		t: minuto('1912-04-15T08:50'),
		clase: 'rescate',
		titulo: 'El Carpathia pone rumbo a Nueva York',
		detalle:
			'Con unos 705 supervivientes. Deja al Californian buscando en la zona, que seguirá hasta las 11:20. Llegará el jueves 18 por la noche, bajo la lluvia, con 40,000 personas esperando en los muelles.',
		barcos: ['carpathia', 'californian']
	}
];

/** El índice del último hecho caído en `t` (el que la bitácora tiene abierto), o -1 antes del primero. */
export function indiceEn(t: Minuto): number {
	let i = -1;
	for (let j = 0; j < EVENTOS.length; j++) if (EVENTOS[j].t <= t) i = j;
	return i;
}

export const COLOR_CLASE: Record<Clase, string> = {
	escala: '#4cc9ff',
	navegacion: '#e9f3ff',
	hielo: '#bfe3ff',
	choque: '#ff6b6b',
	rescate: '#ffd166'
};
