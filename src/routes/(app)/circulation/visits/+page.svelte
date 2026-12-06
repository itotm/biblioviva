<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- The visits of the classes (step 9.70), a tab of the loans area: the classes that come today
     with the button that opens the desk on the class, the weekly timetable, the visits cancelled or
     moved from today on and the register of the visits made. Only the administrator writes the
     timetable, cancels or moves a visit and brings the due dates of a class into line with its
     visits (Q171, Q175); the other accounts with `loans` read the page. -->
<script lang="ts">
	import AreaTabs from "#lib/components/AreaTabs.svelte";
	import DataGrid, { type GridColumn } from "#lib/components/DataGrid.svelte";
	import TodayVisits from "#lib/components/visits/TodayVisits.svelte";
	import VisitClosedCell from "#lib/components/visits/VisitClosedCell.svelte";
	import VisitDueDialog from "#lib/components/visits/VisitDueDialog.svelte";
	import VisitExceptionDialog from "#lib/components/visits/VisitExceptionDialog.svelte";
	import VisitExceptions from "#lib/components/visits/VisitExceptions.svelte";
	import VisitSlotDialog from "#lib/components/visits/VisitSlotDialog.svelte";
	import VisitTimetable from "#lib/components/visits/VisitTimetable.svelte";
	import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
	import { useI18n } from "#lib/i18n/context.js";
	import {
		applyDueChanges,
		getClassVisitDays,
		getDueChanges,
		getVisitRegister,
		getVisitTimetable,
		removeVisitException,
		removeVisitSlot,
		saveVisitException,
		saveVisitSlotOf,
	} from "#lib/remote/class-visits.remote.js";
	import type { VisitSkipRow, VisitSlotRow } from "#lib/server/services/class-visits.js";
	import type { VisitSkipInput } from "#lib/shared/class-visits.js";
	import Button from "#lib/ui/Button.svelte";
	import Card from "#lib/ui/Card.svelte";
	import EmptyState from "#lib/ui/EmptyState.svelte";
	import { useFormat } from "#lib/ui/format.js";
	import Hint from "#lib/ui/Hint.svelte";
	import { ICON_SIZE, icons } from "#lib/ui/icons.js";
	import Page from "#lib/ui/Page.svelte";
	import PageHeader from "#lib/ui/PageHeader.svelte";
	import QueryState from "#lib/ui/QueryState.svelte";
	import Row from "#lib/ui/Row.svelte";
	import { toaster } from "#lib/ui/toaster.js";

	const { data } = $props();
	const i18n = useI18n();
	const fmt = useFormat();
	const t = (key: string, params?: Record<string, unknown>): string =>
		i18n.t(`visits.${key}`, params);
	const AddIcon = icons.add;
	const ExceptionIcon = icons.calendar;
	const AlignIcon = icons.dueSoon;
	const VisitsIcon = icons.visits;
	const RegisterIcon = icons.history;

	const timetable = getVisitTimetable();
	const register = getVisitRegister();
	const tt = $derived(timetable.current);
	const hasSlots = $derived((tt?.slots.length ?? 0) > 0);
	/** The classes with a weekly visit: the ones a visit can be cancelled, moved or aligned for. */
	const visiting = $derived(
		tt ? tt.classes.filter((c) => tt.slots.some((s) => s.classGroupId === c.id)) : [],
	);
	/** Loans due at the visits: the next one, or the 2nd, 3rd or 4th after the loan. */
	const dueLine = $derived(
		!tt?.dueAtVisit
			? null
			: tt.visitsPerLoan <= 1
				? t("timetable.dueNext")
				: t("timetable.dueNth", { nth: t(`timetable.nth${String(tt.visitsPerLoan)}`) }),
	);

	let slotOpen = $state(false);
	let edited = $state<VisitSlotRow | null>(null);
	let exceptionOpen = $state(false);
	let dueOpen = $state(false);
	let restoreOpen = $state(false);
	let restoring = $state<VisitSkipRow | null>(null);

	function openSlot(slot: VisitSlotRow | null): void {
		edited = slot;
		slotOpen = true;
	}

	function askRestore(skip: VisitSkipRow): void {
		restoring = skip;
		restoreOpen = true;
	}

	async function restore(): Promise<void> {
		if (!restoring) {
			return;
		}
		await removeVisitException({ id: restoring.id });
		toaster.success({ title: t("exceptions.restored") });
	}

	async function saveException(
		input: VisitSkipInput,
	): Promise<Awaited<ReturnType<typeof saveVisitException>>> {
		const r = await saveVisitException(input);
		if (r.ok) {
			// the days of the class now show the new exception
			void getClassVisitDays({ classGroupId: input.classGroupId }).refresh();
		}
		return r;
	}

	const shortDay = (iso: string): string =>
		fmt.day(iso, { weekday: "short", day: "numeric", month: "short" });
	const clock = (instant: string): string =>
		fmt.date(instant, { hour: "2-digit", minute: "2-digit" });

	const columns: GridColumn[] = [
		{ id: "day", header: t("register.columns.day"), width: 150 },
		{ id: "classLabel", header: t("register.columns.class"), width: 110, flexgrow: 1 },
		{ id: "opened", header: t("register.columns.openedAt"), width: 110 },
		{ id: "closed", header: t("register.columns.closedAt"), width: 140, cell: VisitClosedCell },
		{ id: "loans", header: t("register.columns.loans"), width: 100 },
		{ id: "returns", header: t("register.columns.returns"), width: 120 },
	];
	const rows = $derived(
		(register.current ?? []).map((v) => {
			const done = v.closedAt !== null;
			return {
				id: v.id,
				day: fmt.day(v.visitedOn, { day: "numeric", month: "short", year: "numeric" }),
				classLabel: v.classLabel,
				opened: clock(v.openedAt),
				closed: v.closedAt === null ? "" : clock(v.closedAt),
				// counted when the visit is closed
				loans: done ? v.loans : "",
				returns: done ? v.returns : "",
			};
		}),
	);
