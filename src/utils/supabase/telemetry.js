import { getSupabaseClient } from './client';

// Insert a telemetry row into `telemetry_data` table
// Insert or update a telemetry row. Matches existing row by `device_id` + `organisation_id`.
// If a matching row is found, we update it (keeping `created_at` intact). Otherwise we insert a new row.
export const upsertTelemetryByDevice = async (row) => {
    const client = getSupabaseClient();
    if (!client) {
        console.log('[upsertTelemetryByDevice] Supabase client not available');
        return { success: false, error: 'Client not available' };
    }

    const { device_id, organisation_id } = row || {};
    
    // Validate device_id exists
    if (!device_id) {
        console.error('[upsertTelemetryByDevice] device_id is missing or undefined');
        return { success: false, error: 'device_id required' };
    }

    let orgId = organisation_id;
    if (!orgId) {
        // Try to fetch organisation_id from devices table using device_id
        try {
            const { data: deviceRow, error: deviceErr } = await client
                .from('devices')
                .select('organisation_id')
                .eq('device_id', device_id)
                .maybeSingle();

            if (deviceErr) {
                console.warn('[upsertTelemetryByDevice] Failed to lookup organisation_id from devices table:', deviceErr && deviceErr.message ? deviceErr.message : deviceErr);
            } else if (deviceRow && deviceRow.organisation_id) {
                orgId = deviceRow.organisation_id;
                row.organisation_id = orgId;
            }
        } catch (err) {
            console.warn('[upsertTelemetryByDevice] Exception while fetching organisation_id:', err && err.message);
        }
    }

    if (!orgId) {
        console.warn('[upsertTelemetryByDevice] organisation_id missing and not found in devices table - device may be unpaired');
        // Return success=false but don't throw; telemetry is optional for unpaired devices
        return { success: false, error: 'organisation_id not found (device may be unpaired)', skipped: true };
    }

    try {
        // Try to find an existing row for this device+organisation
        const { data: existing, error: selectErr } = await client
            .from('telemetry_data')
            .select('id')
            .eq('device_id', device_id)
            .eq('organisation_id', orgId)
            .limit(1)
            .maybeSingle();

        if (selectErr) {
            console.error('[upsertTelemetryByDevice] Error selecting existing row:', selectErr && selectErr.message ? selectErr.message : selectErr);
            // Fallback to insert to avoid losing telemetry
        }

        if (existing && existing.id) {
            // Update only the telemetry columns (do not modify created_at)
            const updatePayload = { ...row };
            // Remove id if accidentally present
            delete updatePayload.id;

            const { data: updated, error: updateErr } = await client
                .from('telemetry_data')
                .update(updatePayload)
                .eq('id', existing.id)
                .select();

            if (updateErr) {
                console.error('[upsertTelemetryByDevice] Error updating telemetry:', updateErr && updateErr.message ? updateErr.message : updateErr);
                return { success: false, error: updateErr.message || updateErr };
            }

            // Also update devices.last_connected so dashboards relying on devices table show device as online
            try {
                const { error: devErr } = await client
                    .from('devices')
                    .update({ last_connected: row.last_connected })
                    .eq('device_id', device_id);
                if (devErr) {
                    console.warn('[upsertTelemetryByDevice] Failed to update devices.last_connected:', devErr && devErr.message ? devErr.message : devErr);
                } else {
                    console.log('[upsertTelemetryByDevice] devices.last_connected updated for device:', device_id);
                }
            } catch (devUpdateErr) {
                console.warn('[upsertTelemetryByDevice] Exception updating devices.last_connected:', devUpdateErr && devUpdateErr.message ? devUpdateErr.message : devUpdateErr);
            }

            return { success: true, data: updated };
        }

        // No existing row found -> insert new
        const { data: inserted, error: insertErr } = await client.from('telemetry_data').insert(row).select();
        if (insertErr) {
            console.error('[upsertTelemetryByDevice] Error inserting telemetry:', insertErr && insertErr.message ? insertErr.message : insertErr);
            return { success: false, error: insertErr.message || insertErr };
        }

        // After insert, also update devices.last_connected
        try {
            const { error: devErr } = await client
                .from('devices')
                .update({ last_connected: row.last_connected })
                .eq('device_id', device_id);
            if (devErr) {
                console.warn('[upsertTelemetryByDevice] Failed to update devices.last_connected after insert:', devErr && devErr.message ? devErr.message : devErr);
            } else {
                console.log('[upsertTelemetryByDevice] devices.last_connected updated (insert case) for device:', device_id);
            }
        } catch (devUpdateErr) {
            console.warn('[upsertTelemetryByDevice] Exception updating devices.last_connected after insert:', devUpdateErr && devUpdateErr.message ? devUpdateErr.message : devUpdateErr);
        }

        return { success: true, data: inserted };
    } catch (err) {
        console.error('[upsertTelemetryByDevice] Exception:', err && err.message ? err.message : err);
        return { success: false, error: err.message };
    }
};
