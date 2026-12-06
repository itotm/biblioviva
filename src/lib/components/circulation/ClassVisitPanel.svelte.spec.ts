// SPDX-License-Identifier: GPL-3.0-or-later
import { page } from "vitest/browser";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import circulation from "#lib/i18n/it/circulation.json";
import common from "#lib/i18n/it/common.json";
import { i18nContext } from "#lib/i18n/context.js";
import { createI18n } from "#lib/i18n/index.js";
import type { RosterLoan, RosterPupil, VisitRoster } from "#lib/server/services/class-visits.js";
import type { Href } from "#lib/ui/href.js";
import ClassVisitPanel from "./ClassVisitPanel.svelte";
import ClassVisitRoster from "./ClassVisitRoster.svelte";

async function context(): Promise<Map<symbol, unknown>> {
	const i18n = createI18n({ it: { common, circulation } });
	await i18n.loadTranslations("it");
	return i18nContext(i18n);
}

let nextLoan = 1;
function loan(over: Partial<RosterLoan> = {}): RosterLoan {
	const id = nextLoan++;
	return {
		loanId: id,
		itemId: id,
		barcode: `2026-A${String(id).padStart(4, "0")}`,
		title: `Libro ${String(id)}`,
		dueDate: "2026-12-10",
		overdue: false,
		issuedToday: false,
		...over,
	};
}

function pupil(id: number, lastName: string, over: Partial<RosterPupil> = {}): RosterPupil {
	return {
		id,
		firstName: "Anna",
		lastName,
		hasPhoto: false,
		loans: [],
		returnedToday: 0,
		...over,
	};
}

/** Four pupils: one late, one who brought a book back and took another, one with nothing, one on time. */
const roster: VisitRoster = {
	classGroupId: 3,
	classLabel: "3 A",
	pupils: [
		pupil(11, "Bianchi", { loans: [loan({ overdue: true, dueDate: "2026-11-20" })] }),
		pupil(12, "Conti", { loans: [loan({ issuedToday: true })], returnedToday: 1 }),
		pupil(13, "Esposito"),
		pupil(14, "Rossi", { loans: [loan(), loan({ overdue: true })] }),
	],
};

const printHref = "/print/overdues?groups=g3&minDays=0&dueToday=1" as Href;
const deskHref = "/circulation/checkout" as Href;

describe("ClassVisitPanel.svelte", () => {
	it("counts the pupils, the books to bring back (not the ones lent today) and the late ones", async () => {
		const onclose = vi.fn();
		await render(ClassVisitPanel, {
			props: { roster, printHref, deskHref, onclose },
			context: await context(),
		});
		await expect
			.element(page.getByTestId("visit-title"))
			.toHaveTextContent("Visita della classe 3 A");
		await expect.element(page.getByTestId("visit-count-pupils")).toHaveTextContent("4 alunni");
		await expect
			.element(page.getByTestId("visit-count-to-bring"))
			.toHaveTextContent("3 libri da riportare");
		await expect
			.element(page.getByTestId("visit-count-late"))
			.toHaveTextContent("2 in ritardo");
		const print = page.getByTestId("visit-print");
		await expect.element(print).toHaveAttribute("href", printHref);
		await expect.element(print).toHaveAttribute("target", "_blank");
		await page.getByTestId("visit-close").click();
		expect(onclose).toHaveBeenCalledOnce();
	});

	it("shows no late count when every book is on time, and the close button waits while closing", async () => {
		await render(ClassVisitPanel, {
			props: {
				roster: { ...roster, pupils: [pupil(1, "Neri", { loans: [loan()] })] },
				printHref,
				deskHref,
				closing: true,
				onclose: vi.fn(),
			},
			context: await context(),
		});
		await expect.element(page.getByTestId("visit-count-pupils")).toHaveTextContent("1 alunno");
		await expect
			.element(page.getByTestId("visit-count-to-bring"))
			.toHaveTextContent("1 libro da riportare");
		await expect.element(page.getByTestId("visit-count-late")).not.toBeInTheDocument();
		await expect.element(page.getByTestId("visit-close")).toBeDisabled();
	});

	it("says that the class does not exist or is archived, with the way back to the desk", async () => {
		await render(ClassVisitPanel, {
			props: { failure: "notFound", printHref: null, deskHref, onclose: vi.fn() },
			context: await context(),
		});
		await expect
			.element(page.getByTestId("visit-failed"))
			.toMatchTextContent("La classe di questa visita non esiste o è archiviata.");
		await expect.element(page.getByTestId("visit-back")).toHaveAttribute("href", deskHref);
		await expect.element(page.getByTestId("visit-banner")).not.toBeInTheDocument();
	});
});

