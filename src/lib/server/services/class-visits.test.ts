// SPDX-License-Identifier: GPL-3.0-or-later
import { asTeacher, classId, inClass } from "../../../../tests/helpers/school.js";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createTestDb } from "../../../../tests/helpers/db.js";
import { exampleRaw, parseConfig } from "#lib/server/config/load.js";
import type { AppConfig } from "#lib/server/config/schema.js";
import type { Db } from "#lib/server/db/client.js";
import {
	auditLog,
	classGroup,
	classVisit,
	classVisitSkip,
	classVisitSlot,
	loan,
	loanEvent,
	patron,
	staffUser,
} from "#lib/server/db/schema.js";
import type { VisitSkipInput, VisitSlotInput } from "#lib/shared/class-visits.js";
import { catalogRules, createBiblio } from "./catalog.js";
import { addItems } from "./catalog-items.js";
import { checkinItem, checkoutItem, renewLoan } from "./circulation.js";
import { archiveGroup } from "./class-groups.js";
import {
	classTimetable,
	classTimetables,
	classVisitsOn,
	clearVisitTimetable,
	closeClassVisit,
	closePastVisits,
	deleteVisitSkip,
	deleteVisitSlot,
	dueChangesOf,
	dueTimetable,
	listClassVisits,
	listVisitSkips,
	listVisitSlots,
	openClassVisit,
	recalcDueDates,
	saveVisitSkip,
	upcomingVisitDays,
	saveVisitSlot,
	visitClassChoices,
	VisitError,
	visitNoticeDays,
	VisitNotFoundError,
	visitRoster,
	visitsOfDay,
} from "./class-visits.js";

const base = parseConfig(exampleRaw()).config;
type Visits = AppConfig["circulation"]["classVisits"];
/** The example configuration with the visits on and loans due at the visits. */
function visiting(
	over: Partial<Visits> = {},
	circulation: Partial<AppConfig["circulation"]> = {},
): AppConfig {
	return {
		...base,
		circulation: {
			...base.circulation,
			...circulation,
			classVisits: { enabled: true, dueAt: "visit", visitsPerLoan: 1, ...over },
		},
	};
}
const config = visiting();
const rules = catalogRules(base);
// Friday 25 September 2026, 10:00 in Rome: the Tuesdays after it are 29 September, 6, 13, 20 October
const NOW = new Date("2026-09-25T08:00:00Z");
const at = (day: string, hour = "08"): Date => new Date(`${day}T${hour}:00:00Z`);

interface Fixture {
	db: Db;
	actor: { id: number };
	a: number;
	b: number;
	pupils: { rossi: number; bianchi: number; verdi: number };
	teacher: number;
	items: number[];
}

function setup(): Fixture {
	const db = createTestDb();
	const actor = db
		.insert(staffUser)
		.values({ username: "admin", passwordHash: "x", roles: [] })
		.returning({ id: staffUser.id })
		.get();
	const person = (
		lastName: string,
		firstName: string,
		where: { classGroupId: number; levelCode: string | null },
		patronType: "student" | "teacher" = "student",
	): number =>
		db
			.insert(patron)
			.values({ firstName, lastName, patronType, ...where })
			.returning({ id: patron.id })
			.get().id;
	const pupils = {
		rossi: person("Rossi", "Anna", inClass(db, 3, "A")),
		bianchi: person("Bianchi", "Luca", inClass(db, 3, "A")),
		verdi: person("Verdi", "Sara", inClass(db, 3, "B")),
	};
	const teacher = person("Neri", "Paola", asTeacher(db), "teacher");
	const record = createBiblio(
		db,
		{
			title: "Il gatto con gli stivali",
			subtitle: "",
			originalTitle: "",
			responsibility: "",
			author: "Perrault, Charles",
			publisher: "Einaudi",
			publicationPlace: "",
			publicationYear: "",
			isbn: "",
			issn: "",
			ean: "",
			physicalDescription: "",
			series: "",
			seriesNumber: "",
			dewey: "",
			kind: "fiction",
			genreCode: "B",
			classCode: "",
			readingLevel: "3",
			subjects: "",
			notes: "",
		},
		actor,
		rules,
	);
	const added = addItems(
		db,
		record,
		{
			readingLevel: "",
			enumeration: "",
			acquisitionDate: "",
			notes: "",
			notForLoan: false,
		},
		6,
		actor,
		rules,
	);
	return {
		db,
		actor,
		a: classId(db, "3", "A"),
		b: classId(db, "3", "B"),
		pupils,
		teacher,
		items: added.ids,
	};
}

