import type {
  CustomList,
  LibraryEntry,
  Movie,
  Review,
} from '../types/movie';

type MovieSeed = Omit<Movie, 'streaming' | 'votes'> & { votes?: number };

function movie(seed: MovieSeed): Movie {
  return {
    ...seed,
    votes: seed.votes ?? 0,
    streaming: seed.tmdbId
      ? [{ platform: 'TMDB', url: `https://www.themoviedb.org/movie/${seed.tmdbId}` }]
      : [],
  };
}

export const CATALOG: Movie[] = [
  movie({ id: 'dune-part-two', tmdbId: 693134, posterImage: 'https://image.tmdb.org/t/p/w500/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/24Ov8wnusgnzXwjV1eDm0Lzo5da.jpg', title: 'Dune: Part Two', originalTitle: 'Dune: Part Two', year: 2024, releaseDate: '2024-03-01', status: 'Released', runtimeMin: 166, score: 8.2, votes: 5200, rank: 12, certification: 'PG-13', production: 'Legendary Entertainment', director: 'Denis Villeneuve', source: 'Editorial Pick', genres: ['Sci-Fi', 'Adventure', 'Action'], themes: ['Desert Politics', 'Heroism', 'Rebellion'], moods: ['kinetic_action', 'philosophical_scifi'], axes: { pacing: 0.78, tone: 0.55, scale: 0.95, style: 0.7 }, overview: 'Paul Atreides unites with the Fremen and wages war against House Harkonnen, torn between love and the fate of the known universe.', editorialNote: 'A thunderous large-format odyssey about power, prophecy and revenge.' }),
  movie({ id: 'oppenheimer', tmdbId: 872585, posterImage: 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/neeNHeXjMF5fXoCJRsOmkNGC7q.jpg', title: 'Oppenheimer', originalTitle: 'Oppenheimer', year: 2023, releaseDate: '2023-07-21', status: 'Released', runtimeMin: 180, score: 8.1, votes: 9800, rank: 34, certification: 'R', production: 'Syncopy', director: 'Christopher Nolan', source: 'Editorial Pick', genres: ['Drama', 'Thriller', 'History'], themes: ['Ambition', 'Science', 'War'], moods: ['thriller', 'philosophical_scifi'], axes: { pacing: 0.62, tone: 0.72, scale: 0.72, style: 0.42 }, overview: 'The story of J. Robert Oppenheimer and the creation of the atomic bomb — brilliance, recklessness and a moral reckoning.', editorialNote: 'A combustible character study built on dialogue, dread and double meanings.' }),
  movie({ id: 'the-batman', tmdbId: 414906, posterImage: 'https://image.tmdb.org/t/p/w500/74xTEgt7R36Fpooo50r9T25onhq.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/rvtdN5XkWAfGX6xDuPL6yYS2seK.jpg', title: 'The Batman', originalTitle: 'The Batman', year: 2022, releaseDate: '2022-03-04', status: 'Released', runtimeMin: 176, score: 7.7, votes: 11200, rank: 88, certification: 'PG-13', production: 'DC Films', director: 'Matt Reeves', source: 'Editorial Pick', genres: ['Crime', 'Action', 'Mystery'], themes: ['Corruption', 'Detective Work', 'Vengeance'], moods: ['thriller', 'melancholic'], axes: { pacing: 0.55, tone: 0.82, scale: 0.55, style: 0.5 }, overview: 'In his second year of fighting crime, Batman pursues the Riddler, a sadistic killer targeting Gotham\'s elite.', editorialNote: 'A rain-soaked noir procedural where every shadow hides a clue.' }),
  movie({ id: 'across-the-spider-verse', tmdbId: 569094, posterImage: 'https://image.tmdb.org/t/p/w500/b0h6oQPbfGIE4xohgl0Y4mAoYVk.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/kVd3a9YeLGkoeR50jGEXM6EqseS.jpg', title: 'Spider-Man: Across the Spider-Verse', originalTitle: 'Spider-Man: Across the Spider-Verse', year: 2023, releaseDate: '2023-06-02', status: 'Released', runtimeMin: 140, score: 8.6, votes: 6400, rank: 41, certification: 'PG', production: 'Columbia Pictures', director: 'Joaquim Dos Santos', source: 'Editorial Pick', genres: ['Animation', 'Action', 'Adventure'], themes: ['Identity', 'Family', 'Multiverse'], moods: ['kinetic_action', 'cozy_fantasy'], axes: { pacing: 0.92, tone: 0.45, scale: 0.78, style: 0.95 }, overview: 'Miles Morales catapults across the Multiverse, where he encounters a team of Spider-People charged with protecting its very existence.', editorialNote: 'Every frame is a poster — animation pushed to its most expressive extreme.' }),
  movie({ id: 'poor-things', tmdbId: 792307, posterImage: 'https://image.tmdb.org/t/p/w500/kCGlIMHnOm8JPXq3rXM6c5wMxcT.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/zh6IdheEYinU4TPtorWsjx6qPQE.jpg', title: 'Poor Things', originalTitle: 'Poor Things', year: 2023, releaseDate: '2023-12-08', status: 'Released', runtimeMin: 141, score: 7.8, votes: 4100, certification: 'R', production: 'Element Pictures', director: 'Yorgos Lanthimos', source: 'Editorial Pick', genres: ['Comedy', 'Romance', 'Sci-Fi'], themes: ['Self-Discovery', 'Freedom', 'Coming of Age'], moods: ['warm_slice', 'philosophical_scifi'], axes: { pacing: 0.48, tone: 0.35, scale: 0.45, style: 0.88 }, overview: 'Brought back to life by an unorthodox scientist, a young woman runs off on a whirlwind adventure of self-discovery.', editorialNote: 'A candy-coloured fable about hunger for experience in all its forms.' }),
  movie({ id: 'past-lives', tmdbId: 666277, posterImage: 'https://image.tmdb.org/t/p/w500/k3waqVXSnvCZWfJYNtdamTgTtTA.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/7HR38hMBl23lf38MAN63y4pKsHz.jpg', title: 'Past Lives', originalTitle: 'Past Lives', year: 2023, releaseDate: '2023-06-23', status: 'Released', runtimeMin: 106, score: 7.8, votes: 3900, certification: 'PG-13', production: 'StudioCanal', director: 'Celine Song', source: 'Editorial Pick', genres: ['Drama', 'Romance'], themes: ['Fate', 'Migration', 'First Love'], moods: ['melancholic', 'warm_slice'], axes: { pacing: 0.28, tone: 0.68, scale: 0.25, style: 0.3 }, overview: 'Childhood sweethearts reunite in New York decades after one emigrates from South Korea, confronting questions of destiny and choice.', editorialNote: 'Quiet, devastating and beautifully underplayed — a debut that lingers for weeks.' }),
  movie({ id: 'the-holdovers', tmdbId: 840430, posterImage: 'https://image.tmdb.org/t/p/w500/VHSzNBTwxV8vh7wylo7O9CLdac.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/57fhbxl9is7W7ur5v6UuvlNsoSg.jpg', title: 'The Holdovers', originalTitle: 'The Holdovers', year: 2023, releaseDate: '2023-11-10', status: 'Released', runtimeMin: 133, score: 7.7, votes: 3600, certification: 'R', production: 'Miramar', director: 'Alexander Payne', source: 'Editorial Pick', genres: ['Comedy', 'Drama'], themes: ['Found Family', 'Grief', 'Christmas'], moods: ['warm_slice'], axes: { pacing: 0.42, tone: 0.48, scale: 0.32, style: 0.35 }, overview: 'A cranky teacher, a grieving cook and a stranded student form an unlikely family over a snowy Christmas break.', editorialNote: 'A warm, funny throwback that earns every tear.' }),
  movie({ id: 'godzilla-minus-one', tmdbId: 940721, posterImage: 'https://image.tmdb.org/t/p/w500/2E2WTX0TJEflAged6kzErwqX1kt.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/vlmiJOeDMbiyaJCAjFPtlkDcOEv.jpg', title: 'Godzilla Minus One', originalTitle: 'Gojira -1.0', year: 2023, releaseDate: '2023-11-03', status: 'Released', runtimeMin: 124, score: 7.7, votes: 3300, certification: 'PG-13', production: 'Toho', director: 'Takashi Yamazaki', source: 'Editorial Pick', genres: ['Sci-Fi', 'Drama', 'Action'], themes: ['Survivor Guilt', 'Post-War Japan', 'Redemption'], moods: ['thriller', 'melancholic'], axes: { pacing: 0.72, tone: 0.78, scale: 0.66, style: 0.55 }, overview: 'In postwar Japan, a new terror rises as Godzilla emerges, forcing a disgraced pilot to confront his survivor\'s guilt.', editorialNote: 'The rare monster movie that is really about people — and it devastates.' }),
  movie({ id: 'john-wick-4', tmdbId: 603692, posterImage: 'https://image.tmdb.org/t/p/w500/vZloFAK7NmvMGKE7VkF5UHaz0I.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/7I6VUdPj6tQECNHdviJkUHD2u89.jpg', title: 'John Wick: Chapter 4', originalTitle: 'John Wick: Chapter 4', year: 2023, releaseDate: '2023-03-24', status: 'Released', runtimeMin: 169, score: 7.8, votes: 7100, certification: 'R', production: 'Thunder Road', director: 'Chad Stahelski', source: 'Editorial Pick', genres: ['Action', 'Thriller', 'Crime'], themes: ['Freedom', 'Debt', 'Honor'], moods: ['kinetic_action'], axes: { pacing: 0.95, tone: 0.62, scale: 0.62, style: 0.48 }, overview: 'John Wick uncovers a path to defeating the High Table, but must face a new enemy with powerful alliances across the globe.', editorialNote: 'Action filmmaking at its most operatic — set pieces stacked like symphonies.' }),
  movie({ id: 'everything-everywhere', tmdbId: 545611, posterImage: 'https://image.tmdb.org/t/p/w500/u68AjlvlutfEIcpmbYpKcdi09ut.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/fIwiFha3WPu5nHkBeMQ4GzEk0Hv.jpg', title: 'Everything Everywhere All at Once', originalTitle: 'Everything Everywhere All at Once', year: 2022, releaseDate: '2022-03-25', status: 'Released', runtimeMin: 139, score: 7.8, votes: 5900, certification: 'R', production: 'AGBO', director: 'Daniel Kwan', source: 'Editorial Pick', genres: ['Sci-Fi', 'Comedy', 'Action'], themes: ['Family', 'Existentialism', 'Kindness'], moods: ['philosophical_scifi', 'warm_slice', 'kinetic_action'], axes: { pacing: 0.82, tone: 0.55, scale: 0.7, style: 0.92 }, overview: 'An aging Chinese immigrant is swept up in an insane adventure where she alone can save existence by exploring other universes.', editorialNote: 'Maximalist chaos with a beating heart — absurd and genuinely moving.' }),
  movie({ id: 'top-gun-maverick', tmdbId: 361743, posterImage: 'https://image.tmdb.org/t/p/w500/n0YuM4f5lvGAP6MAW2kBIzugXnc.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/AaV1YIdWKnjAIAOe8UUKBFm327v.jpg', title: 'Top Gun: Maverick', originalTitle: 'Top Gun: Maverick', year: 2022, releaseDate: '2022-05-27', status: 'Released', runtimeMin: 130, score: 8.2, votes: 8900, rank: 63, certification: 'PG-13', production: 'Paramount Pictures', director: 'Joseph Kosinski', source: 'Editorial Pick', genres: ['Action', 'Drama'], themes: ['Mentorship', 'Legacy', 'Courage'], moods: ['kinetic_action'], axes: { pacing: 0.85, tone: 0.52, scale: 0.68, style: 0.45 }, overview: 'After thirty years, Maverick must confront the ghosts of his past when he trains a new squad of graduates for an impossible mission.', editorialNote: 'Old-school spectacle done with total sincerity and engineering bravado.' }),
  movie({ id: 'parasite', tmdbId: 496243, posterImage: 'https://image.tmdb.org/t/p/w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/hiKmpZMGZsrkA3cdce8a7Dpos1j.jpg', title: 'Parasite', originalTitle: 'Gisaengchung', year: 2019, releaseDate: '2019-05-30', status: 'Released', runtimeMin: 132, score: 8.5, votes: 17400, rank: 28, certification: 'R', production: 'Barunson E&A', director: 'Bong Joon Ho', source: 'Editorial Pick', genres: ['Thriller', 'Drama', 'Comedy'], themes: ['Class', 'Deception', 'Family'], moods: ['thriller'], axes: { pacing: 0.68, tone: 0.62, scale: 0.5, style: 0.42 }, overview: 'Greed and class discrimination threaten the newly formed symbiotic relationship between the wealthy Park family and the destitute Kim clan.', editorialNote: 'A genre-defying machine that keeps changing shape under your feet.' }),
  movie({ id: 'whiplash', tmdbId: 244786, posterImage: 'https://image.tmdb.org/t/p/w500/7fn624j5lj3xTme2SgiLCeuedmO.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/fRGxZuo7jJUWQsVg9PREb98Aclp.jpg', title: 'Whiplash', originalTitle: 'Whiplash', year: 2014, releaseDate: '2014-10-10', status: 'Released', runtimeMin: 106, score: 8.4, votes: 14300, rank: 52, certification: 'R', production: 'Blumhouse', director: 'Damien Chazelle', source: 'Editorial Pick', genres: ['Drama', 'Music'], themes: ['Obsession', 'Mentorship', 'Perfectionism'], moods: ['thriller'], axes: { pacing: 0.78, tone: 0.74, scale: 0.34, style: 0.3 }, overview: 'A promising young drummer enrolls at a cut-throat music conservatory where his mentor will stop at nothing to realize a student\'s potential.', editorialNote: 'Edited like a drum solo — tension you can feel in your shoulders.' }),
  movie({ id: 'la-la-land', tmdbId: 313369, posterImage: 'https://image.tmdb.org/t/p/w500/uDO8zWDhfWwoFdKS4fzkUJt0Rf0.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/nlPCdZlHtRNcF6C9hzUH4ebmV1w.jpg', title: 'La La Land', originalTitle: 'La La Land', year: 2016, releaseDate: '2016-12-09', status: 'Released', runtimeMin: 128, score: 7.9, votes: 16200, certification: 'PG-13', production: 'Summit Entertainment', director: 'Damien Chazelle', source: 'Editorial Pick', genres: ['Romance', 'Drama', 'Music'], themes: ['Ambition', 'Love', 'Dreams'], moods: ['melancholic', 'cozy_fantasy'], axes: { pacing: 0.52, tone: 0.66, scale: 0.58, style: 0.68 }, overview: 'An aspiring actress and a dedicated jazz musician struggle to make ends meet in Los Angeles while pursuing their dreams.', editorialNote: 'A bittersweet love letter to anyone who chased a dream and paid for it.' }),
  movie({ id: 'interstellar', tmdbId: 157336, posterImage: 'https://image.tmdb.org/t/p/w500/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/8sNiAPPYU14PUepFNeSNGUTiHW.jpg', title: 'Interstellar', originalTitle: 'Interstellar', year: 2014, releaseDate: '2014-11-07', status: 'Released', runtimeMin: 169, score: 8.4, votes: 36100, rank: 19, certification: 'PG-13', production: 'Paramount Pictures', director: 'Christopher Nolan', source: 'Editorial Pick', genres: ['Sci-Fi', 'Adventure', 'Drama'], themes: ['Time', 'Sacrifice', 'Survival'], moods: ['philosophical_scifi', 'melancholic'], axes: { pacing: 0.58, tone: 0.72, scale: 0.9, style: 0.62 }, overview: 'With Earth becoming uninhabitable, a team of explorers travels through a wormhole in search of a new home for humanity.', editorialNote: 'A father love story stretched across the fabric of spacetime.' }),
  movie({ id: 'mad-max-fury-road', tmdbId: 76341, posterImage: 'https://image.tmdb.org/t/p/w500/ulcAi4dKpAjHwYGS08vNyx9H6I9.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/uT895WNwm0aIJRtGizcQhrejWUo.jpg', title: 'Mad Max: Fury Road', originalTitle: 'Mad Max: Fury Road', year: 2015, releaseDate: '2015-05-15', status: 'Released', runtimeMin: 120, score: 7.6, votes: 22000, certification: 'R', production: 'Warner Bros. Pictures', director: 'George Miller', source: 'Editorial Pick', genres: ['Action', 'Sci-Fi', 'Adventure'], themes: ['Rebellion', 'Freedom', 'Survival'], moods: ['kinetic_action'], axes: { pacing: 0.97, tone: 0.5, scale: 0.78, style: 0.52 }, overview: 'In a post-apocalyptic wasteland, Max joins the fearless Furiosa as she flees a tyrant who controls the land\'s water.', editorialNote: 'Two hours of thunder that never let up — action cinema at its peak.' }),
  movie({ id: 'the-dark-knight', tmdbId: 155, posterImage: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/cfT29Im5VDvjE0RpyKOSdCKZal7.jpg', title: 'The Dark Knight', originalTitle: 'The Dark Knight', year: 2008, releaseDate: '2008-07-18', status: 'Released', runtimeMin: 152, score: 8.5, votes: 32700, rank: 14, certification: 'PG-13', production: 'Warner Bros. Pictures', director: 'Christopher Nolan', source: 'Editorial Pick', genres: ['Action', 'Crime', 'Drama'], themes: ['Chaos', 'Morality', 'Sacrifice'], moods: ['thriller'], axes: { pacing: 0.72, tone: 0.7, scale: 0.62, style: 0.48 }, overview: 'Batman raises the stakes in his war on crime, but the Joker plunges Gotham into anarchy and forces him ever closer to crossing the line.', editorialNote: 'The superhero film that stopped being "just" a superhero film.' }),
  movie({ id: 'inception', tmdbId: 27205, posterImage: 'https://image.tmdb.org/t/p/w500/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg', title: 'Inception', originalTitle: 'Inception', year: 2010, releaseDate: '2010-07-16', status: 'Released', runtimeMin: 148, score: 8.4, votes: 37100, rank: 24, certification: 'PG-13', production: 'Warner Bros. Pictures', director: 'Christopher Nolan', source: 'Editorial Pick', genres: ['Sci-Fi', 'Action', 'Thriller'], themes: ['Dreams', 'Guilt', 'Memory'], moods: ['philosophical_scifi', 'thriller'], axes: { pacing: 0.74, tone: 0.62, scale: 0.76, style: 0.58 }, overview: 'A thief who steals corporate secrets through dream-sharing technology is given the inverse task of planting an idea in a target\'s mind.', editorialNote: 'A heist inside a dream inside a memory — blockbuster machinery with a beating heart.' }),
  movie({ id: 'pulp-fiction', tmdbId: 680, posterImage: 'https://image.tmdb.org/t/p/w500/vQWk5YBFWF4bZaofAbv0tShwBvQ.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/suaEOtk1N1sgg2MTM7oZd2cfVp3.jpg', title: 'Pulp Fiction', originalTitle: 'Pulp Fiction', year: 1994, releaseDate: '1994-10-14', status: 'Released', runtimeMin: 154, score: 8.5, votes: 27400, rank: 31, certification: 'R', production: 'Miramax', director: 'Quentin Tarantino', source: 'Editorial Pick', genres: ['Crime', 'Thriller'], themes: ['Violence', 'Fate', 'Los Angeles'], moods: ['thriller'], axes: { pacing: 0.66, tone: 0.48, scale: 0.52, style: 0.4 }, overview: 'The lives of two mob hitmen, a boxer, a gangster\'s wife and a pair of diner bandits intertwine in four tales of violence and redemption.', editorialNote: 'Dialogue, structure and soundtracking — the blueprint for modern indie cinema.' }),
  movie({ id: 'forrest-gump', tmdbId: 13, posterImage: 'https://image.tmdb.org/t/p/w500/Cw4hIUIAmSYfK9QfaUW5igp9La.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/66Kn4XWhkuPkJxOJyPEx4U2CUfN.jpg', title: 'Forrest Gump', originalTitle: 'Forrest Gump', year: 1994, releaseDate: '1994-07-06', status: 'Released', runtimeMin: 142, score: 8.5, votes: 27100, rank: 37, certification: 'PG-13', production: 'Paramount Pictures', director: 'Robert Zemeckis', source: 'Editorial Pick', genres: ['Drama', 'Romance'], themes: ['Kindness', 'History', 'Love'], moods: ['warm_slice', 'melancholic'], axes: { pacing: 0.45, tone: 0.55, scale: 0.52, style: 0.35 }, overview: 'The presidencies of Kennedy and Johnson, Vietnam and Watergate unfold through the eyes of an Alabama man with an extraordinary life.', editorialNote: 'A feather-in-the-wind epic about decency in a cynical century.' }),
  movie({ id: '1917', tmdbId: 530915, posterImage: 'https://image.tmdb.org/t/p/w500/iZf0KyrE25z1sage4SYFLCCrMi9.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/2lBOQK06tltt8SQaswgb8d657Mv.jpg', title: '1917', originalTitle: '1917', year: 2019, releaseDate: '2019-12-25', status: 'Released', runtimeMin: 119, score: 8.0, votes: 9400, certification: 'R', production: 'Amblin Entertainment', director: 'Sam Mendes', source: 'Editorial Pick', genres: ['War', 'Drama', 'History'], themes: ['Duty', 'Brotherhood', 'Survival'], moods: ['thriller', 'melancholic'], axes: { pacing: 0.8, tone: 0.82, scale: 0.48, style: 0.38 }, overview: 'Two British soldiers race against time to deliver a message that will stop 1,600 men from walking into a deadly trap.', editorialNote: 'One unbroken take through hell — filmmaking as endurance test.' }),
  movie({ id: 'knives-out', tmdbId: 546554, posterImage: 'https://image.tmdb.org/t/p/w500/pThyQovXQrw2m0s9x82twj48Jq4.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/4HWAQu28e2yaWrtupFPGFkdNU7V.jpg', title: 'Knives Out', originalTitle: 'Knives Out', year: 2019, releaseDate: '2019-11-27', status: 'Released', runtimeMin: 130, score: 7.8, votes: 17800, certification: 'PG-13', production: 'MRC', director: 'Rian Johnson', source: 'Editorial Pick', genres: ['Comedy', 'Crime', 'Mystery'], themes: ['Inheritance', 'Deception', 'Justice'], moods: ['warm_slice', 'thriller'], axes: { pacing: 0.68, tone: 0.38, scale: 0.4, style: 0.45 }, overview: 'A detective investigates the death of the patriarch of an eccentric, combative family in this modern whodunit.', editorialNote: 'A glass pane of a mystery — every reflection reveals a new angle.' }),
  movie({ id: 'soul', tmdbId: 508442, posterImage: 'https://image.tmdb.org/t/p/w500/hm58Jw4Lw8OIeECIq5qyPYhAeRJ.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/rQaHA74pevnGsxcKGaoZVGWe9TC.jpg', title: 'Soul', originalTitle: 'Soul', year: 2020, releaseDate: '2020-12-25', status: 'Released', runtimeMin: 100, score: 8.0, votes: 12900, certification: 'PG', production: 'Pixar', director: 'Pete Docter', source: 'Editorial Pick', genres: ['Animation', 'Family', 'Comedy'], themes: ['Purpose', 'Jazz', 'Life'], moods: ['warm_slice', 'philosophical_scifi'], axes: { pacing: 0.55, tone: 0.5, scale: 0.42, style: 0.72 }, overview: 'A middle-school band teacher who has spent years dreaming of performing on stage gets one chance at a very unlikely gig.', editorialNote: 'A joyful meditation on the spark that makes life worth living.' }),
  movie({ id: 'coco', tmdbId: 354912, posterImage: 'https://image.tmdb.org/t/p/w500/6Ryitt95xrO8KXuqRGm1fUuNwqF.jpg', backdropImage: 'https://image.tmdb.org/t/p/w1280/g7CHF8gTLGooTbP4GznIGwaqAGL.jpg', title: 'Coco', originalTitle: 'Coco', year: 2017, releaseDate: '2017-11-22', status: 'Released', runtimeMin: 105, score: 8.2, votes: 18400, certification: 'PG', production: 'Pixar', director: 'Lee Unkrich', source: 'Editorial Pick', genres: ['Animation', 'Family', 'Fantasy'], themes: ['Family', 'Memory', 'Music'], moods: ['warm_slice', 'cozy_fantasy'], axes: { pacing: 0.5, tone: 0.58, scale: 0.62, style: 0.75 }, overview: 'Aspiring musician Miguel journeys to the Land of the Dead to find his idol and unlock his family\'s real history.', editorialNote: 'A riot of colour about remembering the people who made us.' }),
];

export const ALL_GENRES: string[] = Array.from(
  new Set(CATALOG.flatMap((m) => m.genres)),
).sort((a, b) => a.localeCompare(b));

export const ALL_PRODUCTION_COMPANIES: string[] = Array.from(
  new Set(CATALOG.map((m) => m.production)),
).sort((a, b) => a.localeCompare(b));

export const SEEDED_LIBRARY: Record<string, LibraryEntry> = {
  interstellar: {
    movieId: 'interstellar',
    status: 'watched',
    rating: 10,
    favorite: true,
    notes: 'The docking scene still wrecks me.',
    updatedAt: '2026-12-01T20:00:00.000Z',
  },
  parasite: {
    movieId: 'parasite',
    status: 'watched',
    rating: 9,
    favorite: true,
    notes: 'Every rewatch reveals a new layer.',
    updatedAt: '2026-12-05T21:30:00.000Z',
  },
  whiplash: {
    movieId: 'whiplash',
    status: 'watched',
    rating: 9,
    favorite: false,
    notes: 'That final solo is unbearable tension.',
    updatedAt: '2026-12-08T22:00:00.000Z',
  },
  'dune-part-two': {
    movieId: 'dune-part-two',
    status: 'watching',
    rating: 8,
    favorite: false,
    notes: 'Saving the last act for a big screen.',
    updatedAt: '2026-12-20T19:45:00.000Z',
  },
  'past-lives': {
    movieId: 'past-lives',
    status: 'watchlist',
    rating: null,
    favorite: false,
    notes: '',
    updatedAt: '2026-12-21T18:15:00.000Z',
  },
};

export const SEEDED_LISTS: CustomList[] = [
  {
    id: 'list_weekend_epics',
    name: 'Weekend Epics',
    description: 'Big-screen journeys for a free Saturday.',
    movieIds: ['dune-part-two', 'mad-max-fury-road', 'interstellar'],
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
  },
  {
    id: 'list_late_night_thrillers',
    name: 'Late Night Thrillers',
    description: 'Tight, tense and impossible to pause.',
    movieIds: ['parasite', 'whiplash', 'the-dark-knight'],
    createdAt: '2026-11-02T10:00:00.000Z',
    updatedAt: '2026-11-02T10:00:00.000Z',
  },
];

export const SEEDED_REVIEWS: Review[] = [
  {
    id: 'rev-1',
    movieId: 'dune-part-two',
    authorName: 'Kaze Editorial Desk',
    rating: 9,
    body: 'A monumental piece of blockbuster filmmaking — the sandworm ride alone justifies the biggest screen you can find. Villeneuve turns Herbert\'s dense politics into pure sensory cinema.',
    containsSpoilers: false,
    helpfulCount: 1284,
    createdAt: '2026-11-20T18:00:00.000Z',
  },
  {
    id: 'rev-2',
    movieId: 'past-lives',
    authorName: 'Kaze Editorial Desk',
    rating: 9,
    body: 'Celine Song finds entire universes in glances held a beat too long. It is the rare romance about timing rather than grand gestures, and it aches in the most beautiful way.',
    containsSpoilers: false,
    helpfulCount: 942,
    createdAt: '2026-11-21T18:00:00.000Z',
  },
  {
    id: 'rev-3',
    movieId: 'parasite',
    authorName: 'Kaze Editorial Desk',
    rating: 10,
    body: 'Bong Joon Ho engineers a trapdoor of a film: every genre turn lands perfectly, and every laugh curdles into dread. A modern classic that keeps getting sharper with age.',
    containsSpoilers: false,
    helpfulCount: 2103,
    createdAt: '2026-11-22T18:00:00.000Z',
  },
  {
    id: 'rev-4',
    movieId: 'whiplash',
    authorName: 'Kaze Editorial Desk',
    rating: 9,
    body: 'Edited like a drum solo and acted like a duel. Fletcher\'s cruelty and Neiman\'s desperation build to a finale that plays like a horror film about ambition.',
    containsSpoilers: false,
    helpfulCount: 876,
    createdAt: '2026-11-23T18:00:00.000Z',
  },
  {
    id: 'rev-5',
    movieId: 'the-holdovers',
    authorName: 'Kaze Editorial Desk',
    rating: 8,
    body: 'Alexander Payne shoots 2023 like it is 1973, and the film glows with it. A comedy about grief and found family that never once reaches for easy sentiment.',
    containsSpoilers: false,
    helpfulCount: 654,
    createdAt: '2026-11-24T18:00:00.000Z',
  },
];
