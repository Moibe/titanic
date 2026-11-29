/**
 * El tiempo del viaje. Todo va en hora del barco: la que llevaba el Titanic a
 * bordo, que se atrasaba cada noche para seguir al sol. Las horas que dieron
 * los otros barcos del relato van en la suya, que difería en minutos; aquí se
 * toman tal cual, como aproximación.
 *
 * Un momento es un número: minutos desde la salida de Southampton, el
 * miércoles 10 de abril de 1912 a mediodía.
 */
export type Minuto = number;

const EPOCH = Date.UTC(1912, 3, 10, 12, 0);

/** "1912-04-14T23:40" en hora del barco → minutos de viaje. */
export function minuto(iso: string): Minuto {
	const [d, h] = iso.split('T');
	const [y, m, day] = d.split('-').map(Number);
	const [hh, mm] = h.split(':').map(Number);
	return (Date.UTC(y, m - 1, day, hh, mm) - EPOCH) / 60000;
}

export function fechaDe(min: Minuto): Date {
	return new Date(EPOCH + min * 60000);
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function fechaLarga(min: Minuto): string {
	const f = fechaDe(min);
	return `${DIAS[f.getUTCDay()]} ${f.getUTCDate()} ${MESES[f.getUTCMonth()]} 1912`;
}

export function horaCorta(min: Minuto): string {
	const f = fechaDe(min);
	return `${String(f.getUTCHours()).padStart(2, '0')}:${String(f.getUTCMinutes()).padStart(2, '0')}`;
}
