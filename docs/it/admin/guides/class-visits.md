# Organizzare le visite delle classi

Questa guida spiega come usare BiblioViva nelle scuole in cui gli alunni non vengono in biblioteca da soli, ma una
classe alla volta con l'insegnante, in giorni fissi: come accendere le visite, scrivere l'orario settimanale,
annullare o spostare una singola visita e fare in modo che i prestiti scadano alla visita successiva. Serve a chi
amministra BiblioViva. Le visite sono spente di norma: finché non si accendono, BiblioViva funziona come sempre e di
questa funzione non si vede nulla.

- Tempo: circa 15 minuti per accendere le visite e scrivere l'orario.
- Account: `admin`. Gli altri account che hanno il permesso dei prestiti leggono l'orario, ma non lo scrivono.
- Occorrente: l'orario delle visite dell'anno, con la classe, il giorno e l'ora di ciascuna; le classi devono già
  esistere (vedere [Impostare le classi](set-up-classes.md)).

## Procedura

### Accendere le visite

1. Accedere a BiblioViva come `admin`.
1. Aprire **Amministrazione**.
1. Aprire **Configurazione**.
1. Nell'elenco **Impostazioni** aprire **Prestiti**.
1. Nel gruppo **Visite delle classi** spuntare la casella **Visite delle classi**.
1. Premere **Salva**, in alto a destra. Compare il messaggio «Impostazioni salvate».
1. Aprire **Prestiti**. Fra le schede del banco compare **Visite**.

Per spegnere di nuovo le visite togliere la spunta alla stessa casella e premere **Salva**: la scheda **Visite** e tutto
ciò che riguarda le visite scompaiono. L'orario scritto resta nei dati.

### Scrivere l'orario settimanale

L'orario ha una riga per ogni visita settimanale: una classe può averne più d'una.

1. Aprire **Prestiti**, poi **Visite**.
1. Premere **Aggiungi visita**. Si apre la finestra **Nuova visita settimanale**.
1. Scegliere la classe in **Classe**.
1. Scegliere il giorno in **Giorno della settimana**. I giorni in cui la biblioteca è sempre chiusa portano
   «(chiusura settimanale)»: la visita non si tiene finché il giorno resta di chiusura.
1. Scrivere l'ora in cui la classe arriva in **Ora di inizio**.
1. Scrivere l'ora in cui la visita finisce in **Ora di fine**. Il campo è facoltativo.
1. Scegliere in **Frequenza** se la classe viene **Ogni settimana** oppure ogni 2, 3 o 4 settimane.
1. Se la classe viene ogni 2, 3 o 4 settimane, scegliere in **Prima settimana** un giorno della settimana della prima
   visita: da lì la classe viene con la frequenza scelta. Per le visite di ogni settimana il campo è facoltativo e dà il
   giorno da cui la visita comincia.
1. Premere **Salva**. Compare il messaggio «Visita aggiunta».
1. Ripetere i passi da 2 a 9 per ogni visita dell'orario.

<!-- figure: circulation/visit-slot | La finestra della visita settimanale di una classe -->

L'orario compare in **Orario delle visite**, con una colonna per giorno. Per correggere una visita premere la sua riga
nell'orario: si apre la finestra **Modifica visita settimanale**, con gli stessi campi. Per toglierla premere
**Elimina** e confermare: insieme alla visita si tolgono anche le sue visite annullate o spostate. Dopo il
salvataggio compare «Visita salvata» o «Visita eliminata».

### Annullare o spostare una visita

Una singola visita si annulla, o si sposta a un altro giorno e a un'altra ora, senza toccare l'orario settimanale.
Un giorno di chiusura del calendario non richiede nulla: la visita in quel giorno non c'è, e si può spostare come
qualunque altra.

1. Aprire **Prestiti**, poi **Visite**.
1. Premere **Annulla o sposta una visita**. Il pulsante compare quando l'orario ha almeno una visita.
1. Scegliere la classe in **Classe**.
1. Scegliere in **Giorno della visita** il giorno della visita da annullare o spostare. L'elenco propone i prossimi
   giorni di visita della classe; i giorni di chiusura sono segnati «(chiusura)» e quelli già annullati o spostati
   «(già annullata o spostata)».
