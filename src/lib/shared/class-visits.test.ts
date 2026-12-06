// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import * as v from "valibot";
import type { CalendarRules } from "./calendar-core.js";
import {
	firstVisitDay,
	nthVisitAfter,
	slotFallsOn,
	visitDaysAfter,
	visitDaysBetween,
	visitSkipSchema,
	visitSlotSchema,
	visitsOn,
	visitTimesOn,
	type ClassTimetable,
	type VisitSlot,
} from "./class-visits.js";

// 2026-11-01 is a Sunday: the Tuesdays are 3, 10, 17, 24 November, 1, 8 (a holiday), 15, 22 and
// 29 December (the Christmas break begins on the 23rd), 5 (still closed) and 12 January
const cal: CalendarRules = {
	weeklyClosedDays: [0, 6],
	autoItalianHolidays: true,
	holidays: ["2026-11-02"],
	closedRanges: [{ from: "2026-12-23", to: "2027-01-06", reason: "Vacanze di Natale" }],
};

const tuesday: VisitSlot = {
	weekday: 2,
	startsAt: "09:00",
	endsAt: "10:00",
	everyWeeks: 1,
	startsOn: null,
};
const weekly: ClassTimetable = { slots: [tuesday], skips: [] };

describe("a weekly visit", () => {
	it("falls on its weekday, every week", () => {
		expect(slotFallsOn(tuesday, "2026-11-03")).toBe(true);
		expect(slotFallsOn(tuesday, "2026-11-04")).toBe(false);
		expect(slotFallsOn(tuesday, "2026-11-10")).toBe(true);
		expect(firstVisitDay(tuesday)).toBeNull();
	});

	it("begins in its first week", () => {
		// 2026-11-12 is a Thursday: the first Tuesday after it is the 17th
		const late = { ...tuesday, startsOn: "2026-11-12" };
		expect(firstVisitDay(late)).toBe("2026-11-17");
		expect(slotFallsOn(late, "2026-11-10")).toBe(false);
		expect(slotFallsOn(late, "2026-11-17")).toBe(true);
		expect(slotFallsOn(late, "2026-11-24")).toBe(true);
		// a first day that is the weekday itself
		expect(firstVisitDay({ ...tuesday, startsOn: "2026-11-03" })).toBe("2026-11-03");
	});

	it("comes every other week from its first week", () => {
		const alternate = { ...tuesday, everyWeeks: 2, startsOn: "2026-11-03" };
		expect(slotFallsOn(alternate, "2026-11-03")).toBe(true);
		expect(slotFallsOn(alternate, "2026-11-10")).toBe(false);
		expect(slotFallsOn(alternate, "2026-11-17")).toBe(true);
		expect(slotFallsOn(alternate, "2026-10-20")).toBe(false);
		const third = { ...tuesday, everyWeeks: 3, startsOn: "2026-11-03" };
		expect(slotFallsOn(third, "2026-11-17")).toBe(false);
		expect(slotFallsOn(third, "2026-11-24")).toBe(true);
	});
});

describe("the visits of a class", () => {
	it("never take place on a closed day", () => {
		expect(visitsOn(weekly, cal, "2026-12-01")).toBe(true);
		// the Immacolata, then the Christmas break
		expect(visitsOn(weekly, cal, "2026-12-08")).toBe(false);
		expect(visitsOn(weekly, cal, "2026-12-29")).toBe(false);
		expect(visitDaysBetween(weekly, cal, "2026-12-01", "2027-01-12")).toEqual([
			"2026-12-01",
			"2026-12-15",
			"2026-12-22",
			"2027-01-12",
		]);
	});

	it("are none for a class without a timetable", () => {
		const none: ClassTimetable = { slots: [], skips: [] };
		expect(visitTimesOn(none, cal, "2026-11-03")).toEqual([]);
		expect(visitDaysBetween(none, cal, "2026-11-01", "2026-11-30")).toEqual([]);
		expect(visitDaysAfter(none, cal, "2026-11-01", 3)).toEqual([]);
		expect(nthVisitAfter(none, cal, "2026-11-01", 1)).toBeNull();
	});

	it("lose a cancelled visit", () => {
		const tt: ClassTimetable = {
			slots: [tuesday],
			skips: [{ skippedOn: "2026-11-10", movedTo: null, movedStartsAt: null }],
		};
		expect(visitsOn(tt, cal, "2026-11-10")).toBe(false);
		expect(visitDaysAfter(tt, cal, "2026-11-03", 2)).toEqual(["2026-11-17", "2026-11-24"]);
	});

	it("find a moved visit on its new day, at its time or at a new one", () => {
		const tt: ClassTimetable = {
			slots: [tuesday],
			skips: [
				{ skippedOn: "2026-11-10", movedTo: "2026-11-12", movedStartsAt: null },
				// a visit lost to a holiday, made up for two days later
				{ skippedOn: "2026-12-08", movedTo: "2026-12-10", movedStartsAt: "11:30" },
			],
		};
		expect(visitsOn(tt, cal, "2026-11-10")).toBe(false);
		expect(visitTimesOn(tt, cal, "2026-11-12")).toEqual([
			{ startsAt: "09:00", endsAt: "10:00", moved: true },
		]);
		// the visit lasts as long as the weekly one
		expect(visitTimesOn(tt, cal, "2026-12-10")).toEqual([
			{ startsAt: "11:30", endsAt: "12:30", moved: true },
		]);
		expect(visitDaysBetween(tt, cal, "2026-11-09", "2026-11-18")).toEqual([
			"2026-11-12",
			"2026-11-17",
		]);
	});

	it("leave a moved visit without an end when the weekly one has none, or it would pass midnight", () => {
		const open: ClassTimetable = {
			slots: [{ ...tuesday, endsAt: null }],
			skips: [{ skippedOn: "2026-11-10", movedTo: "2026-11-12", movedStartsAt: "11:00" }],
		};
		expect(visitTimesOn(open, cal, "2026-11-12")).toEqual([
			{ startsAt: "11:00", endsAt: null, moved: true },
		]);
		const late: ClassTimetable = {
			slots: [tuesday],
			skips: [{ skippedOn: "2026-11-10", movedTo: "2026-11-12", movedStartsAt: "23:30" }],
		};
		expect(visitTimesOn(late, cal, "2026-11-12")[0]?.endsAt).toBeNull();
	});

	it("ignore an exception no weekly visit matches, and a visit moved to a closed day", () => {
		const tt: ClassTimetable = {
			slots: [tuesday],
			skips: [
				// a Wednesday: the class has no visit to move
				{ skippedOn: "2026-11-11", movedTo: "2026-11-13", movedStartsAt: null },
				// moved to a Saturday
				{ skippedOn: "2026-11-17", movedTo: "2026-11-21", movedStartsAt: null },
			],
		};
		expect(visitsOn(tt, cal, "2026-11-13")).toBe(false);
		expect(visitsOn(tt, cal, "2026-11-21")).toBe(false);
		expect(visitsOn(tt, cal, "2026-11-17")).toBe(false);
	});

	it("come in the order of the clock when a class has two on one day", () => {
		const tt: ClassTimetable = {
			slots: [
				{ ...tuesday, startsAt: "14:00", endsAt: null },
				tuesday,
				{ ...tuesday, weekday: 4 },
			],
			skips: [],
		};
		expect(visitTimesOn(tt, cal, "2026-11-03").map((t) => t.startsAt)).toEqual([
			"09:00",
			"14:00",
		]);
		expect(visitDaysAfter(tt, cal, "2026-11-03", 3)).toEqual([
			"2026-11-05",
			"2026-11-10",
			"2026-11-12",
		]);
	});
});

