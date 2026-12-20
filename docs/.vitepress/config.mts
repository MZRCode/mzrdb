import { defineConfig } from 'vitepress';

const SITE_URL = process.env.DOCS_SITE_URL || 'https://mzrdb.js.org';
const TITLE = 'mzrdb - Multi-Adapter Node.js & TypeScript Database';
const DESCRIPTION =
  'Lightweight, multi-adapter Node.js & TypeScript database module supporting single-file JSON, table-split MultiFile JSON, SQLite, BSON, YAML, Memory, and MongoDB with a single unified interface.';

const softwareJsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'SoftwareSourceCode',
  name: 'mzrdb',
  description: DESCRIPTION,
  codeRepository: 'https://github.com/mzrcode/mzrdb',
  programmingLanguage: ['JavaScript', 'TypeScript'],
  runtimePlatform: 'Node.js >= 18',
  license: 'https://opensource.org/licenses/MIT',
  softwareVersion: '1.8.0',
  author: {
    '@type': 'Person',
    name: 'mzrdev',
  },
});

const faqJsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'How do I split a large JSON database into separate table files in Node.js?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Switch mzrdb to the multifile-jsondb adapter and call db.migrate(). Top-level objects such as users or config automatically split into separate atomic JSON table files while preserving dot-notation access.',
      },
    },
    {
      '@type': 'Question',
      name: 'Does mzrdb require C++ build tools like quick.db or better-sqlite3?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No. jsondb, multifile-jsondb, and memorydb are pure JavaScript with zero dependencies, and sqlitedb uses Node.js 22.5+ built-in node:sqlite automatically.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I migrate from quick.db or local JSON to MongoDB?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Use await db.move(quickdb) to import quick.db records or await db.moveToMongo("./mzrdb/mzrdb.json") to copy local JSON data into MongoDB using the same API.',
      },
    },
  ],
});

export default defineConfig({
  lang: 'en-US',
  title: 'mzrdb',
  description: DESCRIPTION,
  cleanUrls: true,
  lastUpdated: true,
  sitemap: {
    hostname: SITE_URL,
  },
  head: [
    ['meta', { name: 'theme-color', content: '#3b82f6' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: TITLE }],
    ['meta', { property: 'og:description', content: DESCRIPTION }],
    ['meta', { property: 'og:url', content: SITE_URL }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:title', content: TITLE }],
    ['meta', { name: 'twitter:description', content: DESCRIPTION }],
    ['script', { type: 'application/ld+json' }, softwareJsonLd],
    ['script', { type: 'application/ld+json' }, faqJsonLd],
  ],
  themeConfig: {
    search: {
      provider: 'local',
    },
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'Adapters', link: '/guide/adapters' },
      { text: 'API Reference', link: '/reference/api' },
      { text: 'Benchmarks', link: '/reference/benchmarks' },
      { text: 'FAQ', link: '/reference/faq' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Getting Started', link: '/guide/getting-started' },
          { text: 'Adapters & Custom Plugins', link: '/guide/adapters' },
          { text: 'Querying, TTL & Encryption', link: '/guide/querying-ttl-encryption' },
          { text: 'Migration (JSON / quick.db / Mongo)', link: '/guide/migration' },
          { text: 'CLI & MCP Server', link: '/guide/cli-and-mcp' },
        ],
      },
      {
        text: 'Reference',
        items: [
          { text: 'API Reference', link: '/reference/api' },
          { text: 'Benchmarks', link: '/reference/benchmarks' },
          { text: 'FAQ (AEO)', link: '/reference/faq' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/mzrcode/mzrdb' },
      { icon: 'discord', link: 'https://discord.gg/ktVdQYrtXF' },
    ],
    editLink: {
      pattern: 'https://github.com/mzrcode/mzrdb/edit/main/docs/:path',
      text: 'Edit this page on GitHub',
    },
    footer: {
      message: 'Released under the MIT License. AI reference: <a href="/llms.txt">llms.txt</a> · <a href="/llms-full.txt">llms-full.txt</a>',
      copyright: 'Copyright © mzrdev',
    },
  },
});
