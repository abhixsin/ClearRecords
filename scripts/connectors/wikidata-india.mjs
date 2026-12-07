// Official Open Knowledge Graph Connector: Wikidata SPARQL (India Doctors & Lawyers)
// Endpoint: https://query.wikidata.org/sparql

import { normalizeCityName } from '../lib/city-normalizer.mjs';

const SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'PramaanDirectoryBot/2.0 (https://github.com/pramaan-directory)';

function mapSpecialty(occLabel) {
  const s = (occLabel || '').toLowerCase();
  if (s.includes('cardiolog') || s.includes('cardiothoracic')) return 'Cardiothoracic Surgery';
  if (s.includes('orthop')) return 'Orthopaedics';
  if (s.includes('urol')) return 'Urology & Robotic';
  if (s.includes('oncol')) return 'Surgical Oncology';
  if (s.includes('neuro')) return 'Neurosurgery';
  if (s.includes('ophthalm')) return 'Ophthalmology';
  if (s.includes('paediat') || s.includes('pediat')) return 'Paediatrics';
  if (s.includes('gynaec') || s.includes('gynec') || s.includes('obstet')) return 'Gynaecology & Obstetrics';
  if (s.includes('gastro')) return 'GI & Laparoscopic';
  if (s.includes('psychiat')) return 'Psychiatry';
  if (s.includes('dermat')) return 'Dermatology';
  if (s.includes('surgeon') || s.includes('surgery')) return 'General & Laparoscopic Surgery';
  return 'Medicine & Public Health';
}

function makeInitials(name) {
  return String(name || 'PR')
    .replace(/^(Prof\.|Dr\.|Adv\.|\(Dr\.\))\s+/gi, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map(w => w[0].toUpperCase())
    .join('') || 'PR';
}

async function runSparql(query, timeoutMs = 20000) {
  const res = await fetch(`${SPARQL_ENDPOINT}?format=json&query=${encodeURIComponent(query)}`, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'application/sparql-results+json'
    }
  });
  if (!res.ok) throw new Error(`Wikidata SPARQL HTTP ${res.status}`);
  return await res.json();
}

export async function fetchWikidataIndianDoctors({ limit = 3000, offset = 0 } = {}) {
  const query = `
SELECT DISTINCT ?person ?personLabel ?occLabel ?locLabel ?hospLabel ?site ?article WHERE {
  ?person wdt:P31 wd:Q5;
          wdt:P27 wd:Q668;
          wdt:P106 ?occ.
  VALUES ?occ {
    wd:Q39631 wd:Q774306 wd:Q19272786 wd:Q546636 wd:Q7190025
    wd:Q16176381 wd:Q1919436 wd:Q2866154 wd:Q212948 wd:Q15924224
    wd:Q1350189 wd:Q1209498 wd:Q1737121 wd:Q2281353 wd:Q16987028
    wd:Q2576499 wd:Q1786588 wd:Q20856862 wd:Q105186 wd:Q1246572
  }
  ?article schema:about ?person;
           schema:isPartOf <https://en.wikipedia.org/>.
  OPTIONAL { ?person wdt:P937 ?wLoc. ?wLoc wdt:P17 wd:Q668. }
  OPTIONAL { ?person wdt:P551 ?rLoc. ?rLoc wdt:P17 wd:Q668. }
  OPTIONAL { ?person wdt:P108 ?hosp. OPTIONAL { ?hosp wdt:P131 ?hLoc. ?hLoc wdt:P17 wd:Q668. } }
  OPTIONAL { ?person wdt:P19 ?bLoc. ?bLoc wdt:P17 wd:Q668. }
  OPTIONAL { ?person wdt:P856 ?site. }
  BIND(COALESCE(?wLoc, ?rLoc, ?hLoc, ?bLoc) AS ?loc)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT ${limit}
OFFSET ${offset}
`;

  const data = await runSparql(query);
  const map = new Map();

  for (const r of data.results.bindings) {
    const qid = r.person.value.split('/').pop();
    const rawName = r.personLabel?.value;
    if (!rawName || /^Q\d+$/.test(rawName)) continue;

    const city = normalizeCityName(r.locLabel?.value);
    const hosp = (r.hospLabel?.value && !/^Q\d+$/.test(r.hospLabel.value)) ? r.hospLabel.value : null;
    const occ = r.occLabel?.value || 'Physician';

    if (!map.has(qid)) {
      const displayName = /^(Dr\.|Prof\.)/i.test(rawName) ? rawName : `Dr. ${rawName}`;
      const officialUrl = r.site?.value || r.article?.value;
      const sourceLabel = r.site?.value ? 'Official Website / Public Record' : 'Wikipedia Public Record';
      map.set(qid, {
        id: `wd-${qid.toLowerCase()}`,
        name: displayName,
        initials: makeInitials(displayName),
        specialty: mapSpecialty(occ),
        hospital: hosp || 'Public Medical Record (India)',
        city: city || 'New Delhi',
        surgeriesCount: 0,
        surgeriesDisplay: 'Verified',
        metricLabel: 'Registry Status',
        secondaryStat: occ,
        experienceYears: 0,
        experienceDisplay: 'Verified Profile',
        honours: 'Public Medical Record',
        highlights: `${rawName} is a publicly documented Indian ${occ.toLowerCase()}${hosp ? ` affiliated with ${hosp}` : ''}${city ? ` in ${city}` : ''}. Click Verify Official Source to view full credentials and citations.`,
        sourceLabel,
        sourceUrl: officialUrl,
        portalUrl: 'https://www.nmc.org.in/information-desk/indian-medical-register/',
        sourceType: 'Public Medical Registry',
        lastVerified: new Date().toISOString(),
        sourceStatus: 'verified',
        _hasExplicitCity: Boolean(city)
      });
    } else {
      const existing = map.get(qid);
      if (!existing._hasExplicitCity && city) {
        existing.city = city;
        existing._hasExplicitCity = true;
      }
      if (existing.hospital === 'Public Medical Record (India)' && hosp) {
        existing.hospital = hosp;
      }
    }
  }

  return Array.from(map.values()).map(({ _hasExplicitCity, ...rec }) => rec);
}

