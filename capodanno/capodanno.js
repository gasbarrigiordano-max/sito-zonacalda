(() => {
  const $ = (id) => document.getElementById(id);
  const f = $('modulo'), err = $('errore'), btn = $('invia');
  const esito = (titolo, testo) => {
    f.hidden = true;
    $('esito-titolo').textContent = titolo;
    $('esito-testo').textContent = testo || '';
    $('esito').hidden = false;
    $('info').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const sbagliato = (campo, msg) => {
    err.textContent = msg;
    const el = f.elements[campo]; if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
  };
  f.addEventListener('input', (e) => { e.target.removeAttribute('aria-invalid'); err.textContent = ''; });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    [...f.elements].forEach((el) => el.removeAttribute && el.removeAttribute('aria-invalid'));
    const v = (n) => (f.elements[n].value || '').trim();
    if (!v('nome')) return sbagliato('nome', 'scrivi il tuo nome.');
    if (!v('cognome')) return sbagliato('cognome', 'scrivi il tuo cognome.');
    if (v('telefono').replace(/\D/g, '').length < 8) return sbagliato('telefono', 'controlla il numero di telefono.');
    if (v('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email'))) return sbagliato('email', 'controlla la mail.');
    const persone = parseInt(v('persone'), 10);
    if (!(persone >= 1 && persone <= 60)) return sbagliato('persone', 'quante persone siete? da 1 a 60.');
    if (!v('fascia')) return sbagliato('fascia', 'indica la fascia d\'età del gruppo.');
    if (!f.elements.informativa.checked) return sbagliato('informativa', 'serve l\'ok sull\'informativa privacy.');
    btn.disabled = true; btn.textContent = 'invio…';
    const r = await zcApi({
      azione: 'capodanno', nome: v('nome'), cognome: v('cognome'), telefono: v('telefono'), email: v('email'),
      formule: [...f.querySelectorAll('input[name=formule]:checked')].map((i) => i.value), persone, fascia: v('fascia'), navetta: f.elements.navetta.checked,
      messaggio: v('messaggio'), informativa: true, sito: v('sito'),
    });
    btn.disabled = false; btn.textContent = 'richiedi informazioni.';
    if (r && r.ok) return esito('richiesta ricevuta. 🔥', 'ti scriviamo noi, su whatsapp o per telefono, con disponibilità e come prenotare.\nse è urgente chiamaci: 351 857 5000.');
    const m = { campi: 'controlla nome e cognome.', telefono: 'controlla il numero di telefono.', email: 'controlla la mail.', informativa: 'serve l\'ok sull\'informativa privacy.', non_attivo: 'il modulo non è ancora attivo: chiamaci al 351 857 5000.' };
    err.textContent = (r && m[r.errore]) || 'qualcosa non ha funzionato. riprova tra poco o chiamaci al 351 857 5000.';
  });
})();
