import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const app = await readFile(new URL('../app/src/main/assets/www/app.js', import.meta.url), 'utf8');
const fix = await readFile(new URL('../app/src/main/assets/www/wn-search-fix.js', import.meta.url), 'utf8');

test('reverse geocoding sets only a valid country code and is time-bounded', async () => {
  const fn = app.slice(app.indexOf('  async function reverse('), app.indexOf('  async function weather('));
  assert.ok(fn.includes('AbortSignal.timeout(5000)'));
  const requests = [];
  const context = { NOM: 'https://nominatim.test', userCountry: null, window: {}, AbortSignal,
    fetch: async (url, options) => { requests.push({url, options}); return {ok:true, json:async()=>({address:{country_code:'gb'}, name:'London'})}; } };
  const result = await vm.runInNewContext(`(async()=>{${fn}; return await reverse(-0.1,51.5)})()`, context);
  assert.equal(result, 'London');
  assert.equal(context.userCountry, 'gb');
  assert.equal(context.window.__wnCountry, 'gb');
  assert.match(requests.at(-1).url, /zoom=10/);
  assert.equal(requests.at(-1).options.signal.aborted, false);
});

test('search only scopes Nominatim when GPS supplied a country; no ZA default remains', async () => {
  const line = app.split('\n').find(x => x.includes('var nomUrl = NOM +'));
  assert.ok(line, 'Nominatim URL builder found');
  for (const cc of ['', 'gb']) {
    const NOM = 'https://nominatim.test', queryText='cafe', viewbox='';
    const url = vm.runInNewContext(`(()=>{${line}; return nomUrl})()`, {NOM, queryText, cc, viewbox, encodeURIComponent});
    assert.equal(new URL(url).searchParams.get('countrycodes'), cc || null);
  }
  assert.doesNotMatch(app + fix, /countrycodes=za|userCountry\s*=\s*["']za|South Africa/);
  assert.match(app, /&lat=" \+ fix\.lat \+ "&lon=" \+ fix\.lng/);
  assert.match(app, /return !cc \|\| x\.address\.country_code === cc/);
});
