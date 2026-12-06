// SPDX-License-Identifier: GPL-3.0-or-later
import type { ComponentProps } from "svelte";
import { page } from "vitest/browser";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import common from "#lib/i18n/it/common.json";
import circulation from "#lib/i18n/it/circulation.json";
import visits from "#lib/i18n/it/visits.json";
import { i18nContext } from "#lib/i18n/context.js";
import { createI18n } from "#lib/i18n/index.js";
import type { VisitSlotRow } from "#lib/server/services/class-visits.js";
import { formatContext } from "#lib/ui/format.js";
import VisitSlotDialog from "./VisitSlotDialog.svelte";

async function context(): Promise<Map<symbol, unknown>> {
	const i18n = createI18n({ it: { common, circulation, visits } });
	await i18n.loadTranslations("it", "/circulation/visits");
	return new Map<symbol, unknown>([...i18nContext(i18n), ...formatContext()]);
}

const classes = [
	{ id: 7, label: "3 A" },
	{ id: 8, label: "4 B" },
];
const slot: VisitSlotRow = {
	id: 31,
	classGroupId: 8,
	classLabel: "4 B",
	weekday: 3,
	startsAt: "10:00",
	endsAt: "11:00",
	everyWeeks: 1,
	startsOn: null,
};

function props(over: Record<string, unknown> = {}): ComponentProps<typeof VisitSlotDialog> {
	return {
		open: true,
		edited: null,
		classes,
		weekStart: "monday" as const,
		weeklyClosedDays: [0, 6],
		onsave: vi.fn().mockResolvedValue({ ok: true }),
		onremove: vi.fn().mockResolvedValue({ ok: true }),
		...over,
	};
}

const field = (id: string): ReturnType<typeof page.getByTestId> =>
	page.getByTestId(`visit-slot-${id}`);

describe("VisitSlotDialog.svelte", () => {
	it("lists the days in the order of the week, marks the weekly closures, starts on an open day", async () => {
		await render(VisitSlotDialog, { props: props(), context: await context() });
		const options = [...(field("weekday").element() as HTMLSelectElement).options].map((o) => [
			o.value,
			o.textContent.trim(),
		]);
		expect(options.map(([v]) => v)).toEqual(["1", "2", "3", "4", "5", "6", "0"]);
		expect(options[5]?.[1]).toBe("Sabato (chiusura settimanale)");
		expect(options[0]?.[1]).toBe("Lunedì");
		await expect.element(field("weekday")).toHaveValue("1");
		await expect.element(field("closed")).not.toBeInTheDocument();
		await field("weekday").selectOptions("0");
		await expect.element(field("closed")).toBeVisible();
	});

	it("asks for the first week when the class comes every few weeks, and sends the visit", async () => {
		const p = props();
		await render(VisitSlotDialog, { props: p, context: await context() });
		await expect.element(field("first")).not.toBeRequired();
		await field("class").selectOptions("7");
		await field("weekday").selectOptions("2");
		await field("starts").fill("09:30");
		await field("every").selectOptions("2");
		await expect.element(field("first")).toBeRequired();
		await expect
			.element(page.getByText("da lì la classe viene ogni 2 settimane", { exact: false }))
			.toBeVisible();
		await field("first").fill("2026-12-08");
		await field("save").click();
		expect(p.onsave).toHaveBeenCalledWith({
			classGroupId: 7,
			weekday: 2,
			startsAt: "09:30",
			endsAt: "",
			everyWeeks: 2,
			startsOn: "2026-12-08",
		});
		await expect.element(page.getByTestId("visit-slot-dialog")).not.toBeInTheDocument();
	});

	it("shows a refusal under its field, or over the buttons, and stays open", async () => {
		const onsave = vi
			.fn()
			.mockResolvedValueOnce({ ok: false, code: "slotTaken" })
			.mockResolvedValueOnce({ ok: false, code: "classUnknown" });
		await render(VisitSlotDialog, {
			props: props({ edited: slot, onsave }),
			context: await context(),
		});
		await field("save").click();
		await expect
			.element(page.getByTestId("field-error-startsAt"))
			.toHaveTextContent("La classe ha già una visita in questo giorno a quest'ora.");
		await field("save").click();
		await expect.element(page.getByTestId("field-error-startsAt")).not.toBeInTheDocument();
		await expect
			.element(field("problem"))
			.toHaveTextContent("La classe non esiste più o è stata archiviata.");
		expect(onsave).toHaveBeenLastCalledWith(expect.objectContaining({ id: 31 }));
		await expect.element(page.getByTestId("visit-slot-dialog")).toBeVisible();
	});

	it("opens an existing visit filled in and deletes it after the confirmation", async () => {
		const p = props({ edited: slot });
		await render(VisitSlotDialog, { props: p, context: await context() });
		await expect.element(field("class")).toHaveValue("8");
		await expect.element(field("weekday")).toHaveValue("3");
		await expect.element(field("starts")).toHaveValue("10:00");
		await expect.element(field("ends")).toHaveValue("11:00");
		await field("delete").click();
		await expect
			.element(page.getByText("Eliminare la visita della 4 B di mercoledì alle 10:00?"))
			.toBeVisible();
		await page.getByTestId("confirm-button").click();
		expect(p.onremove).toHaveBeenCalledWith(31);
		await expect.element(page.getByTestId("visit-slot-dialog")).not.toBeInTheDocument();
	});
});
