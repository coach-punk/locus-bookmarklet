// Locus TMDB Reviewer — Template & Markdown Generation Module
(function () {
  const STORAGE_TEMPLATE_KEY = 'tmdb_active_template';
  const TEMPLATE_PATHS = [
    './ttm-template/<premiereDate>-<slug>.txt',
    './ttm-template/<premiereDate>-<slug>.md'
  ];

  const DEFAULT_TEMPLATE = `---
title: <title>
description: <original_title>
date: <release_date>
category: reviews
tags:
    - movies
    - reviews
trailer: <youtubeUrl>
rating: <rating_num>
length: <length>
episodes: <episodes>

---

## <user_rating>

### <tagline>

![Poster](<posterUrl>)

**Overview**

 > <overview>

**TMDB**: <tmdbUrl>

**Notes**: <user_notes>
`;

  function getActiveTemplate() {
    let tpl = localStorage.getItem(STORAGE_TEMPLATE_KEY) || DEFAULT_TEMPLATE;
    if (tpl && !tpl.includes('<length>') && !tpl.includes('<episodes>')) {
      if (tpl.includes('rating: <rating_num>')) {
        tpl = tpl.replace(/rating:\s*<rating_num>(\r?\n)+---/, 'rating: <rating_num>\nlength: <length>\nepisodes: <episodes>\n\n---');
        localStorage.setItem(STORAGE_TEMPLATE_KEY, tpl);
      }
    }
    return tpl;
  }

  function setActiveTemplate(tpl) {
    localStorage.setItem(STORAGE_TEMPLATE_KEY, tpl);
  }

  function resetActiveTemplate() {
    localStorage.setItem(STORAGE_TEMPLATE_KEY, DEFAULT_TEMPLATE);
    return DEFAULT_TEMPLATE;
  }

  async function loadTemplateFromDisk() {
    for (const path of TEMPLATE_PATHS) {
      try {
        const res = await fetch(path);
        if (res.ok) {
          const fetchedTpl = await res.text();
          if (fetchedTpl && fetchedTpl.trim()) {
            setActiveTemplate(fetchedTpl);
            return fetchedTpl;
          }
        }
      } catch (e) {
        // Fallback or file:// protocol CORS, try next
      }
    }
    return null;
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled';
  }

  function cleanSeason(season) {
    if (!season && season !== 0) return '';
    const raw = String(season).trim();
    const sMatch = raw.match(/^s(\d+)$/i);
    if (sMatch) return String(parseInt(sMatch[1], 10));
    const s = slugify(raw);
    return s.replace(/^season-?/, '');
  }

  function formatSeason(season) {
    if (!season && season !== 0) return '';
    const s = String(season).trim();
    if (!s) return '';
    const sMatch = s.match(/^s(\d+)$/i);
    if (sMatch) {
      return `Season ${parseInt(sMatch[1], 10)}`;
    }
    const match = s.match(/^season[-\s]*(\d+)$/i);
    if (match) {
      return `Season ${parseInt(match[1], 10)}`;
    }
    if (/^\d+$/.test(s)) {
      return `Season ${parseInt(s, 10)}`;
    }
    return s;
  }

  function buildSlug(rawOrTitle, type, id, season) {
    let base = `${slugify(rawOrTitle)}-${type}-${id}`;
    if (type === 'tv') {
      const s = cleanSeason(season);
      if (s) {
        base += `-season-${s}`;
      }
    }
    return base;
  }

  function starString(rating, max = 5, style = 'filled') {
    if (rating === null || rating === undefined || rating === '') return '';
    const num = Number(rating);
    if (isNaN(num)) return '';
    const full = Math.max(0, Math.min(max, Math.round(num)));
    if (full === 0 && style !== 'open') return '';
    const empty = (style === 'open') ? Math.max(0, max - full) : 0;
    return '★'.repeat(full) + '☆'.repeat(empty);
  }

  function sanitizeField(str) {
    if (!str) return '';
    return String(str)
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/-->/g, '--&gt;');
  }

  function safeFrontmatterField(str) {
    if (!str) return '';
    return sanitizeField(str)
      .replace(/[\r\n]+/g, ' ')
      .replace(/---/g, '—')
      .replace(/:/g, '&#58;')
      .trim();
  }

  function safeReplaceAll(str, search, replacement) {
    if (!str || !search) return str || '';
    return str.split(search).join(replacement);
  }

  function sanitizeSlug(slug) {
    return String(slug || 'untitled')
      .replace(/\.\.+/g, '')
      .replace(/[\\/:\*\?"<>\|]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/\s+/g, '-')
      .trim() || 'untitled';
  }

  function assembleTemplate(template, data, ratingMax = 5, ratingStyle = 'filled') {
    let result = template;

    // 1. Title & frontmatter safe escaping
    const escapedTitle = safeFrontmatterField(data.title);
    result = safeReplaceAll(result, '<title>', escapedTitle);

    // 2. Original title & description
    const origTitle = safeFrontmatterField(data.originalTitle || data.title);
    result = safeReplaceAll(result, '<original_title>', origTitle);
    result = safeReplaceAll(result, '<description>', safeFrontmatterField(data.overview));

    // 3. Dates
    const safeReleaseDate = safeFrontmatterField(data.releaseDate || 'undated');
    result = safeReplaceAll(result, '<release_date>', safeReleaseDate);
    result = safeReplaceAll(result, '<premiereDate>', safeReleaseDate);
    result = safeReplaceAll(result, '<date>', safeReleaseDate);
    result = safeReplaceAll(result, '<year>', (data.releaseDate || '').split('-')[0] || '');

    // 4. Slug
    const safeSlug = sanitizeSlug(data.slug);
    result = safeReplaceAll(result, '<slug>', safeSlug);

    // 4b. Season
    const rawSeason = data.seasonNumber !== null && data.seasonNumber !== undefined && data.seasonNumber !== '' ? String(data.seasonNumber) : '';
    const seasonNum = cleanSeason(rawSeason);
    const seasonVal = safeFrontmatterField(data.season || (rawSeason ? formatSeason(rawSeason) : ''));
    result = safeReplaceAll(result, '<season>', seasonVal);
    result = safeReplaceAll(result, '<season_name>', seasonVal);
    result = safeReplaceAll(result, '<seasonName>', seasonVal);
    result = safeReplaceAll(result, '<season_number>', seasonNum || rawSeason);
    result = safeReplaceAll(result, '<seasonNumber>', seasonNum || rawSeason);

    // 4c. Movie Length & TV Episodes
    const lengthVal = safeFrontmatterField(data.length || (data.type === 'tv' && data.episodes ? `${data.episodes} episodes` : ''));
    const episodesVal = safeFrontmatterField(data.episodes !== null && data.episodes !== undefined && data.episodes !== '' ? String(data.episodes) : '');
    const runtimeVal = safeFrontmatterField(data.length || (data.raw && data.raw.runtime ? `${data.raw.runtime} min` : ''));

    // Conditional YAML line cleanup:
    if (data.type === 'movie' || !episodesVal) {
      result = result.replace(/^episodes:\s*(?:<episodes>)?\r?\n/gm, '');
    }
    if (data.type === 'tv' && (episodesVal || /<episodes>/i.test(template))) {
      result = result.replace(/^length:\s*(?:<length>)?\r?\n/gm, '');
    } else if (data.type === 'movie' && !lengthVal) {
      result = result.replace(/^length:\s*(?:<length>)?\r?\n/gm, '');
    }
    if (data.type === 'tv' || !runtimeVal) {
      result = result.replace(/^runtime:\s*(?:<runtime>)?\r?\n/gm, '');
    }
    if (!seasonVal && !seasonNum) {
      result = result.replace(/^season:\s*(?:<season>|<season_name>|<seasonName>|<season_number>|<seasonNumber>)?\r?\n/gm, '');
    }

    result = safeReplaceAll(result, '<length>', lengthVal);
    result = safeReplaceAll(result, '<episodes>', episodesVal);
    result = safeReplaceAll(result, '<runtime>', runtimeVal);

    // 5. User Rating & Stars (<user_rating>, <user rating>, <stars>, <rating_num>)
    const userStars = data.userRating ? starString(data.userRating, ratingMax, ratingStyle) : '';
    const userNum = data.userRating !== null && data.userRating !== undefined ? String(data.userRating) : '';
    result = safeReplaceAll(result, '<user_rating>', userStars);
    result = safeReplaceAll(result, '<user rating>', userStars);
    result = safeReplaceAll(result, '<stars>', userStars);
    result = safeReplaceAll(result, '<rating_num>', userNum);
    result = safeReplaceAll(result, '<rating>', userStars || userNum);

    // Legacy "## user rating" support
    if (data.userRating) {
      result = result.replace(/##\s*user rating/g, `## ${userStars}`);
    } else {
      result = result.replace(/##\s*user rating\r?\n?/g, '');
    }

    // 6. User Notes (<user_notes>, <user notes>, <notes>)
    const notesContent = sanitizeField((data.notes || '').trim());
    result = safeReplaceAll(result, '<user_notes>', notesContent);
    result = safeReplaceAll(result, '<user notes>', notesContent);
    result = safeReplaceAll(result, '<notes>', notesContent);

    // Legacy Notes support: "**Notes**: user notes if any"
    if (notesContent) {
      result = result.replace(/\*\*Notes\*\*:\s*user notes if any/g, `**Notes**: ${notesContent}`);
    } else {
      result = result.replace(/\*\*Notes\*\*:\s*(?:user notes if any|<user_notes>|<user notes>|<notes>)?\r?\n?/g, '');
    }

    // If user rating heading line like "## " ended up empty, remove it cleanly
    result = result.replace(/^#+\s*\r?\n/gm, '');

    // 7. Tagline
    const cleanTagline = sanitizeField(data.tagline);
    if (cleanTagline) {
      result = safeReplaceAll(result, '<tagline>', cleanTagline);
    } else {
      result = result.replace(/###\s*<tagline>\r?\n?/g, '');
      result = safeReplaceAll(result, '<tagline>', '');
    }

    // 8. Media URLs & Overview
    result = safeReplaceAll(result, '<posterUrl>', data.posterUrl || '');
    result = safeReplaceAll(result, '<backdropUrl>', data.backdropUrl || '');
    result = safeReplaceAll(result, '<youtubeUrl>', data.youtubeUrl || '');
    result = safeReplaceAll(result, '<overview>', sanitizeField(data.overview || ''));
    result = safeReplaceAll(result, '<tmdbUrl>', data.tmdbUrl || '');

    // 9. Extra standard metadata tags
    result = safeReplaceAll(result, '<genres>', (data.genres || []).map(safeFrontmatterField).join(', '));
    result = safeReplaceAll(result, '<voteAverage>', data.voteAverage !== null ? String(data.voteAverage) : '');
    result = safeReplaceAll(result, '<vote_average>', data.voteAverage !== null ? String(data.voteAverage) : '');

    // 10. Dynamic TMDB raw fields
    if (data.raw && typeof data.raw === 'object') {
      for (const [k, v] of Object.entries(data.raw)) {
        if (v !== null && v !== undefined && typeof v !== 'object') {
          result = safeReplaceAll(result, `<${k}>`, sanitizeField(String(v)));
        }
      }
    }

    // Clean up excess blank lines (3+ into 2)
    result = result.replace(/\n{3,}/g, '\n\n');

    return result.trim() + '\n';
  }

  window.LocusTemplate = {
    STORAGE_TEMPLATE_KEY,
    DEFAULT_TEMPLATE,
    getActiveTemplate,
    setActiveTemplate,
    resetActiveTemplate,
    loadTemplateFromDisk,
    slugify,
    cleanSeason,
    formatSeason,
    buildSlug,
    starString,
    sanitizeField,
    safeFrontmatterField,
    safeReplaceAll,
    sanitizeSlug,
    assembleTemplate
  };
})();
