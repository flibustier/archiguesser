import { deepEqual } from "node:assert";
import { describe, it } from "node:test";

import { smallerCopies } from "../copies.js";
import { extractImageURLs } from "../parsing.js";
import { largestOriginal, patchURLs } from "../transformers.js";
import { localFilename } from "../utils.js";

describe("download script", () => {
  it("should do nothing if page is empty", () => {
    deepEqual(extractImageURLs("", ""), []);
  });

  it("should extract image URLs with html entity encoded", () => {
    const html = `data-src='https://images.adsttc.com/media/images/5281/8b54/e8e4/4e95/f600/010f/thumb_jpg/Werlemann_Villa_Dall&#39;Ava2.jpg?1384221516'`;

    const urls = extractImageURLs(
      "https://www.archdaily.com/448320/ad-classics-villa-dall-ava-oma",
      html,
    );

    deepEqual(urls, [
      "//images.adsttc.com/media/images/5281/8b54/e8e4/4e95/f600/010f/thumb_jpg/Werlemann_Villa_Dall'Ava2.jpg?1384221516",
    ]);
  });

  it("should extract original photo from wikiarquitectura", () => {
    const html = `<img alt='' class='gallery-item' src='https://en.wikiarquitectura.com/wp-content/uploads/2017/01/01_Pre-Armado_Puente-205x205.jpg'>`;

    const urls = extractImageURLs(
      "https://en.wikiarquitectura.com/building/bridge-in-zapallar/",
      html,
    );

    deepEqual(urls, [
      "//en.wikiarquitectura.com/wp-content/uploads/2017/01/01_Pre-Armado_Puente-205x205.jpg",
    ]);
  });

  it("should keep different ArchDaily pictures that have the same name", () => {
    const image = (id, size) =>
      `//images.adsttc.com/media/images/${id}/${size}/opera_1.jpg?1`;
    const first = "6acf/8625/7887/fb01/8910/720a";
    const second = "6acf/8603/7887/fb01/8910/71fe";

    const urls = extractImageURLs(
      "https://www.archdaily.com/1186819/opera",
      [
        image(first, "thumb_jpg"),
        image(first, "medium_jpg"),
        image(second, "thumb_jpg"),
      ]
        .map((url) => `<img src='https:${url}'>`)
        .join(""),
    );

    deepEqual(urls, [image(first, "thumb_jpg"), image(second, "thumb_jpg")]);
    deepEqual(urls.map(localFilename(urls)), [
      "opera_1-8910720a.jpg",
      "opera_1-891071fe.jpg",
    ]);
  });

  const extract = (...urls) =>
    extractImageURLs(
      "https://example.com/",
      urls.map((url) => `<img src='https:${url}'>`).join(""),
    );

  it("should keep the largest version of a picture", () => {
    const a = "//example.com/a.jpg";

    deepEqual(extract(`${a}?w=300`, `${a}?w=1600`, `${a}?w=800`), [
      `${a}?w=1600`,
    ]);
    deepEqual(extract(`${a}?q=1&w=300`, `${a}?q=1&w=1600`), [
      `${a}?q=1&w=1600`,
    ]);
    deepEqual(extract(`${a}?format=300w`, `${a}?format=2500w`), [
      `${a}?format=2500w`,
    ]);
    deepEqual(extract(a, `${a}?w=300`), [a]);
  });

  it("should fall back on the largest version of the same picture", () => {
    const originals = extract(
      "//example.com/a-205x205.jpg",
      "//example.com/a-1024x768.jpg",
      "//example.com/b-205x205.jpg",
    );
    const patched = patchURLs(originals);

    deepEqual(patched, ["//example.com/a.jpg", "//example.com/b.jpg"]);
    deepEqual(
      patched.map((url) => largestOriginal(url, originals)),
      ["//example.com/a-1024x768.jpg", "//example.com/b-205x205.jpg"],
    );
  });

  it("should keep the same name from different folders, to compare them", () => {
    const urls = extract(
      "//example.com/small/a.jpg",
      "//example.com/large/a.jpg",
    );

    deepEqual(urls, ["//example.com/small/a.jpg", "//example.com/large/a.jpg"]);
    deepEqual(urls.map(localFilename(urls)), ["x0-a.jpg", "x1-a.jpg"]);
  });

  it("should only drop smaller copies of the same picture", () => {
    const picture = (file, width, height, grey) => ({
      file,
      width,
      height,
      pixels: Uint8Array.from({ length: 16 }, (_, i) => (i * 16 + grey) % 256),
    });

    deepEqual(
      smallerCopies([
        picture("small", 300, 200, 0),
        picture("large", 1500, 1000, 1),
        picture("another", 300, 200, 90),
        picture("cropped", 200, 200, 0),
      ]).map(({ file }) => file),
      ["small"],
    );
  });
});
