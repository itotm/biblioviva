// SPDX-License-Identifier: GPL-3.0-or-later
// The visits of the classes to the library (PLAN.md §3.8, step 9.70, Q170–Q176), for the schools
// where a class comes with its teacher on fixed days: the weekly timetable (`class_visit_slot`)
// and its exceptions (`class_visit_skip`: a visit cancelled or moved), written by the
// administrator; the visits of a day; the timetable that decides a due date when loans are due at
// the visits; the day a late loan of such a class enters the notices; the due dates of a class
// moved to its visits after the timetable changed; the pupils of a class as the desk sees them
// during a visit; the register of the visits made (`class_visit`). Nothing here is used while
// `circulation.classVisits.enabled` is off. Audit rows carry ids and counts, never a text.
import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, or, sql, type SQL } from "drizzle-orm";
import type { AppConfig } from "#lib/server/config/schema.js";
import type { Db, DbOrTx } from "#lib/server/db/client.js";
import {
	biblio,
	classGroup,
	classVisit,
	classVisitSkip,
	classVisitSlot,
	item,
	loan,
	loanEvent,
	patron,
} from "#lib/server/db/schema.js";
import { demoText } from "#lib/server/demo/content.js";
import { NotFoundError, ServiceError } from "#lib/server/errors.js";
import { schoolOf } from "#lib/server/school/structure.js";
import { addDays, isOpenDay } from "#lib/shared/calendar-core.js";
import {
	SKIP_REASON_MAX,
	slotFallsOn,
	visitDaysAfter,
	visitDaysBetween,
	visitsOn,
	visitTimesOn,
	type ClassTimetable,
	type VisitSkip,
	type VisitSkipInput,
	type VisitSlot,
	type VisitSlotInput,
} from "#lib/shared/class-visits.js";
import { collatorFor } from "#lib/shared/collation.js";
import { dayRangeToUtc } from "#lib/shared/dates.js";
import { shortTitle } from "#lib/shared/desk-titles.js";
import { compareGroups, groupLabel, type ClassGroupInfo } from "#lib/shared/school.js";
import { schoolYearFor } from "#lib/shared/school-year.js";
import { audit, type AuditActor } from "./audit.js";
import { calendarRules, libraryToday } from "./calendar.js";
import { groupsById } from "./class-groups.js";

export type VisitProblem =
	| "classUnknown"
	| "endBeforeStart"
	| "firstWeekRequired"
	| "slotTaken"
	| "noVisit"
	| "sameDay"
	| "closedDay"
	| "alreadyVisit"
	| "reasonTooLong"
	| "notByVisit";

export class VisitError extends ServiceError<VisitProblem> {
	constructor(code: VisitProblem) {
		super(code, `class visits: ${code}`);
		this.name = "VisitError";
	}
}

export class VisitNotFoundError extends NotFoundError {
	constructor(
		what: "class visit slot" | "class visit exception" | "class visit" | "class",
		readonly id: number,
	) {
		super(what, `${what} ${String(id)} not found`);
		this.name = "VisitNotFoundError";
	}
}

/** The visits of the classes are switched on (`circulation.classVisits.enabled`). */
export function classVisitsOn(config: AppConfig): boolean {
	return config.circulation.classVisits.enabled;
}

// --- The timetable -------------------------------------------------------------------------------

export interface VisitSlotRow extends VisitSlot {
	id: number;
	classGroupId: number;
	classLabel: string;
}

export interface VisitSkipRow extends VisitSkip {
	id: number;
	classGroupId: number;
	classLabel: string;
	reason: string | null;
}

/** The classes that can have visits: the students groups in use, in the order of the classes. */
function visitingClasses(db: DbOrTx, config: AppConfig): (ClassGroupInfo & { label: string })[] {
	const school = schoolOf(config);
	return [...groupsById(db, school).values()]
		.filter((g) => g.kind === "students" && !g.archived)
		.sort((a, b) => compareGroups(school, a, b))
		.map((g) => ({ ...g, label: groupLabel(school, g) }));
}

/** The classes a weekly visit can be given to (the choices of the form). */
export function visitClassChoices(db: DbOrTx, config: AppConfig): { id: number; label: string }[] {
	return visitingClasses(db, config).map(({ id, label }) => ({ id, label }));
}

