<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- "Visite di oggi" (step 9.70): the classes that come to the library today in the order of the
     clock, each with its state (to come, going on at the desk, closed with its loans and returns)
     and the button that opens the checkout desk on the class. `other` adds the choice of a class
     that is not on today's timetable. Shown on the visits page, on the checkout desk while no
     patron is chosen and on the dashboard (only when a class comes today: `hideEmpty`). -->
<script lang="ts">
	import { resolve } from "$app/paths";
	import type { ResolvedPathname } from "$app/types";
	import ClassBadge from "#lib/components/ClassBadge.svelte";
	import { useI18n } from "#lib/i18n/context.js";
	import { getVisitClasses, getVisitsToday } from "#lib/remote/class-visits.remote.js";
	import type { DayVisit } from "#lib/server/services/class-visits.js";
	import Button from "#lib/ui/Button.svelte";
	import Card from "#lib/ui/Card.svelte";
	import DividedList from "#lib/ui/DividedList.svelte";
	import Field from "#lib/ui/Field.svelte";
	import Hint from "#lib/ui/Hint.svelte";
	import { ICON_SIZE, icons } from "#lib/ui/icons.js";
	import Row from "#lib/ui/Row.svelte";
	import Select from "#lib/ui/Select.svelte";
	import StatusBadge from "#lib/ui/StatusBadge.svelte";
	import { VISIT_STATUS } from "#lib/ui/status.js";

	interface Props {
		/** The choice of a class outside today's timetable. */
		other?: boolean;
		/** Nothing at all when no class comes today. */
		hideEmpty?: boolean;
		/** The way to the page of the visits (the timetable, the register). */
		link?: boolean;
		/** The class whose visit is going on at this desk: its row has no button. */
		current?: number | null;
	}

	const { other = false, hideEmpty = false, link = false, current = null }: Props = $props();
	const i18n = useI18n();
	const t = (key: string, params?: Record<string, unknown>): string =>
		i18n.t(`circulation.visits.today.${key}`, params);
	const VisitsIcon = icons.visits;
	const OpenIcon = icons.forward;

	const today = $derived(getVisitsToday());
	const visits = $derived(today.current?.visits ?? []);
	const classes = $derived(other ? getVisitClasses() : null);
	/** The classes without a visit today: the others have their row. */
	const others = $derived(
		(classes?.current ?? []).filter((c) => !visits.some((v) => v.classGroupId === c.id)),
	);
	let chosen = $state("");

	const stateOf = (v: DayVisit): keyof typeof VISIT_STATUS =>
		v.visit === null ? "planned" : v.visit.closedAt === null ? "open" : "closed";
	const time = (v: DayVisit): string =>
		v.startsAt === null
			? t("outside")
			: v.endsAt === null
				? v.startsAt
				: `${v.startsAt}–${v.endsAt}`;
	const desk = (classGroupId: number | string): ResolvedPathname =>
		resolve(`circulation/checkout?visit=${String(classGroupId)}`);
</script>

{#if today.ready && !(hideEmpty && visits.length === 0)}
	<Card gap="3" as="section" data-testid="visits-today">
		<Row as="h2" align="center" gap="2" class="font-semibold">
			<VisitsIcon size={ICON_SIZE.md} aria-hidden="true" />
			{t("title")}
		</Row>
		{#if visits.length === 0}
			<Hint>{t("none")}</Hint>
		{:else}
			<DividedList>
				{#each visits as v (`${v.classGroupId}-${v.startsAt ?? ""}`)}
					{@const state = stateOf(v)}
					<Row
						as="li"
						align="center"
						justify="between"
						gap="3"
						class="py-2"
						data-testid="visit-today"
						data-class={v.classGroupId}
						data-state={state}
					>
						<Row align="center" gap="3" class="min-w-0">
							<span class="shrink-0 font-mono text-sm">{time(v)}</span>
							<ClassBadge label={v.classLabel} />
							<StatusBadge
								status={VISIT_STATUS[state]}
								size="sm"
								detail={v.moved ? t("moved") : undefined}
							/>
							{#if v.visit?.closedAt}
								<Hint as="span">
									{t("counts", {
										loans: v.visit.loans,
										returns: v.visit.returns,
									})}
								</Hint>
							{/if}
						</Row>
						{#if v.classGroupId !== current}
							<Button
								size="sm"
								variant={state === "closed" ? "tonal" : "primary"}
								icon={OpenIcon}
								href={desk(v.classGroupId)}
								data-testid="visit-open"
							>
								{t(
									state === "planned"
										? "open"
										: state === "open"
											? "resume"
											: "reopen",
								)}
							</Button>
						{/if}
					</Row>
				{/each}
			</DividedList>
		{/if}
		{#if other || link}
			<Row align="end" justify="between" gap="3">
				{#if other && others.length > 0}
					<Row align="end" gap="2">
						<Field label={t("other")}>
							<Select auto bind:value={chosen} data-testid="visit-other-class">
								<option value="">{t("otherChoose")}</option>
								{#each others as c (c.id)}
									<option value={String(c.id)}>{c.label}</option>
								{/each}
							</Select>
						</Field>
						<Button
							icon={OpenIcon}
							href={chosen === "" ? undefined : desk(chosen)}
							disabled={chosen === ""}
							data-testid="visit-other-open"
						>
							{t("open")}
						</Button>
					</Row>
				{:else}
					<span></span>
				{/if}
				{#if link}
					<Button icon={VisitsIcon} href="/circulation/visits" data-testid="visits-page">
						{t("timetable")}
					</Button>
				{/if}
			</Row>
		{/if}
	</Card>
{/if}
