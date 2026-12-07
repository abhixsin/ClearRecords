// Official Connector: Supreme Court of India — Designated Senior Advocates
// Portal: https://www.sci.gov.in/senior-advocates-designation/

import { extractTextFromPdfBuffer } from '../lib/pdf-text.mjs';
import { extractCityFromAddress } from '../lib/city-normalizer.mjs';

const SCI_PORTAL_URL = 'https://www.sci.gov.in/senior-advocates-designation/';
const FALLBACK_PDF_URL = 'https://cdnbbsr.s3waas.gov.in/s3ec0490f1f4972d133619a60c30f3559e/uploads/2026/09/2026090317-1.pdf';

function cleanAdvocateName(raw) {
  return raw
    .replace(/^(Mr\.|Mrs\.|Ms\.|Miss|Shri|Smt\.)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeInitials(name) {
  return name
    .replace(/^(Prof\.|Dr\.|Adv\.|Justice)\s+/gi, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map(w => w[0].toUpperCase())
    .join('') || 'SA';
}

function inferPracticeArea(remarks) {
  const r = remarks.toLowerCase();
  if (r.includes('advocate general') || r.includes('solicitor')) return 'Constitutional & Public Law';
  if (r.includes('former judge') || r.includes('former chief justice')) return 'Appellate & Constitutional';
  if (r.includes('advocate-on-record')) return 'Supreme Court Practice';
  return 'Constitutional & Civil';
}

export async function fetchSciSeniorAdvocates({ timeoutMs = 15000 } = {}) {
  let pdfUrl = FALLBACK_PDF_URL;
  let listTitle = 'Supreme Court of India Senior Advocates List';

  try {
    const pageRes = await fetch(SCI_PORTAL_URL, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml'
      }
    });
    if (pageRes.ok) {
      const html = await pageRes.text();
      const matches = [...html.matchAll(/<a[^>]*href=["']([^"']*\.pdf[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)]
        .map(m => ({
          url: m[1],
          text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        }))
        .filter(l => /list of senior advocates designated by the supreme court/i.test(l.text));
      if (matches[0]) {
        pdfUrl = matches[0].url;
        listTitle = matches[0].text;
      }
    }
  } catch {
    // Use fallback official PDF URL if portal index is temporarily slow
  }

  let pdfRes = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      pdfRes = await fetch(pdfUrl, {
        signal: AbortSignal.timeout(timeoutMs * 2),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/pdf,*/*',
          'Referer': 'https://www.sci.gov.in/'
        }
      });
      if (pdfRes.ok) break;
    } catch (err) {
      if (attempt === 2) throw err;
    }
  }
  if (!pdfRes || !pdfRes.ok) {
    throw new Error(`SCI PDF download failed: HTTP ${pdfRes?.status || 'network'}`);
  }

  const buf = Buffer.from(await pdfRes.arrayBuffer());
  const rawText = extractTextFromPdfBuffer(buf);

  const lines = rawText
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .filter(l =>
      !/^Page \d+ of \d+$/i.test(l) &&
      !/^S\.\s*No\.$/i.test(l) &&
      !/^Name of the Senior Advocate$/i.test(l)
    );

  const records = [];
  let lastSn = 0;
  const isNextSerial = (line) => {
    if (!/^\d{1,4}$/.test(line)) return false;
    const n = Number(line);
    return n > lastSn && n <= lastSn + 20;
  };

  let i = 0;
  while (i < lines.length) {
    if (isNextSerial(lines[i])) {
      const sn = Number(lines[i]);
      lastSn = sn;
      let j = i + 1;
      const block = [];
      while (j < lines.length && !isNextSerial(lines[j])) {
        if (
          !/^Note\s*:/i.test(lines[j]) &&
          !/^SUPREME COURT OF INDIA/i.test(lines[j]) &&
          !/^LIST OF SENIOR/i.test(lines[j]) &&
          !/^FROM TIME TO TIME/i.test(lines[j]) &&
          !/^\(As on/i.test(lines[j]) &&
          !/^(Address|Date of|designation|as Senior|Advocate|Remarks|S\.|No\.)$/i.test(lines[j])
        ) {
          block.push(lines[j]);
        }
        j++;
      }

      const dateIdx = block.findIndex(l => /^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/.test(l));
      if (dateIdx >= 1) {
        const designationDate = block[dateIdx];
        const remarks = block
          .slice(dateIdx + 1)
          .join(' ')
          .replace(/\*+\s*Page$/i, '')
          .replace(/\s+/g, ' ')
          .trim() || 'Senior Advocate';

        const preDate = block.slice(0, dateIdx);
        const nameParts = [preDate[0]];
        let addrStart = 1;
        for (let k = 1; k < preDate.length; k++) {
          const line = preDate[k];
          if (
            k === 1 &&
            !/^(Address|\d|Off|Res|Plot|Flat|House|Chamber|Sector|No\.|[A-Z]-\d|P\.O\.|C\/o|H\.No|S\/o|Bungalow|Villa|Tower|Near|Opp|Behind|The |“|Residence)/i.test(line) &&
            line.length < 35 &&
            !/\d{3,}/.test(line) &&
            !/,/.test(line)
          ) {
            nameParts.push(line);
            addrStart = k + 1;
          } else {
            break;
          }
        }

        const displayName = cleanAdvocateName(nameParts.join(' '));
        const address = preDate.slice(addrStart).join(' ').replace(/\s+/g, ' ').trim();
        if (displayName && displayName.length >= 3) {
          const extractedCity = extractCityFromAddress(address) || 'New Delhi';
          const id = `sci-${sn}-${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
          records.push({
            id,
            name: displayName,
            initials: makeInitials(displayName),
            court: 'Supreme Court of India',
            city: extractedCity,
            practiceArea: inferPracticeArea(remarks),
            designation: 'Senior Advocate',
            highlights: `Designated Senior Advocate by the Supreme Court of India on ${designationDate} (${remarks}). Registered location: ${address || 'New Delhi'}.`,
            sourceLabel: 'Supreme Court of India Official List',
            sourceUrl: pdfUrl,
            portalUrl: SCI_PORTAL_URL,
            sourceType: 'Official Court PDF',
            designationDate,
            lastVerified: new Date().toISOString(),
            sourceStatus: 'verified'
          });
        }
      }
      i = j;
    } else {
      i++;
    }
  }

  return {
    source: 'sci-senior-advocates',
    portalUrl: SCI_PORTAL_URL,
    pdfUrl,
    listTitle,
    records
  };
}
