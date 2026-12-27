/**
 * Zonacalda: lista d'attesa, inviti e porta.
 *
 * Questo script va incollato in un Foglio Google (Estensioni → Apps Script)
 * e pubblicato come "App web". Le istruzioni sono in apps-script/ISTRUZIONI.md.
 *
 * I dati personali restano SOLO nel Foglio Google. Il sito pubblico non li contiene.
 */

// ---------------------------------------------------------------- impostazioni
const SERATA = {
  dataISO: '2026-12-26',             // giorno della serata (per calcolare l'età)
  etaMinima: 23,                     // per entrare alla serata
  etaIscrizione: 23,                 // per iscriversi alla lista (come per entrare: sotto i 23 la richiesta non viene salvata)
  chiusuraLista: '2026-12-25T00:00:00+01:00',  // da qui la lista pista si chiude da sola e il backstage passa a etaBackstage
  backstageAperto: false,             // fuori dalle serate le prenotazioni dalla pagina /backstage sono chiuse: alla prossima serata metti true
  etaBackstage: 23,                  // età minima del backstage dopo la chiusura della lista (per questa serata resta 23)
  capienza: 9999,                    // totale, staff compreso. TEST senza limiti: dopo il test rimetti 550
  staffPrevisto: 20,
  confermeMax: 9999,                 // oltre questo numero: "posti finiti.". TEST senza limiti: dopo il test rimetti 500
  // gli inviti NON scadono: si possono accettare fino alla serata. niente date di scadenza, né nel foglio né nei messaggi.
  garantitoFino: '2026-12-27T00:30:00+01:00',
  sito: 'https://zonacaldaclubuse.it/',
};

// ---------------------------------------------------------------- testi delle mail
// Potete cambiarli qui. {nome} = nome della persona.
const MAIL = {
  mittente: 'Zonacalda 😈',
  rispondiA: 'info@zonacaldaclubuse.it',
  logo: 'https://zonacaldaclubuse.it/assets/zonacalda-logo-mail.png',
  invito: {
    oggetto: 'da zona calda, sei dei nostri. 😈',
    titolo: '{nome}, sei da zona calda.',
    righe: ['ti abbiamo scelto. sat 26.12 · 23:30', '*‼️ ORA CONFERMA IL TUO INVITO CLICCANDO IL SEGUENTE LINK ⬇️*'],
    tasto: 'confermo, ci sono.',
    sottoTasto: "senza conferma l'accesso non è garantito e l'invito passerà a qualcun'altro.",
    conLuogo: true,
    sotto: 'invito personale: vale solo per te. porta un documento. 23+.',
  },
  riserva: {
    oggetto: 'si è liberato un posto. 😈',
    titolo: '{nome}, si è liberato un posto.',
    righe: ['stasera.', '*‼️ ORA CONFERMA IL TUO INVITO CLICCANDO IL SEGUENTE LINK ⬇️*'],
    tasto: 'confermo, ci sono.',
    sottoTasto: "senza conferma l'accesso non è garantito e l'invito passerà a qualcun'altro.",
    conLuogo: true,
    sotto: 'invito personale: vale solo per te. porta un documento. 23+.',
  },
  sollecito: {
    oggetto: 'ti stiamo aspettando. 😈',
    titolo: '{nome}, il tuo posto ti aspetta.',
    righe: ['sat 26.12 · 23:30', '*‼️ CONFERMA ORA IL TUO INVITO CLICCANDO IL SEGUENTE LINK ⬇️*'],
    tasto: 'confermo, ci sono.',
    sottoTasto: "senza conferma l'accesso non è garantito e l'invito passerà a qualcun'altro.",
    conLuogo: true,
    sotto: 'invito personale: vale solo per te. porta un documento. 23+.',
  },
  nonInvitatiProssime: {
    oggetto: 'zonacalda.',
    titolo: 'questa volta no.',
    righe: ['sei in lista per la prossima. 😈'],
  },
  conferma: {
    oggetto: 'ci vediamo. 😈',
    titolo: '{nome}, ci vediamo.',
    righe: ['sat 26.12 · 23:30', 'ingresso garantito fino alle 00:30.'],
    tasto: 'il tuo invito',
    sotto: 'mostra questo QR all\'ingresso con un documento. vale solo per te. 23+.',
  },
  nonInvitati: {
    oggetto: 'zonacalda.',
    titolo: 'questa volta no.',
    righe: ['grazie per esserti messo in lista. 😈'],
  },
  piede: 'ricevi questa mail perché ti sei messo in lista su zonacaldaclubuse.it.',
};

const FOGLIO = 'iscritti';
// l'ordine si può cambiare: "Prepara / riordina il foglio" sposta i dati sotto le intestazioni giuste
const COL = [
  'nome', 'cognome', 'nascita', 'stato', 'telefono', 'email', 'instagram', 'note',
  'prossime_serate', 'fonte', 'creato', 'invitato_il', 'scade_il', 'risposto_il',
  'entrato_il', 'wa_inviato', 'whatsapp', 'id', 'token',
];
const STATI = ['in lista', 'da invitare', 'invitato', 'confermato', 'rifiutato', 'scaduto', 'entrato', 'escluso'];
const C = Object.fromEntries(COL.map((n, i) => [n, i]));   // indice di colonna (da 0)

// staff: l'organizzatore scrive nome e cognome di chi è abilitato; il resto lo compila la pagina /staff
const FOGLIO_STAFF = 'staff';
const COL_STAFF = ['nome', 'cognome', 'stato', 'telefono', 'registrato_il', 'entrato_il', 'note', 'id', 'token', 'wa_inviato'];
const STATI_STAFF = ['abilitato', 'registrato', 'entrato', 'escluso'];
const CS = Object.fromEntries(COL_STAFF.map((n, i) => [n, i]));

// backstage: si prenota dalla pagina /backstage; l'organizzatore mette "confermato" e manda il pass d'oro (si paga in struttura)
const FOGLIO_BACKSTAGE = 'backstage';
const POSTI_BACKSTAGE = 9999;                                // TEST senza limiti: dopo il test rimetti 60 (posti del backstage, fissi per tutte le serate)
const COL_BK = ['nome', 'cognome', 'nascita', 'stato', 'pagato', 'telefono', 'note', 'creato', 'confermato_il', 'entrato_il', 'wa_inviato', 'id', 'token'];
const STATI_BK = ['richiesta', 'confermato', 'entrato', 'annullato'];
const CB = Object.fromEntries(COL_BK.map((n, i) => [n, i]));

// ---------------------------------------------------------------- web app
function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, errore: 'richiesta' }); }
  // le novità della porta (chi è entrato dagli altri telefoni) si leggono dalla cache: niente lucchetto, niente foglio
  if (req.azione === 'porta' && req.op === 'novita') {
    try { return out_(novitaPorta_(req)); } catch (err) { console.error(err); return out_({ ok: false, errore: 'interno' }); }
  }
  // "la lista è aperta?" la chiede ogni persona che apre la pagina: legge una sola impostazione, non deve mettersi in fila dietro chi si sta iscrivendo
  if (req.azione === 'lista') {
    try { return out_({ ok: true, aperta: listaAperta_() }); } catch (err) { console.error(err); return out_({ ok: false, errore: 'interno' }); }
  }
  // la regia che legge soltanto (numeri, nomi, elenchi) non aspetta il lucchetto: non resta in coda dietro a chi sta confermando
  if (req.azione === 'regia' && (!req.op || ['nomi', 'invii', 'backstage', 'passlista', 'ricerca'].indexOf(req.op) >= 0)) {
    try {
      SOLO_LETTURA_ = true; DA_COMPLETARE_ = false;
      const letto = regia_(req);
      SOLO_LETTURA_ = false;
      if (!DA_COMPLETARE_) return out_(letto);            // se c'è una riga backstage da completare si rifà sotto, con il lucchetto
    } catch (err) { SOLO_LETTURA_ = false; console.error(err); return out_({ ok: false, errore: 'interno' }); }
  }
  const lock = LockService.getScriptLock();
  // troppe richieste insieme: invece della pagina d'errore di Google (che il sito leggeva come "nessuna connessione")
  // risponde "occupato", senza aver fatto niente; il sito riprova da solo
  try { lock.waitLock(25000); } catch (err) { return out_({ ok: false, errore: 'occupato' }); }
  DOPO_ = [];
  let ris;
  try {
    switch (req.azione) {
      case 'iscrivi':  ris = iscrivi_(req); break;
      case 'invito':   ris = leggiInvito_(req.token); break;
      case 'conferma': ris = rispondi_(req.token, true); break;
      case 'rifiuta':  ris = rispondi_(req.token, false); break;
      case 'porta':    ris = porta_(req); break;
      case 'regia':    ris = regia_(req); break;
      case 'lista':    ris = { ok: true, aperta: listaAperta_() }; break;
      case 'staff':    ris = registraStaff_(req); break;
      case 'backstage': ris = prenotaBackstage_(req); break;
      case 'capodanno': ris = richiestaCapodanno_(req); break;
      case 'pass':     ris = leggiPass_(req.token); break;
      default:         ris = { ok: false, errore: 'azione' };
    }
  } catch (err) {
    console.error(err);
    ris = { ok: false, errore: 'interno' };
  } finally {
    lock.releaseLock();
  }
  // telegram e mail partono dopo aver lasciato il lucchetto: gli altri non aspettano
  const dopo = DOPO_; DOPO_ = null;
  dopo.forEach((fn) => { try { fn(); } catch (err) { console.error('dopo', err); } });
  return out_(ris);
}

let DOPO_ = null;                                         // lavori lenti da fare a lucchetto lasciato (solo dentro doPost)
let SOLO_LETTURA_ = false, DA_COMPLETARE_ = false;
function dopo_(fn) { if (DOPO_) DOPO_.push(fn); else fn(); }

const VERSIONE = 'serata-30l';                 // si legge aprendo l'indirizzo /exec nel browser

function doGet() {
  return out_({ ok: true, servizio: 'zonacalda', versione: VERSIONE });
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------- lista d'attesa
function iscrivi_(r) {
  // lista chiusa (serata finita): chi lascia i dati "per la prossima volta" si salva lo stesso, già pronto per quando riapre
  const aperta = listaAperta_();
  if (!aperta && r.prossima !== true) return { ok: false, errore: 'chiusa' };
  const perProssima = r.prossima === true || !aperta;      // dal tasto "vuoi esserci la prossima volta?" vale sempre come "prossima serata", anche se la lista è ancora aperta
  if (r.sito) return { ok: true };                       // campo trappola per i bot: fingiamo che sia andata

  const nome = pulisci_(r.nome, 60), cognome = pulisci_(r.cognome, 60);
  const email = pulisci_(r.email, 120).toLowerCase();
  const telefono = normalizzaTelefono_(r.telefono);
  const nascita = pulisci_(r.nascita, 10);
  const instagram = pulisci_(r.instagram, 40).replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
  const fonte = pulisci_(r.fonte, 30).replace(/[^a-z0-9-]/gi, '');

  if (!nome || !cognome) return { ok: false, errore: 'campi' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, errore: 'email' };
  if (telefono.replace(/\D/g, '').length < 8) return { ok: false, errore: 'telefono' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascita)) return { ok: false, errore: 'nascita' };
  if (r.informativa !== true) return { ok: false, errore: 'informativa' };

  // dai 23 anni si può chiedere; chi ha meno non viene salvato
  const alGiorno = perProssima ? Utilities.formatDate(new Date(), 'Europe/Rome', 'yyyy-MM-dd') : SERATA.dataISO;   // per la prossima serata (data ancora ignota) l'età è quella di oggi
  const eta = eta_(nascita, alGiorno);
  if (!(eta >= 0) || eta > 99) return { ok: false, errore: 'nascita' };
  if (eta < SERATA.etaIscrizione) return { ok: false, errore: 'eta' };      // chi è più giovane non viene salvato

  const sh = foglio_();
  const righe = dati_(sh);
  const cifre = (v) => String(v || '').replace(/\D/g, '').replace(/^39(?=3\d{8,9}$)/, '');
  if (righe.some((x) => String(x[C.email]).toLowerCase() === email || cifre(x[C.telefono]) === cifre(telefono))) {
    return { ok: true, gia: true };
  }

  // blacklist: chi è stato eliminato dalla regia in passato non va tra gli iscritti né tra gli invitabili.
  // la richiesta si salva come "escluso" (non compare nella regia, non si invita), la persona non lo sa
  const bl = cercaBlacklist_(nome, cognome, telefono, email);
  if (bl && bl.tipo !== 'nome') {
    const rb = new Array(COL.length).fill('');
    rb[C.creato] = new Date(); rb[C.id] = Utilities.getUuid().slice(0, 8);
    rb[C.nome] = nome; rb[C.cognome] = cognome; rb[C.nascita] = "'" + nascita; rb[C.email] = email;
    rb[C.telefono] = "'" + telefono; rb[C.instagram] = instagram ? '@' + instagram : '';
    rb[C.fonte] = fonte; rb[C.prossime_serate] = perProssima ? 'sì' : 'no';
    rb[C.stato] = 'escluso'; rb[C.note] = 'blacklist (' + bl.tipo + ' già in blacklist)';
    sh.appendRow(rb);
    accoda_('blacklist', (nome + ' ' + cognome).toLowerCase() + ', ' + eta + ' anni', 'salvata come esclusa: non compare in regia e non si invita');
    return { ok: true };
  }
  const omonimo = bl && bl.tipo === 'nome';             // stesso nome e cognome di uno in blacklist, ma telefono e mail diversi: si registra, con un avviso

  // chi è già nel backstage e chiede la pista: prima gli si chiede se vuole rinunciare alla prenotazione
  let rinunciaBk = null;
  if (!perProssima) {
    const bk = datiBk_();
    const i = bk.findIndex((x) => x[CB.nome] && x[CB.stato] !== 'annullato' && cifre(x[CB.telefono]) === cifre(telefono));
    if (i >= 0) {
      const b = bk[i];
      if (b[CB.pagato]) return { ok: false, errore: 'backstage_pagato' };            // già pagato: niente rinuncia da sito, si sistema a voce
      if (r.rinunciaBackstage !== true) return { ok: false, errore: 'gia_backstage', stato: String(b[CB.stato] || 'richiesta') };
      rinunciaBk = { riga: i + 2, note: String(b[CB.note] || '') };
    }
  }

  if (rinunciaBk) {
    const shb = foglioBk_();
    shb.getRange(rinunciaBk.riga, CB.stato + 1).setValue('annullato');
    shb.getRange(rinunciaBk.riga, CB.note + 1).setValue(aggiungiNota_(rinunciaBk.note, 'rinuncia dal sito: ha scelto la lista pista'));
    accoda_('backstage', (nome + ' ' + cognome).toLowerCase() + ' ha rinunciato al backstage',
      'ha chiesto la lista pista · posti backstage occupati: ' + (datiBk_().filter((y) => y[CB.nome] && y[CB.stato] !== 'annullato').length) + ' / ' + POSTI_BACKSTAGE);
  }

  const riga = new Array(COL.length).fill('');
  riga[C.creato] = new Date();
  riga[C.id] = Utilities.getUuid().slice(0, 8);
  riga[C.nome] = nome;
  riga[C.cognome] = cognome;
  riga[C.nascita] = "'" + nascita;          // l'apostrofo tiene la data come testo (il foglio la trasformerebbe)
  riga[C.email] = email;
  riga[C.telefono] = "'" + telefono;        // e tiene il + del prefisso
  riga[C.instagram] = instagram ? '@' + instagram : '';
  riga[C.fonte] = fonte;
  riga[C.prossime_serate] = r.prossime === true || perProssima ? 'sì' : 'no';
  riga[C.stato] = 'in lista';
  if (eta < SERATA.etaMinima) riga[C.note] = 'meno di ' + SERATA.etaMinima + ' anni (' + eta + ')';
  if (omonimo) riga[C.note] = aggiungiNota_(riga[C.note], 'stesso nome di una persona in blacklist (' + bl.nome + ' ' + bl.cognome + '): controlla che non sia lei');
  if (perProssima) riga[C.note] = aggiungiNota_(riga[C.note], 'iscritto per la prossima serata (dal sito, "vuoi esserci la prossima volta?")');
  sh.appendRow(riga);
  accodaDoppioni_('lista', nome, cognome, telefono, email);
  accoda_('lista', (nome + ' ' + cognome).toLowerCase() + ', ' + eta + ' anni' + (eta < SERATA.etaMinima ? ' (meno di ' + SERATA.etaMinima + ')' : ''),
    (omonimo ? '⚠️ stesso nome di una persona in blacklist: controlla\n' : '') + 'in lista in tutto: ' + (righe.filter((x) => (x[C.nome] || x[C.cognome]) && x[C.stato] !== 'escluso').length + 1) + '\n' + contiPista_(righe));   // come la regia: senza gli esclusi
  return { ok: true };
}

function listaAperta_() {
  if (Date.now() >= Date.parse(SERATA.chiusuraLista)) return false;   // chiusura automatica a mezzanotte
  return PropertiesService.getScriptProperties().getProperty('LISTA') === 'aperta';
}

// età minima del backstage: 23 fino alla chiusura della lista, poi 25
function etaMinBackstage_() {
  return Date.now() >= Date.parse(SERATA.chiusuraLista) ? SERATA.etaBackstage : SERATA.etaMinima;
}

// ---------------------------------------------------------------- invito
function leggiInvito_(token) {
  const t = trova_(token);
  if (!t) return { ok: false, errore: 'invito' };
  scadiSeServe_(t);
  const x = t.riga;
  const ris = {
    ok: true,
    stato: x[C.stato],
    nome: x[C.nome],
    scade: null,                                       // gli inviti non scadono
    garantitoFino: SERATA.garantitoFino,
  };
  if (x[C.stato] === 'confermato') {
    ris.cognome = x[C.cognome];
    ris.luogo = PropertiesService.getScriptProperties().getProperty('LUOGO') || 'via dei prati 4, civitavecchia';
  }
  return ris;
}

// "confermati da entrare: X · invitati non confermati: Y" (righe = dati del foglio iscritti)
function contiPista_(righe) {
  const n = (st) => righe.filter((y) => y[C.stato] === st).length;
  return 'confermati da entrare: ' + n('confermato') + ' · invitati non confermati: ' + n('invitato');
}

function rispondi_(token, si) {
  const t = trova_(token);
  if (!t) return { ok: false, errore: 'invito' };
  scadiSeServe_(t);
  const x = t.riga;
  if (x[C.stato] !== 'invitato') return leggiInvito_(token);   // già risposto o scaduto: restituisce lo stato attuale
  if (si) {
    const confermati = dati_(t.sh).filter((y) => y[C.stato] === 'confermato' || y[C.stato] === 'entrato').length;
    if (confermati >= SERATA.confermeMax) return { ok: false, errore: 'pieno' };
  }
  const inCoda = si && String(x[C.email]).trim() && accodaMail_('c', x);
  const campiRisposta = { stato: si ? 'confermato' : 'rifiutato', risposto_il: new Date() };
  if (inCoda) campiRisposta.note = aggiungiNota_(x[C.note], 'conferma da inviare');    // la toglie la mail quando parte; se resta, c'è il menu per rimandarla
  scrivi_(t, campiRisposta);
  if (si && !inCoda) dopo_(() => mandaConferma_(t));
  if (telegramAttivo_()) {
    const tutti = dati_(t.sh);
    const eta = eta_(dataISO_(x[C.nascita]), SERATA.dataISO);
    const chi = (x[C.nome] + ' ' + x[C.cognome]).toLowerCase() + (eta >= 0 && eta < 100 ? ', ' + eta + ' anni' : '');
    const testo = (si ? '✅ ha confermato: ' : '❌ ha rifiutato: ') + chi + '\n' + contiPista_(tutti);
    dopo_(() => tg_(testo));
  }
  return leggiInvito_(token);
}

// Gli inviti non scadono più. Chi nel foglio risulta ancora "scaduto" torna "invitato" appena apre il suo link.
function scadiSeServe_(t) {
  const x = t.riga;
  if (x[C.stato] === 'scaduto' && x[C.token]) scrivi_(t, { stato: 'invitato', scade_il: '' });
}

// ---------------------------------------------------------------- porta
// Accesso con PIN e poi con una chiave di sessione: chi è già dentro non viene bloccato
// se qualcun altro sbaglia il PIN. Il blocco (10 errori → 10 minuti) vale solo per chi prova a entrare.
function accesso_(r, chiave, pinGiusto) {
  const cache = CacheService.getScriptCache();
  const sess = String(r.sessione || '');
  if (pinGiusto && /^[a-f0-9]{32}$/.test(sess) && cache.get(chiave + '_s_' + sess) === pinGiusto) {
    cache.put(chiave + '_s_' + sess, pinGiusto, 21600);              // si rinnova a ogni uso (massimo 6 ore)
    return { ok: true };
  }
  const errori = Number(cache.get(chiave + '_errori') || 0);
  if (errori >= 10) return { ok: false, errore: 'bloccato' };
  if (!pinGiusto || String(r.pin) !== pinGiusto) {
    cache.put(chiave + '_errori', String(errori + 1), 600);
    return { ok: false, errore: 'pin' };
  }
  const nuova = Utilities.getUuid().replace(/-/g, '');
  cache.put(chiave + '_s_' + nuova, pinGiusto, 21600);
  return { ok: true, sessione: nuova };
}

function porta_(r) {
  const a = accesso_(r, 'porta', PropertiesService.getScriptProperties().getProperty('PIN'));
  if (!a.ok) return a;
  const out = portaLavoro_(r);
  if (a.sessione) out.sessione = a.sessione;
  return out;
}

// ultimi ingressi (al massimo 600) in cache, per tenere allineati i telefoni della porta
function segnaNovita_(id) {
  try {
    const cache = CacheService.getScriptCache();
    const v = JSON.parse(cache.get('porta_novita') || '[]');
    v.push([String(id), Utilities.formatDate(new Date(), 'Europe/Rome', 'HH:mm'), Date.now()]);
    cache.put('porta_novita', JSON.stringify(v.slice(-600)), 21600);
  } catch (err) { console.error('novita', err); }
}

function novitaPorta_(r) {
  const a = accesso_(r, 'porta', PropertiesService.getScriptProperties().getProperty('PIN'));
  if (!a.ok) return a;
  const da = Number(r.da) || 0;
  const v = JSON.parse(CacheService.getScriptCache().get('porta_novita') || '[]');
  const out = { ok: true, adesso: Date.now(), entrati: v.filter((x) => x[2] > da) };
  if (a.sessione) out.sessione = a.sessione;
  return out;
}

