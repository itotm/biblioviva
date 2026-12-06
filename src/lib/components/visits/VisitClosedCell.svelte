<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<!-- The register's cell of the closing time (step 9.70): the time a visit was closed, or the state
     "In corso" (colour, icon and text) while it is going on. -->
<script lang="ts">
	import type { GridRow } from "#lib/components/DataGrid.svelte";
	import Row from "#lib/ui/Row.svelte";
	import StatusBadge from "#lib/ui/StatusBadge.svelte";
	import { VISIT_STATUS } from "#lib/ui/status.js";

	interface Props {
		row: GridRow;
	}

	const { row }: Props = $props();
</script>

<Row as="span" align="center" wrap={false} class="h-full" data-testid="visit-register-closed">
	{#if row.closed}
		{row.closed}
	{:else}
		<StatusBadge status={VISIT_STATUS.open} size="sm" />
	{/if}
</Row>