const slot = (classGroupId: number, over: Partial<VisitSlotInput> = {}): VisitSlotInput => ({
	classGroupId,
	weekday: 2,
	startsAt: "09:00",
	endsAt: "10:00",
	everyWeeks: 1,
	startsOn: "",
	...over,
});
const skip = (
	classGroupId: number,
	skippedOn: string,
	over: Partial<VisitSkipInput> = {},
): VisitSkipInput => ({
	classGroupId,
	skippedOn,
	movedTo: "",
	movedStartsAt: "",
	reason: "",
	...over,
});

function problem(run: () => unknown): string {
	try {
		run();
		return "ok";
	} catch (e) {
		return e instanceof VisitError ? e.code : e instanceof Error ? e.name : "other";
	}
}

function lend(f: Fixture, patronId: number, itemId: number, cfg = config, now = NOW): string {
	const r = checkoutItem(f.db, cfg, { patronId, itemId }, f.actor, now);
	if (!r.ok) {
		throw new Error(`checkout refused: ${r.reason}`);
	}
	return r.loan.dueDate;
}

const dueOf = (db: Db, itemId: number): string | undefined =>
	db.select({ d: loan.dueDate }).from(loan).where(eq(loan.itemId, itemId)).get()?.d;

describe("the timetable of the visits", () => {
	it("is off by default, with loans due by the rule", () => {
		expect(classVisitsOn(base)).toBe(false);
		expect(base.circulation.classVisits).toEqual({
			enabled: false,
			dueAt: "rule",
			visitsPerLoan: 1,
		});
		expect(classVisitsOn(config)).toBe(true);
	});

	it("keeps the weekly visits of the classes, in the order of the classes and of the week", () => {
		const f = setup();
		const { db, actor } = f;
		const late = saveVisitSlot(
			db,
			undefined,
			slot(f.b, { startsAt: "11:00", endsAt: "" }),
			actor,
		);
		saveVisitSlot(db, undefined, slot(f.a, { weekday: 4 }), actor);
		const first = saveVisitSlot(db, undefined, slot(f.a), actor);
		expect(listVisitSlots(db, config)).toEqual([
			{
				id: first,
				classGroupId: f.a,
				classLabel: "3 A",
				weekday: 2,
				startsAt: "09:00",
				endsAt: "10:00",
				everyWeeks: 1,
				startsOn: null,
			},
			expect.objectContaining({ classLabel: "3 A", weekday: 4 }),
			{
				id: late,
				classGroupId: f.b,
				classLabel: "3 B",
				weekday: 2,
				startsAt: "11:00",
				endsAt: null,
				everyWeeks: 1,
				startsOn: null,
			},
		]);
		expect(visitClassChoices(db, config)).toEqual([
			{ id: f.a, label: "3 A" },
			{ id: f.b, label: "3 B" },
		]);
		expect(classTimetable(db, f.b)).toEqual({
			slots: [{ weekday: 2, startsAt: "11:00", endsAt: null, everyWeeks: 1, startsOn: null }],
			skips: [],
		});
		expect(classTimetables(db).get(f.a)?.slots).toHaveLength(2);
		// the audit names the class, never a text
		expect(
			db
				.select({ action: auditLog.action, details: auditLog.details })
				.from(auditLog)
				.where(eq(auditLog.entity, "class_visit_slot"))
				.all(),
		).toEqual([
			{ action: "visit_slot.create", details: { classGroupId: f.b } },
			{ action: "visit_slot.create", details: { classGroupId: f.a } },
			{ action: "visit_slot.create", details: { classGroupId: f.a } },
		]);
	});

	it("refuses a weekly visit that cannot be", () => {
		const f = setup();
		const { db, actor } = f;
		const teachers = db
			.select({ id: classGroup.id })
			.from(classGroup)
			.where(eq(classGroup.kind, "teachers"))
			.get()?.id;
		const save = (input: VisitSlotInput, id?: number): string =>
			problem(() => saveVisitSlot(db, id, input, actor));
		expect(save(slot(9999))).toBe("classUnknown");
		expect(save(slot(teachers ?? 0))).toBe("classUnknown");
		expect(save(slot(f.a, { endsAt: "09:00" }))).toBe("endBeforeStart");
		expect(save(slot(f.a, { endsAt: "08:30" }))).toBe("endBeforeStart");
		expect(save(slot(f.a, { everyWeeks: 2 }))).toBe("firstWeekRequired");
		expect(save(slot(f.a), 42)).toBe("VisitNotFoundError");
		expect(save(slot(f.a))).toBe("ok");
		expect(save(slot(f.a))).toBe("slotTaken");
		// the same time for another class, or another day for the same class, is fine
		expect(save(slot(f.b))).toBe("ok");
		expect(save(slot(f.a, { weekday: 3 }))).toBe("ok");
		// an archived class has no visits
		const empty = classId(db, "4", "C");
		archiveGroup(db, empty, actor);
		expect(save(slot(empty))).toBe("classUnknown");
	});

	it("changes and removes a weekly visit", () => {
		const f = setup();
		const { db, actor } = f;
		const id = saveVisitSlot(db, undefined, slot(f.a), actor);
		const other = saveVisitSlot(db, undefined, slot(f.a, { weekday: 4 }), actor);
		// onto the day and time of another visit of the class
		expect(problem(() => saveVisitSlot(db, id, slot(f.a, { weekday: 4 }), actor))).toBe(
			"slotTaken",
		);
		// saved again as it is
		expect(saveVisitSlot(db, id, slot(f.a), actor)).toBe(id);
		saveVisitSlot(
			db,
			id,
			slot(f.a, { startsAt: "10:30", endsAt: "", everyWeeks: 2, startsOn: "2026-09-29" }),
			actor,
		);
		expect(listVisitSlots(db, config)[0]).toMatchObject({
			id,
			startsAt: "10:30",
			endsAt: null,
			everyWeeks: 2,
			startsOn: "2026-09-29",
		});
		deleteVisitSlot(db, other, actor);
		expect(listVisitSlots(db, config).map((s) => s.id)).toEqual([id]);
		expect(problem(() => deleteVisitSlot(db, other, actor))).toBe("VisitNotFoundError");
	});

	it("goes with a class that is archived, and whole at the class upgrade", () => {
		const f = setup();
		const { db, actor } = f;
		const empty = classId(db, "4", "C");
		saveVisitSlot(db, undefined, slot(empty), actor);
		saveVisitSkip(db, config, skip(empty, "2026-10-06"), actor, NOW);
		saveVisitSlot(db, undefined, slot(f.a), actor);
		saveVisitSkip(db, config, skip(f.a, "2026-10-06"), actor, NOW);
		archiveGroup(db, empty, actor);
		expect(
			db
				.select()
				.from(classVisitSlot)
				.all()
				.map((s) => s.classGroupId),
		).toEqual([f.a]);
		expect(
			db
				.select()
				.from(classVisitSkip)
				.all()
				.map((s) => s.classGroupId),
		).toEqual([f.a]);
		expect(db.transaction((tx) => clearVisitTimetable(tx))).toBe(1);
		expect(db.select().from(classVisitSlot).all()).toEqual([]);
		expect(db.select().from(classVisitSkip).all()).toEqual([]);
		expect(db.transaction((tx) => clearVisitTimetable(tx))).toBe(0);
	});
});