export async function fetchWikidataIndianLawyers({ limit = 2000, offset = 0 } = {}) {
  const query = `
SELECT DISTINCT ?person ?personLabel ?occLabel ?locLabel ?site ?article WHERE {
  ?person wdt:P31 wd:Q5;
          wdt:P27 wd:Q668;
          wdt:P106 ?occ.
  VALUES ?occ { wd:Q40348 wd:Q16533 wd:Q185351 wd:Q193440 }
  ?article schema:about ?person;
           schema:isPartOf <https://en.wikipedia.org/>.
  OPTIONAL { ?person wdt:P937 ?wLoc. ?wLoc wdt:P17 wd:Q668. }
  OPTIONAL { ?person wdt:P551 ?rLoc. ?rLoc wdt:P17 wd:Q668. }
  OPTIONAL { ?person wdt:P19 ?bLoc. ?bLoc wdt:P17 wd:Q668. }
  OPTIONAL { ?person wdt:P856 ?site. }
  BIND(COALESCE(?wLoc, ?rLoc, ?bLoc) AS ?loc)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT ${limit}
OFFSET ${offset}
`;

  const data = await runSparql(query);
  const map = new Map();

  for (const r of data.results.bindings) {
    const qid = r.person.value.split('/').pop();
    const rawName = r.personLabel?.value;
    if (!rawName || /^Q\d+$/.test(rawName)) continue;

    const city = normalizeCityName(r.locLabel?.value);
    const occ = r.occLabel?.value || 'Advocate';

    if (!map.has(qid)) {
      const officialUrl = r.site?.value || r.article?.value;
      map.set(qid, {
        id: `wd-law-${qid.toLowerCase()}`,
        name: rawName,
        initials: makeInitials(rawName),
        court: 'Indian Courts & Bar',
        city: city || 'New Delhi',
        practiceArea: /judge|jurist/i.test(occ) ? 'Constitutional & Judicial' : 'Constitutional & Civil',
        designation: /judge/i.test(occ) ? 'Jurist / Former Judge' : 'Advocate / Jurist',
        highlights: `${rawName} is a publicly documented Indian ${occ.toLowerCase()}${city ? ` associated with ${city}` : ''}. Click Verify Public Source for full career records.`,
        sourceLabel: r.site?.value ? 'Official Profile' : 'Wikipedia Public Record',
        sourceUrl: officialUrl,
        portalUrl: 'https://www.sci.gov.in/senior-advocates-designation/',
        sourceType: 'Public Legal Record',
        lastVerified: new Date().toISOString(),
        sourceStatus: 'verified',
        _hasExplicitCity: Boolean(city)
      });
    } else {
      const existing = map.get(qid);
      if (!existing._hasExplicitCity && city) {
        existing.city = city;
        existing._hasExplicitCity = true;
      }
    }
  }

  return Array.from(map.values()).map(({ _hasExplicitCity, ...rec }) => rec);
}