/** The weekly visits, in the order of the classes, then of the week and of the clock. */
export function listVisitSlots(db: DbOrTx, config: AppConfig): VisitSlotRow[] {
	const classes = visitingClasses(db, config);
	const order = new Map(classes.map((g, i) => [g.id, { position: i, label: g.label }]));
	return db
		.select()
		.from(classVisitSlot)
		.all()
		.flatMap((s) => {
			const group = order.get(s.classGroupId);
			return group ? [{ row: s, ...group }] : [];
		})
		.sort(
			(a, b) =>
				a.position - b.position ||
				a.row.weekday - b.row.weekday ||
				a.row.startsAt.localeCompare(b.row.startsAt),
		)
		.map(({ row, label }) => ({
			id: row.id,
			classGroupId: row.classGroupId,
			classLabel: label,
			weekday: row.weekday,
			startsAt: row.startsAt,
			endsAt: row.endsAt,
			everyWeeks: row.everyWeeks,
			startsOn: row.startsOn,
		}));
}

/**
 * The cancelled and moved visits whose day, or new day, is between `from` and `to` (either may be
 * left out), in date order.
 */
export function listVisitSkips(
	db: DbOrTx,
	config: AppConfig,
	range: { from?: string; to?: string } = {},
): VisitSkipRow[] {
	const labels = new Map(visitingClasses(db, config).map((g) => [g.id, g.label]));
	const inRange = (
		column: typeof classVisitSkip.skippedOn | typeof classVisitSkip.movedTo,
	): SQL | undefined =>
		and(
			range.from === undefined ? undefined : gte(column, range.from),
			range.to === undefined ? undefined : lte(column, range.to),
		);
	const where =
		range.from === undefined && range.to === undefined
			? undefined
			: or(inRange(classVisitSkip.skippedOn), inRange(classVisitSkip.movedTo));
	return db
		.select()
		.from(classVisitSkip)
		.where(where)
		.orderBy(asc(classVisitSkip.skippedOn), asc(classVisitSkip.id))
		.all()
		.flatMap((s) => {
			const classLabel = labels.get(s.classGroupId);
			return classLabel === undefined
				? []
				: [
						{
							id: s.id,
							classGroupId: s.classGroupId,
							classLabel,
							skippedOn: s.skippedOn,
							movedTo: s.movedTo,
							movedStartsAt: s.movedStartsAt,
							reason: s.reason,
						},
					];
		});
}

/** The timetable of every class that has one. */
export function classTimetables(db: DbOrTx): Map<number, ClassTimetable> {
	const out = new Map<number, { slots: VisitSlot[]; skips: VisitSkip[] }>();
	for (const s of db.select().from(classVisitSlot).all()) {
		const tt = out.get(s.classGroupId) ?? { slots: [], skips: [] };
		tt.slots.push({
			weekday: s.weekday,
			startsAt: s.startsAt,
			endsAt: s.endsAt,
			everyWeeks: s.everyWeeks,
			startsOn: s.startsOn,
		});
		out.set(s.classGroupId, tt);
	}
	for (const s of db.select().from(classVisitSkip).all()) {
		out.get(s.classGroupId)?.skips.push({
			skippedOn: s.skippedOn,
			movedTo: s.movedTo,
			movedStartsAt: s.movedStartsAt,
		});
	}
	return out;
}

/** The timetable of a class, or null when it has no weekly visit. */
export function classTimetable(db: DbOrTx, classGroupId: number): ClassTimetable | null {
	const slots = db
		.select()
		.from(classVisitSlot)
		.where(eq(classVisitSlot.classGroupId, classGroupId))
		.all();
	if (slots.length === 0) {
		return null;
	}
	return {
		slots: slots.map((s) => ({
			weekday: s.weekday,
			startsAt: s.startsAt,
			endsAt: s.endsAt,
			everyWeeks: s.everyWeeks,
			startsOn: s.startsOn,
		})),
		skips: db
			.select({
				skippedOn: classVisitSkip.skippedOn,
				movedTo: classVisitSkip.movedTo,
				movedStartsAt: classVisitSkip.movedStartsAt,
			})
			.from(classVisitSkip)
			.where(eq(classVisitSkip.classGroupId, classGroupId))
			.all(),
	};
}

