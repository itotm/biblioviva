# Organise the visits of the classes

This guide explains how to use BiblioViva in schools where the pupils do not come to the library on their own, but one
class at a time with the teacher, on fixed days: how to switch the visits on, write the weekly timetable, cancel or move
a single visit and make the loans fall due at the next visit. It is for whoever administers BiblioViva. The visits are
off by default: until they are switched on, BiblioViva works as always and nothing of this feature can be seen.

- Time: about 15 minutes to switch the visits on and write the timetable.
- Account: `admin`. The other accounts that have the loans permission read the timetable but do not write it.
- Requirements: the timetable of the year's visits, with the class, the day and the time of each; the classes must
  already exist (see [Set up the classes](set-up-classes.md)).

## Procedure

### Switch on the visits

1. Log in to BiblioViva as `admin`.
1. Open **Administration**.
1. Open **Configuration**.
1. In the **Settings** list open **Loans**.
1. In the **Class visits** group tick the **Class visits** box.
1. Press **Save**, at the top right. The message “Settings saved” appears.
1. Open **Loans**. Among the tabs of the desk the **Visits** tab appears.

To switch the visits off again, untick the same box and press **Save**: the **Visits** tab and everything that
concerns the visits disappear. The timetable that was written stays in the data.

### Write the weekly timetable

The timetable has one row for each weekly visit: a class can have more than one.

1. Open **Loans**, then **Visits**.
1. Press **Add visit**. The **New weekly visit** window opens.
1. Choose the class in **Class**.
1. Choose the day in **Day of the week**. The days on which the library is always closed carry “(weekly closure)”: the
   visit does not take place while the day stays closed.
1. Type the time at which the class arrives in **Start time**.
1. Type the time at which the visit ends in **End time**. The field is optional.
1. Choose in **Frequency** whether the class comes **Every week** or every 2, 3 or 4 weeks.
1. If the class comes every 2, 3 or 4 weeks, choose in **First week** a day of the week of the first visit: from then
   on the class comes with the chosen frequency. For the visits of every week the field is optional and gives the day
   from which the visit begins.
1. Press **Save**. The message “Visit added” appears.
1. Repeat steps 2 to 9 for each visit of the timetable.

<!-- figure: circulation/visit-slot | The window of the weekly visit of a class -->

The timetable appears in **Visit timetable**, with a column for each day. To correct a visit press its row in the
timetable: the **Edit weekly visit** window opens, with the same fields. To remove it press **Delete** and confirm: the
cancelled or moved visits of the visit are removed with it. After saving the message “Visit saved” or “Visit deleted”
appears.

### Cancel or move a visit

A single visit is cancelled, or moved to another day and another time, without touching the weekly timetable. A closing
day of the calendar needs nothing: the visit on that day does not take place, and it can be moved like any other.

1. Open **Loans**, then **Visits**.
1. Press **Cancel or move a visit**. The button appears when the timetable has at least one visit.
1. Choose the class in **Class**.
1. Choose in **Day of the visit** the day of the visit to cancel or move. The list offers the next visit days of the
   class; closing days are marked “(closed)” and those already cancelled or moved “(already cancelled or moved)”.
1. In **What to do** choose **Cancel the visit** or **Move it to another day**.
1. To move the visit, choose in **New day** the day on which the class will come, from today onwards.
1. To move the visit to another time, type the time in **New time**. Left empty, the field leaves the visit at its
   usual time.
1. Type the cause in **Reason**, for example “Class trip”. The field is optional.
1. Press **Save**. The message “Visit cancelled” or “Visit moved” appears.

> [!IMPORTANT]
> The cancelled or moved visits are visible to every account: do not enter pupils' personal data in the reason.

The cancelled or moved visits appear in **Cancelled or moved visits**, under the timetable, and in the
[Calendar](../../manual/screens/calendar.md), under their month. To put a visit back on its day press the button with
the arrow pointing backwards on its row (its name is “Put back the visit of `<class>` on `<day>`”), then **Put back**:
the message “Visit back on its day” appears.

### Make the loans fall due at the visit

By default the due date of a loan follows the loan rules, also for the pupils of a class that has a timetable. With
this setting the loan of a pupil falls due instead on the day of a visit of the pupil's class, and the book is brought
back when the class returns.

1. Open **Administration**, then **Configuration**, then **Loans**.
1. In the **Class visits** group choose **At the class's visit** in **Due date of the loans of classes with visits**.
   With **By the loan rules** the due date stays the one of the rules.
1. Type in **Visits a loan lasts** how many visits a loan lasts, from 1 to 4: 1 means that the book is brought back at
   the next visit, 2 at the one after, and so on.
1. Press **Save**.

With the due date at the visit:

