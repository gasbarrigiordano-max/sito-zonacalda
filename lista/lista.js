(() => {
  const SERATA = '2026-12-26';
  const ETA_MINIMA = 23;     // sotto i 23 anni la richiesta non si può inviare (sul sito si scrive 23+)
  const ETA_VISTA = 23;
  const f = document.getElementById('modulo');
  const err = document.getElementById('errore');
  const btn = document.getElementById('invia');

  const fonte = (new URLSearchParams(location.search).get('da') || 'diretto').slice(0, 30);

  const esito = (titolo, testo) => {
    f.hidden = true;
    const intro = document.querySelector('.sotto'); if (intro) intro.hidden = true;   // la frase "richiedi il tuo accesso…" non serve più
    document.getElementById('esito-titolo').textContent = titolo;
    document.getElementById('esito-testo').textContent = testo || '';
    document.getElementById('esito').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const eta = (iso) => {
    const [a, m, g] = iso.split('-').map(Number);
    const [A, M, G] = SERATA.split('-').map(Number);
    return A - a - ((M < m || (M === m && G < g)) ? 1 : 0);
  };

  const sbagliato = (campo, msg) => {
    f.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    if (campo) { f.elements[campo].setAttribute('aria-invalid', 'true'); f.elements[campo].focus(); }
    err.textContent = msg;
    return false;
  };

  const valida = (d) => {
    if (!d.nome) return sbagliato('nome', 'manca il nome.');
    if (!d.cognome) return sbagliato('cognome', 'manca il cognome.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.nascita)) return sbagliato('nascita', 'manca la data di nascita.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return sbagliato('email', 'controlla l\'email.');
    if (d.telefono.replace(/\D/g, '').length < 8) return sbagliato('telefono', 'controlla il numero.');
    if (!d.informativa) return sbagliato('informativa', 'devi accettare l\'informativa.');
    return sbagliato(null, '') || true;
  };

  // prima di martedì 10.11 la lista non è "chiusa": non è ancora aperta
  const APERTURA = new Date('2026-11-10T00:00:00+01:00');
  const chiusa = () => (new Date() < APERTURA
    ? esito('presto.', 'la lista apre martedì. 😈')
    : esito('lista chiusa.', 'ci vediamo alla prossima. 😈'));

  // serata finita, lista chiusa: la pagina diventa "lasciaci i tuoi dati, ti avvisiamo noi per la prossima"
  let prossima = false;
  const modoProssima = (si) => {
    prossima = si;
    const finitaOra = Date.now() >= Date.parse('2026-12-27T06:00:00+01:00');
    const tit = document.getElementById('titolo');
    tit.textContent = si ? (finitaOra ? 'la prossima volta' : 'sold out.') : 'guest list';
    tit.style.color = si && !finitaOra ? 'var(--rosso)' : ''; tit.style.textShadow = si && !finitaOra ? '0 0 12px rgba(255,38,52,.8), 0 0 34px rgba(255,20,36,.5)' : '';
    const finita = Date.now() >= Date.parse('2026-12-27T06:00:00+01:00');
    document.getElementById('intro').textContent = si ? (finita ? 'la serata è finita. ' : 'la lista per sabato è chiusa. 😈 ') + 'lasciaci i tuoi dati: appena apriamo la lista della prossima ti avvisiamo noi.'
      : 'richiedi il tuo accesso ed attendi il tuo invito personale al nostro party.';
    document.getElementById('l-prossime').hidden = si;
    document.getElementById('avviso-invito').textContent = si ? 'niente panico: ti scriviamo noi, per sms o mail. controlla anche nello spam. 😈'
      : 'essere in lista non basta: devi essere da zona calda. se lo sei, l\'invito arriva per sms o mail (controlla anche nello spam). 😈';
    btn.textContent = si ? 'avvisami.' : 'richiedi accesso.';
  };
  const dalTasto = new URLSearchParams(location.search).has('prossima');           // dal tasto della home: sempre "prossima volta", anche se la lista fosse ancora aperta
  if (dalTasto) modoProssima(true);

  // lista aperta?
  zcApi({ azione: 'lista' }).then((r) => {
    if (r.ok && r.aperta === false) modoProssima(true);
    if (r.errore === 'non_attivo') esito('presto.', 'la lista apre a breve.');
  });

  // chi è già nel backstage e chiede la pista: può rinunciare alla prenotazione o restare nel backstage
  const chiediBackstage = (d) => {
    f.hidden = true;
    const intro = document.querySelector('.sotto'); if (intro) intro.hidden = true;
    const box = document.getElementById('bk-avviso');
    box.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('bk-no').onclick = () => {
      box.hidden = true;
      esito('resti nel backstage.', 'la tua prenotazione backstage resta com\'è. 😈');
    };
    const si = document.getElementById('bk-si');
    si.onclick = async () => {
      si.disabled = true; si.textContent = 'un attimo…';
      const r = await zcApi({ ...d, rinunciaBackstage: true });
      si.disabled = false; si.textContent = 'confermo: pista, rinuncio al backstage.';
      box.hidden = true;
      if (r.ok) return esito('richiesta ricevuta.', 'hai rinunciato al backstage.\nessere in lista non basta: devi essere da zona calda.\nse lo sei, l\'invito arriva per sms o mail (controlla anche nello spam). 😈');
      if (r.errore === 'backstage_pagato') return esito('sei già nel backstage.', 'hai già pagato il backstage, quindi non lo annulliamo da qui.\nper cambiare scrivici o chiamaci: 351 857 5000.');
      esito('qualcosa non va.', 'riprova tra poco.');
    };
  };

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = {
      azione: 'iscrivi',
      nome: f.nome.value.trim(),
      cognome: f.cognome.value.trim(),
      nascita: f.nascita.value,
      email: f.email.value.trim(),
      telefono: f.telefono.value.trim(),
      instagram: f.instagram.value.trim(),
      sito: f.sito.value,
      informativa: f.informativa.checked,
      prossime: f.prossime.checked,
      prossima,
      fonte,
    };
    if (!valida(d)) return;
    if (eta(d.nascita) < ETA_MINIMA) {
      // non mandiamo i dati di chi non ha l'età
      esito('non ancora.', 'serve avere almeno ' + ETA_VISTA + ' anni. ci vediamo più avanti.');
      return;
    }
    btn.disabled = true; btn.textContent = 'un attimo…';
    const r = await zcApi(d);
    btn.disabled = false; btn.textContent = prossima ? 'avvisami.' : 'richiedi accesso.';
    if (r.errore === 'gia_backstage') return chiediBackstage(d);
    if (r.errore === 'backstage_pagato') return esito('sei già nel backstage.', 'hai già pagato il backstage, quindi non lo annulliamo da qui.\nper cambiare scrivici o chiamaci: 351 857 5000.');
    if (r.ok && r.gia && prossima) return esito('ci sei già.', 'ti avvisiamo noi appena apre la lista della prossima serata. 😈');
    if (r.ok && prossima) return esito('ci sei.', 'ti avvisiamo noi appena apre la lista della prossima serata. 😈');
    const NOTA = 'essere in lista non basta: devi essere da zona calda.\nse lo sei, l\'invito arriva per sms o mail (controlla anche nello spam). 😈';
    if (r.ok && r.gia) return esito('richiesta già ricevuta.', NOTA);
    if (r.ok) return esito('richiesta ricevuta.', NOTA);
    const msg = {
      chiusa: () => chiusa(),
      eta: () => esito('non ancora.', 'serve avere almeno ' + ETA_VISTA + ' anni. ci vediamo più avanti.'),
      email: () => sbagliato('email', 'controlla l\'email.'),
      telefono: () => sbagliato('telefono', 'controlla il numero.'),
      nascita: () => sbagliato('nascita', 'controlla la data di nascita.'),
      informativa: () => sbagliato('informativa', 'devi accettare l\'informativa.'),
      non_attivo: () => esito('presto.', 'la lista apre a breve.'),
    }[r.errore];
    if (msg) msg(); else sbagliato(null, 'qualcosa non va. riprova tra poco.');
  });

  // conto alla rovescia fino alla chiusura della lista (mezzanotte del 25/12): solo finché si può chiedere l'invito
  (() => {
    const FINE = Date.parse('2026-12-25T00:00:00+01:00');
    const box = document.getElementById('conto'), t = document.getElementById('conto-t');
    if (!box || Date.now() >= FINE) return;
    const p = (v) => (v < 10 ? '0' : '') + v;
    const tick = () => {
      const s = Math.max(0, Math.floor((FINE - Date.now()) / 1000));
      if (s <= 0) { location.reload(); return; }
      const g = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
      t.textContent = (g ? g + 'g ' : '') + p(h) + ':' + p(m) + ':' + p(s % 60);
      box.hidden = prossima;                       // in modalità "sold out / prossima volta" il conto non serve
    };
    setInterval(tick, 1000); tick();
  })();
})();