/** A day a weekly visit of a class falls on. */
export interface UpcomingVisitDay {
	day: string;
	/** The library is closed: the visit does not take place, and can be moved to another day. */
	closed: boolean;
	/** The visit of the day is already cancelled or moved. */
	exception: boolean;
}

/**
 * The next days the weekly visits of a class fall on by their own rhythm, from `from` on: the
 * choices of "Annulla o sposta una visita". The closed days are among them (a visit lost to a
 * holiday can be moved to another day), and so are the days that already have an exception.
 */
export function upcomingVisitDays(
	db: DbOrTx,
	config: AppConfig,
	classGroupId: number,
	from: string,
	count = 16,
): UpcomingVisitDay[] {
	const tt = classTimetable(db, classGroupId);
	const days: UpcomingVisitDay[] = [];
	if (tt === null) {
		return days;
	}
	const cal = calendarRules(config);
	let day = from;
	for (let i = 0; i < 400 && days.length < count; i++, day = addDays(day, 1)) {
		const on = day;
		if (tt.slots.some((s) => slotFallsOn(s, on))) {
			days.push({
				day,
				closed: !isOpenDay(day, cal),
				exception: tt.skips.some((s) => s.skippedOn === on),
			});
		}
	}
	return days;
}

/**
 * The timetable that decides the due dates of the patrons of a class: only while the visits are on,
 * loans are due at the visits (`dueAt: "visit"`) and the class has a timetable; otherwise null,
 * and the due date follows the loan rule as in every other library.
 */
export function dueTimetable(
	db: DbOrTx,
	config: AppConfig,
	classGroupId: number | null,
): ClassTimetable | null {
	const visits = config.circulation.classVisits;
	if (!visits.enabled || visits.dueAt !== "visit" || classGroupId === null) {
		return null;
	}
	return classTimetable(db, classGroupId);
}

/**
 * For the overdue notices (Q174): the day from which a late loan of a class with visits enters
 * them — the class's first visit after the due date, instead of `overdueNotice.minDays` — by
 * class and due date; null for a class without a timetable (or with no visit left within a year).
 * Undefined while the visits are off.
 */
export function visitNoticeDays(
	db: DbOrTx,
	config: AppConfig,
): ((groupId: number | null, dueDate: string) => string | null) | undefined {
	if (!classVisitsOn(config)) {
		return undefined;
	}
	const timetables = classTimetables(db);
	const cal = calendarRules(config);
	const known = new Map<string, string | null>();
	return (groupId, dueDate) => {
		const tt = groupId === null ? undefined : timetables.get(groupId);
		if (!tt) {
			return null;
		}
		const key = `${String(groupId)}:${dueDate}`;
		let day = known.get(key);
		if (day === undefined) {
			day = visitDaysAfter(tt, cal, dueDate, 1)[0] ?? null;
			known.set(key, day);
		}
		return day;
	};
}

// --- Writing the timetable (administrator) -------------------------------------------------------

function visitingClass(db: DbOrTx, classGroupId: number): void {
	const group = db
		.select({ kind: classGroup.kind, archivedAt: classGroup.archivedAt })
		.from(classGroup)
		.where(eq(classGroup.id, classGroupId))
		.get();
	if (group?.kind !== "students" || group.archivedAt !== null) {
		throw new VisitError("classUnknown");
	}
}

/** The exceptions of a class that no weekly visit matches any more go with the visit. */
function dropOrphanSkips(tx: DbOrTx, classGroupId: number): void {
	const tt = classTimetable(tx, classGroupId);
	const orphans = tx
		.select({ id: classVisitSkip.id, skippedOn: classVisitSkip.skippedOn })
		.from(classVisitSkip)
		.where(eq(classVisitSkip.classGroupId, classGroupId))
		.all()
		.filter((s) => !tt?.slots.some((slot) => slotFallsOn(slot, s.skippedOn)))
		.map((s) => s.id);
	if (orphans.length > 0) {
		tx.delete(classVisitSkip).where(inArray(classVisitSkip.id, orphans)).run();
	}
}

