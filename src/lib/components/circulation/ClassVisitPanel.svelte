<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- The banner of a class visit at the top of the checkout desk (step 9.70): the class, how many
     pupils it has, how many books they have to bring back and how many of those are late, the
     print for the teacher (the class's loans late or due today) and "Chiudi visita". A class that
     does not exist or is archived gives an alert with the way back to the plain desk. The pupils
     themselves are `ClassVisitRoster`; the remote calls are the desk's (`DeskVisit`). -->
<script lang="ts">
	import { useI18n } from "#lib/i18n/context.js";
	import type { VisitRoster } from "#lib/server/services/class-visits.js";
	import Alert from "#lib/ui/Alert.svelte";
	import Badge from "#lib/ui/Badge.svelte";
	import Button from "#lib/ui/Button.svelte";
	import Card from "#lib/ui/Card.svelte";
	import type { Href } from "#lib/ui/href.js";
	import IconTile from "#lib/ui/IconTile.svelte";
	import { ICON_SIZE, icons } from "#lib/ui/icons.js";
	import Row from "#lib/ui/Row.svelte";
	import type { VisitFailure } from "./class-visit.svelte.js";

	interface Props {
		/** The pupils of the class; absent while they are read. */
		roster?: VisitRoster | null;
		failure?: VisitFailure | null;
		/** The print for the teacher. */
		printHref: Href | null;
		/** The plain desk, the way back when the class cannot be shown. */
		deskHref: Href;
		/** "Chiudi visita" is waiting for the server. */
		closing?: boolean;
		onclose: () => void;
	}

	const {
		roster = null,
		failure = null,
		printHref,
		deskHref,
		closing = false,
		onclose,
	}: Props = $props();
	const i18n = useI18n();
	const t = (key: string, params?: Record<string, string | number>): string =>
		i18n.t(`circulation.visits.desk.${key}`, params);
	const VisitsIcon = icons.visits;

	/** The open loans lent before today: the books to bring back. */
	const toBring = $derived(
		(roster?.pupils ?? []).flatMap((p) => p.loans.filter((l) => !l.issuedToday)),
	);
	const late = $derived(toBring.filter((l) => l.overdue).length);
</script>

{#if failure}
	<Alert tone="error" padded as="div" data-testid="visit-failed" data-failure={failure}>
		<div class="space-y-3">
			<p>{t(failure === "notFound" ? "notFound" : "failed")}</p>
			<Button size="sm" icon={icons.back} href={deskHref} data-testid="visit-back">
				{t("back")}
			</Button>
		</div>
	</Alert>
{:else if roster}
	<Card
		as="section"
		variant="outlined"
		class="border-primary-500"
		data-testid="visit-banner"
		data-class={roster.classGroupId}
	>
		<Row justify="between" align="center" gap="4">
			<Row align="center" gap="3" wrap={false} class="min-w-0">
				<IconTile class="preset-filled-primary-500">
					<VisitsIcon size={ICON_SIZE.lg} aria-hidden="true" />
				</IconTile>
				<Row column gap="1" class="min-w-0">
					<h2 class="text-lg font-semibold" data-testid="visit-title">
						{t("title", { label: roster.classLabel })}
					</h2>
					<Row gap="2" data-testid="visit-counts">
						<Badge icon={icons.patrons} data-testid="visit-count-pupils">
							{t("pupils", { count: roster.pupils.length })}
						</Badge>
						<Badge icon={icons.book} data-testid="visit-count-to-bring">
							{t("toBring", { count: toBring.length })}
						</Badge>
						{#if late > 0}
							<Badge tone="error" icon={icons.overdue} data-testid="visit-count-late">
								{t("late", { count: late })}
							</Badge>
						{/if}
					</Row>
				</Row>
			</Row>
			<Row gap="2">
				{#if printHref !== null}
					<Button
						icon={icons.print}
						href={printHref}
						target="_blank"
						rel="noopener"
						data-testid="visit-print"
					>
						{t("print")}
					</Button>
				{/if}
				<Button
					variant="primary"
					icon={icons.confirm}
					onclick={onclose}
					disabled={closing}
					data-testid="visit-close"
				>
					{t("close")}
				</Button>
			</Row>
		</Row>
	</Card>
{/if}
