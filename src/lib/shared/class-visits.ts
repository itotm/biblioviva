// SPDX-License-Identifier: GPL-3.0-or-later
// The visits of the classes to the library (PLAN.md §3.8, step 9.70): a class comes on fixed days
// of the week, every week or every few weeks, and a single visit can be cancelled or moved to
// another day. Pure functions over `YYYY-MM-DD` days and `HH:MM` times, shared by the server and
// the pages: on which days a class visits (never on a closed day), the next visits after a day —
// the due date of a loan when `circulation.classVisits.dueAt` is `visit` — and the forms of a
// weekly visit and of an exception.
import * as v from "valibot";
import {
	addDays,
	daysBetween,
	isOpenDay,
	weekday,
	type CalendarRules,
} from "#lib/shared/calendar-core.js";
import { dbId, isoDay, isoDayOrEmpty } from "#lib/shared/input-schemas.js";

/** `circulation.classVisits.dueAt`: the days of the loan rule, or a visit of the class. */
export const VISIT_DUE_MODES = ["rule", "visit"] as const;
export type VisitDueMode = (typeof VISIT_DUE_MODES)[number];
/** `circulation.classVisits.visitsPerLoan` goes from 1 to this. */
export const MAX_VISITS_PER_LOAN = 4;
/** A class comes every week, or every 2, 3 or 4 weeks. */
export const MAX_EVERY_WEEKS = 4;
export const SKIP_REASON_MAX = 120;
/** How far ahead a next visit is looked for: a year covers any summer closure. */
const MAX_SCAN_DAYS = 400;

/** A time of the day, `HH:MM` (24 hours). */
export const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const clockTime = v.pipe(v.string(), v.regex(CLOCK_TIME));
const clockTimeOrEmpty = v.union([clockTime, v.literal("")]);

/** A weekly visit of a class. */
export interface VisitSlot {
	/** 0 = Sunday … 6 = Saturday, as `calendar.weeklyClosedDays`. */
	weekday: number;
	startsAt: string;
	endsAt: string | null;
	/** 1 = every week, 2 = every other week… counted from `startsOn`. */
	everyWeeks: number;
	/** The first week of the visits; null: every week, with no beginning. */
	startsOn: string | null;
}

/** A visit that does not take place on its day: cancelled, or moved to another day. */
export interface VisitSkip {
	skippedOn: string;
	movedTo: string | null;
	/** The time on the new day; null: the time of the weekly visit. */
	movedStartsAt: string | null;
}

/** The weekly visits of one class and their exceptions. */
export interface ClassTimetable {
	slots: readonly VisitSlot[];
	skips: readonly VisitSkip[];
}

/** A visit of a class on a day. */
export interface VisitTime {
	startsAt: string;
	endsAt: string | null;
	/** It comes from another day (a moved visit). */
	moved: boolean;
}

