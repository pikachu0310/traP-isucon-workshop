<script setup lang="ts">
// Index の有無で、データベースが見る行がどう変わるかの図。文字は [椅子, 時刻]、色付きは「見る行」
type Cell = [string, number];
const arrived: Cell[] = [["B", 7], ["A", 8], ["C", 7], ["A", 7], ["B", 8], ["C", 9], ["A", 9], ["B", 9], ["C", 8]];
const byChair: Cell[] = [["A", 8], ["A", 7], ["A", 9], ["B", 7], ["B", 8], ["B", 9], ["C", 7], ["C", 9], ["C", 8]];
const byBoth: Cell[] = [["A", 7], ["A", 8], ["A", 9], ["B", 7], ["B", 8], ["B", 9], ["C", 7], ["C", 8], ["C", 9]];
const panels = [
  { title: "Index なし", cells: arrived, seen: 9, result: "9 行全部を見て、そのあと並べ替える" },
  { title: "(jia_isu_uuid)", cells: byChair, seen: 3, result: "A の 3 行だけを見て、そのあと並べ替える" },
  { title: "(jia_isu_uuid, timestamp)", cells: byBoth, seen: 3, result: "A の 3 行を、後ろから順に読むだけ" },
];
</script>

<template>
  <figure class="index-diagram">
    <svg viewBox="0 0 342 262" role="img" aria-labelledby="index-diagram-title">
      <title id="index-diagram-title">
        椅子 A の状態を新しい順に取り出すとき、Index なしでは全部の行を見る。jia_isu_uuid の Index があると A の行だけを見る。timestamp も入れると並べ替えもいらない。
      </title>
      <g v-for="(p, i) in panels" :key="p.title" :transform="`translate(0 ${i * 90})`">
        <text class="title" x="1" y="14">{{ p.title }}</text>
        <g v-for="(c, j) in p.cells" :key="j" :transform="`translate(${1 + j * 38} 23)`" :class="{ seen: j < p.seen }">
          <rect width="35" height="28" rx="4" />
          <text class="cell" x="17.5" y="19">{{ c[0] }} {{ c[1] }}時</text>
        </g>
        <text class="result" x="1" y="70">{{ p.result }}</text>
      </g>
    </svg>
    <figcaption>椅子 A の状態を、新しい順に取り出すとき。色の付いた行が、データベースが見る行です。</figcaption>
  </figure>
</template>

<style scoped>
.index-diagram {
  max-width: 480px;
  margin: 24px auto;
}
svg {
  display: block;
  width: 100%;
  height: auto;
}
text {
  fill: var(--vp-c-text-1);
  font-size: 13px;
}
.title {
  font-weight: 700;
}
.cell {
  font-size: 12px;
  text-anchor: middle;
  fill: var(--vp-c-text-2);
}
rect {
  fill: none;
  stroke: var(--vp-c-divider);
}
.seen rect {
  fill: var(--vp-c-brand);
  stroke: var(--vp-c-brand);
}
.seen .cell {
  fill: var(--vp-c-bg);
  font-weight: 700;
}
figcaption {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}
</style>