1. In **Che cosa fare** scegliere **Annullare la visita** oppure **Spostarla a un altro giorno**.
1. Per spostare la visita, scegliere in **Nuovo giorno** il giorno in cui la classe verrà, da oggi in poi.
1. Per spostare la visita a un'altra ora, scrivere l'ora in **Nuova ora**. Lasciato vuoto, il campo lascia la visita
   all'ora di sempre.
1. Scrivere in **Motivo** la causa, per esempio «Gita della classe». Il campo è facoltativo.
1. Premere **Salva**. Compare il messaggio «Visita annullata» o «Visita spostata».

> [!IMPORTANT]
> Le visite annullate o spostate sono visibili a tutti gli account: nel motivo non vanno dati personali degli alunni.

Le visite annullate o spostate compaiono in **Visite annullate o spostate**, sotto l'orario, e nel
[Calendario](../../manual/screens/calendar.md), sotto il loro mese. Per rimettere una visita nel suo giorno premere
il pulsante con la freccia all'indietro sulla sua riga (il suo nome è «Rimetti la visita della `<classe>` di `<giorno>`»),
poi **Rimetti**: compare «Visita rimessa nel suo giorno».

### Far scadere i prestiti alla visita

Di norma la scadenza di un prestito segue le regole dei prestiti, anche per gli alunni di una classe che ha l'orario.
Con questa impostazione il prestito di un alunno scade invece nel giorno di una visita della sua classe, e il libro si
riporta quando la classe torna.

1. Aprire **Amministrazione**, poi **Configurazione**, poi **Prestiti**.
1. Nel gruppo **Visite delle classi** scegliere **Alla visita della classe** in **Scadenza dei prestiti delle classi con
   visite**. Con **Secondo le regole di prestito** la scadenza resta quella delle regole.
1. Scrivere in **Visite di durata del prestito** quante visite dura un prestito, da 1 a 4: 1 vuol dire che il libro si
   riporta alla visita successiva, 2 a quella dopo, e così via.
1. Premere **Salva**.

Con la scadenza alla visita:

- un prestito o un rinnovo di un alunno scade nel giorno della visita della sua classe che viene dopo il giorno del
  prestito (la seconda, la terza o la quarta, secondo l'impostazione); un prestito fatto in un giorno di visita scade
  quindi alla visita seguente, mai alla stessa;
- le visite annullate e i giorni di chiusura non contano; una visita spostata vale nel suo nuovo giorno;
- i docenti e gli alunni di una classe senza orario restano con le regole dei prestiti;
- la **Scadenza massima** delle regole dei prestiti vale ancora: nessun prestito scade oltre quel giorno.

Sotto il titolo **Orario delle visite** la pagina **Visite** ricorda la regola in uso.

### Allineare le scadenze dopo un cambio di orario

I prestiti già in corso conservano la loro scadenza quando l'orario cambia. Per portarli alle nuove visite si lavora
una classe alla volta.

1. Aprire **Prestiti**, poi **Visite**.
1. Premere **Allinea le scadenze**. Il pulsante compare solo con la scadenza alla visita e quando l'orario ha almeno
   una visita.
1. Scegliere la classe in **Classe**. La finestra dice quanti prestiti cambiano scadenza prima di scrivere qualcosa.
1. Premere **Allinea**. Compare il messaggio «Scadenze cambiate», con il numero.

Ogni prestito della classe non ancora in ritardo passa alla visita della classe più vicina alla sua scadenza, mai prima
di oggi. I prestiti già in ritardo non cambiano.

### I solleciti delle classi con visite

Quando le visite sono accese, il prestito in ritardo di un alunno la cui classe ha l'orario entra in **Solleciti** dalla
prima visita della classe dopo la scadenza, cioè quando la classe ha saltato una visita, invece che dopo i **Giorni di
ritardo prima del sollecito**. Con 0 in quel campo compaiono subito tutti i prestiti in ritardo. Vedere
[Stampare i solleciti](../../manual/guides/overdue-reminders.md).

### Alla fine dell'anno

L'avanzamento di classe svuota l'orario delle visite, perché l'orario vale per un solo anno scolastico: il riepilogo
della procedura lo dice prima di eseguirla e, a procedura finita, dice quante visite settimanali sono state tolte.
Dopo l'avanzamento scrivere di nuovo l'orario per il nuovo anno, come in «Scrivere l'orario settimanale». Il registro
delle visite fatte non si svuota. Vedere [Avanzare di classe](class-upgrade.md).

## Risultato

- La scheda **Visite** del banco prestiti mostra le visite di oggi, l'orario settimanale, le visite annullate o spostate
  e il registro delle visite fatte. Vedere [Visite](../../manual/screens/visits.md).
- Il banco può seguire la visita di una classe: vedere
  [Seguire la visita di una classe](../../manual/guides/class-visit.md).
- Con la scadenza alla visita, ogni nuovo prestito degli alunni di una classe con l'orario scade a una visita della
  classe.
- Le impostazioni restano nella configurazione e si possono riportare indietro dalla [cronologia della
  configurazione](undo-a-configuration-change.md).

## Possibili problemi

### Non compare la scheda Visite

Le visite sono spente. Accenderle con la casella **Visite delle classi** del gruppo **Visite delle classi**, in
**Amministrazione** → **Configurazione** → **Prestiti**.

### Non compare Aggiungi visita

Il pulsante è dell'account `admin`: gli altri account leggono l'orario ma non lo scrivono.

### Non compare Annulla o sposta una visita

Il pulsante compare quando l'orario ha almeno una visita: scrivere prima una visita settimanale.

### Non compare Allinea le scadenze

Il pulsante compare solo quando la scadenza dei prestiti è **Alla visita della classe** e l'orario ha almeno una
visita.

### La classe ha già una visita a quell'ora

Compare «La classe ha già una visita in questo giorno a quest'ora.»: la classe ha già una visita con lo stesso giorno e
la stessa ora di inizio. Aprire la visita esistente per correggerla, oppure scegliere un'altra ora.

### L'ora di fine è prima dell'inizio

Compare «L'ora di fine deve venire dopo l'ora di inizio.»: correggere **Ora di fine**, oppure lasciarla vuota.

### La prima settimana è obbligatoria

Compare «Per una visita ogni 2, 3 o 4 settimane la prima settimana è obbligatoria.»: scegliere in **Prima settimana** un
giorno della settimana della prima visita.

### La visita non si tiene in un giorno di chiusura

Scegliendo un giorno di chiusura settimanale compare «In questo giorno la biblioteca è chiusa ogni settimana: la visita
non si tiene finché il giorno resta di chiusura.» La visita si salva lo stesso, ma non ha luogo finché il giorno resta
di chiusura: scegliere un giorno aperto, oppure cambiare i giorni di chiusura (vedere [Impostare il calendario della
scuola](set-the-calendar.md)).

### Una visita non si può spostare in un giorno

Compare uno di questi messaggi sotto **Nuovo giorno**:

- «Il nuovo giorno deve essere diverso da quello della visita.»: scegliere un altro giorno;
- «In questo giorno la biblioteca è chiusa.»: scegliere un giorno aperto;
- «In questo giorno la classe ha già una visita.»: scegliere un giorno in cui la classe non viene.

### Nessuna visita in arrivo per questa classe

Sotto **Giorno della visita** compare «Nessuna visita in arrivo per questa classe.»: la classe non ha visite
nei prossimi giorni. Scegliere un'altra classe o correggere l'orario.

### Le scadenze non si allineano

Compare «Le scadenze non si allineano: i prestiti non scadono alle visite, o la classe non ha visite in orario.»:
impostare **Alla visita della classe** in **Scadenza dei prestiti delle classi con visite**, oppure scrivere una visita
per la classe.

### Nessuna scadenza da cambiare

La finestra **Allinea le scadenze** dice «Nessuna scadenza da cambiare per questa classe.»: i prestiti della classe sono
già alle visite, o sono tutti in ritardo.

### Non si trova la classe

Compare «La classe non esiste più o è stata archiviata.»: scegliere una classe in uso. Una classe archiviata non ha
visite.

## Pagine correlate

- [Visite](../../manual/screens/visits.md)
- [Seguire la visita di una classe](../../manual/guides/class-visit.md)
- [Impostare le regole dei prestiti](set-loan-rules.md)
- [Impostare il calendario della scuola](set-the-calendar.md)
- [Avanzare di classe](class-upgrade.md)
- [Configurazione](../screens/configuration.md)
