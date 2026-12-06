// SPDX-License-Identifier: GPL-3.0-or-later
// The visit of a class at the checkout desk (step 9.70). The class comes from the address
// (`?visit=<id>`, read through the getter the desk gives): the visit is opened once per class (one
// row of the register per class and day, opened again when the desk comes back to it), the pupils
// are read again after every operation of the desk (`refresh`), "Chiudi visita" counts the loans
// and the returns of the visit and goes back to the plain desk. Created while the page starts.
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";
import { closeVisit, getVisitRoster, openVisit } from "#lib/remote/class-visits.remote.js";
import type { ClassVisitRow } from "#lib/server/services/class-visits.js";
import type { Href } from "#lib/ui/href.js";
import { toaster } from "#lib/ui/toaster.js";
import type { Translate } from "./desk-message.js";

/** Why the pupils cannot be shown: the class does not exist or is archived, or another error. */
export type VisitFailure = "notFound" | "error";

export class DeskVisit {
	readonly #classGroupId: () => number | null;
	readonly #t: Translate;
	/** The row of the register of the visit, once opened. */
	#row: ClassVisitRow | null = null;
	/** The class the visit was opened for: the effect opens it once per class. */
	#openedFor: number | null = null;
	/** "Chiudi visita" is waiting for the server. */
	closing = $state(false);
	/** The pupils of the class, while a visit goes on. */
	readonly roster = $derived.by(() => {
		const classGroupId = this.#classGroupId();
		return classGroupId === null ? null : getVisitRoster({ classGroupId });
	});

	constructor(ctx: { classGroupId: () => number | null; t: Translate }) {
		this.#classGroupId = ctx.classGroupId;
		this.#t = ctx.t;
		$effect(() => {
			const classGroupId = this.#classGroupId();
			if (classGroupId === null) {
				this.#openedFor = null;
				this.#row = null;
				return;
			}
			if (classGroupId === this.#openedFor) {
				return;
			}
			this.#openedFor = classGroupId;
			this.#row = null;
			openVisit({ classGroupId }).then(
				(row) => {
					if (this.#openedFor === classGroupId) {
						this.#row = row;
					}
				},
				() => {
					// a class that does not exist or is archived: the roster fails too and says so;
					// "Chiudi visita" tries the opening again
				},
			);
		});
	}

	/** The class's loans that are late or due today, printed for the teacher. */
	get printHref(): Href | null {
		const classGroupId = this.#classGroupId();
		return classGroupId === null
			? null
			: resolve(`print/overdues?groups=g${String(classGroupId)}&minDays=0&dueToday=1`);
	}

	/** The plain desk, without the visit. */
	readonly deskHref: Href = resolve("circulation/checkout");

	get failure(): VisitFailure | null {
		const error: unknown = this.roster?.error;
		if (!error) {
			return null;
		}
		return typeof error === "object" && "status" in error && error.status === 404
			? "notFound"
			: "error";
	}

	/** Reads the pupils again: after a loan, a return, an undo, a renewal. */
	refresh(): void {
		const classGroupId = this.#classGroupId();
		if (classGroupId !== null) {
			void getVisitRoster({ classGroupId }).refresh();
		}
	}

	/** Closes the visit, says what it counted and goes back to the plain desk. */
	async close(): Promise<void> {
		const classGroupId = this.#classGroupId();
		if (classGroupId === null || this.closing) {
			return;
		}
		this.closing = true;
		try {
			const row = this.#row ?? (await openVisit({ classGroupId }));
			const done = await closeVisit({ id: row.id });
			toaster.success({
				title: this.#t("circulation.visits.desk.closed", {
					label: done.classLabel,
					loans: done.loans,
					returns: done.returns,
				}),
			});
			await goto(resolve("circulation/checkout"));
		} catch {
			toaster.error({ title: this.#t("common.status.error") });
		} finally {
			this.closing = false;
		}
	}
}