function portaLavoro_(r) {
  const props = PropertiesService.getScriptProperties();
  const sh = foglio_();
  const righe = dati_(sh);
  const staff = Number(props.getProperty('STAFF_DENTRO') || 0);

  if (r.op === 'staff') {
    const n = Math.max(0, staff + (r.delta > 0 ? 1 : -1));
    props.setProperty('STAFF_DENTRO', String(n));
    return { ok: true, conteggi: conteggi_(righe, n) };
  }
  if (r.op === 'ospite') {                              // chi arriva senza invito: la porta lo aggiunge e lo fa entrare, segnato come "senza invito"
    const c0 = conteggi_(righe, staff);
    const id = /^p[a-f0-9]{7}$/.test(String(r.id || '')) ? String(r.id) : 'p' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
    const gia = righe.find((y) => String(y[C.id]) === id);                    // il telefono può rimandare la stessa richiesta: niente doppioni
    if (gia) return { ok: true, persona: scheda_(gia), conteggi: c0 };
    if (c0.dentro >= SERATA.capienza) return { ok: false, errore: 'pieno', conteggi: c0 };
    const nome = pulisci_(r.nome, 60), cognome = pulisci_(r.cognome, 60);
    const gen = r.genere === 'f' ? 'donna' : r.genere === 'm' ? 'uomo' : '';        // il pulsante della porta: donna o uomo (conta nei totali per genere)
    const eta = Number.isInteger(Number(r.eta)) && Number(r.eta) >= 14 && Number(r.eta) <= 99 && String(r.eta).trim() !== '' ? Number(r.eta) : null;
    const riga = new Array(COL.length).fill('');
    riga[C.nome] = nome || gen || 'ospite'; riga[C.cognome] = cognome || (nome ? '' : 'senza invito ' + (righe.filter((y) => y[C.fonte] === 'porta').length + 1));    // +1 alla porta: numerati, per distinguerli sul foglio
    riga[C.nascita] = eta === null ? '' : "'" + (Number(SERATA.dataISO.slice(0, 4)) - eta) + '-01-01';
    riga[C.stato] = 'entrato'; riga[C.fonte] = 'porta'; riga[C.prossime_serate] = 'no';
    riga[C.note] = 'entrato senza invito (aggiunto alla porta)' + (gen && !nome ? ' · ' + gen : '') + (eta === null ? '' : ' (età indicata: ' + eta + ')');
    riga[C.creato] = new Date(); riga[C.entrato_il] = new Date();
    riga[C.id] = id;
    sh.appendRow(riga);
    segnaNovita_(id);
    const nuova = riga.slice(); nuova[C.nascita] = eta === null ? '' : (Number(SERATA.dataISO.slice(0, 4)) - eta) + '-01-01';
    return { ok: true, persona: scheda_(nuova), conteggi: conteggi_(righe.concat([nuova]), staff) };
  }
  if (r.op === 'cerca') {
    const q = String(r.q || '').trim().toLowerCase();
    if (q.length < 2) return { ok: true, persone: [], conteggi: conteggi_(righe, staff) };
    const persone = righe.map((x, i) => ({ x, i }))
      .filter(({ x }) => (x[C.nome] + ' ' + x[C.cognome]).toLowerCase().includes(q) ||
                         (x[C.cognome] + ' ' + x[C.nome]).toLowerCase().includes(q))
      .slice(0, 12)
      .map(({ x }) => scheda_(x));
    return { ok: true, persone, conteggi: conteggi_(righe, staff) };
  }
  if (r.op === 'elenco') {
    // tutti gli invitati, per cercarli sul telefono della porta senza aspettare il foglio
    const st = datiStaff_(), bk = datiBk_();               // una lettura per scheda, poi si riusano anche per i conteggi
    const persone = righe.filter((x) => x[C.token]).map((x) => Object.assign(scheda_(x), { token: String(x[C.token]) }))
      .concat(st.filter((x) => x[CS.token] && x[CS.stato] !== 'abilitato').map((x) => Object.assign(schedaStaff_(x), { token: String(x[CS.token]) })))
      .concat(bk.filter((x) => x[CB.token] && x[CB.stato] !== 'richiesta').map((x) => Object.assign(schedaBk_(x), { token: String(x[CB.token]) })));
    return { ok: true, persone, conteggi: conteggi_(righe, staff, bk, st) };
  }
  if (r.op === 'qr') {
    const x = righe.find((y) => y[C.token] && String(y[C.token]) === String(r.token || ''));
    const s = x ? null : datiStaff_().find((y) => y[CS.token] && String(y[CS.token]) === String(r.token || ''));
    const b = x || s ? null : datiBk_().find((y) => y[CB.token] && String(y[CB.token]) === String(r.token || ''));
    return { ok: true, persona: x ? scheda_(x) : s ? schedaStaff_(s) : b ? schedaBk_(b) : null, conteggi: conteggi_(righe, staff) };
  }
  // i codici della lista sono 8 caratteri a caso e possono iniziare per "b": se non è nel backstage si cerca tra gli ospiti, più sotto
  const sh3 = r.op === 'entra' && /^b/.test(String(r.id)) ? foglioBk_() : null;
  const bb = sh3 ? datiBk_() : [];
  const iBk = bb.findIndex((y) => String(y[CB.id]) === String(r.id));
  if (iBk >= 0) {                                              // backstage con il pass d'oro
    const i = iBk;
    const x = bb[i];
    if (x[CB.stato] === 'entrato') return { ok: false, errore: 'gia_entrato', persona: schedaBk_(x), conteggi: conteggi_(righe, staff) };
    if (x[CB.stato] !== 'confermato') return { ok: false, errore: 'persona', conteggi: conteggi_(righe, staff) };
    const c = conteggi_(righe, staff);
    if (c.dentro >= SERATA.capienza) return { ok: false, errore: 'pieno', persona: schedaBk_(x), conteggi: c };
    scriviBk_(sh3, i, { stato: 'entrato', entrato_il: new Date() }, x);
    segnaNovita_(x[CB.id]);
    if (telegramAttivo_()) {                                  // avviso su Telegram: è entrato un backstage (a lucchetto lasciato)
      const eta = eta_(dataISO_(x[CB.nascita]), SERATA.dataISO);
      const entrati = bb.filter((y) => y[CB.stato] === 'entrato').length, attesi = bb.filter((y) => y[CB.stato] === 'confermato' || y[CB.stato] === 'entrato').length;
      const testoBk = '🍾 entrato in backstage: ' + (x[CB.nome] + ' ' + x[CB.cognome]).toLowerCase() + (eta >= 0 && eta < 100 ? ', ' + eta + ' anni' : '') +
        '\nbackstage dentro: ' + entrati + ' su ' + attesi;
      dopo_(() => tg_(testoBk));
    }
    return { ok: true, persona: schedaBk_(x), conteggi: conteggi_(righe, staff) };
  }
  if (r.op === 'entra' && /^s/.test(String(r.id))) {           // staff con il pass
    const sh2 = foglioStaff_();
    const ss = sh2 ? datiStaff_() : [];
    const i = ss.findIndex((y) => String(y[CS.id]) === String(r.id));
    if (i < 0) return { ok: false, errore: 'persona' };
    const x = ss[i];
    if (x[CS.stato] === 'entrato') return { ok: false, errore: 'gia_entrato', persona: schedaStaff_(x), conteggi: conteggi_(righe, staff) };
    if (x[CS.stato] !== 'registrato') return { ok: false, errore: 'persona', conteggi: conteggi_(righe, staff) };
    const c = conteggi_(righe, staff);
    if (c.dentro >= SERATA.capienza) return { ok: false, errore: 'pieno', persona: schedaStaff_(x), conteggi: c };
    scriviStaff_(sh2, i, { stato: 'entrato', entrato_il: new Date() }, x);
    segnaNovita_(x[CS.id]);
    return { ok: true, persona: schedaStaff_(x), conteggi: conteggi_(righe, staff) };
  }
  if (r.op === 'entra') {
    const i = String(r.id || '').trim() ? righe.findIndex((y) => String(y[C.id]) === String(r.id)) : -1;   // il foglio può aver trasformato un codice di sole cifre in numero
    if (i < 0) return { ok: false, errore: 'persona' };
    const x = righe[i];
    if (x[C.stato] === 'entrato') return { ok: false, errore: 'gia_entrato', persona: scheda_(x), conteggi: conteggi_(righe, staff) };
    const c = conteggi_(righe, staff);
    if (c.dentro >= SERATA.capienza) return { ok: false, errore: 'pieno', persona: scheda_(x), conteggi: c };
    if (x[C.stato] !== 'confermato' && !r.forza) return { ok: false, errore: 'non_confermato', persona: scheda_(x), conteggi: c };
    const t = { sh, n: i + 2, riga: x };
    scrivi_(t, { stato: 'entrato', entrato_il: new Date(), note: r.forza ? aggiungiNota_(x[C.note], 'fatto entrare senza conferma') : x[C.note] });
    segnaNovita_(x[C.id]);
    return { ok: true, persona: scheda_(x), conteggi: conteggi_(righe, staff) };
  }
  return { ok: true, conteggi: conteggi_(righe, staff) };
}

function scheda_(x) {
  return {
    id: String(x[C.id]), nome: x[C.nome], cognome: x[C.cognome],
    eta: eta_(dataISO_(x[C.nascita]), SERATA.dataISO),
    nascita: dataISO_(x[C.nascita]),
    stato: x[C.stato],
    entrato: x[C.entrato_il] ? Utilities.formatDate(new Date(x[C.entrato_il]), 'Europe/Rome', 'HH:mm') : '',
  };
}

function schedaStaff_(x) {
  return {
    id: String(x[CS.id]), nome: x[CS.nome], cognome: x[CS.cognome], tipo: 'staff', stato: x[CS.stato],
    entrato: x[CS.entrato_il] ? Utilities.formatDate(new Date(x[CS.entrato_il]), 'Europe/Rome', 'HH:mm') : '',
  };
}

function schedaBk_(x) {
  return {
    id: String(x[CB.id]), nome: x[CB.nome], cognome: x[CB.cognome], tipo: 'backstage', stato: x[CB.stato],
    nascita: dataISO_(x[CB.nascita]), eta: eta_(dataISO_(x[CB.nascita]), SERATA.dataISO),
    entrato: x[CB.entrato_il] ? Utilities.formatDate(new Date(x[CB.entrato_il]), 'Europe/Rome', 'HH:mm') : '',
  };
}

function conteggi_(righe, staffAMano, bk, st) {
  bk = bk || datiBk_(); st = st || datiStaff_();         // ogni scheda del foglio si legge una volta sola (prima 2 volte: la porta era lenta)
  const n = (s) => righe.filter((x) => x[C.stato] === s).length;
  const ospiti = n('entrato') + bk.filter((x) => x[CB.stato] === 'entrato').length;   // il backstage conta come ospite
  const staff = staffAMano + st.filter((x) => x[CS.stato] === 'entrato').length;   // + chi è entrato col pass
  // attesi: chi ha l'ingresso ma non è ancora entrato, in tutto: pista confermata + backstage confermato + staff registrato
  const attesi = n('confermato') + bk.filter((x) => x[CB.stato] === 'confermato').length + st.filter((x) => x[CS.stato] === 'registrato').length;
  return { ospiti, staff, dentro: ospiti + staff, capienza: SERATA.capienza, attesi, garantitoFino: SERATA.garantitoFino };
}

// ---------------------------------------------------------------- menu del foglio
function onOpen() {
  try { const sh = SpreadsheetApp.getActive().getSheetByName(FOGLIO); if (sh) coloraIscritti_(sh); } catch (err) { console.error('colori', err); }
  SpreadsheetApp.getUi().createMenu('😈 Zonacalda')
    .addItem('1. Prepara / riordina il foglio', 'prepara')
    .addSeparator()
    .addItem('Apri la lista', 'apriLista')
    .addItem('Chiudi la lista', 'chiudiLista')
    .addSeparator()
    .addItem('Invia inviti a chi è "da invitare"', 'inviaInviti')
    .addItem('Manda la mail di invito agli inviti ancora da mandare', 'mailInvitiAperti')
    .addItem('Invia inviti di riserva', 'inviaRiserva')
    .addItem('Riapri gli inviti scaduti (non scadono più)', 'riapriInviti')
    .addItem('Rimanda gli inviti aperti (li rimette tra i "da mandare")', 'rimandaInviti')
    .addItem('Mail in coda: manda ora', 'codaMailOra')
    .addItem('Manda le mail di conferma non partite', 'rimandaConferme')
    .addItem('Avvisa chi non è stato invitato', 'avvisaNonInvitati')
    .addSeparator()
    .addItem('Imposta PIN della porta', 'impostaPin')
    .addItem('Imposta PIN della regia (solo tuo)', 'impostaPinRegia')
    .addItem('Imposta il luogo (lo vede solo chi conferma)', 'impostaLuogo')
    .addItem('Azzera contatore staff', 'azzeraStaff')
    .addItem('Prepara il foglio staff', 'preparaStaff')
    .addItem('Pannello pass staff WhatsApp', 'pannelloStaff')
    .addSeparator()
    .addItem('Prepara il foglio backstage', 'preparaBackstage')
    .addItem('Pannello pass backstage WhatsApp', 'pannelloBackstage')
    .addSeparator()
    .addItem('Sollecita i non confermati (rimanda la mail)', 'sollecitaInvitati')
    .addItem('Sollecita i non confermati (solo SMS, senza mail)', 'sollecitaSms')
    .addItem('Pannello invii WhatsApp', 'pannelloWhatsApp')
    .addSeparator()
    .addItem('Riepilogo', 'riepilogo')
    .addItem('FINE SERATA: riepilogo e cancella tutti i dati', 'fineSerata')
    .addItem('Notifiche iscrizioni: accendi', 'notificheAccese')
    .addItem('Manda subito i riepiloghi in attesa', 'mandaRiepiloghiOra')
    .addItem('Collega Brevo (mail)', 'collegaBrevo')
    .addItem('Brevo: manda una mail di prova', 'provaBrevo')
    .addItem('Mail di prova ai clienti (invito + conferma) a me', 'provaMailClienti')
    .addItem('Scollega Brevo (torna a Gmail)', 'scollegaBrevo')
    .addItem('Collega SMS Brevo (accendi)', 'collegaSms')
    .addItem('SMS Brevo: manda una prova', 'provaSms')
    .addItem('SMS Brevo: rimanda gli SMS d\'invito mancanti', 'rimandaSmsMancanti')
    .addItem('SMS Brevo: manda il pass ai backstage confermati', 'mandaSmsBackstageMancanti')
    .addItem('SMS Brevo: stato e crediti', 'statoSms')
    .addItem('SMS Brevo: spegni', 'spegniSms')
    .addItem('Blacklist: apri la scheda', 'blacklistApri')
    .addItem('Blacklist: aggiungi gli esclusi di adesso', 'blacklistImporta')
    .addItem('Collega Telegram', 'collegaTelegram')
    .addItem('Telegram: manda una prova', 'provaTelegram')
    .addItem('Scollega Telegram', 'scollegaTelegram')
    .addItem('Notifiche iscrizioni: spegni', 'notificheSpente')
    .addToUi();
}

function prepara() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(FOGLIO) || ss.insertSheet(FOGLIO);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);                                  // niente iscrizioni dal sito mentre sposto le colonne
  let spostate;
  try { spostate = riordina_(ss, sh); } finally { lock.releaseLock(); }
  sh.setFrozenRows(1);
  const regola = SpreadsheetApp.newDataValidation().requireValueInList(STATI, true).build();
  sh.getRange(2, C.stato + 1, sh.getMaxRows() - 1, 1).setDataValidation(regola);
  sh.hideColumns(C.id + 1, 2);                           // id e token: servono allo script, non a te
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('scadiInviti').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('elaboraCodaMail').timeBased().everyMinutes(1).create();
  try { CacheService.getScriptCache().remove('coda_lavoro'); } catch (err) { console.error(err); }
  coloraIscritti_(sh);
  SpreadsheetApp.getUi().alert(spostate
    ? 'Colonne riordinate (' + spostate.n + ' iscritti). Una copia di prima è nel foglio "' + spostate.copia + '": quando hai controllato puoi cancellarla.'
    : 'Foglio pronto. Ora imposta il PIN della porta dal menu 😈 Zonacalda.');
}

