# Seguire la visita di una classe

Questa pagina spiega come usare il banco prestiti quando una classe viene in biblioteca con l'insegnante: gli
alunni riportano i libri dell'ultima volta e ne prendono di nuovi, uno alla volta, e il banco li segue classe per
classe. È per chi lavora al Banco prestiti con l'account Gestione prestiti.

- Tempo: quanto dura la visita; ogni restituzione e ogni prestito richiedono pochi secondi.
- Account: Gestione prestiti (anche Amministrazione).
- Occorrente: le visite delle classi accese dall'amministratore (di norma sono spente: vedere
  [Organizzare le visite delle classi](../../admin/guides/class-visits.md)), i libri che gli alunni riportano e quelli
  che prendono, e il lettore di codici a barre collegato al computer. La tessera degli alunni non serve: il libro
  restituito sceglie l'alunno che lo aveva.

## Procedura

1. Aprire **Prestiti** dal menu laterale. Sotto il campo **Tessera o nome dell'utente** compare il riquadro **Visite di
   oggi**, con le classi che vengono oggi, l'orario e lo stato di ciascuna (**Da fare**, **In corso** o **Conclusa**).
1. Premere **Apri visita** accanto alla classe. Sopra il campo compare il riquadro «Visita della classe `<classe>`», con
   il numero degli alunni, dei libri da riportare e, se ce ne sono, di quelli in ritardo. Sotto il campo ci sono gli
   alunni della classe, in ordine di cognome, ognuno in un pulsante.

   <!-- figure: circulation/visit-desk | Il banco prestiti durante la visita di una classe: il riquadro della visita e gli alunni con i libri da riportare -->

1. Se serve all'insegnante, premere **Stampa per l'insegnante**. In una nuova scheda si apre la stampa dei prestiti della
   classe in ritardo o in scadenza oggi.
1. Leggere il codice a barre del libro che un alunno riporta. Il libro viene restituito e compare il messaggio
   «Restituito: «`<titolo>`». Ora i libri letti si prestano a `<nome>`.» L'alunno che aveva il libro è scelto: il campo
   diventa **Passa il libro** e il suo pulsante tra gli alunni porta il segno «al banco» e, dopo la restituzione,
   «restituito oggi».
1. Leggere il codice a barre del libro che l'alunno prende. Un messaggio conferma il prestito con la scadenza e il libro
   entra nell'elenco **Libri prestati adesso**. Il pulsante dell'alunno porta il segno «preso oggi».
1. Premere **Fine**. Il campo torna a **Tessera o nome dell'utente** e sotto compaiono di nuovo tutti gli alunni. La
   visita resta aperta.
1. Ripetere i passi 4, 5 e 6 per ogni alunno.
1. Alla fine della visita premere **Chiudi visita**. Compare il messaggio «Visita della classe `<classe>` chiusa: `<n>`
   prestiti, `<n>` restituzioni.» e il banco torna a funzionare come sempre.

In alternativa al passo 4 si sceglie l'alunno premendo il suo nome nell'elenco, oppure leggendo la sua tessera: serve
per l'alunno che prende un libro senza riportarne uno. Poi si prosegue dal passo 5.

Se la classe non è nell'orario di oggi, nel riquadro **Visite di oggi** scegliere la classe in **Altra classe**
(«Scegliere la classe») e premere **Apri visita**: si prosegue dal passo 2. Lo stesso riquadro si trova anche nella
[dashboard](../screens/dashboard.md), nei giorni in cui una classe viene, e nella pagina **Visite**.

Durante la visita il banco lavora come sempre. Un utente di un'altra classe, o un docente, si serve leggendo la sua
tessera, e un libro letto senza utente scelto si restituisce da solo (vedere
[Restituire un libro e prestarne subito un altro](return-and-lend.md)). Per le regole di scadenza vale l'impostazione
dell'amministratore: i prestiti degli alunni scadono secondo le regole dei prestiti, oppure il giorno della prossima
visita della classe (vedere [Far scadere i prestiti alla visita](../../admin/guides/class-visits.md#far-scadere-i-prestiti-alla-visita)).

> [!NOTE]
> Una visita lasciata aperta viene chiusa da sola il giorno dopo, con i prestiti e le restituzioni di quel giorno.

## Risultato

I prestiti e le restituzioni sono registrati come ogni altro. La visita entra nel registro della pagina **Visite**, con
l'ora di apertura e di chiusura e il numero dei prestiti e delle restituzioni, e nel riquadro **Visite di oggi** la
classe risulta **Conclusa**, con i due numeri. Aprendo di nuovo la stessa classe lo stesso giorno (**Continua** se la
visita è ancora aperta, **Riapri** se è chiusa) la visita è la stessa: i numeri proseguono.

## Possibili problemi

### Non compare il riquadro Visite di oggi né la scheda Visite

Le visite delle classi sono spente: lo decide l'amministratore (vedere
[Organizzare le visite delle classi](../../admin/guides/class-visits.md#accendere-le-visite)). Sulla dashboard il
riquadro compare solo nei giorni in cui una classe ha la visita in orario; negli altri giorni aprire **Prestiti**, dove
il riquadro c'è sempre e dice «Oggi nessuna classe ha la visita in orario.», e scegliere la classe in **Altra classe**.

### Il riquadro Visite di oggi sparisce dal banco

Il riquadro compare solo finché nessun utente è scelto e nessuna visita è aperta. Durante la visita il banco mostra
invece gli alunni della classe: per tornare al riquadro premere **Chiudi visita**.

### La classe di questa visita non esiste o è archiviata

Compare «La classe di questa visita non esiste o è archiviata.», con il pulsante **Torna ai prestiti**. La visita era
stata aperta per una classe che nel frattempo è stata tolta o archiviata, per esempio da un indirizzo salvato. Premere
**Torna ai prestiti** e aprire la visita dal riquadro **Visite di oggi**.

### Non è stato possibile leggere gli alunni della classe

Compare «Non è stato possibile leggere gli alunni della classe.», con il pulsante **Torna ai prestiti**. Premere il
pulsante e aprire di nuovo la visita; se il messaggio si ripete, avvisare l'amministratore.

### Un alunno ha raggiunto il limite di prestiti

Quando l'alunno scelto ha già il numero massimo di libri si apre la finestra **Limite di prestiti raggiunto**, come
sempre. Vedere [Prestare un libro](lend-a-book.md#possibili-problemi): in una visita si fa riportare uno dei libri e si
prosegue.

### La visita è stata chiusa per sbaglio

Nel riquadro **Visite di oggi** la classe risulta **Conclusa**. Premere **Riapri**: la visita è la stessa di prima e
prosegue dal punto in cui era.

## Pagine correlate

- [Restituire un libro e prestarne subito un altro](return-and-lend.md)
- [Prestare un libro](lend-a-book.md)
- [Prestiti](../screens/checkout.md#visita-di-una-classe)
- [Organizzare le visite delle classi](../../admin/guides/class-visits.md)
