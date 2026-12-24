import type MarkdownIt from "markdown-it";

// ```shell [サーバー] のように書くと、コードの上に「どこで実行するか」を表示する。
// 色は theme/tailwind.css の .where で決めている
const places: Record<string, string> = {
  "自分の PC": "pc",
  サーバー: "server",
  データベース: "db",
};

export function wherePlugin(md: MarkdownIt) {
  const fence = md.renderer.rules.fence!;
  md.renderer.rules.fence = (...args) => {
    const [tokens, idx] = args;
    const place = tokens[idx].info.match(/\[(.*)\]/)?.[1] ?? "";
    const html = fence(...args);
    if (!places[place]) return html;
    return html.replace(
      '<div class="',
      `<div data-where="${places[place]}" class="`,
    ).replace(">", `><span class="where">${place}</span>`);
  };
}
