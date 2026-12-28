/* Text normalisation shared by the indexer and (later) the API, so stored chunks, user questions and
   quote/grounding checks all compare the same characters.
     synonymRewriter(map)  (s) => s with config/synonyms.json applied
     normalize(text)  unicode minus → "-", NBSP-type spaces → " ", "60 °C" → "60°C"; keeps line breaks */
'use strict';

function normalize(s) {
  return String(s)
    .replace(/[   ]/g, ' ')        // no-break spaces
    .replace(/−/g, '-')                      // unicode minus sign
    .replace(/[ \t]*°[ \t]*([CF])\b/g, '°$1');      // "60 °C" / "60° C" → "60°C"
}

// Visitor words -> the site's words (config/synonyms.json), longest first, whole words, case ignored
function synonymRewriter(map) {
  if (!map || !Object.keys(map).length) return (s) => s;
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  const esc = (k) => k.replace(/[-]/g, '\\-').replace(/ /g, '\\s+');
  const re = new RegExp(`(^|[^A-Za-z0-9])(${keys.map(esc).join('|')})(?=$|[^A-Za-z0-9])`, 'gi');
  return (s) => s.replace(re, (m, pre, word) => pre + map[word.toLowerCase().replace(/\s+/g, ' ')]);
}

module.exports = { normalize, synonymRewriter };

if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(normalize('IP66, −10 to +60 °C'), 'IP66, -10 to +60°C');
  assert.strictEqual(normalize('-10 to +60°C'), '-10 to +60°C');
  assert.strictEqual(normalize('a b c'), 'a b c');
  assert.strictEqual(normalize('line 1\nline 2'), 'line 1\nline 2');
  console.log('normalize: ok');
}
