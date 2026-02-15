import axios from "axios";
import * as cheerio from "cheerio";

import { connectDB } from "../shared/db.js";

async function fetchPage(url) {
  const { data: html } = await axios.get(url, { timeout: 10000 });
  const $ = cheerio.load(html); // $ -> query function

  const title = $("title").text();
  const text = $("body").text().replace(/\s+/g, " ").trim();

  const links = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (href && href.startsWith("http")) {
      links.push(href);
    }
  });

  return { url, title, text, links };
}

async function runCrawler(seedUrls, limit = 50) {
  const db = await connectDB();
  const pages = db.collection("pages");

  const visited = new Set();
  const queue = [...seedUrls];

  while (queue.length && visited.size < limit) {
    const url = queue.shift();
    if (visited.has(url)) continue;

    try {
      console.log(" [] Crawling:", url);
      const page = await fetchPage(url);

      await pages.updateOne(
        { url },
        { $set: { ...page, crawledAt: new Date() } },
        { upsert: true },
      );

      visited.add(url);

      for (const link of page.links) {
        if (!visited.has(link) && queue.length < limit * 2) {
          queue.push(link);
        }
      }
    } catch (err) {
      console.error("❌ Failed:", url, err.message);
    }
  }

  console.log(" [] Crawling done. Pages:", visited.size);
}

runCrawler(
  [
    "https://en.wikipedia.org/wiki/Search_engine",
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
    "https://blog.cloudflare.com/",
  ],
  30,
);
