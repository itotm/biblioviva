<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- The visits of the classes that do not take place on their day (step 9.70): cancelled, or
     moved to another day, each on a line with the class, the day and the reason. With `onremove`
     each line has the button that puts the visit back on its day (the administrator's page). -->
<script lang="ts">
	import ClassBadge from "#lib/components/ClassBadge.svelte";
	import { useI18n } from "#lib/i18n/context.js";
	import type { VisitSkipRow } from "#lib/server/services/class-visits.js";
	import { useFormat } from "#lib/ui/format.js";
	import IconButton from "#lib/ui/IconButton.svelte";
	import { icons } from "#lib/ui/icons.js";
	import Row from "#lib/ui/Row.svelte";

	interface Props {
		skips: readonly VisitSkipRow[];
		/** Small text, for the months of the calendar. */
		compact?: boolean;
		onremove?: (skip: VisitSkipRow) => void;
		testid?: string;
	}

	const { skips, compact = false, onremove, testid = "visit-exceptions" }: Props = $props();
	const i18n = useI18n();
	const fmt = useFormat();
	const t = (key: string, params?: Record<string, unknown>): string =>
		i18n.t(`circulation.visits.exceptions.${key}`, params);
	const day = (iso: string): string =>
		fmt.day(iso, { weekday: "short", day: "numeric", month: "short" });
	const what = (s: VisitSkipRow): string =>
		s.movedTo === null
			? t("cancelled", { day: day(s.skippedOn) })
			: s.movedStartsAt === null
				? t("moved", { day: day(s.skippedOn), to: day(s.movedTo) })
				: t("movedAt", {
						day: day(s.skippedOn),
						to: day(s.movedTo),
						time: s.movedStartsAt,
					});
</script>

<ul class="{compact ? 'space-y-0.5 text-xs' : 'space-y-1.5 text-sm'} " data-testid={testid}>
	{#each skips as s (s.id)}
		<Row
			as="li"
			align="center"
			wrap={false}
			data-testid="visit-exception"
			data-class={s.classGroupId}
		>
			<ClassBadge label={s.classLabel} class={compact ? "text-xs" : ""} />
			<span class="min-w-0">
				{what(s)}{#if s.reason}<span class="opacity-70"> · {s.reason}</span>{/if}
			</span>
			{#if onremove}
				<IconButton
					icon={icons.undo}
					label={t("restore", { name: s.classLabel, day: day(s.skippedOn) })}
					onclick={() => onremove(s)}
					data-testid="visit-exception-remove"
				/>
			{/if}
		</Row>
	{/each}
</ul>
