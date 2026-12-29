// Fictional sample titles for the static demo. Not TMDB records.
(function () {
  const samples = [
    {
      id: '900101',
      key: 'harbor-lights',
      type: 'movie',
      title: 'Harbor Lights',
      originalTitle: 'Harbor Lights',
      overview: 'A night-shift ferry dispatcher finds a sealed letter in the lost-and-found and spends one winter crossing trying to return it.',
      releaseDate: '2024-03-15',
      runtime: 108,
      tagline: 'Some crossings take a whole season.',
      genres: ['Drama'],
      voteAverage: 7.1,
      poster: 'assets/harbor-lights.svg',
      backdrop: 'assets/harbor-lights-wide.svg'
    },
    {
      id: '900102',
      key: 'the-quiet-orchard',
      type: 'movie',
      title: 'The Quiet Orchard',
      originalTitle: 'The Quiet Orchard',
      overview: 'Two estranged siblings inherit a hillside orchard and a handwritten ledger that does not match the trees still standing.',
      releaseDate: '2023-09-08',
      runtime: 96,
      tagline: 'Count the rows. Then count again.',
      genres: ['Drama', 'Mystery'],
      voteAverage: 6.8,
      poster: 'assets/the-quiet-orchard.svg',
      backdrop: 'assets/the-quiet-orchard-wide.svg'
    },
    {
      id: '900201',
      key: 'signal-hill',
      type: 'tv',
      title: 'Signal Hill',
      originalTitle: 'Signal Hill',
      overview: 'Radio operators on a coastal ridge keep a night log of ships, weather, and one frequency that should be silent.',
      releaseDate: '2022-01-20',
      tagline: 'Keep the channel open.',
      genres: ['Drama', 'Mystery'],
      voteAverage: 7.4,
      episodeCount: 6,
      poster: 'assets/signal-hill.svg',
      backdrop: 'assets/signal-hill-wide.svg',
      seasons: {
        '1': {
          name: 'Season 1',
          overview: 'The first winter on the ridge, when the night log starts recording a voice that never signs off.',
          airDate: '2022-01-20',
          episodeCount: 6,
          poster: 'assets/signal-hill.svg'
        }
      }
    },
    {
      id: '900202',
      key: 'paper-moons',
      type: 'tv',
      title: 'Paper Moons',
      originalTitle: 'Paper Moons',
      overview: 'A municipal archive clerk catalogs donated home movies and finds the same unlabeled reel in three different boxes.',
      releaseDate: '2021-11-04',
      tagline: 'Every reel has a second side.',
      genres: ['Drama'],
      voteAverage: 7.0,
      episodeCount: 8,
      poster: 'assets/paper-moons.svg',
      backdrop: 'assets/paper-moons-wide.svg',
      seasons: {
        '1': {
          name: 'Season 1',
          overview: 'The clerk starts a private index of reels that official records list as blank.',
          airDate: '2021-11-04',
          episodeCount: 8,
          poster: 'assets/paper-moons.svg'
        },
        '2': {
          name: 'Season 2',
          overview: 'The archive moves buildings, and the unlabeled reel turns up in the new basement before the boxes do.',
          airDate: '2022-11-03',
          episodeCount: 8,
          poster: 'assets/paper-moons-s2.svg'
        }
      }
    }
  ];

  function sampleUrl(sample, seasonNumber) {
    const slug = sample.key;
    if (sample.type === 'tv' && seasonNumber) {
      return `https://www.themoviedb.org/tv/${sample.id}-${slug}/season/${seasonNumber}`;
    }
    return `https://www.themoviedb.org/${sample.type}/${sample.id}-${slug}`;
  }

  function parseSampleUrl(url) {
    try {
      const u = new URL(String(url || '').trim());
      if (u.hostname !== 'themoviedb.org' && !u.hostname.endsWith('.themoviedb.org')) {
        return null;
      }
      const parts = u.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
      if (parts.length < 2) return null;
      const type = parts[0].toLowerCase();
      if (type !== 'movie' && type !== 'tv') return null;
      const id = parts[1].split('-')[0];
      if (!/^\d+$/.test(id)) return null;
      let seasonNumber = null;
      const seasonIndex = parts.indexOf('season');
      if (seasonIndex >= 0 && parts.length > seasonIndex + 1) {
        seasonNumber = parts[seasonIndex + 1];
      }
      return { type, id, seasonNumber };
    } catch (e) {
      return null;
    }
  }

  function findSample(rawUrl, seasonOverride) {
    const value = String(rawUrl || '').trim();
    if (!value) return null;

    const byKey = samples.find(s => value === `sample:${s.key}` || value === s.key);
    if (byKey) {
      return { sample: byKey, seasonNumber: seasonOverride || (byKey.type === 'tv' ? '1' : null) };
    }

    const parsed = parseSampleUrl(value);
    if (!parsed) return null;
    const sample = samples.find(s => s.id === parsed.id && s.type === parsed.type);
    if (!sample) return null;
    const seasonNumber = (seasonOverride || '').trim() || parsed.seasonNumber || (sample.type === 'tv' ? '1' : null);
    return { sample, seasonNumber };
  }

  function toMedia(sample, seasonNumber) {
    const seasonKey = seasonNumber ? (window.LocusTemplate.cleanSeason(seasonNumber) || String(seasonNumber)) : '';
    const season = sample.seasons && seasonKey ? sample.seasons[seasonKey] : null;
    const title = season ? `${sample.title} (${season.name})` : sample.title;
    const overview = season ? season.overview : sample.overview;
    const releaseDate = season ? season.airDate : sample.releaseDate;
    const posterUrl = season ? season.poster : sample.poster;
    const episodeCount = season ? season.episodeCount : (sample.type === 'tv' ? sample.episodeCount : null);

    return {
      type: sample.type,
      id: sample.id,
      title,
      originalTitle: sample.originalTitle,
      overview,
      releaseDate,
      posterUrl,
      backdropUrl: sample.backdrop,
      voteAverage: sample.voteAverage,
      genres: sample.genres.slice(),
      tagline: sample.tagline,
      youtubeUrl: '',
      tmdbUrl: 'Sample record, not a TMDB entry',
      seasonNumber: season ? seasonKey : null,
      seasonName: season ? season.name : null,
      movieLength: sample.type === 'movie' ? `${sample.runtime} min` : null,
      episodeCount,
      tmdbData: {
        id: Number(sample.id),
        title: sample.type === 'movie' ? sample.title : undefined,
        name: sample.type === 'tv' ? sample.title : undefined,
        original_title: sample.type === 'movie' ? sample.originalTitle : undefined,
        original_name: sample.type === 'tv' ? sample.originalTitle : undefined,
        overview: sample.overview,
        runtime: sample.runtime || undefined,
        status: 'Sample',
        demo: true
      }
    };
  }

  window.LocusDemoData = {
    samples,
    sampleUrl,
    parseSampleUrl,
    findSample,
    toMedia
  };
})();