const minutes = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const clock = (total: number): string =>
	`${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/** The first day of a weekly visit: `startsOn`, or the first day of its weekday after it. */
export function firstVisitDay(slot: Pick<VisitSlot, "weekday" | "startsOn">): string | null {
	if (slot.startsOn === null) {
		return null;
	}
	return addDays(slot.startsOn, (slot.weekday - weekday(slot.startsOn) + 7) % 7);
}

/**
 * The weekly visit falls on this day by its own rhythm: its weekday, from its first week on, every
 * `everyWeeks` weeks. The closed days and the exceptions are not looked at here.
 */
export function slotFallsOn(slot: VisitSlot, iso: string): boolean {
	if (weekday(iso) !== slot.weekday) {
		return false;
	}
	const first = firstVisitDay(slot);
	if (first === null) {
		return true;
	}
	return iso >= first && (daysBetween(first, iso) / 7) % Math.max(1, slot.everyWeeks) === 0;
}

/** The time a moved visit ends: as long as the weekly one, from its new beginning. */
function movedEnd(slot: VisitSlot, startsAt: string): string | null {
	if (slot.endsAt === null) {
		return null;
	}
	const end = minutes(startsAt) + (minutes(slot.endsAt) - minutes(slot.startsAt));
	return end > minutes(startsAt) && end < 24 * 60 ? clock(end) : null;
}

/**
 * The visits of a class on a day, in the order of the clock: the weekly ones that fall on it,
 * unless the day is closed or the visit was cancelled or moved away, and the ones moved to it.
 */
export function visitTimesOn(tt: ClassTimetable, cal: CalendarRules, iso: string): VisitTime[] {
	if (tt.slots.length === 0 || !isOpenDay(iso, cal)) {
		return [];
	}
	const times: VisitTime[] = [];
	if (!tt.skips.some((s) => s.skippedOn === iso)) {
		for (const slot of tt.slots) {
			if (slotFallsOn(slot, iso)) {
				times.push({ startsAt: slot.startsAt, endsAt: slot.endsAt, moved: false });
			}
		}
	}
	for (const skip of tt.skips) {
		if (skip.movedTo !== iso) {
			continue;
		}
		for (const slot of tt.slots) {
			if (slotFallsOn(slot, skip.skippedOn)) {
				const startsAt = skip.movedStartsAt ?? slot.startsAt;
				times.push({ startsAt, endsAt: movedEnd(slot, startsAt), moved: true });
			}
		}
	}
	return times.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** The class visits the library on this day. */
export function visitsOn(tt: ClassTimetable, cal: CalendarRules, iso: string): boolean {
	return visitTimesOn(tt, cal, iso).length > 0;
}

/** The days of the visits of a class from `from` to `to` (both included), in date order. */
export function visitDaysBetween(
	tt: ClassTimetable,
	cal: CalendarRules,
	from: string,
	to: string,
): string[] {
	const days: string[] = [];
	if (tt.slots.length === 0) {
		return days;
	}
	for (let day = from; day <= to; day = addDays(day, 1)) {
		if (visitsOn(tt, cal, day)) {
			days.push(day);
		}
	}
	return days;
}

/** The next `count` days the class visits, strictly after `after` (fewer when the year has no more). */
export function visitDaysAfter(
	tt: ClassTimetable,
	cal: CalendarRules,
	after: string,
	count: number,
): string[] {
	const days: string[] = [];
	if (tt.slots.length === 0) {
		return days;
	}
	let day = after;
	for (let i = 0; i < MAX_SCAN_DAYS && days.length < count; i++) {
		day = addDays(day, 1);
		if (visitsOn(tt, cal, day)) {
			days.push(day);
		}
	}
	return days;
}

/**
 * The day of the `nth` visit of the class after `after` (1 = the next one): the due date of a loan
 * made on `after` when loans are due at the visits. Null when the class has no such visit within a
 * year (no timetable, or nothing but closed days): the caller falls back on the loan rule.
 */
export function nthVisitAfter(
	tt: ClassTimetable,
	cal: CalendarRules,
	after: string,
	nth: number,
): string | null {
	const days = visitDaysAfter(tt, cal, after, Math.max(1, nth));
	return days.length >= Math.max(1, nth) ? (days.at(-1) ?? null) : null;
}

// --- The forms -----------------------------------------------------------------------------------

/** A weekly visit as the form sends it. */
export const visitSlotSchema = v.object({
	classGroupId: dbId,
	weekday: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(6)),
	startsAt: clockTime,
	/** `""`: no end written. */
	endsAt: v.optional(clockTimeOrEmpty, ""),
	everyWeeks: v.optional(
		v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_EVERY_WEEKS)),
		1,
	),
	/** `""`: every week with no beginning; needed when the class comes every few weeks. */
	startsOn: v.optional(isoDayOrEmpty, ""),
});
export type VisitSlotInput = v.InferOutput<typeof visitSlotSchema>;

/** A cancelled or moved visit as the form sends it. */
export const visitSkipSchema = v.object({
	classGroupId: dbId,
	skippedOn: isoDay,
	/** `""`: the visit is cancelled. */
	movedTo: v.optional(isoDayOrEmpty, ""),
	/** `""`: at the time of the weekly visit. */
	movedStartsAt: v.optional(clockTimeOrEmpty, ""),
	reason: v.optional(v.pipe(v.string(), v.maxLength(SKIP_REASON_MAX * 2)), ""),
});
export type VisitSkipInput = v.InferOutput<typeof visitSkipSchema>;
