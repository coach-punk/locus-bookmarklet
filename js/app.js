// Locus TMDB Reviewer — Main Application Logic
(function () {
  const el = id => document.getElementById(id);
  const STORAGE_API_KEY = 'tmdb_api_key';
  const STORAGE_GENERATOR_URL_KEY = 'tmdb_generator_url';
  const STORAGE_RATING_MAX = 'locus_rating_max';
  const STORAGE_RATING_STYLE = 'locus_rating_style';

  let activeTemplate = window.LocusTemplate.getActiveTemplate();
  let lastFetchedData = null;

  // Rating preferences
  let currentRatingMax = parseInt(localStorage.getItem(STORAGE_RATING_MAX) || '5', 10);
  if (isNaN(currentRatingMax) || (currentRatingMax !== 5 && currentRatingMax !== 10)) {
    currentRatingMax = 5;
  }

  let currentRatingStyle = localStorage.getItem(STORAGE_RATING_STYLE) || 'filled';
  if (currentRatingStyle !== 'filled' && currentRatingStyle !== 'open') {
    currentRatingStyle = 'filled';
  }

  // Toast notification helper
  function showToast(msg) {
    const toast = el('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2600);
  }

  // Update status dot & missing key banner
  function updateKeyStatusUI() {
    const key = (localStorage.getItem(STORAGE_API_KEY) || '').trim();
    const isConfigured = key.length > 0;
    const dot = el('keyStatusDot');
    const banner = el('apiBanner');

    if (isConfigured) {
      if (dot) {
        dot.className = 'status-dot configured';
        dot.title = 'API Key Configured';
      }
      if (banner) banner.classList.add('hidden');
    } else {
      if (dot) {
        dot.className = 'status-dot unconfigured';
        dot.title = 'API Key Missing';
      }
      if (banner) banner.classList.remove('hidden');
    }
  }

  // Settings Modal
  const settingsDialog = el('settingsDialog');

  function openSettings(defaultTab = 'apikey') {
    el('settingsApiKey').value = localStorage.getItem(STORAGE_API_KEY) || '';
    el('templateEditor').value = activeTemplate;
    updateBookmarkletUI();
    syncModalRatingUI();
    switchSettingsTab(defaultTab);
    settingsDialog.showModal();
  }

  function closeSettings() {
    settingsDialog.close();
  }

  function switchSettingsTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-pane').forEach(pane => {
      pane.classList.toggle('active', pane.id === `tab-${tabName}`);
    });
  }

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.tab));
  });

  el('openSettings').addEventListener('click', () => openSettings('apikey'));
  el('bannerSettingsBtn').addEventListener('click', () => openSettings('apikey'));
  el('closeSettingsBtn').addEventListener('click', closeSettings);

  if (el('openBookmarkletHelp')) {
    el('openBookmarkletHelp').addEventListener('click', () => openSettings('bookmarklet'));
  }

  settingsDialog.addEventListener('click', (e) => {
    if (e.target === settingsDialog) {
      const rect = settingsDialog.getBoundingClientRect();
      const clickedBackdrop = (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
      if (clickedBackdrop) closeSettings();
    }
  });

  el('toggleApiKeyVisibility').addEventListener('click', () => {
    const input = el('settingsApiKey');
    const isPwd = input.type === 'password';
    input.type = isPwd ? 'text' : 'password';
    el('toggleApiKeyVisibility').textContent = isPwd ? 'Hide' : 'Show';
  });

  el('saveSettingsBtn').addEventListener('click', () => {
    const key = el('settingsApiKey').value.trim();
    const tpl = el('templateEditor').value;
    const genUrl = el('generatorUrlInput').value.trim();

    if (key) {
      localStorage.setItem(STORAGE_API_KEY, key);
    } else {
      localStorage.removeItem(STORAGE_API_KEY);
    }

    if (tpl && tpl.trim()) {
      activeTemplate = tpl;
      window.LocusTemplate.setActiveTemplate(activeTemplate);
    }

    if (genUrl && genUrl !== getDefaultGeneratorUrl()) {
      localStorage.setItem(STORAGE_GENERATOR_URL_KEY, genUrl);
    } else {
      localStorage.removeItem(STORAGE_GENERATOR_URL_KEY);
    }
    updateBookmarkletUI();

    localStorage.setItem(STORAGE_RATING_MAX, currentRatingMax);
    localStorage.setItem(STORAGE_RATING_STYLE, currentRatingStyle);

    updateKeyStatusUI();
    closeSettings();
    showToast('Settings saved successfully');

    if (lastFetchedData) {
      renderMarkdownFromTemplate(lastFetchedData);
    }
  });

  el('reloadTemplateBtn').addEventListener('click', async () => {
    const loaded = await window.LocusTemplate.loadTemplateFromDisk();
    if (loaded) {
      activeTemplate = loaded;
      el('templateEditor').value = activeTemplate;
      showToast('Template reloaded from ttm-template folder');
    } else {
      showToast('Using local template (ttm-template folder read restricted)');
    }
  });

  el('resetTemplateBtn').addEventListener('click', () => {
    activeTemplate = window.LocusTemplate.resetActiveTemplate();
    el('templateEditor').value = activeTemplate;
    showToast('Template reset to default');
  });

  el('clearSettingsBtn').addEventListener('click', () => {
    if (confirm('Clear saved API key from this browser?')) {
      localStorage.removeItem(STORAGE_API_KEY);
      el('settingsApiKey').value = '';
      updateKeyStatusUI();
      showToast('API Key cleared');
    }
  });

  // Star rating controls
  function renderStarPicker() {
    const picker = el('starPicker');
    if (!picker) return;
    picker.innerHTML = '';
    picker.classList.toggle('scale-10', currentRatingMax > 5);

    for (let i = 1; i <= currentRatingMax; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'star-btn';
      btn.dataset.val = String(i);
      btn.textContent = currentRatingStyle === 'open' ? '☆' : '★';
      btn.title = `Rate ${i} of ${currentRatingMax}`;
      picker.appendChild(btn);
    }

    const ratingInput = el('rating');
    if (ratingInput) {
      ratingInput.max = currentRatingMax;
      ratingInput.placeholder = currentRatingMax > 5 ? '8' : '4';
      const currentVal = Number(ratingInput.value);
      if (currentVal > currentRatingMax) {
        ratingInput.value = currentRatingMax;
      }
    }

    const label = el('ratingLabel');
    if (label) {
      label.textContent = `Rating (0-${currentRatingMax})`;
    }

    updateQuickChips();
    updateStarPickerUI(Number(el('rating').value) || 0);
  }

  function updateQuickChips() {
    const scaleChip = el('quickToggleScale');
    if (scaleChip) {
      scaleChip.textContent = `${currentRatingMax}★`;
      scaleChip.title = `Rating scale: ${currentRatingMax} stars. Click to toggle (5★ / 10★)`;
    }
    const styleChip = el('quickToggleStyle');
    if (styleChip) {
      styleChip.textContent = currentRatingStyle === 'open' ? '★/☆' : '★';
      styleChip.classList.toggle('active', currentRatingStyle === 'open');
      styleChip.title = `Star style: ${currentRatingStyle === 'open' ? 'Filled + Open stars' : 'Filled stars only'}. Click to toggle`;
    }
  }

  function updateStarPickerUI(val, previewVal = null) {
    const picker = el('starPicker');
    if (!picker) return;
    const activeVal = previewVal !== null ? previewVal : val;
    const buttons = picker.querySelectorAll('.star-btn');
    buttons.forEach(btn => {
      const starVal = Number(btn.dataset.val);
      const isActive = starVal <= activeVal;
      btn.classList.toggle('active', isActive);
      btn.classList.toggle('preview-active', previewVal !== null && isActive);
      if (currentRatingStyle === 'open') {
        btn.textContent = isActive ? '★' : '☆';
      } else {
        btn.textContent = '★';
      }
    });
  }

  function setRating(val) {
    const ratingInput = el('rating');
    let numVal = null;
    if (val !== '' && val !== null && val !== undefined) {
      numVal = Number(val);
      if (isNaN(numVal) || numVal < 0) numVal = null;
      else numVal = Math.min(currentRatingMax, Math.round(numVal));
    }
    ratingInput.value = (numVal !== null && numVal > 0) ? numVal : (numVal === 0 ? '0' : '');
    updateStarPickerUI(numVal || 0);
    if (lastFetchedData) {
      lastFetchedData.userRating = (numVal !== null && numVal > 0) ? numVal : null;
      renderMarkdownFromTemplate(lastFetchedData);
    }
  }

  function setRatingScale(newMax) {
    currentRatingMax = Number(newMax);
    localStorage.setItem(STORAGE_RATING_MAX, currentRatingMax);
    renderStarPicker();
    if (lastFetchedData) {
      if (lastFetchedData.userRating && lastFetchedData.userRating > currentRatingMax) {
        lastFetchedData.userRating = currentRatingMax;
      }
      renderMarkdownFromTemplate(lastFetchedData);
    }
    syncModalRatingUI();
  }

  function setRatingStyle(newStyle) {
    currentRatingStyle = newStyle;
    localStorage.setItem(STORAGE_RATING_STYLE, currentRatingStyle);
    updateQuickChips();
    updateStarPickerUI(Number(el('rating').value) || 0);
    if (lastFetchedData) {
      renderMarkdownFromTemplate(lastFetchedData);
    }
    syncModalRatingUI();
  }

  function syncModalRatingUI() {
    document.querySelectorAll('#scaleOptionsGrid .rating-option-card').forEach(btn => {
      btn.classList.toggle('selected', Number(btn.dataset.scale) === currentRatingMax);
    });
    document.querySelectorAll('#styleOptionsGrid .rating-option-card').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.style === currentRatingStyle);
    });
    updateModalRatingPreview();
  }

  function updateModalRatingPreview() {
    const previewEl = el('modalRatingStarsPreview');
    if (previewEl) {
      const sampleRating = currentRatingMax > 5 ? 7 : 3;
      const full = sampleRating;
      const empty = (currentRatingStyle === 'open') ? Math.max(0, currentRatingMax - full) : 0;
      previewEl.textContent = '★'.repeat(full) + '☆'.repeat(empty);
      const header = document.querySelector('.rating-preview-header');
      if (header) {
        header.textContent = `Live Preview (Sample: ${sampleRating} of ${currentRatingMax} Stars)`;
      }
    }
  }

  const starPickerEl = el('starPicker');
  if (starPickerEl) {
    starPickerEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.star-btn');
      if (!btn) return;
      const val = Number(btn.dataset.val);
      const current = Number(el('rating').value) || 0;
      setRating(current === val ? 0 : val);
    });

    starPickerEl.addEventListener('mouseover', (e) => {
      const btn = e.target.closest('.star-btn');
      if (btn) {
        updateStarPickerUI(Number(el('rating').value) || 0, Number(btn.dataset.val));
      }
    });

    starPickerEl.addEventListener('mouseleave', () => {
      updateStarPickerUI(Number(el('rating').value) || 0);
    });
  }

  el('rating').addEventListener('input', (e) => {
    const raw = e.target.value;
    if (raw === '') {
      setRating('');
    } else {
      setRating(Number(raw));
    }
  });

  el('quickToggleScale').addEventListener('click', () => {
    const nextScale = currentRatingMax === 5 ? 10 : 5;
    setRatingScale(nextScale);
    showToast(`Rating scale set to 0–${nextScale}`);
  });

  el('quickToggleStyle').addEventListener('click', () => {
    const nextStyle = currentRatingStyle === 'filled' ? 'open' : 'filled';
    setRatingStyle(nextStyle);
    showToast(`Star style: ${nextStyle === 'open' ? 'Filled + Open (★★★☆☆)' : 'Filled only (★★★)'}`);
  });

  el('quickRatingSettings').addEventListener('click', () => {
    openSettings('rating');
  });

  document.querySelectorAll('#scaleOptionsGrid .rating-option-card').forEach(btn => {
    btn.addEventListener('click', () => {
      setRatingScale(Number(btn.dataset.scale));
    });
  });

  document.querySelectorAll('#styleOptionsGrid .rating-option-card').forEach(btn => {
    btn.addEventListener('click', () => {
      setRatingStyle(btn.dataset.style);
    });
  });

  // Slug, Season, and Notes inputs
  el('slug').addEventListener('input', () => {
    if (lastFetchedData) {
      lastFetchedData.slug = el('slug').value.trim() || 'untitled';
      renderMarkdownFromTemplate(lastFetchedData);
    }
  });

  el('season').addEventListener('input', () => {
    const val = el('season').value.trim();
    const currentSlug = el('slug').value.trim();
    const seasonPart = window.LocusTemplate.cleanSeason(val);
    const formattedSeason = window.LocusTemplate.formatSeason(val);

    if (currentSlug) {
      if (/-tv-\d+(?:-season-[a-z0-9-]+)?$/i.test(currentSlug)) {
        const base = currentSlug.replace(/-season-[a-z0-9-]+$/i, '');
        el('slug').value = seasonPart ? `${base}-season-${seasonPart}` : base;
      }
    }

    if (lastFetchedData) {
      lastFetchedData.slug = el('slug').value;
      lastFetchedData.seasonNumber = seasonPart || null;
      lastFetchedData.season = formattedSeason || null;
      lastFetchedData.seasonName = formattedSeason || null;
      if (lastFetchedData.baseTitle) {
        lastFetchedData.title = formattedSeason ? `${lastFetchedData.baseTitle} (${formattedSeason})` : lastFetchedData.baseTitle;
      }
      renderMarkdownFromTemplate(lastFetchedData);
    }
  });

  el('season').addEventListener('change', () => {
    const val = el('season').value.trim();
    if (val) {
      const formatted = window.LocusTemplate.formatSeason(val);
      if (formatted && formatted !== val) {
        el('season').value = formatted;
      }
    }
  });

  el('notes').addEventListener('input', () => {
    if (lastFetchedData) {
      lastFetchedData.notes = el('notes').value.trim();
      renderMarkdownFromTemplate(lastFetchedData);
    }
  });

  el('url').addEventListener('change', () => {
    const parsed = window.LocusApi.parseTmdbUrl(el('url').value);
    if (parsed) {
      if (parsed.seasonNumber && !el('season').value.trim()) {
        el('season').value = window.LocusTemplate.formatSeason(parsed.seasonNumber);
      }
      if (parsed.rawSlug && !el('slug').value.trim()) {
        el('slug').value = window.LocusTemplate.buildSlug(parsed.rawSlug, parsed.type, parsed.id, el('season').value || parsed.seasonNumber);
      }
    }
  });

  // Markdown Render
  function renderMarkdownFromTemplate(data) {
    const assembled = window.LocusTemplate.assembleTemplate(activeTemplate, data, currentRatingMax, currentRatingStyle);
    el('output').textContent = assembled;

    const safeSlug = window.LocusTemplate.sanitizeSlug(data.slug);
    const filename = `${data.releaseDate || 'undated'}-${safeSlug}.md`;
    el('filenameDisplay').textContent = filename;
    el('filenameDisplay').title = filename;
    el('download').dataset.filename = filename;

    el('copy').disabled = false;
    el('download').disabled = false;
  }

  // Generate Action
  async function generate() {
    const apiKey = (localStorage.getItem(STORAGE_API_KEY) || '').trim();
    if (!apiKey) {
      openSettings();
      showToast('Please enter your TMDB API key first');
      return;
    }

    const rawUrl = el('url').value.trim();
    if (!rawUrl) {
      showToast('Please enter a TMDB URL');
      el('url').focus();
      return;
    }

    const genBtn = el('generate');
    genBtn.disabled = true;
    genBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spin"><circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg> Fetching TMDB...`;

    try {
      const seasonOverride = el('season').value.trim();
      const media = await window.LocusApi.fetchTmdbMedia(rawUrl, apiKey, seasonOverride);

      if (media.seasonNumber) {
        el('season').value = window.LocusTemplate.formatSeason(media.seasonNumber);
      }

      let currentSlug = el('slug').value.trim();
      if (!currentSlug) {
        currentSlug = window.LocusTemplate.buildSlug(media.title, media.type, media.id, media.seasonNumber);
        el('slug').value = currentSlug;
      } else if (media.type === 'tv' && media.seasonNumber) {
        const seasonPart = window.LocusTemplate.cleanSeason(media.seasonNumber);
        if (seasonPart) {
          if (/-season-[a-z0-9-]+$/i.test(currentSlug)) {
            currentSlug = currentSlug.replace(/-season-[a-z0-9-]+$/i, `-season-${seasonPart}`);
            el('slug').value = currentSlug;
          } else if (!currentSlug.endsWith(`-season-${seasonPart}`)) {
            currentSlug = `${currentSlug}-season-${seasonPart}`;
            el('slug').value = currentSlug;
          }
        }
      }

      const ratingVal = el('rating').value.trim();
      const userRating = ratingVal !== '' ? Number(ratingVal) : null;
      const notes = el('notes').value.trim();

      lastFetchedData = {
        type: media.type,
        id: media.id,
        title: media.title,
        originalTitle: media.originalTitle,
        overview: media.overview,
        releaseDate: media.releaseDate,
        posterUrl: media.posterUrl,
        backdropUrl: media.backdropUrl,
        voteAverage: media.voteAverage,
        genres: media.genres,
        tagline: media.tagline,
        youtubeUrl: media.youtubeUrl,
        slug: currentSlug,
        userRating,
        notes,
        tmdbUrl: media.tmdbUrl,
        season: window.LocusTemplate.formatSeason(media.seasonNumber),
        seasonNumber: window.LocusTemplate.cleanSeason(media.seasonNumber) || media.seasonNumber,
        seasonName: media.seasonName || window.LocusTemplate.formatSeason(media.seasonNumber),
        baseTitle: media.type === 'tv' ? (media.tmdbData.name || media.tmdbData.original_name || '') : media.title,
        length: media.movieLength,
        episodes: media.episodeCount,
        raw: media.tmdbData
      };

      renderMarkdownFromTemplate(lastFetchedData);
      showToast('Markdown assembled with template!');
    } catch (err) {
      alert(err.message);
    } finally {
      genBtn.disabled = false;
      genBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg> Assemble Markdown`;
    }
  }

  el('generate').addEventListener('click', generate);

  // Copy to clipboard
  el('copy').addEventListener('click', async () => {
    const text = el('output').textContent;
    try {
      await navigator.clipboard.writeText(text);
      const copyBtn = el('copy');
      const originalContent = copyBtn.innerHTML;
      copyBtn.innerHTML = `<span>✓ Copied!</span>`;
      setTimeout(() => { copyBtn.innerHTML = originalContent; }, 2000);
      showToast('Markdown copied to clipboard!');
    } catch (e) {
      alert('Copy failed: ' + e.message);
    }
  });

  // Download .md file
  el('download').addEventListener('click', () => {
    const text = el('output').textContent;
    const rawFilename = el('download').dataset.filename || 'review.md';
    const filename = window.LocusTemplate.sanitizeSlug(rawFilename.replace(/\.md$/i, '')) + '.md';
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    showToast(`Downloaded ${filename}`);
  });

  // Bookmarklet Manager
  function getDefaultGeneratorUrl() {
    return window.location.href.split('?')[0].split('#')[0];
  }

  function sanitizeGeneratorUrl(url) {
    const trimmed = (url || '').trim();
    if (/['"<>;\s]/.test(trimmed)) {
      return getDefaultGeneratorUrl();
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.href;
      }
      if (parsed.protocol === 'file:') {
        return trimmed;
      }
    } catch (e) {}
    return getDefaultGeneratorUrl();
  }

  function getActiveGeneratorUrl() {
    return sanitizeGeneratorUrl(localStorage.getItem(STORAGE_GENERATOR_URL_KEY)) || getDefaultGeneratorUrl();
  }

  function generateBookmarkletCode(url) {
    const rawUrl = (url || getActiveGeneratorUrl()).trim();
    const cleanUrl = sanitizeGeneratorUrl(rawUrl);
    const safeTarget = JSON.stringify(cleanUrl);
    return `javascript:(function(){const u=window.location.href;if(!u.includes('themoviedb.org')){alert('Please run this while on a TMDB page!');return;}const g=${safeTarget};if(g.startsWith('file:')){alert('Browser Security Error:\\n\\nMicrosoft Edge and Chrome block web pages from opening local file:// URLs.\\n\\nTo use this bookmarklet:\\n1. Run: python3 -m http.server 8000 --bind 127.0.0.1 in your project folder\\n2. Set your generator URL to http://localhost:8000/');return;}const w=window.open(g+'?url='+encodeURIComponent(u),'_blank','noopener,noreferrer');if(!w||w.closed||typeof w.closed==='undefined'){alert('Pop-up blocked or failed to open.\\n\\nPlease check browser pop-up permissions for themoviedb.org or verify the generator URL:\\n'+g);}})();`;
  }

  function updateBookmarkletUI() {
    const currentUrl = getActiveGeneratorUrl();
    if (el('generatorUrlInput')) el('generatorUrlInput').value = currentUrl;
    const code = generateBookmarkletCode(currentUrl);

    if (el('bookmarkletLink')) el('bookmarkletLink').setAttribute('href', code);
    if (el('modalBookmarkletLink')) el('modalBookmarkletLink').setAttribute('href', code);
    if (el('bookmarkletCodePreview')) el('bookmarkletCodePreview').value = code;

    if (el('fileProtocolNotice')) {
      el('fileProtocolNotice').style.display = (window.location.protocol === 'file:' || currentUrl.startsWith('file:')) ? 'block' : 'none';
    }
  }

  if (el('generatorUrlInput')) {
    el('generatorUrlInput').addEventListener('input', () => {
      const customUrl = el('generatorUrlInput').value.trim();
      const code = generateBookmarkletCode(customUrl);
      if (el('modalBookmarkletLink')) el('modalBookmarkletLink').setAttribute('href', code);
      if (el('bookmarkletLink')) el('bookmarkletLink').setAttribute('href', code);
      if (el('bookmarkletCodePreview')) el('bookmarkletCodePreview').value = code;
      if (el('fileProtocolNotice')) {
        el('fileProtocolNotice').style.display = (customUrl.startsWith('file:') || window.location.protocol === 'file:') ? 'block' : 'none';
      }
    });
  }

  if (el('resetUrlBtn')) {
    el('resetUrlBtn').addEventListener('click', () => {
      const autoUrl = getDefaultGeneratorUrl();
      el('generatorUrlInput').value = autoUrl;
      localStorage.removeItem(STORAGE_GENERATOR_URL_KEY);
      updateBookmarkletUI();
      showToast('Target URL reset to current page');
    });
  }

  if (el('copyBookmarkletCodeBtn')) {
    el('copyBookmarkletCodeBtn').addEventListener('click', async () => {
      const code = el('bookmarkletCodePreview').value;
      try {
        await navigator.clipboard.writeText(code);
        const btn = el('copyBookmarkletCodeBtn');
        const orig = btn.textContent;
        btn.textContent = '✓ Copied!';
        setTimeout(() => { btn.textContent = orig; }, 2000);
        showToast('Bookmarklet code copied to clipboard!');
      } catch (e) {
        alert('Copy failed: ' + e.message);
      }
    });
  }

  // Query parameter handling (?url=...)
  async function handleUrlParams() {
    const params = new URLSearchParams(window.location.search);
    let targetUrl = params.get('url');

    if (!targetUrl && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      targetUrl = hashParams.get('url');
    }

    if (targetUrl) {
      el('url').value = targetUrl;
      const parsed = window.LocusApi.parseTmdbUrl(targetUrl);
      if (parsed) {
        if (parsed.seasonNumber && !el('season').value.trim()) {
          el('season').value = window.LocusTemplate.formatSeason(parsed.seasonNumber);
        }
        if (parsed.rawSlug) {
          el('slug').value = window.LocusTemplate.buildSlug(parsed.rawSlug, parsed.type, parsed.id, el('season').value || parsed.seasonNumber);
        }
      }
      const key = (localStorage.getItem(STORAGE_API_KEY) || '').trim();
      if (key) {
        generate();
      }
    }
  }

  // App Initialization
  async function init() {
    renderStarPicker();
    updateKeyStatusUI();
    updateBookmarkletUI();
    const diskTpl = await window.LocusTemplate.loadTemplateFromDisk();
    if (diskTpl) {
      activeTemplate = diskTpl;
    }
    handleUrlParams();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
