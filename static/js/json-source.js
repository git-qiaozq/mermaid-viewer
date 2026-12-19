// JSON.parse checks syntax only. Keep the original tokens for both display and export:
// converting a numeric token to Number or an object to a dictionary can lose data.
const JsonSource = (() => {
    'use strict';

    function validate(source) {
        // UTF-8 files opened through the native bridge may include a byte order mark.
        const text = source.replace(/^\uFEFF/, '');
        JSON.parse(text);
        return text;
    }

    function tokens(source) {
        source = validate(source);
        return source.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:"]+/g);
    }

    // An array contains its values. An object contains ordered [quoted key, value]
    // pairs, including duplicates. A primitive is its complete JSON token.
    function parse(source) {
        const stack = [];
        let root;
        let duplicateKeys = false;
        for (const [token] of tokens(source)) {
            if (token === ',' || token === ':') continue;
            if (token === '}' || token === ']') {
                stack.pop();
                continue;
            }
            const parent = stack[stack.length - 1];
            if (parent && parent.keys && parent.key === null) {
                const key = token.includes('\\') ? JSON.parse(token) : token.slice(1, -1);
                if (parent.keys.has(key)) duplicateKeys = true;
                parent.keys.add(key);
                parent.key = token;
                continue;
            }

            const value = token === '{' ? { entries: [] } : token === '[' ? [] : token;
            if (!parent) root = value;
            else if (parent.keys) {
                parent.value.entries.push([parent.key, value]);
                parent.key = null;
            } else {
                parent.value.push(value);
            }

            if (token === '{') stack.push({ value, key: null, keys: new Set() });
            if (token === '[') stack.push({ value });
        }
        return { root, duplicateKeys };
    }

    function format(source) {
        const parts = [];
        let previous;
        let depth = 0;
        for (const [token] of tokens(source)) {
            const closing = token === ']' || token === '}';
            const afterOpen = previous === '[' || previous === '{';
            if (closing) depth--;
            // Empty arrays and objects stay on one line.
            if (previous === ',' || (closing && !afterOpen) || (afterOpen && !closing)) {
                parts.push('\n', '  '.repeat(depth));
            } else if (previous === ':') {
                parts.push(' ');
            }
            parts.push(token);
            if (token === '[' || token === '{') depth++;
            previous = token;
        }
        return parts.join('');
    }

    return { validate, parse, format };
})();
