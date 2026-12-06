<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- The pupils of a class during its visit at the checkout desk (step 9.70), by surname and name
     as the server sends them: each one a button that chooses the pupil at the desk, with what the
     operator needs at a glance, always icon and text: the books to bring back (and how many are
     late), "restituito oggi", "preso oggi". The pupil at the desk is marked. No photos. `wide`: the
     whole width of the desk (no patron chosen), several columns on a large screen. -->
<script lang="ts">
	import { useI18n } from "#lib/i18n/context.js";
	import { patronSortName } from "#lib/shared/patron-name.js";
	import type { RosterPupil } from "#lib/server/services/class-visits.js";
	import Badge from "#lib/ui/Badge.svelte";
	import Card from "#lib/ui/Card.svelte";
	import Grid from "#lib/ui/Grid.svelte";
	import Hint from "#lib/ui/Hint.svelte";
	import { ICON_SIZE, icons } from "#lib/ui/icons.js";
	import Row from "#lib/ui/Row.svelte";

	interface Props {
		pupils: RosterPupil[];
		/** The patron chosen at the desk, if any. */
		current?: number | null;
		/** The roster has the whole width of the desk. */
		wide?: boolean;
		onselect: (patronId: number) => void;
	}

	const { pupils, current = null, wide = false, onselect }: Props = $props();
	const i18n = useI18n();
	const t = (key: string, params?: Record<string, string | number>): string =>
		i18n.t(`circulation.visits.desk.${key}`, params);
	const PupilsIcon = icons.patrons;

	/** What a pupil's button says besides the name. */
	function marks(p: RosterPupil): { toBring: number; late: number; taken: boolean } {
		const old = p.loans.filter((l) => !l.issuedToday);
		return {
			toBring: old.length,
			late: old.filter((l) => l.overdue).length,
			taken: old.length < p.loans.length,
		};
	}
</script>

<Card gap="3" as="section" data-testid="visit-roster">
	<div class="space-y-1">
		<Row as="h2" align="center" gap="2" class="font-semibold">
			<PupilsIcon size={ICON_SIZE.md} aria-hidden="true" />
			{t("roster")} ({pupils.length})
		</Row>
		<Hint>{t("rosterHint")}</Hint>
	</div>
	{#if pupils.length === 0}
		<Hint>{t("noPupils")}</Hint>
	{:else}
		<Grid
			as="ul"
			from="sm"
			gap="2"
			class={wide ? "lg:grid-cols-3 xl:grid-cols-4" : ""}
			data-testid="visit-pupils"
		>
			{#each pupils as p (p.id)}
				{@const m = marks(p)}
				{@const isCurrent = p.id === current}
				<li>
					<button
						type="button"
						class="block min-h-11 w-full space-y-1.5 rounded-container border-2 p-3 text-left transition-[border-color,background-color,box-shadow] duration-150 hover:shadow-[var(--bv-shadow-raised)] {isCurrent
							? 'border-primary-500 bg-primary-50 shadow-[var(--bv-shadow-card)]'
							: 'border-surface-200 bg-surface-50 hover:border-primary-300 hover:bg-primary-50'}"
						aria-current={isCurrent ? "true" : undefined}
						data-testid="visit-pupil"
						data-patron={p.id}
						onclick={() => onselect(p.id)}
					>
						<span class="flex items-center justify-between gap-2">
							<span class="min-w-0 font-semibold">{patronSortName(p)}</span>
							{#if isCurrent}
								<Badge
									tone="primary"
									filled
									icon={icons.patron}
									class="shrink-0"
									data-testid="visit-pupil-current"
								>
									{t("current")}
								</Badge>
							{/if}
						</span>
						<span class="flex flex-wrap gap-1">
							{#if m.toBring > 0}
								<Badge icon={icons.book} data-testid="visit-pupil-to-bring">
									{t("pupilToBring", { count: m.toBring })}
								</Badge>
							{/if}
							{#if m.late > 0}
								<Badge
									tone="error"
									icon={icons.overdue}
									data-testid="visit-pupil-late"
								>
									{t("late", { count: m.late })}
								</Badge>
							{/if}
							{#if p.returnedToday > 0}
								<Badge
									tone="success"
									icon={icons.return}
									data-testid="visit-pupil-returned"
								>
									{t("returnedToday")}
								</Badge>
							{/if}
							{#if m.taken}
								<Badge
									tone="primary"
									icon={icons.loan}
									data-testid="visit-pupil-taken"
								>
									{t("takenToday")}
								</Badge>
							{/if}
							{#if m.toBring === 0 && p.returnedToday === 0 && !m.taken}
								<Hint as="span" data-testid="visit-pupil-nothing">
									{t("nothingToBring")}
								</Hint>
							{/if}
						</span>
					</button>
				</li>
			{/each}
		</Grid>
	{/if}
</Card>
