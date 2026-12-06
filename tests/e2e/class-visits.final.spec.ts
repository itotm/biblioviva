// SPDX-License-Identifier: GPL-3.0-or-later
// The visits of the classes (step 9.70, Q170–Q176), run once after the other specs (project
// `final`): the switch is shared configuration. Off, there is no tab, no page and no box, and the
// desk ignores `?visit=`. On, the administrator writes a weekly visit, cancels one and puts it
// back; the calendar and the dashboard show the visits; the desk opens on the class, a click on a
// pupil chooses them, the loan is due at the class's next visit, "Chiudi visita" writes the
// register; the phone-sized window shows the same desk. Off again, everything goes.
// The days of the visits depend on the day of the run: the spec reads the next days of the class
// from the application (the choices of "Annulla o sposta una visita") and never computes them; the
// exact dates are pinned by the unit tests of `class-visits.ts`.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectAxeClean } from "./helpers/axe.js";
import { createBook, createPatron, dayFromToday, seededClassId } from "./helpers/data.js";
import { deskScan } from "./helpers/desk.js";
import { waitForHydration } from "./helpers/hydration.js";

const CLASS = seededClassId(5, "D");
const CLASS_LABEL = "5 D";
/** A time no seeded visit has. */
const STARTS = "14:30";

async function open(page: Page, path: string): Promise<void> {
	await page.goto(path);
	await waitForHydration(page);
}

/** The switch of the visits and where the loans fall due, on the settings page of the loans. */
async function setVisits(page: Page, on: boolean, dueAt: "rule" | "visit"): Promise<void> {
	await open(page, "/admin/config/circulation");
	await page.getByTestId("setting-circulation.classVisits.enabled").setChecked(on);
	await page.getByTestId("setting-circulation.classVisits.dueAt").selectOption(dueAt);
	await page.getByTestId("section-save").click();
	await expect(page.getByRole("status").first()).toBeVisible();
	await page.reload();
	await waitForHydration(page);
	await expect(page.getByTestId("setting-circulation.classVisits.enabled")).toBeChecked({
		checked: on,
	});
}

const mySlot = (page: Page): Locator =>
	page.locator(`[data-testid="visit-slot"][data-class="${String(CLASS)}"]`).filter({
		hasText: STARTS,
	});

/** A day as the desk writes a due date (`fmt.day(iso, "medium")` in the Italian of the tests). */
const mediumDay = (iso: string): string =>
	new Intl.DateTimeFormat("it", { dateStyle: "medium", timeZone: "UTC" }).format(
		new Date(`${iso}T12:00:00Z`),
	);

