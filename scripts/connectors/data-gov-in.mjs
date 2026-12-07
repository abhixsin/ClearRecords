// Official Connector: Open Government Data (OGD) Platform India (data.gov.in)
// API pattern: https://api.data.gov.in/resource/{resourceId}?api-key={key}&format=json

import { normalizeCityName } from '../lib/city-normalizer.mjs';

export async function fetchDataGovResource({ resourceId, apiKey, limit = 100, offset = 0, target = 'doctors' }) {
  if (!resourceId || !apiKey) {
    return [];
  }
  const url = `https://api.data.gov.in/resource/${encodeURIComponent(resourceId)}?api-key=${encodeURIComponent(apiKey)}&format=json&limit=${limit}&offset=${offset}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(15000),
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) {
    throw new Error(`data.gov.in HTTP ${res.status}`);
  }
  const payload = await res.json();
  const rows = Array.isArray(payload?.records) ? payload.records : [];
  const portalUrl = `https://www.data.gov.in/resource/${encodeURIComponent(resourceId)}`;

  return rows.map((row, idx) => {
    const name = row.doctor_name || row.hospital_name || row.facility_name || row.name || `OGD Record #${idx + 1}`;
    const city = normalizeCityName(row.city || row.district || row.location_name || row.state) || 'India';
    const org = row.hospital_name || row.facility_name || row.organization || row.department || 'Government Registry';
    const spec = row.specialty || row.discipline || row.hospital_category || row.category || 'Public Health';
    const initials = name.split(/\s+/).filter(Boolean).slice(-2).map(w => w[0].toUpperCase()).join('') || 'GO';

    if (target === 'lawyers') {
      return {
        id: `ogd-law-${resourceId}-${idx}`,
        name,
        initials,
        court: row.court || 'Official Government Registry',
        city,
        practiceArea: spec,
        designation: row.designation || 'Registered Advocate',
        highlights: `Fetched from Open Government Data India (Resource ${resourceId}).`,
        sourceLabel: 'data.gov.in Official Dataset',
        sourceUrl: portalUrl,
        portalUrl,
        sourceType: 'data.gov.in API',
        lastVerified: new Date().toISOString(),
        sourceStatus: 'verified'
      };
    }

    return {
      id: `ogd-doc-${resourceId}-${idx}`,
      name,
      initials,
      specialty: spec,
      hospital: org,
      city,
      surgeriesCount: Number(row.surgeries_count) || 0,
      surgeriesDisplay: row.surgeries_count ? `${Number(row.surgeries_count).toLocaleString('en-IN')}+` : 'Official Record',
      metricLabel: 'Registry Status',
      secondaryStat: row.state ? `State: ${row.state}` : null,
      experienceYears: Number(row.experience_years) || 0,
      experienceDisplay: row.experience_years ? `${row.experience_years}+ years` : 'Gov. Verified',
      honours: 'data.gov.in Registry',
      highlights: `Official record retrieved from Open Government Data Platform India (${org}, ${city}).`,
      sourceLabel: 'data.gov.in Official Dataset',
      sourceUrl: portalUrl,
      portalUrl,
      sourceType: 'data.gov.in API',
      lastVerified: new Date().toISOString(),
      sourceStatus: 'verified'
    };
  });
}