describe("a visit cancelled or moved", () => {
	it("is refused when the class has no visit that day, or the new day cannot be", () => {
		const f = setup();
		const { db, actor } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		saveVisitSlot(db, undefined, slot(f.a, { weekday: 4 }), actor);
		const save = (input: VisitSkipInput): string =>
			problem(() => saveVisitSkip(db, config, input, actor, NOW));
		expect(save(skip(9999, "2026-10-06"))).toBe("classUnknown");
		expect(save(skip(f.b, "2026-10-06"))).toBe("noVisit");
		// a Wednesday
		expect(save(skip(f.a, "2026-10-07"))).toBe("noVisit");
		expect(save(skip(f.a, "2026-10-06", { movedTo: "2026-10-06" }))).toBe("sameDay");
		// a Saturday, then the Thursday the class already comes
		expect(save(skip(f.a, "2026-10-06", { movedTo: "2026-10-10" }))).toBe("closedDay");
		expect(save(skip(f.a, "2026-10-06", { movedTo: "2026-10-08" }))).toBe("alreadyVisit");
		expect(save(skip(f.a, "2026-10-06", { reason: "x".repeat(121) }))).toBe("reasonTooLong");
		expect(db.select().from(classVisitSkip).all()).toEqual([]);
	});

	it("is written once per class and day, and taken back", () => {
		const f = setup();
		const { db, actor } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		const id = saveVisitSkip(
			db,
			config,
			skip(f.a, "2026-10-06", { reason: "  Gita  ", movedStartsAt: "11:00" }),
			actor,
			NOW,
		);
		// a time without a new day is dropped
		expect(listVisitSkips(db, config)).toEqual([
			{
				id,
				classGroupId: f.a,
				classLabel: "3 A",
				skippedOn: "2026-10-06",
				movedTo: null,
				movedStartsAt: null,
				reason: "Gita",
			},
		]);
		// the same day again: moved now, to the Wednesday, at another time
		expect(
			saveVisitSkip(
				db,
				config,
				skip(f.a, "2026-10-06", { movedTo: "2026-10-07", movedStartsAt: "11:00" }),
				actor,
				NOW,
			),
		).toBe(id);
		expect(listVisitSkips(db, config)[0]).toMatchObject({
			movedTo: "2026-10-07",
			movedStartsAt: "11:00",
			reason: null,
		});
		// a visit lost to a holiday (8 December) is made up for on the Thursday
		saveVisitSkip(db, config, skip(f.a, "2026-12-08", { movedTo: "2026-12-10" }), actor, NOW);
		expect(listVisitSkips(db, config, { from: "2026-12-01" }).map((s) => s.skippedOn)).toEqual([
			"2026-12-08",
		]);
		expect(listVisitSkips(db, config, { to: "2026-10-31" }).map((s) => s.skippedOn)).toEqual([
			"2026-10-06",
		]);
		// by its new day too
		expect(
			listVisitSkips(db, config, { from: "2026-10-07", to: "2026-10-07" }).map((s) => s.id),
		).toEqual([id]);
		expect(listVisitSkips(db, config, { from: "2026-10-08", to: "2026-11-30" })).toEqual([]);
		expect(
			db
				.select({ action: auditLog.action, details: auditLog.details })
				.from(auditLog)
				.where(eq(auditLog.entity, "class_visit_skip"))
				.all(),
		).toEqual([
			{ action: "visit_skip.save", details: { classGroupId: f.a, moved: false } },
			{ action: "visit_skip.save", details: { classGroupId: f.a, moved: true } },
			{ action: "visit_skip.save", details: { classGroupId: f.a, moved: true } },
		]);
		deleteVisitSkip(db, id, actor);
		expect(listVisitSkips(db, config).map((s) => s.skippedOn)).toEqual(["2026-12-08"]);
		expect(problem(() => deleteVisitSkip(db, id, actor))).toBe("VisitNotFoundError");
	});

	it("is chosen among the next days of the weekly visits, closed days included", () => {
		const f = setup();
		const { db, actor } = f;
		expect(upcomingVisitDays(db, config, f.a, "2026-12-01")).toEqual([]);
		saveVisitSlot(db, undefined, slot(f.a), actor);
		saveVisitSkip(db, config, skip(f.a, "2026-12-15"), actor, NOW);
		// Tuesdays: the 8th is the Immacolata, the 15th is already cancelled
		expect(upcomingVisitDays(db, config, f.a, "2026-12-01", 3)).toEqual([
			{ day: "2026-12-01", closed: false, exception: false },
			{ day: "2026-12-08", closed: true, exception: false },
			{ day: "2026-12-15", closed: false, exception: true },
		]);
		expect(upcomingVisitDays(db, config, f.a, "2026-12-02", 1)[0]?.day).toBe("2026-12-08");
	});

	it("goes when its weekly visit changes day or is removed", () => {
		const f = setup();
		const { db, actor } = f;
		const tuesday = saveVisitSlot(db, undefined, slot(f.a), actor);
		const thursday = saveVisitSlot(db, undefined, slot(f.a, { weekday: 4 }), actor);
		saveVisitSkip(db, config, skip(f.a, "2026-10-06"), actor, NOW);
		saveVisitSkip(db, config, skip(f.a, "2026-10-08"), actor, NOW);
		// Tuesday becomes Wednesday: the cancelled Tuesday has nothing to cancel any more
		saveVisitSlot(db, tuesday, slot(f.a, { weekday: 3 }), actor);
		expect(listVisitSkips(db, config).map((s) => s.skippedOn)).toEqual(["2026-10-08"]);
		deleteVisitSlot(db, thursday, actor);
		expect(listVisitSkips(db, config)).toEqual([]);
		// a weekly visit given to another class leaves the first class's exceptions without a visit
		saveVisitSkip(db, config, skip(f.a, "2026-10-07"), actor, NOW);
		saveVisitSlot(db, tuesday, slot(f.b, { weekday: 3 }), actor);
		expect(db.select().from(classVisitSkip).all()).toEqual([]);
	});
});

