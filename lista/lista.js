(() => {
  const SERATA = '2026-12-12';
  const ETA_MINIMA = 21;     // chi ha 21 o 22 anni si può registrare (il foglio lo segna); sul sito si scrive 23+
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
    document.getElementById('titolo').textContent = si ? 'la prossima volta' : 'guest list';
    document.getElementById('intro').textContent = si ? 'la serata è finita. lasciaci i tuoi dati: appena apriamo la lista della prossima ti avvisiamo noi.'
      : 'richiedi il tuo accesso ed attendi il tuo invito personale al nostro party.';
    document.getElementById('l-prossime').hidden = si;
    document.getElementById('avviso-invito').textContent = si ? 'niente panico: ti scriviamo noi, per sms o mail. controlla anche nello spam. 😈'
      : 'la richiesta non è un invito: se verrai invitato, l\'invito personale arriva per sms o mail (controlla anche nello spam). 😈';
    btn.textContent = si ? 'avvisami.' : 'richiedi accesso.';
  };
  const dalTasto = new URLSearchParams(location.search).has('prossima');           // dal tasto della home: sempre "prossima volta", anche se la lista fosse ancora aperta
  if (dalTasto) modoProssima(true);

  // lista aperta?
  zcApi({ azione: 'lista' }).then((r) => {
    if (r.ok && r.aperta === false) modoProssima(true);
    if (r.errore === 'non_attivo') esito('presto.', 'la lista apre a breve.');
  });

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
    if (r.ok && r.gia && prossima) return esito('ci sei già.', 'ti avvisiamo noi appena apre la lista della prossima serata. 😈');
    if (r.ok && prossima) return esito('ci sei.', 'ti avvisiamo noi appena apre la lista della prossima serata. 😈');
    const NOTA = 'questa è solo la richiesta, non l\'invito. se verrai invitato, l\'invito personale arriva per sms o mail (controlla anche nello spam). senza invito, niente accesso. 😈';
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
})();