/** Adds a weekly visit (`id` left out) or changes one; returns its id. */
export function saveVisitSlot(
	db: Db,
	id: number | undefined,
	input: VisitSlotInput,
	actor: AuditActor,
	now = new Date(),
): number {
	const endsAt = input.endsAt === "" ? null : input.endsAt;
	const startsOn = input.startsOn === "" ? null : input.startsOn;
	if (endsAt !== null && endsAt <= input.startsAt) {
		throw new VisitError("endBeforeStart");
	}
	if (input.everyWeeks > 1 && startsOn === null) {
		throw new VisitError("firstWeekRequired");
	}
	return db.transaction((tx) => {
		visitingClass(tx, input.classGroupId);
		const stored =
			id === undefined
				? undefined
				: tx.select().from(classVisitSlot).where(eq(classVisitSlot.id, id)).get();
		if (id !== undefined && !stored) {
			throw new VisitNotFoundError("class visit slot", id);
		}
		const taken = tx
			.select({ id: classVisitSlot.id })
			.from(classVisitSlot)
			.where(
				and(
					eq(classVisitSlot.classGroupId, input.classGroupId),
					eq(classVisitSlot.weekday, input.weekday),
					eq(classVisitSlot.startsAt, input.startsAt),
				),
			)
			.get();
		if (taken && taken.id !== id) {
			throw new VisitError("slotTaken");
		}
		const stamp = now.toISOString();
		const values = {
			classGroupId: input.classGroupId,
			weekday: input.weekday,
			startsAt: input.startsAt,
			endsAt,
			everyWeeks: input.everyWeeks,
			startsOn,
			updatedAt: stamp,
		};
		let slotId: number;
		if (stored) {
			tx.update(classVisitSlot).set(values).where(eq(classVisitSlot.id, stored.id)).run();
			slotId = stored.id;
			if (stored.classGroupId !== input.classGroupId) {
				dropOrphanSkips(tx, stored.classGroupId);
			}
		} else {
			slotId = tx
				.insert(classVisitSlot)
				.values({ ...values, createdAt: stamp })
				.returning({ id: classVisitSlot.id })
				.get().id;
		}
		dropOrphanSkips(tx, input.classGroupId);
		audit(
			tx,
			actor,
			stored ? "visit_slot.update" : "visit_slot.create",
			"class_visit_slot",
			slotId,
			{ classGroupId: input.classGroupId },
			now,
		);
		return slotId;
	});
}

export function deleteVisitSlot(db: Db, id: number, actor: AuditActor, now = new Date()): void {
	db.transaction((tx) => {
		const removed = tx
			.delete(classVisitSlot)
			.where(eq(classVisitSlot.id, id))
			.returning({ classGroupId: classVisitSlot.classGroupId })
			.get();
		if (!removed) {
			throw new VisitNotFoundError("class visit slot", id);
		}
		dropOrphanSkips(tx, removed.classGroupId);
		audit(
			tx,
			actor,
			"visit_slot.delete",
			"class_visit_slot",
			id,
			{ classGroupId: removed.classGroupId },
			now,
		);
	});
}

/**
 * Cancels the visit of a class on a day, or moves it to another day (and time): one exception per
 * class and day, written again when it already exists. The day must be one of the class's weekly
 * visits (a closed day too: a visit lost to a holiday can be made up for on another day); the new
 * day must be open and not already a visit of the class.
 */
