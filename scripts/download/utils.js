import { basename } from "node:path";

export const uniq = (array) => [...new Set(array)];
export const filename = (url) => basename(url.split("?")[0]);

// ArchDaily's pictures have an id, spread over the folders of their address:
// …/media/images/6acf/8625/7887/fb01/8910/720a/large_jpg/name.jpg
export const imageID = (url) =>
  url.match(/\/images\/((?:[0-9a-f]{4}\/){6})/)?.[1].replaceAll("/", "") || "";

// "name.jpg" -> "name-8910720a.jpg"
export const withImageID = (file, id) =>
  file.replace(/(\.[^.]*)?$/, (extension) => `-${id.slice(-8)}${extension}`);

// Different pictures of a page may have the same name: their id tells them apart
export const localFilename = (urls) => {
  const files = urls.map(filename);

  return (url, index) => {
    const file = filename(url);
    const id = imageID(url);
    if (files.filter((other) => other === file).length > 1) {
      return id ? withImageID(file, id) : `x${index}-${file}`;
    }

    return file;
  };
};

// Width asked in the address: "a.jpg?w=300", "a.jpg?format=300w" (Squarespace),
// "a-300x200.jpg" (WordPress), "300px-a.jpg" (Wikipedia). Without any, the
// picture is not resized: nothing is larger.
export const requestedWidth = (url) => {
  const [, width] =
    url.match(/[?&](?:w|width|format)=(\d+)/) ||
    filename(url).match(/[-.](\d+)x(?:-q)?\d+\.\w+$/) ||
    filename(url).match(/^(\d+)px-/) ||
    [];

  return width ? Number(width) : Infinity;
};
