// Demo UI: sample picker, banner actions, local session, and live-service limits.
(function () {
  const SESSION_KEY = 'locus_demo_session';
  const el = id => document.getElementById(id);

  function showToast(msg) {
    const toast = el('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  function writeSession() {
    const sampleId = el('demoSample') ? el('demoSample').value : '';
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      sampleId,
      url: el('url') ? el('url').value : '',
      slug: el('slug') ? el('slug').value : '',
      rating: el('rating') ? el('rating').value : '',
      season: el('season') ? el('season').value : '',
      notes: el('notes') ? el('notes').value : ''
    }));
  }

  function fillSampleSelect() {
    const select = el('demoSample');
    if (!select) return;
    select.innerHTML = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose a sample title';
    select.appendChild(placeholder);
    window.LocusDemoData.samples.forEach(sample => {
      const option = document.createElement('option');
      option.value = sample.key;
      option.textContent = sample.type === 'tv' ? `${sample.title} (TV)` : `${sample.title} (movie)`;
      select.appendChild(option);
    });
  }

  function updatePreview(sample) {
    const wrap = el('demoSamplePreview');
    const img = el('demoPoster');
    const text = el('demoSampleBlurb');
    if (!wrap || !img || !text) return;
    if (!sample) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    img.src = sample.poster;
    img.alt = `${sample.title} placeholder poster`;
    text.textContent = sample.overview;
  }

  function applySample(sample, seasonNumber) {
    if (!sample) return;
    const season = sample.type === 'tv' ? (seasonNumber || '1') : '';
    el('url').value = window.LocusDemoData.sampleUrl(sample, season);
    el('slug').value = window.LocusTemplate.buildSlug(sample.key, sample.type, sample.id, season);
    el('season').value = season ? window.LocusTemplate.formatSeason(season) : '';
    updatePreview(sample);
    writeSession();
  }

  function disableLiveControls() {
    const keyInput = el('settingsApiKey');
    if (keyInput) {
      keyInput.disabled = true;
      keyInput.placeholder = 'Not used in this demo';
    }
    const toggle = el('toggleApiKeyVisibility');
    if (toggle) toggle.disabled = true;
    const clearBtn = el('clearSettingsBtn');
    if (clearBtn) {
      clearBtn.disabled = true;
      clearBtn.title = 'This demo does not store a TMDB API key';
    }

    const keyHint = document.querySelector('.hint-apikey');
    if (keyHint) {
      keyHint.textContent = 'This demo uses bundled sample titles. The full app stores a TMDB API key in the browser.';
    }

    ['bookmarkletLink', 'modalBookmarkletLink'].forEach(id => {
      const link = el(id);
      if (!link) return;
      link.setAttribute('href', '#');
      link.setAttribute('aria-disabled', 'true');
      link.addEventListener('click', e => {
        e.preventDefault();
        showToast('The bookmarklet needs the full app on a TMDB page');
      });
    });

    const copyCode = el('copyBookmarkletCodeBtn');
    if (copyCode) {
      copyCode.disabled = true;
      copyCode.title = 'Bookmarklet install is off in this demo';
    }

    const helper = document.querySelector('.helper-bar-content span');
    if (helper) {
      helper.textContent = 'The bookmarklet needs the full app and a TMDB page. This demo uses sample titles only.';
    }

    document.querySelectorAll('.header-icon-link, .footer-project-link, .tmdb-badge-link, .hint-apikey a, .server-callout a').forEach(link => {
      link.addEventListener('click', e => e.preventDefault());
      link.setAttribute('aria-disabled', 'true');
      link.removeAttribute('target');
    });
  }

  function restoreSession() {
    const session = readSession();
    if (!session || !session.sampleId) return;
    const sample = window.LocusDemoData.samples.find(s => s.key === session.sampleId);
    if (!sample) return;
    el('demoSample').value = sample.key;
    applySample(sample, session.season);
    if (session.slug) el('slug').value = session.slug;
    if (session.notes) el('notes').value = session.notes;
    if (session.rating) {
      el('rating').value = session.rating;
      el('rating').dispatchEvent(new Event('input'));
    }
    el('generate').click();
  }

  function resetDemo() {
    [
      SESSION_KEY,
      'tmdb_api_key',
      'tmdb_generator_url',
      'tmdb_active_template',
      'locus_rating_max',
      'locus_rating_style'
    ].forEach(key => localStorage.removeItem(key));
    location.reload();
  }

  function wire() {
    fillSampleSelect();
    disableLiveControls();

    const select = el('demoSample');
    if (select) {
      select.addEventListener('change', () => {
        const sample = window.LocusDemoData.samples.find(s => s.key === select.value);
        if (!sample) {
          updatePreview(null);
          writeSession();
          return;
        }
        applySample(sample, sample.type === 'tv' ? '1' : '');
        el('notes').value = '';
        el('rating').value = '';
        el('rating').dispatchEvent(new Event('input'));
        el('generate').click();
      });
    }

    ['url', 'slug', 'rating', 'season', 'notes'].forEach(id => {
      const node = el(id);
      if (node) node.addEventListener('input', writeSession);
    });

    const resetBtn = el('demoResetBtn');
    if (resetBtn) resetBtn.addEventListener('click', resetDemo);

    window.LocusTemplate.loadTemplateFromDisk().finally(() => {
      restoreSession();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }
})();