export function saveVisitSkip(
	db: Db,
	config: AppConfig,
	input: VisitSkipInput,
	actor: AuditActor,
	now = new Date(),
): number {
	const movedTo = input.movedTo === "" ? null : input.movedTo;
	const movedStartsAt =
		movedTo === null || input.movedStartsAt === "" ? null : input.movedStartsAt;
	const typed = input.reason.trim();
	if (typed.length > SKIP_REASON_MAX) {
		throw new VisitError("reasonTooLong");
	}
	if (movedTo === input.skippedOn) {
		throw new VisitError("sameDay");
	}
	const cal = calendarRules(config);
	return db.transaction((tx) => {
		visitingClass(tx, input.classGroupId);
		const tt = classTimetable(tx, input.classGroupId);
		if (!tt?.slots.some((slot) => slotFallsOn(slot, input.skippedOn))) {
			throw new VisitError("noVisit");
		}
		const stored = tx
			.select()
			.from(classVisitSkip)
			.where(
				and(
					eq(classVisitSkip.classGroupId, input.classGroupId),
					eq(classVisitSkip.skippedOn, input.skippedOn),
				),
			)
			.get();
		if (movedTo !== null) {
			if (!isOpenDay(movedTo, cal)) {
				throw new VisitError("closedDay");
			}
			// the class's visits without this exception: the new day must be free
			const others = {
				...tt,
				skips: tt.skips.filter((s) => s.skippedOn !== input.skippedOn),
			};
			if (visitsOn(others, cal, movedTo)) {
				throw new VisitError("alreadyVisit");
			}
		}
		// the public demo stores its example text (Q121)
		const reason = demoText("comment", typed, stored?.reason, now);
		const stamp = now.toISOString();
		const values = {
			movedTo,
			movedStartsAt,
			reason: reason === "" ? null : reason,
			updatedAt: stamp,
		};
		let skipId: number;
		if (stored) {
			tx.update(classVisitSkip).set(values).where(eq(classVisitSkip.id, stored.id)).run();
			skipId = stored.id;
		} else {
			skipId = tx
				.insert(classVisitSkip)
				.values({
					...values,
					classGroupId: input.classGroupId,
					skippedOn: input.skippedOn,
					createdBy: actor.id,
					createdAt: stamp,
				})
				.returning({ id: classVisitSkip.id })
				.get().id;
		}
		audit(
			tx,
			actor,
			"visit_skip.save",
			"class_visit_skip",
			skipId,
			{ classGroupId: input.classGroupId, moved: movedTo !== null },
			now,
		);
		return skipId;
	});
}

/** The visit takes place on its day again. */
export function deleteVisitSkip(db: Db, id: number, actor: AuditActor, now = new Date()): void {
	db.transaction((tx) => {
		const removed = tx
			.delete(classVisitSkip)
			.where(eq(classVisitSkip.id, id))
			.returning({ classGroupId: classVisitSkip.classGroupId })
			.get();
		if (!removed) {
			throw new VisitNotFoundError("class visit exception", id);
		}
		audit(
			tx,
			actor,
			"visit_skip.delete",
			"class_visit_skip",
			id,
			{ classGroupId: removed.classGroupId },
			now,
		);
	});
}

/**
 * The class upgrade empties the timetable (Q172): the visits of the new school year are written
 * again. Returns how many weekly visits went; the register of the visits made stays.
 */
export function clearVisitTimetable(tx: DbOrTx): number {
	tx.delete(classVisitSkip).run();
	return tx.delete(classVisitSlot).returning({ id: classVisitSlot.id }).all().length;
}

// --- Due dates after a change of the timetable ---------------------------------------------------

export interface DueChange {
	loanId: number;
	from: string;
	to: string;
}

/**
 * Where the due dates of a class go when they are brought into line with its visits (Q175): every
 * open loan of its pupils that is not late moves to the visit of the class nearest to its due date,
 * today at the earliest (of two visits equally near, the later), never past the hard due date. A
 * loan already late keeps its date. Only while loans are due at the visits and the class has a
 * timetable (`notByVisit` otherwise).
 */
export function dueChangesOf(
	db: DbOrTx,
	config: AppConfig,
	classGroupId: number,
	now = new Date(),
): DueChange[] {
	const tt = dueTimetable(db, config, classGroupId);
	if (!tt) {
		throw new VisitError("notByVisit");
	}
	const today = libraryToday(config, now);
	const cal = calendarRules(config);
	const hard = config.circulation.hardDueDate;
	const open = db
		.select({ loanId: loan.id, dueDate: loan.dueDate })
		.from(loan)
		.innerJoin(patron, eq(patron.id, loan.patronId))
		.where(
			and(
				eq(patron.classGroupId, classGroupId),
				isNull(loan.returnedAt),
				gte(loan.dueDate, today),
			),
		)
		.orderBy(asc(loan.id))
		.all();
	const nearest = new Map<string, string | null>();
	const changes: DueChange[] = [];
	for (const l of open) {
		let to = nearest.get(l.dueDate);
		if (to === undefined) {
			const before = visitDaysBetween(tt, cal, today, l.dueDate).at(-1) ?? null;
			const after =
				before === l.dueDate ? before : (visitDaysAfter(tt, cal, l.dueDate, 1)[0] ?? null);
			to = pickNearest(l.dueDate, before, after);
			if (to !== null && hard !== null && hard < to) {
				to = hard;
			}
			nearest.set(l.dueDate, to);
		}
		if (to !== null && to !== l.dueDate) {
			changes.push({ loanId: l.loanId, from: l.dueDate, to });
		}
	}
	return changes;
}