- a loan or a renewal of a pupil falls due on the day of the visit of the pupil's class that comes after the day of the
  loan (the second, the third or the fourth, according to the setting); a loan made on a visit day therefore falls due
  at the following visit, never at the same one;
- the cancelled visits and the closing days do not count; a moved visit counts on its new day;
- the teachers and the pupils of a class without a timetable keep the loan rules;
- the **Latest due date** of the loan rules still applies: no loan falls due after that day.

Under the **Visit timetable** title the **Visits** page recalls the rule in use.

### Align the due dates after a change of timetable

The loans already running keep their due date when the timetable changes. To bring them to the new visits, work one
class at a time.

1. Open **Loans**, then **Visits**.
1. Press **Align due dates**. The button appears only with the due date at the visit and when the timetable has at
   least one visit.
1. Choose the class in **Class**. The window says how many loans change due date before anything is written.
1. Press **Align**. The message “Due dates changed” appears, with the number.

Every loan of the class that is not late yet moves to the visit of the class nearest to its due date, never before
today. The loans that are already late do not change.

### The overdue notices of the classes with visits

When the visits are on, the late loan of a pupil whose class has a timetable enters **Overdue notices** from the first
visit of the class after the due date, that is when the class has skipped a visit, instead of after the **Days late
before a notice**. With 0 in that field all the late loans appear at once. See
[Print the overdue notices](../../manual/guides/overdue-reminders.md).

### At the end of the year

The class upgrade empties the timetable of the visits, because the timetable holds for one school year only: the
summary of the procedure says so before running it and, when the procedure is over, says how many weekly visits were
removed. After the upgrade write the timetable again for the new year, as in “Write the weekly timetable”. The register
of the visits made is not emptied. See [Upgrade the classes](class-upgrade.md).

## Result

- The **Visits** tab of the circulation desk shows today's visits, the weekly timetable, the cancelled or moved visits
  and the register of the visits made. See [Visits](../../manual/screens/visits.md).
- The desk can follow the visit of a class: see [Follow the visit of a class](../../manual/guides/class-visit.md).
- With the due date at the visit, every new loan of the pupils of a class with a timetable falls due at a visit of the
  class.
- The settings stay in the configuration and can be brought back from the [configuration
  history](undo-a-configuration-change.md).

## Possible problems

### The Visits tab does not appear

The visits are off. Switch them on with the **Class visits** box of the **Class visits** group, in **Administration**
→ **Configuration** → **Loans**.

### Add visit does not appear

The button belongs to the `admin` account: the other accounts read the timetable but do not write it.

### Cancel or move a visit does not appear

The button appears when the timetable has at least one visit: write a weekly visit first.

### Align due dates does not appear

The button appears only when the due date of the loans is **At the class's visit** and the timetable has at least one
visit.

### The class already has a visit at that time

The message “The class already has a visit on this day at this time.” appears: the class already has a visit with the
same day and the same start time. Open the existing visit to correct it, or choose another time.

### The end time is before the start

The message “The end time must come after the start time.” appears: correct **End time**, or leave it empty.

### The first week is required

The message “A visit every 2, 3 or 4 weeks needs its first week.” appears: choose in **First week** a day of the week of
the first visit.

### The visit does not take place on a closing day

Choosing a weekly closing day shows “The library is closed on this day every week: the visit does not take place while
the day stays closed.” The visit is saved all the same, but it does not take place while the day stays closed: choose
an open day, or change the closing days (see [Set the school calendar](set-the-calendar.md)).

### A visit cannot be moved to a day

One of these messages appears under **New day**:

- “The new day must differ from the day of the visit.”: choose another day;
- “The library is closed on this day.”: choose an open day;
- “The class already has a visit on this day.”: choose a day on which the class does not come.

### No visits to come for this class

Under **Day of the visit** the message “No visits to come for this class.” appears: the class has no visits in the
coming days. Choose another class or correct the timetable.

### The due dates cannot be aligned

The message “The due dates cannot be aligned: loans are not due at the visits, or the class has no visits on the
timetable.” appears: set **At the class's visit** in **Due date of the loans of classes with visits**, or write a visit
for the class.

### No due dates to change

The **Align due dates** window says “No due dates to change for this class.”: the loans of the class are already at the
visits, or all of them are late.

### The class cannot be found

The message “The class no longer exists or has been archived.” appears: choose a class in use. An archived class has no
visits.

## Related pages

- [Visits](../../manual/screens/visits.md)
- [Follow the visit of a class](../../manual/guides/class-visit.md)
- [Set the loan rules](set-loan-rules.md)
- [Set the school calendar](set-the-calendar.md)
- [Upgrade the classes](class-upgrade.md)
- [Configuration](../screens/configuration.md)
