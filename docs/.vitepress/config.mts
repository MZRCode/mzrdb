import { defineConfig } from 'vitepress';

const SITE_URL = process.env.DOCS_SITE_URL || 'https://mzrdb.js.org';
const TITLE = 'mzrdb - Multi-Adapter Node.js & TypeScript Database';
const DESCRIPTION =
  'Lightweight, multi-adapter Node.js & TypeScript database module supporting single-file JSON, table-split MultiFile JSON, SQLite, Redis, PostgreSQL, MySQL, Firebase, BSON, YAML, Memory, and MongoDB with a single unified interface.';

const softwareJsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'SoftwareSourceCode',
  name: 'mzrdb',
  description: DESCRIPTION,
  codeRepository: 'https://github.com/mzrcode/mzrdb',
  programmingLanguage: ['JavaScript', 'TypeScript'],
  runtimePlatform: 'Node.js >= 18',
  license: 'https://opensource.org/licenses/MIT',
  softwareVersion: '2.1.0',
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
        text: 'Use await db.move(quickdb) to import quick.db records or await db.moveToMongo("./mzrdb/mzrdb.json") to copy local JSON data into MongoDB using the same interface.',
      },
    },
  ],
});

export default defineConfig({
  title: 'mzrdb',
  description: DESCRIPTION,
  cleanUrls: true,
  lastUpdated: true,
  sitemap: {
    hostname: SITE_URL,
  },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' }],
    ['link', { rel: 'shortcut icon', href: '/favicon.ico' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['meta', { name: 'theme-color', content: '#3b82f6' }],
    ['meta', { name: 'google-site-verification', content: '339k9DBi96aZ897y1qgIOWvZuhySvlvp_ximkhnyik8' }],
    ['meta', { name: 'msvalidate.01', content: '635340C35009806B82FC9E87BB9A47B7' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: TITLE }],
    ['meta', { property: 'og:description', content: DESCRIPTION }],
    ['meta', { property: 'og:url', content: SITE_URL }],
    ['meta', { property: 'og:image', content: `${SITE_URL}/logo.png` }],
    ['meta', { name: 'twitter:card', content: 'summary' }],
    ['meta', { name: 'twitter:title', content: TITLE }],
    ['meta', { name: 'twitter:description', content: DESCRIPTION }],
    ['meta', { name: 'twitter:image', content: `${SITE_URL}/logo.png` }],
    ['script', { type: 'application/ld+json' }, softwareJsonLd],
    ['script', { type: 'application/ld+json' }, faqJsonLd],
  ],
  locales: {
    root: {
      label: 'English',
      lang: 'en-US',
      themeConfig: {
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
              { text: 'CLI, Studio & MCP Server', link: '/guide/cli-and-mcp' },
            ],
          },
          {
            text: 'Reference',
            items: [
              {
                text: 'API Reference',
                link: '/reference/api',
                collapsed: false,
                items: [
                  { text: 'Options & Types', link: '/reference/api/options' },
                  { text: 'MZRdb & Lifecycle', link: '/reference/api/configuration' },
                  { text: 'Key-Value & TTL', link: '/reference/api/key-value' },
                  { text: 'Numbers & Arrays', link: '/reference/api/numbers-arrays' },
                  { text: 'Queries & Scans', link: '/reference/api/queries' },
                  { text: 'Migration, Events & Plugins', link: '/reference/api/migration-events' },
                ],
              },
              { text: 'Benchmarks', link: '/reference/benchmarks' },
              { text: 'FAQ (AEO)', link: '/reference/faq' },
            ],
          },
        ],
      },
    },
    tr: {
      label: 'Türkçe',
      lang: 'tr-TR',
      link: '/tr/',
      description:
        'Node.js ve TypeScript için tek arayüz üzerinden tek dosya JSON, tablo bazlı MultiFile JSON, SQLite, Redis, PostgreSQL, MySQL, Firebase, BSON, YAML, Memory ve MongoDB destekleyen veritabanı modülü.',
      themeConfig: {
        nav: [
          { text: 'Başlangıç', link: '/tr/guide/getting-started' },
          { text: 'Adaptörler', link: '/tr/guide/adapters' },
          { text: 'API Referansı', link: '/tr/reference/api' },
          { text: 'Benchmark', link: '/tr/reference/benchmarks' },
          { text: 'SSS', link: '/tr/reference/faq' },
        ],
        sidebar: [
          {
            text: 'Rehber',
            items: [
              { text: 'Başlangıç', link: '/tr/guide/getting-started' },
              { text: 'Adaptörler ve Özel Eklentiler', link: '/tr/guide/adapters' },
              { text: 'Sorgular, TTL, Şifreleme ve Transaction', link: '/tr/guide/querying-ttl-encryption' },
              { text: 'Veri Taşıma (JSON / quick.db / Mongo)', link: '/tr/guide/migration' },
              { text: 'CLI, Studio ve MCP Sunucusu', link: '/tr/guide/cli-and-mcp' },
            ],
          },
          {
            text: 'Referans',
            items: [
              {
                text: 'API Referansı',
                link: '/tr/reference/api',
                collapsed: false,
                items: [
                  { text: 'Seçenekler ve Tipler', link: '/tr/reference/api/options' },
                  { text: 'MZRdb ve Yaşam Döngüsü', link: '/tr/reference/api/configuration' },
                  { text: 'Anahtar-Değer ve TTL', link: '/tr/reference/api/key-value' },
                  { text: 'Sayılar ve Diziler', link: '/tr/reference/api/numbers-arrays' },
                  { text: 'Sorgular ve Taramalar', link: '/tr/reference/api/queries' },
                  { text: 'Veri Taşıma, Olaylar ve Eklentiler', link: '/tr/reference/api/migration-events' },
                ],
              },
              { text: 'Benchmark Sonuçları', link: '/tr/reference/benchmarks' },
              { text: 'Sık Sorulan Sorular', link: '/tr/reference/faq' },
            ],
          },
        ],
        outline: {
          level: [2, 3],
          label: 'Bu sayfada',
        },
      },
    },
  },
  themeConfig: {
    logo: '/logo.svg',
    outline: {
      level: [2, 3],
    },
    search: {
      provider: 'local',
    },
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