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
    check(formatted.includes('\n  "id": ') && formatted.replace(/\s/g, '') === json.trim(), 'lossless formatting');
    click('#btn-export-json-raw');
    await waitFor(() => saved.length === 1);
    check(await saved.pop().text() === json, 'verbatim editor export');
    const escaped = String.raw`["[link](url)",{"a":"line\n, }","\u0061":1.20e+030},1e9999,-0]`;
    edit(escaped);
    await waitFor(() => el('.json-number')?.textContent === '1.20e+030');
    check(el('.json-warning') && el('.json-string').textContent === '"[link](url)"', 'escaped keys and strings');
    check(JsonSource.format('\uFEFF' + escaped).includes('1e9999'), 'BOM and large exponent');
    const longValue = 'abc'.repeat(210) + ' end';
    edit(JSON.stringify({ items: Array.from({ length: 101 }, (_, i) => i), longValue }));
    await waitFor(() => el('.json-expand'));
    click('.json-expand');
    check(el('.json-string').textContent === JSON.stringify(longValue), 'expand full string');
    click('.json-array .json-collapsible');
    await waitFor(() => document.querySelectorAll('.json-number').length === 101);
    check(el('.json-array .json-children .json-line:last-child').textContent === '100', 'lazy array');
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
        window.showDirectoryPicker = async () => ({
            name: 'test',
            async *values() {
                yield { kind: 'file', name: 'test.md', getFile: async () => new File(['# Test\n![icon](icon.svg)'], 'test.md') };
            },
            getFileHandle: async () => ({ getFile: async () => file })
        });
        click('#btn-open-folder');
        await waitFor(() => el('.folder-tree-item.is-file'));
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
    return checks.length + ' checks passed';
}
