# Visite

La pagina **Visite** mostra le classi che vengono in biblioteca, con l'orario settimanale delle loro visite e il registro
delle visite fatte. Serve alle scuole in cui una classe viene con l'insegnante in giorni fissi. La pagina c'è solo
quando le visite delle classi sono accese: l'amministratore le accende in **Amministrazione** → **Configurazione** →
**Prestiti**. La aprono gli account che hanno il permesso dei prestiti («Gestione prestiti» e «Amministrazione») dalla
scheda **Visite** del banco prestiti; solo l'amministratore scrive l'orario, per gli altri la pagina è di sola lettura.
Per accendere le visite e scrivere l'orario vedere
[Organizzare le visite delle classi](../../admin/guides/class-visits.md); per il banco durante una visita vedere
[Seguire la visita di una classe](../guides/class-visit.md).

<!-- figure: circulation/visits | La pagina Visite con le visite di oggi, l'orario settimanale e il registro -->

1. Il pulsante [Aggiungi visita](#pulsanti-dellamministratore) e gli altri pulsanti dell'amministratore.
1. [Visite di oggi](#visite-di-oggi).
1. [Orario delle visite](#orario-delle-visite).
1. [Visite annullate o spostate](#visite-annullate-o-spostate).
1. [Registro delle visite](#registro-delle-visite).

## Pulsanti dell'amministratore

In alto a destra l'account `admin` ha fino a tre pulsanti; gli altri account non li vedono:

- **Aggiungi visita**: apre la finestra [Visita settimanale](#visita-settimanale);
- **Annulla o sposta una visita**: apre la finestra [Annullare o spostare una visita](#annullare-o-spostare-una-visita).
  Compare quando l'orario ha almeno una visita;
- **Allinea le scadenze**: apre la finestra [Allineare le scadenze](#allineare-le-scadenze). Compare quando l'orario ha
  almeno una visita e i prestiti scadono alla visita della classe.

## Visite di oggi

Il riquadro **Visite di oggi** elenca le classi che hanno la visita oggi, nell'ordine dell'orologio. Senza visite oggi
dice «Oggi nessuna classe ha la visita in orario.» Ogni riga ha:

- l'ora della visita (l'ora di inizio e, se c'è, quella di fine) oppure «fuori orario», per una visita aperta al banco
  senza essere nell'orario;
- la classe;
- lo stato: **Da fare** (la classe non è ancora passata dal banco), **In corso** (il banco sta seguendo la visita) o
  **Conclusa**. Una visita spostata da un altro giorno porta anche «spostata»;
- per una visita conclusa, i numeri della visita, per esempio «2 prestiti · 1 restituzione»;
- il pulsante che apre il banco sulla classe: **Apri visita** per una visita da fare, **Continua** per una in corso,
  **Riapri** per una conclusa.

Il campo **Altra classe** serve a una classe che viene in un giorno che non è il suo: scegliere la classe in **Scegliere
la classe** e premere **Apri visita**. Il campo compare quando ci sono classi senza visita oggi.

Aprire una visita la scrive nel [registro](#registro-delle-visite). Che cosa succede al banco, e come si chiude la
visita, è in [Seguire la visita di una classe](../guides/class-visit.md).

## Orario delle visite

Il riquadro **Orario delle visite** mostra le visite settimanali, una colonna per ogni giorno della settimana, nell'ordine
della settimana della biblioteca; sul telefono le colonne stanno una sotto l'altra. I giorni in cui la biblioteca è sempre
chiusa non compaiono, a meno che vi sia rimasta una visita: in quel caso il giorno dice «Giorno di chiusura: la visita non
si tiene.» Un giorno senza visite dice «Nessuna visita.»

Ogni visita ha l'ora (di inizio, e di fine se c'è), la classe e, se la classe non viene tutte le settimane, la frequenza,
per esempio «ogni 2 settimane», e la data da cui comincia («dal `<giorno>`») finché la prima visita non è passata. Una
classe può comparire più volte.

Sotto il titolo il riquadro ricorda come scadono i prestiti: quando i prestiti scadono alla visita dice «I prestiti degli
alunni di queste classi scadono alla visita successiva della classe.», oppure «I prestiti degli alunni di queste classi
scadono alla `<seconda, terza o quarta>` visita della classe dopo il prestito.»

Senza visite in orario il riquadro dice «Nessuna visita in orario». L'amministratore legge «Aggiungere le visite delle
classi con «Aggiungi visita».», gli altri «L'orario delle visite viene scritto dall'amministratore.»

L'amministratore preme una visita per aprire la finestra [Visita settimanale](#visita-settimanale) e correggerla o
eliminarla.

Lo stesso orario si legge nel [Calendario](calendar.md#orario-delle-visite), che lo mostra a tutti gli account.

## Visite annullate o spostate

Il riquadro **Visite annullate o spostate** elenca le visite che non si tengono nel loro giorno, da oggi in poi, in ordine
di data. Compare solo quando ce n'è almeno una. Ogni riga ha la classe e uno di questi testi:

- «`<giorno>`: visita annullata»;
- «`<giorno>`: visita spostata a `<giorno>`»;
- «`<giorno>`: visita spostata a `<giorno>`, ore `<ora>`».

Se c'è, il motivo segue dopo il testo. L'amministratore ha su ogni riga un pulsante con una freccia all'indietro: apre la
conferma «Rimettere la visita della `<classe>` di `<giorno>` nel suo giorno?», e **Rimetti** la riporta al suo giorno e
scrive «Visita rimessa nel suo giorno».

I giorni di chiusura del calendario non compaiono qui: la visita in un giorno di chiusura non si tiene e non ha bisogno di
essere annullata.

## Registro delle visite

Il riquadro **Registro delle visite** elenca le visite fatte, le più recenti per prime (le ultime 200), una riga per
classe e giorno. Le colonne sono:

- **Giorno**;
- **Classe**: il nome che la classe aveva quel giorno, anche se poi la classe è cambiata;
- **Aperta alle**: l'ora in cui il banco ha aperto la visita;
- **Chiusa alle**: l'ora in cui la visita è stata chiusa, oppure **In corso** finché dura;
- **Prestiti** e **Restituzioni**: i prestiti e le restituzioni degli alunni della classe in quel giorno. I numeri si
  scrivono alla chiusura della visita.

Una visita entra nel registro quando viene aperta al banco prestiti; il registro vuoto dice «Nessuna visita nel registro».
La visita si chiude con **Chiudi visita** al banco, oppure da sola il giorno dopo. Riaprire il giorno stesso una visita
chiusa non aggiunge una riga: toglie la chiusura.

## Visita settimanale

La finestra si intitola **Nuova visita settimanale** per una visita nuova e **Modifica visita settimanale** per una
esistente. Ha questi campi:

- **Classe**: la classe, scelta in **Scegliere la classe**;
- **Giorno della settimana**: i giorni di chiusura settimanale portano «(chiusura settimanale)»; sceglierne uno
  fa comparire l'avvertenza «In questo giorno la biblioteca è chiusa ogni settimana: la visita non si tiene finché il giorno resta di
  chiusura.»;
- **Ora di inizio**;
- **Ora di fine**: facoltativa;
- **Frequenza**: **Ogni settimana**, oppure ogni 2, 3 o 4 settimane;
- **Prima settimana**: un giorno della settimana della prima visita. Con la frequenza ogni 2, 3 o 4 settimane è
  obbligatoria; per le visite di ogni settimana è facoltativa.

I pulsanti sono **Annulla** e **Salva**; per una visita esistente c'è anche **Elimina**, che chiede conferma con
«Eliminare la visita della `<classe>` di `<giorno>` alle `<ora>`?» e la spiegazione «Con la visita vengono tolte anche le
sue visite annullate o spostate.» Dopo l'operazione compare «Visita aggiunta», «Visita salvata» o «Visita eliminata».

Se qualcosa non va, la finestra lo dice sotto il campo:

- «La classe ha già una visita in questo giorno a quest'ora.»
- «L'ora di fine deve venire dopo l'ora di inizio.»
- «Per una visita ogni 2, 3 o 4 settimane la prima settimana è obbligatoria.»
- «La classe non esiste più o è stata archiviata.»

## Annullare o spostare una visita

La finestra **Annulla o sposta una visita** ha questi campi:

- **Classe**: tra le classi che hanno una visita settimanale;
- **Giorno della visita**: i prossimi giorni di visita della classe, con «(chiusura)» e «(già annullata o spostata)» dove
  è il caso; senza visite compare «Nessuna visita in arrivo per questa classe.» Scegliere un giorno già annullato o spostato
  mostra «Questa visita è già annullata o spostata: salvando, la scelta precedente viene sostituita.»;
- **Che cosa fare**: **Annullare la visita** oppure **Spostarla a un altro giorno**;
- **Nuovo giorno** e **Nuova ora**, solo per lo spostamento. La nuova ora è facoltativa: vuota, la visita resta all'ora di
  sempre;
- **Motivo**: facoltativo, al massimo 120 caratteri.

Sotto i campi compare l'avvertenza «Le visite annullate o spostate sono visibili a tutti gli account: non inserire dati
personali degli alunni.» Dopo il salvataggio compare «Visita annullata» o «Visita spostata».

Se qualcosa non va, la finestra lo dice sotto il campo:

- «In questo giorno la classe non ha la visita.»
- «Il nuovo giorno deve essere diverso da quello della visita.»
- «In questo giorno la biblioteca è chiusa.»
- «In questo giorno la classe ha già una visita.»

## Allineare le scadenze

La finestra **Allinea le scadenze** porta i prestiti già in corso di una classe alle sue visite, dopo un cambio di
orario. Spiega: «Ogni prestito della classe non ancora in ritardo passa alla visita della classe più vicina alla sua
scadenza, mai prima di oggi.» Scelta la classe in **Classe**, dice quanti prestiti cambiano scadenza («`<n>` prestiti
cambiano scadenza.») oppure «Nessuna scadenza da cambiare per questa classe.» **Allinea** esegue il cambio e scrive
«`<n>` scadenze cambiate». Se la classe non ha visite o i prestiti non scadono alle visite, la finestra dice
«Le scadenze non si allineano: i prestiti non scadono alle visite, o la classe non ha visite in orario.»

## Pagine correlate

- [Seguire la visita di una classe](../guides/class-visit.md)
- [Organizzare le visite delle classi](../../admin/guides/class-visits.md)
- [Calendario](calendar.md)
- [Solleciti](overdues.md)
- [Prestiti](checkout.md)
