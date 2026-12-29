import axios from "axios";
import process from "node:process";
import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

import { keepLargest } from "./copies.js";
import { filename, imageID, localFilename } from "./utils.js";
import { largestOriginal, patchURLs } from "./transformers.js";
import { extractImageURLs } from "./parsing.js";

// some https website have no intermediate certificate, causing axios panic error
// as we are only fetching from this website without sensible data, we can simply disable tls encryption
process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;

const main = async () => {
  const { url, destinationDirectory } = extractArguments();

  createDirectoryIfNotExisting(destinationDirectory);

  const { data: html } = await axios.get(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3",
    },
  });
  const originalURLs = extractImageURLs(url, html);
  const patchedURLs = patchURLs(originalURLs);

  const success = await downloadFileList(
    patchedURLs,
    originalURLs,
    destinationDirectory,
  );

  console.log(`🏆 ${success}/${patchedURLs.length} images downloaded !`);
};

const extractArguments = () => {
  if (process.argv.length < 4) {
    console.log(`Usage: download [URL] [DESTINATION_DIRECTORY]`);

    process.exit(1);
  }

  return {
    url: process.argv[2],
    destinationDirectory: join("sources", process.argv[3]),
  };
};

const createDirectoryIfNotExisting = (directory) => {
  if (!existsSync(directory)) {
    console.log(`ℹ️  ${directory} created`);
    mkdirSync(directory);
  }
};

const downloadFileList = async (
  patchedURLs,
  originalURLs,
  destinationDirectory,
) => {
  const download = downloadFile(
    destinationDirectory,
    localFilename(patchedURLs),
  );

  const firstPass = await Promise.allSettled(patchedURLs.map(download));

  const secondPass = await Promise.allSettled(
    firstPass.map(({ status, value }, index) => {
      if (status === "fulfilled") {
        return Promise.resolve(value);
      }

      // fallback for image not found in "original" quality
      const fallbackURL = patchedURLs[index].includes("original")
        ? patchedURLs[index].replace("original", "large_jpg")
        : largestOriginal(patchedURLs[index], originalURLs);
      console.log(`Fallback => ${fallbackURL}`);

      return download(fallbackURL, index);
    }),
  );

  removeSmallerCopies(destinationDirectory, patchedURLs, secondPass);

  return secondPass.filter(({ status }) => status === "fulfilled").length;
};

const removeSmallerCopies = (directory, urls, results) => {
  const sameName = new Map();
  results.forEach(({ status, value }, index) => {
    // on ArchDaily, another id is another picture
    if (status === "fulfilled" && !imageID(urls[index])) {
      const name = filename(urls[index]);
      sameName.set(name, [...(sameName.get(name) || []), value]);
    }
  });

  const removed = [...sameName]
    .filter(([, files]) => files.length > 1)
    .reduce(
      (total, [name, files]) => total + keepLargest(directory, name, files),
      0,
    );
  if (removed) {
    console.log(`🔍 ${removed} smaller copies removed`);
  }
};

const downloadFile = (directory, nameOf) => (url, index) =>
  axios({
    method: "get",
    url: url.startsWith("//") ? `https:${url}` : url,
    responseType: "stream",
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3",
    },
  }).then(async (response) => {
    const file = nameOf(url, index);

    await pipeline(response.data, createWriteStream(`./${directory}/${file}`));

    return file;
  });

// if (import.meta.main) {
main();
// }
