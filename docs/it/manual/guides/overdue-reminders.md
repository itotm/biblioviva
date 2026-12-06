# Stampare i solleciti

Questa pagina spiega come stampare i fogli dei solleciti, con i libri in ritardo raggruppati per classe, e come
segnare che sono stati stampati. È per chi lavora al Banco prestiti con l'account Gestione prestiti.

- Tempo: circa cinque minuti.
- Account: Gestione prestiti (anche Amministrazione).
- Occorrente: una stampante collegata al computer e fogli A4.

## Procedura

1. Aprire **Solleciti** dalle schede in alto del Banco prestiti. La pagina raggruppa i prestiti in ritardo per classe;
   i docenti sono in un gruppo a parte (**Docente**) e chi non ha classe in **Senza classe**. Sopra l'elenco una riga
   dice quanti prestiti in ritardo ci sono e in quanti gruppi.

   <!-- figure: circulation/overdues | La pagina Solleciti con i gruppi per classe -->

1. Controllare il campo **Giorni minimi di ritardo**. Un prestito compare solo dopo quei giorni di ritardo; con 0
   compare subito. Il valore proposto è quello scelto dall'amministratore (cinque giorni, se non è cambiato).
1. Per stampare ogni classe su una pagina, mettere il segno su **Una pagina per ogni classe**.
1. Togliere il segno da **Stampa questo gruppo** nei gruppi che non vanno stampati.
1. Premere **Stampa solleciti**. Il foglio si apre in una nuova scheda del browser.
1. Aprire la finestra di stampa del browser con `Ctrl` + `P` e stampare il foglio. Il foglio non apre da solo la
   finestra di stampa.
1. Tornare alla scheda di BiblioViva e premere **Segna solleciti stampati**.
1. Nella finestra di conferma, che dice quanti solleciti si segnano, premere **Segna solleciti stampati**. Un
   avviso dice quanti solleciti sono stati segnati.

## Risultato

I fogli sono stampati, uno per classe (o uno solo, se non si è scelta la pagina per classe). Nella pagina **Solleciti**,
accanto a ogni prestito, compare «ultimo sollecito» con la data di oggi; la stessa data è nella colonna
**Ultimo sollecito** di **Libri in prestito**. Così, alla stampa successiva, si vede a chi il sollecito è già arrivato.

> [!NOTE]
> La stampa da sola non segna nulla: la data dell'ultimo sollecito si registra solo con **Segna solleciti stampati**.

## Possibili problemi

### Non c'è nessun prestito in ritardo da sollecitare

La pagina dice che non c'è nulla da sollecitare. Se invece si sa che ci sono libri in ritardo, il valore di
**Giorni minimi di ritardo** è troppo alto: abbassarlo, anche a 0.

### Il prestito di una classe in ritardo non compare

Quando le visite delle classi sono accese, il prestito in ritardo di un alunno la cui classe ha l'orario delle visite
compare nei solleciti dalla prima visita della classe dopo la scadenza, cioè quando la classe ha saltato una visita, e
non dopo i **Giorni minimi di ritardo**. Prima di quella visita il prestito non è da sollecitare: la classe ha ancora il
suo turno per riportare il libro. Con 0 in **Giorni minimi di ritardo** compaiono subito tutti i prestiti in ritardo.
L'orario delle visite è nella pagina [Visite](../screens/visits.md).

### Le classi vengono stampate tutte su un foglio solo

Mettere il segno su **Una pagina per ogni classe** e premere di nuovo **Stampa solleciti**.

### I solleciti sono stati stampati ma non segnati

Alla stampa successiva gli stessi prestiti ricompaiono. Segnarli appena stampati, con **Segna solleciti stampati**;
il segno vale per i gruppi che sono scelti in quel momento.

### Serve il foglio per una persona sola

Premere **Stampa promemoria** nella riga del libro in **Restituzioni**, oppure nel messaggio che compare in **Prestiti**
quando l'utente ha libri in ritardo. Il foglio elenca tutti i libri in ritardo di quell'utente.

### Il foglio non si apre

Il browser può bloccare le nuove schede: consentirle per l'indirizzo di BiblioViva e premere di nuovo
**Stampa solleciti**.

## Pagine correlate

- [Controllare i libri in prestito](open-loans.md)
- [Restituire un libro](return-a-book.md)
- [Solleciti](../screens/overdues.md)
- [Visite](../screens/visits.md)