describe("loans due at the visits", () => {
	it("has a timetable to follow only when asked, for a class that has one", () => {
		const f = setup();
		const { db, actor } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		expect(dueTimetable(db, config, f.a)?.slots).toHaveLength(1);
		expect(dueTimetable(db, config, f.b)).toBeNull();
		expect(dueTimetable(db, config, null)).toBeNull();
		expect(dueTimetable(db, visiting({ dueAt: "rule" }), f.a)).toBeNull();
		expect(dueTimetable(db, visiting({ enabled: false }), f.a)).toBeNull();
		expect(dueTimetable(db, base, f.a)).toBeNull();
	});

	it("gives a loan the day of the class's next visit", () => {
		const f = setup();
		const { db, actor, pupils, items } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		// Friday: the class comes again on Tuesday the 29th
		const r = checkoutItem(
			db,
			config,
			{ patronId: pupils.rossi, itemId: items[0]! },
			actor,
			NOW,
		);
		expect(r).toMatchObject({ ok: true, loan: { dueDate: "2026-09-29" }, infos: [] });
		// on the day of a visit: the next one, a week later
		expect(lend(f, pupils.bianchi, items[1]!, config, at("2026-09-29"))).toBe("2026-10-06");
		// a class without a timetable, a teacher and a library with the visits off keep the rule
		expect(lend(f, pupils.verdi, items[2]!)).toBe("2026-10-12");
		expect(lend(f, f.teacher, items[3]!)).toBe("2026-10-12");
		checkinItem(db, config, items[0]!, actor, NOW);
		expect(lend(f, pupils.rossi, items[0]!, visiting({ dueAt: "rule" }))).toBe("2026-10-12");
		checkinItem(db, config, items[0]!, actor, NOW);
		expect(lend(f, pupils.rossi, items[0]!, base)).toBe("2026-10-12");
	});

	it("counts the visits asked, skips the cancelled ones and stops at the hard due date", () => {
		const f = setup();
		const { db, actor, pupils, items } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		expect(lend(f, pupils.rossi, items[0]!, visiting({ visitsPerLoan: 2 }))).toBe("2026-10-06");
		saveVisitSkip(db, config, skip(f.a, "2026-09-29"), actor, NOW);
		expect(lend(f, pupils.bianchi, items[1]!)).toBe("2026-10-06");
		checkinItem(db, config, items[1]!, actor, NOW);
		const capped = checkoutItem(
			db,
			visiting({}, { hardDueDate: "2026-10-02" }),
			{ patronId: pupils.bianchi, itemId: items[1]! },
			actor,
			NOW,
		);
		expect(capped).toMatchObject({
			ok: true,
			loan: { dueDate: "2026-10-02" },
			infos: [{ code: "hard_due_date_applied", due: "2026-10-02" }],
		});
	});

	it("renews a loan to the class's next visit", () => {
		const f = setup();
		const { db, actor, pupils, items } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		lend(f, pupils.rossi, items[0]!);
		const loanId = db.select({ id: loan.id }).from(loan).get()?.id ?? 0;
		// renewed on the day of the visit it was due at: until the next one
		expect(renewLoan(db, config, { loanId }, actor, at("2026-09-29"))).toMatchObject({
			ok: true,
			dueDate: "2026-10-06",
			renewals: 1,
		});
		// asked again before the next visit: the due date is that visit already, nothing is counted
		expect(renewLoan(db, config, { loanId }, actor, at("2026-09-30"))).toMatchObject({
			ok: true,
			dueDate: "2026-10-06",
			renewals: 1,
		});
		// the early warning of every loan: two visits ahead, renewed the day after
		const far = visiting({ visitsPerLoan: 2 });
		expect(renewLoan(db, far, { loanId }, actor, at("2026-09-30"))).toMatchObject({
			ok: false,
			reason: "renewal_early",
			params: { newDue: "2026-10-13" },
		});
	});
});