test.describe.serial("the visits of the classes", () => {
	test("are off by default, and leave nothing when switched off again", async ({ page }) => {
		test.setTimeout(180_000);
		const pupil = await createPatron(page, "Visitabile", "student", ["5", "D"]);
		const book = await createBook(page, "Libro della visita", 1);
		const [copy] = book.barcodes as [string];

		// off: no tab, no page, no box on the desk; the desk ignores the class of the address
		await open(page, "/circulation/checkout");
		await expect(page.getByTestId("desk-tabs")).toBeVisible();
		await expect(page.getByTestId("desk-tab-visits")).toHaveCount(0);
		await expect(page.getByTestId("visits-today")).toHaveCount(0);
		expect((await page.goto("/circulation/visits"))?.status()).toBe(404);
		await open(page, `/circulation/checkout?visit=${String(CLASS)}`);
		await expect(page.getByTestId("today-activity")).toBeVisible();
		await expect(page.getByTestId("visit-banner")).toHaveCount(0);
		await expect(page.getByTestId("visit-roster")).toHaveCount(0);
		await open(page, "/calendar");
		await expect(page.getByTestId("calendar-settings")).toBeVisible();
		await expect(page.getByTestId("calendar-visits")).toHaveCount(0);

		await setVisits(page, true, "visit");
		try {
			// --- the administrator writes a weekly visit of the class
			await open(page, "/circulation/visits");
			await expect(page.getByTestId("desk-tab-visits")).toBeVisible();
			await expect(page.getByTestId("visits-today")).toBeVisible();
			await page.getByTestId("visit-slot-new").click();
			const slotDialog = page.getByTestId("visit-slot-dialog");
			await slotDialog.getByTestId("visit-slot-class").selectOption(String(CLASS));
			await slotDialog.getByTestId("visit-slot-weekday").selectOption("3");
			await slotDialog.getByTestId("visit-slot-starts").fill(STARTS);
			await slotDialog.getByTestId("visit-slot-ends").fill("15:30");
			await slotDialog.getByTestId("visit-slot-save").click();
			await expect(slotDialog).toBeHidden();
			await expect(mySlot(page)).toHaveCount(1);
			await expect(mySlot(page)).toContainText(CLASS_LABEL);

			// the same visit twice is refused under its field
			await page.getByTestId("visit-slot-new").click();
			await slotDialog.getByTestId("visit-slot-class").selectOption(String(CLASS));
			await slotDialog.getByTestId("visit-slot-weekday").selectOption("3");
			await slotDialog.getByTestId("visit-slot-starts").fill(STARTS);
			await slotDialog.getByTestId("visit-slot-save").click();
			await expect(slotDialog.getByTestId("field-error-startsAt")).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(slotDialog).toBeHidden();
			await expectAxeClean(page);

			// --- the next days of the class, as the application lists them: the first open one
			// after today is the due date of a loan made today; a later one is cancelled, then put back
			await page.getByTestId("visit-exception-new").click();
			const exceptionDialog = page.getByTestId("visit-exception-dialog");
			await exceptionDialog.getByTestId("visit-exception-class").selectOption(String(CLASS));
			const options = exceptionDialog.locator(
				'[data-testid="visit-exception-day"] option:not([value=""])',
			);
			await expect(options.first()).toBeAttached();
			const today = dayFromToday(0);
			const days = await options.evaluateAll((list) =>
				list.map((o) => ({
					day: (o as HTMLOptionElement).value,
					plain: !(o.textContent ?? "").includes("("),
				})),
			);
			const coming = days.filter((d) => d.plain && d.day > today);
			const [next, later] = coming;
			if (next === undefined || later === undefined) {
				throw new Error("the class has fewer than two visits to come");
			}
			await exceptionDialog.getByTestId("visit-exception-day").selectOption(later.day);
			await exceptionDialog.getByTestId("visit-exception-cancel").check();
			await exceptionDialog.getByTestId("visit-exception-reason").fill("Uscita didattica");
			await exceptionDialog.getByTestId("visit-exception-save").click();
			await expect(exceptionDialog).toBeHidden();
			const exception = page
				.getByTestId("visits-exceptions")
				.locator(`[data-testid="visit-exception"][data-class="${String(CLASS)}"]`)
				.filter({ hasText: "Uscita didattica" });
			await expect(exception).toHaveCount(1);

			// the calendar shows the timetable to everyone, and the cancelled visit under its month
			await open(page, "/calendar");
			await expect(page.getByTestId("calendar-visits")).toBeVisible();
			await expect(
				page
					.getByTestId("calendar-visits")
					.locator(`[data-class="${String(CLASS)}"]`)
					.first(),
			).toBeVisible();
			await expect(
				page
					.getByTestId(`visits-${later.day.slice(0, 7)}`)
					.filter({ hasText: "Uscita didattica" }),
			).toBeVisible();

			await open(page, "/circulation/visits");
			await exception.getByTestId("visit-exception-remove").click();
			await page.getByTestId("confirm-button").click();
			await expect(exception).toHaveCount(0);

			// --- the visit at the desk: from "Visite di oggi", by its row or as another class
			const row = page.locator(`[data-testid="visit-today"][data-class="${String(CLASS)}"]`);
			const other = page.locator(
				`[data-testid="visit-other-class"] option[value="${String(CLASS)}"]`,
			);
			await expect(row.or(other).first()).toBeAttached();
			if ((await row.count()) > 0) {
				await row.first().getByTestId("visit-open").click();
			} else {
				await page.getByTestId("visit-other-class").selectOption(String(CLASS));
				await page.getByTestId("visit-other-open").click();
			}
			await expect(page).toHaveURL(
				new RegExp(`/circulation/checkout\\?visit=${String(CLASS)}$`),
			);
			await waitForHydration(page);
			const banner = page.getByTestId("visit-banner");
			await expect(banner).toHaveAttribute("data-class", String(CLASS));
			await expect(page.getByTestId("visit-title")).toContainText(CLASS_LABEL);
			// the box of today's visits gives way to the pupils
			await expect(page.getByTestId("visits-today")).toHaveCount(0);
			const pupilButton = page.locator(
				`[data-testid="visit-pupil"][data-patron="${String(pupil.id)}"]`,
			);
			await expect(pupilButton).toContainText("Visitabile");
			await expectAxeClean(page);

			// a click on the pupil is the card read; the loan is due at the class's next visit
			await pupilButton.click();
			await expect(page.getByTestId("desk-patron-name")).toHaveText("Visitabile");
			await expect(pupilButton).toHaveAttribute("aria-current", "true");
			await deskScan(page, copy);
			await expect(page.getByTestId("desk-message").first()).toHaveAttribute(
				"data-code",
				"lent",
			);
			await expect(page.getByTestId("desk-session-list")).toContainText("Libro della visita");
			await expect(page.getByTestId("desk-session-list")).toContainText(mediumDay(next.day));
			await expect(pupilButton.getByTestId("visit-pupil-taken")).toBeVisible();
			// "Fine" goes back to the pupils: the visit stays on
			await page.getByTestId("desk-finish").click();
			await expect(page.getByTestId("desk-patron-name")).toHaveCount(0);
			await expect(banner).toBeVisible();
			await expect(pupilButton.getByTestId("visit-pupil-taken")).toBeVisible();

			// the list for the teacher: the class's loans that are late or due today
			const printHref = await page.getByTestId("visit-print").getAttribute("href");
			expect(printHref).toContain(`groups=g${String(CLASS)}`);
			expect(printHref).toContain("dueToday=1");
			expect((await page.request.get(printHref ?? "")).status()).toBe(200);

			// the phone-sized window: the banner and the pupils, nothing past the right edge
			await page.setViewportSize({ width: 412, height: 915 });
			await expect(banner).toBeVisible();
			await expect(pupilButton).toBeVisible();
			expect(
				await page.evaluate(
					() =>
						document.documentElement.scrollWidth <=
						document.documentElement.clientWidth,
				),
			).toBe(true);
			await page.setViewportSize({ width: 1280, height: 800 });

			// "Chiudi visita": the plain desk again, the visit closed with its loan
			await page.getByTestId("visit-close").click();
			await expect(page).toHaveURL(/\/circulation\/checkout$/);
			await expect(banner).toHaveCount(0);
			const closed = page.locator(
				`[data-testid="visit-today"][data-class="${String(CLASS)}"][data-state="closed"]`,
			);
			await expect(closed.first()).toBeVisible();

			// the register, and the dashboard on a day a class comes
			await open(page, "/circulation/visits");
			await expect(page.getByTestId("visits-register")).toContainText(CLASS_LABEL);
			await page.getByTestId("visit-due-align").click();
			await page.getByTestId("visit-due-class").selectOption(String(CLASS));
			await expect(page.getByTestId("visit-due-count")).toBeVisible();
			await page.keyboard.press("Escape");
			await open(page, "/");
			await expect(
				page
					.getByTestId("visits-today")
					.locator(`[data-class="${String(CLASS)}"]`)
					.first(),
			).toBeVisible();

			// the overdue notices say when a class with visits enters them
			await open(page, "/circulation/overdues");
			await expect(page.getByTestId("overdues-visits-hint")).toBeVisible();
		} finally {
			// the weekly visit of the test goes, then the switch
			await open(page, "/circulation/visits");
			if ((await mySlot(page).count()) > 0) {
				await mySlot(page).getByTestId("visit-slot-edit").click();
				await page.getByTestId("visit-slot-delete").click();
				await page.getByTestId("confirm-button").click();
				await expect(mySlot(page)).toHaveCount(0);
			}
			await setVisits(page, false, "rule");
		}

		// off again: as before
		await open(page, "/circulation/checkout");
		await expect(page.getByTestId("desk-tab-visits")).toHaveCount(0);
		await expect(page.getByTestId("visits-today")).toHaveCount(0);
		expect((await page.goto("/circulation/visits"))?.status()).toBe(404);
		await open(page, "/circulation/overdues");
		await expect(page.getByTestId("overdues-visits-hint")).toHaveCount(0);
	});
});
