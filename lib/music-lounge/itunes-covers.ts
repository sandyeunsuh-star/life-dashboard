export type ItunesAlbumCover = {
  artworkUrl100: string;
  collectionName: string;
  artistName: string;
  releaseDate?: string;
  primaryGenreName?: string;
};

export function highResolutionArtwork(url: string) {
  return url.replace(/\d+x\d+bb/, "600x600bb");
}

export async function searchItunesAlbumCovers(
  artist: string,
  title: string,
  limit = 8,
): Promise<ItunesAlbumCover[]> {
  const term = encodeURIComponent(`${artist.trim()} ${title.trim()}`);
  const response = await fetch(
    `https://itunes.apple.com/search?term=${term}&entity=album&limit=${limit}`,
  );
  if (!response.ok) {
    throw new Error(`Album cover search failed (${response.status}).`);
  }
  const payload = (await response.json()) as {
    results?: Array<{
      artworkUrl100?: string;
      collectionName?: string;
      artistName?: string;
      releaseDate?: string;
      primaryGenreName?: string;
    }>;
  };
  return (payload.results ?? []).flatMap((result) =>
    result.artworkUrl100 && result.collectionName && result.artistName
      ? [{
          artworkUrl100: highResolutionArtwork(result.artworkUrl100),
          collectionName: result.collectionName,
          artistName: result.artistName,
          releaseDate: result.releaseDate,
          primaryGenreName: result.primaryGenreName,
        }]
      : [],
  );
}

export async function fetchItunesAlbumCover(
  artist: string,
  title: string,
): Promise<string | null> {
  const results = await searchItunesAlbumCovers(artist, title, 3);
  return results[0]?.artworkUrl100 ?? null;
}