const dayNumber = (iso: string): number => Date.parse(`${iso}T12:00:00Z`) / 86_400_000;

function pickNearest(due: string, before: string | null, after: string | null): string | null {
	if (before === null || after === null) {
		return after ?? before;
	}
	return dayNumber(due) - dayNumber(before) < dayNumber(after) - dayNumber(due) ? before : after;
}

/** Moves the due dates of a class to its visits (`dueChangesOf`), one `due_change` event per loan. */
export function recalcDueDates(
	db: Db,
	config: AppConfig,
	classGroupId: number,
	actor: AuditActor,
	now = new Date(),
): { changed: number } {
	return db.transaction((tx) => {
		const changes = dueChangesOf(tx, config, classGroupId, now);
		const stamp = now.toISOString();
		for (const c of changes) {
			tx.update(loan)
				.set({ dueDate: c.to, updatedAt: stamp })
				.where(eq(loan.id, c.loanId))
				.run();
			tx.insert(loanEvent)
				.values({
					loanId: c.loanId,
					type: "due_change",
					at: stamp,
					byUserId: actor.id,
					details: { from: c.from, to: c.to },
				})
				.run();
		}
		audit(
			tx,
			actor,
			"visits.recalc",
			"class_group",
			classGroupId,
			{ changed: changes.length },
			now,
		);
		return { changed: changes.length };
	});
}

// --- The visits of a day and the register --------------------------------------------------------

export interface ClassVisitRow {
	id: number;
	classGroupId: number;
	/** The label of the class on the day of the visit. */
	classLabel: string;
	visitedOn: string;
	openedAt: string;
	/** Null while the visit is going on. */
	closedAt: string | null;
	loans: number;
	returns: number;
}

const visitColumns = {
	id: classVisit.id,
	classGroupId: classVisit.classGroupId,
	classLabel: classVisit.classLabel,
	visitedOn: classVisit.visitedOn,
	openedAt: classVisit.openedAt,
	closedAt: classVisit.closedAt,
	loans: classVisit.loans,
	returns: classVisit.returns,
};

export interface DayVisit {
	classGroupId: number;
	classLabel: string;
	/** Null for a visit opened at the desk outside the timetable. */
	startsAt: string | null;
	endsAt: string | null;
	moved: boolean;
	/** The visit as the register has it, once the desk has opened it. */
	visit: ClassVisitRow | null;
}

/**
 * The visits of a day in the order of the clock: those of the timetable (none on a closed day),
 * each with its row of the register once opened, then the ones opened outside the timetable.
 */
export function visitsOfDay(db: DbOrTx, config: AppConfig, iso: string): DayVisit[] {
	const cal = calendarRules(config);
	const timetables = classTimetables(db);
	const opened = new Map(
		db
			.select(visitColumns)
			.from(classVisit)
			.where(eq(classVisit.visitedOn, iso))
			.orderBy(asc(classVisit.openedAt))
			.all()
			.map((r) => [r.classGroupId, r]),
	);
	const planned: DayVisit[] = [];
	const seen = new Set<number>();
	for (const g of visitingClasses(db, config)) {
		const tt = timetables.get(g.id);
		for (const time of tt ? visitTimesOn(tt, cal, iso) : []) {
			seen.add(g.id);
			planned.push({
				classGroupId: g.id,
				classLabel: g.label,
				...time,
				visit: opened.get(g.id) ?? null,
			});
		}
	}
	// the sort is stable: classes at the same time stay in the order of the classes
	planned.sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""));
	const unplanned: DayVisit[] = [...opened.values()]
		.filter((r) => !seen.has(r.classGroupId))
		.map((r) => ({
			classGroupId: r.classGroupId,
			classLabel: r.classLabel,
			startsAt: null,
			endsAt: null,
			moved: false,
			visit: r,
		}));
	return [...planned, ...unplanned];
}

