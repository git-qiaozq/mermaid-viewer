// One view owns one document index. No node captures a copy of its subtree.
const JsonView = (() => {
    'use strict';

    const { WIDTH, PARENT, KEY, KEY_END, START, END, AFTER, SIZE } = JsonSource;
    const MAX_SCROLL_HEIGHT = 8000000;
    const OVERSCAN = 10;
    const ROW_HEIGHT = 27;

    function decode(token) {
        if (token[0] !== '"') return token;
        return token.includes('\\') ? JSON.parse(token) : token.slice(1, -1);
    }

    function mount({ host, input, text, index, zoom, previewLength, copyText, locate }) {
        const { count, records, duplicateKeys } = index;
        const root = document.querySelector('#json-template').content.firstElementChild.cloneNode(true);
        const get = selector => root.querySelector(selector);
        const tree = get('.json-tree');
        const space = get('.json-space');
        const layer = get('.json-window');
        const search = get('#json-search');
        const scope = get('#json-scope');
        const counter = get('.json-count');
        const prev = get('#json-prev');
        const next = get('#json-next');
        const pathBar = get('.json-path');
        const detail = get('.json-detail');
        const full = get('.json-full');
        if (duplicateKeys) {
            const warning = document.createElement('p');
            warning.className = 'json-warning';
            warning.textContent = '检测到重复键。保留所有同名字段，路径可能相同。';
            root.insertBefore(warning, tree);
        }
        host.replaceChildren(root);

        const field = (id, slot) => records[id * WIDTH + slot];
        const raw = id => text.slice(field(id, START), field(id, END));
        const key = id => text.slice(field(id, KEY), field(id, KEY_END));
        const isContainer = id => {
            const ch = text[field(id, START)];
            return ch === '{' || ch === '[';
        };
        const open = new Uint8Array(count);
        // Nonnegative entries are source nodes. ~id marks a closing bracket.
        const rows = new Int32Array(count * 2);
        const depth = new Uint16Array(count);
        let length = 0;
        let selected = 0;
        let rowHeight = ROW_HEIGHT;
        let first = -1;
        let paintFrame = 0;
        let searchTimer;
        let generation = 0;
        let matches = [];
        let current = -1;
        let query = '';
        let disposed = false;

        function path(id) {
            const parts = [];
            while (id > 0) {
                const offset = field(id, KEY);
                if (offset < 0) {
                    parts.push('[' + (-1 - offset) + ']');
                } else {
                    const name = decode(key(id));
                    parts.push(/^[a-zA-Z_$][\w$]*$/.test(name) ? '.' + name : '[' + JSON.stringify(name) + ']');
                }
                id = field(id, PARENT);
            }
            return '$' + parts.reverse().join('');
        }

        function updatePath() {
            pathBar.textContent = pathBar.title = path(selected);
            pathBar.scrollLeft = pathBar.scrollWidth;
        }

        // Only materialize visible row numbers. Rebuilding skips folded branches.
        function rebuild() {
            const stack = [];
            length = 0;
            for (let id = 0; id < count;) {
                depth[id] = Math.min(stack.length, 60);
                rows[length++] = id;
                if (field(id, SIZE) && open[id]) {
                    stack.push(id++);
                } else {
                    id = field(id, AFTER);
                }
                while (stack.length && field(stack[stack.length - 1], AFTER) === id) {
                    rows[length++] = ~stack.pop();
                }
            }
            first = -1;
            space.style.height = Math.min(length * rowHeight, MAX_SCROLL_HEIGHT) + 'px';
        }

        function append(line, type, value, highlight = false) {
            const node = document.createElement('span');
            node.className = 'json-' + type;
            const offset = highlight && query ? value.toLowerCase().indexOf(query) : -1;
            if (offset < 0) {
                node.textContent = value;
            } else {
                const mark = document.createElement('mark');
                mark.textContent = value.slice(offset, offset + query.length);
                node.append(value.slice(0, offset), mark, value.slice(offset + query.length));
            }
            line.append(node);
        }

        function makeRow(row) {
            const closing = row < 0;
            const id = closing ? ~row : row;
            const token = text[field(id, START)];
            const size = field(id, SIZE);
            const line = document.createElement('div');
            const object = token === '{';
            const container = object || token === '[';
            line.className = 'json-line';
            line.dataset.node = id;
            line.style.paddingLeft = (0.65 + depth[id] * 1.55) + 'em';
            if (!closing && selected === id) line.classList.add('is-selected');
            if (!closing && matches[current] === id) line.classList.add('is-match');
            if (container) line.classList.add(object ? 'json-object' : 'json-array');

            if (!closing && size) {
                const button = document.createElement('button');
                button.className = 'json-collapsible';
                button.tabIndex = -1;
                button.setAttribute('aria-expanded', Boolean(open[id]));
                button.setAttribute('aria-label', open[id] ? '折叠' : '展开');
                button.innerHTML = '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';
                line.append(button);
            } else {
                append(line, 'indent', '');
            }

            if (!closing && id > 0) {
                const offset = field(id, KEY);
                if (offset >= 0) {
                    const name = key(id);
                    append(line, 'key', name.length > previewLength ? name.slice(0, previewLength) + '…"' : name, scope.value !== 'value');
                    append(line, 'colon', ': ');
                } else {
                    append(line, 'index', String(-1 - offset));
                }
            }
            if (container) {
                const end = object ? '}' : ']';
                const bracket = closing ? end : token + (open[id] && size ? '' : (size ? '…' : '') + end);
                append(line, object ? 'brace' : 'bracket', bracket);
            } else {
                const type = token === '"' ? 'string' : token === 'n' ? 'null'
                    : token === 't' || token === 'f' ? 'boolean' : 'number';
                const long = field(id, END) - field(id, START) > previewLength + 2;
                if (long) {
                    const button = document.createElement('button');
                    button.className = 'json-expand';
                    button.textContent = '展开全文';
                    line.append(button);
                }
                const value = long ? text.slice(field(id, START), field(id, START) + previewLength) + '…' : raw(id);
                append(line, type, value, scope.value !== 'key');
            }
            if ((closing || !open[id] || !size) && id && field(id, AFTER) < field(field(id, PARENT), AFTER)) {
                append(line, 'comma', ',');
            }
            if (!closing && size) append(line, 'hint', size + (object ? ' 个字段' : ' 项'));
            return line;
        }

        // Scale scroll positions when the document exceeds the browser's maximum
        // element height. Positions in the visible window still use full row height.
        function scrollScale() {
            const height = length * rowHeight;
            return height > MAX_SCROLL_HEIGHT
                ? (height - tree.clientHeight) / (MAX_SCROLL_HEIGHT - tree.clientHeight) : 1;
        }

        function paint(force = false) {
            if (disposed) return;
            const scale = scrollScale();
            const y = tree.scrollTop * scale;
            const start = length <= 128 ? 0 : Math.max(0, Math.floor(y / rowHeight) - OVERSCAN);
            if (!force && start === first && scale === 1) return;
            first = start;
            const end = length <= 128 ? length :
                Math.min(length, Math.ceil((y + tree.clientHeight) / rowHeight) + OVERSCAN);
            const fragment = document.createDocumentFragment();
            for (let i = start; i < end; i++) fragment.append(makeRow(rows[i]));
            layer.style.top = (tree.scrollTop + start * rowHeight - y) + 'px';
            layer.replaceChildren(fragment);
        }

        function setZoom(value) {
            const ratio = tree.scrollTop * scrollScale() / rowHeight;
            rowHeight = Math.max(12, Math.round(ROW_HEIGHT * value));
            tree.style.setProperty('--json-row', rowHeight + 'px');
            tree.style.fontSize = Math.max(6, 13 * value) + 'px';
            space.style.height = Math.min(length * rowHeight, MAX_SCROLL_HEIGHT) + 'px';
            tree.scrollTop = ratio * rowHeight / scrollScale();
            paint(true);
        }

        function closeDetail() {
            detail.hidden = true;
            full.textContent = '';
        }

        function showDetail() {
            detail.hidden = false;
            full.replaceChildren();
            append(full, 'full-value', raw(selected), true);
            full.scrollTop = 0;
            const hit = full.querySelector('mark');
            if (hit) full.scrollTop = hit.offsetTop - full.clientHeight / 2;
        }

        function select(id, reveal = false) {
            if (selected !== id) closeDetail();
            selected = id;
            if (reveal) {
                let changed = false;
                for (let p = field(id, PARENT); p >= 0; p = field(p, PARENT)) {
                    if (!open[p]) changed = true;
                    open[p] = 1;
                }
                if (changed) rebuild();
                const row = rows.subarray(0, length).indexOf(id);
                tree.scrollTop = ((row + 0.5) * rowHeight - tree.clientHeight / 2) / scrollScale();
                tree.scrollLeft = 0;
            }
            updatePath();
            paint(true);
            if (reveal) {
                const line = layer.querySelector('.is-selected');
                const mark = line?.querySelector('mark');
                if (mark) tree.scrollLeft = Math.max(0, mark.offsetLeft - tree.clientWidth / 2);
                if (line?.querySelector('.json-expand') && !mark) showDetail();
            }
        }

        function toggle(id) {
            if (!field(id, SIZE)) return;
            open[id] = 1 - open[id];
            rebuild();
            select(id);
        }

        function step(direction) {
            if (!matches.length) return;
            current = (current + direction + matches.length) % matches.length;
            counter.textContent = (current + 1) + ' / ' + matches.length;
            select(matches[current], true);
        }

        // Search the index, including folded branches. Yield between slices so a
        // new query or a document change can stop the work without keeping a copy.
        async function find(ticket) {
            const ids = [];
            const inKeys = scope.value !== 'value';
            const inValues = scope.value !== 'key';
            let deadline = performance.now() + 8;
            for (let id = 0; id < count; id++) {
                if ((id & 255) === 0 && performance.now() >= deadline) {
                    await new Promise(resolve => setTimeout(resolve, 0));
                    if (generation !== ticket) return;
                    deadline = performance.now() + 8;
                }
                if ((inKeys && field(id, KEY) >= 0 && decode(key(id)).toLowerCase().includes(query)) ||
                    (inValues && !isContainer(id) && decode(raw(id)).toLowerCase().includes(query))) {
                    ids.push(id);
                }
            }
            matches = ids;
            next.disabled = prev.disabled = ids.length === 0;
            if (ids.length) step(1);
            else {
                counter.textContent = '无结果';
                paint(true);
            }
        }

        function scheduleSearch() {
            clearTimeout(searchTimer);
            closeDetail();
            const ticket = ++generation;
            current = -1;
            matches = [];
            next.disabled = prev.disabled = true;
            query = search.value.toLowerCase();
            counter.textContent = query ? '搜索中' : '';
            if (query) searchTimer = setTimeout(() => find(ticket), 120);
            else paint(true);
        }

        search.addEventListener('input', scheduleSearch);
        scope.addEventListener('change', scheduleSearch);
        search.addEventListener('keydown', event => {
            if (event.isComposing) return;
            if (event.key === 'Enter') {
                event.preventDefault();
                step(event.shiftKey ? -1 : 1);
            } else if (event.key === 'Escape') {
                event.preventDefault();
                search.value = '';
                scheduleSearch();
            }
        });
        next.onclick = () => step(1);
        prev.onclick = () => step(-1);
        get('#json-open').onclick = () => {
            open.fill(1);
            rebuild();
            select(selected, true);
        };
        get('#json-fold').onclick = () => {
            open.fill(0);
            rebuild();
            select(0, true);
        };
        get('#json-copy-path').onclick = () => copyText(path(selected), '路径');
        get('#json-copy-value').onclick = () => {
            const value = raw(selected);
            copyText(value[0] === '"' ? decode(value) : value, '值');
        };
        get('#json-source').onclick = () => {
            const offset = field(selected, KEY);
            locate(offset < 0 ? field(selected, START) : offset, field(selected, END));
            ignoredScroll.set(input, input.scrollTop);
        };
        get('.json-close').onclick = closeDetail;
        tree.addEventListener('click', event => {
            const line = event.target.closest('.json-line');
            if (!line) return;
            const id = Number(line.dataset.node);
            if (event.target.closest('.json-collapsible')) {
                toggle(id);
                tree.focus({ preventScroll: true });
            } else {
                select(id);
                if (event.target.closest('.json-expand')) showDetail();
            }
        });
        tree.addEventListener('mouseover', event => {
            const line = event.target.closest('.json-line');
            if (line && !line.title) line.title = path(Number(line.dataset.node));
        });
        tree.addEventListener('keydown', event => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
            event.preventDefault();
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                if (field(selected, SIZE) && Boolean(open[selected]) !== (event.key === 'ArrowRight')) toggle(selected);
                else if (event.key === 'ArrowLeft' && selected) select(field(selected, PARENT), true);
                return;
            }
            const delta = event.key === 'ArrowDown' ? 1 : -1;
            let pos = rows.subarray(0, length).indexOf(selected) + delta;
            while (pos >= 0 && pos < length && rows[pos] < 0) pos += delta;
            if (pos >= 0 && pos < length) select(rows[pos], true);
        });

        const ignoredScroll = new WeakMap();
        function sync(from, to) {
            const expected = ignoredScroll.get(from);
            ignoredScroll.delete(from);
            if (from.scrollTop === expected) return;
            const range = from.scrollHeight - from.clientHeight;
            if (range <= 0 || to.scrollHeight <= to.clientHeight) return;
            to.scrollTop = from.scrollTop / range * (to.scrollHeight - to.clientHeight);
            ignoredScroll.set(to, to.scrollTop);
        }
        const onInputScroll = () => sync(input, tree);
        input.addEventListener('scroll', onInputScroll);
        tree.addEventListener('scroll', () => {
            sync(tree, input);
            if (!paintFrame) paintFrame = requestAnimationFrame(() => {
                paintFrame = 0;
                paint();
            });
        });
        const observer = new ResizeObserver(() => paint(true));
        observer.observe(tree);

        open[0] = 1;
        if (count <= 100) {
            open.fill(1);
        } else if (field(0, SIZE) <= 100) {
            for (let id = 1; id < count; id = field(id, AFTER)) {
                if (field(id, SIZE) <= 100) open[id] = 1;
            }
        }
        rebuild();
        updatePath();
        setZoom(zoom);

        return {
            setZoom,
            focusSearch() {
                search.focus();
                search.select();
            },
            dispose() {
                disposed = true;
                generation++;
                clearTimeout(searchTimer);
                cancelAnimationFrame(paintFrame);
                observer.disconnect();
                input.removeEventListener('scroll', onInputScroll);
                root.remove();
            }
        };
    }

    return { mount };
})();
