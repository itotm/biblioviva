<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- "Annulla o sposta una visita" (step 9.70): the class (among those with a weekly visit), the day
     of one of its next visits (the closed days and the days that already have an exception marked:
     choosing one of those writes it again, with its present choice filled in), then cancel the
     visit or move it to another day and time, with an optional reason. Every account reads the
     exceptions, so the dialog says not to write pupils' personal data. The page passes the next
     days of a class and the saving, so the form stands on its own. -->
<script lang="ts">
	import { untrack } from "svelte";
	import { useI18n } from "#lib/i18n/context.js";
	import type {
		UpcomingVisitDay,
		VisitProblem,
		VisitSkipRow,
	} from "#lib/server/services/class-visits.js";
	import { SKIP_REASON_MAX, type VisitSkipInput } from "#lib/shared/class-visits.js";
	import Alert from "#lib/ui/Alert.svelte";
	import Button from "#lib/ui/Button.svelte";
	import Field from "#lib/ui/Field.svelte";
	import { useFormat } from "#lib/ui/format.js";
	import Grid from "#lib/ui/Grid.svelte";
	import Hint from "#lib/ui/Hint.svelte";
	import { icons } from "#lib/ui/icons.js";
	import Input from "#lib/ui/Input.svelte";
	import Legend from "#lib/ui/Legend.svelte";
	import Modal from "#lib/ui/Modal.svelte";
	import Row from "#lib/ui/Row.svelte";
	import Select from "#lib/ui/Select.svelte";
	import { toaster } from "#lib/ui/toaster.js";

	type Result = { ok: true } | { ok: false; code: VisitProblem };
	type ErrorField = "day" | "movedTo" | "reason";

	interface Props {
		open?: boolean;
		/** The classes that have a weekly visit. */
		classes: readonly { id: number; label: string }[];
		/** The library's day of today: a visit is moved to today or later. */
		today: string;
		/** The exceptions already written (from today on): a day chosen again shows its choice. */
		skips?: readonly VisitSkipRow[];
		/** The next days of the visits of a class (`getClassVisitDays`); `current` unset while loading. */
		daysOf: (classGroupId: number) => { current?: readonly UpcomingVisitDay[] | undefined };
		onsave: (input: VisitSkipInput) => Promise<Result>;
	}

	let { open = $bindable(false), classes, today, skips = [], daysOf, onsave }: Props = $props();
	const i18n = useI18n();
	const fmt = useFormat();
	const SaveIcon = icons.save;
	const t = (key: string, params?: Record<string, unknown>): string =>
		i18n.t(`visits.exception.${key}`, params);

	/** Where each refusal shows: under its field, or over the buttons. */
	const FIELD_OF: Partial<Record<VisitProblem, ErrorField>> = {
		noVisit: "day",
		sameDay: "movedTo",
		closedDay: "movedTo",
		alreadyVisit: "movedTo",
		reasonTooLong: "reason",
	};
	const MODES = ["cancel", "move"] as const;

	let classId = $state("");
	let day = $state("");
	let mode = $state<(typeof MODES)[number]>("cancel");
	let movedTo = $state("");
	let movedStartsAt = $state("");
	let reason = $state("");
	let problem = $state<VisitProblem | null>(null);
	let saving = $state(false);

	const days = $derived(classId === "" ? null : (daysOf(Number(classId)).current ?? null));
	const chosen = $derived(days?.find((d) => d.day === day));
	const message = (code: VisitProblem): string =>
		i18n.t(`visits.errors.${code}`, { max: SKIP_REASON_MAX });
	const fieldError = (field: ErrorField): string[] =>
		problem !== null && FIELD_OF[problem] === field ? [message(problem)] : [];
	const formError = $derived(
		problem !== null && FIELD_OF[problem] === undefined ? message(problem) : null,
	);
	const dayLabel = (d: UpcomingVisitDay): string => {
		const name = fmt.day(d.day, { weekday: "long", day: "numeric", month: "long" });
		const marks = [d.closed ? t("dayClosed") : "", d.exception ? t("dayException") : ""]
			.filter(Boolean)
			.join(", ");
		const text = name.charAt(0).toLocaleUpperCase(fmt.locale) + name.slice(1);
		return marks ? `${text} (${marks})` : text;
	};

	// every opening starts from an empty form; only the opening does
	let wasOpen = false;
	$effect(() => {
		if (open && !wasOpen) {
			untrack(() => {
				classId = classes.length === 1 ? String(classes[0]?.id ?? "") : "";
				day = "";
				mode = "cancel";
				movedTo = "";
				movedStartsAt = "";
				reason = "";
				problem = null;
			});
		}
		wasOpen = open;
	});

	function pickClass(): void {
		day = "";
		problem = null;
	}

	/** A day that already has an exception shows its present choice, to be written again. */
	function pickDay(e: Event & { currentTarget: HTMLSelectElement }): void {
		const iso = e.currentTarget.value;
		problem = null;
		const stored = skips.find((s) => String(s.classGroupId) === classId && s.skippedOn === iso);
		if (stored) {
			mode = stored.movedTo === null ? "cancel" : "move";
			movedTo = stored.movedTo ?? "";
			movedStartsAt = stored.movedStartsAt ?? "";
			reason = stored.reason ?? "";
		}
	}

	async function save(e: SubmitEvent): Promise<void> {
		e.preventDefault();
		saving = true;
		try {
			const moving = mode === "move";
			const r = await onsave({
				classGroupId: Number(classId),
				skippedOn: day,
				movedTo: moving ? movedTo : "",
				movedStartsAt: moving ? movedStartsAt : "",
				reason,
			});
			if (!r.ok) {
				problem = r.code;
				return;
			}
			toaster.success({ title: t(moving ? "done.moved" : "done.cancelled") });
			open = false;
		} finally {
			saving = false;
		}
	}