/** The loans made to the pupils of a class on a day and the books they brought back. */
function countsOfVisit(
	db: DbOrTx,
	config: AppConfig,
	classGroupId: number,
	day: string,
): { loans: number; returns: number } {
	const { fromIso = "", toIso = "" } = dayRangeToUtc(day, day, config.library.timezone);
	const loans =
		db
			.select({ n: sql<number>`count(*)` })
			.from(loan)
			.where(
				and(
					eq(loan.groupIdSnapshot, classGroupId),
					gte(loan.issuedAt, fromIso),
					lte(loan.issuedAt, toIso),
				),
			)
			.get()?.n ?? 0;
	const returns =
		db
			.select({ n: sql<number>`count(*)` })
			.from(loan)
			.innerJoin(patron, eq(patron.id, loan.patronId))
			.where(
				and(
					eq(patron.classGroupId, classGroupId),
					gte(loan.returnedAt, fromIso),
					lte(loan.returnedAt, toIso),
				),
			)
			.get()?.n ?? 0;
	return { loans, returns };
}

function visitRow(db: DbOrTx, id: number): ClassVisitRow {
	const row = db.select(visitColumns).from(classVisit).where(eq(classVisit.id, id)).get();
	if (!row) {
		throw new VisitNotFoundError("class visit", id);
	}
	return row;
}

/**
 * The desk opens the visit of a class today: one row of the register per class and day, made at
 * the first opening and opened again (its closing taken back) at the next ones.
 */
export function openClassVisit(
	db: Db,
	config: AppConfig,
	classGroupId: number,
	actor: AuditActor,
	now = new Date(),
): ClassVisitRow {
	const today = libraryToday(config, now);
	const group = visitingClasses(db, config).find((g) => g.id === classGroupId);
	if (!group) {
		throw new VisitNotFoundError("class", classGroupId);
	}
	const stamp = now.toISOString();
	return db.transaction((tx) => {
		const stored = tx
			.select({ id: classVisit.id })
			.from(classVisit)
			.where(and(eq(classVisit.classGroupId, classGroupId), eq(classVisit.visitedOn, today)))
			.get();
		if (stored) {
			tx.update(classVisit)
				.set({ closedAt: null, updatedAt: stamp })
				.where(eq(classVisit.id, stored.id))
				.run();
			return visitRow(tx, stored.id);
		}
		const created = tx
			.insert(classVisit)
			.values({
				classGroupId,
				visitedOn: today,
				classLabel: group.label,
				schoolYear: schoolYearFor(today, config.library.schoolYearStart),
				openedAt: stamp,
				openedBy: actor.id,
				createdAt: stamp,
				updatedAt: stamp,
			})
			.returning({ id: classVisit.id })
			.get();
		return visitRow(tx, created.id);
	});
}

/** Closes a visit: the loans and the returns of the class on that day are counted and written. */
export function closeClassVisit(
	db: Db,
	config: AppConfig,
	id: number,
	now = new Date(),
): ClassVisitRow {
	return db.transaction((tx) => {
		const row = visitRow(tx, id);
		const stamp = now.toISOString();
		tx.update(classVisit)
			.set({
				...countsOfVisit(tx, config, row.classGroupId, row.visitedOn),
				closedAt: stamp,
				updatedAt: stamp,
			})
			.where(eq(classVisit.id, id))
			.run();
		return visitRow(tx, id);
	});
}

/** The daily housekeeping closes the visits of the days gone that the desk left open. */
export function closePastVisits(db: Db, config: AppConfig, now = new Date()): number {
	const today = libraryToday(config, now);
	const open = db
		.select({ id: classVisit.id })
		.from(classVisit)
		.where(and(isNull(classVisit.closedAt), lt(classVisit.visitedOn, today)))
		.all();
	for (const v of open) {
		closeClassVisit(db, config, v.id, now);
	}
	return open.length;
}

