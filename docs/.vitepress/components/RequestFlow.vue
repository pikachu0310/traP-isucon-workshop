<script setup lang="ts">
// リクエストがどこを通るかと、そこを調べる計測ツールの図
const steps = [
  { name: "ブラウザ", role: "ページを開く", tool: "" },
  { name: "nginx", role: "リクエストを受け取って渡す", tool: "alp" },
  { name: "アプリケーション", role: "Go のプログラムが処理する", tool: "pprof" },
  { name: "データベース", role: "データを探す・保存する", tool: "pt-query-digest" },
];
</script>

<template>
  <ol class="flow" aria-label="リクエストが通る順番">
    <li v-for="step in steps" :key="step.name">
      <div class="box">
        <strong>{{ step.name }}</strong>
        <span>{{ step.role }}</span>
      </div>
      <div class="tool">
        <template v-if="step.tool">調べるツール<b>{{ step.tool }}</b></template>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.vp-doc .flow {
  display: flex;
  gap: 28px;
  margin: 24px 0;
  padding: 0;
  list-style: none;
}
.flow li {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  margin: 0;
}
.flow li + li::before {
  content: "⇄";
  position: absolute;
  top: 26px;
  left: -23px;
  color: var(--vp-c-text-2);
}
.box {
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 84px;
  padding: 8px;
  border: 1px solid var(--vp-c-brand);
  border-radius: 8px;
  text-align: center;
  line-height: 1.4;
}
.box strong {
  font-size: 14px;
}
.box span {
  margin-top: 4px;
  font-size: 12px;
  color: var(--vp-c-text-2);
}
.tool {
  margin-top: 8px;
  text-align: center;
  font-size: 12px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
.tool b {
  display: block;
  font-size: 13px;
  color: var(--vp-c-brand);
}
@media (max-width: 640px) {
  .vp-doc .flow {
    flex-direction: column;
    gap: 26px;
  }
  .flow li {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .flow li + li::before {
    content: "⇅";
    top: -25px;
    left: calc(50% - 68px);
  }
  .box {
    flex: 1;
    height: auto;
  }
  .tool {
    width: 112px;
    margin-top: 0;
    text-align: left;
  }
}
</style>
