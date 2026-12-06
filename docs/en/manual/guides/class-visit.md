# Follow the visit of a class

This page explains how to use the circulation desk when a class comes to the library with the teacher: the pupils bring
back the books of the last time and take new ones, one at a time, and the desk follows them class by class. It is for
staff at the Loans desk using the "Loan management" account.

- Time: as long as the visit lasts; each return and each loan take a few seconds.
- Account: "Loan management" (also "Administration").
- Requirements: the visits of the classes switched on by the administrator (they are off by default: see
  [Organise the visits of the classes](../../admin/guides/class-visits.md)), the books the pupils bring back and those
  they take, and the barcode scanner connected to the computer. The pupils' card is not needed: the returned book
  chooses the pupil who had it.

## Procedure

1. Open **Loans** from the side menu. Under the **Card or patron's name** field the **Today's visits** panel appears,
   with the classes that come today, the time and the state of each (**To come**, **Under way** or **Closed**).
1. Press **Open visit** next to the class. Above the field the panel “Visit of class `<class>`” appears, with the number
   of pupils, of books to bring back and, if there are any, of those that are late. Under the field are the pupils of
   the class, in order of surname, each in a button.

   <!-- figure: circulation/visit-desk | The circulation desk during the visit of a class: the visit panel and the pupils with the books to bring back -->

1. If the teacher needs it, press **Print for the teacher**. The print of the class's loans that are late or due today
   opens in a new tab.
1. Read the barcode of the book that a pupil brings back. The book is returned and the message “Returned: “`<title>`”.
   The books read now are lent to `<name>`.” appears. The pupil who had the book is chosen: the field becomes **Scan
   the book** and the pupil's button among the pupils carries the sign “at the desk” and, after the return, “returned
   today”.
1. Read the barcode of the book that the pupil takes. A message confirms the loan with the due date and the book enters
   the **Books lent now** list. The pupil's button carries the sign “taken today”.
1. Press **Done**. The field returns to **Card or patron's name** and all the pupils appear again below. The visit
   stays open.
1. Repeat steps 4, 5 and 6 for each pupil.
1. At the end of the visit press **Close visit**. The message “Visit of class `<class>` closed: `<n>` loans, `<n>`
   returns.” appears and the desk goes back to working as always.

Instead of step 4 the pupil is chosen by pressing the pupil's name in the list, or by reading the pupil's card: this is
for a pupil who takes a book without bringing one back. Then go on from step 5.

If the class is not on today's timetable, in the **Today's visits** panel choose the class in **Another class**
(“Choose the class”) and press **Open visit**: go on from step 2. The same panel is also on the
[dashboard](../screens/dashboard.md), on the days when a class comes, and on the **Visits** page.

During the visit the desk works as always. A patron of another class, or a teacher, is served by reading the card, and
a book read with no patron chosen is returned by itself (see [Return a book and lend another one at
once](return-and-lend.md)). For the due dates the administrator's setting holds: the pupils' loans fall due according to
the loan rules, or on the day of the next visit of the class (see [Make the loans fall due at the
visit](../../admin/guides/class-visits.md#make-the-loans-fall-due-at-the-visit)).

> [!NOTE]
> A visit left open is closed by itself on the next day, with the loans and the returns of that day.

## Result

The loans and the returns are recorded like any other. The visit enters the register of the **Visits** page, with the
time of opening and closing and the number of loans and returns, and in the **Today's visits** panel the class appears
as **Closed**, with the two numbers. Opening the same class again on the same day (**Continue** if the visit is still
open, **Reopen** if it is closed) gives the same visit: the numbers go on.

## Possible problems

### The Today's visits panel and the Visits tab do not appear

The visits of the classes are off: the administrator decides (see
[Organise the visits of the classes](../../admin/guides/class-visits.md#switch-on-the-visits)). On the dashboard the
panel appears only on the days when a class has a visit on the timetable; on the other days open **Loans**, where the
panel is always there and says “No class has a visit on the timetable today.”, and choose the class in **Another class**.

### The Today's visits panel disappears from the desk

The panel appears only while no patron is chosen and no visit is open. During the visit the desk shows the pupils of
the class instead: to go back to the panel press **Close visit**.

### The class of this visit does not exist or is archived

The message “The class of this visit does not exist or is archived.” appears, with the **Back to loans** button. The
visit was opened for a class that has since been removed or archived, for example from a saved address. Press **Back to
loans** and open the visit from the **Today's visits** panel.

### The pupils of the class could not be read

The message “The pupils of the class could not be read.” appears, with the **Back to loans** button. Press the button
and open the visit again; if the message appears again, tell the administrator.

### A pupil has reached the loan limit

When the chosen pupil already has the maximum number of books the **Loan limit reached** window opens, as always. See
[Lend a book](lend-a-book.md#possible-problems): in a visit one of the books is brought back and the work goes on.

### The visit was closed by mistake

In the **Today's visits** panel the class appears as **Closed**. Press **Reopen**: the visit is the same as before and
goes on from where it was.

## Related pages

- [Return a book and lend another one at once](return-and-lend.md)
- [Lend a book](lend-a-book.md)
- [Loans](../screens/checkout.md#visit-of-a-class)
- [Organise the visits of the classes](../../admin/guides/class-visits.md)