/** The register of the visits made, the latest first. */
export function listClassVisits(
	db: DbOrTx,
	options: { from?: string; to?: string; limit?: number } = {},
): ClassVisitRow[] {
	const where = [];
	if (options.from !== undefined) {
		where.push(gte(classVisit.visitedOn, options.from));
	}
	if (options.to !== undefined) {
		where.push(lte(classVisit.visitedOn, options.to));
	}
	return db
		.select(visitColumns)
		.from(classVisit)
		.where(and(...where))
		.orderBy(desc(classVisit.visitedOn), desc(classVisit.openedAt))
		.limit(options.limit ?? 200)
		.all();
}

// --- The class at the desk -----------------------------------------------------------------------

export interface RosterLoan {
	loanId: number;
	itemId: number;
	barcode: string;
	title: string;
	dueDate: string;
	overdue: boolean;
	/** Lent today: the book of this visit, not one to bring back. */
	issuedToday: boolean;
}

export interface RosterPupil {
	id: number;
	firstName: string;
	lastName: string;
	hasPhoto: boolean;
	loans: RosterLoan[];
	/** Books brought back today. */
	returnedToday: number;
}

export interface VisitRoster {
	classGroupId: number;
	classLabel: string;
	pupils: RosterPupil[];
}

/**
 * The pupils of a class as the desk sees them during a visit, by surname and name: the books each
 * one has (the ones lent today apart from the ones to bring back) and how many came back today.
 */
export function visitRoster(
	db: DbOrTx,
	config: AppConfig,
	classGroupId: number,
	now = new Date(),
): VisitRoster {
	const group = visitingClasses(db, config).find((g) => g.id === classGroupId);
	if (!group) {
		throw new VisitNotFoundError("class", classGroupId);
	}
	const today = libraryToday(config, now);
	const { fromIso = "", toIso = "" } = dayRangeToUtc(today, today, config.library.timezone);
	const names = collatorFor(config.ui.locale);
	const pupils = db
		.select({
			id: patron.id,
			firstName: patron.firstName,
			lastName: patron.lastName,
			photoPath: patron.photoPath,
		})
		.from(patron)
		.where(
			and(
				eq(patron.classGroupId, classGroupId),
				eq(patron.status, "active"),
				eq(patron.patronType, "student"),
			),
		)
		.all()
		.sort(
			(a, b) =>
				names.compare(a.lastName, b.lastName) ||
				names.compare(a.firstName, b.firstName) ||
				a.id - b.id,
		);
	const loans = new Map<number, RosterLoan[]>();
	const returned = new Map<number, number>();
	const ofClass = db
		.select({
			patronId: loan.patronId,
			loanId: loan.id,
			itemId: item.id,
			barcode: item.barcode,
			title: biblio.title,
			dueDate: loan.dueDate,
			issuedAt: loan.issuedAt,
			returnedAt: loan.returnedAt,
		})
		.from(loan)
		.innerJoin(patron, eq(patron.id, loan.patronId))
		.innerJoin(item, eq(item.id, loan.itemId))
		.innerJoin(biblio, eq(biblio.id, item.biblioId))
		.where(
			and(
				eq(patron.classGroupId, classGroupId),
				or(
					isNull(loan.returnedAt),
					and(gte(loan.returnedAt, fromIso), lte(loan.returnedAt, toIso)),
				),
			),
		)
		.orderBy(asc(loan.dueDate), asc(loan.id))
		.all();
	for (const l of ofClass) {
		if (l.returnedAt !== null) {
			returned.set(l.patronId, (returned.get(l.patronId) ?? 0) + 1);
			continue;
		}
		const list = loans.get(l.patronId) ?? [];
		list.push({
			loanId: l.loanId,
			itemId: l.itemId,
			barcode: l.barcode,
			title: shortTitle(l.title),
			dueDate: l.dueDate,
			overdue: l.dueDate < today,
			issuedToday: l.issuedAt >= fromIso && l.issuedAt <= toIso,
		});
		loans.set(l.patronId, list);
	}
	return {
		classGroupId,
		classLabel: group.label,
		pupils: pupils.map((p) => ({
			id: p.id,
			firstName: p.firstName,
			lastName: p.lastName,
			hasPhoto: p.photoPath !== null,
			loans: loans.get(p.id) ?? [],
			returnedToday: returned.get(p.id) ?? 0,
		})),
	};
}
