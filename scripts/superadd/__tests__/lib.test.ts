import { test } from "node:test";
import assert from "node:assert/strict";

import {
  architectsIn,
  captionCredit,
  knownSpelling,
  parseGallery,
  parsePage,
  prefillCopyrights,
  rankPhotographers,
  similarArchitects,
  splitArchitects,
} from "../lib.ts";

const URL_ = "https://www.archdaily.com/1186819/shanghai-grand-opera-house";

const archDaily = ({
  title = "Shanghai Grand Opera House / Snøhetta",
  category = "Opera House",
} = {}) => `
<meta content='photo' property='twitter:card'><meta content='${title}' property='og:title'>
<div class='afd-specs__header-category'><a href="/x">${category}</a></div>
<div class='afd-specs__header-location'>Shanghai, <a href="/x">China</a></div>
<div class='afd-specs__architects'><span>Architects: </span>
  <span><a href='/office/snohetta'>Snøhetta</a></span></div>
<a href="https://www.archdaily.com/search/projects/year/2026?ad=1">2026</a>
<div class='afd-specs__photographers'><span>Photographs:</span><span><a href='/a'>Yumeng Zhu</a>, <a href='/b'>Hans Werlemann, courtesy OMA</a></span></div>
<a  class='gallery-thumbs-link' href='/1186819/shanghai/6acf86257887fb018910720a-photo' title='x'>`;

test("an ArchDaily page gives every field", () => {
  assert.deepEqual(parsePage(URL_, archDaily()), {
    name: "Shanghai Grand Opera House",
    architects: ["Snøhetta"],
    city: "Shanghai",
    country: "China",
    year: "2026",
    photographers: ["Yumeng Zhu", "Hans Werlemann, courtesy OMA"],
    categories: ["concert hall"],
    gallery:
      "https://www.archdaily.com/1186819/shanghai/6acf86257887fb018910720a-photo",
  });
});

test("the classics lose their prefix and gain a category", () => {
  const page = parsePage(
    URL_,
    archDaily({
      title: "AD Classics: Villa dall&#39;Ava / OMA",
      category: "Houses",
    }),
  );

  assert.equal(page.name, "Villa dall'Ava");
  assert.deepEqual(page.architects, ["OMA"]);
  assert.deepEqual(page.categories, ["house", "Architecture Classics"]);
});

test("another website only gives the name", () => {
  const page = parsePage(
    "https://example.com/project",
    "<title>Some &amp; House | Example</title>",
  );

  assert.equal(page.name, "Some & House");
  assert.deepEqual(page.architects, []);
  assert.equal(page.gallery, "");
});

test("architects are split, unless + belongs to their name", () => {
  assert.deepEqual(splitArchitects("Peter Salter + Mole Architects", []), [
    "Peter Salter",
    "Mole Architects",
  ]);
  assert.deepEqual(
    splitArchitects("Brooks + Scarpa + Studio Dwell", ["Brooks + Scarpa"]),
    ["Brooks + Scarpa", "Studio Dwell"],
  );
});

test("captions become credits", () => {
  assert.equal(captionCredit("© Yumeng Zhu", ["OMA"]), "Yumeng Zhu");
  assert.equal(
    captionCredit("Courtesy of OMA", ["OMA"]),
    "Courtesy of the Architect",
  );
  assert.equal(
    captionCredit("Courtesy of the city", ["OMA"]),
    "Courtesy of the city",
  );
  assert.equal(
    captionCredit("Section © OMA", ["OMA"], true),
    "Courtesy of the Architect",
  );
  assert.equal(
    captionCredit("Site Plan", ["OMA"], true),
    "Courtesy of the Architect",
  );
});

test("the gallery gives the credit of each picture", () => {
  const json = JSON.stringify([
    {
      link: "6acf86257887fb018910720a-photo",
      url_large: "https://images.adsttc.com/x/large_jpg/opera_1.jpg?1",
      type: "MediaPicture",
      caption: "© Chen Hao",
    },
  ]).replaceAll('"', "&quot;");

  assert.deepEqual(parseGallery(`<div data-images="${json}">`, []), [
    {
      id: "6acf86257887fb018910720a",
      file: "opera_1.jpg",
      link: "6acf86257887fb018910720a-photo",
      credit: "Chen Hao",
      isPlan: false,
    },
  ]);
  assert.deepEqual(parseGallery("<div>", []), []);
});

test("every photographer is prefilled, the main one by default", () => {
  const image = (credit: string, isPlan = false) => ({
    id: "",
    file: "",
    link: "",
    credit,
    isPlan,
  });
  const photographers = rankPhotographers(
    [
      image("Chen Hao"),
      image("Yumeng Zhu"),
      image("Yumeng Zhu"),
      image("Courtesy of the Architect", true),
    ],
    ["Yumeng Zhu", "Tian Fangfang"],
  );

  assert.deepEqual(photographers, ["Yumeng Zhu", "Chen Hao", "Tian Fangfang"]);
  assert.deepEqual(prefillCopyrights(photographers), {
    "*": "Yumeng Zhu",
    "1": "Chen Hao",
    "2": "Tian Fangfang",
    "3": "",
    "4": "",
    "5": "",
    "6": "",
  });
});

test("architects are spelled as in data.json", () => {
  const known = architectsIn([
    "Opera / Snøhetta / Oslo, Norway",
    "8 House / Bjarke Ingels Group (BIG) / Copenhagen, Denmark",
    "School / Jean-Philippe Vassal (Lacaton & Vassal) / Nantes, France",
    "MAXXI / Zaha Hadid, Patrick Schumacher / Rome, Italy",
    "Heydar Aliyev Center / Zaha Hadid / Baku, Azerbaijan",
    "Machu Picchu / Peru",
  ]);

  assert.equal(known.get("Zaha Hadid"), 2);
  assert.equal(known.has("Peru"), false);
  assert.equal(knownSpelling("Snøhetta", known), "Snøhetta");
  assert.equal(knownSpelling("Snohetta", known), "Snøhetta");
  assert.equal(knownSpelling("SNØHETTA", known), "Snøhetta");
  assert.equal(knownSpelling("BIG", known), "Bjarke Ingels Group (BIG)");
  assert.equal(knownSpelling("Lacaton & Vassal", known), "Lacaton & Vassal");
  assert.equal(
    knownSpelling("Zaha Hadid Architects", known),
    "Zaha Hadid Architects",
  );
  assert.deepEqual(similarArchitects("Zaha Hadid Architects", known), [
    "Zaha Hadid (2)",
  ]);
  assert.deepEqual(similarArchitects("Snøhetta", known), []);
});
