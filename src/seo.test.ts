import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const robots = fs.readFileSync(path.join(rootDir, 'robots.txt'), 'utf8');
const sitemap = fs.readFileSync(path.join(rootDir, 'sitemap.xml'), 'utf8');

test('index.html is pure static HTML5 without React/Vue client bundle', () => {
  assert.doesNotMatch(html, /src="\/src\/main\.tsx"/);
  assert.match(html, /<!DOCTYPE html>/i);
  assert.match(html, /<style>[\s\S]*<\/style>/);
});

test('required local SEO, geo, Open Graph, and Twitter Card meta tags are present', () => {
  const requiredPatterns = [
    /<title>.*Tucker Electric.*Newark, NY.*<\/title>/,
    /<meta name="description" content="[^"]{100,170}">/,
    /<meta name="keywords" content="[^"]*John Tucker[^"]*Tucker Electric[^"]*Electrician Newark NY[^"]*Electrician Wayne County[^"]*Electrician Upstate NY[^"]*">/,
    /<meta name="author" content="John Tucker">/,
    /<meta name="robots" content="index, follow">/,
    /<link rel="canonical" href="https:\/\/[^"]+">/,
    /<meta name="geo\.region" content="US-NY">/,
    /<meta name="geo\.placename" content="Newark, New York">/,
    /<meta name="geo\.position" content="43\.0467;-77\.0953">/,
    /<meta name="ICBM" content="43\.0467, -77\.0953">/,
    /<meta property="og:title" content="[^"]+">/,
    /<meta property="og:description" content="[^"]+">/,
    /<meta property="og:type" content="business\.business">/,
    /<meta property="og:locale" content="en_US">/,
    /<meta property="og:site_name" content="Tucker Electric">/,
    /<meta name="twitter:card" content="summary_large_image">/,
  ];

  for (const pattern of requiredPatterns) {
    assert.match(html, pattern, `Missing expected meta pattern: ${pattern}`);
  }
});

test('JSON-LD Electrician structured data parses cleanly and contains required fields', () => {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, 'JSON-LD script tag missing');
  const data = JSON.parse(match[1]);

  assert.equal(data['@type'], 'Electrician');
  assert.equal(data.name, 'Tucker Electric');
  assert.equal(data.founder?.name, 'John Tucker');
  assert.equal(data.telephone, '+1-315-573-7667');
  assert.ok(data.priceRange);
  assert.equal(data.address?.addressLocality, 'Newark');
  assert.equal(data.address?.addressRegion, 'NY');
  assert.equal(data.address?.postalCode, '14513');
  assert.equal(data.address?.addressCountry, 'US');

  const servedNames = data.areaServed.map((entry: { name: string }) => entry.name);
  for (const place of [
    'Newark, NY',
    'Wayne County, NY',
    'Palmyra, NY',
    'Lyons, NY',
    'Macedon, NY',
    'Ontario County, NY',
    'Finger Lakes, NY',
    'Rochester, NY',
    'Upstate New York',
  ]) {
    assert.ok(servedNames.includes(place), `areaServed missing ${place}`);
  }

  assert.equal(data.hasOfferCatalog?.['@type'], 'OfferCatalog');
  assert.ok(Array.isArray(data.hasOfferCatalog?.itemListElement));
  assert.equal(data.hasOfferCatalog.itemListElement.length, 2);
});

test('all 6 service cards and their unique generated images exist on disk', () => {
  const expectedTitles = [
    'Residential Wiring',
    'Electrical Panel Upgrades',
    'Lighting Installation',
    'Troubleshooting &amp; Repairs',
    'Backup Generators',
    'Commercial Electrical Services',
  ];

  for (const title of expectedTitles) {
    assert.match(html, new RegExp(`<h3 class="service-title">${title}</h3>`));
  }

  const imgMatches = [...html.matchAll(/<img[\s\S]*?src="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(imgMatches.length, 6, 'Expected 6 unique service card images');
  assert.equal(new Set(imgMatches).size, 6, 'Each service card must have a unique image path');

  for (const relPath of imgMatches) {
    const cleanPath = relPath.replace(/^\.\//, '');
    assert.ok(fs.existsSync(path.join(rootDir, cleanPath)), `Missing image asset: ${cleanPath}`);
  }
});

test('strict brand color palette and clickable tel links are enforced', () => {
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'Embedded style tag missing');
  const css = styleMatch[1];

  const hexCodes = [...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toUpperCase());
  const allowedHex = new Set(['#FB4F14', '#002244', '#FFFFFF']);
  for (const hex of hexCodes) {
    assert.ok(allowedHex.has(hex), `Disallowed hex color found in CSS: ${hex}`);
  }

  const telLinks = [...html.matchAll(/href="tel:([^"]+)"/g)].map((m) => m[1]);
  assert.ok(telLinks.length >= 4, 'Expected clickable tel:+13155737667 links across header, hero, services, CTA, footer');
  for (const tel of telLinks) {
    assert.equal(tel, '+13155737667');
  }
});

test('robots.txt and sitemap.xml are valid and match finalized GitHub Pages URL', () => {
  const siteUrl = 'https://celestialkittieannie.github.io/TE-Webpage/';
  assert.doesNotMatch(html, /tuckerelectricny\.github\.io/);
  assert.match(html, new RegExp(`<link rel="canonical" href="${siteUrl}">`));
  assert.match(html, new RegExp(`<meta property="og:url" content="${siteUrl}">`));
  assert.match(html, new RegExp(`"url": "${siteUrl}"`));

  assert.match(robots, /User-agent:\s*\*/);
  assert.match(robots, /Allow:\s*\//);
  assert.match(robots, new RegExp(`Sitemap:\\s*${siteUrl}sitemap\\.xml`));

  assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(sitemap, new RegExp(`<loc>${siteUrl}</loc>`));
});