</script>

<Page width="2xl">
	<PageHeader title={i18n.t("nav.areas.circulation.visits")} icon="visits">
		{#snippet actions()}
			{#if data.canWrite && tt}
				<Button
					variant="primary"
					icon={AddIcon}
					onclick={() => openSlot(null)}
					data-testid="visit-slot-new"
				>
					{t("page.add")}
				</Button>
				{#if hasSlots}
					<Button
						icon={ExceptionIcon}
						onclick={() => (exceptionOpen = true)}
						data-testid="visit-exception-new"
					>
						{t("page.exception")}
					</Button>
					{#if tt.dueAtVisit}
						<Button
							icon={AlignIcon}
							onclick={() => (dueOpen = true)}
							data-testid="visit-due-align"
						>
							{t("page.align")}
						</Button>
					{/if}
				{/if}
			{/if}
		{/snippet}
		{#snippet views()}
			<AreaTabs area="circulation" current="visits" />
		{/snippet}
	</PageHeader>

	<TodayVisits other />

	<QueryState query={timetable} size="md">
		{#snippet children(table)}
			<Card gap="3" as="section" data-testid="visits-timetable">
				<Row as="h2" align="center" gap="2" class="font-semibold">
					<VisitsIcon size={ICON_SIZE.md} aria-hidden="true" />
					{i18n.t("circulation.visits.timetable.title")}
				</Row>
				<Hint>
					{i18n.t("circulation.visits.timetable.hint")}
					{#if dueLine}<span data-testid="visits-due-hint">{dueLine}</span>{/if}
				</Hint>
				{#if table.slots.length === 0}
					<EmptyState
						icon="visits"
						title={t("timetable.emptyTitle")}
						description={t(
							data.canWrite ? "timetable.emptyAdmin" : "timetable.emptyReader",
						)}
					/>
				{:else}
					<VisitTimetable
						slots={table.slots}
						weekStart={table.weekStart}
						weeklyClosedDays={table.weeklyClosedDays}
						today={table.today}
						onedit={data.canWrite ? openSlot : undefined}
					/>
				{/if}
			</Card>
			{#if table.skips.length > 0}
				<Card gap="3" as="section" data-testid="visits-exceptions">
					<Row as="h2" align="center" gap="2" class="font-semibold">
						<ExceptionIcon size={ICON_SIZE.md} aria-hidden="true" />
						{i18n.t("circulation.visits.exceptions.title")}
					</Row>
					<VisitExceptions
						skips={table.skips}
						onremove={data.canWrite ? askRestore : undefined}
					/>
				</Card>
			{/if}
		{/snippet}
	</QueryState>

	<Card gap="3" as="section" data-testid="visits-register">
		<Row as="h2" align="center" gap="2" class="font-semibold">
			<RegisterIcon size={ICON_SIZE.md} aria-hidden="true" />
			{t("register.title")}
		</Row>
		<QueryState query={register} size="md" isEmpty={(r) => r.length === 0}>
			{#snippet empty()}
				<EmptyState
					icon="history"
					title={t("register.empty")}
					description={t("register.emptyHint")}
				/>
			{/snippet}
			<DataGrid
				data={rows}
				{columns}
				height="{Math.min(480, 56 + Math.max(rows.length, 2) * 40)}px"
				select={false}
			/>
		</QueryState>
	</Card>
</Page>

{#if data.canWrite && tt}
	<VisitSlotDialog
		bind:open={slotOpen}
		{edited}
		classes={tt.classes}
		weekStart={tt.weekStart}
		weeklyClosedDays={tt.weeklyClosedDays}
		onsave={(input) => saveVisitSlotOf(input)}
		onremove={(id) => removeVisitSlot({ id })}
	/>
	<VisitExceptionDialog
		bind:open={exceptionOpen}
		classes={visiting}
		today={tt.today}
		skips={tt.skips}
		daysOf={(classGroupId) => getClassVisitDays({ classGroupId })}
		onsave={saveException}
	/>
	<VisitDueDialog
		bind:open={dueOpen}
		classes={visiting}
		changesOf={(classGroupId) => getDueChanges({ classGroupId })}
		onapply={(classGroupId) => applyDueChanges({ classGroupId })}
	/>
	<ConfirmDialog
		bind:open={restoreOpen}
		title={t("exceptions.restoreConfirm", {
			name: restoring?.classLabel ?? "",
			day: restoring ? shortDay(restoring.skippedOn) : "",
		})}
		confirmLabel={t("exceptions.restore")}
		onconfirm={restore}
	/>
{/if}