describe("ClassVisitRoster.svelte", () => {
	it("lists the pupils surname first with their marks, always as text", async () => {
		await render(ClassVisitRoster, {
			props: { pupils: roster.pupils, onselect: vi.fn() },
			context: await context(),
		});
		const buttons = page.getByTestId("visit-pupil");
		expect(buttons.all()).toHaveLength(4);
		await expect.element(buttons.nth(0)).toMatchTextContent(/^Bianchi Anna /);

		const late = page.getByTestId("visit-pupil").filter({ hasText: "Bianchi" });
		await expect
			.element(late.getByTestId("visit-pupil-to-bring"))
			.toHaveTextContent("1 da riportare");
		await expect
			.element(late.getByTestId("visit-pupil-late"))
			.toHaveTextContent("1 in ritardo");

		// brought one back and took the next: nothing left to bring back
		const conti = page.getByTestId("visit-pupil").filter({ hasText: "Conti" });
		await expect
			.element(conti.getByTestId("visit-pupil-returned"))
			.toHaveTextContent("restituito oggi");
		await expect
			.element(conti.getByTestId("visit-pupil-taken"))
			.toHaveTextContent("preso oggi");
		await expect.element(conti.getByTestId("visit-pupil-to-bring")).not.toBeInTheDocument();
		await expect.element(conti.getByTestId("visit-pupil-late")).not.toBeInTheDocument();

		const esposito = page.getByTestId("visit-pupil").filter({ hasText: "Esposito" });
		await expect
			.element(esposito.getByTestId("visit-pupil-nothing"))
			.toHaveTextContent("niente da riportare");

		const rossi = page.getByTestId("visit-pupil").filter({ hasText: "Rossi" });
		await expect
			.element(rossi.getByTestId("visit-pupil-to-bring"))
			.toHaveTextContent("2 da riportare");
		await expect
			.element(rossi.getByTestId("visit-pupil-late"))
			.toHaveTextContent("1 in ritardo");
	});

	it("chooses the pupil on a click and marks the one at the desk", async () => {
		const onselect = vi.fn();
		await render(ClassVisitRoster, {
			props: { pupils: roster.pupils, current: 13, onselect },
			context: await context(),
		});
		const current = page.getByTestId("visit-pupil").filter({ hasText: "Esposito" });
		await expect.element(current).toHaveAttribute("aria-current", "true");
		await expect
			.element(current.getByTestId("visit-pupil-current"))
			.toHaveTextContent("al banco");
		const other = page.getByTestId("visit-pupil").filter({ hasText: "Rossi" });
		await expect.element(other).not.toHaveAttribute("aria-current");
		expect(page.getByTestId("visit-pupil-current").all()).toHaveLength(1);

		await other.click();
		expect(onselect).toHaveBeenCalledExactlyOnceWith(14);
	});

	it("says so when the class has no pupils", async () => {
		await render(ClassVisitRoster, {
			props: { pupils: [], onselect: vi.fn() },
			context: await context(),
		});
		await expect
			.element(page.getByTestId("visit-roster"))
			.toMatchTextContent("Nessun alunno in questa classe.");
		await expect.element(page.getByTestId("visit-pupil")).not.toBeInTheDocument();
	});
});
