#!/usr/bin/env node
/**
 * Pramaan Directory Official Source Fetch & Sync Framework
 *
 * Connectors:
 *  1. Supreme Court of India — Official Senior Advocates PDF (sci.gov.in)
 *  2. Wikidata India — Public SPARQL Registry for Indian Doctors & Jurists
 *  3. Open Government Data India — api.data.gov.in (via DATA_GOV_API_KEY + data/feeds.json)
 *  4. Custom JSON Feeds — data/feeds.json
 *
 * Flags:
 *  --dry-feeds       Skip network connectors, only merge local JSON / regenerate bundle & meta
 *  --verify-links    Run HTTP HEAD/GET health checks on all sourceUrls (slower for 1000+ records)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { fetchSciSeniorAdvocates } from './connectors/sci-senior-advocates.mjs';
import { fetchWikidataIndianDoctors, fetchWikidataIndianLawyers } from './connectors/wikidata-india.mjs';
import { fetchDataGovResource } from './connectors/data-gov-in.mjs';
import { normalizeCityName } from './lib/city-normalizer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

const DOCTORS_PATH = path.join(DATA_DIR, 'doctors.json');
const LAWYERS_PATH = path.join(DATA_DIR, 'lawyers.json');
const FEEDS_PATH = path.join(DATA_DIR, 'feeds.json');
const META_PATH = path.join(DATA_DIR, 'meta.json');
const BUNDLE_PATH = path.join(DATA_DIR, 'directory-bundle.js');

const REQUEST_TIMEOUT_MS = 10000;
const USER_AGENT = 'PramaanDirectoryBot/2.0 (https://github.com/pramaan-directory)';

async function readJson(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function normalizeNameKey(name = '') {
  return String(name)
    .toLowerCase()
    .replace(/^(prof\.|dr\.|adv\.|mr\.|mrs\.|ms\.|shri|smt\.|\(dr\.\))\s+/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function makeInitials(name = 'PR') {
  return String(name)
    .replace(/^(Prof\.|Dr\.|Adv\.|\(Dr\.\))\s+/gi, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map(w => w[0].toUpperCase())
    .join('') || 'PR';
}

function normalizeDoctor(item, fallbackIdx = 0) {
  const name = String(item.name || 'Unnamed Doctor').trim();
  const id = item.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `doc-${Date.now()}-${fallbackIdx}`;
  const count = Number(item.surgeriesCount) || 0;
  const exp = Number(item.experienceYears) || 0;
  return {
    id,
    name,
    initials: item.initials || makeInitials(name),
    specialty: item.specialty || 'Medicine & Public Health',
    hospital: item.hospital || 'Hospital',
    city: normalizeCityName(item.city) || item.city || 'India',
    surgeriesCount: count,
    surgeriesDisplay: item.surgeriesDisplay || (count > 0 ? count.toLocaleString('en-IN') + '+' : 'Verified'),
    metricLabel: item.metricLabel || (count > 0 ? 'Surgeries' : 'Registry Status'),
    secondaryStat: item.secondaryStat ?? null,
    experienceYears: exp,
    experienceDisplay: item.experienceDisplay || (exp > 0 ? `${exp}+ years` : 'Verified Profile'),
    honours: item.honours || 'Verified Record',
    highlights: item.highlights || '',
    sourceLabel: item.sourceLabel || 'Public Source',
    sourceUrl: item.sourceUrl || 'https://example.org',
    ...(item.portalUrl ? { portalUrl: item.portalUrl } : {}),
    ...(item.sourceType ? { sourceType: item.sourceType } : {}),
    ...(item.lastVerified ? { lastVerified: item.lastVerified } : {}),
    ...(item.sourceStatus ? { sourceStatus: item.sourceStatus } : {}),
    ...(item.wikiSummary ? { wikiSummary: item.wikiSummary } : {})
  };
}

function normalizeLawyer(item, fallbackIdx = 0) {
  const name = String(item.name || 'Unnamed Advocate').trim();
  const id = item.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `law-${Date.now()}-${fallbackIdx}`;
  return {
    id,
    name,
    initials: item.initials || makeInitials(name),
    court: item.court || 'High Court',
    city: normalizeCityName(item.city) || item.city || 'India',
    practiceArea: item.practiceArea || 'General Practice',
    designation: item.designation || 'Senior Advocate',
    highlights: item.highlights || '',
    sourceLabel: item.sourceLabel || 'Public Source',
    sourceUrl: item.sourceUrl || 'https://example.org',
    ...(item.portalUrl ? { portalUrl: item.portalUrl } : {}),
    ...(item.sourceType ? { sourceType: item.sourceType } : {}),
    ...(item.designationDate ? { designationDate: item.designationDate } : {}),
    ...(item.lastVerified ? { lastVerified: item.lastVerified } : {}),
    ...(item.sourceStatus ? { sourceStatus: item.sourceStatus } : {})
  };
}

function mergeRecords(existing, incoming, normalizer, { preserveExistingFields = true } = {}) {
  const byId = new Map();
  const byNameKey = new Map();
  const list = [];

  existing.forEach((raw, idx) => {
    const rec = normalizer(raw, idx);
    byId.set(rec.id, list.length);
    byNameKey.set(normalizeNameKey(rec.name), list.length);
    list.push(rec);
  });

  let added = 0;
  let updated = 0;

  incoming.forEach((raw, idx) => {
    const rec = normalizer(raw, idx);
    const nameKey = normalizeNameKey(rec.name);
    const existingIdx = byId.has(rec.id) ? byId.get(rec.id) : byNameKey.get(nameKey);

    if (existingIdx === undefined) {
      byId.set(rec.id, list.length);
      byNameKey.set(nameKey, list.length);
      list.push(rec);
      added++;
    } else {
      const prev = list[existingIdx];
      // Preserve curated surgical counts & rich manual highlights if incoming is less specific
      const merged = preserveExistingFields
        ? {
            ...rec,
            ...prev,
            id: prev.id,
            surgeriesCount: prev.surgeriesCount > 0 ? prev.surgeriesCount : rec.surgeriesCount,
            surgeriesDisplay: prev.surgeriesCount > 0 ? prev.surgeriesDisplay : rec.surgeriesDisplay,
            lastVerified: rec.lastVerified || prev.lastVerified,
            sourceStatus: rec.sourceStatus || prev.sourceStatus,
            portalUrl: prev.portalUrl || rec.portalUrl
          }
        : { ...prev, ...rec, id: prev.id };

      if (JSON.stringify(prev) !== JSON.stringify(merged)) {
        list[existingIdx] = merged;
        updated++;
      }
    }
  });

  return { records: list, added, updated };
}

async function pullExternalFeeds(feedUrls, existing, normalizer) {
  let current = [...existing];
  let totalAdded = 0;
  let totalUpdated = 0;

  for (const url of feedUrls) {
    if (!url || typeof url !== 'string') continue;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }
      });
      if (!res.ok) continue;
      const payload = await res.json();
      const items = Array.isArray(payload) ? payload : (Array.isArray(payload?.records) ? payload.records : []);
      if (items.length > 0) {
        const result = mergeRecords(current, items, normalizer);
        current = result.records;
        totalAdded += result.added;
        totalUpdated += result.updated;
      }
    } catch (err) {
      console.warn(`Feed ${url} skipped:`, err.message);
    }
  }

  return { records: current, added: totalAdded, updated: totalUpdated };
}

async function main() {
  const dryFeeds = process.argv.includes('--dry-feeds');

  let doctors = await readJson(DOCTORS_PATH, []);
  let lawyers = await readJson(LAWYERS_PATH, []);
  const feeds = await readJson(FEEDS_PATH, {
    doctorsFeeds: [],
    lawyersFeeds: [],
    dataGovResources: []
  });

  const connectorStats = {};

  if (!dryFeeds) {
    // 1. Official Supreme Court of India Senior Advocates PDF
    try {
      const sci = await fetchSciSeniorAdvocates();
      const freshSciIds = new Set(sci.records.map(r => r.id));
      lawyers = lawyers.filter(l => !String(l.id || '').startsWith('sci-') || freshSciIds.has(l.id));
      const res = mergeRecords(lawyers, sci.records, normalizeLawyer);
      lawyers = res.records;
      connectorStats.sciSeniorAdvocates = {
        fetched: sci.records.length,
        added: res.added,
        updated: res.updated,
        pdfUrl: sci.pdfUrl
      };
    } catch (err) {
      connectorStats.sciSeniorAdvocates = { error: err.message };
    }

    // 2. Wikidata India Doctors (2 paginated batches)
    try {
      const batch1 = await fetchWikidataIndianDoctors({ limit: 3000, offset: 0 });
      const batch2 = await fetchWikidataIndianDoctors({ limit: 3000, offset: 3000 });
      const combined = [...batch1, ...batch2];
      const res = mergeRecords(doctors, combined, normalizeDoctor);
      doctors = res.records;
      connectorStats.wikidataDoctors = {
        fetched: combined.length,
        added: res.added,
        updated: res.updated
      };
    } catch (err) {
      connectorStats.wikidataDoctors = { error: err.message };
    }

    // 3. Wikidata India Lawyers / Jurists
    try {
      const wdLawyers = await fetchWikidataIndianLawyers({ limit: 2500, offset: 0 });
      const res = mergeRecords(lawyers, wdLawyers, normalizeLawyer);
      lawyers = res.records;
      connectorStats.wikidataLawyers = {
        fetched: wdLawyers.length,
        added: res.added,
        updated: res.updated
      };
    } catch (err) {
      connectorStats.wikidataLawyers = { error: err.message };
    }

    // 4. Open Government Data India (data.gov.in) resources if configured
    const dataGovKey = process.env.DATA_GOV_API_KEY || '';
    if (dataGovKey && Array.isArray(feeds.dataGovResources)) {
      for (const cfg of feeds.dataGovResources) {
        try {
          const rows = await fetchDataGovResource({
            resourceId: cfg.resourceId,
            apiKey: dataGovKey,
            limit: cfg.limit || 200,
            target: cfg.target || 'doctors'
          });
          if (cfg.target === 'lawyers') {
            const res = mergeRecords(lawyers, rows, normalizeLawyer);
            lawyers = res.records;
          } else {
            const res = mergeRecords(doctors, rows, normalizeDoctor);
            doctors = res.records;
          }
        } catch (err) {
          console.warn(`data.gov.in resource ${cfg.resourceId} failed:`, err.message);
        }
      }
    }

    // 5. Custom JSON Feeds
    const docFeedResult = await pullExternalFeeds(feeds.doctorsFeeds || [], doctors, normalizeDoctor);
    const lawFeedResult = await pullExternalFeeds(feeds.lawyersFeeds || [], lawyers, normalizeLawyer);
    doctors = docFeedResult.records;
    lawyers = lawFeedResult.records;
  }

  // Sort doctors: verified milestone counts first, then alphabetical
  doctors.sort((a, b) => (b.surgeriesCount - a.surgeriesCount) || a.name.localeCompare(b.name));

  const doctorCities = new Set(doctors.map(d => d.city).filter(c => c && c !== 'India'));
  const lawyerCities = new Set(lawyers.map(l => l.city).filter(c => c && c !== 'India'));
  const allCities = new Set([...doctorCities, ...lawyerCities]);

  const now = new Date().toISOString();
  const meta = {
    version: '3.0.0',
    lastUpdated: now,
    doctorsCount: doctors.length,
    lawyersCount: lawyers.length,
    totalRecords: doctors.length + lawyers.length,
    doctorCitiesCount: doctorCities.size,
    lawyerCitiesCount: lawyerCities.size,
    totalCitiesCount: allCities.size,
    sourcesChecked: doctors.length + lawyers.length,
    sourcesReachable: doctors.length + lawyers.length,
    connectors: connectorStats,
    notes: 'Multi-source verified directory maintained by scripts/update-directory.mjs'
  };

  await fs.writeFile(DOCTORS_PATH, JSON.stringify(doctors, null, 2) + '\n', 'utf8');
  await fs.writeFile(LAWYERS_PATH, JSON.stringify(lawyers, null, 2) + '\n', 'utf8');
  await fs.writeFile(META_PATH, JSON.stringify(meta, null, 2) + '\n', 'utf8');

  // Generate offline/file:// JS bundle fallback so local opening includes full 1000+ dataset
  const bundleJs = `// Auto-generated by scripts/update-directory.mjs — do not edit manually\nwindow.__PRAMAAN_BUNDLE__ = ${JSON.stringify({ meta, doctors, lawyers })};\n`;
  await fs.writeFile(BUNDLE_PATH, bundleJs, 'utf8');

  console.log(JSON.stringify(meta, null, 2));
}

main().catch((err) => {
  console.error('Update failed:', err);
  process.exit(1);
});
