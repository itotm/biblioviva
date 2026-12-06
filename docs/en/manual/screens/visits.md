# Visits

The **Visits** page shows the classes that come to the library, with the weekly timetable of their visits and the
register of the visits made. It is for schools where a class comes with the teacher on fixed days. The page exists only
when the visits of the classes are switched on: the administrator switches them on in **Administration** →
**Configuration** → **Loans**. It is opened by the accounts that have the loans permission ("Loan management" and
"Administration") from the **Visits** tab of the circulation desk; only the administrator writes the timetable, for the
other accounts the page is read-only. To switch the visits on and write the timetable see
[Organise the visits of the classes](../../admin/guides/class-visits.md); for the desk during a visit see
[Follow the visit of a class](../guides/class-visit.md).

<!-- figure: circulation/visits | The Visits page with today's visits, the weekly timetable and the register -->

1. The [Add visit](#administrator-buttons) button and the other buttons of the administrator.
1. [Today's visits](#todays-visits).
1. [Visit timetable](#visit-timetable).
1. [Cancelled or moved visits](#cancelled-or-moved-visits).
1. [Visit register](#visit-register).

## Administrator buttons

At the top right the `admin` account has up to three buttons; the other accounts do not see them:

- **Add visit**: opens the [Weekly visit](#weekly-visit) window;
- **Cancel or move a visit**: opens the [Cancel or move a visit](#cancel-or-move-a-visit) window. It appears when the
  timetable has at least one visit;
- **Align due dates**: opens the [Align due dates](#align-due-dates) window. It appears when the timetable has at least
  one visit and the loans fall due at the visit of the class.

## Today's visits

The **Today's visits** panel lists the classes that have a visit today, in the order of the clock. With no visits today
it says “No class has a visit on the timetable today.” Each row has:

- the time of the visit (the start time and, if there is one, the end time) or “not on the timetable”, for a visit
  opened at the desk without being on the timetable;
- the class;
- the state: **To come** (the class has not been to the desk yet), **Under way** (the desk is following the visit) or
  **Closed**. A visit moved from another day also carries “moved”;
- for a closed visit, the numbers of the visit, for example “2 loans · 1 return”;
- the button that opens the desk on the class: **Open visit** for a visit to come, **Continue** for one under way,
  **Reopen** for a closed one.

The **Another class** field is for a class that comes on a day that is not its own: choose the class in **Choose the
class** and press **Open visit**. The field appears when there are classes with no visit today.

Opening a visit writes it in the [register](#visit-register). What happens at the desk, and how the visit is closed, is
in [Follow the visit of a class](../guides/class-visit.md).

## Visit timetable

The **Visit timetable** panel shows the weekly visits, one column for each day of the week, in the order of the
library's week; on the phone the columns are one below the other. The days on which the library is always closed do not
appear, unless a visit has remained there: in that case the day says “Closed day: the visit does not take place.” A day
with no visits says “No visits.”

Each visit has the time (start, and end if there is one), the class and, if the class does not come every week, the
frequency, for example “every 2 weeks”, and the date from which it begins (“from `<day>`”) until the first visit has
passed. A class can appear several times.

Under the title the panel recalls how the loans fall due: when the loans fall due at the visit it says “The loans of the
pupils of these classes are due at the class's next visit.”, or “The loans of the pupils of these classes are due at the
`<second, third or fourth>` visit of the class after the loan.”

With no visits on the timetable the panel says “No visits on the timetable”. The administrator reads “Add the visits of
the classes with "Add visit".”, the others “The visit timetable is written by the administrator.”

The administrator presses a visit to open the [Weekly visit](#weekly-visit) window and correct or delete it.

The same timetable can be read in the [Calendar](calendar.md#visit-timetable), which shows it to every account.

## Cancelled or moved visits

The **Cancelled or moved visits** panel lists the visits that do not take place on their day, from today onwards, in
order of date. It appears only when there is at least one. Each row has the class and one of these texts:

- “`<day>`: visit cancelled”;
- “`<day>`: visit moved to `<day>`”;
- “`<day>`: visit moved to `<day>`, at `<time>`”.

If there is one, the reason follows after the text. The administrator has on each row a button with an arrow pointing
backwards: it opens the confirmation “Put back the visit of `<class>` on `<day>` on its day?”, and **Put back** returns
it to its day and writes “Visit back on its day”.

The closing days of the calendar do not appear here: a visit on a closing day does not take place and does not need to
be cancelled.

## Visit register

The **Visit register** panel lists the visits made, the most recent first (the last 200), one row for each class and
day. The columns are:

- **Day**;
- **Class**: the name the class had on that day, even if the class has changed since;
- **Opened at**: the time at which the desk opened the visit;
- **Closed at**: the time at which the visit was closed, or **Under way** while it lasts;
- **Loans** and **Returns**: the loans and the returns of the pupils of the class on that day. The numbers are written
  when the visit is closed.

A visit enters the register when it is opened at the circulation desk; the empty register says “No visits in the
register”. The visit is closed with **Close visit** at the desk, or by itself on the next day. Reopening a closed visit
on the same day does not add a row: it removes the closing.

## Weekly visit

The window is titled **New weekly visit** for a new visit and **Edit weekly visit** for an existing one. It has these
fields:

- **Class**: the class, chosen in **Choose the class**;
- **Day of the week**: the weekly closing days carry “(weekly closure)”; choosing one shows the warning “The library is
  closed on this day every week: the visit does not take place while the day stays closed.”;
- **Start time**;
- **End time**: optional;
- **Frequency**: **Every week**, or every 2, 3 or 4 weeks;
- **First week**: a day of the week of the first visit. With a frequency of every 2, 3 or 4 weeks it is required; for
  the visits of every week it is optional.

The buttons are **Cancel** and **Save**; for an existing visit there is also **Delete**, which asks for confirmation
with “Delete the visit of `<class>` on `<day>` at `<time>`?” and the explanation “Its cancelled or moved visits are
removed with it.” After the operation “Visit added”, “Visit saved” or “Visit deleted” appears.

If something is wrong, the window says so under the field:

- “The class already has a visit on this day at this time.”
- “The end time must come after the start time.”
- “A visit every 2, 3 or 4 weeks needs its first week.”
- “The class no longer exists or has been archived.”

## Cancel or move a visit

The **Cancel or move a visit** window has these fields:

- **Class**: among the classes that have a weekly visit;
- **Day of the visit**: the next visit days of the class, with “(closed)” and “(already cancelled or moved)” where
  needed; with no visits “No visits to come for this class.” appears. Choosing a day already cancelled or moved shows
  “This visit is already cancelled or moved: saving replaces the previous choice.”;
- **What to do**: **Cancel the visit** or **Move it to another day**;
- **New day** and **New time**, for moving only. The new time is optional: left empty, the visit keeps its usual time;
- **Reason**: optional, at most 120 characters.

Under the fields the warning “Cancelled and moved visits are visible to every account: do not enter pupils' personal
data.” appears. After saving “Visit cancelled” or “Visit moved” appears.

If something is wrong, the window says so under the field:

- “The class has no visit on this day.”
- “The new day must differ from the day of the visit.”
- “The library is closed on this day.”
- “The class already has a visit on this day.”

## Align due dates

The **Align due dates** window brings the loans already running of a class to its visits, after a change of timetable.
It explains: “Every loan of the class that is not late yet moves to the class's visit nearest to its due date, never
before today.” Once the class is chosen in **Class**, it says how many loans change due date (“`<n>` loans change their
due date.”) or “No due dates to change for this class.” **Align** carries out the change and writes “`<n>` due dates
changed”. If the class has no visits or the loans do not fall due at the visits, the window says “The due dates cannot
be aligned: loans are not due at the visits, or the class has no visits on the timetable.”

## Related pages

- [Follow the visit of a class](../guides/class-visit.md)
- [Organise the visits of the classes](../../admin/guides/class-visits.md)
- [Calendar](calendar.md)
- [Overdue notices](overdues.md)
- [Loans](checkout.md)