describe("due dates brought into line with the visits", () => {
	it("moves each loan that is not late to the nearest visit", () => {
		const f = setup();
		const { db, actor, pupils, items } = f;
		const id = saveVisitSlot(db, undefined, slot(f.a), actor);
		lend(f, pupils.rossi, items[0]!); // due Tuesday 29 September
		lend(f, pupils.bianchi, items[1]!, visiting({ visitsPerLoan: 2 })); // due Tuesday 6 October
		lend(f, pupils.verdi, items[2]!); // another class: 12 October by the rule
		// the visits move to the Thursday: 1 and 8 October are the nearest
		saveVisitSlot(db, id, slot(f.a, { weekday: 4 }), actor);
		expect(dueChangesOf(db, config, f.a, NOW).map(({ from, to }) => ({ from, to }))).toEqual([
			{ from: "2026-09-29", to: "2026-10-01" },
			{ from: "2026-10-06", to: "2026-10-08" },
		]);
		expect(recalcDueDates(db, config, f.a, actor, NOW)).toEqual({ changed: 2 });
		expect(dueOf(db, items[0]!)).toBe("2026-10-01");
		expect(dueOf(db, items[1]!)).toBe("2026-10-08");
		expect(dueOf(db, items[2]!)).toBe("2026-10-12");
		expect(
			db
				.select({ details: loanEvent.details })
				.from(loanEvent)
				.where(eq(loanEvent.type, "due_change"))
				.all(),
		).toEqual([
			{ details: { from: "2026-09-29", to: "2026-10-01" } },
			{ details: { from: "2026-10-06", to: "2026-10-08" } },
		]);
		expect(
			db
				.select({ entityId: auditLog.entityId, details: auditLog.details })
				.from(auditLog)
				.where(eq(auditLog.action, "visits.recalc"))
				.all(),
		).toEqual([{ entityId: String(f.a), details: { changed: 2 } }]);
		// already in line: nothing more to move
		expect(recalcDueDates(db, config, f.a, actor, NOW)).toEqual({ changed: 0 });
	});

	it("goes back to an earlier visit when it is nearer, never before today, and leaves late loans", () => {
		const f = setup();
		const { db, actor, pupils, items } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		const setDue = (itemId: number, patronId: number, due: string): void => {
			lend(f, patronId, itemId);
			db.update(loan).set({ dueDate: due }).where(eq(loan.itemId, itemId)).run();
		};
		setDue(items[0]!, pupils.rossi, "2026-10-08"); // Thursday: Tuesday the 6th is nearer
		setDue(items[1]!, pupils.bianchi, "2026-09-22"); // late already
		expect(dueChangesOf(db, config, f.a, NOW)).toEqual([
			{ loanId: expect.any(Number) as number, from: "2026-10-08", to: "2026-10-06" },
		]);
		// due on the Monday after today: the Tuesday before today is gone, the next one is taken
		db.update(loan).set({ dueDate: "2026-09-28" }).where(eq(loan.itemId, items[0]!)).run();
		expect(dueChangesOf(db, config, f.a, NOW).map((c) => c.to)).toEqual(["2026-09-29"]);
		// a cancelled visit: the one before and the one after are equally near, the later is taken
		saveVisitSkip(db, config, skip(f.a, "2026-10-13"), actor, NOW);
		db.update(loan).set({ dueDate: "2026-10-13" }).where(eq(loan.itemId, items[0]!)).run();
		expect(dueChangesOf(db, config, f.a, NOW).map((c) => c.to)).toEqual(["2026-10-20"]);
		// never past the hard due date
		const capped = visiting({}, { hardDueDate: "2026-10-16" });
		expect(dueChangesOf(db, capped, f.a, NOW).map((c) => c.to)).toEqual(["2026-10-16"]);
	});

	it("is refused while loans are not due at the visits, or the class has no timetable", () => {
		const f = setup();
		const { db, actor } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		expect(problem(() => dueChangesOf(db, config, f.b, NOW))).toBe("notByVisit");
		expect(problem(() => dueChangesOf(db, visiting({ dueAt: "rule" }), f.a, NOW))).toBe(
			"notByVisit",
		);
		expect(problem(() => recalcDueDates(db, base, f.a, actor, NOW))).toBe("notByVisit");
	});
});

