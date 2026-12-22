// Loaded only by preview.swift in a disposable WebKit store.
async function runTests(native) {
    const el = selector => document.querySelector(selector);
    const click = selector => el(selector).click();
    const input = el('#code-input');
    const saved = [];
    const checks = [];
    function check(condition, name) {
        if (!condition) throw new Error(name);
        checks.push(name);
    }
    function edit(text) {
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    async function waitFor(test) {
        const end = Date.now() + 8000;
        while (!test()) {
            if (Date.now() > end) throw new Error('Timed out: ' + test);
            await new Promise(resolve => setTimeout(resolve, 30));
        }
    }
    function count(name) {
        return JSON.parse(localStorage.getItem('mermaid-viewer-' + name)).length;
    }

    check(Boolean(window.viewerMac) === native, 'correct runtime');
    if (native) {
        viewerMac.sendBlob = async (action, blob) => {
            saved.push(blob);
            return true;
        };
    } else {
        window.showSaveFilePicker = async () => ({
            createWritable: async () => ({ write: blob => saved.push(blob), close() {} })
        });
    }

    click('#btn-history');
    check(el('#btn-history-clear').textContent.trim() === '清空收藏', 'initial label');
    click('#btn-history-clear');
    check(el('#delete-description').textContent.includes('1 条收藏'), 'confirmation target');
    click('#btn-delete-favorite-cancel');
    check(count('favorites') === 1 && count('history') === 2, 'cancel');
    click('#tab-history');
    click('#btn-history-clear');
    click('#btn-delete-favorite-confirm');
    check(count('favorites') === 1 && count('history') === 0, 'clear history only');
    click('#tab-favorites');
    click('#btn-history-clear');
    click('#btn-delete-favorite-confirm');
    check(count('favorites') === 0, 'clear favorites');

    const json = ' {"id":9007199254740993,"price":1.0000000000000001,"q":-0.00E+22,"id":2,"":"a,}","list":[[],{},null,false]}\n';
    edit(json);
    await waitFor(() => el('.json-tree'));
    check(input.value === json && el('.json-warning'), 'preserve source, warn on duplicate key');
    const numbers = [...document.querySelectorAll('.json-number')].map(node => node.textContent);
    check(numbers.join(',') === '9007199254740993,1.0000000000000001,-0.00E+22,2', 'exact numbers');
    check(el('.json-tree').textContent.includes('""'), 'empty key');
    click('#btn-export-json');
    await waitFor(() => saved.length === 1);
    const formatted = await saved.pop().text();
    check(formatted.includes('\n    "id": ') && formatted.replace(/\s/g, '') === json.trim(), 'lossless formatting');
    click('#btn-export-json-raw');
    await waitFor(() => saved.length === 1);
    check(await saved.pop().text() === json, 'verbatim editor export');
    const escaped = String.raw`["[link](url)",{"a":"line\n, }","\u0061":1.20e+030},1e9999,-0]`;
    edit(escaped);
    await waitFor(() => el('.json-number')?.textContent === '1.20e+030');
    check(el('.json-warning') && el('.json-string').textContent === '"[link](url)"', 'escaped keys and strings');
    check(JsonSource.format('\uFEFF' + escaped).startsWith('\uFEFF[') && JsonSource.format(escaped).includes('1e9999'),
        'BOM and large exponent');
    const longValue = 'abc'.repeat(210) + ' end';
    edit(JSON.stringify({ items: Array.from({ length: 101 }, (_, i) => i), longValue }));
    await waitFor(() => el('.json-expand'));
    click('.json-expand');
    check(el('.json-full').textContent === JSON.stringify(longValue), 'expand full string');
    click('.json-array .json-collapsible');
    await waitFor(() => document.querySelectorAll('.json-number').length === 101);
    check([...document.querySelectorAll('.json-number')].at(-1).textContent === '100', 'lazy array');
    edit('{"id":1} trailing');
    await waitFor(() => el('.error-message'));
    click('#btn-export-json');
    check(input.value.endsWith(' trailing') && !saved.length, 'no partial export');

    click('#tab-history');
    click('#history-list .history-item-favorite');
    const original = Storage.prototype.setItem;
    try {
        Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
        click('#btn-favorite-confirm');
        check(count('favorites') === 0 && el('#favorites-count').textContent === '0', 'failed write');
        check(el('.toast:last-child').textContent.includes('空间不足'), 'quota message');
    } finally {
        Storage.prototype.setItem = original;
    }
    el('#favorite-title').value = 'Sync title';
    const before = localStorage.getItem('mermaid-viewer-history');
    try {
        Storage.prototype.setItem = function (key, value) {
            if (key === 'mermaid-viewer-history') throw new DOMException('full', 'QuotaExceededError');
            original.call(this, key, value);
        };
        click('#btn-favorite-confirm');
        check(count('favorites') === 0 && localStorage.getItem('mermaid-viewer-history') === before,
            'rollback both lists when title sync fails');
    } finally {
        Storage.prototype.setItem = original;
    }
    click('#btn-favorite-confirm');
    check(count('favorites') === 1, 'retry write');
    click('#btn-history-close');

    edit('graph LR\n A[BEFORE] --> B');
    await waitFor(() => el('.mermaid-container svg'));
    edit('graph LR\n A[AFTER] --> B');
    click('#btn-export-svg');
    await waitFor(() => saved.length === 1);
    const svg = await saved.pop().text();
    check(svg.includes('AFTER') && !svg.includes('BEFORE'), 'flush pending SVG');
    edit('graph LR\n A[PNG] --> B');
    click('#btn-export-png');
    await waitFor(() => saved.length === 1);
    const png = saved.pop();
    check(png.type === 'image/png' && png.size > 100 && el('.mermaid-container').textContent.includes('PNG'),
        'flush pending PNG');
    if (native) {
        edit('graph LR\n A[COPY] --> B');
        click('#btn-copy');
        await waitFor(() => saved.length === 1);
        check(saved.pop().type === 'image/png' && el('.mermaid-container').textContent.includes('COPY'), 'copy after edit');
    }
    edit('graph LR\n A[broken');
    click('#btn-export-svg');
    await waitFor(() => el('.error-message'));
    check(!saved.length && !el('.mermaid-container svg'), 'no stale SVG on error');

    // Finish the old render after the next document has already been exported.
    let finish;
    const render = mermaid.render;
    try {
        mermaid.render = () => new Promise(resolve => { finish = resolve; });
        edit('graph LR\n A[Late] --> B');
        click('#btn-export-svg');
        await waitFor(() => finish);
        edit('# Latest');
        click('#btn-export-html');
        await waitFor(() => saved.length === 1);
        check((await saved.pop().text()).includes('Latest'), 'flush pending HTML');
        finish({ svg: '<svg>Late</svg>' });
        await waitFor(() => el('.toast:last-child')?.textContent.includes('文档已改变'));
        check(!saved.length && el('.markdown-preview h1')?.textContent === 'Latest',
            'discard stale async render and export');
    } finally {
        mermaid.render = render;
    }

    if (!native) {
        const file = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>'],
            'icon.svg', { type: 'image/svg+xml' });
        let scans = 0;
        window.showDirectoryPicker = async () => ({
            name: 'test',
            async *values() {
                yield { kind: 'directory', name: 'images', async *values() { scans++; } };
                yield { kind: 'file', name: 'test.md', getFile: async () => new File(['# Test\n![icon](icon.svg)'], 'test.md') };
            },
            getFileHandle: async () => ({ getFile: async () => file })
        });
        click('#btn-open-folder');
        await waitFor(() => el('.folder-tree-item.is-file'));
        check(!scans, 'open only the root directory');
        click('.folder-tree-item.is-directory');
        await waitFor(() => scans === 1);
        check(scans === 1, 'read subdirectory on expansion');
        click('.folder-tree-item.is-file');
        await waitFor(() => el('.markdown-preview img')?.naturalWidth === 20);
        click('#btn-export-html');
        await waitFor(() => saved.length === 1);
        const html = await saved.pop().text();
        edit('# Changed');
        await waitFor(() => el('.markdown-preview h1')?.textContent === 'Changed');
        const image = new Image();
        image.src = new DOMParser().parseFromString(html, 'text/html').querySelector('img').getAttribute('src');
        await image.decode();
        check(image.src.startsWith('data:image/') && image.naturalWidth === 20, 'standalone HTML');
    }
    // The native bridge and browser clipboard are both stubbed. No system clipboard access.
    const copied = [];
    if (native) {
        const request = viewerMac.request;
        viewerMac.request = async (action, args) => {
            if (action !== 'copyText') return request(action, args);
            copied.push(args.text);
            return true;
        };
    } else {
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText: async text => copied.push(text) }, configurable: true
        });
    }
    function query(value, scope = 'all') {
        el('#json-scope').value = scope;
        el('#json-search').value = value;
        el('#json-search').dispatchEvent(new Event('input'));
    }

    click('[data-mode="auto"]');
    const compact = String.raw`{"refs":[{"time":7000.0,"time":9007199254740993,"req":"a  b\n\u0061"},null]}`;
    const pretty = String.raw`{
    "refs": [
        {
            "time": 7000.0,
            "time": 9007199254740993,
            "req": "a  b\n\u0061"
        },
        null
    ]
}`;
    edit(compact);
    check(!el('#json-editor-actions').hidden, 'auto mode exposes JSON actions immediately');
    check(el('.editor-footer #json-editor-actions')?.textContent.replace(/\s/g, '') === '格式化压缩复制纯文本',
        'JSON actions grouped in editor footer');
    click('#btn-copy-json-text');
    check(copied.pop() === compact, 'copy original input as text');
    click('#btn-format-json');
    await waitFor(() => input.value === pretty && el('.json-warning'));
    click('#btn-copy-json-text');
    check(copied.pop() === pretty && el('.char-count').textContent.startsWith(String(pretty.length)),
        'format and copy full editor text, preserving duplicate keys, numbers and escapes');
    const positions = () => [...document.querySelectorAll('.json-line')].map(line =>
        line.querySelector('.json-key, .json-brace, .json-bracket, .json-null').getBoundingClientRect().left);
    for (const zoom of ['#btn-zoom-in', '#btn-zoom-reset']) {
        click(zoom);
        const x = positions();
        const probe = document.createElement('span');
        probe.style.cssText = 'display: inline-block; white-space: pre';
        probe.textContent = '    ';
        el('.json-tree').append(probe);
        const step = probe.getBoundingClientRect().width;
        probe.remove();
        check(step > 0 && [0, 1, 2, 3, 3, 3, 2, 2, 1, 0].every((level, i) =>
            Math.abs(x[i] - x[0] - level * step) < 1), 'four-space tree including array items ' + zoom);
    }
    click('.json-number');
    click('#json-source');
    check(input.value.slice(input.selectionStart, input.selectionEnd) === '"time": 7000.0', 'locate formatted source');
    click('#btn-compact-json');
    await waitFor(() => input.value === compact && el('.json-warning'));
    click('#btn-copy-json-text');
    check(copied.pop() === compact && input.classList.contains('json-nowrap') && !el('#json-wrap').hidden,
        'compact to one line and copy without changing string contents, duplicate keys or numbers');
    click('#json-wrap-toggle');
    check(input.value === compact && !input.classList.contains('json-nowrap'), 'soft wrapping keeps compact text');
    click('#btn-format-json');
    await waitFor(() => input.value === pretty && el('.json-tree'));
    check(el('#json-wrap').hidden, 'format again after compacting');
    edit('[1,]');
    click('#btn-compact-json');
    await waitFor(() => el('#json-locate-error'));
    click('#btn-format-json');
    click('#btn-copy-json-text');
    check(input.value === '[1,]' && copied.pop() === '[1,]', 'invalid JSON stays unchanged and copyable');
    click('[data-mode="json"]');
    for (const invalid of ['[1,]', 'true false', '1e-', '01', '"\\x"', '{"a" 5}', '{"a":', '[{}', '["\n"]']) {
        let problem;
        try {
            JsonSource.parse(invalid);
        } catch (error) {
            problem = error;
        }
        check(problem instanceof SyntaxError && problem.column > 0, 'strict validation ' + invalid);
    }
    const nested = '['.repeat(10000) + 'null' + ']'.repeat(10000);
    check(JsonSource.parse(nested).count === 10001, 'deep input without recursion');
    edit('false');
    await waitFor(() => el('.json-boolean'));
    check(el('.json-boolean').textContent === 'false', 'manual mode accepts scalar');
    edit('{\n  "a": [1,]\n}');
    await waitFor(() => el('#json-locate-error'));
    check(el('.json-error').textContent.includes('第 2 行，第 11 列'), 'line and column');
    click('#json-locate-error');
    check(input.value.slice(input.selectionStart, input.selectionEnd) === ']', 'select syntax error');
    const long = 's'.repeat(750) + 'Needle';
    edit(JSON.stringify({ list: [{ 'a.b': long }, { 'a.b': 'A.B' }], '': { 'q"\\': 0 } }));
    await waitFor(() => el('.json-tree'));
    click('#json-fold');
    check(document.querySelectorAll('.json-line').length === 1, 'collapse all');
    query('a.b', 'key');
    await waitFor(() => el('.json-count').textContent === '1 / 2');
    check(el('.json-path').textContent === '$.list[0]["a.b"]', 'search through collapsed nodes');
    el('#json-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    check(el('.json-path').textContent === '$.list[1]["a.b"]', 'backward wraparound');
    el('#json-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    check(el('.json-path').textContent === '$.list[0]["a.b"]', 'forward wraparound');
    click('#json-next');
    check(el('.json-path').textContent === '$.list[1]["a.b"]', 'next match');
    click('#json-copy-path');
    check(copied.pop() === '$.list[1]["a.b"]', 'copy path');
    click('#json-prev');
    click('#json-copy-value');
    check(copied.pop() === long, 'copy complete string without JSON quotes');
    query('needle', 'value');
    await waitFor(() => el('.json-count').textContent === '1 / 1');
    check(el('.json-full').textContent.includes('Needle'), 'reveal matching text beyond truncation');
    click('#json-copy-path');
    check(copied.pop() === '$.list[0]["a.b"]', 'path after value search');
    query('q"', 'key');
    await waitFor(() => el('.json-path').textContent === String.raw`$[""]["q\"\\"]`);
    click('#json-source');
    check(input.value.slice(input.selectionStart, input.selectionEnd).endsWith(':0'), 'locate exact source token');
    query('missing');
    await waitFor(() => el('.json-count').textContent === '无结果');
    check(el('#json-next').disabled, 'no matches');
    click('#auto-history');
    const historyBefore = localStorage.getItem('mermaid-viewer-history');
    edit('{"fresh":true}');
    await waitFor(() => el('.json-key')?.textContent === '"fresh"');
    check(localStorage.getItem('mermaid-viewer-history') === historyBefore, 'opt out of auto history');
    click('#auto-history');

    // Observe actual worker completion, including in the app bundle under its CSP.
    const WorkerClass = window.Worker;
    let launched = 0, returned = 0, released = 0;
    window.Worker = class extends WorkerClass {
        constructor(url) {
            super(url);
            launched++;
            this.addEventListener('message', () => returned++);
        }
        terminate() {
            released++;
            return super.terminate();
        }
    };
    const large = JSON.stringify(Array.from({ length: 30000 }, (_, id) => ({ id, value: 'record-' + id })));
    edit(large);
    await waitFor(() => el('.json-tree'));
    check(launched === 1 && returned === 1 && released === 1, 'background index and worker cleanup');
    check(historyBefore === localStorage.getItem('mermaid-viewer-history'), 'large file skips history');
    check(input.classList.contains('json-nowrap'), 'avoid wrapping long documents by default');
    click('#json-wrap-toggle');
    check(!input.classList.contains('json-nowrap') && input.value === large, 'wrap without modifying JSON');
    click('#json-wrap-toggle');
    click('#json-open');
    check(document.querySelectorAll('.json-line').length < 128, 'bounded rows even when expanded');
    query('record-29999', 'value');
    await waitFor(() => el('.json-path').textContent === '$[29999].value');
    check(el('.is-match')?.textContent.includes('record-29999'), 'virtual scroll reveals last result');
    click('#json-copy-value');
    check(copied.pop() === 'record-29999', 'copy offscreen result');
    click('#btn-export-json');
    await waitFor(() => saved.length === 1);
    const largeFormatted = await saved.pop().text();
    check(largeFormatted.includes('"record-29999"'), 'large formatted export');
    check(launched === 2 && returned === 2 && released === 2, 'format in worker and reuse validated input');
    const signal = new AbortController().signal;
    const invalid = await JsonSource.process('parse', large + '\n!', signal).then(() => null, failure => failure);
    check(invalid.line === 2 && invalid.column === 1 && invalid.offset === large.length + 1, 'worker error location');

    const abort = new AbortController();
    const pending = JsonSource.process('parse', large, abort.signal);
    abort.abort();
    const error = await pending.then(() => null, failure => failure);
    check(error?.name === 'AbortError' && launched === released, 'cancel stale index');
    click('#btn-format-json');
    await waitFor(() => input.value === largeFormatted && el('.json-tree'));
    click('#btn-copy-json-text');
    check(copied.pop() === largeFormatted, 'large editor format matches export and copy');
    click('#btn-compact-json');
    await waitFor(() => input.value === large && el('.json-tree'));
    check(input.classList.contains('json-nowrap') && launched === released, 'compact large JSON in worker');
    const beforeFormat = launched;
    click('#btn-format-json');
    await Promise.resolve();
    check(launched === beforeFormat + 1, 'format worker started');
    click('[data-mode="markdown"]');
    edit('# Replaced');
    await waitFor(() => el('.markdown-preview h1')?.textContent === 'Replaced');
    check(input.value === '# Replaced' && launched === released, 'cancel formatting on document change');
    check(!el('.json-tree') && !el('#json-search') && el('#json-editor-actions').hidden, 'tear down JSON view');
    window.Worker = WorkerClass;
    return checks.length + ' checks passed';
}
