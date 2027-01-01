# Inversiones de acordes

Flashcards para aprender la posición fundamental y las inversiones de los 24 acordes mayores y menores, con teclado en pantalla o piano real por USB MIDI.

Incluye Clair de Lune (Debussy) completa para aprenderla sin partitura: los 72 compases de a dos, y cada bloque de ocho de corrido, con sonido, las dos manos a la vista y en loop. Las notas salen de la [transcripción de Mutopia](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1778) (dominio público), comparadas compás por compás con la primera edición (Fromont, 1905), que manda donde no coinciden (compases 18, 22 y 39). La digitación y el pedal son una sugerencia.

El sonido es el [Salamander Grand Piano](https://sfzinstruments.github.io/pianos/salamander) de Alexander Holm ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)). Los archivos de `src/piano/` son recortes en mono, nombrados por nota MIDI.

- `npm install` y `npm run dev` para trabajar en la compu.
- `npm test` corre los tests de la lógica musical y del progreso.
- `npm run build` genera la app instalable en `dist/`.
- `npm run build:single` genera un solo HTML en `dist-single/`.

Al subir a `main`, GitHub Actions la publica en GitHub Pages (en Settings > Pages, elegir "GitHub Actions" como fuente). El piano por USB necesita Chrome y una dirección HTTPS, que Pages ya da.