describe("the visit a loan is due at", () => {
	it("is the next one after the day of the loan, never the same day", () => {
		expect(nthVisitAfter(weekly, cal, "2026-11-03", 1)).toBe("2026-11-10");
		expect(nthVisitAfter(weekly, cal, "2026-11-04", 1)).toBe("2026-11-10");
		expect(nthVisitAfter(weekly, cal, "2026-11-03", 2)).toBe("2026-11-17");
		// zero and negative counts mean the next visit
		expect(nthVisitAfter(weekly, cal, "2026-11-03", 0)).toBe("2026-11-10");
	});

	it("skips the visits lost to the closures", () => {
		// 1 December, then the 8th is a holiday: the next visit is on the 15th
		expect(nthVisitAfter(weekly, cal, "2026-12-01", 1)).toBe("2026-12-15");
		// after the 22nd the break: back on 12 January
		expect(nthVisitAfter(weekly, cal, "2026-12-22", 1)).toBe("2027-01-12");
		expect(nthVisitAfter(weekly, cal, "2026-12-15", 2)).toBe("2027-01-12");
	});

	it("is none when the library stays closed for more than a year", () => {
		const closed: CalendarRules = {
			...cal,
			closedRanges: [{ from: "2026-11-04", to: "2028-12-31", reason: "Lavori" }],
		};
		expect(nthVisitAfter(weekly, closed, "2026-11-03", 1)).toBeNull();
		// one visit found where two are asked
		const short: CalendarRules = {
			...cal,
			closedRanges: [{ from: "2026-11-11", to: "2028-12-31", reason: "Lavori" }],
		};
		expect(nthVisitAfter(weekly, short, "2026-11-03", 1)).toBe("2026-11-10");
		expect(nthVisitAfter(weekly, short, "2026-11-03", 2)).toBeNull();
	});
});

describe("the forms", () => {
	it("accept a weekly visit and fill what is left out", () => {
		expect(
			v.parse(visitSlotSchema, { classGroupId: 3, weekday: 2, startsAt: "09:00" }),
		).toEqual({
			classGroupId: 3,
			weekday: 2,
			startsAt: "09:00",
			endsAt: "",
			everyWeeks: 1,
			startsOn: "",
		});
		for (const bad of [
			{ classGroupId: 3, weekday: 7, startsAt: "09:00" },
			{ classGroupId: 3, weekday: 2, startsAt: "9:00" },
			{ classGroupId: 3, weekday: 2, startsAt: "24:00" },
			{ classGroupId: 3, weekday: 2, startsAt: "09:00", everyWeeks: 5 },
			{ classGroupId: 3, weekday: 2, startsAt: "09:00", startsOn: "12/11/2026" },
		]) {
			expect(v.safeParse(visitSlotSchema, bad).success).toBe(false);
		}
	});

	it("accept a cancelled and a moved visit", () => {
		expect(v.parse(visitSkipSchema, { classGroupId: 3, skippedOn: "2026-11-10" })).toEqual({
			classGroupId: 3,
			skippedOn: "2026-11-10",
			movedTo: "",
			movedStartsAt: "",
			reason: "",
		});
		expect(
			v.safeParse(visitSkipSchema, {
				classGroupId: 3,
				skippedOn: "2026-11-10",
				movedTo: "2026-11-12",
				movedStartsAt: "11:30",
				reason: "Gita",
			}).success,
		).toBe(true);
		expect(
			v.safeParse(visitSkipSchema, { classGroupId: 3, skippedOn: "10 novembre" }).success,
		).toBe(false);
	});
});
