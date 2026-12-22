// A preorder index into the editor text. Keeping offsets avoids a second copy of
// every string, preserves duplicate keys and never converts a number to a float.
const JsonSource = (() => {
    'use strict';

    // Keep this factory self-contained so the exact same scanner runs in a local
    // worker on both file: (WKWebView) and http: without fetching another script.
    function createScanner() {
        const INDENT = '    ';
        const WIDTH = 7;
        const PARENT = 0, KEY = 1, KEY_END = 2, START = 3, END = 4, AFTER = 5, SIZE = 6;

        function parse(text) {
            let records = new Int32Array(WIDTH * Math.min(65536, Math.max(16, text.length >> 4)));
            const stack = [];
            let count = 0;
            let duplicateKeys = false;
            let pos = text.charCodeAt(0) === 0xFEFF ? 1 : 0;
            const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
            const space = /[ \t\r\n]*/y;

            function fail(message) {
                let line = 1;
                let column = 1;
                for (let i = 0; i < pos; i++) {
                    if (text[i] === '\n' || text[i] === '\r') {
                        if (text[i] === '\r' && text[i + 1] === '\n') i++;
                        line++;
                        column = 1;
                    } else {
                        if (text.codePointAt(i) > 0xffff) i++;
                        column++;
                    }
                }
                throw Object.assign(new SyntaxError(message), { offset: pos, line, column });
            }

            function skipSpace() {
                space.lastIndex = pos;
                space.test(text);
                pos = space.lastIndex;
            }

            function scanString() {
                pos++;
                while (pos < text.length) {
                    if (text[pos] === '"') {
                        pos++;
                        return;
                    }
                    if (text.charCodeAt(pos) < 32) fail('字符串中的换行和控制字符需要转义');
                    if (text[pos++] !== '\\') continue;
                    if (text[pos] === 'u') {
                        pos++;
                        for (let i = 0; i < 4; i++, pos++) {
                            if (pos >= text.length || !/[a-fA-F0-9]/.test(text[pos])) fail('Unicode 转义需要四位十六进制数');
                        }
                    } else if ('"\\/bfnrt'.includes(text[pos])) {
                        pos++;
                    } else {
                        fail('无效的转义字符');
                    }
                }
                fail('字符串缺少结束双引号');
            }

            function scanPrimitive() {
                const ch = text[pos];
                if (ch === '"') return scanString();
                if (ch === 't' || ch === 'f' || ch === 'n') {
                    const literal = ch === 't' ? 'true' : ch === 'f' ? 'false' : 'null';
                    for (const expected of literal) {
                        if (text[pos] !== expected) fail('预期为 ' + literal);
                        pos++;
                    }
                    return;
                }
                number.lastIndex = pos;
                if (!number.test(text)) fail('此处需要 JSON 值');
                pos = number.lastIndex;
                if (pos < text.length && /[.eE0-9]/.test(text[pos])) fail('无效的数字格式');
            }

            // A container's AFTER points past all of its descendants. Collapsed
            // branches can therefore be skipped in one step, even for deep JSON.
            while (true) {
                skipSpace();
                const parent = stack[stack.length - 1];
                if (!parent && count) {
                    if (pos !== text.length) fail('完整 JSON 后存在多余内容');
                    break;
                }
                let key = -1;
                let keyEnd = -1;
                if (parent) {
                    const base = parent.id * WIDTH;
                    if (text[pos] === parent.close) {
                        records[base + END] = ++pos;
                        records[base + AFTER] = count;
                        stack.pop();
                        continue;
                    }
                    if (pos === text.length) fail('缺少 ' + parent.close);
                    if (records[base + SIZE]) {
                        if (text[pos] !== ',') fail('此处需要逗号或 ' + parent.close);
                        pos++;
                        skipSpace();
                        if (text[pos] === parent.close) fail('最后一项后不能有逗号');
                    }
                    if (parent.keys) {
                        if (text[pos] !== '"') fail('字段名需要用双引号包围');
                        key = pos;
                        scanString();
                        keyEnd = pos;
                        const raw = text.slice(key, keyEnd);
                        const name = raw.includes('\\') ? JSON.parse(raw) : raw.slice(1, -1);
                        if (parent.keys.has(name)) duplicateKeys = true;
                        parent.keys.add(name);
                        skipSpace();
                        if (text[pos] !== ':') fail('字段名后缺少冒号');
                        pos++;
                        skipSpace();
                    } else {
                        key = -1 - records[base + SIZE]; // negative encodes array index
                    }
                    records[base + SIZE]++;
                }

                const id = count++;
                const base = id * WIDTH;
                if (base === records.length) {
                    const next = new Int32Array(records.length * 2);
                    next.set(records);
                    records = next;
                }
                records[base + PARENT] = parent ? parent.id : -1;
                records[base + KEY] = key;
                records[base + KEY_END] = keyEnd;
                records[base + START] = pos;
                const ch = text[pos];
                if (ch === '{' || ch === '[') {
                    stack.push({ id, close: ch === '{' ? '}' : ']', keys: ch === '{' ? new Set() : null });
                    pos++;
                } else {
                    scanPrimitive();
                    records[base + END] = pos;
                    records[base + AFTER] = count;
                }
            }
            const used = count * WIDTH;
            if (used < records.length * 0.75) records = records.slice(0, used);
            return { records, count, duplicateKeys };
        }

        function format(text, checked = false, singleLine = false) {
            if (!checked) parse(text);
            // Only change whitespace outside tokens. Flush in chunks to avoid
            // retaining a separate string object for every token in a large file.
            const chunks = [];
            let part = text.startsWith('\uFEFF') ? '\uFEFF' : '';
            let previous;
            let depth = 0;
            let indentation = 0;
            for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:"]+/g)) {
                const closing = token === ']' || token === '}';
                const afterOpen = previous === '[' || previous === '{';
                if (closing) depth--;
                if (!singleLine && (previous === ',' || closing !== afterOpen)) {
                    // Deep nesting can otherwise expand a few KB into gigabytes.
                    indentation += depth * INDENT.length;
                    if (indentation > 64 * 1024 * 1024) throw new RangeError('缩进过多，无法安全格式化');
                    part += '\n' + INDENT.repeat(depth);
                } else if (!singleLine && previous === ':') {
                    part += ' ';
                }
                part += token;
                if (part.length >= 65536) {
                    chunks.push(part);
                    part = '';
                }
                if (token === '[' || token === '{') depth++;
                previous = token;
            }
            return chunks.join('') + part;
        }

        const compact = (text, checked) => format(text, checked, true);
        return { parse, format, compact, INDENT, WIDTH, PARENT, KEY, KEY_END, START, END, AFTER, SIZE };
    }

    const scanner = createScanner();

    function runWorker() {
        const scanner = createScanner();
        self.onmessage = ({ data: { operation, text, checked } }) => {
            try {
                const value = scanner[operation](text, checked);
                self.postMessage({ value }, value.records ? [value.records.buffer] : []);
            } catch (error) {
                const { message, offset, line, column } = error;
                self.postMessage({ error: { message, offset, line, column } });
            }
        };
    }

    async function process(operation, text, signal, checked = false) {
        if (text.length < 65536 || typeof Worker === 'undefined') return scanner[operation](text, checked);
        const code = createScanner.toString() + '\n(' + runWorker.toString() + ')();';
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        let worker;
        let cancel;
        try {
            try {
                worker = new Worker(url);
            } catch {
                return scanner[operation](text, checked);
            }
            return await new Promise((resolve, reject) => {
                cancel = () => reject(new DOMException('已切换文档', 'AbortError'));
                if (signal.aborted) return cancel();
                signal.addEventListener('abort', cancel, { once: true });
                worker.onmessage = ({ data }) => {
                    if (data.error) reject(Object.assign(new SyntaxError(data.error.message), data.error));
                    else resolve(data.value);
                };
                worker.onerror = event => {
                    // Some file: hosts disable workers. Keep offline preview usable.
                    event.preventDefault();
                    try {
                        resolve(scanner[operation](text, checked));
                    } catch (error) {
                        reject(error);
                    }
                };
                worker.postMessage({ operation, text, checked });
            });
        } finally {
            if (cancel) signal.removeEventListener('abort', cancel);
            worker?.terminate();
            URL.revokeObjectURL(url);
        }
    }

    return { ...scanner, process };
})();
