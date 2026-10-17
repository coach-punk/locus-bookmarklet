// Locus TMDB Reviewer — TMDB API Module
(function () {
  function parseTmdbUrl(url) {
    try {
      const u = new URL(url.trim());
      if (u.hostname !== 'themoviedb.org' && !u.hostname.endsWith('.themoviedb.org')) {
        return null;
      }
      const path = u.pathname.replace(/\/+$/, '');
      const parts = path.split('/').filter(Boolean);
      if (parts.length >= 2) {
        const type = parts[0].toLowerCase(); // movie or tv
        if (type !== 'movie' && type !== 'tv') return null;
        const idPart = parts[1];
        const id = idPart.split('-')[0];
        if (!/^\d+$/.test(id)) return null;
        let seasonNumber = null;
        const seasonIndex = parts.indexOf('season');
        if (seasonIndex >= 0 && parts.length > seasonIndex + 1) {
          const rawSeason = parts[seasonIndex + 1];
          if (/^\d+$/i.test(rawSeason) || /^s\d+$/i.test(rawSeason)) {
            seasonNumber = rawSeason;
          }
        }
        return { type, id, seasonNumber, rawSlug: idPart.includes('-') ? idPart.replace(/^\d+-/, '') : '' };
      }
    } catch (e) { }
    return null;
  }

  async function tmdbFetch(apikeyOrProxy, path) {
    if (!apikeyOrProxy) throw new Error('No API key or proxy configured. Click the settings gear in the top right to configure.');
    const trimmed = apikeyOrProxy.trim();
    if (trimmed.includes('://')) {
      let proxyUrl;
      try {
        proxyUrl = new URL(trimmed);
      } catch (e) {
        throw new Error('Invalid proxy URL format.');
      }
      if (proxyUrl.protocol !== 'http:' && proxyUrl.protocol !== 'https:') {
        throw new Error('Invalid proxy protocol. Must be HTTP or HTTPS.');
      }
      proxyUrl.searchParams.set('path', path);
      const res = await fetch(proxyUrl.toString());
      if (!res.ok) throw new Error('Proxy error: ' + res.status);
      return res.json();
    } else {
      if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
        throw new Error('Invalid TMDB API key format. Key should be alphanumeric.');
      }
      const url = 'https://api.themoviedb.org/3' + path + (path.includes('?') ? '&' : '?') + 'api_key=' + encodeURIComponent(trimmed) + '&language=en-US';
      const res = await fetch(url);
      if (!res.ok) {
        if (res.status === 401) throw new Error('Invalid TMDB API Key. Please check your key in settings.');
        throw new Error('TMDB API error ' + res.status);
      }
      return res.json();
    }
  }

  async function fetchTmdbMedia(rawUrl, apiKey, seasonOverride = '') {
    const parsed = parseTmdbUrl(rawUrl);
    if (!parsed) {
      throw new Error('Invalid TMDB URL format. Example: https://www.themoviedb.org/movie/271110-captain-america-civil-war');
    }

    const { type, id } = parsed;
    const seasonNumber = (seasonOverride || '').trim() || parsed.seasonNumber || null;

    let tmdbData, title, originalTitle, overview, releaseDate, posterPath, backdropPath, voteAverage, genres, tagline;
    let seasonName = null;
    let youtubeUrl = '';
    let movieLength = null;
    let episodeCount = null;

    if (type === 'movie') {
      tmdbData = await tmdbFetch(apiKey, `/movie/${id}?append_to_response=videos`);
      title = tmdbData.title || tmdbData.original_title || '';
      originalTitle = tmdbData.original_title || title;
      overview = tmdbData.overview || '';
      releaseDate = tmdbData.release_date || '';
      posterPath = tmdbData.poster_path;
      backdropPath = tmdbData.backdrop_path;
      voteAverage = tmdbData.vote_average ?? null;
      genres = (tmdbData.genres || []).map(g => g.name);
      tagline = tmdbData.tagline || '';

      if (tmdbData.runtime) {
        movieLength = `${tmdbData.runtime} min`;
      }

      const videos = (tmdbData.videos && tmdbData.videos.results) || [];
      const trailer = videos.find(v => v.site === 'YouTube' && v.type === 'Trailer') ||
        videos.find(v => v.site === 'YouTube');
      if (trailer && trailer.key) {
        youtubeUrl = `https://www.youtube.com/watch?v=${trailer.key}`;
      }
    } else if (type === 'tv') {
      tmdbData = await tmdbFetch(apiKey, `/tv/${id}?append_to_response=videos`);
      title = tmdbData.name || tmdbData.original_name || '';
      originalTitle = tmdbData.original_name || title;
      overview = tmdbData.overview || '';
      releaseDate = tmdbData.first_air_date || '';
      posterPath = tmdbData.poster_path;
      backdropPath = tmdbData.backdrop_path;
      voteAverage = tmdbData.vote_average ?? null;
      genres = (tmdbData.genres || []).map(g => g.name);
      tagline = tmdbData.tagline || '';

      const videos = (tmdbData.videos && tmdbData.videos.results) || [];
      const trailer = videos.find(v => v.site === 'YouTube' && v.type === 'Trailer') ||
        videos.find(v => v.site === 'YouTube');
      if (trailer && trailer.key) {
        youtubeUrl = `https://www.youtube.com/watch?v=${trailer.key}`;
      }

      if (seasonNumber) {
        const seasonPart = window.LocusTemplate.cleanSeason(seasonNumber);
        const formattedSeason = window.LocusTemplate.formatSeason(seasonNumber);
        try {
          const sData = await tmdbFetch(apiKey, `/tv/${id}/season/${seasonPart}`);
          if (sData) {
            if (sData.overview) overview = sData.overview;
            if (sData.poster_path) posterPath = sData.poster_path;
            if (sData.name) {
              seasonName = sData.name;
              title += ` (${sData.name})`;
            } else {
              seasonName = formattedSeason;
              title += ` (${seasonName})`;
            }
            if (sData.air_date) releaseDate = sData.air_date;
            if (Array.isArray(sData.episodes)) {
              episodeCount = sData.episodes.length;
            }
          }
        } catch (e) {
          seasonName = formattedSeason;
          title += ` (${seasonName})`;
        }
      } else if (tmdbData.number_of_episodes) {
        episodeCount = tmdbData.number_of_episodes;
      }
    } else {
      throw new Error('Unsupported TMDB media type: ' + type);
    }

    const tmdbUrl = `https://www.themoviedb.org/${type}/${id}`;
    const posterUrl = posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : '';
    const backdropUrl = backdropPath ? `https://image.tmdb.org/t/p/w1280${backdropPath}` : '';

    return {
      type,
      id,
      title,
      originalTitle,
      overview,
      releaseDate,
      posterUrl,
      backdropUrl,
      voteAverage,
      genres,
      tagline,
      youtubeUrl,
      tmdbUrl,
      seasonNumber,
      seasonName,
      movieLength,
      episodeCount,
      tmdbData
    };
  }

  window.LocusApi = {
    parseTmdbUrl,
    tmdbFetch,
    fetchTmdbMedia
  };
})();