</script>

<Modal bind:open title={t("title")} width="lg" animated scroll data-testid="visit-exception-dialog">
	<form class="space-y-4" onsubmit={save}>
		<Field label={t("class")}>
			<Select
				bind:value={classId}
				onchange={pickClass}
				required
				data-testid="visit-exception-class"
			>
				<option value="" disabled>{t("classChoose")}</option>
				{#each classes as c (c.id)}
					<option value={String(c.id)}>{c.label}</option>
				{/each}
			</Select>
		</Field>
		<Field label={t("day")} name="day" errors={fieldError("day")}>
			<Select
				bind:value={day}
				onchange={pickDay}
				required
				disabled={days === null || days.length === 0}
				data-testid="visit-exception-day"
			>
				<option value="" disabled>{t("dayChoose")}</option>
				{#each days ?? [] as d (d.day)}
					<option value={d.day}>{dayLabel(d)}</option>
				{/each}
			</Select>
		</Field>
		{#if days !== null && days.length === 0}
			<Hint data-testid="visit-exception-no-days">{t("noDays")}</Hint>
		{/if}
		{#if chosen?.exception}
			<Alert tone="info" live={false} data-testid="visit-exception-overwrite">
				{t("overwrite")}
			</Alert>
		{/if}
		<fieldset>
			<Legend>{t("what")}</Legend>
			<Row>
				{#each MODES as m (m)}
					<label
						class="flex min-h-11 cursor-pointer items-center gap-2 rounded-base border border-surface-300 px-3 py-1.5 hover:bg-surface-100 has-checked:border-primary-500 has-checked:font-semibold has-checked:ring-2 has-checked:ring-primary-500/40"
					>
						<input
							type="radio"
							class="radio"
							name="visit-exception-mode"
							value={m}
							bind:group={mode}
							data-testid="visit-exception-{m}"
						/>
						<span class="text-sm">{t(m)}</span>
					</label>
				{/each}
			</Row>
		</fieldset>
		{#if mode === "move"}
			<Grid>
				<Field label={t("movedTo")} name="movedTo" errors={fieldError("movedTo")}>
					<Input
						type="date"
						bind:value={movedTo}
						min={today}
						required
						data-testid="visit-exception-moved-to"
					/>
				</Field>
				<Field label={t("movedStartsAt")} hint={t("movedStartsAtHint")}>
					<Input
						type="time"
						bind:value={movedStartsAt}
						data-testid="visit-exception-moved-at"
					/>
				</Field>
			</Grid>
		{/if}
		<Field
			label={t("reason")}
			hint={t("reasonHint", { max: SKIP_REASON_MAX })}
			name="reason"
			errors={fieldError("reason")}
		>
			<Input
				bind:value={reason}
				maxlength={SKIP_REASON_MAX}
				autocomplete="off"
				data-testid="visit-exception-reason"
			/>
		</Field>
		<Hint>{t("privacy")}</Hint>
		{#if formError}
			<Alert data-testid="visit-exception-problem">{formError}</Alert>
		{/if}
		<Row wrap={false} justify="end" as="footer">
			<Button onclick={() => (open = false)} disabled={saving}>
				{i18n.t("common.actions.cancel")}
			</Button>
			<Button
				type="submit"
				variant="primary"
				icon={SaveIcon}
				disabled={saving || day === ""}
				data-testid="visit-exception-save"
			>
				{t("save")}
			</Button>
		</Row>
	</form>
</Modal>
