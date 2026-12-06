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
import type { VisitProblem } from "#lib/server/services/class-visits.js";
import { formatContext } from "#lib/ui/format.js";
import VisitDueDialog from "./VisitDueDialog.svelte";

async function context(): Promise<Map<symbol, unknown>> {
	const i18n = createI18n({ it: { common, circulation, visits } });
	await i18n.loadTranslations("it", "/circulation/visits");
	return new Map<symbol, unknown>([...i18nContext(i18n), ...formatContext()]);
}

const classes = [
	{ id: 7, label: "3 A" },
	{ id: 8, label: "4 B" },
	{ id: 9, label: "5 C" },
];
const CHANGES: Record<number, { ok: true; count: number } | { ok: false; code: VisitProblem }> = {
	7: { ok: true, count: 3 },
	8: { ok: true, count: 0 },
	9: { ok: false, code: "notByVisit" },
};

function props(over: Record<string, unknown> = {}): ComponentProps<typeof VisitDueDialog> {
	return {
		open: true,
		classes,
		changesOf: vi.fn((id: number) => ({ current: CHANGES[id] })),
		onapply: vi.fn().mockResolvedValue({ ok: true, changed: 3 }),
		...over,
	};
}

const confirm = (): ReturnType<typeof page.getByTestId> => page.getByTestId("confirm-button");

describe("VisitDueDialog.svelte", () => {
	it("says how many loans would move before anything is written, then aligns them", async () => {
		const p = props();
		await render(VisitDueDialog, { props: p, context: await context() });
		await expect.element(confirm()).toBeDisabled();
		await page.getByTestId("visit-due-class").selectOptions("7");
		await expect
			.element(page.getByTestId("visit-due-count"))
			.toHaveTextContent("3 prestiti cambiano scadenza.");
		expect(p.onapply).not.toHaveBeenCalled();
		await confirm().click();
		expect(p.onapply).toHaveBeenCalledWith(7);
		await expect.element(page.getByTestId("visit-due-dialog")).not.toBeInTheDocument();
	});

	it("has nothing to confirm when no loan would move or the class cannot be aligned", async () => {
		await render(VisitDueDialog, { props: props(), context: await context() });
		await page.getByTestId("visit-due-class").selectOptions("8");
		await expect
			.element(page.getByTestId("visit-due-count"))
			.toHaveTextContent("Nessuna scadenza da cambiare per questa classe.");
		await expect.element(confirm()).toBeDisabled();
		await page.getByTestId("visit-due-class").selectOptions("9");
		await expect
			.element(page.getByTestId("visit-due-problem"))
			.toHaveTextContent(
				"Le scadenze non si allineano: i prestiti non scadono alle visite, o la classe non ha visite in orario.",
			);
		await expect.element(confirm()).toBeDisabled();
	});

	it("stays open with the refusal when the change is refused", async () => {
		const p = props({ onapply: vi.fn().mockResolvedValue({ ok: false, code: "notByVisit" }) });
		await render(VisitDueDialog, { props: p, context: await context() });
		await page.getByTestId("visit-due-class").selectOptions("7");
		await confirm().click();
		await expect.element(page.getByTestId("visit-due-problem")).toBeVisible();
		await expect.element(page.getByTestId("visit-due-dialog")).toBeVisible();
		await expect.element(confirm()).toBeDisabled();
	});
});
