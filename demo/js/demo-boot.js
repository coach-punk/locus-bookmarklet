// Demo boot: keep the live app logic, but serve bundled sample titles only.
(function () {
  const DEMO_KEY = 'demo';
  localStorage.setItem('tmdb_api_key', DEMO_KEY);

  const originalParse = window.LocusApi.parseTmdbUrl.bind(window.LocusApi);

  window.LocusApi.parseTmdbUrl = function (url) {
    const found = window.LocusDemoData.findSample(url, '');
    if (found) {
      return {
        type: found.sample.type,
        id: found.sample.id,
        seasonNumber: found.seasonNumber,
        rawSlug: found.sample.key
      };
    }
    return originalParse(url);
  };

  window.LocusApi.tmdbFetch = async function () {
    throw new Error('This demo does not call TMDB. Pick a sample title instead.');
  };

  window.LocusApi.fetchTmdbMedia = async function (rawUrl, apiKey, seasonOverride) {
    const found = window.LocusDemoData.findSample(rawUrl, seasonOverride || '');
    if (!found) {
      throw new Error('This demo only loads the sample titles in the list. The full app uses TMDB.');
    }
    const seasonKey = found.seasonNumber ? window.LocusTemplate.cleanSeason(found.seasonNumber) : '';
    if (found.sample.type === 'tv' && seasonKey && found.sample.seasons && !found.sample.seasons[seasonKey]) {
      throw new Error('That sample season is not in this demo.');
    }
    return window.LocusDemoData.toMedia(found.sample, found.seasonNumber);
  };
})();
