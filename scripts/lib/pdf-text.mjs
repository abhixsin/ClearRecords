// Zero-dependency PDF ToUnicode CMap text extractor using Node.js zlib
import zlib from 'node:zlib';

function parseCMap(cmapStr) {
  const map = new Map();
  const bfcharRegex = /beginbfchar\s*([\s\S]*?)\s*endbfchar/g;
  let bm;
  while ((bm = bfcharRegex.exec(cmapStr)) !== null) {
    const lineRegex = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let lm;
    while ((lm = lineRegex.exec(bm[1])) !== null) {
      const code = lm[1].toUpperCase();
      const unicodeHex = lm[2];
      let ch = '';
      for (let i = 0; i < unicodeHex.length; i += 4) {
        ch += String.fromCharCode(parseInt(unicodeHex.slice(i, i + 4), 16));
      }
      map.set(code, ch);
    }
  }
  const bfrangeRegex = /beginbfrange\s*([\s\S]*?)\s*endbfrange/g;
  while ((bm = bfrangeRegex.exec(cmapStr)) !== null) {
    const lineRegex = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let lm;
    while ((lm = lineRegex.exec(bm[1])) !== null) {
      const start = parseInt(lm[1], 16);
      const end = parseInt(lm[2], 16);
      let dst = parseInt(lm[3], 16);
      const width = lm[1].length;
      for (let c = start; c <= end; c++) {
        map.set(c.toString(16).toUpperCase().padStart(width, '0'), String.fromCharCode(dst++));
      }
    }
  }
  return map;
}

function decodeHex(hex, cmap) {
  if (!cmap) return '';
  let out = '';
  const firstKey = cmap.keys().next().value;
  const step = firstKey ? firstKey.length : 2;
  for (let i = 0; i < hex.length; i += step) {
    const k = hex.slice(i, i + step).toUpperCase();
    out += cmap.get(k) ?? '';
  }
  return out;
}

export function extractTextFromPdfBuffer(buf) {
  const str = buf.toString('latin1');
  const objRegex = /(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g;
  const objects = new Map();
  let m;
  while ((m = objRegex.exec(str)) !== null) {
    const id = m[1];
    const body = m[2];
    const sm = body.match(/stream\r?\n([\s\S]*?)\r?\nendstream/);
    let streamText = null;
    if (sm) {
      try {
        streamText = zlib.inflateSync(Buffer.from(sm[1], 'latin1')).toString('utf8');
      } catch {
        streamText = sm[1];
      }
    }
    objects.set(id, { body, streamText });
  }

  const pages = [];
  for (const [id, obj] of objects) {
    if (/\/Type\s*\/Page\b/.test(obj.body) && !/\/Type\s*\/Pages\b/.test(obj.body)) {
      let resBody = obj.body;
      const resRef = obj.body.match(/\/Resources\s+(\d+)\s+0\s+R/);
      if (resRef && objects.get(resRef[1])) {
        resBody = objects.get(resRef[1]).body;
      }

      let fontDictStr = '';
      const fontRef = resBody.match(/\/Font\s+(\d+)\s+0\s+R/);
      if (fontRef && objects.get(fontRef[1])) {
        fontDictStr = objects.get(fontRef[1]).body;
      } else {
        const fontBlock = resBody.match(/\/Font\s*<<([\s\S]*?)>>/);
        if (fontBlock) fontDictStr = fontBlock[1];
      }

      const resFonts = {};
      const fRefs = [...fontDictStr.matchAll(/\/(F\d+)\s+(\d+)\s+0\s+R/g)];
      for (const [, fname, fid] of fRefs) {
        const fObj = objects.get(fid);
        const tu = fObj?.body.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
        if (tu && objects.get(tu[1])?.streamText) {
          resFonts[fname] = parseCMap(objects.get(tu[1]).streamText);
        }
      }

      const contentMatch = obj.body.match(/\/Contents\s+(\d+)\s+0\s+R/) || obj.body.match(/\/Contents\s*\[\s*([\d\sR]+)\]/);
      let contentText = '';
      if (contentMatch) {
        const ids = [...contentMatch[1].matchAll(/(\d+)\s+0\s+R/g)].map(x => x[1]);
        if (ids.length === 0 && /^\d+$/.test(contentMatch[1])) ids.push(contentMatch[1]);
        for (const cid of ids) {
          contentText += (objects.get(cid)?.streamText || '') + '\n';
        }
      }
      pages.push({ id: Number(id), resFonts, contentText });
    }
  }

  let fullText = '';
  for (const p of pages) {
    let currentFont = Object.keys(p.resFonts)[0] || 'F1';
    const tokens = p.contentText.match(/\/F\d+\s+[\d.]+\s+Tf|\[[\s\S]*?\]\s*TJ|<[0-9A-Fa-f]+>\s*Tj|\([^)]*\)\s*Tj|Td|TD|T\*|ET/g) || [];
    for (const tok of tokens) {
      const fm = tok.match(/^\/(F\d+)/);
      if (fm) { currentFont = fm[1]; continue; }
      const cmap = p.resFonts[currentFont];
      if (tok.endsWith('TJ')) {
        const parts = [...tok.matchAll(/<([0-9A-Fa-f]+)>|(-?\d+)/g)];
        for (const part of parts) {
          if (part[1]) fullText += decodeHex(part[1], cmap);
          else if (part[2] && Number(part[2]) < -120) fullText += ' ';
        }
      } else if (tok.endsWith('Tj')) {
        const hm = tok.match(/^<([0-9A-Fa-f]+)>/);
        if (hm) fullText += decodeHex(hm[1], cmap);
        else {
          const pm = tok.match(/^\(([^)]*)\)/);
          if (pm) fullText += pm[1];
        }
      } else if (tok === 'Td' || tok === 'TD' || tok === 'T*' || tok === 'ET') {
        fullText += '\n';
      }
    }
  }

  return fullText.replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
}
