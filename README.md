# Inversiones de acordes

Flashcards para aprender la posición fundamental y las inversiones de los 24 acordes mayores y menores, con teclado en pantalla o piano real por USB MIDI.

Incluye un piloto para aprender Clair de Lune (Debussy) sin partitura: compases 1 a 8, por mano y en loop. Las notas salen de la [transcripción de Mutopia](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1778) (dominio público), comparadas con la primera edición (Fromont, 1905). La digitación de esos compases es una sugerencia.

- `npm install` y `npm run dev` para trabajar en la compu.
- `npm test` corre los tests de la lógica musical y del progreso.
- `npm run build` genera la app instalable en `dist/`.
- `npm run build:single` genera un solo HTML en `dist-single/`.

Al subir a `main`, GitHub Actions la publica en GitHub Pages (en Settings > Pages, elegir "GitHub Actions" como fuente). El piano por USB necesita Chrome y una dirección HTTPS, que Pages ya da.