describe("the day a late loan enters the notices", () => {
	it("is the class's first visit after the due date", () => {
		const f = setup();
		const { db, actor } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		const from = visitNoticeDays(db, config);
		expect(from?.(f.a, "2026-09-29")).toBe("2026-10-06");
		expect(from?.(f.a, "2026-10-01")).toBe("2026-10-06");
		// asked again: the same answer
		expect(from?.(f.a, "2026-10-01")).toBe("2026-10-06");
		// a class without a timetable and a patron without a class follow `minDays`
		expect(from?.(f.b, "2026-09-29")).toBeNull();
		expect(from?.(null, "2026-09-29")).toBeNull();
		// with loans due by the rule too, as long as the visits are on
		expect(visitNoticeDays(db, visiting({ dueAt: "rule" }))?.(f.a, "2026-09-29")).toBe(
			"2026-10-06",
		);
		expect(visitNoticeDays(db, base)).toBeUndefined();
	});
});

describe("the visits of a day and the register", () => {
	it("lists the visits of the timetable in the order of the clock, none on a closed day", () => {
		const f = setup();
		const { db, actor } = f;
		saveVisitSlot(db, undefined, slot(f.b, { startsAt: "08:15", endsAt: "" }), actor);
		saveVisitSlot(db, undefined, slot(f.a), actor);
		saveVisitSlot(db, undefined, slot(f.a, { weekday: 4 }), actor);
		expect(visitsOfDay(db, config, "2026-09-29")).toEqual([
			{
				classGroupId: f.b,
				classLabel: "3 B",
				startsAt: "08:15",
				endsAt: null,
				moved: false,
				visit: null,
			},
			{
				classGroupId: f.a,
				classLabel: "3 A",
				startsAt: "09:00",
				endsAt: "10:00",
				moved: false,
				visit: null,
			},
		]);
		expect(visitsOfDay(db, config, "2026-09-30")).toEqual([]);
		// the Immacolata, a Tuesday
		expect(visitsOfDay(db, config, "2026-12-08")).toEqual([]);
		saveVisitSkip(
			db,
			config,
			skip(f.b, "2026-09-29", { movedTo: "2026-09-30", movedStartsAt: "10:00" }),
			actor,
			NOW,
		);
		expect(visitsOfDay(db, config, "2026-09-29").map((v) => v.classLabel)).toEqual(["3 A"]);
		expect(visitsOfDay(db, config, "2026-09-30")).toMatchObject([
			{ classLabel: "3 B", startsAt: "10:00", moved: true },
		]);
	});

	it("opens a visit once per class and day, and counts its loans and returns at the close", () => {
		const f = setup();
		const { db, actor, pupils, items } = f;
		saveVisitSlot(db, undefined, slot(f.a), actor);
		// a book out since Friday, brought back at the visit of Tuesday
		lend(f, pupils.rossi, items[0]!);
		const tuesday = at("2026-09-29");
		const visit = openClassVisit(db, config, f.a, actor, tuesday);
		expect(visit).toEqual({
			id: visit.id,
			classGroupId: f.a,
			classLabel: "3 A",
			visitedOn: "2026-09-29",
			openedAt: tuesday.toISOString(),
			closedAt: null,
			loans: 0,
			returns: 0,
		});
		expect(db.select().from(classVisit).get()).toMatchObject({
			schoolYear: "2026/2027",
			openedBy: actor.id,
		});
		checkinItem(db, config, items[0]!, actor, tuesday);
		lend(f, pupils.rossi, items[1]!, config, tuesday);
		lend(f, pupils.bianchi, items[2]!, config, tuesday);
		// another class's loan the same day is not this visit's
		lend(f, pupils.verdi, items[3]!, config, tuesday);
		const closed = closeClassVisit(db, config, visit.id, at("2026-09-29", "09"));
		expect(closed).toMatchObject({
			closedAt: "2026-09-29T09:00:00.000Z",
			loans: 2,
			returns: 1,
		});
		// opened again the same day: the same row, going on
		expect(openClassVisit(db, config, f.a, actor, at("2026-09-29", "10"))).toMatchObject({
			id: visit.id,
			closedAt: null,
			openedAt: tuesday.toISOString(),
		});
		expect(visitsOfDay(db, config, "2026-09-29")[0]?.visit?.id).toBe(visit.id);
		// a class that comes outside the timetable is listed after the others
		const extra = openClassVisit(db, config, f.b, actor, tuesday);
		expect(visitsOfDay(db, config, "2026-09-29")).toMatchObject([
			{ classLabel: "3 A", startsAt: "09:00" },
			{
				classLabel: "3 B",
				startsAt: null,
				endsAt: null,
				moved: false,
				visit: { id: extra.id },
			},
		]);
		expect(problem(() => openClassVisit(db, config, 9999, actor, tuesday))).toBe(
			"VisitNotFoundError",
		);
		expect(problem(() => closeClassVisit(db, config, 9999))).toBe("VisitNotFoundError");
	});

	it("closes the visits of the days gone and lists the register, the latest first", () => {
		const f = setup();
		const { db, actor, pupils, items } = f;
		const tuesday = at("2026-09-29");
		const first = openClassVisit(db, config, f.a, actor, tuesday);
		lend(f, pupils.rossi, items[0]!, config, tuesday);
		// the same day nothing is closed
		expect(closePastVisits(db, config, at("2026-09-29", "20"))).toBe(0);
		const wednesday = at("2026-09-30");
		const second = openClassVisit(db, config, f.b, actor, wednesday);
		expect(closePastVisits(db, config, wednesday)).toBe(1);
		expect(listClassVisits(db)).toMatchObject([
			{ id: second.id, visitedOn: "2026-09-30", closedAt: null, loans: 0 },
			{ id: first.id, visitedOn: "2026-09-29", closedAt: wednesday.toISOString(), loans: 1 },
		]);
		expect(listClassVisits(db, { from: "2026-09-30" }).map((v) => v.id)).toEqual([second.id]);
		expect(listClassVisits(db, { to: "2026-09-29" }).map((v) => v.id)).toEqual([first.id]);
		expect(listClassVisits(db, { limit: 1 }).map((v) => v.id)).toEqual([second.id]);
	});
});

