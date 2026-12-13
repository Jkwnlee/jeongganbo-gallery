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
  button.hidden = button.textContent !== "전체" && !scores.some(item => item.kind === button.textContent);
  button.onclick = () => {
    kind = button.textContent;
    for (const b of byId("filters").children) b.setAttribute("aria-pressed", String(b === button));
    refresh();
  };
}
refresh();

const draft = byId("draft"), statusLine = byId("status"), fields = draft.elements;
const key = "jeongganbo.review.v1";
let photo = "";
const photoStatus = byId("photoStatus");
function attach(url) {
  photo = url;
  byId("attachment").hidden = !url;
  if (url) {
    byId("photo").src = url;
    byId("savePhoto").href = url;
  } else {
    byId("photo").removeAttribute("src");
    byId("savePhoto").removeAttribute("href");
  }
  photoStatus.textContent = "";
}
async function readPhoto(file) {
  if (file.size > 32 * 1024 * 1024) throw Error("32MB 이하의 사진을 선택하세요.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 2560 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL("image/jpeg", .92);
    if (!jpeg.startsWith("data:image/jpeg;base64,")) throw Error();
    return jpeg;
  } finally { URL.revokeObjectURL(url); }
}
function busy(state) {
  for (const id of ["camera", "gallery", "removePhoto", "file", "copy"]) byId(id).disabled = state;
  draft.querySelector("button[type=submit]").disabled = state;
  byId("mail").disabled = state;
}
for (const id of ["camera", "gallery"]) {
  byId(id).onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    busy(true);
    photoStatus.textContent = "사진을 준비하고 있습니다.";
    try {
      attach(await readPhoto(file));
      remember();
    } catch {
      photoStatus.textContent = "사진을 열 수 없습니다. 32MB 이하의 JPEG 또는 PNG를 선택하세요.";
    } finally { busy(false); }
  };
}
byId("removePhoto").onclick = () => { attach(""); remember(); };
const current = () => ({schema_version:1, status:"will_be_checked",
  ...(photo ? {photo} : {}),
  title:fields.title.value, instrument:fields.instrument.value, text:fields.text.value});
function restore(data) {
  if (data?.schema_version !== 1 || data.status !== "will_be_checked"
      || typeof data.title !== "string" || typeof data.text !== "string"
      || !Array.from(fields.instrument.options).some(o => o.value === data.instrument)) {
    throw Error("형식 오류");
  }
  if (data.photo !== undefined && (typeof data.photo !== "string" ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(data.photo))) {
    throw Error("사진 형식 오류");
  }
  attach(data.photo || "");
  for (const name of ["title", "instrument", "text"]) fields[name].value = data[name];
}
function remember() {
  if (byId("mailHelp").open) prepareMail();
  if (byId("export").open) byId("raw").value = serialize();
  fields.text.setCustomValidity("");
  try {
    localStorage.setItem(key, JSON.stringify(current()));
    statusLine.textContent = "임시 저장됨";
  } catch {
    try { localStorage.removeItem(key); } catch {}
    statusLine.textContent = "임시 저장 공간 부족 · 창을 닫기 전에 JSON을 저장하세요";
  }
}
try {
  const saved = localStorage.getItem(key);
  if (saved) { restore(JSON.parse(saved)); statusLine.textContent = "임시 메모 복원됨"; }
} catch { statusLine.textContent = "임시 메모를 불러오지 못했습니다."; }
draft.oninput = event => { if (event.target.type !== "file") remember(); };
byId("file").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = "";
  try {
    const data = JSON.parse(await file.text());
    if ((photo || fields.text.value || fields.title.value) && !confirm("현재 사진과 메모를 파일 내용으로 바꿀까요?")) return;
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
  if (!fields.text.value.trim() && !photo) {
    fields.text.setCustomValidity("사진을 첨부하거나 메모를 입력하세요.");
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
byId("recipient").textContent = requestRecipient;
function prepareMail() {
  const data = current();
  const title = data.title.trim().replace(/[\r\n]+/g, " ") || "곡명 미정";
  const subject = "[정간보 제작 요청] " + data.instrument + " · " + title;
  const body = [
    "안녕하세요. 아래 내용으로 정간보 제작을 요청합니다.", "",
    "곡명: " + title, "악기: " + data.instrument,
    "작성 시각: " + new Date().toISOString(), "",
    data.text.trim() || "참고 사진을 확인해 주세요.",
    ...(photo ? ["", "참고 사진 있음 (별도 첨부)"] : [])
  ].join("\r\n");
  byId("mailText").value = subject + "\r\n\r\n" + body;
  return "mailto:" + requestRecipient + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
}
byId("mailHelp").ontoggle = () => { if (byId("mailHelp").open) prepareMail(); };
byId("mail").onclick = () => {
  if (!fields.text.value.trim() && !fields.title.value.trim() && !photo) {
    fields.text.setCustomValidity("곡명이나 요청 내용을 적거나 사진을 추가하세요.");
    fields.text.reportValidity();
    return;
  }
  const url = prepareMail();
  if (url.length > 1800) {
    byId("mailHelp").open = true;
    statusLine.textContent = "요청이 깁니다. 전체 내용을 복사해서 메일에 붙여 넣어 주세요.";
    return;
  }
  statusLine.textContent = photo ? "메일에 사진이나 저장한 JSON을 직접 첨부해 주세요." : "메일 앱에서 전송을 완료해 주세요.";
  window.location.href = url;
};
byId("copyMail").onclick = async () => {
  const box = byId("mailText");
  box.select();
  try {
    await navigator.clipboard.writeText(box.value);
    statusLine.textContent = "메일 요청 내용 복사됨";
  } catch { statusLine.textContent = "선택된 요청 내용을 복사하세요."; }
};
