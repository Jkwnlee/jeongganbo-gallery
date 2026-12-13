"use strict";
const byId = id => document.getElementById(id);
const grid = byId("grid"), query = byId("query"), viewer = byId("viewer");
const score = byId("score"), paper = byId("paper"), download = byId("download");
let kind = "전체", zoom = 1;
function resize(value) {
  zoom = Math.max(1, Math.min(6, value));
  const ratio = score.naturalWidth / score.naturalHeight;
  score.style.height = Math.min(paper.clientHeight, paper.clientWidth / ratio) * zoom + "px";
  byId("minus").disabled = zoom <= 1;
  byId("plus").disabled = zoom >= 6;
  if (zoom === 1) paper.scrollTo(0, 0);
}
function show(item, url, title) {
  byId("heading").textContent = title + " · " + item.kind;
  download.href = url;
  download.download = item.png;
  score.alt = title + " 정간보";
  score.onload = () => resize(1);
  viewer.showModal();
  score.src = url;
  if (score.complete && score.naturalWidth) resize(1);
}
byId("close").onclick = () => viewer.close();
byId("fit").onclick = () => resize(1);
byId("plus").onclick = () => resize(zoom * 1.5);
byId("minus").onclick = () => resize(zoom / 1.5);
window.addEventListener("resize", () => { if (viewer.open) resize(zoom); });
const normalize = s => s.toLowerCase().replace(/\s/g, "");
function refresh() {
  grid.replaceChildren();
  const list = scores.filter(s => (kind === "전체" || s.kind === kind)
    && normalize(s.title + s.variant).includes(normalize(query.value)));
  byId("total").textContent = list.length + "개";
  for (const item of list) {
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = '<button><span class="thumb"><img alt="" loading="lazy"></span><b></b><small></small></button><a><svg width="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg></a>';
    const title = [item.title, item.variant].filter(Boolean).join(" · ");
    const url = "web/scores/" + encodeURIComponent(item.png);
    card.querySelector("img").src = url;
    card.querySelector("b").textContent = title;
    card.querySelector("small").textContent = (item.kind === "합주" ? "단소 2중주" : item.kind)
      + " · " + item.rows + "행 " + item.cols + "열";
    card.querySelector("button").onclick = () => show(item, url, title);
    const a = card.querySelector("a");
    a.href = url;
    a.download = item.png;
    a.title = item.kind + " " + title + " PNG 다운로드";
    a.setAttribute("aria-label", a.title);
    grid.append(card);
  }
  if (!scores.length) {
    grid.style.gridTemplateColumns = "1fr";
    grid.textContent = "공개 악보를 준비하고 있습니다.";
    byId("filters").hidden = true;
    query.parentElement.hidden = true;
  } else if (!list.length) grid.textContent = "조건에 맞는 악보가 없습니다. 다른 곡명이나 악기를 선택하세요.";
}
query.oninput = refresh;
for (const button of byId("filters").children) {
  button.onclick = () => {
    kind = button.textContent;
    for (const b of byId("filters").children) b.setAttribute("aria-pressed", String(b === button));
    refresh();
  };
}
refresh();

const draft = byId("draft"), statusLine = byId("status"), fields = draft.elements;
const key = "jeongganbo.review.v1";
const current = () => ({schema_version:1, status:"will_be_checked",
  title:fields.title.value, instrument:fields.instrument.value, text:fields.text.value});
function restore(data) {
  if (data?.schema_version !== 1 || data.status !== "will_be_checked"
      || typeof data.title !== "string" || typeof data.text !== "string"
      || !Array.from(fields.instrument.options).some(o => o.value === data.instrument)) {
    throw Error("형식 오류");
  }
  for (const name of ["title", "instrument", "text"]) fields[name].value = data[name];
}
function remember() {
  byId("raw").value = serialize();
  fields.text.setCustomValidity("");
  try {
    localStorage.setItem(key, JSON.stringify(current()));
    statusLine.textContent = "임시 저장됨";
  } catch { statusLine.textContent = "임시 저장 불가 · 파일로 저장하세요"; }
}
try {
  const saved = localStorage.getItem(key);
  if (saved) { restore(JSON.parse(saved)); statusLine.textContent = "임시 메모 복원됨"; }
} catch { statusLine.textContent = "임시 메모를 불러오지 못했습니다."; }
draft.oninput = remember;
byId("file").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = "";
  try {
    const data = JSON.parse(await file.text());
    if ((fields.text.value || fields.title.value) && !confirm("현재 메모를 파일 내용으로 바꿀까요?")) return;
    restore(data);
    remember();
  } catch { statusLine.textContent = "이 화면에서 저장한 JSON 파일인지 확인하세요."; }
};
function serialize() {
  return JSON.stringify({...current(), saved_at:new Date().toISOString()}, null, 2) + "\n";
}
byId("export").ontoggle = () => { byId("raw").value = serialize(); };
byId("copy").onclick = async () => {
  byId("raw").select();
  try {
    await navigator.clipboard.writeText(byId("raw").value);
    statusLine.textContent = "JSON 복사됨";
  } catch { statusLine.textContent = "선택된 내용을 복사하세요."; }
};
draft.onsubmit = event => {
  event.preventDefault();
  if (!fields.text.value.trim()) {
    fields.text.setCustomValidity("메모를 입력하세요.");
    fields.text.reportValidity();
    return;
  }
  byId("raw").value = serialize();
  const blob = new Blob([byId("raw").value], {type:"application/json"});
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "will_be_checked.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  statusLine.textContent = "다운로드 요청됨";
};
