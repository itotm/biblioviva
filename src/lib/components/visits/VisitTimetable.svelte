<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- The weekly timetable of the visits of the classes (step 9.70): one column per day of the week
     (one block under the other on a phone), in the order of the configured week and without the
     days the library is always closed, unless a visit was left on one; under each day its visits
     in the order of the clock. With `onedit` each visit is a button (the administrator's page). -->
<script lang="ts">
	import ClassBadge from "#lib/components/ClassBadge.svelte";
	import { useI18n } from "#lib/i18n/context.js";
	import type { VisitSlotRow } from "#lib/server/services/class-visits.js";
	import { weekOrder, type WeekStart } from "#lib/shared/calendar-core.js";
	import { firstVisitDay } from "#lib/shared/class-visits.js";
	import { useFormat } from "#lib/ui/format.js";
	import Hint from "#lib/ui/Hint.svelte";

	interface Props {
		slots: readonly VisitSlotRow[];
		weekStart: WeekStart;
		/** 0 = Sunday … 6 = Saturday (`calendar.weeklyClosedDays`). */
		weeklyClosedDays: readonly number[];
		/** The day of today: a visit that has not begun yet says from when. */
		today: string;
		onedit?: (slot: VisitSlotRow) => void;
	}

	const { slots, weekStart, weeklyClosedDays, today, onedit }: Props = $props();
	const i18n = useI18n();
	const fmt = useFormat();
	const t = (key: string, params?: Record<string, unknown>): string =>
		i18n.t(`circulation.visits.timetable.${key}`, params);

	const days = $derived(
		weekOrder(weekStart)
			.map((weekday) => ({
				weekday,
				closed: weeklyClosedDays.includes(weekday),
				slots: slots
					.filter((s) => s.weekday === weekday)
					.sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
			}))
			.filter((d) => !d.closed || d.slots.length > 0),
	);
	// 2026-09-20 is a Sunday
	const dayName = (weekday: number): string =>
		fmt.day(`2026-09-${String(20 + weekday)}`, { weekday: "long" });
	const time = (s: VisitSlotRow): string =>
		s.endsAt === null ? s.startsAt : `${s.startsAt}–${s.endsAt}`;
	/** What a visit that is not simply weekly adds: its rhythm, and its first day while to come. */
	function rhythm(s: VisitSlotRow): string {
		const first = firstVisitDay(s);
		const from =
			first !== null && first > today
				? t("from", { date: fmt.day(first, { day: "numeric", month: "short" }) })
				: "";
		const every = s.everyWeeks > 1 ? t("every", { count: s.everyWeeks }) : "";
		return [every, from].filter(Boolean).join(" · ");
	}
</script>

{#snippet visit(s: VisitSlotRow)}
	{@const extra = rhythm(s)}
	<span class="font-mono text-sm tabular-nums">{time(s)}</span>
	<ClassBadge label={s.classLabel} />
	{#if extra}<Hint as="span" class="w-full">{extra}</Hint>{/if}
{/snippet}

<div
	class="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]"
	data-testid="visit-timetable"
>
	{#each days as d (d.weekday)}
		<section
			class="space-y-2 rounded-container border border-surface-200 p-3"
			data-weekday={d.weekday}
		>
			<h3 class="font-semibold capitalize">{dayName(d.weekday)}</h3>
			{#if d.closed}
				<Hint tone="error-soft">{t("closedDay")}</Hint>
			{/if}
			{#if d.slots.length === 0}
				<Hint>{t("noVisits")}</Hint>
			{:else}
				<ul class="space-y-1.5">
					{#each d.slots as s (s.id)}
						<li data-testid="visit-slot" data-class={s.classGroupId}>
							{#if onedit}
								<button
									type="button"
									class="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded px-1 py-1 text-left hover:preset-tonal"
									onclick={() => onedit(s)}
									data-testid="visit-slot-edit"
								>
									<span class="sr-only">{t("edit")}</span>
									{@render visit(s)}
								</button>
							{:else}
								<div
									class="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 py-1"
								>
									{@render visit(s)}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
</div>
