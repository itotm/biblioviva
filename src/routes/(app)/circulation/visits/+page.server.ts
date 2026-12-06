// SPDX-License-Identifier: GPL-3.0-or-later
import { requirePermission } from "#lib/server/auth/load-guard.js";
import { can } from "#lib/server/auth/rbac.js";
import { requireClassVisits } from "#lib/server/features.js";
import type { PageServerLoad } from "./$types";

/**
 * The visits of the classes (step 9.70): `loans`, and only while `circulation.classVisits.enabled`
 * is on (404 otherwise); the timetable is written by `admin` alone (Q171).
 */
export const load: PageServerLoad = ({ locals }) => {
	const user = requirePermission(locals, "loans");
	requireClassVisits();
	return { canWrite: can(user, "admin") };
};
