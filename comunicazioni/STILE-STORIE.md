# Stile delle comunicazioni ZONACALDA (storie Instagram)

Da usare **sempre** quando si chiede una nuova comunicazione (storia, post, locandina digitale).
Parti dal file `storia-template.html`: cambia solo i testi.

## Formato
- Storia verticale **1080 × 1920 px**, PNG.
- Rendering: `NODE_PATH=$(npm root -g) node comunicazioni/render-storia.js comunicazioni/storia-template.html uscita.png`
- Gli elementi importanti stanno tra y≈120 e y≈1700: in alto e in basso Instagram copre nome e barra delle risposte.

## Look
- **Sfondo**: quasi nero (#060303) con aloni radiali rosso scuro (in alto e in basso). Niente foto, niente gradienti chiari.
- **Font**: Special Elite (macchina da scrivere), file `assets/font/special-elite-400.woff2`. Sempre tutto **minuscolo**, frasi corte.
- **Logo**: a due righe `assets/zonacalda-logo-2righe-sito.svg`, centrato in alto (larghezza 420, top ~80–150), con leggero bagliore rosso.
- **Titolo**: al neon rosso (#ff4b55, `text-shadow` rosso a più livelli), ~104 px, una riga ("oggi alle 14", "sabato 12", "ultimi posti"…).
- **Testo principale**: bianco, ~54 px, centrato, 2–3 righe.
- **Testo secondario**: grigio chiaro (#cfc8c8), 36–38 px.
- **Separatore**: riga tratteggiata rossa corta, centrata.
- **Riquadro informazione** (es. "30 posti rimasti"): bordo rosso neon 3 px, angoli arrotondati (28 px), fondo nero semitrasparente, numero grande al neon + riga bianca + riga piccola grigia.
- **Riquadro vuoto per lo sticker link di Instagram**: stesso bordo rosso neon, 510 × 170 px, centrato, con sopra una riga di invito ("entra nella guest list del 12:"). Si lascia **vuoto**: lo sticker link si mette sopra da Instagram.
- **Piè di pagina**: data e luogo in rosso (#ff4b55, 38 px), sotto l'indirizzo del sito in grigio (#9b9090, 34 px). Mai oltre y≈1700.

## Tono dei testi
- Voce del "diavolo" di zonacalda: diretta, un po' misteriosa, calda. Frasi tipo: "il diavolo è tornato", "non tutti entreranno", "più aspetti, meno possibilità hai".
- Mai nomi di dj o ospiti se non richiesto. 23+ e invito personale quando serve.
- Chiusura fissa possibile: "zonacalda. club use. 23+." / "sabato 12 dicembre · 23:30 · civitavecchia".

## Link e dati da usare
- Lista: **zonacaldaclubuse.it/lista/**
- Backstage: **zonacaldaclubuse.it/backstage/** (limite 65 posti)
- Luogo: Palazzo Podestà, via dei Prati 4, Civitavecchia.
- Prima di pubblicare controllare numeri e date (posti rimasti, orari).

## Cosa mandare all'utente
1. Il PNG della storia.
2. Una riga che dice dove va lo sticker link e quale URL usare.
3. Eventuali varianti di testo se utili.

## Parole da scrivere sempre così
- **consolle** (con la doppia L), mai "console". Vale per storie, post, mail, SMS, sito.

## Contatti
- Info e prenotazioni: **351 857 5000**. Nelle storie va nel piè di pagina: "info e prenotazioni · 351 857 5000" (bianco, sotto data e luogo, sopra il sito).
