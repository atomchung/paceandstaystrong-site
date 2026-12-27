// Run with node --test scripts/pair.test.cjs. No network or real clipboard.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const html = readFileSync(require.resolve('../pair.html'), 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

function pair(language, hash) {
  const elements = {};
  for (const [tag, id] of html.matchAll(/<[^>]+? id="([^"]+)"[^>]*>/g)) {
    elements[id] = {
      classList: { toggle() {} },
      setAttribute() {},
      href: tag.match(/href="([^"]+)"/)?.[1],
    };
  }
  const endpoint = html.match(/data-endpoint="([^"]+)"/)[1];
  elements.none.parentElement = { dataset: { endpoint } };
  const location = { hash, href: 'https://example.org/pair.html' + hash };
  const clipboard = {
    async writeText(text) { this.text = text; },
  };
  const document = {
    getElementById: id => elements[id],
    documentElement: {},
    querySelectorAll: () => [],
  };
  runInNewContext(script, {
    document, location, navigator: { languages: [language], clipboard },
    addEventListener() {}, Date: { now: () => 29972321 * 60000 + 59999 },
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'Asia/Taipei' }) }) },
  });
  return { elements, location, clipboard, lang: document.documentElement.lang };
}

test('the inline script and style match the offline CSP', () => {
  for (const tag of ['script', 'style']) {
    const contents = html.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
    const hash = createHash('sha256').update(contents).digest('base64');
    assert.ok(html.includes(tag + "-src 'sha256-" + hash + "'"));
  }
  assert.match(html, /default-src 'none'/);
  assert.match(html, /data-endpoint="https:\/\/sidepal\.paceandstaystrong\.com\/mcp"/);
  assert.doesNotMatch(html, /\b(fetch|XMLHttpRequest|localStorage|sessionStorage|getRandomValues)\b/);
});

const locales = { 'en-US': 'en', 'zh-TW': 'zh-Hant', 'zh-CN': 'zh-Hans', ja: 'ja', fr: 'fr' };
for (const [locale, expected] of Object.entries(locales)) {
  test(locale + ': a scan needs one message and no typing, and no key is asked for', async () => {
    const { elements, location, clipboard, lang } = pair(locale, '#012345abcdef234567');
    assert.equal(lang, expected);
    assert.equal(elements.none.hidden, true);
    await elements.go.onclick({ preventDefault() {} });
    assert.equal(location.href, 'https://muse.ai/chat');
    // The code and the minute of the scan are in the address, so the page of the server fills them in.
    assert.deepEqual(clipboard.text.match(/https?:\/\/\S+/g),
      ['https://sidepal.paceandstaystrong.com/mcp/012345-ABCDEF234567-29972321']);
    assert.match(clipboard.text, /MCP.*OAuth.*turn/);
    // A Muse that has the connector pairs the new code with it, so that messages, notes and settings stay.
    assert.match(clipboard.text, /Sidepal.*connect.*012345-ABCDEF234567.*MCP/);
    assert.doesNotMatch(clipboard.text, /Bearer|[a-f0-9]{64}|\{(endpoint|code|zone)\}/i);
    assert.ok(elements.press.textContent && elements.allow.textContent);
    assert.doesNotMatch(elements.press.textContent, /undefined/);
    const scanned = elements.press.textContent;
    elements.other.onclick();
    assert.ok(elements.press.hidden);
    await elements.copy.onclick();
    assert.match(clipboard.text, /SKILL\.md.*012345-ABCDEF234567.*Asia\/Taipei.*github\.com/);
    elements.other.onclick();
    assert.equal(elements.press.hidden, false);
    // Without a scan the same message works and the user types the digits on the page of the server.
    const typed = pair(locale, '');
    assert.equal(typed.elements.none.hidden, true);
    assert.notEqual(typed.elements.press.textContent, scanned);
    await typed.elements.go.onclick({ preventDefault() {} });
    assert.deepEqual(typed.clipboard.text.match(/https?:\/\/\S+/g), ['https://sidepal.paceandstaystrong.com/mcp']);
    assert.match(typed.clipboard.text, /connect.*[(（].*[)）].*MCP/);
    assert.doesNotMatch(typed.clipboard.text, /undefined|\{code\}/);
  });
}

test('end-to-end encryption needs the digits, and a malformed fragment is not used', async () => {
  const { elements, clipboard } = pair('es', '#123456' + 'a'.repeat(64));
  assert.match(elements.say.value, /\/mcp /);
  elements.other.onclick();
  assert.equal(elements.none.hidden, false);
  const type = value => elements.digits.oninput({ target: { value } });
  for (const value of ['', '12345', '1234567']) {
    type(value);
    await elements.copy.onclick();
    assert.equal(clipboard.text, undefined);
  }
  type('012 345');
  await elements.copy.onclick();
  assert.match(clipboard.text, /SKILL\.md.*012345\b.*Asia\/Taipei/);
  assert.match(elements.seal.textContent, /QR/);
});

test('copy failure leaves chat closed and shows the message for manual copy', async () => {
  const { elements, clipboard, location } = pair('en', '#012345abcdef234567');
  clipboard.writeText = async () => { throw new Error('denied'); };
  await elements.go.onclick({ preventDefault() {} });
  assert.equal(location.href, 'https://example.org/pair.html#012345abcdef234567');
  assert.equal(elements.say.hidden, false);
  assert.match(elements.say.value, /012345-ABCDEF234567/);
});
