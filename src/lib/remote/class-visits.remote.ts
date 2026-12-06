// SPDX-License-Identifier: GPL-3.0-or-later
// The visits of the classes to the library (step 9.70, Q170–Q176), only while
// `circulation.classVisits.enabled` is on (404 otherwise). Every account reads the timetable and
// the visits of today; only `admin` writes the timetable, cancels or moves a visit and brings the
// due dates of a class into line with its visits (Q171); the accounts with `loans` open and close
// a visit at the desk, see the pupils of the class and read the register of the visits made.
import { command, query } from "$app/server";
import * as v from "valibot";
import { requireUser } from "#lib/server/auth/guard.js";
import { can } from "#lib/server/auth/rbac.js";
import { getConfig } from "#lib/server/config/index.js";
import { getDb } from "#lib/server/db/index.js";
import { requireClassVisits } from "#lib/server/features.js";
import { orNotFound, refusedWithCode, refusing } from "#lib/server/http/errors.js";
import { libraryToday } from "#lib/server/services/calendar.js";
import {
	closeClassVisit,
	deleteVisitSkip,
	deleteVisitSlot,
	dueChangesOf,
	listClassVisits,
	listVisitSkips,
	listVisitSlots,
	openClassVisit,
	recalcDueDates,
	saveVisitSkip,
	saveVisitSlot,
	upcomingVisitDays,
	visitClassChoices,
	VisitError,
	visitRoster,
	visitsOfDay,
} from "#lib/server/services/class-visits.js";
import { visitSkipSchema, visitSlotSchema } from "#lib/shared/class-visits.js";
import { dbId, isoDay } from "#lib/shared/input-schemas.js";

/**
 * The weekly timetable with the exceptions from today on, and what the page needs to draw and edit
 * it: the classes that can have visits, the week of the library, whether loans are due at the
 * visits.
 */
export const getVisitTimetable = query(() => {
	const user = requireUser();
	requireClassVisits();
	const config = getConfig();
	const db = getDb();
	const today = libraryToday(config);
	return {
		today,
		slots: listVisitSlots(db, config),
		skips: listVisitSkips(db, config, { from: today }),
		classes: visitClassChoices(db, config),
		weekStart: config.library.weekStart,
		weeklyClosedDays: config.calendar.weeklyClosedDays,
		/** Loans are due at the visits (`dueAt: "visit"`), every `visitsPerLoan` of them. */
		dueAtVisit: config.circulation.classVisits.dueAt === "visit",
		visitsPerLoan: config.circulation.classVisits.visitsPerLoan,
		canWrite: can(user, "admin"),
	};
});

/** The cancelled and moved visits of a period (the months of the calendar page). */
export const getVisitExceptions = query(v.object({ from: isoDay, to: isoDay }), (range) => {
	requireUser();
	requireClassVisits();
	return listVisitSkips(getDb(), getConfig(), range);
});

/** The visits of today, in the order of the clock, each with its row of the register once opened. */
export const getVisitsToday = query(() => {
	requireUser();
	requireClassVisits();
	const config = getConfig();
	const today = libraryToday(config);
	return { today, visits: visitsOfDay(getDb(), config, today) };
});

/** The classes a visit can be opened for at the desk ("Altra classe"). */
export const getVisitClasses = query(() => {
	requireUser("loans");
	requireClassVisits();
	return visitClassChoices(getDb(), getConfig());
});

/**
 * The next days the weekly visits of a class fall on, the closed ones and the ones that already
 * have an exception marked: the choices of "Annulla o sposta una visita".
 */
export const getClassVisitDays = query(v.object({ classGroupId: dbId }), ({ classGroupId }) => {
	requireUser("admin");
	requireClassVisits();
	const config = getConfig();
	return upcomingVisitDays(getDb(), config, classGroupId, libraryToday(config));
});

function refreshTimetable(classGroupId?: number): void {
	void getVisitTimetable().refresh();
	void getVisitsToday().refresh();
	if (classGroupId !== undefined) {
		void getClassVisitDays({ classGroupId }).refresh();
	}
}

