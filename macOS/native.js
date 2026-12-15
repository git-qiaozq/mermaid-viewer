// Included only in the app bundle. User documents never receive filesystem paths.
(() => {
    'use strict';
    const bridge = window.webkit.messageHandlers.viewer;
    let api;
    let findBox;

    async function request(action, args = {}) {
        try {
            return await bridge.postMessage({ action, ...args });
        } catch (error) {
            api.showToast(error.message, 'error');
            return false;
        }
    }

    async function sendBlob(action, blob, path = '') {
        if (!blob) {
            api.showToast('无法生成图片', 'error');
            return false;
        }
        const reader = new FileReader();
        const data = await new Promise((resolve, reject) => {
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
        });
        return request(action, { path, data });
    }

    // Parse in an inert template. Keep document formatting, never app controls or handlers.
    function cleanMarkdown(html) {
        const template = document.createElement('template');
        template.innerHTML = html;
        const tags = new Set(('h1 h2 h3 h4 h5 h6 p br hr strong b i em u s del sub sup mark small ' +
            'div span details summary blockquote pre code kbd ul ol li table thead tbody tfoot tr th td ' +
            'figure figcaption a img input').split(' '));
        for (const node of template.content.querySelectorAll('*')) {
            const tag = node.localName;
            if (!tags.has(tag) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml') {
                node.remove();
                continue;
            }
            for (const { name, value } of Array.from(node.attributes)) {
                if (['title', 'alt', 'align', 'colspan', 'rowspan', 'start'].includes(name)) continue;
                if (name === 'id' && /^h[1-6]$/.test(tag) && /^[\p{L}\p{N}_.:-]+$/u.test(value)) continue;
                if (name === 'id' && tag === 'div' && /^mermaid-embed-\d+$/.test(value)) continue;
                if (name === 'class' && (value === 'mermaid-embed' || /^(hljs-|language-)/.test(value))) continue;
                if (tag === 'a' && name === 'href' && /^(#|https?:\/\/)/i.test(value)) continue;
                if (tag === 'img' && name === 'src' && /^(https:\/\/|data:image\/|[^:/]+(?:\/|$))/i.test(value)) continue;
                if (tag === 'input' && name === 'checked') continue;
                node.removeAttribute(name);
            }
            if (tag === 'input') {
                node.type = 'checkbox';
                node.disabled = true;
            }
        }
        return template.innerHTML;
    }

    function directory(name, path = '') {
        return {
            name,
            async *values() {
                const entries = await request('list', { path });
                for (const entry of entries || []) {
                    const child = path ? path + '/' + entry.name : entry.name;
                    yield entry.kind === 'directory'
                        ? { ...directory(entry.name, child), kind: entry.kind }
                        : entry;
                }
            }
        };
    }

    function find() {
        const input = api.elements.codeInput;
        if (api.state.isFullscreen) api.exitFullscreen();
        if (!findBox) {
            findBox = document.createElement('input');
            findBox.type = 'search';
            findBox.placeholder = '查找源文，回车查找下一处';
            findBox.style.cssText = 'position:fixed;top:60px;right:20px;z-index:9999;padding:9px 12px;width:260px;border-radius:8px;border:1px solid #8493a3;font-size:14px;color-scheme:light dark';
            document.body.appendChild(findBox);
            findBox.addEventListener('keydown', e => {
                if (e.key === 'Escape') {
                    findBox.hidden = true;
                    input.focus();
                }
                if (e.key !== 'Enter' || !findBox.value || e.isComposing) return;
                const query = findBox.value.toLowerCase();
                const text = input.value.toLowerCase();
                let offset = text.indexOf(query, input.selectionEnd);
                if (offset < 0) offset = text.indexOf(query);
                if (offset < 0) return api.showToast('未找到匹配内容', 'info');
                input.setSelectionRange(offset, offset + query.length);
                const line = text.slice(0, offset).split('\n').length - 1;
                input.scrollTop = line * parseFloat(getComputedStyle(input).lineHeight) - input.clientHeight / 2;
            });
            findBox.addEventListener('blur', () => { findBox.hidden = true; });
        }
        findBox.hidden = false;
        findBox.focus();
        findBox.select();
    }

    function themeChanged() {
        api.initTheme();
        api.initMermaid();
        api.handleInputChange();
    }

    function attach(callbacks) {
        api = callbacks;
        const { elements, state, detectContentType, loadHistory, loadFavorites } = api;
        const upload = document.getElementById('btn-upload');
        upload.title = '打开文件 (⌘O)';
        upload.querySelector('span').textContent = '打开文件';
        document.getElementById('btn-exit').title = '退出 Mermaid Viewer (⌘Q)';
        const help = document.querySelector('#help-modal .help-body');
        help.querySelector('.help-desc').textContent = '保存文件';
        for (const key of help.querySelectorAll('kbd')) {
            if (key.textContent === 'Ctrl') {
                key.textContent = key.parentElement.textContent.endsWith('H') ? '⌘⇧' : '⌘';
            }
        }
        elements.codeInput.spellcheck = false;
        elements.codeInput.addEventListener('input', () => {
            const text = elements.codeInput.value;
            request('edited', { text, type: detectContentType(text) });
        });
        // Tabs share the same store, but each has its own in-memory list.
        window.addEventListener('storage', e => {
            if (e.key === 'mermaid-viewer-theme') themeChanged();
            else { loadFavorites(); loadHistory(); }
        });
        matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
            if (!localStorage.getItem('mermaid-viewer-theme')) themeChanged();
        });
        window.viewerMac.receive = async (event, payload) => {
            if (event === 'magnify') {
                api.magnifyPreview(payload.x, payload.y, payload.delta);
            } else if (event === 'command') {
                if (payload.name === 'find') return find();
                if (payload.name === 'system') {
                    localStorage.removeItem('mermaid-viewer-theme');
                    return themeChanged();
                }
                document.getElementById('btn-' + payload.name)?.click();
            } else if (event === 'folder') {
                await api.openFolder(directory(payload.name));
            } else if (event === 'load' || event === 'saved') {
                state.currentSelectedFilePath = payload.path;
                state.currentDocumentDirHandle = payload.name ? { native: true } : null;
                if (state.folderTree) api.renderFileList();
                if (event === 'saved') {
                    api.handleInputChange();
                    return api.showToast('已保存 ' + payload.name, 'success');
                }
                api.closeHistory();
                elements.codeInput.value = payload.text;
                elements.codeInput.scrollTo(0, 0);
                elements.previewWrapper.scrollTo(0, 0);
                document.getElementById('btn-zoom-reset').click();
                const mode = ['md', 'markdown'].includes(payload.ext) ? 'markdown'
                    : ['mermaid', 'mmd'].includes(payload.ext) ? 'mermaid' : 'auto';
                api.handleModeChange(mode);
                request('type', { type: detectContentType(payload.text) });
                if (!payload.text) elements.codeInput.focus();
            } else if (event === 'notice') {
                api.showToast(payload.message, 'info');
            }
        };
    }

    window.viewerMac = { attach, request, sendBlob, cleanMarkdown };
})();
