import { defineConfig } from "vitepress";
import mathjax3 from "markdown-it-mathjax3";

const customElements = ["mjx-container"];
import markdownItContainer from "markdown-it-container";

const containerMdExtend = require("./plugins/md/index.js");
import { wherePlugin } from "./plugins/md/where";
import fs from "fs";
import path from "path";

const ogDescription = "ISUCON workshop for beginners in traP";
const ogImage = "https://isucon-workshop.trap.show/assets/image/logo.png";
const ogTitle = "ISUCON初心者向け講習会";
const ogUrl = "https://isucon-workshop.trap.show/";

// サイドバーに並べる章。この順番が、ページ下の「前のページ」「次のページ」の順番にもなる
const chapters = [
  { dir: "chapter-0", text: "はじめに" },
  { dir: "chapter-1", text: "座学編 - ISUCONの基礎知識" },
  { dir: "chapter-2", text: "実習編 - PISCONで実践してみる" },
  { dir: "chapter-3", text: "実習編 - 本格的に計測、改善する" },
  { dir: "chapter-5", text: "実習編 - AIで自走する" },
  { dir: "chapter-6", text: "応用編 - AIで1位を狙う" },
  { dir: "chapter-4", text: "知見や有用なリンクとか" },
];

// https://vitepress.dev/reference/site-config
export default defineConfig({
  lang: "ja",
  title: ogTitle,
  description: ogDescription,
  head: [
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:title", content: ogTitle }],
    ["meta", { property: "og:image", content: ogImage }],
    ["meta", { property: "og:url", content: ogUrl }],
    ["meta", { property: "og:description", content: ogDescription }],
  ],
  markdown: {
    lineNumbers: true,
    config: (md) => {
      md.use(markdownItContainer, "spoiler", containerMdExtend(md));
      md.use(mathjax3);
      md.use(wherePlugin);
    },
  },
  vue: {
    template: {
      compilerOptions: {
        isCustomElement: (tag) => customElements.includes(tag),
      },
    },
  },
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    nav: [
      { text: "Home", link: "/" },
      { text: "座学編", link: "/text/chapter-1/1-IsuconKnowledge" },
      { text: "実習編", link: "/text/chapter-2/0-Prepare" },
      { text: "AIで自走する", link: "/text/chapter-5/0-AIAgentRoute" },
    ], //画面右上の案内表示
    socialLinks: [
      {
        icon: "github",
        link: "https://github.com/pikachu0310/traP-isucon-workshop",
      },
    ],
    sidebar: generateSidebar(),
    outline: { level: [2, 3], label: "このページの内容" },
    docFooter: { prev: "前のページ", next: "次のページ" },
    editLink: {
      pattern:
        "https://github.com/pikachu0310/traP-isucon-workshop/edit/main/docs/:path",
      text: "このページの修正を提案する",
    },
    search: {
      provider: "local",
    },
  },
});

interface SidebarItem {
  text: string;
  link?: string;
  items?: SidebarItem[];
}

// 章の中のページは、ファイル名の順に並べる。表示名は、各ページの「# 見出し」から取る
function generateSidebar(): SidebarItem[] {
  return chapters.map(({ dir, text }) => {
    const chapterDir = path.resolve("docs/text", dir);
    const items = fs
      .readdirSync(chapterDir)
      .filter((file) => file.endsWith(".md"))
      .sort()
      .map((file) => {
        const content = fs.readFileSync(path.join(chapterDir, file), "utf-8");
        const title = content.match(/^#\s+(.*)/m)?.[1].trim() ?? file;
        return { text: title, link: `/text/${dir}/${file.replace(/\.md$/, "")}` };
      });
    return { text, items };
  });
}