export const saveVisitSlotOf = command(
	v.object({
		/** Absent: a new weekly visit. */
		id: v.optional(dbId),
		...visitSlotSchema.entries,
	}),
	({ id, ...input }) => {
		const user = requireUser("admin");
		requireClassVisits();
		return orNotFound(() =>
			refusing(
				() => {
					const saved = saveVisitSlot(getDb(), id, input, user);
					refreshTimetable();
					return { ok: true as const, id: saved };
				},
				VisitError,
				refusedWithCode,
			),
		);
	},
);

export const removeVisitSlot = command(v.object({ id: dbId }), ({ id }) => {
	const user = requireUser("admin");
	requireClassVisits();
	orNotFound(() => deleteVisitSlot(getDb(), id, user));
	refreshTimetable();
	return { ok: true as const };
});

/** Cancels the visit of a class on a day, or moves it to another day (one exception per day). */
export const saveVisitException = command(visitSkipSchema, (input) => {
	const user = requireUser("admin");
	requireClassVisits();
	return refusing(
		() => {
			const saved = saveVisitSkip(getDb(), getConfig(), input, user);
			refreshTimetable();
			return { ok: true as const, id: saved };
		},
		VisitError,
		refusedWithCode,
	);
});

export const removeVisitException = command(v.object({ id: dbId }), ({ id }) => {
	const user = requireUser("admin");
	requireClassVisits();
	orNotFound(() => deleteVisitSkip(getDb(), id, user));
	refreshTimetable();
	return { ok: true as const };
});

/**
 * How many open loans of a class would move to its visits ("Allinea le scadenze", Q175), before
 * anything is written; refused (`notByVisit`) while loans are not due at the visits or the class
 * has no timetable.
 */
export const getDueChanges = query(v.object({ classGroupId: dbId }), ({ classGroupId }) => {
	requireUser("admin");
	requireClassVisits();
	return refusing(
		() => ({
			ok: true as const,
			count: dueChangesOf(getDb(), getConfig(), classGroupId).length,
		}),
		VisitError,
		refusedWithCode,
	);
});

export const applyDueChanges = command(v.object({ classGroupId: dbId }), ({ classGroupId }) => {
	const user = requireUser("admin");
	requireClassVisits();
	return refusing(
		() => {
			const done = recalcDueDates(getDb(), getConfig(), classGroupId, user);
			void getDueChanges({ classGroupId }).refresh();
			void getVisitRoster({ classGroupId }).refresh();
			return { ok: true as const, ...done };
		},
		VisitError,
		refusedWithCode,
	);
});

/** The pupils of a class as the desk sees them during its visit. */
export const getVisitRoster = query(v.object({ classGroupId: dbId }), ({ classGroupId }) => {
	requireUser("loans");
	requireClassVisits();
	return orNotFound(() => visitRoster(getDb(), getConfig(), classGroupId));
});

/** The desk opens the visit of a class today (the row of the register, made once per day). */
export const openVisit = command(v.object({ classGroupId: dbId }), ({ classGroupId }) => {
	const user = requireUser("loans");
	requireClassVisits();
	const visit = orNotFound(() => openClassVisit(getDb(), getConfig(), classGroupId, user));
	void getVisitsToday().refresh();
	void getVisitRegister().refresh();
	return visit;
});

/** The desk closes a visit: its loans and returns are counted. */
export const closeVisit = command(v.object({ id: dbId }), ({ id }) => {
	requireUser("loans");
	requireClassVisits();
	const visit = orNotFound(() => closeClassVisit(getDb(), getConfig(), id));
	void getVisitsToday().refresh();
	void getVisitRegister().refresh();
	return visit;
});

/** The register of the visits made, the latest first. */
export const getVisitRegister = query(() => {
	requireUser("loans");
	requireClassVisits();
	return listClassVisits(getDb(), { limit: 200 });
});
