(function () {
  'use strict';

  var MANIFEST_URL = 'assets/docs/docs.json';
  var BASE_DOCS_PATH = 'assets/docs';
  var GITHUB_REPO = 'opnserver/website-opnserver';

  var treeEl = document.getElementById('wiki-tree');
  var articleEl = document.getElementById('wiki-article');
  var breadcrumbEl = document.getElementById('wiki-breadcrumb');
  var pagerEl = document.getElementById('wiki-pager');
  var tocAsideEl = document.getElementById('wiki-toc');
  var tocListEl = document.getElementById('wiki-toc-list');
  var searchInput = document.getElementById('wiki-search');
  var sidebarEl = document.getElementById('wiki-sidebar');
  var sidebarToggleBtn = document.getElementById('wiki-sidebar-toggle');

  if (!treeEl || !articleEl) return;

  var manifestData = null;
  var flatDocs = [];

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugify(text) {
    return String(text)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');
  }

  function formatDocTitle(fileName) {
    var clean = String(fileName).replace(/\.md$/i, '').replace(/[-_]+/g, ' ');
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  function sanitizeDocPath(rawPath) {
    if (!rawPath) return '';
    var normalized = String(rawPath).replace(/\\/g, '/').replace(/^\/+/, '');
    if (normalized.indexOf('..') !== -1) return '';
    if (!/\.md$/i.test(normalized)) return '';
    return normalized;
  }

  function encodePathSegments(path) {
    return path
      .split('/')
      .map(function (seg) {
        return encodeURIComponent(seg);
      })
      .join('/');
  }

  function resolveRelativeAsset(src, docDir) {
    if (/^(https?:|data:|mailto:|#|\/)/i.test(src)) return src;
    if (!docDir) return BASE_DOCS_PATH + '/' + src;
    return BASE_DOCS_PATH + '/' + docDir + '/' + src;
  }

  function renderInline(text, docDir) {
    var codeSpans = [];
    var protectedText = text.replace(/`([^`]+)`/g, function (_, code) {
      var idx = codeSpans.length;
      codeSpans.push('<code>' + escapeHtml(code) + '</code>');
      return '\u0000CODE' + idx + '\u0000';
    });

    var escaped = escapeHtml(protectedText);

    // Images ![alt](src)
    escaped = escaped.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, alt, src, title) {
      var resolved = resolveRelativeAsset(src, docDir);
      var titleAttr = title ? ' title="' + title + '"' : '';
      return '<img src="' + resolved + '" alt="' + alt + '"' + titleAttr + ' loading="lazy" />';
    });

    // Links [text](url)
    escaped = escaped.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, href) {
      if (/^https?:\/\//i.test(href)) {
        return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
      }
      if (/\.md(#.*)?$/i.test(href)) {
        var cleanMd = href.replace(/^\.\//, '');
        return '<a href="docs.html?doc=' + encodeURIComponent(cleanMd) + '" data-wiki-link="' + escapeHtml(cleanMd) + '">' + label + '</a>';
      }
      return '<a href="' + href + '">' + label + '</a>';
    });

    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    escaped = escaped.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    escaped = escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    escaped = escaped.replace(/_([^_]+)_/g, '<em>$1</em>');
    escaped = escaped.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    escaped = escaped.replace(/\u0000CODE(\d+)\u0000/g, function (_, idx) {
      return codeSpans[Number(idx)] || '';
    });

    return escaped;
  }

  function parseMarkdown(md, docDir) {
    var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    var html = [];
    var i = 0;
    var usedSlugs = {};

    function uniqueSlug(base) {
      var s = slugify(base) || 'secao';
      if (!usedSlugs[s]) {
        usedSlugs[s] = 1;
        return s;
      }
      usedSlugs[s] += 1;
      return s + '-' + usedSlugs[s];
    }

    while (i < lines.length) {
      var line = lines[i];

      // Blank line
      if (/^\s*$/.test(line)) {
        i += 1;
        continue;
      }

      // Fenced code block
      var fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)\s*$/);
      if (fenceMatch) {
        var lang = fenceMatch[1] || 'texto';
        var codeLines = [];
        i += 1;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        html.push(
          '<div class="wiki-code-block">' +
            '<div class="wiki-code-block__head">' +
              '<span class="wiki-code-block__lang">' + escapeHtml(lang) + '</span>' +
              '<button type="button" class="wiki-code-copy">Copiar</button>' +
            '</div>' +
            '<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>' +
          '</div>'
        );
        continue;
      }

      // Horizontal rule
      if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        html.push('<hr />');
        i += 1;
        continue;
      }

      // Headings
      var headingMatch = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
      if (headingMatch) {
        var level = headingMatch[1].length;
        var rawTitle = headingMatch[2];
        var id = uniqueSlug(rawTitle);
        html.push('<h' + level + ' id="' + id + '">' + renderInline(rawTitle, docDir) + '</h' + level + '>');
        i += 1;
        continue;
      }

      // Blockquote / GitHub Alert
      if (/^>\s?/.test(line)) {
        var quoteLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^>\s?/, ''));
          i += 1;
        }
        var firstQuote = quoteLines[0] || '';
        var alertMatch = firstQuote.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
        if (alertMatch) {
          var alertType = alertMatch[1].toLowerCase();
          var alertTitleMap = {
            note: 'Nota',
            tip: 'Dica',
            important: 'Importante',
            warning: 'Atenção',
            caution: 'Cuidado'
          };
          var bodyLines = [];
          if (alertMatch[2]) bodyLines.push(alertMatch[2]);
          for (var q = 1; q < quoteLines.length; q += 1) {
            bodyLines.push(quoteLines[q]);
          }
          html.push(
            '<div class="wiki-callout wiki-callout--' + alertType + '">' +
              '<div class="wiki-callout__title">' + alertTitleMap[alertType] + '</div>' +
              '<p>' + renderInline(bodyLines.join(' '), docDir) + '</p>' +
            '</div>'
          );
        } else {
          html.push('<blockquote><p>' + renderInline(quoteLines.join(' '), docDir) + '</p></blockquote>');
        }
        continue;
      }

      // Table
      if (
        i + 1 < lines.length &&
        line.indexOf('|') !== -1 &&
        /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
      ) {
        var parseRow = function (rowStr) {
          return rowStr
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map(function (cell) {
              return cell.trim();
            });
        };
        var headers = parseRow(line);
        i += 2;
        var rows = [];
        while (i < lines.length && lines[i].indexOf('|') !== -1 && !/^\s*$/.test(lines[i])) {
          rows.push(parseRow(lines[i]));
          i += 1;
        }
        var tableHtml = '<div class="wiki-table-wrap"><table><thead><tr>';
        headers.forEach(function (h) {
          tableHtml += '<th>' + renderInline(h, docDir) + '</th>';
        });
        tableHtml += '</tr></thead><tbody>';
        rows.forEach(function (r) {
          tableHtml += '<tr>';
          headers.forEach(function (_, idx) {
            tableHtml += '<td>' + renderInline(r[idx] || '', docDir) + '</td>';
          });
          tableHtml += '</tr>';
        });
        tableHtml += '</tbody></table></div>';
        html.push(tableHtml);
        continue;
      }

      // Unordered list
      if (/^\s*[-*+]\s+/.test(line)) {
        var ulItems = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          ulItems.push('<li>' + renderInline(lines[i].replace(/^\s*[-*+]\s+/, ''), docDir) + '</li>');
          i += 1;
        }
        html.push('<ul>' + ulItems.join('') + '</ul>');
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        var olItems = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          olItems.push('<li>' + renderInline(lines[i].replace(/^\s*\d+\.\s+/, ''), docDir) + '</li>');
          i += 1;
        }
        html.push('<ol>' + olItems.join('') + '</ol>');
        continue;
      }

      // Paragraph
      var paraLines = [];
      while (
        i < lines.length &&
        !/^\s*$/.test(lines[i]) &&
        !/^(#{1,4}\s|```|>\s?|\s*[-*+]\s+|\s*\d+\.\s+|(-{3,}|\*{3,}|_{3,})\s*$)/.test(lines[i])
      ) {
        paraLines.push(lines[i].trim());
        i += 1;
      }
      html.push('<p>' + renderInline(paraLines.join(' '), docDir) + '</p>');
    }

    return html.join('\n');
  }

  function buildToc() {
    if (!tocAsideEl || !tocListEl) return;
    var shellEl = document.querySelector('.wiki-shell');
    var headings = articleEl.querySelectorAll('h2, h3');
    tocListEl.innerHTML = '';

    if (headings.length < 2) {
      tocAsideEl.hidden = true;
      if (shellEl) shellEl.classList.remove('has-toc');
      return;
    }

    headings.forEach(function (h) {
      var li = document.createElement('li');
      if (h.tagName === 'H3') li.className = 'wiki-toc__sub';
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent;
      li.appendChild(a);
      tocListEl.appendChild(li);
    });

    tocAsideEl.hidden = false;
    if (shellEl) shellEl.classList.add('has-toc');
  }

  function attachCodeCopyHandlers() {
    articleEl.querySelectorAll('.wiki-code-copy').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var codeEl = btn.closest('.wiki-code-block').querySelector('code');
        if (!codeEl || !navigator.clipboard) return;
        navigator.clipboard.writeText(codeEl.textContent).then(function () {
          btn.textContent = 'Copiado!';
          setTimeout(function () {
            btn.textContent = 'Copiar';
          }, 1800);
        });
      });
    });
  }

  function updateBreadcrumb(catTitle, docTitle) {
    if (!breadcrumbEl) return;
    var parts = ['<a href="docs.html">Documentação</a>'];
    if (catTitle) parts.push('<span>' + escapeHtml(catTitle) + '</span>');
    if (docTitle) parts.push('<strong>' + escapeHtml(docTitle) + '</strong>');
    breadcrumbEl.innerHTML = parts.join('<span class="wiki-breadcrumb__sep" aria-hidden="true">/</span>');
  }

  function updatePager(currentPath) {
    if (!pagerEl) return;
    var idx = flatDocs.findIndex(function (d) {
      return d.path === currentPath;
    });
    if (idx === -1 || flatDocs.length < 2) {
      pagerEl.hidden = true;
      pagerEl.innerHTML = '';
      return;
    }

    var prev = idx > 0 ? flatDocs[idx - 1] : null;
    var next = idx < flatDocs.length - 1 ? flatDocs[idx + 1] : null;

    var html = '';
    if (prev) {
      html +=
        '<a href="docs.html?doc=' + encodeURIComponent(prev.path) + '" class="wiki-pager__btn wiki-pager__btn--prev" data-wiki-link="' + escapeHtml(prev.path) + '">' +
          '<span class="wiki-pager__label">← Anterior</span>' +
          '<span class="wiki-pager__title">' + escapeHtml(prev.title) + '</span>' +
        '</a>';
    } else {
      html += '<span></span>';
    }

    if (next) {
      html +=
        '<a href="docs.html?doc=' + encodeURIComponent(next.path) + '" class="wiki-pager__btn wiki-pager__btn--next" data-wiki-link="' + escapeHtml(next.path) + '">' +
          '<span class="wiki-pager__label">Próximo →</span>' +
          '<span class="wiki-pager__title">' + escapeHtml(next.title) + '</span>' +
        '</a>';
    }

    pagerEl.innerHTML = html;
    pagerEl.hidden = false;
  }

  function setActiveTreeItem(docPath) {
    treeEl.querySelectorAll('.wiki-doc-link').forEach(function (link) {
      var isCurrent = link.getAttribute('data-doc-path') === docPath;
      link.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        var group = link.closest('.wiki-cat');
        if (group) group.classList.add('is-open');
      }
    });
  }

  function renderWelcome() {
    updateBreadcrumb(null, 'Início');
    var shellEl = document.querySelector('.wiki-shell');
    if (tocAsideEl) tocAsideEl.hidden = true;
    if (shellEl) shellEl.classList.remove('has-toc');
    if (pagerEl) pagerEl.hidden = true;
    setActiveTreeItem('');

    articleEl.innerHTML =
      '<div class="wiki-welcome">' +
        '<h1>Documentações Oficiais OPNServer</h1>' +
        '<p class="wiki-welcome__lead">' +
          'Bem-vindo à central oficial de documentações do OPNServer. Aqui você encontra guias técnicos, instruções de instalação, referência dos módulos nativos (Active Directory, DNS, Kea DHCP, File Server), utilitários e diretrizes de interface do projeto.' +
        '</p>' +
        '<p class="wiki-welcome__hint">' +
          'Selecione uma pasta no menu ao lado para abrir o documento desejado.' +
        '</p>' +
      '</div>';
  }

  function loadDocument(rawPath, pushHistory) {
    var docPath = sanitizeDocPath(rawPath);
    if (!docPath) {
      renderWelcome();
      return;
    }

    if (pushHistory) {
      var nextUrl = 'docs.html?doc=' + encodeURIComponent(docPath);
      window.history.pushState({ doc: docPath }, '', nextUrl);
    }

    setActiveTreeItem(docPath);
    articleEl.innerHTML = '<div class="wiki-loading">Carregando documento...</div>';

    if (sidebarEl && sidebarToggleBtn && window.innerWidth <= 1023) {
      sidebarEl.classList.remove('is-open');
      sidebarToggleBtn.setAttribute('aria-expanded', 'false');
    }

    var docDir = docPath.indexOf('/') !== -1 ? docPath.slice(0, docPath.lastIndexOf('/')) : '';
    var fetchUrl = BASE_DOCS_PATH + '/' + encodePathSegments(docPath);

    fetch(fetchUrl)
      .then(function (res) {
        if (!res.ok) throw new Error('Documento não encontrado (' + res.status + ')');
        return res.text();
      })
      .then(function (markdown) {
        var meta = flatDocs.find(function (d) {
          return d.path === docPath;
        });
        var docTitle = meta ? meta.title : formatDocTitle(docPath.split('/').pop());
        var catTitle = meta ? meta.categoryTitle : docDir;

        updateBreadcrumb(catTitle, docTitle);
        articleEl.innerHTML = parseMarkdown(markdown, docDir);
        attachCodeCopyHandlers();
        buildToc();
        updatePager(docPath);
        document.title = docTitle + ' — Documentação OPNServer';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      })
      .catch(function () {
        updateBreadcrumb(null, 'Documento não encontrado');
        if (tocAsideEl) tocAsideEl.hidden = true;
        if (pagerEl) pagerEl.hidden = true;
        articleEl.innerHTML =
          '<div class="wiki-empty-doc">' +
            '<h2>Documento não encontrado</h2>' +
            '<p>Não foi possível carregar <code>' + escapeHtml(fetchUrl) + '</code>. Verifique se o arquivo existe na pasta correspondente.</p>' +
            '<a href="docs.html" class="btn btn--primary" data-wiki-home>Voltar para a visão geral</a>' +
          '</div>';
      });
  }

  function renderTree(filterText) {
    if (!manifestData || !manifestData.categories) return;
    var query = String(filterText || '').trim().toLowerCase();
    treeEl.innerHTML = '';

    manifestData.categories.forEach(function (cat) {
      var files = (cat.files || []).map(function (entry) {
        var fileName = typeof entry === 'string' ? entry : entry.file;
        var title = typeof entry === 'object' && entry.title ? entry.title : formatDocTitle(fileName);
        return {
          file: fileName,
          title: title,
          path: cat.folder + '/' + fileName
        };
      });

      var matchingFiles = query
        ? files.filter(function (f) {
            return (
              f.title.toLowerCase().indexOf(query) !== -1 ||
              f.file.toLowerCase().indexOf(query) !== -1 ||
              cat.title.toLowerCase().indexOf(query) !== -1
            );
          })
        : files;

      if (query && matchingFiles.length === 0 && cat.title.toLowerCase().indexOf(query) === -1) {
        return;
      }

      var shouldOpen = Boolean(query);
      var section = document.createElement('div');
      section.className = shouldOpen ? 'wiki-cat is-open' : 'wiki-cat';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wiki-cat__toggle';
      btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
      btn.innerHTML =
        '<span class="wiki-cat__label">' +
          '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-6l-2-2H5a2 2 0 0 0-2 2z" />' +
          '</svg>' +
          '<span>' + escapeHtml(cat.title) + '</span>' +
        '</span>' +
        '<svg class="wiki-cat__chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
          '<polyline points="6 9 12 15 18 9" />' +
        '</svg>';

      btn.addEventListener('click', function () {
        var open = section.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });

      var list = document.createElement('div');
      list.className = 'wiki-cat__list';

      if (matchingFiles.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'wiki-cat__empty';
        empty.textContent = 'Sem arquivos .md ainda';
        list.appendChild(empty);
      } else {
        matchingFiles.forEach(function (f) {
          var a = document.createElement('a');
          a.href = 'docs.html?doc=' + encodeURIComponent(f.path);
          a.className = 'wiki-doc-link';
          a.setAttribute('data-doc-path', f.path);
          a.textContent = f.title;
          a.addEventListener('click', function (e) {
            e.preventDefault();
            loadDocument(f.path, true);
          });
          list.appendChild(a);
        });
      }

      section.appendChild(btn);
      section.appendChild(list);
      treeEl.appendChild(section);
    });
  }

  function buildFlatDocs() {
    flatDocs = [];
    if (!manifestData || !manifestData.categories) return;
    manifestData.categories.forEach(function (cat) {
      (cat.files || []).forEach(function (entry) {
        var fileName = typeof entry === 'string' ? entry : entry.file;
        var title = typeof entry === 'object' && entry.title ? entry.title : formatDocTitle(fileName);
        flatDocs.push({
          path: cat.folder + '/' + fileName,
          title: title,
          categoryTitle: cat.title
        });
      });
    });
  }

  document.addEventListener('click', function (e) {
    var link = e.target.closest('[data-wiki-link]');
    if (link) {
      e.preventDefault();
      loadDocument(link.getAttribute('data-wiki-link'), true);
      return;
    }
    var homeLink = e.target.closest('[data-wiki-home]');
    if (homeLink) {
      e.preventDefault();
      window.history.pushState({}, '', 'docs.html');
      renderWelcome();
    }
  });

  if (sidebarToggleBtn && sidebarEl) {
    sidebarToggleBtn.addEventListener('click', function () {
      var open = sidebarEl.classList.toggle('is-open');
      sidebarToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', function () {
      renderTree(searchInput.value);
      var params = new URLSearchParams(window.location.search);
      var currentDoc = sanitizeDocPath(params.get('doc'));
      if (currentDoc) setActiveTreeItem(currentDoc);
    });
  }

  window.addEventListener('popstate', function () {
    var params = new URLSearchParams(window.location.search);
    var doc = sanitizeDocPath(params.get('doc'));
    if (doc) {
      loadDocument(doc, false);
    } else {
      renderWelcome();
    }
  });

  function mergeFileEntries(existingFiles, discoveredNames) {
    var seen = {};
    var merged = [];

    (existingFiles || []).forEach(function (entry) {
      var name = typeof entry === 'string' ? entry : entry.file;
      if (name && !seen[name.toLowerCase()]) {
        seen[name.toLowerCase()] = true;
        merged.push(entry);
      }
    });

    (discoveredNames || []).forEach(function (name) {
      if (name && !seen[name.toLowerCase()]) {
        seen[name.toLowerCase()] = true;
        merged.push(name);
      }
    });

    return merged;
  }

  function discoverFromLocalListing(folderPath) {
    var url = folderPath ? BASE_DOCS_PATH + '/' + encodePathSegments(folderPath) + '/' : BASE_DOCS_PATH + '/';
    return fetch(url)
      .then(function (res) {
        if (!res.ok) return null;
        var ct = res.headers.get('content-type') || '';
        if (ct.indexOf('text/html') === -1) return null;
        return res.text();
      })
      .then(function (html) {
        if (!html) return null;
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var anchors = doc.querySelectorAll('a[href]');
        var files = [];
        var folders = [];
        var seenFiles = {};
        var seenFolders = {};

        anchors.forEach(function (a) {
          var href = a.getAttribute('href') || '';
          if (!href || href === '../' || href === './' || href === '/' || href.indexOf('?') === 0 || href.indexOf('#') === 0 || /^https?:/i.test(href)) return;

          var clean = decodeURIComponent(href.split('?')[0].split('#')[0]).replace(/^\.\//, '');
          var isDirLink = clean.slice(-1) === '/';
          var trimmed = clean.replace(/^\/+|\/+$/g, '');
          if (!trimmed || trimmed === '..' || trimmed === '.') return;

          var expectedPrefix = folderPath ? 'assets/docs/' + folderPath : 'assets/docs';
          var relativePart = trimmed;

          if (clean.charAt(0) === '/') {
            if (trimmed.toLowerCase().indexOf(expectedPrefix.toLowerCase() + '/') !== 0) {
              return;
            }
            relativePart = trimmed.slice(expectedPrefix.length + 1);
          } else if (trimmed.toLowerCase().indexOf(expectedPrefix.toLowerCase() + '/') === 0) {
            relativePart = trimmed.slice(expectedPrefix.length + 1);
          } else if (
            trimmed.toLowerCase() === 'assets' ||
            trimmed.toLowerCase() === 'docs' ||
            trimmed.toLowerCase() === 'assets/docs' ||
            (folderPath && trimmed.toLowerCase() === folderPath.toLowerCase())
          ) {
            return;
          }

          if (!relativePart || relativePart.indexOf('/') !== -1 || relativePart === '..' || relativePart === '.') {
            return;
          }

          if (/\.md$/i.test(relativePart)) {
            if (!seenFiles[relativePart.toLowerCase()]) {
              seenFiles[relativePart.toLowerCase()] = true;
              files.push(relativePart);
            }
          } else if (isDirLink || (!folderPath && !/\.[a-z0-9]{1,8}$/i.test(relativePart))) {
            if (!seenFolders[relativePart.toLowerCase()]) {
              seenFolders[relativePart.toLowerCase()] = true;
              folders.push(relativePart);
            }
          }
        });

        if (files.length === 0 && folders.length === 0) return null;
        return { files: files, folders: folders };
      })
      .catch(function () {
        return null;
      });
  }

  function discoverFromGitHub(folderPath) {
    var apiPath = folderPath ? 'assets/docs/' + encodePathSegments(folderPath) : 'assets/docs';
    var url = 'https://api.github.com/repos/' + GITHUB_REPO + '/contents/' + apiPath;
    return fetch(url, { headers: { Accept: 'application/vnd.github.v3+json' } })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json();
      })
      .then(function (items) {
        if (!Array.isArray(items)) return null;
        var files = [];
        var folders = [];
        items.forEach(function (item) {
          if (item.type === 'file' && /\.md$/i.test(item.name)) {
            files.push(item.name);
          } else if (item.type === 'dir') {
            folders.push(item.name);
          }
        });
        return { files: files, folders: folders };
      })
      .catch(function () {
        return null;
      });
  }

  function discoverFolder(folderPath) {
    return discoverFromLocalListing(folderPath).then(function (localResult) {
      if (localResult && (localResult.files.length > 0 || localResult.folders.length > 0)) {
        return localResult;
      }
      return discoverFromGitHub(folderPath);
    });
  }

  function autoDiscoverDocs(data) {
    var categories = Array.isArray(data && data.categories) ? data.categories.slice() : [];

    return discoverFolder('').then(function (rootDiscovery) {
      if (rootDiscovery && rootDiscovery.folders.length > 0) {
        rootDiscovery.folders.forEach(function (folderName) {
          var exists = categories.some(function (c) {
            return c.folder.toLowerCase() === folderName.toLowerCase();
          });
          if (!exists) {
            categories.push({
              id: slugify(folderName),
              title: formatDocTitle(folderName),
              folder: folderName,
              description: '',
              files: []
            });
          }
        });
      }

      return Promise.all(
        categories.map(function (cat) {
          return discoverFolder(cat.folder).then(function (res) {
            if (res && res.files.length > 0) {
              cat.files = mergeFileEntries(cat.files, res.files);
            }
            return cat;
          });
        })
      ).then(function (updatedCategories) {
        return {
          basePath: BASE_DOCS_PATH,
          categories: updatedCategories
        };
      });
    });
  }

  fetch(MANIFEST_URL)
    .then(function (res) {
      if (!res.ok) return { basePath: BASE_DOCS_PATH, categories: [] };
      return res.json();
    })
    .catch(function () {
      return { basePath: BASE_DOCS_PATH, categories: [] };
    })
    .then(autoDiscoverDocs)
    .then(function (data) {
      manifestData = data;
      buildFlatDocs();
      renderTree('');

      var params = new URLSearchParams(window.location.search);
      var initialDoc = sanitizeDocPath(params.get('doc'));
      if (initialDoc) {
        loadDocument(initialDoc, false);
      } else {
        renderWelcome();
      }
    });
})();
