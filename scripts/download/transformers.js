import { requestedWidth, uniq } from "./utils.js";

const wikipediaURL =
  /^(.*\/wikipedia\/(?:commons|en)\/(?:thumb\/)?.*?)(?:\/\d{2,4}px-.*)?$/;
const patchWikipediaURL = (thumbnailURL) => {
  const match = wikipediaURL.exec(thumbnailURL);
  if (match && match.length === 2) {
    return match[1].replace("thumb/", "");
  }
  return thumbnailURL;
};

const patchWordPressURL = (thumbnailURL) =>
  thumbnailURL.replace(/[-.]\d+x(-q)?\d+\.jpg/, ".jpg");

const patchArchDailyImageURL = (thumbnailURL) =>
  thumbnailURL
    //.replace(/\/[a-z]+_jpg\//, "/large_jpg/")
    .replace(/newsletter|\w+_jpg/, "original");

const patchFigureGroundURL = (thumbnailURL) =>
  thumbnailURL.replace(/\dt\.jpg/, ".jpg");

const patchArquitecturaVivaURL = (thumbnailURL) =>
  thumbnailURL.replace(/av_(thumb|medium)__/, "");

const patchDivisareURL = (thumbnailURL) =>
  thumbnailURL.replace(/\/\/images\/[^/]*\//, "/images/");

const patchURL = (url) =>
  [
    patchArchDailyImageURL,
    patchWikipediaURL,
    patchWordPressURL,
    patchArquitecturaVivaURL,
    patchFigureGroundURL,
    patchDivisareURL,
  ].reduce((patched, patch) => patch(patched), url);

export const patchURLs = (urls) => uniq(urls.map(patchURL));

// The largest version the page has of a picture, for when the patched address
// does not exist
export const largestOriginal = (patchedURL, originalURLs) =>
  originalURLs
    .filter((url) => patchURL(url) === patchedURL)
    .reduce((best, url) =>
      requestedWidth(url) > requestedWidth(best) ? url : best,
    );