describe("the class at the desk", () => {
	it("lists the pupils by name with the books they have and what came back today", () => {
		const f = setup();
		const { db, actor, pupils, items } = f;
		// Rossi: a book out since Friday, late on the Tuesday after the next
		lend(f, pupils.rossi, items[0]!, base);
		db.update(loan).set({ dueDate: "2026-09-28" }).where(eq(loan.itemId, items[0]!)).run();
		const tuesday = at("2026-09-29");
		// Bianchi: brought one back today and took another
		lend(f, pupils.bianchi, items[1]!, base);
		checkinItem(db, config, items[1]!, actor, tuesday);
		lend(f, pupils.bianchi, items[2]!, base, tuesday);
		// a removed pupil and a teacher are not of the class's visit
		db.update(patron).set({ status: "anonymized" }).where(eq(patron.id, f.teacher)).run();
		const roster = visitRoster(db, config, f.a, tuesday);
		expect(roster).toEqual({
			classGroupId: f.a,
			classLabel: "3 A",
			pupils: [
				{
					id: pupils.bianchi,
					firstName: "Luca",
					lastName: "Bianchi",
					hasPhoto: false,
					returnedToday: 1,
					loans: [
						expect.objectContaining({
							itemId: items[2],
							title: "Il gatto con gli stivali",
							issuedToday: true,
							overdue: false,
						}),
					],
				},
				{
					id: pupils.rossi,
					firstName: "Anna",
					lastName: "Rossi",
					hasPhoto: false,
					returnedToday: 0,
					loans: [
						expect.objectContaining({
							itemId: items[0],
							dueDate: "2026-09-28",
							issuedToday: false,
							overdue: true,
						}),
					],
				},
			],
		});
		expect(visitRoster(db, config, f.b, tuesday).pupils.map((p) => p.lastName)).toEqual([
			"Verdi",
		]);
		expect(problem(() => visitRoster(db, config, 9999, tuesday))).toBe("VisitNotFoundError");
		expect(new VisitNotFoundError("class", 3).id).toBe(3);
	});
});
