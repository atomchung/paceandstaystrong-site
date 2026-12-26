// Run with node --test scripts/pair.test.cjs. No network or real clipboard.
const assert = require('node:assert/strict');
const { createHash, createHmac, webcrypto } = require('node:crypto');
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
  elements.endpoint.textContent = html.match(/id="endpoint">([^<]+)</)[1];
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
    crypto: webcrypto, TextEncoder, addEventListener() {},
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
  assert.match(html, /<code id="endpoint">https:\/\/sidepal\.paceandstaystrong\.com\/mcp<\/code>/);
  assert.match(html, /<code>POST https:\/\/sidepal\.paceandstaystrong\.com\/due<\/code>/);
  assert.doesNotMatch(html, /\/(mcp|due)[/?#]|\b(fetch|XMLHttpRequest|localStorage|sessionStorage)\b/);
});

const locales = { 'en-US': 'en', 'zh-TW': 'zh-Hant', 'zh-CN': 'zh-Hans', ja: 'ja', fr: 'fr' };
for (const [locale, expected] of Object.entries(locales)) {
  test(locale + ': QR code and time zone travel in the message, credentials stay out of chat and URLs', async () => {
    const { elements, location, clipboard, lang } = pair(locale, '#012345abcdef234567');
    assert.equal(lang, expected);
    assert.equal(elements.none.hidden, true);
    await elements.key.onclick();
    const key = clipboard.text;
    assert.match(key, /^[a-f0-9]{64}$/);
    await elements.due.onclick();
    const check = clipboard.text;
    assert.equal(check, createHmac('sha256', Buffer.from(key, 'hex')).update('due').digest('hex'));
    assert.notEqual(key, check);
    await elements.key.onclick();
    assert.equal(clipboard.text, key);
    await elements.go.onclick({ preventDefault() {} });
    assert.equal(location.href, 'https://muse.ai/chat');
    assert.match(clipboard.text, /connect.*012345-ABCDEF234567.*10.*Asia\/Taipei.*next/);
    assert.doesNotMatch(clipboard.text, /update_watch|turn_id|requestId|hello|settings|guide/);
    assert.deepEqual(clipboard.text.match(/https?:\/\/\S+/g), ['https://sidepal.paceandstaystrong.com/mcp']);
    assert.ok(clipboard.text.includes('MCP') && clipboard.text.includes('Bearer'));
    assert.doesNotMatch(clipboard.text, /[a-f0-9]{64}|\{endpoint\}/i);
    elements.other.onclick();
    assert.ok(elements.setup.hidden);
    await elements.copy.onclick();
    assert.match(clipboard.text, /SKILL\.md.*012345-ABCDEF234567.*Asia\/Taipei.*github\.com/);
    for (const value of [location.href, clipboard.text, ...Object.values(elements).map(e => e.href || '')]) {
      assert.ok(!value.includes(key) && !value.includes(check));
    }
    elements.other.onclick();
    assert.equal(elements.setup.hidden, false);
    assert.match(elements.say.value, /012345-ABCDEF234567/);
  });
}

test('invalid fragments require manual entry, including six digits with a malformed key check', async () => {
  const { elements, clipboard } = pair('es', '#123456' + 'a'.repeat(64));
  assert.equal(elements.none.hidden, false);
  const type = value => elements.digits.oninput({ target: { value } });
  for (const value of ['', '12345', '1234567']) {
    type(value);
    await elements.copy.onclick();
    assert.equal(clipboard.text, undefined);
  }
  type('012 345');
  await elements.copy.onclick();
  assert.match(clipboard.text, /012345 /);
  assert.match(clipboard.text, /Asia\/Taipei/);
  elements.other.onclick();
  assert.match(elements.seal.textContent, /QR/);
  assert.match(elements.say.value, /SKILL\.md/);
});

test('copy failure leaves chat closed and offers only the pairing message for manual copy', async () => {
  const { elements, clipboard, location } = pair('en', '#012345');
  await elements.key.onclick();
  const key = clipboard.text;
  clipboard.writeText = async () => { throw new Error('denied'); };
  await elements.go.onclick({ preventDefault() {} });
  assert.equal(location.href, 'https://example.org/pair.html#012345');
  assert.equal(elements.say.hidden, false);
  assert.match(elements.say.value, /012345/);
  assert.ok(!elements.say.value.includes(key));
});
