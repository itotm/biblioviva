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
import type { UpcomingVisitDay, VisitSkipRow } from "#lib/server/services/class-visits.js";
import { formatContext } from "#lib/ui/format.js";
import VisitExceptionDialog from "./VisitExceptionDialog.svelte";

async function context(): Promise<Map<symbol, unknown>> {
	const i18n = createI18n({ it: { common, circulation, visits } });
	await i18n.loadTranslations("it", "/circulation/visits");
	return new Map<symbol, unknown>([...i18nContext(i18n), ...formatContext()]);
}

const classes = [
	{ id: 7, label: "3 A" },
	{ id: 8, label: "4 B" },
];
const days: UpcomingVisitDay[] = [
	{ day: "2026-12-08", closed: true, exception: false },
	{ day: "2026-12-15", closed: false, exception: true },
	{ day: "2026-12-22", closed: false, exception: false },
];
const skips: VisitSkipRow[] = [
	{
		id: 4,
		classGroupId: 7,
		classLabel: "3 A",
		skippedOn: "2026-12-15",
		movedTo: "2026-12-16",
		movedStartsAt: "11:00",
		reason: "Gita",
	},
];

function props(over: Record<string, unknown> = {}): ComponentProps<typeof VisitExceptionDialog> {
	return {
		open: true,
		classes,
		today: "2026-12-06",
		skips,
		daysOf: vi.fn((id: number) => ({ current: id === 7 ? days : [] })),
		onsave: vi.fn().mockResolvedValue({ ok: true }),
		...over,
	};
}

const field = (id: string): ReturnType<typeof page.getByTestId> =>
	page.getByTestId(`visit-exception-${id}`);

describe("VisitExceptionDialog.svelte", () => {
	it("offers the next visits of the class, the closed days and the exceptions marked", async () => {
		const p = props();
		await render(VisitExceptionDialog, { props: p, context: await context() });
		await expect.element(field("day")).toBeDisabled();
		await field("class").selectOptions("8");
		await expect.element(field("no-days")).toBeVisible();
		await field("class").selectOptions("7");
		expect(p.daysOf).toHaveBeenCalledWith(7);
		const labels = [...(field("day").element() as HTMLSelectElement).options]
			.slice(1)
			.map((o) => o.textContent.trim());
		expect(labels).toEqual([
			"Martedì 8 dicembre (chiusura)",
			"Martedì 15 dicembre (già annullata o spostata)",
			"Martedì 22 dicembre",
		]);
	});

	it("cancels a visit: no new day is sent even when one was typed", async () => {
		const p = props();
		await render(VisitExceptionDialog, { props: p, context: await context() });
		await field("class").selectOptions("7");
		await field("day").selectOptions("2026-12-22");
		await field("move").click();
		await field("moved-to").fill("2026-12-23");
		await field("cancel").click();
		await expect.element(field("moved-to")).not.toBeInTheDocument();
		await field("reason").fill("Assemblea");
		await field("save").click();
		expect(p.onsave).toHaveBeenCalledWith({
			classGroupId: 7,
			skippedOn: "2026-12-22",
			movedTo: "",
			movedStartsAt: "",
			reason: "Assemblea",
		});
		await expect.element(page.getByTestId("visit-exception-dialog")).not.toBeInTheDocument();
	});

	it("shows the present choice of a day that already has an exception, to be written again", async () => {
		const p = props({
			onsave: vi
				.fn()
				.mockResolvedValueOnce({ ok: false, code: "closedDay" })
				.mockResolvedValueOnce({ ok: true }),
		});
		await render(VisitExceptionDialog, { props: p, context: await context() });
		await field("class").selectOptions("7");
		await field("day").selectOptions("2026-12-15");
		await expect.element(field("overwrite")).toBeVisible();
		await expect.element(field("move")).toBeChecked();
		await expect.element(field("moved-to")).toHaveValue("2026-12-16");
		await expect.element(field("moved-at")).toHaveValue("11:00");
		await expect.element(field("reason")).toHaveValue("Gita");
		await field("save").click();
		await expect
			.element(page.getByTestId("field-error-movedTo"))
			.toHaveTextContent("In questo giorno la biblioteca è chiusa.");
		await field("moved-to").fill("2026-12-17");
		await field("save").click();
		expect(p.onsave).toHaveBeenLastCalledWith({
			classGroupId: 7,
			skippedOn: "2026-12-15",
			movedTo: "2026-12-17",
			movedStartsAt: "11:00",
			reason: "Gita",
		});
		await expect.element(page.getByTestId("visit-exception-dialog")).not.toBeInTheDocument();
	});
});
