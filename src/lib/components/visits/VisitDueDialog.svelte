<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- "Allinea le scadenze" (step 9.70, Q175): after a change of the timetable the open loans of a
     class are brought to its visits. The class is chosen among those with a weekly visit; the
     dialog says how many loans would change before anything is written, or why it cannot be done.
     The page passes the count and the change, so the dialog stands on its own. -->
<script lang="ts">
	import { untrack } from "svelte";
	import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
	import { useI18n } from "#lib/i18n/context.js";
	import type { VisitProblem } from "#lib/server/services/class-visits.js";
	import Alert from "#lib/ui/Alert.svelte";
	import Field from "#lib/ui/Field.svelte";
	import Hint from "#lib/ui/Hint.svelte";
	import Loading from "#lib/ui/Loading.svelte";
	import Select from "#lib/ui/Select.svelte";
	import { toaster } from "#lib/ui/toaster.js";

	type Changes = { ok: true; count: number } | { ok: false; code: VisitProblem };

	interface Props {
		open?: boolean;
		/** The classes that have a weekly visit. */
		classes: readonly { id: number; label: string }[];
		/** How many open loans of a class would move (`getDueChanges`); `current` unset while loading. */
		changesOf: (classGroupId: number) => { current?: Changes | undefined };
		onapply: (
			classGroupId: number,
		) => Promise<{ ok: true; changed: number } | { ok: false; code: VisitProblem }>;
	}

	let { open = $bindable(false), classes, changesOf, onapply }: Props = $props();
	const i18n = useI18n();
	const t = (key: string, params?: Record<string, unknown>): string =>
		i18n.t(`visits.align.${key}`, params);

	let classId = $state("");
	let problem = $state<VisitProblem | null>(null);

	const changes = $derived(classId === "" ? null : changesOf(Number(classId)));
	const result = $derived(changes?.current);
	const refusal = $derived(problem ?? (result && !result.ok ? result.code : null));

	let wasOpen = false;
	$effect(() => {
		if (open && !wasOpen) {
			untrack(() => {
				classId = classes.length === 1 ? String(classes[0]?.id ?? "") : "";
				problem = null;
			});
		}
		wasOpen = open;
	});

	async function apply(): Promise<boolean> {
		const r = await onapply(Number(classId));
		if (!r.ok) {
			problem = r.code;
			return false;
		}
		toaster.success({ title: t("done", { count: r.changed }) });
		return true;
	}
</script>

<ConfirmDialog
	bind:open
	title={t("title")}
	confirmLabel={t("confirm")}
	confirmDisabled={!result?.ok || result.count === 0 || problem !== null}
	onconfirm={apply}
>
	<div class="space-y-3" data-testid="visit-due-dialog">
		<Hint>{t("explain")}</Hint>
		<Field label={t("class")}>
			<Select
				bind:value={classId}
				onchange={() => (problem = null)}
				data-testid="visit-due-class"
			>
				<option value="" disabled>{t("classChoose")}</option>
				{#each classes as c (c.id)}
					<option value={String(c.id)}>{c.label}</option>
				{/each}
			</Select>
		</Field>
		{#if classId !== ""}
			{#if refusal !== null}
				<Alert data-testid="visit-due-problem">
					{i18n.t(`visits.errors.${refusal}`)}
				</Alert>
			{:else if result === undefined}
				<Loading size="sm" />
			{:else if result.ok}
				<p
					class="font-semibold"
					data-testid="visit-due-count"
					data-count={result.count}
					aria-live="polite"
				>
					{result.count === 0 ? t("none") : t("count", { count: result.count })}
				</p>
			{/if}
		{/if}
	</div>
</ConfirmDialog>
