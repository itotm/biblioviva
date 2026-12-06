<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- A weekly visit of a class (step 9.70): the class, the day of the week (in the order of the
     library's week, the weekly closed days marked), the start and the optional end time, how often
     the class comes and its first week (required when it comes every few weeks); "Elimina" when an
     existing visit is edited. The page passes the saving and the removal, so the form stands on its
     own; a refusal of the server shows under the field it concerns. -->
<script lang="ts">
	import { untrack } from "svelte";
	import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
	import { useI18n } from "#lib/i18n/context.js";
	import type { VisitProblem, VisitSlotRow } from "#lib/server/services/class-visits.js";
	import { weekOrder, type WeekStart } from "#lib/shared/calendar-core.js";
	import { MAX_EVERY_WEEKS, type VisitSlotInput } from "#lib/shared/class-visits.js";
	import Alert from "#lib/ui/Alert.svelte";
	import Button from "#lib/ui/Button.svelte";
	import Field from "#lib/ui/Field.svelte";
	import { useFormat } from "#lib/ui/format.js";
	import Grid from "#lib/ui/Grid.svelte";
	import Hint from "#lib/ui/Hint.svelte";
	import { icons } from "#lib/ui/icons.js";
	import Input from "#lib/ui/Input.svelte";
	import Modal from "#lib/ui/Modal.svelte";
	import Row from "#lib/ui/Row.svelte";
	import Select from "#lib/ui/Select.svelte";
	import { toaster } from "#lib/ui/toaster.js";

	type Result = { ok: true } | { ok: false; code: VisitProblem };

	interface Props {
		open?: boolean;
		/** The weekly visit being edited; null for a new one. */
		edited: VisitSlotRow | null;
		classes: readonly { id: number; label: string }[];
		weekStart: WeekStart;
		/** 0 = Sunday … 6 = Saturday (`calendar.weeklyClosedDays`). */
		weeklyClosedDays: readonly number[];
		onsave: (input: VisitSlotInput & { id?: number }) => Promise<Result>;
		onremove: (id: number) => Promise<unknown>;
	}

	let {
		open = $bindable(false),
		edited,
		classes,
		weekStart,
		weeklyClosedDays,
		onsave,
		onremove,
	}: Props = $props();
	const i18n = useI18n();
	const fmt = useFormat();
	const SaveIcon = icons.save;
	const DeleteIcon = icons.delete;
	const t = (key: string, params?: Record<string, unknown>): string =>
		i18n.t(`visits.slot.${key}`, params);

	/** Where each refusal shows: under its field, or over the buttons. */
	const FIELD_OF: Partial<Record<VisitProblem, "startsAt" | "endsAt" | "startsOn">> = {
		endBeforeStart: "endsAt",
		firstWeekRequired: "startsOn",
		slotTaken: "startsAt",
	};

	// 2026-09-20 is a Sunday
	const dayName = (weekday: number): string =>
		fmt.day(`2026-09-${String(20 + weekday)}`, { weekday: "long" });
	/** The name at the head of a choice: "Lunedì". */
	const cap = (text: string): string =>
		text.charAt(0).toLocaleUpperCase(fmt.locale) + text.slice(1);
	const days = $derived(
		weekOrder(weekStart).map((weekday) => ({
			weekday,
			closed: weeklyClosedDays.includes(weekday),
		})),
	);
	const everyChoices = Array.from({ length: MAX_EVERY_WEEKS }, (_, i) => i + 1);

	let classId = $state("");
	let weekday = $state("");
	let startsAt = $state("");
	let endsAt = $state("");
	let everyWeeks = $state("1");
	let startsOn = $state("");
	let problem = $state<VisitProblem | null>(null);
	let saving = $state(false);
	let confirmDelete = $state(false);

	const every = $derived(Number(everyWeeks));
	const closedChosen = $derived(weekday !== "" && weeklyClosedDays.includes(Number(weekday)));
	const fieldError = (field: "startsAt" | "endsAt" | "startsOn"): string[] =>
		problem !== null && FIELD_OF[problem] === field ? [i18n.t(`visits.errors.${problem}`)] : [];
	const formError = $derived(
		problem !== null && FIELD_OF[problem] === undefined
			? i18n.t(`visits.errors.${problem}`)
			: null,
	);

	// every opening starts from the visit edited, or from an empty one on the first open day of
	// the week; only the opening does: the page reloaded after a save must not wipe the form
	let wasOpen = false;
	$effect(() => {
		if (open && !wasOpen) {
			untrack(() => {
				classId = edited ? String(edited.classGroupId) : "";
				weekday = String(
					edited?.weekday ??
						days.find((d) => !d.closed)?.weekday ??
						days[0]?.weekday ??
						1,
				);
				startsAt = edited?.startsAt ?? "";
				endsAt = edited?.endsAt ?? "";
				everyWeeks = String(edited?.everyWeeks ?? 1);
				startsOn = edited?.startsOn ?? "";
				problem = null;
			});
		}
		wasOpen = open;
	});

	async function save(e: SubmitEvent): Promise<void> {
		e.preventDefault();
		saving = true;
		try {
			const r = await onsave({
				...(edited ? { id: edited.id } : {}),
				classGroupId: Number(classId),
				weekday: Number(weekday),
				startsAt,
				endsAt,
				everyWeeks: every,
				startsOn,
			});
			if (!r.ok) {
				problem = r.code;
				return;
			}
			toaster.success({ title: t(edited ? "done.saved" : "done.added") });
			open = false;
		} finally {
			saving = false;
		}
	}

	async function remove(): Promise<void> {
		if (!edited) {
			return;
		}
		saving = true;
		try {
			await onremove(edited.id);
			toaster.success({ title: t("done.deleted") });
			confirmDelete = false;
			open = false;
		} finally {
			saving = false;
		}
	}
</script>

<Modal
	bind:open
	title={t(edited ? "editTitle" : "newTitle")}
	width="lg"
	animated
	scroll
	data-testid="visit-slot-dialog"
>
	<form class="space-y-4" onsubmit={save}>
		<Field label={t("class")}>
			<Select bind:value={classId} required data-testid="visit-slot-class">
				<option value="" disabled>{t("classChoose")}</option>
				{#each classes as c (c.id)}
					<option value={String(c.id)}>{c.label}</option>
				{/each}
			</Select>
		</Field>
		<Field label={t("weekday")}>
			<Select bind:value={weekday} required data-testid="visit-slot-weekday">
				{#each days as d (d.weekday)}
					<option value={String(d.weekday)}>
						{d.closed
							? t("weekdayClosed", { day: cap(dayName(d.weekday)) })
							: cap(dayName(d.weekday))}
					</option>
				{/each}
			</Select>
		</Field>
		{#if closedChosen}
			<Hint tone="error-soft" data-testid="visit-slot-closed">{t("closedWarning")}</Hint>
		{/if}
		<Grid>
			<Field label={t("startsAt")} name="startsAt" errors={fieldError("startsAt")}>
				<Input type="time" bind:value={startsAt} required data-testid="visit-slot-starts" />
			</Field>
			<Field
				label={t("endsAt")}
				hint={t("endsAtHint")}
				name="endsAt"
				errors={fieldError("endsAt")}
			>
				<Input
					type="time"
					bind:value={endsAt}
					min={startsAt || undefined}
					data-testid="visit-slot-ends"
				/>
			</Field>
		</Grid>
		<Grid>
			<Field label={t("everyWeeks")}>
				<Select bind:value={everyWeeks} data-testid="visit-slot-every">
					{#each everyChoices as n (n)}
						<option value={String(n)}>
							{n === 1 ? t("weekly") : t("everyN", { count: n })}
						</option>
					{/each}
				</Select>
			</Field>
			<Field
				label={t("startsOn")}
				hint={every > 1 ? t("startsOnEvery", { count: every }) : t("startsOnWeekly")}
				name="startsOn"
				errors={fieldError("startsOn")}
			>
				<Input
					type="date"
					bind:value={startsOn}
					required={every > 1}
					data-testid="visit-slot-first"
				/>
			</Field>
		</Grid>
		{#if formError}
			<Alert data-testid="visit-slot-problem">{formError}</Alert>
		{/if}
		<Row justify="between" as="footer">
			{#if edited}
				<Button
					variant="error-outlined"
					icon={DeleteIcon}
					onclick={() => (confirmDelete = true)}
					disabled={saving}
					data-testid="visit-slot-delete"
				>
					{t("delete")}
				</Button>
			{:else}
				<span></span>
			{/if}
			<Row wrap={false} justify="end">
				<Button onclick={() => (open = false)} disabled={saving}>
					{i18n.t("common.actions.cancel")}
				</Button>
				<Button
					type="submit"
					variant="primary"
					icon={SaveIcon}
					disabled={saving}
					data-testid="visit-slot-save"
				>
					{t("save")}
				</Button>
			</Row>
		</Row>
	</form>
</Modal>

<ConfirmDialog
	bind:open={confirmDelete}
	title={t("deleteConfirm", {
		name: edited?.classLabel ?? "",
		day: edited ? dayName(edited.weekday) : "",
		time: edited?.startsAt ?? "",
	})}
	description={t("deleteDescription")}
	confirmLabel={t("delete")}
	tone="error"
	pending={saving}
	onconfirm={remove}
/>