// Rimette ogni dato sotto la sua intestazione, nell'ordine di COL. Prima fa una copia del foglio.
function riordina_(ss, sh) {
  if (senzaIntestazione_(sh)) { sh.insertRowBefore(1); sh.getRange(1, 1, 1, COL.length).setValues([COL]).setFontWeight('bold'); formatiColonne_(sh); return null; }   // senza intestazione: non si scrive sopra la prima persona
  const n = sh.getLastRow(), m = Math.max(sh.getLastColumn(), COL.length);
  const testa = n ? sh.getRange(1, 1, 1, m).getValues()[0].map((h) => String(h).trim()) : [];
  const giaInOrdine = COL.every((k, i) => testa[i] === k);
  if (n < 2 || giaInOrdine) {
    sh.getRange(1, 1, 1, COL.length).setValues([COL]).setFontWeight('bold');
    formatiColonne_(sh);
    return null;
  }
  const mancano = COL.filter((k) => !testa.includes(k) && !['wa_inviato', 'whatsapp', 'note'].includes(k));
  if (mancano.length) throw new Error('Intestazioni che non riconosco nel foglio (mancano: ' + mancano.join(', ') + '). Non ho toccato niente.');
  const copia = sh.copyTo(ss).setName(FOGLIO + ' prima del riordino ' + Utilities.formatDate(new Date(), 'Europe/Rome', 'dd-MM HH.mm'));
  const vecchie = sh.getRange(2, 1, n - 1, m).getValues();
  const righe = vecchie.map((r) => COL.map((k) => {
    const i = testa.indexOf(k);
    let v = i < 0 ? '' : r[i];
    if (k === 'nascita' && v instanceof Date) v = Utilities.formatDate(v, 'Europe/Rome', 'yyyy-MM-dd');
    return ['nascita', 'telefono', 'id', 'token'].includes(k) && v !== '' ? "'" + String(v).replace(/^'/, '') : v;
  }));
  sh.showColumns(1, sh.getMaxColumns());
  const tutto = sh.getRange(1, 1, sh.getMaxRows(), m);
  tutto.clearContent(); tutto.clearDataValidations(); tutto.clearFormat();
  sh.getRange(1, 1, 1, COL.length).setValues([COL]).setFontWeight('bold');
  formatiColonne_(sh);
  sh.getRange(2, 1, righe.length, COL.length).setValues(righe);
  return { n: righe.length, copia: copia.getName() };
}

function formatiColonne_(sh) {
  ['nascita', 'telefono', 'id', 'token'].forEach((k) => sh.getRange(2, C[k] + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@'));
}

function apriLista()  { PropertiesService.getScriptProperties().setProperty('LISTA', 'aperta'); SpreadsheetApp.getActive().toast('lista aperta.'); }
function chiudiLista() { PropertiesService.getScriptProperties().setProperty('LISTA', 'chiusa'); SpreadsheetApp.getActive().toast('lista chiusa.'); }
function azzeraStaff() { PropertiesService.getScriptProperties().setProperty('STAFF_DENTRO', '0'); SpreadsheetApp.getActive().toast('staff: 0'); }

function impostaPin() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('PIN della porta', 'Scegli un PIN di almeno 6 cifre. Dallo solo a chi sta alla porta.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const pin = r.getResponseText().trim();
  if (!/^\d{6,}$/.test(pin)) return ui.alert('Il PIN deve avere almeno 6 cifre.');
  PropertiesService.getScriptProperties().setProperty('PIN', pin);
  ui.alert('PIN salvato.');
}

function impostaPinRegia() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('PIN della regia', 'Scegli un PIN di almeno 6 cifre, diverso da quello della porta. Serve solo a te per aprire la pagina regia.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const pin = r.getResponseText().trim();
  if (!/^\d{6,}$/.test(pin)) return ui.alert('Il PIN deve avere almeno 6 cifre.');
  if (pin === PropertiesService.getScriptProperties().getProperty('PIN')) return ui.alert('Usa un PIN diverso da quello della porta.');
  PropertiesService.getScriptProperties().setProperty('PIN_REGIA', pin);
  ui.alert('PIN della regia salvato. Pagina: ' + SERATA.sito + 'regia/');
}

function impostaLuogo() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Luogo', 'Scrivi indirizzo o indicazioni. Lo vede solo chi ha confermato l\'invito. Lascia vuoto per nasconderlo.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().setProperty('LUOGO', r.getResponseText().trim().slice(0, 300));
  ui.alert('Luogo salvato.');
}

function inviaInviti() { invia_(null, false, true); }       // con la mail di invito (finché ce ne sono di inviabili oggi)
function inviaInvitiMail() { invia_(null, false, true); }

// la mail di invito a una persona già "invitato", con la sua scadenza. true se è partita
function mandaMailInvito_(x, tpl) {
  const sms = !tpl ? mandaSmsInvito_(x) : false;            // l'SMS parte insieme alla mail dell'invito (anche a chi non ha la mail)
  if (!String(x[C.email]).trim() || !x[C.token]) return sms;
  try {
    if (quotaMail_() < 1) return false;
    manda_(x[C.email], componiMail_(tpl || MAIL.invito, { nome: x[C.nome] }, SERATA.sito + 'invito/?t=' + x[C.token]));
    return true;
  } catch (err) { console.error('mail invito', err); return false; }
}

// Dal menu: manda la mail di invito a tutti gli inviti aperti che risultano ancora "da mandare" (nessun SMS / WhatsApp segnato),
// e li segna come mandati. Chi non ha la mail, o resta fuori perché le mail di oggi sono finite, rimane "da mandare".
// Si può rilanciare: riparte da chi manca.
function mailInvitiAperti() {
  const sh = foglio_();
  let mandate = 0, senza = 0, rimasti = 0, quota = quotaMail_();
  const inizio = Date.now();
  dati_(sh).forEach((x, i) => {
    if (x[C.stato] !== 'invitato' || !x[C.token] || x[C.wa_inviato]) return;
    if (!String(x[C.email]).trim()) { senza++; return; }
    if (quota < 1 || Date.now() - inizio > 280000) { rimasti++; return; }   // mail finite, o quasi 5 minuti di lavoro: il resto al prossimo giro
    if (mandaMailInvito_(x)) {
      quota--; mandate++;
      scrivi_({ sh, n: i + 2, riga: x }, { wa_inviato: new Date(), note: aggiungiNota_(togliNota_(x[C.note], 'invito per mail'), 'invito per mail') });
    } else rimasti++;
  });
  SpreadsheetApp.getUi().alert('Mail di invito mandate: ' + mandate + '.' +
    (rimasti ? '\nNon partite: ' + rimasti + ' (mail di oggi finite o errore). Restano tra i "da mandare": rilancia più tardi o usa gli SMS.' : '') +
    (senza ? '\nSenza indirizzo mail: ' + senza + '. Restano tra i "da mandare": a loro serve l\'SMS.' : '') +
    '\nMail ancora inviabili oggi: ' + quotaMail_() + '.');
}
// Per rimandare gli inviti: toglie il segno "mandato" a tutti gli inviti ancora aperti, così ricompaiono tra i "da mandare".
// Non cambia lo stato. Chi ha confermato o rifiutato non viene toccato.
function rimandaInviti() {
  const sh = foglio_();
  let n = 0, aperti = 0;
  dati_(sh).forEach((x, i) => {
    if (x[C.stato] !== 'invitato' || !x[C.token]) return;
    aperti++;
    if (!x[C.wa_inviato]) return;
    scrivi_({ sh, n: i + 2, riga: x }, { wa_inviato: '' });
    n++;
  });
  SpreadsheetApp.getUi().alert('Inviti rimessi tra i "da mandare": ' + n + ' (inviti aperti in tutto: ' + aperti + ').\nOra li trovi nel pannello invii della regia, tutti da rimandare.');
}

function inviaRiserva() { invia_(null, true, false); }      // stesso invito, con il testo "si è liberato un posto"

// una persona "da invitare" → "invitato": codice, scadenza, mail (se si può) e link WhatsApp. restituisce true se la mail è partita
function invitaRiga_(t, scade, riserva, conMail) {
  const x = t.riga;
  const token = x[C.token] || nuovoToken_();
  const link = SERATA.sito + 'invito/?t=' + token;
  const m = componiMail_(riserva ? MAIL.riserva : MAIL.invito, { nome: x[C.nome] }, link);
  const wa = 'https://wa.me/' + normalizzaTelefono_(x[C.telefono]).replace(/\D/g, '') + '?text=' + encodeURIComponent(m.testo);
  let inviata = false;
  if (conMail) {
    try {
      manda_(x[C.email], m);
      inviata = true;
    } catch (err) { console.error(err); }
  }
  if (conMail && !riserva) { const y = x.slice(); y[C.token] = token; mandaSmsInvito_(y, token); }   // l'SMS insieme alla mail
  const campi = { stato: 'invitato', token, invitato_il: new Date(), whatsapp: wa };   // nessuna scadenza
  if (String(x[C.scade_il]).trim()) campi.scade_il = '';
  if (!String(x[C.id]).trim()) campi.id = Utilities.getUuid().slice(0, 8);   // riga scritta a mano: senza codice la porta non la farebbe entrare
  if (!x[C.creato]) campi.creato = new Date();
  scrivi_(t, campi);
  return inviata;
}

// dalla regia: "in lista" → "da invitare" (come cambiare lo stato a mano nel foglio). non manda niente
function scegliDaRegia_(r) {
  const sh = foglio_(), righe = dati_(sh);
  const i = String(r.id || '').trim() ? righe.findIndex((x) => String(x[C.id]) === String(r.id)) : -1;
  if (i < 0) return { ok: false, errore: 'persona' };
  const x = righe[i];
  if (x[C.stato] === 'in lista') scrivi_({ sh, n: i + 2, riga: x }, { stato: 'da invitare' });
  else if (x[C.stato] !== 'da invitare') return { ok: false, errore: 'stato', stato: x[C.stato] };
  return { ok: true, stato: x[C.stato], id: String(x[C.id]), scelto: true };
}

// dalla regia: manda l'invito a una sola persona "da invitare" (come "Invia inviti" del foglio). la conferma resta all'invitato
function invitaDaRegia_(r) {
  const sh = foglio_(), righe = dati_(sh);
  const i = String(r.id || '').trim() ? righe.findIndex((x) => String(x[C.id]) === String(r.id)) : -1;
  if (i < 0) return { ok: false, errore: 'persona' };
  const x = righe[i];
  if (x[C.stato] === 'da invitare') {
    invitaRiga_({ sh, n: i + 2, riga: x }, null, false, false);
    if (!accodaMail_('i', x)) dopo_(() => mandaMailInvito_(x));      // la mail parte da sola poco dopo; l'SMS resta da mandare a mano
  } else if (x[C.stato] !== 'invitato') return { ok: false, errore: 'stato', stato: x[C.stato] };
  return { ok: true, stato: x[C.stato], id: String(x[C.id]), invito: true,
    sms: { tel: normalizzaTelefono_(String(x[C.telefono] || '').replace(/^'/, '')), testo: testoSms_('invito', x), mandato: !!x[C.wa_inviato] } };
}

// "Invia inviti" manda anche la mail di invito; gli inviti di riserva no
// dalla regia: invita in un colpo tutti i "da invitare" (come "Invia inviti" del foglio). La mail parte da sola a lucchetto lasciato;
// l'SMS / WhatsApp resta da mandare dal pannello. la conferma resta a ognuno
function invitaTuttiDaRegia_() {
  const sh = foglio_(), righe = dati_(sh);
  const scade = null;
  const invitati = [];
  righe.forEach((x, i) => {
    if (x[C.stato] !== 'da invitare' || !(x[C.nome] || x[C.cognome])) return;
    invitaRiga_({ sh, n: i + 2, riga: x }, scade, false, false);
    if (!accodaMail_('i', x)) dopo_(() => mandaMailInvito_(x));
    invitati.push({ id: String(x[C.id]), nome: x[C.nome] + ' ' + x[C.cognome],
      sms: { tel: normalizzaTelefono_(String(x[C.telefono] || '').replace(/^'/, '')), testo: testoSms_('invito', x), mandato: !!x[C.wa_inviato] } });
  });
  return { ok: true, tutti: true, invitati };
}

function invia_(scade, riserva, conMail) {
  const sh = foglio_();
  const righe = dati_(sh);
  let email = 0, solo_whatsapp = 0;
  const quota = conMail ? quotaMail_() : 0;
  righe.forEach((x, i) => {
    if (x[C.stato] !== 'da invitare') return;
    if (invitaRiga_({ sh, n: i + 2, riga: x }, scade, riserva, !!conMail && email < quota)) email++; else solo_whatsapp++;
  });
  // avviso che non blocca lo script (una finestra "OK" lasciata aperta lo faceva andare in timeout)
  SpreadsheetApp.getActive().toast((conMail ? 'email inviate: ' + email + (solo_whatsapp ? ' · solo WhatsApp: ' + solo_whatsapp : '') : 'inviti pronti: ' + solo_whatsapp + ' (nessuna mail)') +
    '. ora apri il Pannello invii WhatsApp.', '😈 inviti pronti', 10);
  pannelloWhatsApp();
}

// ---------------------------------------------------------------- pannello invii WhatsApp
// Riquadro a lato: per ogni invitato un tasto che apre WhatsApp con il messaggio già scritto.
function pannelloWhatsApp() {
  const sh = foglio_();
  if (sh.getRange(1, C.wa_inviato + 1).getValue() !== 'wa_inviato') sh.getRange(1, C.wa_inviato + 1).setValue('wa_inviato').setFontWeight('bold');
  coloraIscritti_(sh);
  const html = HtmlService.createHtmlOutput(pannello_('inviti WhatsApp', 'elencoWhatsApp', 'segnaWhatsApp')).setTitle('😈 inviti WhatsApp');
  SpreadsheetApp.getUi().showSidebar(html);
}

// iscritti: verde = confermato (o entrato), blu = rifiutato, rossa = invito mandato ma senza risposta.
// La prima regola che vale vince: chi ha risposto non resta rosso.
const VERDE_CONFERMATO = '#b7e1cd', BLU_RIFIUTATO = '#a4c2f4';
function coloraIscritti_(sh) {
  try {
    const st = String.fromCharCode(65 + C.stato), wa = String.fromCharCode(65 + C.wa_inviato);
    const area = sh.getRange(2, 1, sh.getMaxRows() - 1, COL.length);
    const nostra = /^=(\$[A-Z]+2<>""|\$[A-Z]+2="(confermato|entrato|rifiutato)")$/;
    const altre = sh.getConditionalFormatRules().filter((r) => {
      const c = r.getBooleanCondition && r.getBooleanCondition();
      return !(c && nostra.test(String(c.getCriteriaValues()[0])));
    });
    const regola = (f, colore) => SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(f).setBackground(colore).setRanges([area]).build();
    sh.setConditionalFormatRules(altre.concat(
      regola('=$' + st + '2="confermato"', VERDE_CONFERMATO),      // niente OR(): con il foglio in italiano vorrebbe ';'
      regola('=$' + st + '2="entrato"', VERDE_CONFERMATO),
      regola('=$' + st + '2="rifiutato"', BLU_RIFIUTATO),
      regola('=$' + wa + '2<>""', ROSSO_INVIATO)));
  } catch (err) { console.error('colore righe', err); }
}

// la riga diventa rossa quando l'invito (o il pass) è stato mandato su WhatsApp: colonna wa_inviato piena
const ROSSO_INVIATO = '#f28b82';
function coloraInviati_(sh, colonna, larghezza) {
  try {
    const lettera = String.fromCharCode(65 + colonna);                // colonne entro la Z
    const formula = '=$' + lettera + '2<>""';
    const area = sh.getRange(2, 1, sh.getMaxRows() - 1, larghezza);
    const altre = sh.getConditionalFormatRules().filter((r) => {
      const c = r.getBooleanCondition && r.getBooleanCondition();
      return !(c && /^=\$[A-Z]+2<>""$/.test(String(c.getCriteriaValues()[0])));   // tolgo la regola vecchia, anche se era su un'altra colonna
    });
    const regola = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula)
      .setBackground(ROSSO_INVIATO).setRanges([area]).build();
    sh.setConditionalFormatRules(altre.concat(regola));
  } catch (err) {
    console.error('colore righe', err);                               // il colore non deve mai bloccare gli inviti
  }
}

function pannello_(titolo, elenco, segna) {
  return PANNELLO_HTML.replace('__TITOLO__', titolo).replace('__ELENCO__', elenco).replace('__SEGNA__', segna);
}

// pass staff: stesso pannello, un messaggio WhatsApp con il link al pass per ogni registrato
function pannelloStaff() {
  const sh = foglioStaff_();
  if (!sh) return SpreadsheetApp.getUi().alert('Manca la scheda "staff": usa prima "Prepara il foglio staff".');
  if (sh.getRange(1, CS.wa_inviato + 1).getValue() !== 'wa_inviato') sh.getRange(1, CS.wa_inviato + 1).setValue('wa_inviato').setFontWeight('bold');
  coloraInviati_(sh, CS.wa_inviato, COL_STAFF.length);
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutput(pannello_('pass staff WhatsApp', 'elencoStaffWhatsApp', 'segnaStaffWhatsApp')).setTitle('😈 pass staff'));
  const mancano = datiStaff_().filter((x) => x[CS.nome] && (!x[CS.token] || x[CS.stato] === 'abilitato') && x[CS.stato] !== 'escluso').map((x) => x[CS.nome] + ' ' + x[CS.cognome]);
  if (mancano.length) SpreadsheetApp.getActive().toast(mancano.join(', '), 'non ancora registrati: ' + mancano.length, 20);
}

function elencoStaffWhatsApp() {
  return datiStaff_().filter((x) => x[CS.token] && x[CS.stato] !== 'escluso' && x[CS.stato] !== 'abilitato').map((x) => {
    const tel = normalizzaTelefono_(x[CS.telefono]);
    // niente emoji: WhatsApp Web le rovina quando arrivano da un link
    const pass = SERATA.sito + 'staff/?t=' + x[CS.token];
    const testo = String(x[CS.nome]).toLowerCase() + ', sei dello staff.\nsat 26.12 · palazzo podestà\n\nil tuo pass:\n' +
      pass + '\n\nmostralo all\'ingresso. vale solo per te.';
    return { id: String(x[CS.id]), nome: String(x[CS.nome]) + ' ' + String(x[CS.cognome]), tel,
             link: 'https://wa.me/' + tel.replace(/\D/g, '') + '?text=' + encodeURIComponent(testo), foto: pass, inviato: !!x[CS.wa_inviato] };
  });
}

function segnaStaffWhatsApp(id, si) {
  const sh = foglioStaff_();
  const i = datiStaff_().findIndex((x) => String(x[CS.id]) === String(id));
  if (i < 0) return false;
  scriviStaff_(sh, i, { wa_inviato: si ? new Date() : '' });
  return true;
}

function elencoWhatsApp() {
  return dati_(foglio_())
    .filter((x) => x[C.stato] === 'invitato' && x[C.token])
    .map((x) => ({ id: String(x[C.id]), nome: String(x[C.nome]) + ' ' + String(x[C.cognome]), tel: String(x[C.telefono]).replace(/^'/, ''),
                   // il messaggio si rifà sempre dal testo di adesso (senza scadenza), non da quello salvato nel foglio
                   link: 'https://wa.me/' + normalizzaTelefono_(x[C.telefono]).replace(/\D/g, '') + '?text=' + encodeURIComponent(testoSms_('invito', x)), inviato: !!x[C.wa_inviato] }));
}

function segnaWhatsApp(id, si) {
  const sh = foglio_();
  const righe = dati_(sh);
  const i = righe.findIndex((x) => String(x[C.id]) === String(id));
  if (i < 0) return false;
  scrivi_({ sh, n: i + 2, riga: righe[i] }, { wa_inviato: si ? new Date() : '' });
  return true;
}

const PANNELLO_HTML = `<!doctype html><html><head><base target="_blank"><style>
  body{font:14px system-ui,-apple-system,sans-serif;margin:0;padding:12px;color:#222}
  h3{margin:0 0 4px} .su{color:#666;margin:0 0 12px;font-size:12px}
  .riga{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #eee}
  .riga.fatto{opacity:.45} .nome{flex:1;min-width:0} .nome b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .nome small{color:#888} button{border:0;border-radius:8px;padding:8px 10px;font-weight:600;cursor:pointer}
  .apri{background:#25d366;color:#fff} .no{background:#eee;color:#555;padding:8px} .foto{background:#222;color:#fff}
  .barra{position:sticky;top:0;background:#fff;padding-bottom:8px}
  .prossimo{width:100%;background:#25d366;color:#fff;font-size:15px;padding:12px}
</style></head><body>
<div class="barra"><h3>__TITOLO__</h3><p class="su" id="conto">carico…</p>
<button class="prossimo" id="prossimo">apri il prossimo ▸</button></div>
<div id="lista"></div>
<script>
let elenco = [];
const $ = (id) => document.getElementById(id);
function disegna() {
  const da = elenco.filter((p) => !p.inviato).length;
  $('conto').textContent = da + ' da mandare · ' + (elenco.length - da) + ' mandati';
  $('prossimo').disabled = !da;
  $('lista').innerHTML = '';
  elenco.forEach((p) => {
    const r = document.createElement('div'); r.className = 'riga' + (p.inviato ? ' fatto' : '');
    r.innerHTML = '<div class="nome"><b></b><small></small></div>';
    r.querySelector('b').textContent = p.nome; r.querySelector('small').textContent = p.tel;
    const a = document.createElement('button'); a.className = 'apri'; a.textContent = p.inviato ? 'di nuovo' : 'apri';
    a.onclick = () => apri(p);
    const n = document.createElement('button'); n.className = 'no'; n.title = 'segna come non mandato'; n.textContent = p.inviato ? '↺' : '✓';
    n.onclick = () => segna(p, !p.inviato);
    const fo = document.createElement('button'); fo.className = 'foto'; fo.title = 'apre il pass: premi "copia foto" e incollala nella chat'; fo.textContent = 'foto';
    fo.onclick = () => window.open(p.foto, '_blank');
    if (p.foto) r.append(a, fo, n); else r.append(a, n);
    $('lista').appendChild(r);
  });
}
function segna(p, si) { p.inviato = si; disegna(); google.script.run.__SEGNA__(p.id, si); }
function apri(p) { window.open(p.link, '_blank'); segna(p, true); }
$('prossimo').onclick = () => { const p = elenco.find((x) => !x.inviato); if (p) apri(p); };
google.script.run.withSuccessHandler((e) => { elenco = e; disegna(); }).__ELENCO__();
</script></body></html>`;

// Girava ogni 15 minuti per far scadere gli inviti. Ora fa il contrario: se trova inviti "scaduti" li riapre, e toglie le vecchie date di scadenza.
function scadiInviti() { riapriScaduti_(); }

// Tutti gli "scaduto" tornano "invitato" e ricompaiono tra i "da mandare"; a tutti gli inviti aperti si toglie la data di scadenza
// e si rifà il messaggio WhatsApp senza la riga "accetta entro". Chi ha confermato, rifiutato o è stato eliminato non si tocca.
function riapriScaduti_() {
  const sh = foglio_();
  let riaperti = 0, ripuliti = 0;
  dati_(sh).forEach((x, i) => {
    const scaduto = x[C.stato] === 'scaduto';
    if (!x[C.token] || (!scaduto && !(x[C.stato] === 'invitato' && x[C.scade_il]))) return;
    const m = componiMail_(MAIL.invito, { nome: x[C.nome] }, SERATA.sito + 'invito/?t=' + x[C.token]);
    const campi = { scade_il: '', whatsapp: 'https://wa.me/' + normalizzaTelefono_(x[C.telefono]).replace(/\D/g, '') + '?text=' + encodeURIComponent(m.testo) };
    if (scaduto) { campi.stato = 'invitato'; campi.wa_inviato = ''; riaperti++; } else ripuliti++;
    scrivi_({ sh, n: i + 2, riga: x }, campi);
  });
  return { riaperti, ripuliti };
}

// Dal menu: lo stesso, subito, e dice quanti.
function riapriInviti() {
  const r = riapriScaduti_();
  SpreadsheetApp.getUi().alert('Gli inviti non scadono più.\nInviti scaduti riaperti: ' + r.riaperti + ' (ora sono tra i "da mandare").\nInviti aperti a cui ho tolto la data di scadenza: ' + r.ripuliti + '.');
}
function spostaScadenza() { riapriInviti(); }               // vecchio nome del comando

function avvisaNonInvitati() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('Mando il messaggio a tutti quelli ancora "in lista"?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const sh = foglio_();
  let n = 0;
  const quota = quotaMail_();
  dati_(sh).forEach((x) => {
    if (x[C.stato] !== 'in lista' || n >= quota) return;
    manda_(x[C.email], componiMail_(x[C.prossime_serate] === 'sì' ? MAIL.nonInvitatiProssime : MAIL.nonInvitati, { nome: x[C.nome] }));
    n++;
  });
  ui.alert('Messaggi inviati: ' + n + (n >= quota ? '\nQuota email giornaliera finita: riprova domani per gli altri.' : ''));
}

// ---------------------------------------------------------------- fine serata
// 1) scrive il riepilogo della serata (solo numeri, nessun nome) nella scheda "riepilogo serata" e lo manda su Telegram;
// 2) dopo una conferma scritta, svuota iscritti, backstage e staff (restano solo le intestazioni) e azzera notifiche e contatori.
const FOGLIO_RIEPILOGO = 'riepilogo serata';
function numeriSerata_() {
  const ospiti = dati_(foglio_()).filter((x) => x[C.nome] || x[C.cognome]);
  const bk = datiBk_().filter((x) => x[CB.nome]);
  const staff = datiStaff_().filter((x) => x[CS.nome]);
  const props = PropertiesService.getScriptProperties();
  const aMano = Number(props.getProperty('STAFF_DENTRO') || 0);
  const conta = (righe, col, st) => righe.filter((x) => x[col] === st).length;
  const eta = (n) => { const e = eta_(dataISO_(n), SERATA.dataISO); return e >= 0 && e < 100 ? e : null; };
  const media = (v) => { v = v.filter((e) => e !== null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : '–'; };
  const entrati = ospiti.filter((x) => x[C.stato] === 'entrato').map((x) => ({ nome: x[C.nome], nascita: x[C.nascita], ora: x[C.entrato_il] }))
    .concat(bk.filter((x) => x[CB.stato] === 'entrato').map((x) => ({ nome: x[CB.nome], nascita: x[CB.nascita], ora: x[CB.entrato_il] })));
  const gen = (g) => entrati.filter((p) => genere_(p.nome) === g);
  const fasce = {};                                            // ingressi ogni mezz'ora (pista + backstage + staff col pass)
  entrati.map((p) => p.ora).concat(staff.filter((x) => x[CS.entrato_il]).map((x) => x[CS.entrato_il])).filter(Boolean).forEach((d) => {
    const t = new Date(d); const m = Math.floor(t.getMinutes() / 30) * 30;
    const k = Utilities.formatDate(t, 'Europe/Rome', 'HH:mm').slice(0, 3) + (m ? '30' : '00'); fasce[k] = (fasce[k] || 0) + 1;
  });
  const fonti = {};
  ospiti.forEach((x) => { const f = String(x[C.fonte] || '').trim() || 'non detto'; fonti[f] = (fonti[f] || 0) + 1; });
  const righe = [
    ['ZONACALDA · riepilogo serata', Utilities.formatDate(new Date(), 'Europe/Rome', 'dd/MM HH:mm')],
    [], ['DENTRO', ''],
    ['entrati in tutto (pista + backstage + staff)', conta(ospiti, C.stato, 'entrato') + conta(bk, CB.stato, 'entrato') + conta(staff, CS.stato, 'entrato') + aMano],
    ['pista', conta(ospiti, C.stato, 'entrato')], ['backstage', conta(bk, CB.stato, 'entrato')],
    ['staff col pass', conta(staff, CS.stato, 'entrato')], ['staff contati a mano', aMano],
    [], ['CHI È ENTRATO (pista + backstage, stimati dal nome)', ''],
    ['donne', gen('f').length], ['uomini', gen('m').length], ['incerti', gen('').length],
    ['età media donne', media(gen('f').map((p) => eta(p.nascita)))], ['età media uomini', media(gen('m').map((p) => eta(p.nascita)))],
    ['età media di tutti', media(entrati.map((p) => eta(p.nascita)))],
    [], ['LISTA (pista)', ''], ['iscritti in tutto', ospiti.length]]
    .concat(STATI.map((s) => [s, conta(ospiti, C.stato, s)]))
    .concat([['volevano essere avvisati delle prossime serate', ospiti.filter((x) => String(x[C.prossime_serate]).toLowerCase() === 'sì').length],
      ['età media degli iscritti', media(ospiti.map((x) => eta(x[C.nascita])))],
      [], ['BACKSTAGE', ''], ['prenotazioni', bk.length]])
    .concat(STATI_BK.map((s) => [s, conta(bk, CB.stato, s)]))
    .concat([['pagati', bk.filter((x) => x[CB.pagato]).length], [], ['STAFF', ''], ['in lista', staff.length]])
    .concat(STATI_STAFF.map((s) => [s, conta(staff, CS.stato, s)]))
    .concat([[], ['INGRESSI OGNI MEZZ\'ORA', '']]).concat(Object.keys(fasce).sort((a, b) => ((a < '12' ? '2' : '1') + a).localeCompare((b < '12' ? '2' : '1') + b)).map((k) => ['dalle ' + k, fasce[k]]))
    .concat([[], ['COME CI HANNO CONOSCIUTO', '']]).concat(Object.keys(fonti).sort((a, b) => fonti[b] - fonti[a]).map((k) => [k, fonti[k]]));
  return righe.map((r) => (r.length ? [r[0], r.length > 1 ? r[1] : ''] : ['', '']));
}

// copia in un foglio Google nuovo (stesso account, nel Drive) le schede della serata: iscritti, backstage, staff e riepilogo, così come sono prima di cancellare
function archivioSerata_() {
  const ss = SpreadsheetApp.getActive();
  const data = SERATA.dataISO.split('-').reverse().join('.');
  const nuovo = SpreadsheetApp.create('Zonacalda · archivio serata ' + data);
  const copiate = [];
  [FOGLIO, FOGLIO_BACKSTAGE, FOGLIO_STAFF, FOGLIO_RIEPILOGO].forEach((nome) => {
    const sh = ss.getSheetByName(nome);
    if (!sh) return;
    const c = sh.copyTo(nuovo);
    c.setName(nome);
    copiate.push([nome, sh.getLastRow(), c]);
  });
  if (!copiate.length) throw new Error('nessuna scheda da copiare');
  const vuota = nuovo.getSheets().filter((x) => /^(Foglio1|Sheet1)$/.test(x.getName()))[0];
  if (vuota && nuovo.getSheets().length > 1) nuovo.deleteSheet(vuota);
  SpreadsheetApp.flush();
  copiate.forEach(([nome, righe, c]) => { if (c.getLastRow() < righe) throw new Error('copia incompleta della scheda "' + nome + '"'); });   // controllo: la copia ha tante righe quanto l'originale
  return { url: nuovo.getUrl(), nome: nuovo.getName() };
}

function fineSerata() {
  const ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  const numeri = numeriSerata_();
  const sh = ss.getSheetByName(FOGLIO_RIEPILOGO) || ss.insertSheet(FOGLIO_RIEPILOGO);
  sh.clear();
  sh.getRange(1, 1, numeri.length, 2).setValues(numeri);
  sh.getRange(1, 1).setFontWeight('bold');
  numeri.forEach((r, i) => { if (r[0] && r[1] === '' && i) sh.getRange(i + 1, 1).setFontWeight('bold'); });
  try { sh.autoResizeColumn(1); } catch (err) { /* niente */ }
  const testo = numeri.filter((r) => r[0]).map((r) => (r[1] === '' ? '\n' + r[0] : r[0] + ': ' + r[1])).join('\n');
  if (telegramAttivo_()) tg_('😈 ' + testo);
  const r = ui.prompt('Riepilogo salvato nella scheda "' + FOGLIO_RIEPILOGO + '"' + (telegramAttivo_() ? ' e mandato su Telegram' : '') + '.',
    'Prima salvo tutti i dati in un file nuovo "Zonacalda · archivio serata ..." nel tuo Drive (iscritti, backstage, staff, riepilogo). Poi cancello i dati delle persone: schede iscritti e backstage (restano solo le intestazioni), compreso chi voleva le prossime serate.\n' +
    'La scheda staff NON si cancella: restano i nomi (e le note), tutti rimessi su "abilitato" per la prossima serata; si toglie solo ciò che riguarda questa serata (numero, pass, ingresso).\n' +
    'Non si può annullare (resta solo la cronologia versioni del foglio).\n\nPer confermare scrivi CANCELLA:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || String(r.getResponseText()).trim().toUpperCase() !== 'CANCELLA') {
    ui.alert('Niente cancellato. Il riepilogo è nella scheda "' + FOGLIO_RIEPILOGO + '".'); return;
  }
  // prima di cancellare, i dati della serata si salvano in un file a parte (un foglio Google nuovo, nel tuo Drive). se non riesce, non si cancella niente
  let archivio;
  try { archivio = archivioSerata_(); } catch (err) {
    console.error(err);
    ui.alert('Non sono riuscito a salvare l\'archivio della serata, quindi NON ho cancellato niente.\n\n' + err.message + '\n\nRiprova tra poco.'); return;
  }
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    let n = 0;
    [foglio_(), foglioBk_()].forEach((f) => {
      if (!f) return;
      const righe = f.getLastRow() - 1;
      if (righe > 0) { f.getRange(2, 1, righe, f.getMaxColumns()).clearContent(); n += righe; }
    });
    // lo staff è sempre lo stesso: restano nome, cognome e note; chi non è escluso torna "abilitato" e si registra di nuovo per la prossima serata
    const stf = foglioStaff_();
    let staffRimessi = 0;
    if (stf && stf.getLastRow() > 1) {
      const k = stf.getLastRow() - 1;
      const v = stf.getRange(2, 1, k, COL_STAFF.length).getValues();
      v.forEach((riga) => {
        if (riga[CS.stato] !== 'escluso' && (riga[CS.nome] || riga[CS.cognome])) riga[CS.stato] = 'abilitato';
        ['telefono', 'registrato_il', 'entrato_il', 'id', 'token', 'wa_inviato'].forEach((c) => { riga[CS[c]] = ''; });
        staffRimessi++;
      });
      stf.getRange(2, 1, k, COL_STAFF.length).setValues(v);
    }
    const props = PropertiesService.getScriptProperties();
    props.setProperty('LISTA', 'chiusa'); props.setProperty('STAFF_DENTRO', '0');
    props.getKeys().filter((k) => k.indexOf('NOTIF_') === 0).forEach((k) => props.deleteProperty(k));
    try { CacheService.getScriptCache().remove('porta_novita'); } catch (err) { /* niente */ }
    ui.alert('Fatto: cancellate ' + n + ' righe (iscritti e backstage). Dati salvati nell\'archivio: ' + archivio.url + '\n\nStaff conservato: ' + staffRimessi + ' persone rimesse su "abilitato". Lista chiusa, contatori azzerati.\n\n' +
      'Nota: la cronologia versioni di questo foglio conserva ancora le versioni vecchie.');
  } finally { lock.releaseLock(); }
}

function riepilogo() {
  const righe = dati_(foglio_());
  const staff = Number(PropertiesService.getScriptProperties().getProperty('STAFF_DENTRO') || 0);
  const txt = STATI.map((s) => s + ': ' + righe.filter((x) => x[C.stato] === s).length).join('\n');
  SpreadsheetApp.getUi().alert('Totale iscritti: ' + righe.length + '\n\n' + txt + '\n\nstaff dentro: ' + staff +
    '\nlista: ' + (listaAperta_() ? 'aperta' : 'chiusa') + '\nemail ancora inviabili oggi: ' + quotaMail_());
}

// ---------------------------------------------------------------- mail
function componiMail_(tpl, dati, link, extra) {
  extra = extra || {};
  const riempi = (s) => String(s).replace(/\{(\w+)\}/g, (_, k) => (k === 'nome' ? String(dati.nome || '').trim().toLowerCase() : dati[k] || ''));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const titolo = riempi(tpl.titolo);
  let righe = (tpl.righe || []).map(riempi);
  if (tpl.conLuogo && !extra.luogo) righe.splice(1, 0, PropertiesService.getScriptProperties().getProperty('LUOGO') || 'via dei prati 4, civitavecchia');
  else if (extra.luogo) righe = righe.concat([extra.luogo]);
  const sottoTasto = tpl.sottoTasto ? riempi(tpl.sottoTasto) : '';
  const sotto = tpl.sotto ? riempi(tpl.sotto) : '';

  // versione testo (anche per WhatsApp)
  const testo = [titolo, ''].concat(righe).concat(link ? ['', link] : []).concat(sottoTasto ? ['', sottoTasto] : []).concat(sotto ? ['', sotto] : []).join('\n');

  // versione grafica: tabelle e stili in linea, come vogliono i programmi di posta
  const html =
    '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><style>a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;font-size:inherit!important;font-family:inherit!important;font-weight:inherit!important;line-height:inherit!important;}</style></head>' +
    '<body style="margin:0;padding:0;background:#050505;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#050505;"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;">' +
    '<tr><td align="center" style="padding:0 0 8px;"><img src="' + MAIL.logo + '" width="420" alt="ZONACALDA" style="display:block;width:100%;max-width:440px;height:auto;border:0;"></td></tr>' +
    '<tr><td align="center" style="padding:8px 8px 4px;color:#f0eded;font-size:28px;line-height:1.25;font-weight:700;">' + esc(titolo) + '</td></tr>' +
    righe.map((r, i) => '<tr><td align="center" style="padding:6px 8px 0;color:' + (i === 0 ? '#9b9696' : '#f0eded') + ';font-size:' + (i === 0 ? '16' : '17') + 'px;line-height:1.5;">' + (/^\*.+\*$/.test(r) ? '<b>' + esc(r.slice(1, -1)) + '</b>' : esc(r)) + '</td></tr>').join('') +
    (link ? '<tr><td align="center" style="padding:28px 8px 8px;">' +
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#ff2634" style="border-radius:12px;">' +
      '<a href="' + link + '" style="display:inline-block;padding:16px 44px;color:#ffffff;font-size:18px;font-weight:700;text-decoration:none;border-radius:12px;">' + esc(tpl.tasto || 'apri.') + '</a>' +
      '</td></tr></table></td></tr>' : '') +
    (link && sottoTasto ? '<tr><td align="center" style="padding:14px 8px 0;color:#ff5a64;font-size:15px;line-height:1.5;font-weight:700;">' + esc(sottoTasto) + '</td></tr>' : '') +
    (extra.qr ? '<tr><td align="center" style="padding:24px 8px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#ffffff" style="padding:14px;border-radius:14px;">' +
      '<img src="cid:qr" width="240" height="240" alt="QR per l\'ingresso" style="display:block;width:240px;height:240px;border:0;"></td></tr></table></td></tr>' : '') +
    (sotto ? '<tr><td align="center" style="padding:20px 8px 0;color:#9b9696;font-size:14px;line-height:1.5;">' + esc(sotto) + '</td></tr>' : '') +
    '<tr><td align="center" style="padding:36px 8px 0;color:#6f6a6a;font-size:12px;line-height:1.5;">' + esc(MAIL.piede) +
    '<br><a href="mailto:' + MAIL.rispondiA + '" style="color:#6f6a6a;">' + MAIL.rispondiA + '</a></td></tr>' +
    '</table></td></tr></table></body></html>';

  return { oggetto: riempi(tpl.oggetto), testo, html };
}

// "mercoledì 11 novembre alle 19:00" (ora italiana)
function quando_(d) {
  const giorni = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const mesi = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const f = (s) => Number(Utilities.formatDate(d, 'Europe/Rome', s));
  return giorni[f('u') % 7] + ' ' + f('d') + ' ' + mesi[f('M') - 1] + ' alle ' + Utilities.formatDate(d, 'Europe/Rome', 'HH:mm');
}

// ---------------------------------------------------------------- coda delle mail
// Dalla regia e dalla pagina dell'invito la risposta non aspetta più la mail: l'invito (o la conferma) si salva, la risposta torna
// subito e la mail va in una coda che un lavoro automatico svuota ogni minuto. Se qualcosa non va (lavoro non installabile),
// la mail parte come prima, a lucchetto lasciato. Chi resta in coda si recupera dal menu ("Mail in coda: manda ora").
// Voci: "i|id|n" = mail di invito, "c|id|n" = mail di conferma con il QR; n = tentativi già fatti.
const CODA_MAIL = 'CODA_MAIL';
function lavoroCodaAttivo_() {
  const cache = CacheService.getScriptCache();
  if (cache.get('coda_lavoro')) return true;
  try {
    const c = ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction && t.getHandlerFunction() === 'elaboraCodaMail');
    if (!c) ScriptApp.newTrigger('elaboraCodaMail').timeBased().everyMinutes(1).create();
    cache.put('coda_lavoro', '1', 21600);
    return true;
  } catch (err) { console.error('lavoro coda mail', err); return false; }
}
// da chiamare dentro il lucchetto. true se la mail è in coda (e partirà da sola), false se va mandata subito
function accodaMail_(tipo, x) {
  const id = String(x[C.id] || '').trim();
  if (!id || !lavoroCodaAttivo_()) return false;
  try {
    const p = PropertiesService.getScriptProperties();
    const coda = JSON.parse(p.getProperty(CODA_MAIL) || '[]');
    const voce = tipo + '|' + id;
    if (!coda.some((v) => v.indexOf(voce + '|') === 0)) coda.push(voce + '|0');
    const testo = JSON.stringify(coda);
    if (testo.length > 8500) return false;                    // coda troppo lunga per una proprietà (limite 9 KB): questa va subito
    p.setProperty(CODA_MAIL, testo);
    return true;
  } catch (err) { console.error('accoda mail', err); return false; }
}
function elaboraCodaMail() {
  elaboraDoppioni_();
  const p = PropertiesService.getScriptProperties();
  const grezzo = p.getProperty(CODA_MAIL);
  if (!grezzo || grezzo === '[]') return 0;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return 0;                      // il sito sta lavorando: si riprova al giro dopo
  let presi = [];
  try {
    const coda = JSON.parse(p.getProperty(CODA_MAIL) || '[]');
    presi = coda.splice(0, 80);
    p.setProperty(CODA_MAIL, JSON.stringify(coda));
  } finally { lock.releaseLock(); }
  if (!presi.length) return 0;
  const sh = SpreadsheetApp.getActive().getSheetByName(FOGLIO);
  const k = sh ? sh.getLastRow() - 1 : 0;
  const righe = k > 0 ? sh.getRange(2, 1, k, COL.length).getValues() : [];      // sola lettura: niente scritture fuori dal lucchetto
  const inizio = Date.now(), rimesse = [];
  let mandate = 0;
  presi.forEach((voce) => {
    const [tipo, id, n] = voce.split('|'), tentativi = Number(n || 0);
    if (Date.now() - inizio > 240000) { rimesse.push(voce); return; }     // quasi 4 minuti: il resto al giro dopo
    const i = righe.findIndex((x) => String(x[C.id]) === id);
    if (i < 0) return;
    const x = righe[i];
    try {
      if (tipo === 'i' || tipo === 's') {
        if (x[C.stato] !== 'invitato' || !x[C.token]) return;                                       // già risposto o eliminato
        if (!String(x[C.email]).trim() && !(tipo === 'i' && smsAttivo_())) return;                  // senza mail: solo se c'è l'SMS
        if (mandaMailInvito_(x, tipo === 's' ? MAIL.sollecito : null)) mandate++; else if (tentativi < 2) rimesse.push(tipo + '|' + id + '|' + (tentativi + 1));
      } else {
        if ((x[C.stato] !== 'confermato' && x[C.stato] !== 'entrato') || !String(x[C.email]).trim()) return;
        const fresca = sh.getRange(i + 2, 1, 1, COL.length).getValues()[0];       // riga riletta ora: la nota potrebbe essere cambiata nel frattempo
        mandaConferma_({ sh, n: i + 2, riga: fresca }); mandate++;       // se non parte, lascia la nota "conferma da inviare" (menu per rimandarla)
      }
    } catch (err) { console.error('coda mail', err); if (tentativi < 2) rimesse.push(tipo + '|' + id + '|' + (tentativi + 1)); }
  });
  if (rimesse.length && lock.tryLock(20000)) {
    try { p.setProperty(CODA_MAIL, JSON.stringify(JSON.parse(p.getProperty(CODA_MAIL) || '[]').concat(rimesse))); } finally { lock.releaseLock(); }
  }
  return mandate;
}
// rimanda la mail "ti stiamo aspettando" a chi è invitato da giorni e non ha ancora risposto (chi ha già risposto viene saltato)
function sollecitaInvitati() {
  const ui = SpreadsheetApp.getUi();
  const aperti = dati_(foglio_()).filter((x) => x[C.stato] === 'invitato' && String(x[C.email]).trim() && x[C.token]);
  if (!aperti.length) return ui.alert('Nessun invitato in attesa con una mail: non c\'è nessuno da sollecitare.');
  const quota = quotaMail_();
  const r = ui.alert('Sollecita gli invitati', 'Mando la mail "ti stiamo aspettando" a ' + aperti.length + ' invitati che non hanno ancora confermato.\nMail ancora inviabili oggi: ' + quota + (quota < aperti.length ? ' (meno di ' + aperti.length + ': le altre le manderai domani, rilanciando questa voce).' : '.') + '\n\nProcedo?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  let coda = 0, subito = 0;
  aperti.forEach((x) => {
    if (accodaMail_('s', x)) coda++;
    else if (quotaMail_() > 0 && mandaMailInvito_(x, MAIL.sollecito)) subito++;
  });
  ui.alert(coda ? coda + ' mail messe in coda: partono nel giro di pochi minuti (puoi anche usare "Mail in coda: manda ora").' + (subito ? '\nAltre ' + subito + ' già partite.' : '') : subito + ' mail partite.' + (subito < aperti.length ? '\nLe altre non sono partite: quota finita. Rilancia domani.' : ''));
}
function codaMailOra() {
  const prima = JSON.parse(PropertiesService.getScriptProperties().getProperty(CODA_MAIL) || '[]').length;
  const n = elaboraCodaMail();
  const dopo = JSON.parse(PropertiesService.getScriptProperties().getProperty(CODA_MAIL) || '[]').length;
  SpreadsheetApp.getUi().alert('Mail in coda prima: ' + prima + '\nMandate adesso: ' + n + '\nAncora in coda: ' + dopo +
    '\nMail ancora inviabili oggi: ' + quotaMail_() + '.');
}

// mail di conferma con il QR (immagine nel testo + allegato da salvare)
function mandaConferma_(t) {
  const x = t.riga;
  try {
    const luogo = PropertiesService.getScriptProperties().getProperty('LUOGO') || 'via dei prati 4, civitavecchia';
    const link = SERATA.sito + 'invito/?t=' + x[C.token];
    const conQr = typeof qrcode === 'function';            // se manca il file "qrcode", parte senza immagine ma con il link
    const m = componiMail_(MAIL.conferma, { nome: x[C.nome] }, link, { luogo, qr: conQr });
    const opz = { to: x[C.email], subject: m.oggetto, body: m.testo, htmlBody: m.html, name: MAIL.mittente, replyTo: MAIL.rispondiA };
    if (conQr) {
      const qr = qrBlob_(String(x[C.token]));
      opz.inlineImages = { qr: qr };
      opz.attachments = [qr.copyBlob().setName('zonacalda-ingresso.gif')];
    }
    posta_(opz);
    scrivi_(t, { note: togliNota_(x[C.note], 'conferma da inviare') });
  } catch (err) {
    console.error(err);                                     // quota finita o altro: si rimanda dal menu
    scrivi_(t, { note: aggiungiNota_(togliNota_(x[C.note], 'conferma da inviare'), 'conferma da inviare') });
  }
}

function rimandaConferme() {
  const ui = SpreadsheetApp.getUi(), sh = foglio_();
  const righe = dati_(sh);
  const da = [];
  let senzaMail = 0;
  righe.forEach((x, i) => {
    if (x[C.stato] !== 'confermato' || !String(x[C.note]).includes('conferma da inviare')) return;
    if (!String(x[C.email]).trim()) senzaMail++; else da.push(i);
  });
  if (!da.length) return ui.alert('Nessuna mail di conferma da rimandare.' + (senzaMail ? '\nSenza indirizzo mail: ' + senzaMail + ' (a loro serve l\'SMS o WhatsApp dalla regia).' : ''));
  let quota = quotaMail_();
  if (quota < 1) return ui.alert('Le mail di oggi sono finite: ci sono ' + da.length + ' conferme da rimandare. Riprova più tardi o domani.');
  const r = ui.alert('Rimanda le mail di conferma', 'Mando la mail con il QR a ' + da.length + ' confermati che non l\'hanno ricevuta.\n' +
    'Email ancora inviabili oggi: ' + quota + (quota < da.length ? ' (meno di ' + da.length + ': le altre dopo, rilanciando questa voce).' : '.') +
    (senzaMail ? '\nSenza indirizzo mail: ' + senzaMail + '.' : '') + '\n\nProcedo?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  const inizio = Date.now();
  let n = 0, fermo = '';
  for (let k = 0; k < da.length; k++) {
    if (quota < 1) { fermo = 'quota'; break; }
    if (Date.now() - inizio > 270000) { fermo = 'tempo'; break; }       // quasi 5 minuti: il resto al prossimo giro
    const i = da[k], t = { sh, n: i + 2, riga: righe[i] };
    mandaConferma_(t);
    if (!String(t.riga[C.note]).includes('conferma da inviare')) { n++; quota--; }
    else if (quotaMail_() < 1) { fermo = 'quota'; break; }               // non è partita e la quota è finita
  }
  const rimaste = da.length - n;
  ui.alert('Mail di conferma inviate: ' + n + '.' + (rimaste ? '\nDa rimandare ancora: ' + rimaste + (fermo === 'quota' ? ' (mail di oggi finite: rilancia più tardi o domani).' : fermo === 'tempo' ? ' (tempo finito: rilancia questa voce).' : ' (errore: controlla l\'indirizzo mail).') : '') +
    '\nEmail ancora inviabili oggi: ' + quotaMail_() + '.');
}

// QR come immagine GIF, generato qui (serve il file "qrcode" nel progetto: vedi ISTRUZIONI.md)
function qrBlob_(testo) {
  const q = qrcode(0, 'M');
  q.addData(testo);
  q.make();
  const b64 = q.createDataURL(8, 4).split(',')[1];
  return Utilities.newBlob(Utilities.base64Decode(b64), 'image/gif', 'qr.gif');
}

function togliNota_(nota, testo) {
  return String(nota || '').split(' · ').filter((s) => s && s !== testo).join(' · ');
}

// ---------------------------------------------------------------- notifiche
// A ogni iscrizione (ospiti e staff) arriva una mail all'account che possiede lo script.
// Si spengono e riaccendono dal menu. Usano la stessa quota giornaliera delle mail degli inviti.
function notifica_(oggetto, testo) {                     // true se è partita
  try {
    if (PropertiesService.getScriptProperties().getProperty('NOTIFICHE') === 'no') return false;
    if (MailApp.getRemainingDailyQuota() < 20) return false;     // notifiche a te: sempre da Gmail, e lasciano le ultime agli inviti
    const a = Session.getEffectiveUser().getEmail();
    if (!a) return false;
    MailApp.sendEmail({ to: a, subject: 'zonacalda · ' + oggetto, body: testo, name: 'zonacalda' });
    return true;
  } catch (err) { console.error('notifica', err); return false; }
}

// Riepiloghi: una mail ogni 10 iscritti in lista, ogni 5 prenotazioni backstage, ogni 5 staff registrati.
const OGNI = { lista: 10, backstage: 5, staff: 5, capodanno: 3, blacklist: 1 };
const TITOLO_RIEPILOGO = { lista: 'nuovi in lista', backstage: 'nuove prenotazioni backstage', staff: 'nuovi staff registrati', capodanno: 'richieste per capodanno', blacklist: 'tentativi di iscrizione dalla blacklist' };
function accoda_(tipo, riga, totale) { dopo_(() => accodaOra_(tipo, riga, totale)); }

function accodaOra_(tipo, riga, totale) {
  if (telegramAttivo_() && tg_(TG_TITOLO[tipo] + riga + (totale ? '\n' + totale : ''))) return;   // una notifica per persona, subito
  const lock = LockService.getScriptLock();
  let preso = false;
  try { lock.waitLock(10000); preso = true; } catch (err) { console.error('riepilogo, lucchetto', err); }
  try {
    const props = PropertiesService.getScriptProperties();
    const k = 'NOTIF_' + tipo;
    const v = JSON.parse(props.getProperty(k) || '[]');
    v.push(Utilities.formatDate(new Date(), 'Europe/Rome', 'dd/MM HH:mm') + '  ' + riga);
    // se la mail non parte (quota finita), i nomi restano in attesa e arrivano nel riepilogo dopo
    if (v.length >= OGNI[tipo] && mandaRiepilogo_(tipo, v, totale)) props.deleteProperty(k);
    else props.setProperty(k, JSON.stringify(v.slice(-80)));
  } catch (err) { console.error('riepilogo', err); }
  finally { if (preso) lock.releaseLock(); }
}

function mandaRiepilogo_(tipo, righe, totale) {
  return notifica_(righe.length + ' ' + TITOLO_RIEPILOGO[tipo], righe.map((r, i) => (i + 1) + '. ' + r).join('\n') + (totale ? '\n\n' + totale : ''));
}

// dal menu: manda subito quelli rimasti in attesa (meno di 10 / 5)
function mandaRiepiloghiOra() {
  const props = PropertiesService.getScriptProperties();
  let n = 0;
  Object.keys(OGNI).forEach((tipo) => {
    const v = JSON.parse(props.getProperty('NOTIF_' + tipo) || '[]');
    if (v.length && mandaRiepilogo_(tipo, v, '')) { props.deleteProperty('NOTIF_' + tipo); n += v.length; }
  });
  SpreadsheetApp.getUi().alert(n ? 'Riepilogo mandato: ' + n + ' persone.' : 'Nessuno in attesa.');
}

// ---------------------------------------------------------------- Telegram
// Le notifiche arrivano su Telegram, una per persona, in tempo reale. Il codice del bot non sta nel codice: lo salva "Collega Telegram".
const TG_TITOLO = { lista: '🆕 in lista: ', backstage: '🍾 backstage: ', staff: '🛠️ staff registrato: ', capodanno: '🎆 capodanno, richiesta: ', blacklist: '🚫 blacklist, ha provato a iscriversi: ' };
function telegramAttivo_() {
  const p = PropertiesService.getScriptProperties();
  return !!(p.getProperty('TG_TOKEN') && p.getProperty('TG_CHAT')) && p.getProperty('NOTIFICHE') !== 'no';
}
function tg_(testo, token, chat) {                     // true se Telegram l'ha ricevuto
  try {
    const p = PropertiesService.getScriptProperties();
    token = token || p.getProperty('TG_TOKEN'); chat = chat || p.getProperty('TG_CHAT');
    if (!token || !chat) return false;
    const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'post', muteHttpExceptions: true,
      payload: { chat_id: String(chat), text: String(testo).slice(0, 4000), disable_web_page_preview: 'true' },
    });
    return r.getResponseCode() === 200;
  } catch (err) { console.error('telegram', err); return false; }
}

function collegaTelegram() {
  const ui = SpreadsheetApp.getUi();
  const p = PropertiesService.getScriptProperties();
  const r = ui.prompt('Collega Telegram', 'Incolla il codice del bot che ti ha dato @BotFather (tipo 123456:ABC…).\nPrima scrivi /start al tuo bot su Telegram.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const token = r.getResponseText().trim();
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) return ui.alert('Questo non sembra il codice di un bot. Copialo di nuovo da @BotFather.');
  const chiedi = (metodo) => JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + metodo, { muteHttpExceptions: true }).getContentText() || '{}');
  if (!chiedi('getMe').ok) return ui.alert('Telegram non riconosce questo codice. Controllalo e riprova.');
  const agg = chiedi('getUpdates');
  const chat = ((agg.result || []).map((u) => u.message && u.message.chat).filter((c) => c && c.type === 'private').pop() || {}).id;
  p.setProperty('TG_TOKEN', token);
  if (!chat) return ui.alert('Codice salvato. Ora apri il tuo bot su Telegram, scrivigli /start, e rifai "Collega Telegram".');
  p.setProperty('TG_CHAT', String(chat));
  const ok = tg_('😈 zonacalda collegato. da ora ti arriva qui ogni iscrizione, conferma, rifiuto, backstage e staff.');
  ui.alert(ok ? 'Telegram collegato: ti è arrivato un messaggio di prova.' : 'Salvato, ma il messaggio di prova non è partito. Riprova tra poco.');
}

function provaTelegram() {
  SpreadsheetApp.getUi().alert(tg_('prova zonacalda: le notifiche funzionano.') ? 'Messaggio mandato su Telegram.' : 'Telegram non collegato o non raggiungibile.');
}

function scollegaTelegram() {
  const p = PropertiesService.getScriptProperties();
  p.deleteProperty('TG_TOKEN'); p.deleteProperty('TG_CHAT');
  SpreadsheetApp.getUi().alert('Telegram scollegato: le notifiche tornano per mail, a riepilogo.');
}

function notificheAccese() {
  PropertiesService.getScriptProperties().setProperty('NOTIFICHE', 'sì');
  SpreadsheetApp.getUi().alert('Notifiche accese: una mail ogni 10 iscritti in lista, ogni 5 prenotazioni backstage e ogni 5 staff.');
}

function notificheSpente() {
  PropertiesService.getScriptProperties().setProperty('NOTIFICHE', 'no');
  SpreadsheetApp.getUi().alert('Notifiche spente.');
}

function manda_(a, m) {
  posta_({ to: a, subject: m.oggetto, body: m.testo, htmlBody: m.html, name: MAIL.mittente, replyTo: MAIL.rispondiA });
}

// ---------------------------------------------------------------- mail: Brevo (se collegato), altrimenti Gmail
// Brevo: gratis fino a 300 mail al giorno (BREVO_LIMITE per cambiarlo), mittente col vostro dominio.
// Se Brevo non risponde o rifiuta (per esempio limite del giorno finito), la mail parte da Gmail come prima.
function brevoAttivo_() {
  const p = PropertiesService.getScriptProperties();
  return !!(p.getProperty('BREVO_KEY') && p.getProperty('BREVO_MITTENTE'));
}
function oggi_() { return Utilities.formatDate(new Date(), 'Europe/Rome', 'yyyy-MM-dd'); }
function brevoUsate_() {
  const p = PropertiesService.getScriptProperties();
  const v = JSON.parse(p.getProperty('BREVO_CONTO') || '{}');
  return v.giorno === oggi_() ? Number(v.n || 0) : 0;
}
function quotaMail_() {
  let gmail = 0;
  try { gmail = MailApp.getRemainingDailyQuota(); } catch (err) { console.error(err); }
  if (!brevoAttivo_()) return gmail;
  const limite = Number(PropertiesService.getScriptProperties().getProperty('BREVO_LIMITE') || 300);
  return Math.max(0, limite - brevoUsate_()) + gmail;
}
// opz come MailApp.sendEmail: to, subject, body, htmlBody, name, replyTo, inlineImages { qr }, attachments [blob]
function posta_(opz) {
  if (brevoAttivo_()) {
    try { brevo_(opz); return 'brevo'; } catch (err) { console.error('brevo, provo con gmail', err); }
  }
  MailApp.sendEmail(opz);
  return 'gmail';
}
function brevo_(opz) {
  const p = PropertiesService.getScriptProperties();
  const limite = Number(p.getProperty('BREVO_LIMITE') || 300);
  if (brevoUsate_() >= limite) throw new Error('brevo: limite di oggi raggiunto');
  let html = opz.htmlBody || '';
  const allegati = (opz.attachments || []).map((b) => ({ name: b.getName(), content: Utilities.base64Encode(b.getBytes()) }));
  if (opz.inlineImages && opz.inlineImages.qr) {
    // Brevo non mette immagini dentro la mail: il QR va in allegato, e al suo posto un riquadro che apre il pass
    html = html.replace(/<img src="cid:qr"[^>]*>/, '<a href="' + (String(opz.body).match(/https?:\/\/\S+/) || [''])[0] +
      '" style="display:block;width:240px;padding:40px 0;color:#050505;font-size:18px;font-weight:700;text-align:center;text-decoration:none;">il tuo QR:<br>tocca qui<br>(è anche in allegato)</a>');
    if (!allegati.length) allegati.push({ name: 'zonacalda-ingresso.gif', content: Utilities.base64Encode(opz.inlineImages.qr.getBytes()) });
  }
  const corpo = {
    sender: { name: opz.name || MAIL.mittente, email: p.getProperty('BREVO_MITTENTE') },
    to: [{ email: String(opz.to).trim() }],
    subject: opz.subject, textContent: opz.body || '',
  };
  if (html) corpo.htmlContent = html;
  if (opz.replyTo) corpo.replyTo = { email: opz.replyTo };
  if (allegati.length) corpo.attachment = allegati;
  const r = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'api-key': p.getProperty('BREVO_KEY'), accept: 'application/json' },
    payload: JSON.stringify(corpo),
  });
  const codice = r.getResponseCode();
  if (codice < 200 || codice >= 300) throw new Error('brevo ' + codice + ': ' + String(r.getContentText()).slice(0, 300));
  p.setProperty('BREVO_CONTO', JSON.stringify({ giorno: oggi_(), n: brevoUsate_() + 1 }));
}

function collegaBrevo() {
  const ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties();
  const k = ui.prompt('Collega Brevo (1/2)', 'Incolla la chiave API di Brevo (Brevo → SMTP e API → Chiavi API → Genera una nuova chiave; inizia con xkeysib-).\nLa chiave resta solo qui nello script.', ui.ButtonSet.OK_CANCEL);
  if (k.getSelectedButton() !== ui.Button.OK) return;
  const chiave = k.getResponseText().trim();
  if (!/^xkeysib-[A-Za-z0-9-]{20,}$/.test(chiave)) return ui.alert('Questa non sembra una chiave API di Brevo (deve iniziare con xkeysib-). Copiala di nuovo.');
  const prova = UrlFetchApp.fetch('https://api.brevo.com/v3/account', { muteHttpExceptions: true, headers: { 'api-key': chiave, accept: 'application/json' } });
  if (prova.getResponseCode() !== 200) return ui.alert('Brevo non riconosce questa chiave (risposta ' + prova.getResponseCode() + '). Controllala e riprova.');
  const m = ui.prompt('Collega Brevo (2/2)', 'Indirizzo da cui partono le mail (deve essere verificato su Brevo, meglio con il vostro dominio, es. inviti@zonacaldaclubuse.it):', ui.ButtonSet.OK_CANCEL);
  if (m.getSelectedButton() !== ui.Button.OK) return;
  const mittente = m.getResponseText().trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(mittente)) return ui.alert('Indirizzo non valido.');
  p.setProperty('BREVO_KEY', chiave); p.setProperty('BREVO_MITTENTE', mittente);
  ui.alert('Brevo collegato: le mail partiranno da ' + mittente + '.\nOra fai "Brevo: manda una mail di prova".');
}
function provaBrevo() {
  const ui = SpreadsheetApp.getUi();
  if (!brevoAttivo_()) return ui.alert('Brevo non è collegato: usa "Collega Brevo (mail)".');
  const a = Session.getEffectiveUser().getEmail();
  try {
    brevo_({ to: a, subject: 'zonacalda · prova brevo', body: 'se leggi questa mail, brevo funziona. 😈', name: MAIL.mittente, replyTo: MAIL.rispondiA });
    ui.alert('Mail di prova mandata a ' + a + ' da Brevo. Controlla che sia arrivata (guarda anche nello spam).\nMail Brevo usate oggi: ' + brevoUsate_() + '.');
  } catch (err) { ui.alert('Brevo non ha mandato la mail:\n' + err.message); }
}
// manda a chi usa il foglio le due mail vere (invito e conferma), con un link di prova: non scrive nulla nel foglio
function provaMailClienti() {
  const ui = SpreadsheetApp.getUi();
  const a = Session.getEffectiveUser().getEmail();
  try {
    const link = SERATA.sito + 'invito/?t=prova';
    const m1 = componiMail_(MAIL.invito, { nome: 'Giordano' }, link);
    posta_({ to: a, subject: m1.oggetto + ' (prova)', body: m1.testo, htmlBody: m1.html, name: MAIL.mittente, replyTo: MAIL.rispondiA });
    const luogo = PropertiesService.getScriptProperties().getProperty('LUOGO') || 'via dei prati 4, civitavecchia';
    const conQr = typeof qrcode === 'function';
    const m2 = componiMail_(MAIL.conferma, { nome: 'Giordano' }, link, { luogo, qr: conQr });
    const opz = { to: a, subject: m2.oggetto + ' (prova)', body: m2.testo, htmlBody: m2.html, name: MAIL.mittente, replyTo: MAIL.rispondiA };
    if (conQr) { const qr = qrBlob_('prova'); opz.inlineImages = { qr: qr }; opz.attachments = [qr.copyBlob().setName('zonacalda-ingresso.gif')]; }
    posta_(opz);
    ui.alert('Mandate 2 mail di prova a ' + a + ': invito e conferma. Controlla anche lo spam.');
  } catch (err) { ui.alert('Non sono riuscito a mandarle:\n' + err.message); }
}
function scollegaBrevo() {
  const p = PropertiesService.getScriptProperties();
  p.deleteProperty('BREVO_KEY'); p.deleteProperty('BREVO_MITTENTE');
  SpreadsheetApp.getUi().alert('Brevo scollegato: le mail tornano a partire da Gmail.');
}

// ---------------------------------------------------------------- SMS con Brevo (insieme alla mail dell'invito)
// Spento finché non lo accendi dal menu "Collega SMS Brevo". Un solo SMS per persona (registro nel foglio "sms inviati"),
// tetto giornaliero (SMS_LIMITE). Se Brevo rifiuta l'SMS, la mail parte lo stesso e i pulsanti SMS / WhatsApp della regia restano come prima.
const FOGLIO_SMS = 'sms inviati';
let SMS_GIA_ = null;                                       // id già mandati, letti una volta sola per esecuzione
function smsAttivo_() {
  const p = PropertiesService.getScriptProperties();
  return p.getProperty('SMS_ATTIVO') === 'si' && !!p.getProperty('BREVO_KEY');
}
function smsMittente_() { return PropertiesService.getScriptProperties().getProperty('SMS_MITTENTE') || 'ZONACALDA'; }
function smsLimite_() { return Number(PropertiesService.getScriptProperties().getProperty('SMS_LIMITE') || 500); }
function smsUsati_() {
  const v = JSON.parse(PropertiesService.getScriptProperties().getProperty('SMS_CONTO') || '{}');
  return v.giorno === oggi_() ? Number(v.n || 0) : 0;
}
function smsSenzaAccenti_(t) {                             // testo solo con lettere semplici: un SMS con emoji o simboli costa molti più crediti
  return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .,:;!?'\-\/\n]/g, '').replace(/ +/g, ' ').trim();
}
function smsTestoInvito_(nome, link) {
  const n = smsSenzaAccenti_(nome).toLowerCase() || 'ciao';
  // con gli emoji l'SMS è "unicode": 70 caratteri per blocco, quindi di solito 2 crediti invece di 1
  return '😈 ' + n + ', sei da zona calda 🔥\n‼️ CONFERMA ORA ⬇️\n' + link;
}
function smsTestoSollecito_(nome, link) {
  const n = smsSenzaAccenti_(nome).toLowerCase() || 'ciao';
  return n + ', il tuo posto ti aspetta. CONFERMA ORA: ' + link + '\nsenza conferma passa a un altro.';
}
function smsTestoBackstage_(nome, link) {
  const n = smsSenzaAccenti_(nome).toLowerCase() || 'ciao';
  return '😈 ' + n + ', sei nel backstage 🔥\n‼️ SCARICA IL TUO PASS ⬇️\n' + link;
}
function smsTestoConfermato_(nome, link) {
  const n = smsSenzaAccenti_(nome).toLowerCase() || 'ciao';
  return '😈 ' + n + ', sei in lista 🔥\n‼️ IL TUO INGRESSO ⬇️\n' + link;
}
function smsTestoStaff_(nome, link) {
  const n = smsSenzaAccenti_(nome).toLowerCase() || 'ciao';
  return '😈 ' + n + ', sei dello staff 🔥\n‼️ IL TUO PASS ⬇️\n' + link;
}
function smsTestoProva_() {                                 // chiaramente di prova: non somiglia a quello dei clienti (con emoji, per provare anche quelli)
  return 'PROVA zonacalda 😈 questo è un SMS di test, non è un invito. Se lo leggi, gli SMS funzionano 🔥 ' + SERATA.sito;
}
function foglioSms_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(FOGLIO_SMS);
  if (!sh) { sh = ss.insertSheet(FOGLIO_SMS); sh.getRange(1, 1, 1, 3).setValues([['quando', 'id', 'esito']]).setFontWeight('bold'); }
  return sh;
}
function smsGiaMandato_(chiave) {
  if (!SMS_GIA_) {
    SMS_GIA_ = {};
    const sh = foglioSms_(), n = sh.getLastRow() - 1;
    if (n > 0) sh.getRange(2, 2, n, 2).getValues().forEach((r) => { if (r[1] === 'ok') SMS_GIA_[String(r[0])] = true; });
  }
  return !!SMS_GIA_[chiave];
}
// una chiamata a Brevo: torna { ok, crediti } oppure scrive l'errore e torna { ok: false, errore }
function brevoSms_(destinatario, testo, tag, unicode) {
  const p = PropertiesService.getScriptProperties();
  const num = String(destinatario || '').replace(/\D/g, '');
  if (num.length < 10) return { ok: false, errore: 'numero non valido' };
  const corpo = JSON.stringify({ sender: smsMittente_(), recipient: num, content: testo, type: 'transactional', tag: tag || 'invito', unicodeEnabled: !!unicode });
  const chiama = (url) => UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'api-key': p.getProperty('BREVO_KEY'), accept: 'application/json' }, payload: corpo });
  let r = chiama('https://api.brevo.com/v3/transactionalSMS/send');
  if (r.getResponseCode() === 404) r = chiama('https://api.brevo.com/v3/transactionalSMS/sms');
  const codice = r.getResponseCode(), txt = String(r.getContentText() || '');
  if (codice >= 200 && codice < 300) {
    let j = {}; try { j = JSON.parse(txt); } catch (err) { /* risposta senza json */ }
    p.setProperty('SMS_CONTO', JSON.stringify({ giorno: oggi_(), n: smsUsati_() + 1 }));
    if (j.remainingCredits != null) p.setProperty('SMS_CREDITI', String(j.remainingCredits));
    return { ok: true, crediti: j.remainingCredits, usati: j.usedCredits };
  }
  const errore = 'brevo ' + codice + ': ' + txt.slice(0, 200);
  p.setProperty('SMS_ERRORE', oggi_() + ' ' + errore);
  return { ok: false, errore };
}
// l'SMS dell'invito, insieme alla mail. true se è partito adesso
function mandaSmsInvito_(x, token) {
  if (!smsAttivo_()) return false;
  const tok = token || x[C.token];
  const chiave = String(x[C.id] || '').trim() || tok;
  const tel = normalizzaTelefono_(String(x[C.telefono] || '').replace(/^'/, ''));
  if (!tok || !chiave || tel.replace(/\D/g, '').length < 10) return false;
  try {
    if (smsGiaMandato_(chiave)) return false;               // già partito: niente doppioni
    if (smsUsati_() >= smsLimite_()) return false;          // tetto di oggi raggiunto
    const r = brevoSms_(tel, smsTestoInvito_(x[C.nome], SERATA.sito + 'invito/?t=' + tok), 'invito', true);
    if (!r.ok) { console.error('sms invito', r.errore); return false; }
    foglioSms_().appendRow([new Date(), chiave, 'ok']);
    SMS_GIA_[chiave] = true;
    return true;
  } catch (err) { console.error('sms invito', err); return false; }
}

// il pass del backstage per SMS, quando la prenotazione è confermata (dalla regia, o dal menu per chi hai confermato nel foglio). Un solo SMS per prenotazione
function mandaSmsBackstage_(x) {
  if (!smsAttivo_()) return false;
  const tok = String(x[CB.token] || '').trim(), id = String(x[CB.id] || '').trim() || tok;
  const chiave = 'bk-' + id;
  const tel = normalizzaTelefono_(String(x[CB.telefono] || '').replace(/^'/, ''));
  if (!tok || !id || tel.replace(/\D/g, '').length < 10) return false;
  try {
    if (smsGiaMandato_(chiave)) return false;
    if (smsUsati_() >= smsLimite_()) return false;
    const r = brevoSms_(tel, smsTestoBackstage_(x[CB.nome], SERATA.sito + 'backstage/?t=' + tok), 'backstage', true);
    if (!r.ok) { console.error('sms backstage', r.errore); return false; }
    foglioSms_().appendRow([new Date(), chiave, 'ok']);
    SMS_GIA_[chiave] = true;
    return true;
  } catch (err) { console.error('sms backstage', err); return false; }
}
// il tasto "SMS Brevo" della regia: manda ora l'SMS a una persona (invito, ingresso, pass backstage o pass staff).
// se quella persona l'ha già ricevuto, risponde "gia" e la regia chiede se rimandarlo (forza)
function smsBrevoRegia_(r) {
  if (!smsAttivo_()) return { ok: false, errore: 'spento' };
  const tipo = String(r.tipo || ''), id = String(r.id || '').trim();
  if (!id) return { ok: false, errore: 'persona' };
  let x, tel, testo, chiave, tag = tipo;
  if (tipo === 'invito' || tipo === 'confermato') {
    x = dati_(foglio_()).find((y) => String(y[C.id]) === id);
    if (!x || !String(x[C.token]).trim()) return { ok: false, errore: 'persona' };
    if (tipo === 'confermato' && x[C.stato] !== 'confermato' && x[C.stato] !== 'entrato') return { ok: false, errore: 'stato', stato: x[C.stato] };
    tel = normalizzaTelefono_(String(x[C.telefono] || '').replace(/^'/, ''));
    const link = SERATA.sito + 'invito/?t=' + x[C.token];
    testo = tipo === 'invito' ? smsTestoInvito_(x[C.nome], link) : smsTestoConfermato_(x[C.nome], link);
    chiave = tipo === 'invito' ? id : 'cf-' + id;
  } else if (tipo === 'backstage') {
    x = datiBk_().find((y) => String(y[CB.id]) === id);
    if (!x || !String(x[CB.token]).trim()) return { ok: false, errore: 'persona' };
    tel = normalizzaTelefono_(String(x[CB.telefono] || '').replace(/^'/, ''));
    testo = smsTestoBackstage_(x[CB.nome], SERATA.sito + 'backstage/?t=' + x[CB.token]);
    chiave = 'bk-' + id;
  } else if (tipo === 'staff') {
    x = datiStaff_().find((y) => String(y[CS.id]) === id);
    if (!x || !String(x[CS.token]).trim()) return { ok: false, errore: 'persona' };
    tel = normalizzaTelefono_(String(x[CS.telefono] || '').replace(/^'/, ''));
    testo = smsTestoStaff_(x[CS.nome], SERATA.sito + 'staff/?t=' + x[CS.token]);
    chiave = 'st-' + id;
  } else return { ok: false, errore: 'tipo' };
  if (tel.replace(/\D/g, '').length < 10) return { ok: false, errore: 'numero' };
  if (smsGiaMandato_(chiave) && r.forza !== true) return { ok: false, errore: 'gia' };
  if (smsUsati_() >= smsLimite_()) return { ok: false, errore: 'limite' };
  const b = brevoSms_(tel, testo, tag, true);
  if (!b.ok) return { ok: false, errore: 'brevo', dettaglio: String(b.errore || ''), crediti: /credit|balance/i.test(String(b.errore || '')) };
  foglioSms_().appendRow([new Date(), chiave, 'ok']); SMS_GIA_[chiave] = true;
  if (tipo !== 'confermato') segnaInvio_({ tipo, id, si: true });                // come "mandato" nelle liste della regia
  return { ok: true, smsbrevo: true, crediti: PropertiesService.getScriptProperties().getProperty('SMS_CREDITI') || '' };
}
function mandaSmsBackstageMancanti() {
  const ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties();
  if (!smsAttivo_()) return ui.alert('Gli SMS Brevo sono spenti: usa "Collega SMS Brevo (accendi)".');
  SMS_GIA_ = null;
  const tel = (x) => normalizzaTelefono_(String(x[CB.telefono] || '').replace(/^'/, ''));
  const chiave = (x) => 'bk-' + (String(x[CB.id] || '').trim() || x[CB.token]);
  const conf = datiBk_().filter((x) => x[CB.token] && x[CB.stato] === 'confermato' && tel(x).replace(/\D/g, '').length >= 10);
  const mancanti = conf.filter((x) => !smsGiaMandato_(chiave(x)) && !x[CB.wa_inviato]);
  const aMano = conf.filter((x) => !smsGiaMandato_(chiave(x)) && x[CB.wa_inviato]).length;
  if (!mancanti.length) return ui.alert('Nessun SMS da mandare: tutti i backstage confermati con un numero valido l\'hanno già ricevuto' + (aMano ? ' (' + aMano + ' li hai segnati come mandati a mano)' : '') + '.');
  const resta = Math.max(0, smsLimite_() - smsUsati_());
  const r = ui.alert('Pass backstage per SMS', 'Mando il pass del backstage (con gli emoji, di solito 2 crediti ciascuno) a ' + mancanti.length + ' prenotazioni confermate che non lo hanno ricevuto.\n' +
    (aMano ? aMano + ' li salto: li hai segnati come mandati a mano.\n' : '') +
    'SMS ancora inviabili oggi: ' + resta + (resta < mancanti.length ? ' (meno di ' + mancanti.length + ': gli altri dopo, rilanciando questa voce).' : '.') +
    '\nCrediti Brevo (ultimo invio): ' + (p.getProperty('SMS_CREDITI') || 'non noto') + '.\n\nProcedo?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  p.deleteProperty('SMS_ERRORE');
  const inizio = Date.now();
  let mandati = 0, fermo = '';
  for (let i = 0; i < mancanti.length; i++) {
    if (Date.now() - inizio > 270000) { fermo = 'tempo'; break; }
    if (smsUsati_() >= smsLimite_()) { fermo = 'limite'; break; }
    if (mandaSmsBackstage_(mancanti[i])) { mandati++; continue; }
    const err = p.getProperty('SMS_ERRORE');
    if (err && /credit|balance/i.test(err)) { fermo = 'crediti'; break; }
  }
  const rimasti = mancanti.length - mandati;
  const err = p.getProperty('SMS_ERRORE');
  ui.alert('SMS mandati: ' + mandati + '.' + (rimasti ? '\nDa mandare ancora: ' + rimasti + (fermo === 'crediti' ? ' (crediti finiti: ricaricali su Brevo e rilancia questa voce).' :
    fermo === 'limite' ? ' (tetto di oggi raggiunto: alza il limite con "Collega SMS Brevo" o rilancia domani).' : fermo === 'tempo' ? ' (tempo finito: rilancia questa voce).' : '.') : '') +
    (err && !fermo ? '\nUltimo errore: ' + err : ''));
}

// "ti stiamo aspettando" solo per SMS (niente mail) a chi è invitato e non ha ancora risposto. Una volta al giorno a testa; si può rilanciare.
function solleciti_() {                                    // id già sollecitati oggi
  const sh = foglioSms_(), n = sh.getLastRow() - 1, oggi = oggi_(), fatti = {};
  if (n > 0) sh.getRange(2, 1, n, 3).getValues().forEach((r) => {
    if (r[2] === 'sollecito' && Utilities.formatDate(new Date(r[0]), 'Europe/Rome', 'yyyy-MM-dd') === oggi) fatti[String(r[1])] = true;
  });
  return fatti;
}
function sollecitaSms() {
  const ui = SpreadsheetApp.getUi();
  if (!smsAttivo_()) return ui.alert('Gli SMS Brevo sono spenti: usa "Collega SMS Brevo (accendi)".');
  const tel = (x) => normalizzaTelefono_(String(x[C.telefono] || '').replace(/^'/, ''));
  const aperti = dati_(foglio_()).filter((x) => x[C.stato] === 'invitato' && x[C.token] && tel(x).replace(/\D/g, '').length >= 10);
  if (!aperti.length) return ui.alert('Nessun invitato in attesa con un numero valido: non c\'è nessuno da sollecitare.');
  const fatti = solleciti_();
  const da = aperti.filter((x) => !fatti[String(x[C.id] || x[C.token])]);
  if (!da.length) return ui.alert('Oggi hai già sollecitato tutti gli invitati in attesa (' + aperti.length + '). Riprova domani.');
  const resta = Math.max(0, smsLimite_() - smsUsati_());
  const r = ui.alert('Sollecita con gli SMS', 'Mando solo un SMS (niente mail) a ' + da.length + ' invitati che non hanno ancora confermato.\n' +
    'SMS ancora inviabili oggi: ' + resta + (resta < da.length ? ' (meno di ' + da.length + ': gli altri li mandi dopo, rilanciando questa voce).' : '.') +
    '\nCrediti Brevo (ultimo invio): ' + (PropertiesService.getScriptProperties().getProperty('SMS_CREDITI') || 'non noto') + '.\n\nProcedo?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  const inizio = Date.now(), sh = foglioSms_();
  let mandati = 0, errori = 0, ultimo = '';
  for (let i = 0; i < da.length; i++) {
    if (Date.now() - inizio > 270000) break;               // quasi 5 minuti: il resto al prossimo giro
    if (smsUsati_() >= smsLimite_()) break;
    const x = da[i];
    const out = brevoSms_(tel(x), smsTestoSollecito_(x[C.nome], SERATA.sito + 'invito/?t=' + x[C.token]), 'sollecito');
    if (out.ok) { sh.appendRow([new Date(), String(x[C.id] || x[C.token]), 'sollecito']); mandati++; }
    else { errori++; ultimo = out.errore; if (/credit|balance/i.test(out.errore)) break; }   // crediti finiti: inutile insistere
  }
  const rimasti = da.length - mandati - errori;
  ui.alert('SMS di sollecito mandati: ' + mandati + '.' + (errori ? '\nNon partiti: ' + errori + '. Ultimo errore: ' + ultimo : '') +
    (rimasti > 0 ? '\nDa mandare ancora: ' + rimasti + ' (tempo, limite di oggi o crediti): rilancia questa voce.' : ''));
}

// Rimanda l'SMS d'invito a chi non l'ha ricevuto (crediti finiti, errore di Brevo, SMS spenti quando è stato invitato).
// Salta chi ha già l'SMS registrato e chi hai già segnato come "mandato" a mano. Si può rilanciare: riparte da chi manca.
function rimandaSmsMancanti() {
  const ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties();
  if (!smsAttivo_()) return ui.alert('Gli SMS Brevo sono spenti: usa "Collega SMS Brevo (accendi)".');
  SMS_GIA_ = null;
  const tel = (x) => normalizzaTelefono_(String(x[C.telefono] || '').replace(/^'/, ''));
  const chiave = (x) => String(x[C.id] || '').trim() || x[C.token];
  const aperti = dati_(foglio_()).filter((x) => x[C.stato] === 'invitato' && x[C.token] && tel(x).replace(/\D/g, '').length >= 10);
  const mancanti = aperti.filter((x) => !smsGiaMandato_(chiave(x)) && !x[C.wa_inviato]);
  const aMano = aperti.filter((x) => !smsGiaMandato_(chiave(x)) && x[C.wa_inviato]).length;
  if (!mancanti.length) return ui.alert('Nessun SMS da rimandare: tutti gli invitati in attesa l\'hanno già ricevuto' + (aMano ? ' (' + aMano + ' li hai segnati come mandati a mano)' : '') + '.');
  const resta = Math.max(0, smsLimite_() - smsUsati_());
  const r = ui.alert('Rimanda gli SMS mancanti', 'Mando l\'SMS d\'invito (con gli emoji, di solito 2 crediti ciascuno) a ' + mancanti.length + ' invitati che non lo hanno ricevuto.\n' +
    (aMano ? aMano + ' li salto: li hai segnati come mandati a mano.\n' : '') +
    'SMS ancora inviabili oggi: ' + resta + (resta < mancanti.length ? ' (meno di ' + mancanti.length + ': gli altri dopo, rilanciando questa voce).' : '.') +
    '\nCrediti Brevo (ultimo invio): ' + (p.getProperty('SMS_CREDITI') || 'non noto') + '.\n\nProcedo?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  p.deleteProperty('SMS_ERRORE');
  const inizio = Date.now();
  let mandati = 0, fermo = '';
  for (let i = 0; i < mancanti.length; i++) {
    if (Date.now() - inizio > 270000) { fermo = 'tempo'; break; }          // quasi 5 minuti: il resto al prossimo giro
    if (smsUsati_() >= smsLimite_()) { fermo = 'limite'; break; }
    if (mandaSmsInvito_(mancanti[i])) { mandati++; continue; }
    const err = p.getProperty('SMS_ERRORE');
    if (err && /credit|balance/i.test(err)) { fermo = 'crediti'; break; }   // crediti finiti: inutile insistere
  }
  const rimasti = mancanti.length - mandati;
  const err = p.getProperty('SMS_ERRORE');
  ui.alert('SMS mandati: ' + mandati + '.' + (rimasti ? '\nDa mandare ancora: ' + rimasti + (fermo === 'crediti' ? ' (crediti finiti: ricaricali su Brevo e rilancia questa voce).' :
    fermo === 'limite' ? ' (tetto di oggi raggiunto: alza il limite con "Collega SMS Brevo" o rilancia domani).' : fermo === 'tempo' ? ' (tempo finito: rilancia questa voce).' : '.') : '') +
    (err && !fermo ? '\nUltimo errore: ' + err : ''));
}

function collegaSms() {
  const ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties();
  if (!p.getProperty('BREVO_KEY')) return ui.alert('Prima collega Brevo: usa "Collega Brevo (mail)".');
  const m = ui.prompt('SMS Brevo (1/2)', 'Nome che compare come mittente dell\'SMS (3-11 caratteri, senza accenti; meglio senza spazi). Es. ZONACALDA.', ui.ButtonSet.OK_CANCEL);
  if (m.getSelectedButton() !== ui.Button.OK) return;
  const mitt = m.getResponseText().trim();
  if (!/^[A-Za-z0-9 .\-]{3,11}$/.test(mitt)) return ui.alert('Mittente non valido: da 3 a 11 caratteri, solo lettere e numeri.');
  const l = ui.prompt('SMS Brevo (2/2)', 'Massimo di SMS al giorno (ogni SMS costa crediti Brevo). Consigliato: 500.', ui.ButtonSet.OK_CANCEL);
  if (l.getSelectedButton() !== ui.Button.OK) return;
  const lim = Number(l.getResponseText().trim());
  if (!(lim >= 1 && lim <= 5000)) return ui.alert('Numero non valido (da 1 a 5000).');
  p.setProperty('SMS_MITTENTE', mitt); p.setProperty('SMS_LIMITE', String(Math.floor(lim))); p.setProperty('SMS_ATTIVO', 'si');
  ui.alert('SMS Brevo acceso. Mittente: ' + mitt + ' · massimo ' + Math.floor(lim) + ' al giorno.\nDa ora, ogni invito manda anche un SMS (una volta sola per persona).\nPrima fai "SMS Brevo: manda una prova" sul tuo telefono.');
}
function provaSms() {
  const ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties();
  if (!p.getProperty('BREVO_KEY')) return ui.alert('Prima collega Brevo: usa "Collega Brevo (mail)".');
  const t = ui.prompt('SMS Brevo: prova', 'Numero a cui mandare l\'SMS di prova (con prefisso, es. +39 333 1234567):', ui.ButtonSet.OK_CANCEL);
  if (t.getSelectedButton() !== ui.Button.OK) return;
  const tel = normalizzaTelefono_(t.getResponseText());
  const r = brevoSms_(tel, smsTestoProva_(), 'prova', true);
  ui.alert(r.ok ? 'SMS di prova mandato a ' + tel + '. Controlla il telefono: se arriva da "' + smsMittente_() + '" va tutto bene; se arriva da un numero strano, il nome mittente non è stato accettato.' +
    (r.crediti != null ? '\nCrediti SMS rimasti: ' + r.crediti + '.' : '') : 'Brevo non ha mandato l\'SMS:\n' + r.errore + '\n\nSe parla di crediti, compra crediti SMS su Brevo; se parla del mittente, cambia nome con "Collega SMS Brevo".');
}
function statoSms() {
  const p = PropertiesService.getScriptProperties();
  // crediti SMS letti adesso da Brevo (account → piani di tipo "sms"); se Brevo non risponde resta l'ultimo valore noto
  let adesso = '';
  try {
    const chiave = p.getProperty('BREVO_KEY');
    if (chiave) {
      const r = UrlFetchApp.fetch('https://api.brevo.com/v3/account', { muteHttpExceptions: true, headers: { 'api-key': chiave, accept: 'application/json' } });
      if (r.getResponseCode() === 200) {
        const piani = (JSON.parse(r.getContentText()).plan || []).filter((x) => String(x.type).toLowerCase() === 'sms');
        adesso = piani.length ? String(piani.reduce((t, x) => t + Number(x.credits || 0), 0)) : 'Brevo non mostra un saldo SMS';
        if (piani.length) p.setProperty('SMS_CREDITI', adesso);
      } else adesso = 'Brevo ha risposto ' + r.getResponseCode();
    }
  } catch (err) { adesso = 'non letti (' + err.message + ')'; }
  SpreadsheetApp.getUi().alert('SMS Brevo: ' + (p.getProperty('SMS_ATTIVO') === 'si' ? 'ACCESO' : 'spento') +
    '\nMittente: ' + smsMittente_() + '\nOggi: ' + smsUsati_() + ' / ' + smsLimite_() +
    '\nCrediti SMS adesso: ' + (adesso || 'Brevo non collegato') +
    '\nUltimo saldo noto dall\'ultimo invio: ' + (p.getProperty('SMS_CREDITI') || 'non noto') +
    '\nUn SMS con emoji usa circa 8,7 crediti, uno senza circa 4,3.' +
    '\nUltimo errore: ' + (p.getProperty('SMS_ERRORE') || 'nessuno'));
}
function spegniSms() {
  PropertiesService.getScriptProperties().setProperty('SMS_ATTIVO', 'no');
  SpreadsheetApp.getUi().alert('SMS Brevo spento: gli inviti mandano solo la mail.');
}

// ---------------------------------------------------------------- staff
// Si registra solo chi è già scritto (nome e cognome) nel foglio "staff". Nessun limite d'età.
function registraStaff_(r) {
  if (r.sito) return { ok: true, gia: true };                 // campo trappola per i bot
  const nome = pulisci_(r.nome, 60), cognome = pulisci_(r.cognome, 60);
  const telefono = normalizzaTelefono_(r.telefono);
  if (!nome || !cognome) return { ok: false, errore: 'campi' };
  if (telefono.replace(/\D/g, '').length < 8) return { ok: false, errore: 'telefono' };
  if (r.informativa !== true) return { ok: false, errore: 'informativa' };

  // troppi tentativi con nomi sbagliati: stop per 10 minuti
  const cache = CacheService.getScriptCache();
  const tentativi = Number(cache.get('staff_errori') || 0);
  if (tentativi >= 30) return { ok: false, errore: 'bloccato' };

  const sh = foglioStaff_();
  if (!sh) return { ok: false, errore: 'non_abilitato' };
  const righe = datiStaff_();
  const n = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const i = righe.findIndex((x) => n(x[CS.cognome]) && x[CS.stato] !== 'escluso' &&
    ((n(x[CS.nome]) === n(nome) && n(x[CS.cognome]) === n(cognome)) || (n(x[CS.nome]) === n(cognome) && n(x[CS.cognome]) === n(nome))));
  if (i < 0) { cache.put('staff_errori', String(tentativi + 1), 600); return { ok: false, errore: 'non_abilitato' }; }

  const x = righe[i];
  // già registrato: il pass lo manda l'organizzatore su WhatsApp. se lo stato è stato rimesso su "abilitato" (nuova serata) il vecchio pass non vale più
  // e ci si può registrare di nuovo: nuovo pass, e via le tracce di sabato (ingresso e "pass mandato")
  if (x[CS.token] && x[CS.stato] !== 'abilitato') return { ok: true, gia: true };
  const token = 's' + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 31);
  const id = 's' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
  scriviStaff_(sh, i, { telefono: "'" + telefono, token, id, registrato_il: new Date(), entrato_il: '', wa_inviato: '', stato: 'registrato' }, x);
  accodaDoppioni_('staff', x[CS.nome], x[CS.cognome], telefono, '');
  accoda_('staff', (x[CS.nome] + ' ' + x[CS.cognome]).toLowerCase(),
    'staff registrati: ' + righe.filter((y) => y[CS.token] && y[CS.stato] !== 'abilitato').length + ' su ' + righe.filter((y) => y[CS.cognome]).length);
  return { ok: true, nome: x[CS.nome] };
}

// ---------------------------------------------------------------- doppioni tra lista, staff e backstage
// Chi si registra in un posto ed è già in un altro (una ragazza che sbaglia pagina, un amico che prenota due volte):
// arriva un avviso su Telegram (o per mail se Telegram non c'è), così lo controlli e togli la riga di troppo.
// Si confronta il telefono, la mail e il nome (anche con nome e cognome scambiati). Nessuna scrittura: solo lettura.
// Il controllo dei doppioni non rallenta chi si iscrive: si mette in coda e lo fa il lavoro automatico (entro un minuto).
// Se il lavoro non c'è, o la coda è piena, si controlla subito, come prima.
const CODA_DOPPIONI = 'CODA_DOPPIONI';
function accodaDoppioni_(dove, nome, cognome, telefono, email) {
  try {
    if (lavoroCodaAttivo_()) {
      const p = PropertiesService.getScriptProperties();
      const coda = JSON.parse(p.getProperty(CODA_DOPPIONI) || '[]');
      coda.push([dove, String(nome || '').slice(0, 40), String(cognome || '').slice(0, 40), String(telefono || '').slice(0, 20), String(email || '').slice(0, 60)]);
      const testo = JSON.stringify(coda);
      if (testo.length < 8500) { p.setProperty(CODA_DOPPIONI, testo); return; }
    }
  } catch (err) { console.error('coda doppioni', err); }
  dopo_(() => controllaDoppioni_(dove, nome, cognome, telefono, email));
}
function elaboraDoppioni_() {
  const p = PropertiesService.getScriptProperties();
  const grezzo = p.getProperty(CODA_DOPPIONI);
  if (!grezzo || grezzo === '[]') return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return;
  let presi = [];
  try { presi = JSON.parse(p.getProperty(CODA_DOPPIONI) || '[]'); p.setProperty(CODA_DOPPIONI, '[]'); } finally { lock.releaseLock(); }
  presi.forEach((v) => controllaDoppioni_(v[0], v[1], v[2], v[3], v[4]));
}

function controllaDoppioni_(dove, nome, cognome, telefono, email) {
  try {
    const ss = SpreadsheetApp.getActive();
    const n = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
    const cifre = (v) => String(v || '').replace(/\D/g, '').replace(/^39(?=3\d{8,9}$)/, '');
    const leggi = (foglio, colonne) => {
      const sh = ss.getSheetByName(foglio);
      if (!sh) return [];
      const k = sh.getLastRow() - 1;
      return k > 0 ? sh.getRange(2, 1, k, colonne.length).getValues() : [];
    };
    const mail = String(email || '').trim().toLowerCase(), tel = cifre(telefono);
    const trovati = [];
    const prova = (etichetta, righe, ix, saltaStati) => righe.forEach((x) => {
      if (!n(x[ix.nome]) && !n(x[ix.cognome])) return;
      if (saltaStati.indexOf(x[ix.stato]) >= 0) return;
      const motivi = [];
      if (tel && ix.telefono >= 0 && cifre(String(x[ix.telefono]).replace(/^'/, '')) === tel) motivi.push('stesso telefono');
      if (mail && ix.email >= 0 && String(x[ix.email]).trim().toLowerCase() === mail) motivi.push('stessa mail');
      if ((n(x[ix.nome]) === n(nome) && n(x[ix.cognome]) === n(cognome)) || (n(x[ix.nome]) === n(cognome) && n(x[ix.cognome]) === n(nome))) motivi.push('stesso nome');
      if (motivi.length) trovati.push(etichetta + ' (' + (x[ix.stato] || 'senza stato') + ': ' + motivi.join(' + ') + ')');
    });
    if (dove !== 'lista') prova('lista', leggi(FOGLIO, COL), C, ['escluso']);
    if (dove !== 'staff') prova('staff', leggi(FOGLIO_STAFF, COL_STAFF), CS, ['escluso']);
    if (dove !== 'backstage') prova('backstage', leggi(FOGLIO_BACKSTAGE, COL_BK), CB, ['annullato']);
    if (!trovati.length) return false;
    const testo = '⚠️ possibile doppione\nnuova registrazione in ' + dove + ': ' + (String(nome) + ' ' + String(cognome)).toLowerCase() +
      '\nrisulta già in:\n- ' + trovati.join('\n- ') + '\ncontrolla e, se è un errore, elimina la riga di troppo.';
    if (telegramAttivo_() && tg_(testo)) return true;
    return notifica_('possibile doppione: ' + (String(nome) + ' ' + String(cognome)).toLowerCase(), testo);
  } catch (err) { console.error('doppioni', err); return false; }
}

function leggiPass_(token) {
  if (/^b[a-f0-9]{20,40}$/.test(String(token || ''))) {        // pass backstage: vale solo dopo la conferma
    const b = datiBk_().find((y) => String(y[CB.token]) === String(token));
    if (!b || b[CB.stato] === 'annullato') return { ok: false, errore: 'pass' };
    if (b[CB.stato] === 'richiesta') return { ok: false, errore: 'non_confermato' };
    return { ok: true, tipo: 'backstage', nome: b[CB.nome], cognome: b[CB.cognome], stato: b[CB.stato] };
  }
  if (!token || !/^s[a-f0-9]{20,40}$/.test(String(token))) return { ok: false, errore: 'pass' };
  const x = datiStaff_().find((y) => String(y[CS.token]) === String(token));
  if (!x || x[CS.stato] === 'escluso' || x[CS.stato] === 'abilitato') return { ok: false, errore: 'pass' };   // "abilitato" = si deve registrare di nuovo: il pass vecchio non vale
  return { ok: true, nome: x[CS.nome], cognome: x[CS.cognome], stato: x[CS.stato] };
}

function preparaStaff() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(FOGLIO_STAFF) || ss.insertSheet(FOGLIO_STAFF);
  sh.getRange(2, CS.telefono + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
  sh.getRange(2, CS.token + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
  const sistemate = riordinaStaff_(sh);           // si può rifare quando si vuole: i dati restano
  sh.setFrozenRows(1);
  sh.getRange(2, CS.stato + 1, sh.getMaxRows() - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATI_STAFF, true).build());
  sh.hideColumns(CS.id + 1, 2);
  coloraInviati_(sh, CS.wa_inviato, COL_STAFF.length);
  SpreadsheetApp.getUi().alert('Foglio "staff" pronto.' + (sistemate ? '\nRighe sistemate (registrate con la versione vecchia): ' + sistemate + '.' : '') + '\nScrivi nome e cognome di chi può registrarsi (colonne A e B), stato "abilitato".\nPagina da mandare allo staff: ' + SERATA.sito + 'staff/\nI pass si mandano dal menu: Pannello pass staff WhatsApp.');
}

// rimette le colonne nell'ordine giusto, anche se le righe sono state scritte da una versione vecchia (con l'email)
function riordinaStaff_(sh) {
  const n = sh.getLastRow();
  if (n < 1) { sh.getRange(1, 1, 1, COL_STAFF.length).setValues([COL_STAFF]).setFontWeight('bold'); return 0; }
  const m = Math.max(sh.getLastColumn(), COL_STAFF.length);
  const tutto = sh.getRange(1, 1, n, m).getValues();
  const testa = tutto[0].map((h) => String(h).trim());
  const conIntestazione = testa.includes('nome') && testa.includes('cognome');
  const vuoto = (v) => v === '' || v == null;
  let sistemate = 0;
  const righe = (conIntestazione ? tutto.slice(1) : tutto).filter((r) => !r.every(vuoto)).map((r) => {
    let o = {};
    if (conIntestazione) testa.forEach((h, i) => { if (h) o[h] = r[i]; });
    else o = { nome: r[0], cognome: r[1], stato: r[2] };
    if (!testa.includes('email') && String(o.registrato_il || '').includes('@')) {
      // scritte con l'email ma sotto le intestazioni nuove: tutto spostato di una colonna
      o = { nome: r[0], cognome: r[1], stato: r[2], telefono: r[3], registrato_il: r[5], entrato_il: r[6], note: r[7], id: r[8], token: r[9] };
      sistemate++;
    } else if (o.email) sistemate++;
    if (!o.stato) o.stato = 'abilitato';
    if (o.telefono) o.telefono = "'" + String(o.telefono).replace(/^'/, '');
    if (o.token) o.token = "'" + String(o.token).replace(/^'/, '');
    return COL_STAFF.map((k) => (o[k] === undefined ? '' : o[k]));
  });
  sh.getRange(1, 1, n, m).clearContent();
  sh.getRange(1, 1, 1, COL_STAFF.length).setValues([COL_STAFF]).setFontWeight('bold');
  if (righe.length) sh.getRange(2, 1, righe.length, COL_STAFF.length).setValues(righe);
  return sistemate;
}

function foglioStaff_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(FOGLIO_STAFF);
  if (sh) assicuraIntestazione_(sh, COL_STAFF, FOGLIO_STAFF);
  return sh;
}

function datiStaff_() {
  const sh = foglioStaff_();
  if (!sh) return [];
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, COL_STAFF.length).getValues() : [];
}

function scriviStaff_(sh, i, campi, riga) {
  Object.keys(campi).forEach((k) => {
    sh.getRange(i + 2, CS[k] + 1).setValue(campi[k]);
    if (riga) riga[CS[k]] = typeof campi[k] === 'string' ? campi[k].replace(/^'/, '') : campi[k];
  });
}

// ---------------------------------------------------------------- utilità
function foglio_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(FOGLIO);
  if (!sh) throw new Error('Manca il foglio "' + FOGLIO + '": usa il menu 😈 Zonacalda → Prepara il foglio.');
  assicuraIntestazione_(sh, COL, FOGLIO);
  return sh;
}

// La riga 1 dei fogli iscritti / backstage / staff deve essere l'intestazione (nome, cognome, …). Se qualcuno la cancella, una persona
// aggiunta finisce in riga 1 e lo script, che legge dalla riga 2, non la vede più (né in regia, né alla porta). Qui si rimette a posto:
// se il foglio è vuoto si scrive l'intestazione, se ci sono dati in riga 1 si inserisce sopra una riga per l'intestazione.
// Una volta per esecuzione. Chi legge soltanto (regia senza lucchetto) non scrive: rimanda la richiesta al percorso con il lucchetto.
let INTEST_ = {};
function senzaIntestazione_(sh) {
  if (sh.getLastRow() < 1) return false;                       // vuoto: niente da proteggere
  if (String(sh.getRange(1, 1).getValue()).trim() === 'nome') return false;
  const testa = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map((h) => String(h).trim());
  return !(testa.includes('nome') && testa.includes('cognome'));   // intestazioni di una versione vecchia: le sistema il riordino
}
function assicuraIntestazione_(sh, colonne, chiave) {
  if (INTEST_[chiave]) return;
  const vuoto = sh.getLastRow() < 1, senza = senzaIntestazione_(sh);
  if (vuoto || senza) {
    if (SOLO_LETTURA_) { DA_COMPLETARE_ = true; return; }
    if (senza) sh.insertRowBefore(1);
    sh.getRange(1, 1, 1, colonne.length).setValues([colonne]).setFontWeight('bold');
    try { sh.setFrozenRows(1); } catch (err) { /* niente */ }
  }
  INTEST_[chiave] = true;
}

function dati_(sh) {
  const n = sh.getLastRow() - 1;
  const righe = n > 0 ? sh.getRange(2, 1, n, COL.length).getValues() : [];
  completaIscritti_(sh, righe);
  return righe;
}

// Righe scritte a mano (o con stato cambiato a mano) senza codice: senza "id" la regia non mostra i tasti e la porta
// non le fa entrare; senza "token" chi è invitato o confermato non ha il link. Si completano da sole, come nel backstage.
function completaIscritti_(sh, righe) {
  righe.forEach((x, i) => {
    if (!String(x[C.nome]).trim() && !String(x[C.cognome]).trim()) return;
    const campi = {};
    if (!String(x[C.id]).trim()) campi.id = 'm' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
    if (!x[C.creato]) campi.creato = new Date();                // riga a mano: da ora in poi ha una data, così l'ordine cronologico la mette al suo posto
    if (!String(x[C.token]).trim() && ['invitato', 'confermato', 'entrato'].indexOf(x[C.stato]) >= 0) campi.token = nuovoToken_();
    if (!Object.keys(campi).length) return;
    if (SOLO_LETTURA_) { DA_COMPLETARE_ = true; return; }   // chi legge soltanto non scrive: lo rifà la richiesta con il lucchetto
    try { scrivi_({ sh, n: i + 2, riga: x }, campi); } catch (err) { console.error('completa iscritti', err); }
  });
}

function trova_(token) {
  if (!token || !/^[A-Za-z0-9]{20,40}$/.test(String(token))) return null;
  const sh = foglio_();
  const righe = dati_(sh);
  const i = righe.findIndex((x) => String(x[C.token]) === String(token));
  return i < 0 ? null : { sh, n: i + 2, riga: righe[i] };
}

function scrivi_(t, campi) {
  Object.keys(campi).forEach((k) => {
    t.riga[C[k]] = campi[k];
    t.sh.getRange(t.n, C[k] + 1).setValue(campi[k]);
  });
}

function nuovoToken_() {
  // inizia sempre con una lettera: il foglio non lo può scambiare per un numero
  return 'z' + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 31);
}

function pulisci_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
}

function normalizzaTelefono_(v) {
  let s = String(v == null ? '' : v).replace(/[^\d+]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+') && s.length >= 9 && s.length <= 10 && s[0] === '3') s = '+39' + s;   // cellulare italiano
  return s.slice(0, 16);
}

// la data di nascita può essere testo "2001-02-02" o una data del foglio: torna sempre "aaaa-mm-gg"
function dataISO_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Rome', 'yyyy-MM-dd');
  const s = String(v || '').replace(/^'/, '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[0];
  const it = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);       // scritta a mano all'italiana: giorno/mese/anno
  if (it) return it[3] + '-' + it[2].padStart(2, '0') + '-' + it[1].padStart(2, '0');
  const d = new Date(s);
  return isNaN(d) ? s : Utilities.formatDate(d, 'Europe/Rome', 'yyyy-MM-dd');
}

function eta_(nascitaISO, alISO) {
  const [a, m, g] = nascitaISO.split('-').map(Number);
  const [A, M, G] = alISO.split('-').map(Number);
  if (!a || !m || !g) return NaN;
  return A - a - ((M < m || (M === m && G < g)) ? 1 : 0);
}

function aggiungiNota_(vecchia, nuova) {
  return vecchia ? vecchia + ' · ' + nuova : nuova;
}

// ---------------------------------------------------------------- backstage
// Prenotazione dalla pagina /backstage: una persona alla volta, 23+, al massimo POSTI_BACKSTAGE (le annullate non contano).
// ---------------------------------------------------------------- capodanno a roma: richieste di informazioni
// Il foglio "capodanno" si crea da solo alla prima richiesta. Una riga per richiesta; "stato" lo cambiate voi (da richiamare, risposto, prenotato…).
const FOGLIO_CAPODANNO = 'capodanno';
const COL_CAPO = ['ricevuto', 'nome', 'cognome', 'telefono', 'email', 'formula', 'persone', 'fascia_eta', 'navetta', 'messaggio', 'stato', 'note'];
const FORMULE_CAPO = ['non so ancora', 'cena gala red carpet 149', 'cena gala gold 139', 'cena buffet 99', 'cena buffet 69', 'buffet dolci e brindisi 39', 'ingresso tavolo 23:00 (90)', 'ingresso 00:30 (29)', 'luxury room doppia 180', 'luxury room tripla 230'];
function foglioCapodanno_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(FOGLIO_CAPODANNO);
  if (!sh) {
    sh = ss.insertSheet(FOGLIO_CAPODANNO);
    sh.getRange(1, 1, 1, COL_CAPO.length).setValues([COL_CAPO]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, 1).setNumberFormat('dd/mm hh:mm');
    ['telefono'].forEach((k) => sh.getRange(2, COL_CAPO.indexOf(k) + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@'));
  }
  return sh;
}
function richiestaCapodanno_(r) {
  if (r.sito) return { ok: true };                                // campo trappola per i bot
  const nome = pulisci_(r.nome, 60), cognome = pulisci_(r.cognome, 60);
  const telefono = normalizzaTelefono_(r.telefono);
  const email = pulisci_(r.email, 120).toLowerCase();
  if (!nome || !cognome) return { ok: false, errore: 'campi' };
  if (telefono.replace(/\D/g, '').length < 8) return { ok: false, errore: 'telefono' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, errore: 'email' };
  if (r.informativa !== true) return { ok: false, errore: 'informativa' };
  // le scelte arrivano come elenco (selettore con più voci); "formula" singola resta valida per le richieste vecchie
  const scelte = (Array.isArray(r.formule) ? r.formule : [r.formula]).map(String).filter((v, i, a) => FORMULE_CAPO.indexOf(v) > 0 && a.indexOf(v) === i);
  const formula = scelte.length ? scelte.join(' + ') : 'non so ancora';
  const persone = Math.max(1, Math.min(60, parseInt(r.persone, 10) || 1));
  const fascia = pulisci_(r.fascia, 30);
  const navetta = r.navetta === true ? 'sì' : 'no';
  const messaggio = pulisci_(r.messaggio, 500);
  const sh = foglioCapodanno_();
  const cifre = (v) => String(v || '').replace(/\D/g, '').replace(/^39(?=3\d{8,9}$)/, '');
  const n = sh.getLastRow() - 1;
  const righe = n > 0 ? sh.getRange(2, 1, n, COL_CAPO.length).getValues() : [];
  const t = cifre(telefono), dieciMin = Date.now() - 10 * 60 * 1000;
  // stessa persona, stessa richiesta, pochi minuti dopo: è un doppio tocco, non una richiesta nuova
  if (righe.some((x) => cifre(x[3]) === t && x[0] && new Date(x[0]).getTime() > dieciMin && String(x[5]) === formula && Number(x[6]) === persone)) return { ok: true, gia: true };
  const riga = new Array(COL_CAPO.length).fill('');
  riga[0] = new Date(); riga[1] = nome; riga[2] = cognome; riga[3] = "'" + telefono; riga[4] = email;
  riga[5] = formula; riga[6] = persone; riga[7] = fascia; riga[8] = navetta; riga[9] = messaggio; riga[10] = 'da rispondere';
  sh.appendRow(riga);
  accoda_('capodanno', (nome + ' ' + cognome).toLowerCase() + ', ' + persone + (persone === 1 ? ' persona' : ' persone') + ', ' + formula + (navetta === 'sì' ? ', navetta' : ''),
    'tel ' + telefono + (fascia ? ' · età ' + fascia : '') + ' · totale richieste: ' + (righe.filter((x) => x[1]).length + 1));
  return { ok: true };
}

function prenotaBackstage_(r) {
  if (r.sito) return { ok: true };                                // campo trappola per i bot
  if (!SERATA.backstageAperto) return { ok: false, errore: 'chiuso' };
  const sh = foglioBk_();
  if (!sh) return { ok: false, errore: 'non_attivo' };
  const nome = pulisci_(r.nome, 60), cognome = pulisci_(r.cognome, 60);
  const telefono = normalizzaTelefono_(r.telefono);
  const nascita = pulisci_(r.nascita, 10);
  if (!nome || !cognome) return { ok: false, errore: 'campi' };
  if (telefono.replace(/\D/g, '').length < 8) return { ok: false, errore: 'telefono' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascita)) return { ok: false, errore: 'nascita' };
  if (r.informativa !== true) return { ok: false, errore: 'informativa' };
  const eta = eta_(nascita, SERATA.dataISO);
  if (!(eta >= 0) || eta > 99) return { ok: false, errore: 'nascita' };
  if (eta < etaMinBackstage_()) return { ok: false, errore: 'eta', min: etaMinBackstage_() };

  const righe = datiBk_();
  const cifre = (v) => String(v || '').replace(/\D/g, '').replace(/^39(?=3\d{8,9}$)/, '');
  const stessa = righe.find((x) => cifre(x[CB.telefono]) === cifre(telefono) && x[CB.stato] !== 'annullato');
  if (stessa) return { ok: true, gia: true };
  const bl = cercaBlacklist_(nome, cognome, telefono, '');
  if (bl && bl.tipo === 'telefono') {                    // in blacklist: si salva come "annullato" (non occupa posto, non compare in regia), la persona non lo sa
    const rb = new Array(COL_BK.length).fill('');
    rb[CB.nome] = nome; rb[CB.cognome] = cognome; rb[CB.nascita] = "'" + nascita; rb[CB.telefono] = "'" + telefono;
    rb[CB.stato] = 'annullato'; rb[CB.note] = 'blacklist (telefono già in blacklist)'; rb[CB.creato] = new Date();
    rb[CB.id] = "'b" + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
    sh.appendRow(rb);
    accoda_('blacklist', (nome + ' ' + cognome).toLowerCase() + ' (backstage), ' + eta + ' anni', 'salvata come annullata: non occupa posto e non compare in regia');
    return { ok: true };
  }
  if (righe.filter((x) => x[CB.nome] && x[CB.stato] !== 'annullato').length >= POSTI_BACKSTAGE) return { ok: false, errore: 'pieno' };

  const riga = new Array(COL_BK.length).fill('');
  riga[CB.nome] = nome; riga[CB.cognome] = cognome;
  riga[CB.nascita] = "'" + nascita;
  riga[CB.stato] = 'richiesta';
  riga[CB.telefono] = "'" + telefono;
  riga[CB.creato] = new Date();
  riga[CB.id] = "'b" + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
  riga[CB.token] = "'b" + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 31);
  sh.appendRow(riga);
  const nb = (st) => righe.filter((y) => y[CB.nome] && y[CB.stato] === st).length;
  accodaDoppioni_('backstage', nome, cognome, telefono, '');
  accoda_('backstage', (nome + ' ' + cognome).toLowerCase() + ', ' + eta + ' anni',
    'richieste da confermare: ' + (nb('richiesta') + 1) + ' · confermati da entrare: ' + nb('confermato') +
    ' · posti ' + (righe.filter((y) => y[CB.nome] && y[CB.stato] !== 'annullato').length + 1) + ' / ' + POSTI_BACKSTAGE);
  return { ok: true };
}

function riordinaBk_(sh) {
  if (senzaIntestazione_(sh)) { sh.insertRowBefore(1); sh.getRange(1, 1, 1, COL_BK.length).setValues([COL_BK]).setFontWeight('bold'); return; }
  const n = sh.getLastRow(), m = Math.max(sh.getLastColumn(), COL_BK.length);
  const testa = n ? sh.getRange(1, 1, 1, m).getValues()[0].map((h) => String(h).trim()) : [];
  if (n < 2 || COL_BK.every((k, i) => testa[i] === k)) { sh.getRange(1, 1, 1, COL_BK.length).setValues([COL_BK]).setFontWeight('bold'); return; }
  const vecchio = { confermato_il: testa.includes('confermato_il') ? 'confermato_il' : 'pagato_il' };   // nella prima versione si chiamava pagato_il
  const righe = sh.getRange(2, 1, n - 1, m).getValues().map((r) => COL_BK.map((k) => {
    const i = testa.indexOf(vecchio[k] || k);
    const v = i < 0 ? '' : r[i];
    if (k === 'stato' && v === 'pagato') return 'confermato';
    return ['nascita', 'telefono', 'id', 'token'].includes(k) && v !== '' ? "'" + String(v).replace(/^'/, '') : v;
  }));
  sh.getRange(1, 1, n, m).clearContent();
  sh.getRange(1, 1, 1, COL_BK.length).setValues([COL_BK]).setFontWeight('bold');
  sh.getRange(2, 1, righe.length, COL_BK.length).setValues(righe);
}

function foglioBk_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(FOGLIO_BACKSTAGE);
  if (sh) assicuraIntestazione_(sh, COL_BK, FOGLIO_BACKSTAGE);
  return sh;
}

function datiBk_() {
  const sh = foglioBk_();
  if (!sh) return [];
  const n = sh.getLastRow() - 1;
  const righe = n > 0 ? sh.getRange(2, 1, n, COL_BK.length).getValues() : [];
  completaBk_(sh, righe);
  return righe;
}

// Righe scritte a mano nel foglio backstage: senza codice del pass non avrebbero QR.
// Qui ricevono id e codice (come chi prenota dal sito); lo stato vuoto diventa "richiesta".
function completaBk_(sh, righe) {
  righe.forEach((x, i) => {
    if (!String(x[CB.nome]).trim() || String(x[CB.token]).trim()) return;
    if (SOLO_LETTURA_) { DA_COMPLETARE_ = true; return; }   // chi legge soltanto non scrive: lo fa la richiesta con il lucchetto
    const campi = {
      id: 'b' + Utilities.getUuid().replace(/-/g, '').slice(0, 7),
      token: 'b' + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 31),
    };
    if (!x[CB.stato]) campi.stato = 'richiesta';
    if (!x[CB.creato]) campi.creato = new Date();
    if ((campi.stato || x[CB.stato]) === 'confermato' && !x[CB.confermato_il]) campi.confermato_il = new Date();
    try { scriviBk_(sh, i, campi, x); } catch (err) { console.error('completa backstage', err); }
  });
}

function scriviBk_(sh, i, campi, riga) {
  Object.keys(campi).forEach((k) => {
    sh.getRange(i + 2, CB[k] + 1).setValue(campi[k]);
    if (riga) riga[CB[k]] = campi[k];
  });
}

function preparaBackstage() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(FOGLIO_BACKSTAGE) || ss.insertSheet(FOGLIO_BACKSTAGE);
  riordinaBk_(sh);                                           // se le colonne sono di una versione vecchia, i dati vanno al loro posto
  sh.setFrozenRows(1);
  ['nascita', 'telefono', 'id', 'token'].forEach((k) => sh.getRange(2, CB[k] + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@'));
  ['pagato', 'creato', 'confermato_il', 'entrato_il', 'wa_inviato'].forEach((k) => sh.getRange(2, CB[k] + 1, sh.getMaxRows() - 1, 1).setNumberFormat('dd/mm hh:mm'));
  ['note', 'stato'].forEach((k) => sh.getRange(2, CB[k] + 1, sh.getMaxRows() - 1, 1).setNumberFormat('General'));
  sh.getRange(2, 1, sh.getMaxRows() - 1, COL_BK.length).clearDataValidations();     // le tendine vecchie potevano stare su un'altra colonna
  sh.getRange(2, CB.stato + 1, sh.getMaxRows() - 1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATI_BK, true).build());
  sh.hideColumns(CB.id + 1, 2);
  coloraInviati_(sh, CB.wa_inviato, COL_BK.length);
  SpreadsheetApp.getUi().alert('Foglio "backstage" pronto (massimo ' + POSTI_BACKSTAGE + ' posti).\nPagina da condividere: ' + SERATA.sito + 'backstage/\n' +
    'Quando confermi una persona, metti lo stato "confermato": poi le mandi il pass d\'oro dal menu Pannello pass backstage WhatsApp.');
}

// segna la data quando l'organizzatore mette "confermato" a mano
function confermaBk_(e) {
  try {
    const sh = e.range.getSheet();
    if (sh.getName() !== FOGLIO_BACKSTAGE || e.range.getColumn() !== CB.stato + 1 || e.range.getRow() < 2) return;
    if (e.value === 'confermato' && !sh.getRange(e.range.getRow(), CB.confermato_il + 1).getValue()) sh.getRange(e.range.getRow(), CB.confermato_il + 1).setValue(new Date());
  } catch (err) { console.error('confermato', err); }
}

function pannelloBackstage() {
  const sh = foglioBk_();
  if (!sh) return SpreadsheetApp.getUi().alert('Manca la scheda "backstage": usa prima "Prepara il foglio backstage".');
  coloraInviati_(sh, CB.wa_inviato, COL_BK.length);
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutput(pannello_('pass backstage WhatsApp', 'elencoBackstageWhatsApp', 'segnaBackstageWhatsApp')).setTitle('😈 pass backstage'));
  const attesa = datiBk_().filter((x) => x[CB.stato] === 'richiesta').length;
  if (attesa) SpreadsheetApp.getActive().toast('da confermare: ' + attesa + '. il pass compare qui solo con stato "confermato".', 'backstage', 15);
}

function elencoBackstageWhatsApp() {
  return datiBk_().filter((x) => x[CB.token] && (x[CB.stato] === 'confermato' || x[CB.stato] === 'entrato')).map((x) => {
    const tel = normalizzaTelefono_(x[CB.telefono]);
    const pass = SERATA.sito + 'backstage/?t=' + x[CB.token];
    // niente emoji: WhatsApp Web le rovina quando arrivano da un link
    const testo = String(x[CB.nome]).toLowerCase() + ', sei nel backstage.\ndietro la consolle, a un passo dalla musica.\n\n' +
      'sat 26.12 · dalle 23:30 · palazzo podestà\n\n*CLICCA IL LINK QUI SOTTO PER SCARICARE IL TUO PASS D\'ACCESSO AL BACKSTAGE:* ⬇️\n' + pass +
      '\n\nmostralo all\'ingresso: entri senza invito. vale solo per te, porta un documento.';
    return { id: String(x[CB.id]), nome: String(x[CB.nome]) + ' ' + String(x[CB.cognome]), tel,
             link: 'https://wa.me/' + tel.replace(/\D/g, '') + '?text=' + encodeURIComponent(testo), foto: pass, inviato: !!x[CB.wa_inviato] };
  });
}

function segnaBackstageWhatsApp(id, si) {
  const sh = foglioBk_();
  const i = datiBk_().findIndex((x) => String(x[CB.id]) === String(id));
  if (i < 0) return false;
  scriviBk_(sh, i, { wa_inviato: si ? new Date() : '' });
  return true;
}

// modifiche fatte a mano nel foglio (trigger semplice di Google)
function onEdit(e) { confermaBk_(e); }

// ---------------------------------------------------------------- regia
// Pagina /regia: solo l'organizzatore, con un PIN suo. Solo lettura: numeri della serata e ultimi ingressi.
function regia_(r) {
  const props = PropertiesService.getScriptProperties();
  const a = accesso_(r, 'regia', props.getProperty('PIN_REGIA'));
  if (!a.ok) return a;
  const out = regiaLavoro_(r, props);
  if (a.sessione) out.sessione = a.sessione;
  return out;
}

function regiaLavoro_(r, props) {
  if (r.op === 'backstage') return { ok: true, persone: elencoBkRegia_() };
  if (r.op === 'invii') return { ok: true, invii: elencoInvii_() };
  if (r.op === 'nomi') return { ok: true, persone: nomiRegia_(r) };
  if (r.op === 'ricerca') return { ok: true, trovati: ricercaRegia_(r) };
  if (r.op === 'azzerastaff') {                       // staff: tutti gli ingressi a zero (chi era entrato col pass torna "registrato", i contati a mano a 0)
    const sh = foglioStaff_(), st = datiStaff_();      // e si toglie il segno "pass mandato": le righe tornano bianche, i pass da rimandare
    let n = 0;
    st.forEach((x, i) => {
      const campi = {};
      if (x[CS.stato] === 'entrato') { campi.stato = 'registrato'; campi.entrato_il = ''; n++; }
      if (x[CS.wa_inviato]) campi.wa_inviato = '';
      if (Object.keys(campi).length) scriviStaff_(sh, i, campi, x);
    });
    props.setProperty('STAFF_DENTRO', '0');
    try {                                                 // i telefoni della porta non devono rivederli come entrati
      const cache = CacheService.getScriptCache();
      const v = JSON.parse(cache.get('porta_novita') || '[]');
      cache.put('porta_novita', JSON.stringify(v.filter((e) => !/^s/.test(String(e[0])))), 21600);
    } catch (err) { console.error(err); }
    return { ok: true, azzerati: n, aMano: 0 };
  }
  if (r.op === 'staffmano') {                         // staff contato a mano (dj, organizzatori…): + o − dalla regia
    const n = Math.max(0, Number(props.getProperty('STAFF_DENTRO') || 0) + (Number(r.delta) > 0 ? 1 : -1));
    props.setProperty('STAFF_DENTRO', String(n));
    return { ok: true, aMano: n };
  }
  if (r.op === 'segna') return segnaInvio_(r);
  if (r.op === 'smsbrevo') return smsBrevoRegia_(r);
  if (r.op === 'confermalista') return confermaDaRegia_(r);
  if (r.op === 'passlista') return passDaRegia_(r);
  if (r.op === 'invitalista') return invitaDaRegia_(r);
  if (r.op === 'invitatutti') return invitaTuttiDaRegia_();
  if (r.op === 'escludilista') return escludiDaRegia_(r);
  if (r.op === 'entraregia') return entraDaRegia_(r);
  if (r.op === 'impostagenere') return impostaGenere_(r);
  if (r.op === 'sceglilista') return scegliDaRegia_(r);
  if (r.op === 'aggiungilista') return aggiungiDaRegia_(r);
  if (r.op === 'aggiungistaff') return aggiungiStaffDaRegia_(r);
  if (r.op === 'aggiungibk') return aggiungiBkDaRegia_(r);
  if (r.op === 'conferma') {                        // richiesta → confermato (o indietro), dalla regia
    const sh = foglioBk_();
    const bk = datiBk_();
    const i = bk.findIndex((x) => String(x[CB.id]) === String(r.id));
    if (!sh || i < 0) return { ok: false, errore: 'persona' };
    const st = bk[i][CB.stato];
    if (r.si && st === 'richiesta') scriviBk_(sh, i, { stato: 'confermato', confermato_il: bk[i][CB.confermato_il] || new Date() }, bk[i]);
    if (r.si && st === 'richiesta') { const rg = bk[i]; dopo_(() => mandaSmsBackstage_(rg)); }       // conferma dalla regia: parte anche l'SMS con il pass (se gli SMS Brevo sono accesi)
    else if (!r.si && st === 'confermato') scriviBk_(sh, i, { stato: 'richiesta' }, bk[i]);
    return { ok: true, persone: elencoBkRegia_() };
  }
  if (r.op === 'pagato') {
    const sh = foglioBk_();
    const bk = datiBk_();
    const i = bk.findIndex((x) => String(x[CB.id]) === String(r.id));
    if (!sh || i < 0) return { ok: false, errore: 'persona' };
    scriviBk_(sh, i, { pagato: r.si ? new Date() : '' }, bk[i]);
    return { ok: true, persone: elencoBkRegia_() };
  }
  const conta = (righe, col, stati) => Object.fromEntries(stati.map((st) => [st, righe.filter((x) => x[col] === st).length]));
  const ospiti = dati_(foglio_()).filter((x) => x[C.nome] || x[C.cognome]);
  const staff = datiStaff_().filter((x) => x[CS.nome]);
  const bk = datiBk_().filter((x) => x[CB.nome]);
  const staffAMano = Number(props.getProperty('STAFF_DENTRO') || 0);
  const ora = (d) => Utilities.formatDate(new Date(d), 'Europe/Rome', 'HH:mm');
  const ultimi = []
    .concat(ospiti.filter((x) => x[C.entrato_il]).map((x) => ({ t: new Date(x[C.entrato_il]).getTime(), chi: x[C.nome] + ' ' + x[C.cognome], tipo: 'lista' })))
    .concat(bk.filter((x) => x[CB.entrato_il]).map((x) => ({ t: new Date(x[CB.entrato_il]).getTime(), chi: x[CB.nome] + ' ' + x[CB.cognome], tipo: 'backstage' })))
    .concat(staff.filter((x) => x[CS.entrato_il]).map((x) => ({ t: new Date(x[CS.entrato_il]).getTime(), chi: x[CS.nome] + ' ' + x[CS.cognome], tipo: 'staff' })))
    .sort((a, b) => b.t - a.t).slice(0, 15).map((u) => ({ ora: ora(u.t), chi: u.chi, tipo: u.tipo }));
  const lista = conta(ospiti, C.stato, STATI);
  const back = conta(bk, CB.stato, STATI_BK);
  const st = conta(staff, CS.stato, STATI_STAFF);
  const dentro = lista.entrato + back.entrato + st.entrato + staffAMano;
  // chi è entrato (pista + backstage): uomini e donne stimati dal nome, età medie
  const entrati = ospiti.filter((x) => x[C.stato] === 'entrato').map((x) => [x[C.nome], x[C.nascita]])
    .concat(bk.filter((x) => x[CB.stato] === 'entrato').map((x) => [x[CB.nome], x[CB.nascita]]));
  const gruppi = { uomini: [], donne: [], incerti: [] };
  entrati.forEach(([nome, nascita]) => {
    const g = genere_(nome);
    gruppi[g === 'm' ? 'uomini' : g === 'f' ? 'donne' : 'incerti'].push(eta_(dataISO_(nascita), SERATA.dataISO));
  });
  const media = (a) => { const v = a.filter((e) => e >= 0 && e < 100); return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length * 10) / 10 : null; };
  const pubblico = { uomini: gruppi.uomini.length, donne: gruppi.donne.length, incerti: gruppi.incerti.length,
    etaUomini: media(gruppi.uomini), etaDonne: media(gruppi.donne), etaTutti: media(gruppi.uomini.concat(gruppi.donne, gruppi.incerti)) };
  return {
    ok: true, aggiornato: ora(new Date()), capienza: SERATA.capienza, dentro,
    blacklist: (() => { try { return { totale: elencoBlacklist_().length }; } catch (err) { return { totale: 0 }; } })(),
    lista: Object.assign(lista, { totale: ospiti.filter((x) => x[C.stato] !== 'escluso').length }),   // chi è stato eliminato non conta
    backstage: Object.assign(back, { totale: bk.length, posti: POSTI_BACKSTAGE,
      pagati: bk.filter((x) => x[CB.pagato] && x[CB.stato] !== 'annullato').length,
      daPagare: bk.filter((x) => !x[CB.pagato] && (x[CB.stato] === 'confermato' || x[CB.stato] === 'entrato')).length }),
    staff: Object.assign(st, { aMano: staffAMano, totale: staff.length }),
    ultimi, pubblico,
    generi: { lista: generiPerStato_(ospiti, C.nome, C.stato, STATI), backstage: generiPerStato_(bk, CB.nome, CB.stato, STATI_BK) },
  };
}

// uomini / donne / incerti (stimati dal nome) per ogni stato: li mostra la regia sotto ogni numero
function generiPerStato_(righe, colNome, colStato, stati) {
  return Object.fromEntries(stati.map((st) => {
    const r = righe.filter((x) => x[colStato] === st);
    const m = r.filter((x) => genere_(x[colNome]) === 'm').length, f = r.filter((x) => genere_(x[colNome]) === 'f').length;
    return [st, { m, f, i: r.length - m - f }];
  }));
}

// Uomo o donna dal nome di battesimo (stima): 'm', 'f' o '' se non è chiaro.
const NOMI_M_IN_A = ['andrea', 'luca', 'nicola', 'mattia', 'elia', 'tobia', 'enea', 'gianluca', 'giosuè', 'battista', 'evangelista', 'mosè', 'noah', 'joshua', 'zaccaria', 'geremia', 'isaia', 'misha', 'sasha', 'nikita', 'ilya', 'kosta', 'santa'];
const NOMI_F = ['beatrice', 'denise', 'elise', 'alice', 'irene', 'adele', 'rachele', 'noemi', 'nicole', 'michelle', 'emanuelle', 'clarice', 'eurydice', 'agnese', 'ester', 'esther', 'matilde', 'geraldine', 'desirè', 'desirée', 'desiree', 'chloe', 'zoe', 'zoé', 'joelle', 'aurore', 'mercedes', 'ines', 'inès', 'carmen', 'miriam', 'myriam', 'ruth', 'sharon', 'karin', 'karen', 'ingrid', 'astrid', 'jasmine', 'yasmine', 'yasmin', 'jasmin', 'kim', 'liz', 'beth', 'ilary', 'mary', 'kelly', 'emily', 'nancy', 'cathy', 'judith', 'margot', 'ivy', 'deborah', 'debora', 'sarah', 'hannah', 'leah', 'naomi', 'eleonor', 'eleanor', 'rose', 'grace', 'jade', 'claire', 'louise', 'sophie', 'charlotte', 'juliette', 'marie', 'annie', 'jennifer', 'vivien', 'vivienne', 'isabel', 'isabelle', 'nour', 'hanan', 'hanane', 'siham', 'sihem', 'ikram', 'imane', 'safae', 'sanae', 'chaimae', 'meryem', 'meriem', 'kawtar', 'rim', 'sirine', 'sirin', 'lily', 'sandy', 'jenny', 'stefany', 'stephany', 'tiffany', 'brittany', 'lucy', 'amy', 'katy', 'katie', 'sally', 'molly', 'holly', 'abby', 'becky', 'betty', 'bonnie', 'cindy', 'daisy', 'emma', 'elizabeth', 'elisabeth', 'lauren', 'megan', 'susan', 'madison', 'ashley', 'taylor'];
const NOMI_M = ['simone', 'daniele', 'gabriele', 'michele', 'davide', 'emanuele', 'raffaele', 'giuseppe', 'salvatore', 'cesare', 'ettore', 'achille', 'ercole', 'oreste', 'giovanni', 'cristian', 'christian', 'kevin', 'ivan', 'manuel', 'samuel', 'samuele', 'nathan', 'gabriel', 'daniel', 'michael', 'mike', 'jonathan', 'john', 'david', 'adam', 'alex', 'axel', 'max', 'fabian', 'denis', 'dennis', 'erik', 'eric', 'mark', 'marc', 'patrick', 'thomas', 'tommy', 'alessandro', 'raoul', 'paul', 'jacopo', 'tancredi', 'ivano', 'william', 'giosue', 'gioele', 'noel', 'joel', 'rayan', 'ryan', 'brian', 'omar', 'amir', 'karim', 'ali', 'yuri', 'dimitri', 'igor', 'boris', 'oscar', 'victor', 'vittore', 'astor', 'nikolas', 'nicolas', 'lucas', 'thiago', 'tiago', 'diego', 'iacopo', 'felice', 'pasquale', 'natale', 'amedeo', 'dante', 'leone', 'lorenzo', 'federico', 'adriano', 'ruben', 'loris', 'luis', 'luigi', 'remo', 'ugo', 'elia', 'nicolò', 'niccolò', 'nicolo', 'niccolo', 'mattèo', 'ahmed', 'mohamed', 'mohammed', 'muhammad', 'youssef', 'yousef', 'ismail', 'ibrahim', 'hamza', 'bilal', 'nabil', 'walid', 'said', 'samir', 'adnan', 'mourad', 'hicham', 'reda', 'aymen', 'aymane', 'anis', 'florin', 'marian', 'bogdan', 'catalin', 'vlad', 'marius', 'stefan', 'lucian', 'razvan', 'alin', 'sorin', 'besnik', 'arben', 'gentian', 'ilir', 'dritan', 'agim', 'ermal', 'klevis', 'eldin', 'enis', 'elias', 'matias', 'tobias', 'jonas', 'mathias', 'jordi', 'andy', 'harry', 'tony', 'teddy', 'jimmy', 'johnny', 'billy', 'freddy', 'danny', 'ricky', 'rocco', 'stephan', 'sebastian', 'julian', 'adrian', 'florian', 'lukas', 'tim', 'jan', 'tom', 'ben', 'jacob', 'jakob', 'noah'];
// Nomi che l'organizzatore ha assegnato a mano dalla regia ("uomo" / "donna"): contano più della stima e valgono per sempre
let GENERI_MANUALI_ = null;
function primoNome_(nome) { return String(nome || '').trim().toLowerCase().split(/[\s-]+/)[0].normalize('NFC'); }
function generiManuali_() {
  if (GENERI_MANUALI_) return GENERI_MANUALI_;
  try { GENERI_MANUALI_ = JSON.parse(PropertiesService.getScriptProperties().getProperty('GENERI_MANUALI') || '{}'); } catch (err) { GENERI_MANUALI_ = {}; }
  return GENERI_MANUALI_;
}
function impostaGenere_(r) {
  const n = primoNome_(r.nome), g = String(r.g || '');
  if (!n || n.length < 2 || (g !== 'm' && g !== 'f')) return { ok: false, errore: 'dati' };
  const m = Object.assign({}, generiManuali_()); m[n] = g;
  const testo = JSON.stringify(m);
  if (testo.length > 8500) return { ok: false, errore: 'pieno' };
  PropertiesService.getScriptProperties().setProperty('GENERI_MANUALI', testo);
  GENERI_MANUALI_ = m;
  return { ok: true, nome: n, g };
}
function genere_(nome) {
  const n = primoNome_(nome);
  if (!n || n.length < 2) return '';
  if (n === 'donna') return 'f'; if (n === 'uomo') return 'm';      // gli ospiti senza invito segnati alla porta
  const manuale = generiManuali_()[n];
  if (manuale === 'm' || manuale === 'f') return manuale;
  if (NOMI_M.includes(n) || NOMI_M_IN_A.includes(n)) return 'm';
  if (NOMI_F.includes(n)) return 'f';
  if (/[aà]$/.test(n)) return 'f';
  if (/[oò]$/.test(n)) return 'm';
  if (/(e|i)$/.test(n)) return /(ele|one|ore|ile|ene|ade|ide|nni|uri|ndi|edi)$/.test(n) ? 'm' : '';
  return '';
}

// backstage per la regia: in ordine di prenotazione (chi prenota in gruppo compare di fila)
function elencoBkRegia_() {
  const quando = (d) => d ? Utilities.formatDate(new Date(d), 'Europe/Rome', 'dd/MM HH:mm') : '';
  return datiBk_().filter((x) => x[CB.nome])
    .map((x) => ({ x, t: x[CB.creato] ? new Date(x[CB.creato]).getTime() : 0 }))
    .sort((a, b) => a.t - b.t)
    .map(({ x }) => ({ id: String(x[CB.id]), nome: x[CB.nome], cognome: x[CB.cognome], stato: x[CB.stato], prenotato: quando(x[CB.creato]),
                       pagato: quando(x[CB.pagato]), entrato: x[CB.entrato_il] ? Utilities.formatDate(new Date(x[CB.entrato_il]), 'Europe/Rome', 'HH:mm') : '' }));
}

// ---------------------------------------------------------------- invii a mano (SMS dal telefono della regia)
// Testi brevi e senza caratteri speciali: entrano in 1-2 SMS.
function testoSms_(tipo, x) {
  if (tipo === 'invito') {
    return String(x[C.nome]).toLowerCase() + ', sei da zona calda.\nti abbiamo scelto. zonacalda - sat 26.12 - 23:30.\n\n*‼️ ORA CONFERMA IL TUO INVITO CLICCANDO IL SEGUENTE LINK:* ⬇️\n\n' +
      SERATA.sito + 'invito/?t=' + x[C.token] + '\n\ninvito personale, porta un documento. 23+.';
  }
  if (tipo === 'confermato') {
    return String(x[C.nome]).toLowerCase() + ', sei in lista: confermato.\nzonacalda - sat 26.12 - 23:30.\n\nil tuo ingresso: ⬇️\n\n' +
      SERATA.sito + 'invito/?t=' + x[C.token] + '\n\nmostralo alla porta. vale solo per te, porta un documento. 23+.';
  }
  if (tipo === 'backstage') {
    return String(x[CB.nome]).toLowerCase() + ', sei nel backstage.\nzonacalda - sat 26.12 - dalle 23:30.\n\n*CLICCA IL LINK QUI SOTTO PER SCARICARE IL TUO PASS D\'ACCESSO AL BACKSTAGE:* ⬇️\n\n' +
      SERATA.sito + 'backstage/?t=' + x[CB.token] + '\n\nmostralo all\'ingresso: entri senza invito. vale solo per te, porta un documento.';
  }
  return String(x[CS.nome]).toLowerCase() + ', sei dello staff.\nzonacalda - sat 26.12 - palazzo podestà.\n\nil tuo pass:\n\n' +
    SERATA.sito + 'staff/?t=' + x[CS.token] + '\n\nmostralo all\'ingresso. vale solo per te.';
}

function elencoInvii_() {
  const tel = (v) => normalizzaTelefono_(String(v || '').replace(/^'/, ''));
  const t = (d) => (d ? new Date(d).getTime() : 0);
  const inviti = dati_(foglio_()).filter((x) => x[C.stato] === 'invitato' && x[C.token])
    .sort((a, b) => t(a[C.invitato_il]) - t(b[C.invitato_il]))
    .map((x) => ({ tipo: 'invito', id: String(x[C.id]), nome: x[C.nome] + ' ' + x[C.cognome], tel: tel(x[C.telefono]), testo: testoSms_('invito', x), mandato: !!x[C.wa_inviato] }));
  const backstage = datiBk_().filter((x) => x[CB.token] && (x[CB.stato] === 'confermato' || x[CB.stato] === 'entrato'))
    .map((x) => ({ tipo: 'backstage', id: String(x[CB.id]), nome: x[CB.nome] + ' ' + x[CB.cognome], tel: tel(x[CB.telefono]), testo: testoSms_('backstage', x), mandato: !!x[CB.wa_inviato] }));
  const staff = datiStaff_().filter((x) => x[CS.token] && x[CS.stato] !== 'escluso' && x[CS.stato] !== 'abilitato')
    .map((x) => ({ tipo: 'staff', id: String(x[CS.id]), nome: x[CS.nome] + ' ' + x[CS.cognome], tel: tel(x[CS.telefono]), testo: testoSms_('staff', x), mandato: !!x[CS.wa_inviato] }));
  return { inviti, backstage, staff };
}

function segnaInvio_(r) {
  const valore = r.si ? new Date() : '';
  if (r.tipo === 'invito') {
    const sh = foglio_(), righe = dati_(sh);
    const i = righe.findIndex((x) => String(x[C.id]) === String(r.id));
    if (i < 0) return { ok: false, errore: 'persona' };
    scrivi_({ sh, n: i + 2, riga: righe[i] }, { wa_inviato: valore });
  } else if (r.tipo === 'backstage') {
    const bk = datiBk_(), i = bk.findIndex((x) => String(x[CB.id]) === String(r.id));
    if (i < 0) return { ok: false, errore: 'persona' };
    scriviBk_(foglioBk_(), i, { wa_inviato: valore }, bk[i]);
  } else if (r.tipo === 'staff') {
    const st = datiStaff_(), i = st.findIndex((x) => String(x[CS.id]) === String(r.id));
    if (i < 0) return { ok: false, errore: 'persona' };
    scriviStaff_(foglioStaff_(), i, { wa_inviato: valore }, st[i]);
  } else return { ok: false, errore: 'tipo' };
  return { ok: true };
}

// ---------------------------------------------------------------- regia: i nomi dietro a ogni numero
// la regia conferma al posto dell'invitato (ha detto sì a voce o in chat): vale come il suo "accetto", anche a invito scaduto
function confermaDaRegia_(r) {
  const sh = foglio_(), righe = dati_(sh);
  const i = String(r.id || '').trim() ? righe.findIndex((x) => String(x[C.id]) === String(r.id)) : -1;
  if (i < 0) return { ok: false, errore: 'persona' };
  const x = righe[i], t = { sh, n: i + 2, riga: x };
  if (x[C.stato] === 'invitato' || x[C.stato] === 'scaduto') {
    const confermati = righe.filter((y) => y[C.stato] === 'confermato' || y[C.stato] === 'entrato').length;
    if (confermati >= SERATA.confermeMax) return { ok: false, errore: 'pieno' };
    const campi = { stato: 'confermato', risposto_il: new Date() };
    if (!String(x[C.token]).trim()) campi.token = nuovoToken_();
    const conMailConferma = !!String(x[C.email]).trim();
    const inCoda = conMailConferma && accodaMail_('c', x);
    campi.note = aggiungiNota_(inCoda ? aggiungiNota_(x[C.note], 'conferma da inviare') : x[C.note], 'confermato dalla regia');
    scrivi_(t, campi);
    if (conMailConferma && !inCoda) dopo_(() => mandaConferma_(t));
    if (telegramAttivo_()) {
      const eta = eta_(dataISO_(x[C.nascita]), SERATA.dataISO);
      const testo = '✅ confermato dalla regia: ' + (x[C.nome] + ' ' + x[C.cognome]).toLowerCase() + (eta >= 0 && eta < 100 ? ', ' + eta + ' anni' : '') + '\n' + contiPista_(dati_(sh));
      dopo_(() => tg_(testo));
    }
  } else if (x[C.stato] !== 'confermato' && x[C.stato] !== 'entrato') return { ok: false, errore: 'stato', stato: x[C.stato] };
  return { ok: true, stato: x[C.stato], id: String(x[C.id]),
    sms: { tel: normalizzaTelefono_(String(x[C.telefono] || '').replace(/^'/, '')), testo: testoSms_('confermato', x) } };
}

// la regia segna a mano che una persona è entrata (pista o backstage), o toglie il segno se è stato un errore.
// a differenza della porta non controlla la capienza: è un fatto già successo. le porte si aggiornano da sole entro 20 secondi.
function entraDaRegia_(r) {
  const annulla = r.annulla === true;
  const ora = (d) => Utilities.formatDate(new Date(d), 'Europe/Rome', 'HH:mm');
  if (r.tipo === 'backstage') {
    const sh = foglioBk_();
    if (!sh) return { ok: false, errore: 'non_attivo' };
    const righe = datiBk_();
    const i = String(r.id || '').trim() ? righe.findIndex((y) => String(y[CB.id]) === String(r.id)) : -1;
    if (i < 0) return { ok: false, errore: 'persona' };
    const x = righe[i];
    if (annulla) {
      if (x[CB.stato] !== 'entrato') return { ok: false, errore: 'stato', stato: x[CB.stato] };
      scriviBk_(sh, i, { stato: 'confermato', entrato_il: '' }, x);
      return { ok: true, entrato: false, id: String(x[CB.id]) };
    }
    if (x[CB.stato] === 'entrato') return { ok: true, entrato: true, gia: true, id: String(x[CB.id]), ora: x[CB.entrato_il] ? ora(x[CB.entrato_il]) : '' };
    if (x[CB.stato] !== 'confermato') return { ok: false, errore: 'stato', stato: x[CB.stato] };
    scriviBk_(sh, i, { stato: 'entrato', entrato_il: new Date() }, x);
    segnaNovita_(x[CB.id]);
    return { ok: true, entrato: true, id: String(x[CB.id]), ora: ora(x[CB.entrato_il]) };
  }
  const sh = foglio_(), righe = dati_(sh);
  const i = String(r.id || '').trim() ? righe.findIndex((y) => String(y[C.id]) === String(r.id)) : -1;
  if (i < 0) return { ok: false, errore: 'persona' };
  const x = righe[i], t = { sh, n: i + 2, riga: x };
  if (annulla) {
    if (x[C.stato] !== 'entrato') return { ok: false, errore: 'stato', stato: x[C.stato] };
    scrivi_(t, { stato: 'confermato', entrato_il: '' });
    return { ok: true, entrato: false, id: String(x[C.id]) };
  }
  if (x[C.stato] === 'entrato') return { ok: true, entrato: true, gia: true, id: String(x[C.id]), ora: x[C.entrato_il] ? ora(x[C.entrato_il]) : '' };
  if (x[C.stato] !== 'confermato') return { ok: false, errore: 'stato', stato: x[C.stato] };
  scrivi_(t, { stato: 'entrato', entrato_il: new Date() });
  segnaNovita_(x[C.id]);
  return { ok: true, entrato: true, id: String(x[C.id]), ora: ora(x[C.entrato_il]) };
}

// la regia toglie una persona dalla pista (per esempio chi si è iscritto anche al backstage): la riga resta nel foglio con stato "escluso"
// e la nota dice com'era, così "annulla" (o tu a mano dal foglio) la rimette a posto. chi è già entrato non si tocca.
const NOTA_ELIMINATO = 'eliminato dalla regia, era: ';
// ---------------------------------------------------------------- blacklist
// chi viene eliminato dalla regia finisce qui e resta qui anche dopo "FINE SERATA": se si iscrive di nuovo,
// la richiesta si salva come "escluso" (non si vede in regia, non si invita). puoi aggiungere o togliere righe anche a mano nella scheda.
const FOGLIO_BLACKLIST = 'blacklist';
const COL_BL = ['aggiunto', 'nome', 'cognome', 'telefono', 'email', 'motivo', 'eta'];
function foglioBlacklist_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(FOGLIO_BLACKLIST);
  if (!sh) {
    sh = ss.insertSheet(FOGLIO_BLACKLIST);
    sh.getRange(1, 1, 1, COL_BL.length).setValues([COL_BL]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, 1).setNumberFormat('dd/mm/yyyy');
    sh.getRange(2, COL_BL.indexOf('telefono') + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
  } else if (!String(sh.getRange(1, COL_BL.length).getValue() || '').trim()) {
    sh.getRange(1, COL_BL.length).setValue('eta').setFontWeight('bold');     // scheda creata prima che ci fosse la colonna dell'età
  }
  return sh;
}
// età alla serata di una data di nascita del foglio; vuoto se non si può calcolare
function etaBl_(nascita) {
  try {
    const d = dataISO_(nascita);
    if (!d) return '';
    const e = eta_(d, SERATA.dataISO);
    return e >= 0 && e < 100 ? e : '';
  } catch (err) { return ''; }
}
function chiaveBl_() {
  const n = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const cifre = (v) => String(v || '').replace(/\D/g, '').replace(/^39(?=3\d{8,9}$)/, '');
  return { n, cifre };
}
function righeBl_() {
  const sh = foglioBlacklist_();
  const k = sh.getLastRow() - 1;
  return k > 0 ? sh.getRange(2, 1, k, COL_BL.length).getValues() : [];
}
// telefono o mail uguali: è la stessa persona. solo nome e cognome uguali: può essere un omonimo (tipo 'nome')
function cercaBlacklist_(nome, cognome, telefono, email) {
  try { return cercaBlacklistOra_(nome, cognome, telefono, email); }
  catch (err) { console.error('blacklist', err); return null; }      // se la scheda non si legge, l'iscrizione non si blocca
}
function cercaBlacklistOra_(nome, cognome, telefono, email) {
  const { n, cifre } = chiaveBl_();
  const tel = cifre(telefono), mail = String(email || '').trim().toLowerCase();
  let omonimo = null;
  for (const x of righeBl_()) {
    const xt = cifre(x[COL_BL.indexOf('telefono')]), xm = String(x[COL_BL.indexOf('email')] || '').trim().toLowerCase();
    if (tel.length >= 8 && xt && xt === tel) return { tipo: 'telefono', nome: x[1], cognome: x[2] };
    if (mail && xm && xm === mail) return { tipo: 'email', nome: x[1], cognome: x[2] };
    if (!omonimo && n(nome) && n(cognome) && n(x[1]) === n(nome) && n(x[2]) === n(cognome)) omonimo = { tipo: 'nome', nome: x[1], cognome: x[2] };
  }
  return omonimo;
}
function blacklistAggiungi_(nome, cognome, telefono, email, motivo, eta) {
  const { cifre } = chiaveBl_();
  const tel = cifre(telefono), mail = String(email || '').trim().toLowerCase();
  if (!tel && !mail) return false;                        // senza telefono né mail non c'è modo di riconoscerla
  const esiste = righeBl_().some((x) => (tel && cifre(x[3]) === tel) || (mail && String(x[4] || '').trim().toLowerCase() === mail));
  if (esiste) return false;
  const t = normalizzaTelefono_(telefono);
  foglioBlacklist_().appendRow([new Date(), nome, cognome, t ? "'" + t : '', mail, motivo || '', eta === undefined || eta === null ? '' : eta]);
  return true;
}
// tolta dalla blacklist solo se c'era finita perché eliminata dalla regia (le righe messe a mano restano)
function blacklistRimuovi_(telefono, email) {
  const { cifre } = chiaveBl_();
  const tel = cifre(telefono), mail = String(email || '').trim().toLowerCase();
  const sh = foglioBlacklist_(), righe = righeBl_();
  for (let i = righe.length - 1; i >= 0; i--) {
    const x = righe[i];
    if (String(x[5]).indexOf('eliminato dalla regia') === 0 && ((tel && cifre(x[3]) === tel) || (mail && String(x[4] || '').trim().toLowerCase() === mail))) sh.deleteRow(i + 2);
  }
}
function blacklistApri() {
  const sh = foglioBlacklist_();
  SpreadsheetApp.getActive().setActiveSheet(sh);
  SpreadsheetApp.getUi().alert('Scheda "' + FOGLIO_BLACKLIST + '": ci finisce chi elimini dalla regia (resta anche dopo FINE SERATA). Puoi aggiungere righe a mano (basta il telefono o la mail) o cancellarle per togliere qualcuno.');
}
// una volta sola: mette in blacklist chi hai già eliminato in questa serata (prima di questo codice non finiva in blacklist)
function blacklistImporta() {
  const ui = SpreadsheetApp.getUi();
  const tutte = dati_(foglio_());
  const righe = tutte.filter((x) => x[C.stato] === 'escluso' && String(x[C.note] || '').indexOf('blacklist') !== 0);
  let nuovi = 0, senza = 0;
  righe.forEach((x) => {
    const tel = String(x[C.telefono] || '').replace(/\D/g, ''), mail = String(x[C.email] || '').trim();
    if (!tel && !mail) { senza++; return; }
    if (blacklistAggiungi_(x[C.nome], x[C.cognome], x[C.telefono], x[C.email], 'eliminato dalla regia (importato)', etaBl_(x[C.nascita]))) nuovi++;
  });
  // chi era già in blacklist senza età (messo prima che esistesse la colonna): la si ricava dalla sua riga nel foglio, se c'è ancora
  const { cifre } = chiaveBl_();
  const sh = foglioBlacklist_(), bl = righeBl_(), iEta = COL_BL.indexOf('eta');
  let completati = 0;
  bl.forEach((x, i) => {
    if (String(x[iEta]).trim() !== '') return;
    const tel = cifre(x[3]), mail = String(x[4] || '').trim().toLowerCase();
    const q = tutte.find((y) => (tel && cifre(y[C.telefono]) === tel) || (mail && String(y[C.email] || '').trim().toLowerCase() === mail));
    const e = q ? etaBl_(q[C.nascita]) : '';
    if (e !== '') { sh.getRange(i + 2, iEta + 1).setValue(e); completati++; }
  });
  ui.alert('Esclusi trovati nel foglio: ' + righe.length + '.\nAggiunti alla blacklist: ' + nuovi + '.\nGià presenti: ' + (righe.length - nuovi - senza) + '.' +
    (completati ? '\nEtà aggiunta a ' + completati + ' persone già in blacklist.' : '') +
    (senza ? '\nSenza telefono né mail (non si possono riconoscere): ' + senza + '.' : ''));
}

function escludiDaRegia_(r) {
  const sh = foglio_(), righe = dati_(sh);
  const i = String(r.id || '').trim() ? righe.findIndex((x) => String(x[C.id]) === String(r.id)) : -1;
  if (i < 0) return { ok: false, errore: 'persona' };
  const x = righe[i], t = { sh, n: i + 2, riga: x };
  const note = String(x[C.note] || '').split(' · ').filter((s) => s);
  const segno = note.find((s) => s.indexOf(NOTA_ELIMINATO) === 0);
  const senza = note.filter((s) => s.indexOf(NOTA_ELIMINATO) !== 0).join(' · ');
  if (r.annulla) {
    const era = segno ? segno.slice(NOTA_ELIMINATO.length) : '';
    if (x[C.stato] !== 'escluso' || STATI.indexOf(era) < 0 || era === 'escluso') return { ok: false, errore: 'stato', stato: x[C.stato] };
    if (era === 'confermato' && righe.filter((y) => y[C.stato] === 'confermato' || y[C.stato] === 'entrato').length >= SERATA.confermeMax) return { ok: false, errore: 'pieno' };
    scrivi_(t, { stato: era, note: senza });
    try { blacklistRimuovi_(x[C.telefono], x[C.email]); } catch (err) { console.error('blacklist', err); }   // se lo ripristini, esce anche dalla blacklist
    return { ok: true, eliminato: false, stato: era, id: String(x[C.id]) };
  }
  if (x[C.stato] === 'escluso') return { ok: true, eliminato: true, stato: 'escluso', id: String(x[C.id]) };
  if (['in lista', 'da invitare', 'invitato', 'confermato'].indexOf(x[C.stato]) < 0) return { ok: false, errore: 'stato', stato: x[C.stato] };
  const era = x[C.stato];
  scrivi_(t, { stato: 'escluso', note: aggiungiNota_(senza, NOTA_ELIMINATO + era) });
  try { blacklistAggiungi_(x[C.nome], x[C.cognome], x[C.telefono], x[C.email], 'eliminato dalla regia', etaBl_(x[C.nascita])); } catch (err) { console.error('blacklist', err); }
  return { ok: true, eliminato: true, stato: 'escluso', era, id: String(x[C.id]) };
}

// quando è successo l'ultimo passo della persona (per l'ordine cronologico in regia): registrata, invitata, confermata, entrata
function tempoStato_(x) {
  const ms = (d) => { const t = d ? new Date(d).getTime() : 0; return t > 0 ? t : 0; };
  const st = x[C.stato];
  const scelte = st === 'entrato' ? [['entrato', C.entrato_il], ['confermato', C.risposto_il], ['invitato', C.invitato_il], ['registrato', C.creato]]
    : st === 'confermato' ? [['confermato', C.risposto_il], ['invitato', C.invitato_il], ['registrato', C.creato]]
    : st === 'rifiutato' ? [['risposto', C.risposto_il], ['invitato', C.invitato_il], ['registrato', C.creato]]
    : (st === 'invitato' || st === 'scaduto') ? [['invitato', C.invitato_il], ['registrato', C.creato]]
    : [['registrato', C.creato]];
  for (let i = 0; i < scelte.length; i++) {
    const t = ms(x[scelte[i][1]]);
    if (t) return { t, quando: scelte[i][0] + ' ' + Utilities.formatDate(new Date(t), 'Europe/Rome', 'dd/MM HH:mm') };
  }
  return { t: 0, quando: '' };
}

// dalla regia, "+" in "invitati, non confermati": un amico che si aggiunge all'ultimo. servono solo nome e cognome;
// numero, età e mail sono facoltativi. entra come "invitato" (come chi riceve l'invito): poi si conferma dalla regia.
function aggiungiDaRegia_(r) {
  const nome = pulisci_(r.nome, 60), cognome = pulisci_(r.cognome, 60);
  if (!nome || !cognome) return { ok: false, errore: 'campi' };
  const telGrezzo = pulisci_(r.telefono, 30);
  const telefono = telGrezzo ? normalizzaTelefono_(telGrezzo) : '';
  if (telGrezzo && telefono.replace(/\D/g, '').length < 8) return { ok: false, errore: 'telefono' };
  const email = pulisci_(r.email, 120).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, errore: 'email' };
  const etaTxt = String(r.eta == null ? '' : r.eta).trim();
  const eta = etaTxt === '' ? null : Number(etaTxt);
  if (eta !== null && !(Number.isInteger(eta) && eta >= 14 && eta <= 99)) return { ok: false, errore: 'eta' };
  const sh = foglio_(), righe = dati_(sh);
  const n = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const cifre = (v) => String(v || '').replace(/\D/g, '').replace(/^39(?=3\d{8,9}$)/, '');
  if (!r.forza) {                                          // già in lista? meglio dirlo prima di fare un doppione
    const gia = righe.find((x) => x[C.stato] !== 'escluso' && ((n(x[C.nome]) === n(nome) && n(x[C.cognome]) === n(cognome)) ||
      (telefono && cifre(x[C.telefono]) && cifre(x[C.telefono]) === cifre(telefono)) || (email && String(x[C.email]).toLowerCase() === email)));
    if (gia) return { ok: false, errore: 'esiste', nome: gia[C.nome] + ' ' + gia[C.cognome], stato: gia[C.stato] };
    const bl = cercaBlacklist_(nome, cognome, telefono, email);      // eliminato in passato: lo aggiungi solo se confermi
    if (bl) return { ok: false, errore: 'blacklist', nome: nome + ' ' + cognome };
  }
  // l'organizzatore sa già che viene: l'ospite aggiunto a mano è subito CONFERMATO, con il suo codice QR pronto (niente invito da accettare)
  const confermati = righe.filter((y) => y[C.stato] === 'confermato' || y[C.stato] === 'entrato').length;
  if (!r.forza && confermati >= SERATA.confermeMax) return { ok: false, errore: 'pieno' };
  const token = nuovoToken_(), id = 'm' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
  const riga = new Array(COL.length).fill('');
  riga[C.nome] = nome; riga[C.cognome] = cognome;
  riga[C.nascita] = eta === null ? '' : "'" + (Number(SERATA.dataISO.slice(0, 4)) - eta) + '-01-01';   // anno di nascita ricavato dall'età: l'età alla serata torna uguale
  riga[C.stato] = 'confermato';
  riga[C.telefono] = telefono ? "'" + telefono : '';
  riga[C.email] = email;
  riga[C.note] = 'aggiunto a mano dalla regia, confermato' + (eta === null ? '' : ' (età indicata: ' + eta + ')');
  riga[C.prossime_serate] = 'no'; riga[C.fonte] = 'regia';
  riga[C.creato] = new Date(); riga[C.invitato_il] = new Date(); riga[C.risposto_il] = new Date();
  riga[C.id] = id; riga[C.token] = token;
  const sms = testoSms_('confermato', riga);                     // "sei in lista: confermato", con il link al suo ingresso (QR)
  riga[C.whatsapp] = telefono ? 'https://wa.me/' + telefono.replace(/\D/g, '') + '?text=' + encodeURIComponent(sms) : '';
  const conMail = !!email;
  const inCoda = conMail && accodaMail_('c', riga);
  if (inCoda) riga[C.note] = aggiungiNota_(riga[C.note], 'conferma da inviare');
  sh.appendRow(riga);
  if (conMail && !inCoda) { const t = { sh, n: sh.getLastRow(), riga: riga.slice() }; dopo_(() => mandaConferma_(t)); }
  const nuova = riga.slice();
  nuova[C.nascita] = eta === null ? '' : (Number(SERATA.dataISO.slice(0, 4)) - eta) + '-01-01';
  return { ok: true, aggiunto: true, token, pass: SERATA.sito + 'invito/?t=' + token, sms: { tel: telefono, testo: sms },
    persona: Object.assign({ id, nome: nome + ' ' + cognome, eta, tel: telefono, stato: 'confermato', ora: '', g: genere_(nome) }, tempoStato_(nuova)) };
}

// la regia aggiunge una persona dello staff a mano: è subito "registrato", con il suo pass (QR) pronto. nome e cognome bastano
function aggiungiStaffDaRegia_(r) {
  const nome = pulisci_(r.nome, 60), cognome = pulisci_(r.cognome, 60);
  if (!nome || !cognome) return { ok: false, errore: 'campi' };
  const telGrezzo = pulisci_(r.telefono, 30);
  const telefono = telGrezzo ? normalizzaTelefono_(telGrezzo) : '';
  if (telGrezzo && telefono.replace(/\D/g, '').length < 8) return { ok: false, errore: 'telefono' };
  const sh = foglioStaff_();
  if (!sh) return { ok: false, errore: 'non_abilitato' };
  const righe = datiStaff_();
  const n = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const i = righe.findIndex((x) => n(x[CS.cognome]) && x[CS.stato] !== 'escluso' &&
    ((n(x[CS.nome]) === n(nome) && n(x[CS.cognome]) === n(cognome)) || (n(x[CS.nome]) === n(cognome) && n(x[CS.cognome]) === n(nome))));
  const gia = i >= 0 ? righe[i] : null;
  if (gia && gia[CS.token] && gia[CS.stato] !== 'abilitato' && !r.forza) return { ok: false, errore: 'esiste', nome: gia[CS.nome] + ' ' + gia[CS.cognome], stato: gia[CS.stato] };
  const token = 's' + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 31);
  const id = 's' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
  const nomeC = gia ? gia[CS.nome] : nome, cognomeC = gia ? gia[CS.cognome] : cognome;
  const riga = new Array(COL_STAFF.length).fill('');
  riga[CS.nome] = nomeC; riga[CS.cognome] = cognomeC; riga[CS.stato] = 'registrato';
  riga[CS.telefono] = telefono ? "'" + telefono : (gia ? gia[CS.telefono] : '');
  riga[CS.registrato_il] = new Date(); riga[CS.note] = 'aggiunto a mano dalla regia';
  riga[CS.id] = id; riga[CS.token] = token;
  if (gia && (!gia[CS.token] || gia[CS.stato] === 'abilitato')) {              // era abilitato e non ancora registrato: si compila la sua riga
    scriviStaff_(sh, i, { telefono: telefono ? "'" + telefono : gia[CS.telefono], token, id, registrato_il: riga[CS.registrato_il], entrato_il: '', wa_inviato: '', stato: 'registrato' }, gia);
  } else sh.appendRow(riga);
  const tel = telefono || normalizzaTelefono_(String(riga[CS.telefono] || '').replace(/^'/, ''));
  const sms = testoSms_('staff', riga);
  return { ok: true, aggiunto: true, token, pass: SERATA.sito + 'staff/?t=' + token, sms: { tel, testo: sms },
    persona: { id, nome: nomeC + ' ' + cognomeC, tel, stato: 'registrato', ora: '', g: genere_(nomeC), staff: true } };
}

// la regia aggiunge una prenotazione backstage a mano: è subito "confermata", con il suo pass d'oro (QR) pronto. nome e cognome bastano
function aggiungiBkDaRegia_(r) {
  const nome = pulisci_(r.nome, 60), cognome = pulisci_(r.cognome, 60);
  if (!nome || !cognome) return { ok: false, errore: 'campi' };
  const telGrezzo = pulisci_(r.telefono, 30);
  const telefono = telGrezzo ? normalizzaTelefono_(telGrezzo) : '';
  if (telGrezzo && telefono.replace(/\D/g, '').length < 8) return { ok: false, errore: 'telefono' };
  const sh = foglioBk_();
  if (!sh) return { ok: false, errore: 'non_attivo' };
  const righe = datiBk_().filter((x) => x[CB.nome]);
  const n = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const cifre = (v) => String(v || '').replace(/\D/g, '').replace(/^39(?=3\d{8,9}$)/, '');
  if (!r.forza) {
    const gia = righe.find((x) => x[CB.stato] !== 'annullato' && ((n(x[CB.nome]) === n(nome) && n(x[CB.cognome]) === n(cognome)) ||
      (telefono && cifre(x[CB.telefono]) && cifre(x[CB.telefono]) === cifre(telefono))));
    if (gia) return { ok: false, errore: 'esiste', nome: gia[CB.nome] + ' ' + gia[CB.cognome], stato: gia[CB.stato] };
    if (righe.filter((x) => x[CB.stato] !== 'annullato').length >= POSTI_BACKSTAGE) return { ok: false, errore: 'pieno' };
  }
  const token = 'b' + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 31);
  const id = 'b' + Utilities.getUuid().replace(/-/g, '').slice(0, 7);
  const riga = new Array(COL_BK.length).fill('');
  riga[CB.nome] = nome; riga[CB.cognome] = cognome; riga[CB.stato] = 'confermato';
  riga[CB.telefono] = telefono ? "'" + telefono : '';
  riga[CB.note] = 'aggiunto a mano dalla regia, confermato';
  riga[CB.creato] = new Date(); riga[CB.confermato_il] = new Date();
  riga[CB.id] = id; riga[CB.token] = token;
  sh.appendRow(riga);
  return { ok: true, aggiunto: true, token, pass: SERATA.sito + 'backstage/?t=' + token, sms: { tel: telefono, testo: testoSms_('backstage', riga) },
    persona: { id, nome: nome + ' ' + cognome, tel: telefono, stato: 'confermato', ora: '', g: genere_(nome), backstage: true } };
}

// la regia rivede il pass (QR) di chi ha già confermato, per rimandarglielo. solo lettura: non cambia niente nel foglio
function passDaRegia_(r) {
  const x = String(r.id || '').trim() ? dati_(foglio_()).find((y) => String(y[C.id]) === String(r.id)) : null;
  if (!x) return { ok: false, errore: 'persona' };
  if ((x[C.stato] !== 'confermato' && x[C.stato] !== 'entrato') || !String(x[C.token]).trim()) return { ok: false, errore: 'stato', stato: x[C.stato] };
  return { ok: true, stato: x[C.stato], id: String(x[C.id]), pass: SERATA.sito + 'invito/?t=' + x[C.token],
    sms: { tel: normalizzaTelefono_(String(x[C.telefono] || '').replace(/^'/, '')), testo: testoSms_('confermato', x) } };
}

// ricerca per la regia: nome, cognome o numero, in pista, backstage e staff, qualunque sia lo stato. solo lettura
function ricercaRegia_(r) {
  const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
  const parole = norm(r.q).split(/\s+/).filter(Boolean);
  const cifre = String(r.q || '').replace(/\D/g, '');
  if (!parole.length || (String(r.q || '').trim().length < 2)) return [];
  const ora = (d) => (d ? Utilities.formatDate(new Date(d), 'Europe/Rome', 'HH:mm') : '');
  const tel = (v) => String(v || '').replace(/^'/, '');
  const trova = (nome, cognome, telefono) => {
    const testo = norm(nome + ' ' + cognome);
    if (parole.every((w) => testo.indexOf(w) >= 0)) return true;
    return cifre.length >= 4 && String(telefono || '').replace(/\D/g, '').indexOf(cifre) >= 0;
  };
  const out = [];
  dati_(foglio_()).forEach((x) => {
    if ((x[C.nome] || x[C.cognome]) && trova(x[C.nome], x[C.cognome], x[C.telefono]))
      out.push({ dove: 'pista', nome: x[C.nome] + ' ' + x[C.cognome], stato: x[C.stato], tel: tel(x[C.telefono]), ora: ora(x[C.entrato_il]),
        link: x[C.token] && (x[C.stato] === 'confermato' || x[C.stato] === 'entrato') ? SERATA.sito + 'invito/?t=' + x[C.token] : '' });
  });
  datiBk_().forEach((x) => {
    if (x[CB.nome] && trova(x[CB.nome], x[CB.cognome], x[CB.telefono]))
      out.push({ dove: 'backstage', nome: x[CB.nome] + ' ' + x[CB.cognome], stato: x[CB.stato] + (x[CB.pagato] ? ' · pagato' : ''), tel: tel(x[CB.telefono]), ora: ora(x[CB.entrato_il]),
        link: x[CB.token] && (x[CB.stato] === 'confermato' || x[CB.stato] === 'entrato') ? SERATA.sito + 'backstage/?t=' + x[CB.token] : '' });
  });
  datiStaff_().forEach((x) => {
    if (x[CS.nome] && trova(x[CS.nome], x[CS.cognome], x[CS.telefono]))
      out.push({ dove: 'staff', nome: x[CS.nome] + ' ' + x[CS.cognome], stato: x[CS.stato], tel: tel(x[CS.telefono]), ora: ora(x[CS.entrato_il]),
        link: x[CS.token] && x[CS.stato] !== 'abilitato' ? SERATA.sito + 'staff/?t=' + x[CS.token] : '' });
  });
  out.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'it'));
  return out.slice(0, 60);
}

function elencoBlacklist_() {
  const tel = (v) => String(v || '').replace(/^'/, '');
  return righeBl_().filter((x) => x[1] || x[2]).map((x) => {
    const e = Number(String(x[6] == null ? '' : x[6]).trim());
    return { nome: x[1] + ' ' + x[2], eta: String(x[6] == null ? '' : x[6]).trim() !== '' && e >= 0 && e < 100 ? e : null, tel: tel(x[3]), stato: String(x[5] || '') };
  });
}
function nomiRegia_(r) {
  const stati = Array.isArray(r.stati) ? r.stati.map(String) : [];
  const ora = (d) => (d ? Utilities.formatDate(new Date(d), 'Europe/Rome', 'HH:mm') : '');
  const tel = (v) => String(v || '').replace(/^'/, '');
  const anni = (n) => { const e = eta_(dataISO_(n), SERATA.dataISO); return e >= 0 && e < 100 ? e : null; };
  const lista = () => dati_(foglio_()).filter((x) => x[C.nome] || x[C.cognome]);
  let out = [];
  if (r.tipo === 'lista') {
    out = lista().filter((x) => stati.includes(x[C.stato]))
      .map((x) => Object.assign({ id: String(x[C.id] || ''), nome: x[C.nome] + ' ' + x[C.cognome], eta: anni(x[C.nascita]), tel: tel(x[C.telefono]), stato: x[C.stato], ora: ora(x[C.entrato_il]), g: genere_(x[C.nome]) }, tempoStato_(x)));
  } else if (r.tipo === 'backstage') {
    out = datiBk_().filter((x) => x[CB.nome] && stati.includes(x[CB.stato]))
      .map((x) => ({ nome: x[CB.nome] + ' ' + x[CB.cognome], eta: anni(x[CB.nascita]), tel: tel(x[CB.telefono]), stato: x[CB.stato], ora: ora(x[CB.entrato_il]), pagato: !!x[CB.pagato], g: genere_(x[CB.nome]) }));
  } else if (r.tipo === 'staff') {
    out = datiStaff_().filter((x) => x[CS.nome] && stati.includes(x[CS.stato]))
      .map((x) => ({ id: String(x[CS.id] || ''), nome: x[CS.nome] + ' ' + x[CS.cognome], tel: tel(x[CS.telefono]), stato: x[CS.stato], ora: ora(x[CS.entrato_il]), g: genere_(x[CS.nome]), n: String(x[CS.nome]), c: String(x[CS.cognome]) }));
  } else if (r.tipo === 'blacklist') {                  // chi hai eliminato in passato: nome, età, telefono e perché è lì
    out = elencoBlacklist_();
  } else if (r.tipo === 'genere') {                     // chi è dentro, uomini / donne / incerti
    const g = String(r.g || '');
    out = lista().filter((x) => x[C.stato] === 'entrato').map((x) => [x[C.nome], x[C.cognome], x[C.nascita], x[C.entrato_il], 'pista'])
      .concat(datiBk_().filter((x) => x[CB.stato] === 'entrato').map((x) => [x[CB.nome], x[CB.cognome], x[CB.nascita], x[CB.entrato_il], 'backstage']))
      .filter(([n]) => genere_(n) === g)
      .map(([n, c, na, en, dove]) => ({ nome: n + ' ' + c, eta: anni(na), stato: dove, ora: ora(en) }));
  }
  return out.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'it'));
}
