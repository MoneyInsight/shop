if (location.hostname === "www.damgosago.com") location.replace("https://damgosago.com" + location.pathname + location.search + location.hash);  // 2026-12-15 www로 들어와도 한 주소로 (로그인·장바구니가 따로 저장되지 않게)
/* 담Go사Go 쇼핑몰 스크립트 — 목록·상세·찜·장바구니·결제·주문조회·리뷰·문의 */
(function () {
  const ROOT = document.body.dataset.root || "./";
  /* 화면이 늦게 뜰 때 담곰이가 "잠시만 기다려 주세요" (2026-12-01) */
  // 2026-12-15 서버가 늦어도 화면이 막히지 않게: 8초 뒤 저절로 닫힘, 눌러도 닫힘, 뒤로 가기·앱 전환 때도 닫힘
  let waitT = 0, waitAuto = 0;
  const waitHide = () => { clearTimeout(waitT); clearTimeout(waitAuto); waitT = waitAuto = 0; document.querySelector(".bear-wait")?.remove(); };
  const waitShow = () => {
    if (document.querySelector(".bear-wait")) return;
    document.body.insertAdjacentHTML("beforeend", `<div class="bear-wait" role="status" aria-live="polite"><div class="bw-card"><span class="bw-spin"></span><p>잠시만 기다려 주세요<span class="bw-dots"><i></i><i></i><i></i></span></p><small class="bw-close">화면을 누르면 닫혀요</small></div></div>`);
    document.querySelector(".bear-wait").addEventListener("click", waitHide);
    waitAuto = setTimeout(waitHide, 8000);
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
    if (!/product\/|item\.html/.test(a.getAttribute("href"))) return;
    clearTimeout(waitT); waitT = setTimeout(waitShow, 2000);
  });
  addEventListener("pageshow", waitHide);
  addEventListener("pagehide", waitHide);
  addEventListener("popstate", waitHide);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") waitHide(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") waitHide(); });
  /* 첫 화면·순위에는 건강기능식품(영양제)을 빼고 생활용품 위주로 (2026-12-01) */
  const SUPP = /[0-9.]+\s?g\s?[x×]\s?\d+\s?포|히알루론산|차전자피|식이섬유|쾌변|가르시니아|영양제|유산균|프로바이오|오메가|비타민|홍삼|콜라겐|루테인|밀크씨슬|건강기능|글루코사민|프로폴리스|효소|크릴|마그네슘|아연|철분|엽산|코엔자임|쏘팔메토|보스웰리아|흑마늘|녹용|침향|분말|캡슐|\d+\s*정\b|타블렛/;
  const notSupp = (p) => p && p.category !== "supplement" && !SUPP.test(p.name || "");
  const bear = () => "";  /* 곰 캐릭터 이미지는 뺌 (2026-12-02) */
  const CFG = window.SHOP_CFG || {};
  const PRE = {};  // 2026-12-14 상품 화면 미리 받아 둔 리뷰·문의
  const pre = (k, id) => { const x = PRE[k]; if (x && String(PRE.id) === String(id)) { PRE[k] = null; return x; } return null; };
  const API = CFG.worker_url || "";
  const PER_PAGE = 40;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 오너클랜 사진은 300px 대신 큰 사진 사용 (목록 640px, 상세 1000px). 큰 사진이 없으면 아래 오류 처리에서 300px로 되돌림
  const img = (u, sz) => { let s = u || ""; s = s.replace(/(marketize(?:\/|%2F))300((?:\/|%2F))/gi, "$1" + (sz || 1000) + "$2"); return /^https?:\/\//.test(s) ? s : ROOT + s; };
  // 2026-12-14 목록 사진을 작게: 무거운 도매처 사진(스페셜오퍼 등, 한 장 약 1MB)은 우리 서버가 가로 600px로 줄여서 (약 70KB, 화질 같음). 실패하면 원본으로
  const HEAVY_IMG = /(^|\.)(specialoffer\.kr|pstatic\.net)$/i;
  const thumb = (u, w) => { const s = img(u, 640); try { if (API && /^https?:\/\//.test(s) && HEAVY_IMG.test(new URL(s).hostname)) return API + "/img?w=600&u=" + encodeURIComponent(s); } catch (e) {} return s; };
  // 2026-12-14 목록 작은 사진(R2 th/)을 못 받으면 원래 사진으로
  document.addEventListener("error", (e) => { const t = e.target; if (t && t.tagName === "IMG" && t.dataset.orig && !t.dataset.thf) { t.dataset.thf = "1"; t.src = t.dataset.orig; } }, true);
  document.addEventListener("error", (e) => { const t = e.target; if (t && t.tagName === "IMG" && !t.dataset.cf) { const src = t.getAttribute("src") || ""; const m = src.match(/\/img\?w=\d+&u=([^&]+)$/); if (m) { t.dataset.cf = "1"; t.dataset.px = "1"; e.stopImmediatePropagation(); try { t.src = decodeURIComponent(m[1]); } catch (x) {} } } }, true);
  document.addEventListener("error", (e) => { const t = e.target; if (t && t.tagName === "IMG" && !t.dataset.fb && /marketize(\/|%2F)(640|1000)(\/|%2F)/i.test(t.src)) { t.dataset.fb = "1"; t.src = t.src.replace(/(marketize(?:\/|%2F))(?:640|1000)((?:\/|%2F))/gi, "$1300$2"); } }, true);
  const digits = (s) => String(s || "").replace(/\D/g, "");
  const date = (iso) => new Date(iso).toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
  const HEART = '<svg class="ico" viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';
  const stars = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));

  // ── 저장소 ──
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const getCart = () => store.get("cart", []);
  const setCart = (c) => { store.set("cart", c); updateCounts(); };
  const getWish = () => store.get("wish", []);
  function addToCart(id, qty, opt) {
    const c = getCart();
    const it = c.find((x) => x.id === id && (x.opt ?? null) === (opt ?? null));
    if (it) it.qty = Math.min(99, it.qty + qty); else c.push(opt == null ? { id, qty } : { id, qty, opt });
    setCart(c);
  }
  function toggleWish(id) {
    let w = getWish();
    const on = !w.includes(id);
    w = on ? [id, ...w].slice(0, 200) : w.filter((x) => x !== id);
    store.set("wish", w); updateCounts(); memberSave({ wish: w });
    return on;
  }
  function updateCounts() {
    const n = { cart: getCart().reduce((a, b) => a + b.qty, 0), wish: getWish().length };
    $$(".count[data-count]").forEach((el) => { const v = n[el.dataset.count]; el.textContent = v > 99 ? "99+" : v; el.style.display = v ? "grid" : "none"; });
  }

  async function api(path, body) {
    if (!API) return { ok: false, d: { message: "서비스 준비 중이에요. 고객센터로 문의해 주세요." } };
    try {
      const r = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
      const d = await r.json();
      // 서버가 아직 이 기능을 지원하지 않는 버전일 때(연결 전) 영어 오류 대신 안내 문구
      if (!r.ok && (d.message === "Not found" || !d.message)) d.message = "이 기능은 준비 중이에요. 고객센터로 문의해 주세요.";
      return { ok: r.ok, d, status: r.status };
    } catch (e) { return { ok: false, status: 0, d: { message: "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." } }; }
  }

  // ── 택배사 배송 조회 주소 (공식 사이트로 바로 이동, 무료) ──
  const TRACK = {
    "CJ대한통운": "https://trace.cjlogistics.com/next/tracking.html?wblNo=",
    "한진택배": "https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2=",
    "롯데택배": "https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo=",
    "우체국택배": "https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1=",
    "로젠택배": "https://www.ilogen.com/web/personal/trace/",
    "경동택배": "https://kdexp.com/service/delivery/etc/delivery.do?barcode=",
    "대신택배": "https://www.ds3211.co.kr/freight/internalFreightSearch.ht?billno=",
  };
  const trackUrl = (courier, no) => { const n = digits(no); const b = TRACK[courier]; return b && n ? b + n : "https://search.naver.com/search.naver?query=" + encodeURIComponent((courier || "택배") + " 배송조회 " + n); };
  const STAGES = ["접수", "집하", "이동중", "배송출발", "배송완료"];
  const STAGE_TIP = { 접수: "택배사에 송장이 등록됐어요", 집하: "택배기사님이 상품을 가져갔어요", 이동중: "물류센터를 거쳐 이동하고 있어요", 배송출발: "오늘 도착 예정! 기사님이 배송을 시작했어요", 배송완료: "배송이 완료됐어요" };
  const trackHTML = (o) => {
    if (!o.tracking) return "";
    const t = o.track, si = t && t.stage ? STAGES.indexOf(t.stage) : -1;
    const time = (s) => { const d = new Date(s); return isNaN(d) ? "" : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
    return `<div class="track-box"><div class="track-head"><div><span class="muted">${esc(o.courier || "택배")}</span> <b>${esc(o.tracking)}</b></div>
      <div class="track-btns"><a class="btn btn-dark sm" target="_blank" rel="noopener" href="${esc(trackUrl(o.courier, o.tracking))}">택배사에서 보기</a>
      <button class="btn btn-line sm" type="button" data-copy="${esc(digits(o.tracking))}">송장번호 복사</button></div></div>
      ${si >= 0 ? `<div class="stage-bar">${STAGES.map((s, i) => `<div class="${i < si ? "on" : i === si ? "on now" : ""}"><i></i>${s}</div>`).join("")}</div>
      <p class="stage-tip"><b>${esc(t.stage)}</b> · ${STAGE_TIP[t.stage] || ""}</p>
      ${(t.events || []).length ? `<details class="stage-log"><summary>상세 이동 기록 ${t.events.length}건</summary><ul>${t.events.map((e) => `<li><span>${time(e.time)}</span>${esc(e.where ? e.where + " · " : "")}${esc(e.text)}</li>`).join("")}</ul></details>` : ""}` : ""}</div>`;
  };
  document.addEventListener("click", async (e) => { const b = e.target.closest("[data-copy]"); if (!b) return; try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "복사했어요"; } catch (x) {} });

  // ── 회원 (네이버·카카오·구글 간편 로그인) ──
  const member = () => store.get("user", null);
  const token = () => store.get("tk", "");
  // 2026-12-13 한 번이라도 로그인한 브라우저는 가입 권유 문구를 다시 안 보여줌
  const wasMember = () => { try { if (token()) localStorage.setItem("was_member", "1"); const mp = store.get("user", null)?.provider; if (mp) localStorage.setItem("last_sns", mp); return localStorage.getItem("was_member") === "1"; } catch (e) { return false; } };
  wasMember();  // 로그인 상태로 아무 화면이나 열면 기억
  // 2026-12-13 브라우저(크롬·윈도 창)를 닫으면 자동 로그아웃
  //  ① 창을 닫으면 지워지는 세션 쿠키 ② 사이트 창이 열려 있는 동안 30초마다 '살아 있음' 시각을 남김 → 30분 넘게 열린 창이 없었으면 로그아웃 (2026-12-15 3분→30분: 노트북 잠깐 잠들어도 풀리지 않게)
  //  (맥에서 창만 닫고 크롬은 켜 둔 경우, 크롬의 '이어서 하기'로 쿠키가 되살아난 경우까지 잡음)
  const aliveSet = () => { try { document.cookie = "dg_alive=1; path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); localStorage.setItem("dg_seen", String(Date.now())); } catch (e) {} };
  {
    let seen = 0; try { seen = +localStorage.getItem("dg_seen") || 0; } catch (e) {}
    let paying = false; try { paying = Date.now() - (+sessionStorage.getItem("dg_pay") || 0) < 30 * 60e3; } catch (e) {}
    // 2026-12-15 휴대폰(갤럭시·아이폰)·홈 화면 앱은 자동 로그아웃 안 함: 폰은 화면을 잠깐 꺼도 '창 닫힘'처럼 보여서 로그인이 자꾸 풀렸음 → PC 창 닫기에만 적용
    const phoneLike = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) || matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    if (!phoneLike && token() && (!/(^|;\s*)dg_alive=1/.test(document.cookie) || (Date.now() - seen > 30 * 60e3 && !paying))) {
      const old = token(); store.set("tk", ""); store.set("user", null);
      if (API) fetch(API + "/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: old }), keepalive: true }).catch(() => {});
    }
    const beat = () => { if (token()) aliveSet(); };
    beat(); setInterval(beat, 30e3);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) beat(); });
    addEventListener("pagehide", beat); addEventListener("pageshow", beat);
  }
  // 2026-12-14 앱(홈 화면에 설치한 담고사고)에서 로그인하면 로그인 창이 따로 열렸다 닫혀서, 앱 화면은 로그인 전 상태로 남는 문제
  //  → 다른 창에서 로그인·로그아웃이 바뀌면, 앱으로 돌아왔을 때 화면을 새로 고쳐 바로 반영
  {
    window.__tkNow = token();  // 이 화면에서 로그인·로그아웃할 때도 같이 바꿔서, 이 화면 자신은 새로 고치지 않음
    const tkCheck = () => { if (token() !== window.__tkNow) location.reload(); };
    addEventListener("storage", (e) => { if (e.key === "tk") tkCheck(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) tkCheck(); });
    addEventListener("focus", tkCheck);
  }
  let saveTimer = null;
  function memberSave(data) {
    if (!token()) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => { const r = await api("/me/save", { token: token(), ...data }); if (r.ok) store.set("user", r.d.user); }, 600);
  }
  function paintLogin() {
    const u = member();
    $$(".login-link").forEach((a) => { a.href = ROOT + "login.html"; const t = a.querySelector(".login-txt"); if (t) t.textContent = u ? "내 정보" : "로그인"; });
  }
  async function memberRefresh() {
    if (!token()) return null;
    const r = await api("/me", { token: token() });
    // 2026-12-15 로그인이 풀리던 원인: 인터넷이 잠깐 끊기거나 서버가 바쁠 때(5xx)도 로그아웃시켰음 → 서버가 '세션 없음(401)'이라고 할 때만 로그아웃
    if (!r.ok) { if (r.status === 401) { store.set("tk", ""); window.__tkNow = ""; store.set("user", null); paintLogin(); return null; } return member(); }
    store.set("user", r.d.user); paintLogin();
    try { if (r.d.user?.provider) localStorage.setItem("last_sns", r.d.user.provider); } catch (e) {}  // 로그인한 회원의 가입 수단 기억 → 다음 로그인 화면에 '최근 로그인'
    return r.d.user;
  }
  // 2026-12-14 [로그인]을 누른 처음 온 손님: 막지 않고 동의 한 번만 받고 바로 가입
  function joinConfirm(pid, pname) {
    document.body.insertAdjacentHTML("beforeend", `<div id="jc-wrap" style="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px">
      <div style="background:#fff;border-radius:16px;max-width:380px;width:100%;padding:26px 22px;box-shadow:0 10px 40px rgba(0,0,0,.3)">
        <p style="font-size:19px;font-weight:800;margin:0 0 6px">${esc(pname || "고객")}님, 처음 오셨네요! 👋</p>
        <p style="margin:0 0 16px;color:#555;font-size:14.5px;line-height:1.55">아래 동의만 체크하면 바로 가입되고 로그인돼요.<br>가입하면 모든 주문 <b>1% 추가 즉시 할인</b>이에요.</p>
        <label style="display:flex;gap:8px;align-items:flex-start;font-size:14px;line-height:1.5;cursor:pointer;margin-bottom:16px"><input type="checkbox" id="jc-age" style="width:20px;height:20px;flex:none;margin-top:1px"><span><b>[필수]</b> 만 14세 이상이며 <a href="${ROOT}terms.html" target="_blank" style="text-decoration:underline">이용약관</a>과 <a href="${ROOT}privacy.html" target="_blank" style="text-decoration:underline">개인정보 수집·이용</a>에 동의해요.</span></label>
        <button class="btn btn-dark" id="jc-ok" style="width:100%;height:50px;font-size:16px">가입 완료하고 시작하기</button>
        <button id="jc-no" style="width:100%;margin-top:8px;background:none;border:0;color:#888;font-size:14px;padding:8px">다음에 할게요</button>
      </div></div>`);
    $("#jc-no").onclick = () => $("#jc-wrap").remove();
    $("#jc-ok").onclick = async () => {
      if (!$("#jc-age").checked) { alert("만 14세 이상 및 약관 동의에 체크해 주세요."); return; }
      $("#jc-ok").disabled = true; $("#jc-ok").textContent = "가입하는 중…";
      const r = await api("/auth/join-complete", { pending: pid, age14: true });
      if (!r.ok || !r.d.ok) { alert((r.d && r.d.message) || "가입에 실패했어요. 다시 로그인해 주세요."); $("#jc-wrap").remove(); return; }
      $("#jc-wrap").remove();
      location.hash = "login=" + r.d.token + (r.d.new ? "&new=1" : "");
      await handleLoginHash();
      location.reload();
    };
  }
  // 2026-12-14 앱으로 돌아오면 로그인 결과를 서버에서 받아 옴 (아이폰 홈 화면 앱은 로그인 창과 저장 공간이 달라서 필요)
  let pollBusy = false;
  async function loginPoll() {
    if (pollBusy || document.hidden) return;
    let ln = null; try { ln = JSON.parse(localStorage.getItem("login_nonce") || "null"); } catch (e) {}
    if (!ln || !ln.n) return;
    if (Date.now() - ln.at > 15 * 60e3) { try { localStorage.removeItem("login_nonce"); } catch (e) {} return; }
    pollBusy = true;
    try {
      const r = await api("/auth/poll", { nonce: ln.n });
      if (r.ok && r.d.hash) {
        try { localStorage.removeItem("login_nonce"); } catch (e) {}
        $("#jc-wrap")?.remove();
        location.hash = r.d.hash;
        await handleLoginHash();
        if (/^login=/.test(r.d.hash)) location.reload();
      }
    } finally { pollBusy = false; }
  }
  document.addEventListener("visibilitychange", loginPoll);
  addEventListener("focus", loginPoll); addEventListener("pageshow", loginPoll);
  setInterval(loginPoll, 4000);
  async function handleLoginHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get("pending") || h.get("login") || h.get("login_error")) { try { localStorage.removeItem("login_nonce"); } catch (e) {} }
    if (h.get("login_error")) { if (h.get("join") === "1") { try { sessionStorage.setItem("show_join", "1"); } catch (e) {} } history.replaceState(null, "", location.pathname + location.search); alert(h.get("login_error")); if (h.get("join") === "1" && $("#join-pane")) { $("#login-pane").hidden = true; $("#join-pane").hidden = false; const t = $("#login-title"); if (t) t.textContent = "간편 회원가입"; } return; }
    if (h.get("pending")) { history.replaceState(null, "", location.pathname + location.search); joinConfirm(h.get("pending"), h.get("pname") || ""); return; }
    if (!h.get("login")) return;
    history.replaceState(null, "", location.pathname + location.search);
    store.set("tk", h.get("login")); window.__tkNow = token(); aliveSet();
    const u = await memberRefresh();
    if (!u) { alert("로그인에 실패했어요. 다시 시도해 주세요."); return; }
    // 이 기기의 찜·배송지를 회원 정보와 합치기
    const wish = [...new Set([...getWish(), ...(u.wish || [])])].slice(0, 200);
    store.set("wish", wish); updateCounts(); markWished();
    if (u.addr && !store.get("addr", null)) store.set("addr", u.addr);
    const addr = !u.addr && store.get("addr", null);
    const r = await api("/me/save", { token: token(), wish, ...(addr ? { addr } : {}) });
    if (r.ok) store.set("user", r.d.user);
    if (h.get("new")) alert(`${u.name || "회원"}님, 담Go사Go 가입을 환영해요!`);
    const back = sessionStorage.getItem("login_back");
    if (back) { sessionStorage.removeItem("login_back"); location.href = back; }
  }
  async function initFortune() {  // 🔮 2027 운세·오늘의 운세·로또 (2026-12-13) — 로그인 회원만
    const out = $("#fx-out"); if (!out) return;
    let kind = new URLSearchParams(location.search).get("tab") || "year";
    const sec = (t, b) => b ? `<div class="fx-sec"><h3>${t}</h3><p>${esc(b)}</p></div>` : "";
    const ballC = (n) => n <= 10 ? "#f5b800" : n <= 20 ? "#1e88e5" : n <= 30 ? "#e53935" : n <= 40 ? "#757575" : "#43a047";
    const head = (d, sub) => `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><div><b style="font-size:18px">${esc(d.name)}님의 ${sub}</b><div class="muted" style="font-size:13px;margin-top:2px">${esc(d.zodiac)}띠 · ${esc(d.star)}${d.profile && d.profile.cal === "lunar" ? " · 음력 " + esc(d.profile.lunar) : ""}${d.sijin ? " · " + esc(d.sijin.split("(")[0]) : ""}</div></div>${d.profile && d.profile.canEdit ? `<button type="button" class="link-btn" id="fx-edit" style="font-size:12px;white-space:nowrap">정보 수정</button>` : ""}</div>`;
    const OHC = { 목: "#3a9d4f", 화: "#e0453a", 토: "#d9a521", 금: "#9aa1a9", 수: "#2f5fa7" };
    const sajuBox = (d) => { const s = d.saju; if (!s) return "";
      const lab = ["시주", "일주", "월주", "년주"], pp = [s.pillars[3], s.pillars[2], s.pillars[1], s.pillars[0]];
      const oh = s.oh, max = Math.max(...oh.count, 1);
      return `<div class="fx-sec" style="margin-top:12px"><h3>📜 ${esc(d.name)}님의 사주팔자</h3>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;margin-top:6px">${pp.map((x, i) => `<div style="border:1px solid var(--line);border-radius:10px;padding:8px 2px${i === 1 ? ";background:#fff7e6;border-color:#f0c36d" : ""}"><div class="muted" style="font-size:11px">${lab[i]}${i === 1 ? " (나)" : ""}</div><div style="font-size:22px;font-weight:800;letter-spacing:2px;line-height:1.3">${x ? esc(x.h[0]) + "<br>" + esc(x.h[1]) : "?<br>?"}</div><div style="font-size:12px">${x ? esc(x.ko) : "모름"}</div></div>`).join("")}</div>
        <p style="margin-top:10px"><b>나의 기운(일간) · ${esc(s.dayMaster)}</b> — ${esc(s.dmText)}</p>
        <div style="margin-top:10px">${["목", "화", "토", "금", "수"].map((e, i) => `<div style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:13px"><b style="width:18px">${e}</b><div style="flex:1;height:10px;background:#f1eee8;border-radius:6px;overflow:hidden"><div style="width:${oh.count[i] / max * 100}%;height:100%;background:${OHC[e]}"></div></div><span style="width:28px;text-align:right">${oh.count[i]}개</span></div>`).join("")}</div>
        <p style="margin-top:6px;font-size:14px">${esc(oh.text)}</p></div>${s.reading && d.year ? `<div class="fx-sec"><h3>🔎 사주풀이</h3><p>${esc(s.reading.season)} ${esc(s.dmText)}</p>
        <p style="margin-top:8px"><b>타고난 장점</b> · ${esc(s.reading.strengths)}</p><p style="margin-top:6px"><b>조심할 성향</b> · ${esc(s.reading.weakness)}</p><p style="margin-top:6px"><b>잘 맞는 일</b> · ${esc(s.reading.job)}</p>
        <p style="margin-top:6px"><b>강한 기운</b> · ${esc(s.reading.strong)}</p><p style="margin-top:6px"><b>채울 기운</b> · ${esc(s.reading.weak)}</p></div>` : ""}
        ${s.strengthText ? `<div class="fx-sec"><h3>⚖️ 신강·신약 (내 힘의 크기)</h3><p>${esc(s.strengthText)}</p></div>` : ""}
        ${s.yongText ? `<div class="fx-sec"><h3>🧭 나에게 필요한 기운 (용신)과 개운법</h3><p>${esc(s.yongText)}</p><ul style="margin:8px 0 0;padding-left:18px;line-height:1.8"><li><b>행운의 색</b> · ${esc(s.yongTip.color)}</li><li><b>좋은 방향</b> · ${esc(s.yongTip.dir)}</li><li><b>행운의 숫자</b> · ${esc(s.yongTip.num)}</li><li><b>도움 되는 음식</b> · ${esc(s.yongTip.food)}</li><li><b>운을 여는 활동</b> · ${esc(s.yongTip.act)}</li><li><b>잘 맞는 일</b> · ${esc(s.yongTip.job)}</li><li><b>길러야 할 습관</b> · ${esc(s.yongTip.habit)}</li></ul></div>` : ""}
        ${s.notes && s.notes.length ? `<div class="fx-sec"><h3>📌 내 사주에서 꼭 알아둘 점</h3>${s.notes.map((n) => `<p style="margin-bottom:6px">• ${esc(n)}</p>`).join("")}</div>` : ""}
        ${s.groups ? `<div class="fx-sec"><h3>🧩 십성 분포</h3>${s.groups.map((g) => `<p style="font-size:14px;margin-bottom:4px"><b>${esc(g.name)} ${g.count}개</b> · <span class="muted">${esc(g.mean)}</span></p>`).join("")}</div>` : ""}`; };
    const shareBtn = (what) => `<button type="button" class="btn btn-dark fx-share" data-w="${what}" style="width:100%;height:50px;margin-top:14px;background:#fee500;color:#191919;border:0;font-weight:800">💬 친구에게도 ${what} 알려주기</button>`;
    // 2026-12-16 신년운세 결과 끝: 친구도 담고사고에서 운세를 보도록 권하는 버튼 (내 운세 결과는 보내지 않음 — 이름·생일·풀이 넣지 않음)
    const FX_INVITE = { title: "담고사고 2027 무료 운세", text: "담고사고에서 2027년 운세를 무료로 볼 수 있어요. 한번 보세요!", url: "https://damgosago.com/fortune.html" };
    const inviteBox = `<div class="fx-invite" style="margin-top:18px;text-align:center"><p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:var(--ink2);word-break:keep-all">친구도 담고사고에서 2027년 운세를 무료로 볼 수 있어요</p>
      <button type="button" class="btn btn-dark fx-invite-btn" style="width:100%;max-width:100%;height:auto;min-height:50px;padding:10px 14px;background:#fee500;color:#191919;border:0;font-weight:800;white-space:normal;word-break:keep-all">친구에게 무료 운세 알려주기</button>
      <p class="fx-invite-msg" hidden style="margin:10px 0 0;font-size:13px;color:var(--ink2)"></p>
      <p class="fx-invite-url" hidden style="margin:6px 0 0;padding:10px;border:1px dashed var(--line);border-radius:8px;font-size:14px;word-break:break-all;-webkit-user-select:all;user-select:all;-webkit-touch-callout:default">${FX_INVITE.url}</p></div>`;
    out.addEventListener("click", async (e) => {
      const ib = e.target.closest(".fx-invite-btn"); if (!ib) return;
      const box = ib.closest(".fx-invite"), msg = box.querySelector(".fx-invite-msg"), urlEl = box.querySelector(".fx-invite-url");
      const say = (t, showUrl) => { msg.textContent = t; msg.hidden = false; urlEl.hidden = !showUrl; };
      const inApp = /KAKAOTALK|NAVER\(inapp|NAVER|Line\/|Instagram|FBAN|FBAV|DaumApps|everytimeApp/i.test(navigator.userAgent);  // 앱 안 브라우저는 공유 창이 없거나 불안정 → 주소 복사
      if (navigator.share && !inApp) {
        try { await navigator.share(FX_INVITE); return; }
        catch (err) { if (err && err.name === "AbortError") return; }  // 공유 창을 닫음 → 조용히
      }
      let ok = false;
      try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(FX_INVITE.url); ok = true; } } catch (err) {}
      if (!ok) try { const ta = document.createElement("textarea"); ta.value = FX_INVITE.url; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, ta.value.length); ok = document.execCommand("copy"); ta.remove(); } catch (err) {}
      if (ok) say("주소를 복사했어요. 친구에게 붙여 넣어 보내 주세요", false);
      else say("아래 주소를 길게 눌러 복사해서 친구에게 보내 주세요", true);
    });
    out.addEventListener("click", async (e) => {
      const b = e.target.closest(".fx-share"); if (!b) return;
      const url = location.origin + "/fortune.html" + (kind === "today" ? "?tab=today" : ""), text = kind === "today" ? "오늘의 운세 봤는데 너무 잘 맞아! 사주로 풀어 주는 무료 운세, 너도 봐 봐 🔮" : "2027년 신년운세 사주풀이 봤는데 소름… 무료니까 너도 꼭 봐 봐 🔮";
      try { if (navigator.share) { await navigator.share({ title: "담고사고 무료 운세", text, url }); return; } } catch (err) { if (err && err.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(text + " " + url); alert("링크를 복사했어요. 카카오톡·문자에 붙여 넣어 친구에게 보내 주세요!"); } catch (err) { prompt("아래 링크를 복사해서 보내 주세요.", url); }
    });
    const render = (d) => {
      if (kind === "year") { const y = d.year;
        out.innerHTML = `<div class="card">${head(d, "2027년 정미년 운세")}${sajuBox(d)}${y.tg ? sec(`🔥 2027년 정미년(丁未)은 나에게 ‘${y.tg}’의 해`, y.tgText) : ""}${y.calc ? `<div class="fx-sec"><h3>⚡ 2027년 기운이 나와 맞나요?</h3><p>${esc(y.calc.stemFit)}</p><p style="margin-top:6px">${esc(y.calc.brFit)}</p>${y.calc.rels.map((x) => `<p style="margin-top:6px">${esc(x)}</p>`).join("")}</div>` : ""}${sec("🌟 2027년 총운", y.total)}${sec("🌱 상반기 (1~6월)", y.first_half)}${sec("🍂 하반기 (7~12월)", y.second_half)}${y.sijinText ? sec("🕰 태어난 시각으로 본 올해", y.sijinText) : ""}${sec("💰 재물운", y.money)}${sec("💼 직장·사업운", y.work)}${sec("💕 애정운", y.love)}${sec("🏠 가족운", y.family)}${sec("🤝 대인관계·귀인", y.people)}${sec("💪 건강운", y.health)}${sec("📚 학업·시험·자격증", y.study)}${sec("📄 이사·문서·계약", y.move)}${sec("🗝 운을 여는 법", y.luck)}
          <div class="fx-sec"><h3>📅 월별 운세 (사주 계산)</h3>${(y.calc ? y.calc.months : []).map((m, i) => `<div style="margin:0 0 10px;padding:10px 12px;border-radius:10px;background:${m.fit === "좋음" ? "#effaf1" : m.fit === "조심" ? "#fff1f0" : "#f7f5f1"}"><span style="font-size:12px;font-weight:800;color:${m.fit === "좋음" ? "#1e8e3e" : m.fit === "조심" ? "#d93025" : "#777"}">${m.fit}</span><p style="font-size:14px;margin:4px 0 0">${esc(m.text).replace(/^(\d+월)/, "<b>$1</b>")}</p>${y.months && y.months[i] ? `<p class="muted" style="font-size:13px;margin:4px 0 0">${esc(String(y.months[i]).replace(/^\d+월\s*·\s*/, ""))}</p>` : ""}</div>`).join("")}<p class="muted" style="font-size:13px;margin-top:6px">좋은 달 ${(y.good || []).join("·")}월 · 조심할 달 ${(y.bad || []).join("·")}월</p></div>
          <div class="fx-sec"><h3>🍀 올해의 행운</h3><p>색 ${esc(y.lucky.color)} · 숫자 ${y.lucky.number} · 방향 ${esc(y.lucky.dir)}</p></div><div class="fx-hope">${esc(y.hope)}</div>${inviteBox}</div>`; }
      else if (kind === "today") { const t = d.today;
        out.innerHTML = `<div class="card">${head(d, "오늘의 운세")}<p class="muted" style="font-size:13px;margin:8px 0 0">${esc(d.date)}</p>
          <div style="margin:10px 0 4px;font-size:15px">오늘의 운 점수 <b style="font-size:26px;color:var(--accent)">${t.score}</b>점</div>${t.iljin ? sec(`📅 오늘은 ${t.iljin} · 나에게 ‘${t.tg}’의 날`, t.tgText) : ""}${t.advice ? `<div class="fx-sec"><h3>⚡ 오늘 기운이 나와 맞나요?</h3><p>${esc(t.advice.fitText)}</p>${t.advice.rels.map((x) => `<p style="margin-top:6px">${esc(x)}</p>`).join("")}</div>
          <div class="fx-sec" style="background:#effaf1;border-radius:10px;padding:12px 14px"><h3>✅ 오늘 하면 좋은 것</h3>${t.advice.do.map((x) => `<p>• ${esc(x)}</p>`).join("")}</div>
          <div class="fx-sec" style="background:#fff1f0;border-radius:10px;padding:12px 14px"><h3>⛔ 오늘 피해야 할 것</h3>${t.advice.avoid.map((x) => `<p>• ${esc(x)}</p>`).join("")}</div>
          ${sec("🛠 이렇게 하면 돼요", t.advice.how)}` : ""}${sec("🌟 총운", t.total)}${t.morning ? `<div class="fx-sec"><h3>🕰 시간대별 흐름</h3><p><b>오전</b> · ${esc(t.morning)}</p><p style="margin-top:6px"><b>오후</b> · ${esc(t.afternoon || "")}</p><p style="margin-top:6px"><b>저녁</b> · ${esc(t.evening || "")}</p></div>` : ""}${sec("💰 금전운", t.money)}${sec("💕 애정운", t.love)}${sec("🤝 대인관계·귀인", t.people)}${sec("💼 직장·학업·사업", t.work)}${sec("💪 건강운", t.health)}${sec("⚠️ 오늘 조심할 점", t.caution)}${sec("🗝 오늘 운을 높이는 행동", t.tip)}${sec("✨ 별자리 한마디", t.star)}${sec("🎁 행운의 물건", t.item)}
          <div class="fx-sec"><h3>🍀 오늘의 행운</h3><p>색 ${esc(t.lucky.color)} · 숫자 ${t.lucky.number} · 방향 ${esc(t.lucky.dir)}</p></div><div class="fx-hope">${esc(t.hope)}</div>${shareBtn("오늘의 운세")}
          <p class="muted" style="font-size:12px;margin-top:10px">오늘의 운세는 매일 자정에 새로 바뀌어요. 내일도 보러 오세요!</p>${fxPushBox(d.push)}${sajuBox(d)}</div>`; }
      else { out.innerHTML = `<div class="card">${head(d, "이번 주 로또 번호 5줄")}
          <div style="margin-top:12px">${d.lines.map((l, i) => `<div style="display:flex;align-items:center;gap:4px;margin:6px 0"><b style="width:22px">${String.fromCharCode(65 + i)}</b>${l.map((n) => `<span class="fx-ball" style="background:${ballC(n)}">${n}</span>`).join("")}</div>`).join("")}</div>
          <div class="fx-sec"><h3>🔥 최근 100회 많이 나온 번호</h3><p>${d.hot.map((n) => `<span class="fx-ball" style="background:${ballC(n)};width:30px;height:30px;font-size:13px">${n}</span>`).join("")}</p></div>
          <p class="muted" style="font-size:12px;margin-top:12px;line-height:1.6">역대 1~${d.lastDraw}회 당첨번호의 출현 빈도와 최근 100회 흐름을 AI가 분석해, 번호 합·홀짝 균형까지 맞춰 골랐어요. 같은 주에는 같은 번호가 나오고, 매주 일요일에 새 번호로 바뀌어요.<br>로또는 매 회 모든 번호가 뽑힐 확률이 같아 당첨을 보장하지 않아요. 구매는 만 19세 이상만 가능해요.</p></div>`; }
      $("#fx-edit")?.addEventListener("click", () => showForm(d.profile));
    };
    const hl = (h) => `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시`;
    const fxPushBox = (h) => `<div id="fx-push" style="margin-top:16px;padding:14px;border:1px dashed var(--line);border-radius:12px">
      <b>⏰ 매일 오늘의 운세 알림</b>${h != null ? `<p style="margin:6px 0 0">매일 <b>${hl(h)}</b>에 이 기기로 알려드리고 있어요.</p>` : `<p class="muted" style="margin:6px 0 0;font-size:13px">원하는 시각을 고르면 매일 그 시각에 알림이 와요.</p>`}
      <div style="display:flex;gap:8px;margin-top:10px"><select id="fx-hour" style="flex:1;height:44px;border:1px solid var(--line);border-radius:10px;padding:0 10px;font-size:15px">${Array.from({ length: 18 }, (_, i) => i + 6).map((x) => `<option value="${x}"${x === (h ?? 8) ? " selected" : ""}>${hl(x)}</option>`).join("")}</select>
      <button type="button" id="fx-push-on" class="btn btn-dark sm" style="white-space:nowrap">${h != null ? "시간 바꾸기" : "🔔 알림 받기"}</button></div>${h != null ? `<button type="button" id="fx-push-off" class="link-btn" style="font-size:12px;margin-top:8px">알림 끄기</button>` : ""}</div>`;
    out.addEventListener("click", async (e) => {
      if (e.target.id === "fx-push-off") { const r = await api("/fortune", { token: token(), kind: "push", hour: -1 }); alert(r.d.message || "처리하지 못했어요."); return load(); }
      if (e.target.id !== "fx-push-on") return;
      const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
      if (!pushSupported()) return alert(isIos ? "아이폰은 사파리 ‘공유 › 홈 화면에 추가’로 담고사고 앱을 설치한 뒤, 앱에서 알림을 켤 수 있어요." : "이 브라우저는 알림을 지원하지 않아요. 크롬에서 열거나 앱을 설치해 주세요.");
      e.target.disabled = true;
      try {
        if (await Notification.requestPermission() !== "granted") { alert("알림이 차단되어 있어요. 브라우저 설정에서 이 사이트의 알림을 허용해 주세요."); return; }
        const k = await api("/push/key", {}); if (!k.ok) return alert(k.d.message);
        const reg = await navigator.serviceWorker.ready;
        const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64toU8(k.d.key) }));
        const r = await api("/fortune", { token: token(), kind: "push", hour: +$("#fx-hour").value, sub: sub.toJSON() });
        alert(r.d.message || "알림을 켜지 못했어요."); if (r.d.ok) load();
      } finally { e.target.disabled = false; }
    });
    const showForm = (p) => { $("#fx-profile").hidden = false; out.innerHTML = ""; const nt = $("#fx-note") || $("#fx-profile").insertAdjacentElement("afterbegin", Object.assign(document.createElement("p"), { id: "fx-note", style: "margin:0 0 10px;padding:10px 12px;border-radius:10px;background:#fff7e6;font-size:13px;line-height:1.6" })); nt.innerHTML = p ? "⚠️ 운세 정보는 <b>처음 저장한 뒤 7일 안에 한 번만</b> 고칠 수 있어요. 잘못 넣은 경우에만 고쳐 주세요. 가족·친구 운세는 ‘친구에게 알려주기’로 보내 주세요." : "📌 본인 정보를 넣어 주세요. 저장한 뒤에는 <b>7일 안에 한 번만</b> 고칠 수 있어요."; if (p) { $("#fx-name").value = p.name || ""; const lu = p.cal === "lunar" && p.lunar; if ($("#fx-cal")) $("#fx-cal").value = lu ? "lunar" : "solar"; $("#fx-birth").value = lu ? p.lunar.slice(0, 10) : p.birth || ""; if ($("#fx-leap")) $("#fx-leap").checked = lu && /윤달/.test(p.lunar); $("#fx-time").value = p.time || ""; leapSync(); } else if (member()?.name) $("#fx-name").value = member().name; };
    const leapSync = () => { const r = $("#fx-leap-row"); if (r) r.style.display = $("#fx-cal")?.value === "lunar" ? "flex" : "none"; };
    if ($("#fx-cal")) { $("#fx-cal").addEventListener("change", leapSync); leapSync(); }
    const load = async () => {
      $$(".fx-tab").forEach((b) => b.classList.toggle("on", b.dataset.k === kind));
      if (!token()) { $("#fx-login").hidden = false; try { sessionStorage.setItem("login_back", location.href); } catch (e) {} return; }  // 로그인하면 이 운세 화면으로 돌아옴
      out.innerHTML = `<div class="card" style="text-align:center;padding:30px">🔮 운세를 풀어 보는 중이에요…</div>`;
      const r = await api("/fortune", { token: token(), kind });
      if (r.d.login) { store.set("tk", ""); window.__tkNow = ""; store.set("user", null); out.innerHTML = ""; $("#fx-login").hidden = false; try { sessionStorage.setItem("login_back", location.href); } catch (e) {} return; }
      if (r.d.need === "profile") return showForm(null);
      if (!r.d.ok) { out.innerHTML = `<div class="card">${esc(r.d.message || "잠시 후 다시 봐 주세요.")}</div>`; return; }
      $("#fx-profile").hidden = true; render(r.d);
    };
    $$(".fx-tab").forEach((b) => b.addEventListener("click", () => { kind = b.dataset.k; history.replaceState(null, "", "?tab=" + kind); if ($("#fx-profile").hidden) load(); else $$(".fx-tab").forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#fx-profile").addEventListener("submit", async () => {
      if (!$("#fx-name").value.trim()) return alert("이름을 입력해 주세요.");
      if (!$("#fx-birth").value) return alert("생년월일을 입력해 주세요.");
      if (!$("#fx-agree").checked) return alert("운세 정보 저장에 동의해 주세요.");
      const r = await api("/fortune", { token: token(), kind: "profile", name: $("#fx-name").value, birth: $("#fx-birth").value, time: $("#fx-time").value, cal: $("#fx-cal")?.value || "solar", leap: !!$("#fx-leap")?.checked, agree: true });
      if (!r.d.ok) return alert(r.d.message || "저장하지 못했어요."); load();
    });
    load();
    const standalone = matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    if (!standalone) out.insertAdjacentHTML("afterend", `<div class="card" id="fx-app" style="display:flex;align-items:center;gap:12px;margin-top:14px"><img src="${ROOT}icons/icon-192.png?v=3" alt="담고사고 앱" width="56" height="56" style="border-radius:14px;flex:none"><div style="flex:1;min-width:0"><b>담고사고 앱 설치</b><div class="muted" style="font-size:13px">홈 화면에서 바로 운세 보고, 알림도 받아요</div></div><a href="#" class="install-link btn btn-dark sm" style="white-space:nowrap">설치</a></div>`);
  }
  async function initJoin() {  // 아이디 가입 페이지 (join.html) — 이름·전화·주소 필수 (2026-12-13)
    const f = $("#pw-join"); if (!f) return;
    if (member()) { location.replace("login.html"); return; }
    const v = (n) => (f.querySelector(`[name=${n}]`)?.value || "").trim();
    $("#j-phone").addEventListener("input", (e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 11); e.target.value = d.length > 7 ? d.slice(0, 3) + "-" + d.slice(3, d.length - 4) + "-" + d.slice(-4) : d.length > 3 ? d.slice(0, 3) + "-" + d.slice(3) : d; });
    $("#find-addr").onclick = () => {
      if (typeof daum === "undefined" || !daum.Postcode) { alert("주소 검색을 불러오지 못했어요. 새로고침 후 다시 눌러 주세요."); return; }
      let lay = $("#addr-layer");
      if (!lay) {
        lay = document.createElement("div"); lay.id = "addr-layer";
        lay.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center";
        lay.innerHTML = `<div style="background:#fff;width:min(500px,94vw);height:min(560px,86vh);border-radius:10px;overflow:hidden;display:flex;flex-direction:column"><div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #eee"><b>주소 찾기</b><button type="button" id="addr-close" style="border:0;background:none;font-size:22px;cursor:pointer" aria-label="닫기">×</button></div><div id="addr-embed" style="flex:1"></div></div>`;
        document.body.appendChild(lay);
        lay.addEventListener("click", (e) => { if (e.target === lay || e.target.id === "addr-close") lay.style.display = "none"; });
      }
      lay.style.display = "flex"; $("#addr-embed").innerHTML = "";
      new daum.Postcode({ width: "100%", height: "100%", oncomplete: (d) => { $("#zip").value = d.zonecode; $("#addr1").value = d.roadAddress || d.jibunAddress; lay.style.display = "none"; $("#addr2").focus(); } }).embed($("#addr-embed"));
    };
    // 아이디 중복확인 · 휴대폰 인증 (2026-12-13)
    let idOk = "", vtoken = "", vPhone = "";
    const msg = (el, t, ok) => { el.textContent = t; el.style.color = ok ? "#0a7d3b" : "#d6336c"; };
    $("#j-id").addEventListener("input", () => { idOk = ""; msg($("#id-msg"), "", true); });
    $("#id-check").onclick = async () => {
      const r = await api("/auth/id-check", { id: v("id") });
      msg($("#id-msg"), r.d.message || "확인하지 못했어요.", r.d.available); idOk = r.d.available ? v("id").toLowerCase() : "";
    };
    let smsOn = false;
    if (API) fetch(API + "/health").then((r) => r.json()).then((h) => { smsOn = !!h?.sms; if (smsOn && !vtoken) $("#sms-send").hidden = false; }).catch(() => {});
    $("#j-phone").addEventListener("input", () => { if (vPhone && vPhone !== v("phone").replace(/\D/g, "")) { vtoken = ""; vPhone = ""; msg($("#sms-msg"), "번호가 바뀌어 다시 인증해 주세요.", false); } });
    $("#sms-send").onclick = async () => {
      if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(v("phone"))) { alert("휴대전화번호를 정확히 입력해 주세요."); return $("#j-phone").focus(); }
      const b = $("#sms-send"); b.disabled = true;
      const r = await api("/auth/sms-send", { phone: v("phone") });
      msg($("#sms-msg"), r.d.message || "문자를 보내지 못했어요.", r.d.ok);
      if (r.d.ok) { $("#sms-row").hidden = false; $("#sms-code").focus(); b.textContent = "다시 받기"; }
      setTimeout(() => (b.disabled = false), 30000);
    };
    $("#sms-ok").onclick = async () => {
      const r = await api("/auth/sms-verify", { phone: v("phone"), code: $("#sms-code").value });
      msg($("#sms-msg"), r.d.message || "확인하지 못했어요.", r.d.ok);
      if (r.d.ok) { vtoken = r.d.vtoken; vPhone = v("phone").replace(/\D/g, ""); $("#sms-row").hidden = true; $("#sms-send").hidden = true; $("#j-phone").readOnly = true; }
    };
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); const bt = f.querySelector("button[type=submit]");
      const need = [["id", "아이디를"], ["pw", "비밀번호를"], ["pw2", "비밀번호 확인을"], ["name", "이름을"], ["phone", "휴대전화번호를"]].find(([n]) => !v(n));
      if (need) { alert(need[1] + " 입력해 주세요."); return $("#j-" + need[0]).focus(); }
      if (idOk !== v("id").toLowerCase()) { alert("아이디 ‘중복확인’을 눌러 주세요."); return $("#id-check").focus(); }
      if (v("pw") !== v("pw2")) { alert("비밀번호 확인이 맞지 않아요."); return $("#j-pw2").focus(); }
      if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(v("phone"))) { alert("휴대전화번호를 정확히 입력해 주세요."); return $("#j-phone").focus(); }
      if (smsOn && !vtoken) { alert("휴대폰 ‘인증번호 받기’로 인증해 주세요."); return $("#sms-send").focus(); }
      if (!$("#zip").value || !$("#addr1").value) { alert("‘주소 찾기’로 주소를 입력해 주세요."); return $("#find-addr").focus(); }
      if (!$("#addr2").value.trim()) { alert("상세 주소(동·호수)를 입력해 주세요."); return $("#addr2").focus(); }
      if (!$("#age14").checked) { alert("만 14세 이상 및 약관 동의에 체크해 주세요."); return $("#age14").focus(); }
      bt.disabled = true;
      const addr = { name: v("name"), phone: v("phone"), zip: $("#zip").value, addr1: $("#addr1").value, addr2: $("#addr2").value.trim() };
      const r = await api("/auth/pw-join", { id: v("id"), pw: f.querySelector("[name=pw]").value, name: v("name"), phone: v("phone"), addr, age14: true, vtoken });
      bt.disabled = false;
      if (!r.ok) return alert(r.d.message || "가입하지 못했어요.");
      store.set("addr", addr);
      location.hash = "login=" + r.d.token + "&new=1"; await handleLoginHash(); location.replace("login.html");
    });
  }
  async function initLogin() {
    const box = $("#login-box");
    if (!box) return;
    const showJoin = (on) => { const lp = $("#login-pane"), jp = $("#join-pane"); if (!lp || !jp) return; lp.hidden = on; jp.hidden = !on; const t = $("#login-title"); if (t) t.textContent = on ? "간편 회원가입" : "로그인"; };
    $("#go-join")?.addEventListener("click", (e) => { e.preventDefault(); showJoin(true); });
    $("#go-login")?.addEventListener("click", (e) => { e.preventDefault(); showJoin(false); });
    if (location.hash === "#join" || new URLSearchParams(location.search).get("join") === "1" || sessionStorage.getItem("show_join") === "1") { sessionStorage.removeItem("show_join"); showJoin(true); }
    const pwDone = async (r) => { location.hash = "login=" + r.d.token + (r.d.new ? "&new=1" : ""); await handleLoginHash(); location.reload(); };  // 아이디·비밀번호 (2026-12-13)
    $("#pw-login")?.addEventListener("submit", async (e) => { e.preventDefault(); const f = e.target, bt = f.querySelector("button"); bt.disabled = true;
      const r = await api("/auth/pw-login", { id: f.querySelector('[name=id]').value, pw: f.querySelector('[name=pw]').value }); bt.disabled = false; if (!r.ok) return alert(r.d.message || "로그인하지 못했어요."); await pwDone(r); });
    const health = API ? await fetch(API + "/health").then((r) => r.json()).catch(() => null) : null;
    $$(".sns-btn").forEach((a) => {
      const p = a.dataset.provider;
      if (health?.login?.[p]) {
        const join = a.dataset.mode !== "login";  // 2026-12-13 로그인과 간편 회원가입을 나눔: 로그인은 동의 없이, 가입은 14세·약관 동의 필수
        a.addEventListener("click", () => { try { localStorage.setItem("last_sns", p); } catch (e) {} });  // 최근 로그인 표시 (2026-12-13)
        a.addEventListener("click", () => {  // 2026-12-14 아이폰·안드로이드 앱: 로그인 창이 따로 열려도 앱이 결과를 받아 가게 (일회용 번호)
          const n = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
          try { localStorage.setItem("login_nonce", JSON.stringify({ n, at: Date.now() })); } catch (e) {}
          a.href = a.href.replace(/&nonce=[0-9a-f]+/, "") + "&nonce=" + n;
        });
        if (a.dataset.mode === "login" && (() => { try { return localStorage.getItem("last_sns") === p; } catch (e) { return false; } })()) { a.style.position = "relative"; a.insertAdjacentHTML("beforeend", `<span style="position:absolute;top:-9px;right:10px;background:#222;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px">최근 로그인</span>`); }
        a.href = API + "/auth/start?provider=" + p + (join ? "&age14=1" : "&mode=login") + "&return=" + encodeURIComponent(location.href.split("#")[0].split("?")[0]);
        if (join) a.addEventListener("click", (e) => { const c = $("#age14"); if (c && !c.checked) { e.preventDefault(); alert("만 14세 이상 및 약관 동의에 체크해 주세요."); c.focus(); } });
        // 2026-12-15 구글은 카톡·네이버앱·인스타 안 브라우저에서 로그인을 막음(403 disallowed_useragent) → 크롬·사파리로 넘겨서 바로 이어서 로그인
        if (p === "google") a.addEventListener("click", (e) => {
          if (e.defaultPrevented) return;
          const ua = navigator.userAgent;
          if (!/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|; wv\)/i.test(ua)) return;
          e.preventDefault();
          const u = new URL(location.href.split("#")[0]); u.searchParams.set("go", "google"); u.searchParams.set("gm", join ? "join" : "login");
          if (/KAKAOTALK/i.test(ua)) { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(u.href); return; }
          if (/android/i.test(ua)) { location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.href)};end`; return; }
          alert("구글 로그인은 이 앱 안에서는 안 돼요.\n오른쪽 위(또는 아래) ⋯ 버튼 → 'Safari로 열기'를 누른 뒤 다시 눌러 주세요.\n네이버·카카오 로그인은 여기서 바로 돼요.");
        });
      }
      else { a.classList.add("off"); a.onclick = (e) => { e.preventDefault(); alert("간편 로그인을 준비하고 있어요. 지금은 회원가입 없이 바로 주문하실 수 있어요."); }; }
    });
    // 2026-12-15 앱 안 브라우저에서 크롬·사파리로 넘어온 경우(?go=google): 구글 로그인을 바로 이어서 (가입 동의는 앞 화면에서 이미 체크)
    { const sp = new URLSearchParams(location.search); if (sp.get("go") === "google" && !token()) { const g = $(`.sns-btn.google[data-mode="${sp.get("gm") === "join" ? "join" : "login"}"]`) || $(".sns-btn.google"); if (g && /auth\/start/.test(g.href)) { history.replaceState(null, "", location.pathname); let h = g.href; if (sp.get("gm") === "join" && !/age14=1/.test(h)) h += "&age14=1"; location.href = h; return; } } }
    const ref = document.referrer;
    if (ref && ref.startsWith(location.origin) && !/login\.html/.test(ref)) sessionStorage.setItem("login_back", ref);
    const u = member() && (await memberRefresh());
    if (!u) return;
    sessionStorage.removeItem("login_back");
    box.hidden = true;
    const me = $("#me-box"); me.hidden = false;
    const NAME = { naver: "네이버", kakao: "카카오", google: "구글", id: "아이디" };
    me.innerHTML = `<div class="me-head"><h2 style="margin:0">${esc(u.name || "회원")}님</h2><span class="me-badge">${NAME[u.provider] || ""} 로그인</span></div>
      <dl class="kv"><dt>이메일</dt><dd>${esc(u.email || "-")}</dd><dt>연락처</dt><dd>${esc(u.phone || "-")}</dd>
      <dt>배송지</dt><dd>${u.addr ? `${esc(u.addr.name || "")} · [${esc(u.addr.zip || "")}] ${esc(u.addr.addr1 || "")} ${esc(u.addr.addr2 || "")}` : "첫 주문 때 ‘배송지 저장’을 선택하면 자동으로 채워져요"}</dd>
      <dt>가입일</dt><dd>${date(u.joinedAt)}</dd></dl>
      <div class="act-row" style="margin-top:18px"><a class="btn btn-dark sm" href="orders.html">내 주문 ${u.orderCount ? u.orderCount + "건" : ""}</a><a class="btn btn-line sm" href="wish.html">찜한 상품</a><button class="btn btn-line sm" id="logout">로그아웃</button></div>
      <p style="margin-top:22px;font-size:13px"><button class="link-btn" id="withdraw">회원 탈퇴</button></p>`;
    $("#withdraw").onclick = async () => {
      if (!confirm("탈퇴하면 회원 정보(찜·배송지·회원 할인)가 바로 삭제돼요. 주문 기록은 법에 따라 5년 보관돼요. 탈퇴할까요?")) return;
      const r = await api("/me/delete", { token: token() }); alert(r.d.message || "처리하지 못했어요.");
      if (r.ok) { store.set("tk", ""); store.set("user", null); location.reload(); }
    };
    $("#logout").onclick = async () => { await api("/auth/logout", { token: token() }); store.set("tk", ""); store.set("user", null); location.reload(); };
  }

  // ── 웹 푸시 알림 켜기 (무료) ──
  const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && location.protocol === "https:";
  const b64toU8 = (s) => { const b = atob((s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
  async function enablePush(phone, path = "/push/subscribe") {
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!pushSupported()) { alert(isIos ? "아이폰은 사파리 ‘공유 › 홈 화면에 추가’로 앱을 설치한 뒤, 앱에서 알림을 켤 수 있어요." : "이 브라우저는 알림을 지원하지 않아요. 크롬이나 앱 설치 후 이용해 주세요."); return false; }
    if (await Notification.requestPermission() !== "granted") { alert("알림이 차단되어 있어요. 브라우저 설정에서 이 사이트의 알림을 허용해 주세요."); return false; }
    const k = await api("/push/key", {});
    if (!k.ok) { alert(k.d.message); return false; }
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64toU8(k.d.key) }));
    const r = await api(path, { sub: sub.toJSON(), phone });
    alert(r.d.message || (r.ok ? "알림이 켜졌어요." : "알림을 켜지 못했어요."));
    if (r.ok) store.set("push_on", [...new Set([...store.get("push_on", []), digits(phone)])]);
    return r.ok;
  }
  const pushBtn = (phone, label = "이 기기로 알림 받기") => store.get("push_on", []).includes(digits(phone)) ? `<p class="muted" style="margin-top:10px">🔔 이 기기로 알림을 받고 있어요.</p>`
    : `<button class="btn btn-line sm push-on" data-phone="${esc(phone)}" style="margin-top:12px">🔔 ${label}</button>`;
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".push-on"); if (!b) return;
    b.disabled = true; if (await enablePush(b.dataset.phone)) b.outerHTML = `<p class="muted" style="margin-top:10px">🔔 이 기기로 알림을 받고 있어요.</p>`; else b.disabled = false;
  });

  // 목록·검색용 가벼운 색인 (idx/카테고리.json): 카테고리 화면은 그 카테고리만, 검색은 전체를 나눠 받음
  const IDX = {};
  const toP = (d) => d.items.map((r) => { const c = d.cats[r[6]] || ["", ""];
    return { id: r[0], name: r[1], price: r[2], normal_price: r[3] || r[2], image: r[4], brand: r[5], category: c[0], category_name: c[1], soldout: !!r[7], badge: r[8], tags: r[9] || "", shipping_fee: r[10] || 0, mq: r[11] || 1 }; });
  const loadCat = (slug) => (IDX[slug] = IDX[slug] || fetch(`${ROOT}idx/${slug}.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : { items: [], cats: [] })).then(toP).catch(() => []));
  let ALL = null;
  async function loadProducts(cat) {
    if (cat) return loadCat(cat);
    if (!ALL) ALL = fetch(ROOT + "idx/list.json", { cache: "no-cache" }).then((r) => r.json()).then((L) => Promise.all(L.map(loadCat))).then((a) => a.flat());
    return ALL;
  }
  // 장바구니·결제용 상품 상세 정보 (옵션·수량 할인): 필요한 상품만 p/상품번호.json
  const PCACHE = {};
  async function productFull(id) {
    if (!PCACHE[id]) PCACHE[id] = fetch(ROOT + "p/" + encodeURIComponent(id) + ".json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    return PCACHE[id];
  }
  // 상품 DB 모드(config catalog_api=true): 상품을 서버에서 필요한 만큼만 받아옴 (100만 개용)
  const DBMODE = !!(CFG.catalog_api && API);
  async function apiGet(path) {  // 서버가 잠깐 바쁠 때(5xx·연결 끊김) 두 번 더 시도 (2026-11-27)
    for (const wait of [0, 900, 2200]) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      try { const r = await fetch(API + path); if (r.ok) return await r.json(); if (r.status < 500 && r.status !== 429) return null; } catch (e) {}
    }
    return null;
  }
  async function getProducts(ids) {
    if (!DBMODE) return (await Promise.all([...new Set(ids)].map(productFull))).filter(Boolean);
    return (await Promise.all([...new Set(ids)].map((id) => apiGet("/catalog/item?id=" + encodeURIComponent(id))))).filter(Boolean);
  }
  const productHref = (id) => `${ROOT}product/${encodeURIComponent(id)}.html`;  // 2026-12-13 모든 목록 링크를 검색엔진용 주소 하나로 (item?id= 주소는 서버가 이 주소로 301)

  // 수량 할인: 같은 상품을 n개(옵션 달라도 합산) 사면 개당 가격 qt[n-1] (11개 이상은 마지막 값)
  const unitFor = (p, n) => (p.qt && p.qt.length ? p.qt[Math.min(Math.max(n, 1), p.qt.length) - 1] : Number(p.price));
  // 로그인 회원 추가 즉시 할인: 금액은 서버가 계산 (결제 확인과 같은 계산)
  let mq = { key: "", disc: 0 };
  async function memberQuote(cart) {
    const key = JSON.stringify(cart.map((x) => [x.id, x.qty, x.opt]));
    if (mq.key !== key) { const r = await api("/member/quote", { token: token(), items: cart.map((x) => ({ id: x.id, qty: x.qty, opt: x.opt })) }); mq = { key, disc: r.ok ? r.d.discount || 0 : 0 }; }
    return mq.disc;
  }
  const memberPct = () => (CFG.member_rate ? Math.round(CFG.member_rate * 100) : 0);
  // 간편 로그인이 실제로 켜져 있을 때만 '로그인하면 할인' 안내 (세션마다 한 번 확인)
  async function loginOn() {
    let v = sessionStorage.getItem("login_on");
    if (v == null) {
      const h = API ? await fetch(API + "/health").then((r) => r.json()).catch(() => null) : null;
      v = h?.login && Object.values(h.login).some(Boolean) ? "1" : "0";
      try { sessionStorage.setItem("login_on", v); } catch (e) {}
    }
    return v === "1";
  }
  // 배송비 (서버 worker.js shipFor 와 같은 규칙): sn=0 → 같은 상품 주문당 1번, sn=N → N개마다
  const shipFor = (p, units) => { const fee = +p.shipping_fee || 0, sn = +p.sn || 0; return !fee || units <= 0 ? 0 : sn ? fee * Math.ceil(units / sn) : fee; };
  // 제주·도서산간 추가 배송비 (서버 worker/region.js 와 같은 규칙)
  function regionFee(zip, addr) {
    const rule = CFG.remote_ship; if (!rule) return { fee: 0, label: "" };
    const z = parseInt(String(zip || "").replace(/\D/g, "")) || 0, a = String(addr || "");
    const inR = (rs) => (rs || []).some(([lo, hi]) => z >= lo && z <= hi);
    const island = inR(rule.island_zip) || (rule.island_words || []).some((w) => a.includes(w));
    const jeju = inR(rule.jeju_zip) || /^제주/.test(a.trim());
    if (jeju && /추자|우도|가파|마라/.test(a)) return { fee: rule.jeju + rule.island, label: "제주 섬 지역" };
    if (jeju) return { fee: rule.jeju, label: "제주" };
    if (island) return { fee: rule.island, label: "도서산간" };
    return { fee: 0, label: "" };
  }
  // 2026-12-14 상품별 도매처 제주(jf)·도서산간(xf) 추가 배송비 (서버 region.js regionFeeFor 와 같은 규칙)
  function regionFeeFor(zip, addr, prods) {
    const r = regionFee(zip, addr); if (!r.fee) return r;
    const k = r.label === "제주" ? "jf" : "xf"; let fee = 0, rest = false; const seen = new Set();
    for (const p of prods || []) { if (!p || seen.has(String(p.id))) continue; seen.add(String(p.id)); const own = k === "jf" ? +p.jf || 0 : +p.xf || +p.jf || 0; if (own > 0) fee += own; else rest = true; }
    if (rest || !seen.size) fee += r.fee;
    return { ...r, fee };
  }
  // 금액: 상품금액(옵션 추가금 포함) + 배송비(상품별 1회) − 쿠폰
  function calc(cart, products, discount) {
    const map = Object.fromEntries(products.map((p) => [p.id, p]));
    // 'N개부터 구매' 상품: 같은 상품(옵션 합산) 수량이 모자라면 마지막 줄 수량을 채움
    const tot = {}; cart.forEach((x) => (tot[x.id] = (tot[x.id] || 0) + x.qty));
    let fixed = false;
    Object.entries(tot).forEach(([id, n]) => { const mq = +(map[id]?.mq) || 1; if (n < mq) { const last = [...cart].reverse().find((x) => x.id === id); last.qty += mq - n; fixed = true; } });
    if (fixed) store.set("cart", cart);
    const isSold = (x) => map[x.id] && (map[x.id].soldout || (x.opt != null && map[x.id].options?.[x.opt]?.so));
    const soldout = cart.filter(isSold).map((x) => map[x.id].name);
    const qn = {};
    cart.filter((x) => map[x.id] && !isSold(x) && !x.offer).forEach((x) => (qn[x.id] = (qn[x.id] || 0) + x.qty));
    const lines = cart.filter((x) => map[x.id] && !isSold(x)).map((x) => {
      const p = map[x.id], o = x.opt != null && p.options ? p.options[x.opt] : null;
      const list = unitFor(p, qn[x.id] || x.qty) + (o ? o.add : 0), list1 = unitFor(p, 1) + (o ? o.add : 0);
      return { ...p, qty: x.qty, opt: x.opt, price: x.offer_price || list, list, list1, offer: x.offer || "", optName: o ? o.v : "", ci: cart.indexOf(x) };
    });
    const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
    const units = {}, prodOf = {};
    lines.forEach((l) => { units[l.id] = (units[l.id] || 0) + l.qty * (+l.pk || 1); prodOf[l.id] = l; });
    const shipBy = Object.fromEntries(Object.keys(units).map((id) => [id, shipFor(prodOf[id], units[id])]));
    let shipping = Object.values(shipBy).reduce((a, b) => a + b, 0);
    lines.forEach((l) => (l.ship_total = shipBy[l.id]));
    if (CFG.free_shipping_over && subtotal >= CFG.free_shipping_over) shipping = 0;
    discount = Math.min(discount || 0, subtotal);
    return { lines, subtotal, shipping, discount, total: subtotal - discount + shipping, soldout };
  }

  // ── 상품 카드 ──
  function cardHTML(p) {
    const rate = p.normal_price > p.price ? Math.round((1 - p.price / p.normal_price) * 100) : 0;
    const wished = getWish().includes(p.id);
    return `<a class="p-card${p.soldout ? " is-soldout" : ""}" href="${productHref(p.id)}">
      <div class="p-thumb"><img src="${esc(p.th && API ? API + "/img/" + p.th : thumb(p.image, 400))}"${p.th && API ? ` data-orig="${esc(thumb(p.image, 400))}"` : ""} alt="${esc(p.name)}" loading="lazy" decoding="async">${p.badge ? `<span class="badge ${esc(p.badge)}">${esc(p.badge)}</span>` : ""}${(p.mq || 1) > 1 ? `<span class="bulk-tag">대량 ${p.mq}개부터</span>` : ""}${p.soldout ? `<span class="soldout-cover">일시품절</span>` : ""}
      <button class="wish-btn${wished ? " on" : ""}" data-wish="${esc(p.id)}" aria-label="찜하기">${HEART}</button></div>
      <div class="p-brand">${esc(p.brand || "")}</div><div class="p-name">${esc(p.name)}</div>
      ${(p.mq || 1) > 1 ? `<div class="p-price"><span>${p.mq}개 ${won(p.price * p.mq)}</span></div><div class="p-unit">개당 ${won(p.price)} · ${p.mq}개부터</div>`
        : `<div class="p-price">${rate ? `<span class="rate">${rate}%</span>` : ""}<span>${won(p.price)}</span>${rate ? `<del>${won(p.normal_price)}</del>` : ""}</div>`}
      <div class="p-ship">${p.shipping_fee ? "배송비 " + won(p.shipping_fee) : "무료배송"}</div></a>`;
  }
  // 상품 페이지 '함께 보면 좋은 상품': 카드 정보는 p/상품번호.json 에서 (페이지 용량 줄이기)
  document.querySelectorAll("[data-rel]").forEach(async (g) => {
    const ids = g.dataset.rel.split(",").filter(Boolean);
    const ps = (await Promise.all(ids.map((id) => fetch(`${ROOT}p/${encodeURIComponent(id)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)))).filter(Boolean);
    g.innerHTML = ps.map(cardHTML).join("");
  });
  // 메인 움직이는 배너: 4.5초마다 넘김, 화살표·멈춤·점·밀어서 넘기기
  (() => {
    const box = document.querySelector(".mb-box"); if (!box) return;
    const track = box.querySelector(".mb-track"), slides = [...track.children], n = slides.length;
    const cnt = box.querySelector(".mb-count b"), dots = [...box.querySelectorAll(".mb-dots button")], play = box.querySelector(".mb-play");
    let i = 0, timer = null, paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const go = (k) => {
      i = (k + n) % n; track.style.transform = `translateX(-${i * 100}%)`;
      slides.forEach((s, j) => { s.toggleAttribute("aria-hidden", j !== i); s.querySelectorAll("a").forEach(a => a.tabIndex = j === i ? 0 : -1); });
      if (cnt) cnt.textContent = i + 1; dots.forEach((d, j) => d.classList.toggle("on", j === i));
    };
    const start = () => { clearInterval(timer); if (!paused && n > 1) timer = setInterval(() => go(i + 1), 4500); };
    box.querySelector(".mb-prev")?.addEventListener("click", () => { go(i - 1); start(); });
    box.querySelector(".mb-next")?.addEventListener("click", () => { go(i + 1); start(); });
    dots.forEach((d, j) => d.addEventListener("click", () => { go(j); start(); }));
    play?.addEventListener("click", () => { paused = !paused; play.innerHTML = paused ? "&#9654;" : "&#10074;&#10074;"; play.setAttribute("aria-label", paused ? "자동 넘김 시작" : "자동 넘김 멈춤"); start(); });
    box.addEventListener("mouseenter", () => clearInterval(timer)); box.addEventListener("mouseleave", start);
    let x0 = null, moved = false;
    track.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; moved = false; clearInterval(timer); }, { passive: true });
    track.addEventListener("touchmove", (e) => { if (x0 !== null && Math.abs(e.touches[0].clientX - x0) > 10) moved = true; }, { passive: true });
    track.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1)); x0 = null; start(); });
    track.addEventListener("click", (e) => { if (moved) { e.preventDefault(); moved = false; } });
    document.addEventListener("visibilitychange", () => (document.hidden ? clearInterval(timer) : start()));
    if (paused && play) play.innerHTML = "&#9654;";
    start();
  })();
  // 카드 안 찜 버튼 (정적·동적 카드 공통)
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-wish]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    b.classList.toggle("on", toggleWish(b.dataset.wish));
    if ($("#listing")?.dataset.mode === "wish") initListing();
  });
  function markWished() { const w = getWish(); $$("[data-wish]").forEach((b) => b.classList.toggle("on", w.includes(b.dataset.wish))); }

  // ── 사진을 못 불러오면 대체 그림 ──
  document.addEventListener("error", (e) => {
    const t = e.target;
    if (t.tagName === "IMG" && !t.dataset.fb) {
      // 1차: 도매처 사진이 https로 안 열리는 경우(http 전용 서버) → 우리 서버가 대신 받아서 보여줌
      const src = t.getAttribute("src") || "";
      if (!t.dataset.px && API && /^(https?:)?\/\//.test(src) && !src.startsWith(API) && !src.includes("/img?u=")) {
        t.dataset.px = 1; t.removeAttribute("srcset");
        t.src = API + "/img?u=" + encodeURIComponent(src.replace(/^\/\//, "http://").replace(/^https:/, "http:"));
        return;
      }
      // 상세설명 사진이 도매처에서 지워졌으면: 회색 빈칸 대신 숨기고, 상세가 통째로 비면 대표 사진으로 대신 보여줌
      const dh = t.closest(".detail-html");
      if (dh) {
        t.dataset.fb = 1; t.style.display = "none";
        const left = [...dh.querySelectorAll("img")].some((x) => !x.dataset.fb), txt = dh.textContent.replace(/\s+/g, "").length;
        if (!left && txt < 20 && !dh.dataset.alt) {
          dh.dataset.alt = 1;
          const main = $("#main-img"), pics = [...new Set([main?.getAttribute("src"), ...$$(".gallery .thumbs button").map((b) => b.dataset.src)].filter((x) => x && !x.includes("noimg")))];
          dh.insertAdjacentHTML("beforeend", pics.map((u) => `<img src="${esc(u)}" alt="" loading="lazy" style="max-width:640px;width:100%;display:block;margin:0 auto 12px">`).join("") + `<p style="margin-top:12px;text-align:center">${esc($(".d-name")?.textContent || "")}</p>`);
        }
        return;
      }
      t.dataset.fb = 1; t.src = ROOT + "noimg.svg";
      // 목록·순위·자동완성에서는 사진 없는 상품을 아예 숨김 (상세 페이지만 대체 그림)
      const hide = t.closest(".grid .p-card, .pop-list li, .pop-grid li, .sg-item");
      if (hide) hide.style.display = "none";
      // 대표 사진이 안 뜨는 상품은 관리자에게 자동 신고 (같은 상품은 한 번만)
      const id = t.closest(".p-card")?.querySelector("[data-wish]")?.dataset.wish || (t.id === "main-img" && $("#buy")?.dataset.id);
      const sent = store.get("broken_sent", []);
      if (id && API && (!sent.includes(id) || hide)) { store.set("broken_sent", [...sent, id].slice(-200)); fetch(API + "/track/broken", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }), keepalive: true }).catch(() => {}); }
    }
  }, true);

  // ── 검색창 ──
  $$("form.search").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault();
    location.href = ROOT + "search.html?q=" + encodeURIComponent(f.querySelector("input").value.trim());
  }));

  // ── 검색 자동완성: 글자를 치면 맞는 상품을 바로 보여줌 ──
  $$("form.search").forEach((f) => {
    const inp = f.querySelector("input");
    inp.setAttribute("autocomplete", "off");
    const box = document.createElement("div");
    box.className = "suggest"; box.hidden = true; f.appendChild(box);
    new MutationObserver(() => f.closest(".head")?.classList.toggle("sg-open", !box.hidden)).observe(box, { attributes: true, attributeFilter: ["hidden"] });  // 2026-12-15 목록이 열린 동안 다른 줄 위에 보이게
    let timer = null, seq = 0, idx = -1;
    const hl = (name, words) => { let s = esc(name); words.forEach((w) => { if (w) s = s.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), (m) => `<b>${m}</b>`); }); return s; };
    const show = async () => {
      const q = inp.value.trim(), my = ++seq;
      if (q.length < 1) { box.hidden = true; return; }
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      let list;
      if (DBMODE) list = ((await apiGet("/catalog/list?" + new URLSearchParams({ q, size: 8 }))) || {}).items || [];
      else {
        const all = await loadProducts();
        list = all.filter((p) => !p.soldout && words.every((w) => (p.name + " " + (p.brand || "") + " " + (p.category_name || "") + " " + (p.tags || "")).toLowerCase().includes(w)))
          .sort((a, b) => (a.name.toLowerCase().includes(words[0]) ? 0 : 1) - (b.name.toLowerCase().includes(words[0]) ? 0 : 1) || a.price - b.price).slice(0, 8);
      }
      if (my !== seq) return;
      idx = -1;
      box.innerHTML = list.length ? list.map((p) => `<a class="sg-item" href="${productHref(p.id)}"><img src="${esc(thumb(p.image, 120))}" alt="" loading="lazy"><span class="sg-name">${hl(p.name, words)}</span><span class="sg-price">${won(p.qt?.length ? p.qt[0] : p.price)}</span></a>`).join("") +
        `<a class="sg-all" href="${ROOT}search.html?q=${encodeURIComponent(q)}">‘${esc(q)}’ 전체 검색 결과 보기 ›</a>` : `<div class="sg-none">맞는 상품이 없어요. 다른 단어로 찾아보세요.</div>`;
      box.hidden = false;
    };
    inp.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(show, DBMODE ? 200 : 60); });
    inp.addEventListener("focus", () => inp.value.trim() && show());
    inp.addEventListener("keydown", (e) => {
      const items = [...box.querySelectorAll("a")];
      if (box.hidden || !items.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); idx = (idx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; items.forEach((a, i) => a.classList.toggle("on", i === idx)); }
      else if (e.key === "Enter" && idx >= 0) { e.preventDefault(); location.href = items[idx].href; }
      else if (e.key === "Escape") box.hidden = true;
    });
    document.addEventListener("click", (e) => { if (!f.contains(e.target)) box.hidden = true; });
  });

  // 바닥 근처에 오면 계속 불러오기
  function watchBottom(el, fn) {
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && fn()), { rootMargin: "800px 0px" }).observe(el);
    else window.addEventListener("scroll", () => { if (el.getBoundingClientRect().top < innerHeight + 800) fn(); });
  }
  // ── 목록 (카테고리·검색·찜): 정렬 + 페이지 ──
  async function initListing() {
    const box = $("#listing");
    if (!box) return;
    const q = new URLSearchParams(location.search);
    const mode = box.dataset.mode, grid = $("#list-grid"), pager = $("#pager");
    let sort = q.get("sort") || "rec", page = Math.max(1, parseInt(q.get("page")) || 1);
    if (DBMODE && mode !== "wish") { const pfb = $(".price-filter"); if (pfb) pfb.hidden = true; return initListingDB(box, q, mode); }
    const all = mode === "wish" ? await getProducts(getWish()) : await loadProducts(mode === "cat" ? box.dataset.cat : "");
    let list = all;
    if (mode === "cat") list = all.filter((p) => p.category === box.dataset.cat);
    if (mode === "wish") { const w = getWish(); list = w.map((id) => all.find((p) => p.id === id)).filter(Boolean); }
    if (mode === "search") {
      const term = (q.get("q") || "").trim();
      const words = term.toLowerCase().split(/\s+/).filter(Boolean);
      const si = $(".search input"); if (si) si.value = term;
      list = all.filter((p) => words.every((w) => (p.name + " " + p.category_name + " " + (p.brand || "") + " " + (p.summary || "") + " " + (p.tags || "")).toLowerCase().includes(w)));
      $("#list-title").firstChild.textContent = term ? `‘${term}’ 검색 결과` : "전체 상품";
    }
    // 무한 스크롤: 처음 40개, 바닥 근처에 오면 40개씩 더 붙임
    let sorted = [];
    const more = () => {
      const have = grid.querySelectorAll(".p-card").length;
      if (have >= sorted.length) { pager.innerHTML = sorted.length > PER_PAGE ? `<p class="end-note">모든 상품을 다 봤어요 (${sorted.length.toLocaleString()}개)</p>` : ""; return; }
      grid.insertAdjacentHTML("beforeend", sorted.slice(have, have + PER_PAGE).map(cardHTML).join(""));
      markWished();
      pager.innerHTML = grid.querySelectorAll(".p-card").length < sorted.length ? `<div class="loading-more">상품을 더 불러오고 있어요…</div>` : (sorted.length > PER_PAGE ? `<p class="end-note">모든 상품을 다 봤어요 (${sorted.length.toLocaleString()}개)</p>` : "");
    };
    let pf = "", freeOnly = q.get("free") === "1";
    const render = () => {
      sorted = [...list];
      if (freeOnly) sorted = sorted.filter((p) => !p.shipping_fee);
      if (pf) { const [lo, hi] = pf.split("-").map((x) => (x ? +x : null)); sorted = sorted.filter((p) => (lo == null || p.price >= lo) && (hi == null || p.price < hi)); }
      if (sort === "rec" && mode === "search") {  // 검색 추천순: 상품명에 검색어가 그대로 → 단어가 모두 상품명에 → 그 외, 같은 단계에서는 싼 것부터
        const term = (q.get("q") || "").trim().toLowerCase(), words = term.split(/\s+/).filter(Boolean);
        const tier = (p) => { const n = p.name.toLowerCase(); return n.includes(term) ? 0 : words.every((w) => n.includes(w)) ? 1 : 2; };
        sorted = sorted.map((p) => [tier(p), p]).sort((a, b) => a[0] - b[0] || a[1].price - b[1].price).map((x) => x[1]);
      }
      if (sort === "low") sorted.sort((a, b) => a.price - b.price);
      if (sort === "high") sorted.sort((a, b) => b.price - a.price);
      if (sort === "sale") sorted.sort((a, b) => (1 - b.price / b.normal_price) - (1 - a.price / a.normal_price));
      if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name, "ko"));
      $("#list-count").textContent = sorted.length.toLocaleString() + "개";
      grid.innerHTML = sorted.length ? "" : mode === "search" ? `<div class="empty find-empty"><p>검색 결과가 없어요.</p><div class="find-cta"><b>찾는 물건이 없나요?</b><span>남겨 주시면 대신 찾아서 담아 드려요. 요청은 무료예요.</span><a class="btn btn-dark" href="${ROOT}find.html?q=${encodeURIComponent(new URLSearchParams(location.search).get("q") || "")}">상품 찾아드림 요청</a></div></div>` : `<div class="empty">${mode === "wish" ? "찜한 상품이 없어요." : "상품을 준비하고 있어요."}</div>`;
      $$(".sort button").forEach((b) => b.classList.toggle("on", b.dataset.sort === sort));
      // 예전 주소(?page=3)로 들어오면 그 페이지까지 한 번에 보여줌
      for (let i = 0; i < page; i++) more();
      page = 1;
      const u = new URLSearchParams(location.search);
      sort === "rec" ? u.delete("sort") : u.set("sort", sort);
      u.delete("page");
      history.replaceState(null, "", location.pathname + (u.toString() ? "?" + u : ""));
    };
    if (!box.dataset.bound) {
      box.dataset.bound = 1;
      $$(".sort button").forEach((b) => b.addEventListener("click", () => { sort = b.dataset.sort; page = 1; render(); }));
      watchBottom(pager, () => more());
      const fb = $(".price-filter .free-only"); if (fb) { fb.classList.toggle("on", freeOnly); fb.addEventListener("click", (ev) => { ev.stopImmediatePropagation(); freeOnly = !freeOnly; fb.classList.toggle("on", freeOnly); page = 1; render(); }); }
      $$(".price-filter button:not(.free-only)").forEach((b) => b.addEventListener("click", () => { pf = b.dataset.pf; $$(".price-filter button:not(.free-only)").forEach((x) => x.classList.toggle("on", x === b)); page = 1; render(); }));
    }
    render();
  }

  // 목록 (상품 DB 모드): 정렬·검색·페이지를 서버가 처리
  async function initListingDB(box, q, mode) {
    const grid = $("#list-grid"), pager = $("#pager");
    let sort = q.get("sort") || "rec", page = Math.max(1, parseInt(q.get("page")) || 1);
    const term = mode === "search" ? (q.get("q") || "").trim() : "";
    const bulkOnly = mode === "search" && q.get("bulk") === "1";
    const freeOnly = mode === "search" && q.get("free") === "1";
    let hallCat = (bulkOnly || freeOnly) ? (q.get("cat") || "") : "";
    if (bulkOnly) {  // 📦 대량구매관
      if (!$(".bulk-intro")) $(".list-head")?.insertAdjacentHTML("afterend", `<p class="bulk-intro">사무실·가게·행사·답례품용 <b>최소 수량부터 사는 도매 상품</b>만 모았어요. 가격은 최소 수량 묶음 기준이에요. 더 많은 수량은 <a href="${ROOT}bulk.html">대량 구매 견적 문의</a>로 따로 맞춰 드려요.</p>`);
    } else if (freeOnly) {  // 🚚 무료배송관
      if (!$(".bulk-intro")) $(".list-head")?.insertAdjacentHTML("afterend", `<p class="bulk-intro free-intro"><b>배송비 0원</b> 상품만 모았어요. 1개만 사도 배송비가 붙지 않아요.</p>`);
    }
    if ((bulkOnly || freeOnly) && !$(".hall-cats")) {  // 전용관 안 카테고리
      const HC = [["", "전체"], ["living", "생활용품"], ["kitchen", "주방"], ["bath", "욕실·청소"], ["furniture", "가구·인테리어"], ["food", "식품"], ["supplement", "건강식품"], ["beauty", "뷰티·미용"], ["health", "건강·안마"], ["digital", "디지털"], ["season", "계절가전"], ["sleep", "침구·쿠션"], ["office", "문구·사무"], ["fashion", "패션잡화"], ["jewelry", "주얼리"], ["pet", "반려동물"], ["kids", "유아·완구"], ["leisure", "스포츠·레저"], ["car", "자동차용품"], ["tools", "공구·산업"], ["garden", "원예·농업"]];
      ($(".bulk-intro") || $(".list-head"))?.insertAdjacentHTML("afterend", `<div class="hall-cats">${HC.map(([c, n]) => `<button type="button" data-hc="${c}" class="${c === hallCat ? "on" : ""}">${n}</button>`).join("")}</div>`);
      apiGet("/catalog/hall-cats?kind=" + (bulkOnly ? "bulk" : "free")).then((d) => { const has = (d && d.cats) || null; if (!has) return;
        $$(".hall-cats button").forEach((b) => { const c = b.dataset.hc; if (c && !has[c] && c !== hallCat) b.remove(); else if (c) b.title = ""; }); });
      $$(".hall-cats button").forEach((b) => b.addEventListener("click", () => { hallCat = b.dataset.hc; $$(".hall-cats button").forEach((x) => x.classList.toggle("on", x === b)); const u = new URLSearchParams(location.search); hallCat ? u.set("cat", hallCat) : u.delete("cat"); history.replaceState(null, "", location.pathname + "?" + u); load(true); }));
    }
    if (mode === "search") { const si = $(".search input"); if (si) si.value = term; $("#list-title").firstChild.textContent = term ? `‘${term}’ 검색 결과` : bulkOnly ? "📦 대량구매관 " : freeOnly ? "🚚 무료배송관 " : "전체 상품"; }
    let total = 0, loading = false;
    const load = async (reset) => {
      if (loading) return; loading = true;
      if (reset) { page = 1; grid.innerHTML = ""; }
      const qs = new URLSearchParams({ sort, page, size: PER_PAGE });
      if (term) qs.set("q", term);
      if (mode === "cat") qs.set("cat", box.dataset.cat);
      if (q.get("free") === "1") qs.set("free", "1");  // 무료배송만
      if (bulkOnly) qs.set("bulk", "1");
      if (hallCat) qs.set("cat", hallCat);
      const d = await apiGet("/catalog/list?" + qs);
      loading = false;
      if (!d) { if (reset) { grid.innerHTML = `<div class="empty">상품을 불러오지 못했어요.<br><button type="button" class="btn btn-line sm" id="list-retry" style="margin-top:12px">다시 불러오기</button></div>`; $("#list-retry").onclick = () => load(true); } return; }
      total = d.total || 0;
      if (reset && d.fixed && term) $("#list-title").firstChild.textContent = `‘${d.fixed}’ 검색 결과 (입력: ${term}) `;  // 2026-12-13 오타 보정 안내
      $("#list-count").textContent = total ? ` ${total.toLocaleString()}개${d.more ? " 이상" : ""}` : "";  // 2026-12-13 실제 개수 표시 (2,000개 제한 해제)
      if (reset && !d.items.length) grid.innerHTML = bulkOnly ? `<div class="empty">대량 상품을 준비하고 있어요. 곧 채워져요!<br><a href="${ROOT}bulk.html">대량 구매 견적 문의하기 ›</a></div>` : mode === "search" ? `<div class="empty find-empty"><p>검색 결과가 없어요.</p><div class="find-cta"><b>찾는 물건이 없나요?</b><span>남겨 주시면 대신 찾아서 담아 드려요. 요청은 무료예요.</span><a class="btn btn-dark" href="${ROOT}find.html?q=${encodeURIComponent(new URLSearchParams(location.search).get("q") || "")}">상품 찾아드림 요청</a></div></div>` : `<div class="empty">상품을 준비하고 있어요.</div>`;
      grid.insertAdjacentHTML("beforeend", d.items.map(cardHTML).join(""));
      $$(".sort button[data-sort]").forEach((b) => b.classList.toggle("on", b.dataset.sort === sort));
      const have = grid.querySelectorAll(".p-card").length;
      pager.innerHTML = have < total ? `<div class="loading-more">상품을 더 불러오고 있어요…</div>` : (total > PER_PAGE ? `<p class="end-note">모든 상품을 다 봤어요</p>` : "");
      markWished();
      page++;
      const u = new URLSearchParams(location.search);
      sort === "rec" ? u.delete("sort") : u.set("sort", sort);
      u.delete("page");
      history.replaceState(null, "", location.pathname + (u.toString() ? "?" + u : ""));
    };
    const render = () => load(true);
    $$(".sort button[data-sort]").forEach((b) => b.addEventListener("click", () => { sort = b.dataset.sort; render(); }));
    watchBottom(pager, () => { if (grid.querySelectorAll(".p-card").length < total) load(false); });
    render();
  }

  // ── 인기 순위: 검색창 옆 1~10위 롤링 + 펼치면 TOP 10, 홈에는 TOP 10 칸 ──
  async function initPopular() {
    const box = $("#pop"), home = $("#pop-home");
    if (!DBMODE || (!box && !home)) return;
    let items = [];
    try { items = (((await fetch(API + "/catalog/popular").then((r) => r.json())) || {}).items || []).filter(notSupp); } catch (e) { return; }
    if (!items.length) return;
    const name = (p) => esc(String(p.name).slice(0, 40));
    if (box) {
      const roll = $(".pop-roll", box), list = $(".pop-list", box), btn = $(".pop-tick", box);
      roll.innerHTML = items.map((p, i) => `<span class="pop-it${i ? "" : " on"}"><b>${i + 1}</b>${name(p)}</span>`).join("");
      list.innerHTML = `<p class="pop-h">인기 순위 TOP 10</p><ol>` + items.map((p, i) => `<li><a href="${productHref(p.id)}"><b class="${i < 3 ? "top" : ""}">${i + 1}</b><img src="${esc(img(p.image))}" alt="" loading="lazy"><span>${name(p)}<em>${won(p.price)}</em></span></a></li>`).join("") + "</ol>";
      box.hidden = false;
      const its = $$(".pop-it", roll); let k = 0, hold = false;
      setInterval(() => { if (hold) return; its[k].classList.remove("on"); k = (k + 1) % its.length; its[k].classList.add("on"); }, 3000);
      const open = (v) => { box.classList.toggle("open", v); btn.setAttribute("aria-expanded", v); hold = v; };
      btn.addEventListener("click", (e) => { e.stopPropagation(); open(!box.classList.contains("open")); });
      if (matchMedia("(hover: hover)").matches) {  // 마우스를 올리면 순위가 펼쳐지고, 벗어나면 닫힘
        let t; box.addEventListener("mouseenter", () => { clearTimeout(t); open(true); });
        box.addEventListener("mouseleave", () => { t = setTimeout(() => open(false), 250); });
      }
      document.addEventListener("click", (e) => { if (!box.contains(e.target)) open(false); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") open(false); });
    }
    if (home) {
      $(".pop-grid", home).innerHTML = items.map((p, i) => `<li><a href="${productHref(p.id)}"><span class="pg-img"><img src="${esc(thumb(p.image, 300))}" alt="${name(p)}" loading="lazy"><b class="${i < 3 ? "top" : ""}">${i + 1}</b></span><span class="pg-n">${name(p)}</span><em>${won(p.price)}</em></a></li>`).join("");
      home.hidden = false;
    }
  }

  // ── 상품 DB 템플릿(product/item.html) 채우기 ──
  // 배송비 안내 (도매처 배송 규칙 그대로 손님에게)
  function shipInfo(fee, sn, price, mq) {
    if (!fee) return "<b>무료배송</b>";
    let t = esc("배송비 " + won(fee)) + (sn === 1 ? " (1개마다)" : sn > 1 ? ` (${sn}개마다)` : "");
    t += '<br><small class="muted">' + (sn === 1 ? "부피가 커서 1개씩 따로 보내요 — 수량만큼 배송비가 붙어요" : sn > 1 ? `${sn}개까지는 배송비 한 번 · ${sn}개를 넘으면 ${sn}개마다 추가` : "같은 상품은 몇 개를 사도(옵션을 섞어도) 배송비 한 번") + "</small>";
    const k = sn === 0 ? 10 : sn >= 5 ? Math.min(sn, 10) : 0;
    if (k && price < fee) t += `<br><small class="ship-tip">💡 ${k}개 사면 배송비가 개당 ${won(Math.ceil(fee / k / 10) * 10)}꼴이에요</small>`;
    if (mq > 1) t += `<br><small class="muted">${mq}개부터 구매</small>`;
    return t;
  }
  // 상품명 앞뒤의 공급사 홍보 문구 정리 (예: "재고입고/ 신상 ... / 예뻐요 / 선물짱")
  function niceName(n) {
    n = String(n || "").replace(/^\s*((재고입고|재입고|입고완료|신상품?|NEW|당일출고|당일발송|무료배송|초?특가)\s*[\/|,]?\s*)+/i, "");
    n = n.split(/\s+\/\s+/).filter((s, i) => !i || !(s.length <= 12 && /(예뻐요|이뻐요|짱|강추|대박|반짝반짝|인기폭발|추천템)/.test(s))).join(" / ");
    return n.replace(/\s{2,}/g, " ").trim() || String(arguments[0] || "");
  }
  // 2026-12-13 상세 페이지 '함께 보면 좋은 상품' (DB 모드): 같은 분류에서 이름이 비슷한 상품 → 모자라면 같은 분류 인기 상품. 품절·지금 상품 제외
  async function relatedFill(p) {
    try {
      if (!p?.category || $("#rel-sec")) return;
      const words = String(p.name || "").replace(/\[[^\]]*\]|\([^)]*\)/g, " ").split(/\s+/).filter((w) => w.length >= 2 && !/^\d/.test(w)).slice(0, 2).join(" ");
      const get = (o) => apiGet("/catalog/list?" + new URLSearchParams({ cat: p.category, size: 16, ...o })).then((d) => (d && d.items) || []).catch(() => []);
      // 2026-12-14 속도: 비슷한 이름 목록과 같은 카테고리 목록을 동시에 부름 (예전: 하나 끝나고 다음 → 2.8초)
      const [byName, byCat] = await Promise.all([words ? get({ q: words }) : Promise.resolve([]), get({ page: 1 + Math.floor(Math.random() * 3) })]);
      let list = byName.length < 8 ? byName.concat(byCat) : byName;
      const seen = new Set([String(p.id)]);
      list = list.filter((x) => x && !x.soldout && !seen.has(String(x.id)) && seen.add(String(x.id))).slice(0, 8);
      if (list.length < 2) return;
      const at = $(".section.last") || $("main .wrap");
      at?.insertAdjacentHTML("beforebegin", `<section class="section" id="rel-sec"><div class="wrap"><div class="sec-head"><div><h2>함께 보면 좋은 상품</h2></div></div><div class="grid">${list.map(cardHTML).join("")}</div></div></section>`);
    } catch (e) {}
  }
  async function fillItem() {
    const box = $("#item-tpl");
    if (!box) return;
    const id = new URLSearchParams(location.search).get("id") || ((location.pathname.match(/\/product\/([^/]+?)(?:\.html)?$/) || [])[1] || "").replace(/^(item|_p)$/, "");  // /product/코드.html 주소로 와도 열림
    let p = null, gone = false;
    if (id && API) {
      const u = API + "/catalog/item?id=" + encodeURIComponent(id) + (new URLSearchParams(location.search).get("x") ? "&x=" + Date.now() : "");  // x: 방금 고친 상품 → 브라우저 캐시 건너뜀
      for (let i = 0; i < 5 && !p && !gone; i++) {  // 일시 오류·첫 접속 지연이면 쉬고 다시 (최대 5번, 한 번에 8초까지 기다림)
        const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, to = ctl && setTimeout(() => ctl.abort(), 8000);
        try { const r = await fetch(u + (i ? (u.includes("?") ? "&" : "?") + "r=" + i : ""), ctl ? { signal: ctl.signal } : {}); if (r.ok) p = await r.json(); else if (r.status === 404) gone = true; } catch (e) {}
        if (to) clearTimeout(to);
        if (!p && !gone && i < 4) await new Promise((ok) => setTimeout(ok, [600, 1200, 2000, 3000][i]));
      }
      if (!p && !gone) {  // 그래도 안 되면 손님 대신 한 번 자동 새로고침 (같은 상품은 한 번만)
        const k = "rl_" + id;
        try { if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, "1"); location.reload(); return false; } } catch (e) {}
      }
    }
    if (!p && gone) {  // 2026-12-13 없는·판매 끝난 상품 주소: 튕기지 않고 안내 화면 (검색엔진에는 서버가 404) — 비슷한 상품 찾기·홈 버튼
      document.title = `판매가 끝난 상품이에요 — ${CFG.shop_name || ""}`;
      const q0 = (new URLSearchParams(location.search).get("q") || "").trim();
      box.innerHTML = `<div class="page"><div class="empty" role="status"><h1 style="font-size:20px;margin:0 0 10px">판매가 끝났거나 없는 상품이에요</h1><p>주소가 바뀌었거나, 공급처 사정으로 판매가 끝난 상품이에요.</p><br><a class="btn btn-dark" href="${ROOT}search.html${q0 ? "?q=" + encodeURIComponent(q0) : ""}">다른 상품 찾아보기</a> <a href="${ROOT}index.html" style="text-decoration:underline;margin-left:10px">홈으로</a></div></div>`;
      return false;
    }
    if (!p) {
      const q = (document.title.split(" — ")[0] || "").trim();
      box.innerHTML = `<div class="page"><div class="empty">${bear("wow","bear-md")}${gone || !id ? "판매가 끝났거나 품절로 내려간 상품이에요." : "상품 정보를 잠시 불러오지 못했어요. <a href=\"javascript:location.reload()\" style=\"text-decoration:underline\">다시 시도</a>"}<br><br><a class="btn btn-dark" href="${ROOT}search.html${q && q !== "상품" ? "?q=" + encodeURIComponent(q.slice(0, 20)) : ""}">비슷한 상품 보기</a> <a href="${ROOT}index.html" style="text-decoration:underline;margin-left:10px">홈으로</a></div></div>`;
      return false;
    }
    p.name = niceName(p.name);
    document.title = `${p.name} — ${CFG.shop_name || ""}`;
    {  // 관련 태그: 상품명에서 뽑기 (숫자·단위·흔한 말 빼고 최대 8개)
      const tg = $(".p-tags"), STOP = /^(세트|무료배송|대용량|정품|국내|당일|발송|최신|신상|인기|특가|단품|1개|개입|선택|옵션)$/;
      const words = [...new Set(String(p.name || "").replace(/\[[^\]]*\]|\([^)]*\)/g, " ").split(/[\s,/+·|_-]+/).map((w) => w.trim()).filter((w) => w.length >= 2 && w.length <= 12 && !/^[\d.]+[a-zA-Z가-힣]{0,3}$/.test(w) && !STOP.test(w)))].slice(0, 8);
      if (tg) { if (words.length) { tg.innerHTML = `<h3>관련 태그</h3>` + words.map((w) => `<a href="${ROOT}search.html?q=${encodeURIComponent(w)}">#${esc(w)}</a>`).join(""); tg.hidden = false; } else tg.hidden = true; }
    }
    const cat = (CFG.cat_names || {})[p.category] || "";
    $(".crumb").innerHTML = `<a href="${ROOT}index.html">홈</a>` + (p.category ? ` / <a href="${ROOT}category/${esc(p.category)}.html">${esc(cat || "카테고리")}</a>` : "");
    const gallery = [p.image, ...(p.images || [])].filter(Boolean);
    $("#main-img").src = img(p.image, 1000); $("#main-img").alt = p.name;
    if (gallery.length > 1) $(".gallery").insertAdjacentHTML("beforeend", `<div class="thumbs">${gallery.map((u, i) => `<button data-src="${esc(img(u, 1000))}" class="${i ? "" : "on"}" aria-label="사진 ${i + 1}"><img src="${esc(img(u))}" alt="" loading="lazy"></button>`).join("")}</div>`);
    if (p.brand) $(".d-name").insertAdjacentHTML("beforebegin", `<div class="d-brand">${esc(p.brand)}</div>`);
    $(".d-name").textContent = p.name;
    $(".d-price").innerHTML = `<span class="now">${won(p.price)}</span>`;
    const opts = p.options || [];
    if (opts.length) $(".qty-row").insertAdjacentHTML("beforebegin", `<label class="opt-label" for="opt">${esc(p.option_name || "옵션")}</label><select id="opt" class="opt-select"><option value="">선택해 주세요</option>` +
      opts.map((o, i) => `<option value="${i}"${o.so ? " disabled" : ""}>${o.so ? "[품절] " : ""}${esc(o.v)}${o.add > 0 ? ` (+${won(o.add)})` : o.add < 0 ? ` (${won(o.add)})` : ""}</option>`).join("") + `</select>`);
    const buy = $("#buy");
    Object.assign(buy.dataset, { id: p.id, name: p.name, price: p.price, opts: JSON.stringify(opts.map((o) => o.add)), qt: JSON.stringify(p.qt || []),
      ship: p.shipping_fee || 0, sn: p.sn || 0, pk: p.pk || 1, mq: p.mq || 1 });  // 배송비 규칙 (서버 결제 검증과 같게)
    if ($(".d-meta .pid")) $(".d-meta .pid").textContent = p.id;
    if ($(".d-meta a[href*='admin.html#p=']")) $(".d-meta a[href*='admin.html#p=']").href = ROOT + "admin.html#p=" + encodeURIComponent(p.id);
    const sdd = $(".d-meta dd");
    if (sdd) sdd.innerHTML = shipInfo(p.shipping_fee || 0, p.sn || 0, p.price, p.mq || 1);
    const bb = $("#bulk-box"); if (bb) { bb.href = ROOT + "bulk.html?id=" + encodeURIComponent(p.id); bb.hidden = !!p.soldout; }
    const qd = $("#qty-deal");
    const fee = +p.shipping_fee || 0, sn = +p.sn || 0;
    if (qd && fee && sn !== 1 && p.price < fee && !p.soldout) {  // 배송비보다 싼 상품: 묶음 수량 옵션 (배송비는 묶음당 한 번)
      const unit = (n) => (p.qt || []).length ? +p.qt[Math.min(n, p.qt.length) - 1] : +p.price;
      const ship = (n) => fee * (sn > 1 ? Math.ceil(n / sn) : 1);
      qd.hidden = false; { const ob = $(".offer-box"); if (ob) ob.hidden = true; }
      qd.innerHTML = `<p><b>묶음으로 사면 배송비 부담이 줄어요</b> <span class="muted">배송비 ${won(fee)}${sn > 1 ? ` (${sn}개마다)` : "는 한 번만"} · 수량을 골라 보세요</span></p><div class="qty-cells">` +
        [1, 10, 20, 50].map((n) => { const per = unit(n), off = Math.round((1 - per / unit(1)) * 100);  // 배송비 빼고 상품값만
          return `<button type="button" data-q="${n}"><b>${n}개</b><span>개당 ${won(per)}</span><em>${n > 1 && off > 0 ? off + "% 할인" : "기본"}</em><small class="qc-sum">합계 ${won(per * n)}</small></button>`; }).join("") + `</div>`;
    } else if (qd && (p.qt || []).length >= 3 && !p.soldout && p.qt[2] <= p.qt[0] * 0.97) {
      qd.hidden = false; { const ob = $(".offer-box"); if (ob) ob.hidden = true; };
      qd.innerHTML = `<p><b>많이 살수록 개당 가격이 내려가요</b> <span class="muted">2개부터 자동 할인 · 옵션이 달라도 같은 상품이면 합산돼요</span></p><div class="qty-cells">` +
        [1, 2, 3, 5].filter((n) => n <= p.qt.length && !(n === 5 && p.qt[4] >= p.qt[2])).map((n) => `<button type="button" data-q="${n}"><b>${n}개</b><span>개당 ${won(p.qt[n - 1])}</span><em>${n > 1 && p.qt[n - 1] < p.qt[0] ? Math.round((1 - p.qt[n - 1] / p.qt[0]) * 100) + "%↓" : "&nbsp;"}</em></button>`).join("") + `</div>`;
    }
    if (p.soldout) { $("#add-cart")?.remove(); $("#buy-now")?.replaceWith(Object.assign(document.createElement("button"), { className: "btn btn-soldout", disabled: true, textContent: "일시품절 · 입고되면 다시 판매해요" })); { const ob = $(".offer-box"); if (ob) ob.hidden = true; };
      // 2026-12-13 재입고 알림 신청 (이메일 한 번)
      const sb = $(".btn-soldout");
      if (sb && !$("#restock-box")) {
        sb.insertAdjacentHTML("afterend", `<div id="restock-box" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap"><input id="restock-mail" type="email" inputmode="email" autocomplete="email" placeholder="이메일 주소" aria-label="재입고 알림 받을 이메일" style="flex:1;min-width:180px;height:44px;padding:0 12px;border:1px solid #ccc;border-radius:8px"><button type="button" class="btn btn-line" id="restock-btn" style="height:44px">재입고 알림 받기</button><p class="muted" style="width:100%;margin:4px 0 0;font-size:13px">다시 판매를 시작하면 이메일로 한 번만 알려 드려요. 알림 외 다른 용도로 쓰지 않아요.</p></div>`);
        $("#restock-btn").onclick = async () => {
          const m = $("#restock-mail").value.trim();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { alert("이메일 주소를 정확히 적어 주세요."); return; }
          const r = await api("/restock/sub", { id: p.id, email: m });
          alert((r.d && r.d.message) || (r.ok ? "신청되었어요." : "잠시 후 다시 시도해 주세요."));
        };
      }
    }
    $(".detail-body").innerHTML = p.detail_html ? `<div class="detail-html">${lazyDetail(p.detail_html)}</div>` : `<img src="${esc(img(p.image, 1000))}" alt="${esc(p.name)}" loading="lazy" style="max-width:640px;width:100%"><p style="margin-top:18px">${esc(p.name)}</p>`;
    // 2026-12-13 상세 사진 대체 글자: 비었으면 "상품명 상세 사진 N"
    $$(".detail-body img").forEach((im, n) => { if (!(im.getAttribute("alt") || "").trim()) im.setAttribute("alt", `${p.name} 상세 사진 ${n + 1}`); if (!im.loading) im.loading = "lazy"; });
    $$(".notice-table tr").forEach((tr) => { const k = tr.querySelector("th")?.textContent, td = tr.querySelector("td");
      if (k === "상품명") td.textContent = p.name; if (k === "브랜드") td.textContent = p.brand || "상세페이지 참조";
      // 2026-12-13 도매처 고시 정보: 제조자·제조국·KC 인증번호 (없으면 상세페이지 참조)
      const nt = p.notice || {};
      if (k === "제조자 / 수입자" && nt.maker) td.textContent = nt.maker;
      if (k === "제조국" && p.origin) td.textContent = p.origin;
      if (/인증·허가/.test(k || "") && nt.kc) td.textContent = /^(해당\s*없음|없음|-)$/.test(nt.kc.trim()) ? "해당 없음" : "KC 인증번호 " + nt.kc; });
    // 2026-12-13 반품 배송비(편도): 상품별 도매처 금액, 없으면 기본 3,000원
    { const rf = Number(p.rf) > 0 ? Number(p.rf) : 3000;
      $$("#guide .notice-table tr").forEach((tr) => { if (tr.querySelector("th")?.textContent === "교환·반품 비용") tr.querySelector("td").innerHTML = `반품 배송비(편도): <b>${won(rf)}</b> · 교환 왕복 배송비: <b>${won(rf * 2)}</b><br>단순 변심은 고객님 부담, 상품 불량·파손·오배송은 판매자가 부담합니다.`; }); }
    // 2026-12-14 제주·도서산간 추가 배송비: 도매처 금액이 있는 상품은 그 금액으로 안내 (결제 금액과 같은 규칙)
    if (+p.jf || +p.xf) { const rr = CFG.remote_ship || {}, j = +p.jf || rr.jeju || 3000, x = +p.xf || +p.jf || rr.island || 5000;
      $$("#guide .notice-table tr").forEach((tr) => { if (tr.querySelector("th")?.textContent === "배송") { const td = tr.querySelector("td"); td.innerHTML = td.innerHTML.replace(/\(제주[^)]*\)/, `(이 상품은 제주 <b>${won(j)}</b>, 도서산간 <b>${won(x)}</b> 추가 배송비가 결제할 때 더해집니다.)`); } }); }
    PRE.item = p;  // 추천(함께 보면 좋은 상품)은 리뷰·문의를 받은 뒤 마지막에 (initDetail)
    return true;
  }

  // DB 모드 첫 화면: 상품 수·무료배송 수·카테고리별 수를 실제 DB 기준으로 (정적 페이지는 일부 상품만 담겨 숫자가 작음)

  // 첫 화면 상품 칸을 들어올 때마다 다르게 (빌드 때 박힌 같은 상품만 계속 보이지 않게) — 철 지난 상품·사진 없는 상품은 뺌
  // 2026-12-13 정적 페이지(홈 배너·홈 칸·카테고리 첫 화면)에 빌드 때 박힌 상품 카드: 지금 품절이거나 내려간 상품이면 바로 빼기 (서버 상태 한 번에 확인)
  async function staticFresh() {
    if (!DBMODE) return;
    const links = $$("main a[href*='product/']").filter((a) => /product\/([0-9A-Za-z_-]+)\.html/.test(a.getAttribute("href") || ""));
    const idOf = (a) => (a.getAttribute("href").match(/product\/([0-9A-Za-z_-]+)\.html/) || [])[1];
    const ids = [...new Set(links.map(idOf))].slice(0, 80);
    if (!ids.length) return;
    try {
      const d = await apiGet("/catalog/status?ids=" + ids.join(","));
      if (!d) return;
      const bad = new Set([...(d.sold || []), ...(d.gone || [])]);
      links.forEach((a) => { if (bad.has(idOf(a)) && document.contains(a)) a.remove(); });
    } catch (e) {}
  }
  // 2026-12-14 속도 1번: 첫 화면 상품은 서버가 10분마다 만들어 둔 묶음 한 번으로 (실패하면 예전처럼 하나씩)
  let homePoolP = null;
  const homePool = () => homePoolP || (homePoolP = (() => { const c = typeof AbortController !== "undefined" ? new AbortController() : null; const t = c && setTimeout(() => c.abort(), 3000); return fetch(`${API}/catalog/home`, c ? { signal: c.signal } : {}).then((r) => (r.ok ? r.json() : null)).catch(() => null).finally(() => t && clearTimeout(t)); })());  // 3초 안에 안 오면 예전처럼 하나씩
  const whenNear = (el, fn) => { if (!("IntersectionObserver" in window)) return fn(); const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: "600px 0px" }); io.observe(el); };
  async function homeRefresh() {
    if (!DBMODE || !$(".mbanner")) return;
    const hp = await homePool();
    const m = new Date().getMonth() + 1;
    const off = m >= 10 || m <= 3 ? /선풍기|냉풍기|에어컨|쿨매트|쿨토시|아이스|모기|부채|냉감|물놀이|수영복|래쉬가드|비치|양산/ : m >= 5 && m <= 8 ? /핫팩|손난로|전기요|전기매트|전기장판|온수매트|히터|난로|털모자|목도리|방한|롱패딩|내복/ : null;
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    for (const s of $$("main section.section")) {
      const grid = s.querySelector(".grid"); if (!grid || !grid.querySelector(".p-card")) continue;
      const more = s.querySelector(".sec-head a[href*='category/']");
      const cat = more ? (more.getAttribute("href").match(/category\/([^./]+)\.html/) || [])[1] : "";
      if (!cat && !/새로/.test(s.querySelector("h2")?.textContent || "")) continue;  // 최근 본 상품 등은 그대로
      const n = grid.querySelectorAll(".p-card").length;
      const q = cat ? `cat=${encodeURIComponent(cat)}&sort=rec&page=${1 + Math.floor(Math.random() * 5)}` : "sort=new&page=1";
      try {
        let items;
        if (cat) {
          const d = hp && hp.cat && hp.cat[cat] ? { items: hp.cat[cat] } : await fetch(`${API}/catalog/list?${q}&size=40`).then((r) => r.json());
          items = shuffle((d.items || []).filter((p) => p.image && !p.soldout && notSupp(p) && !(off && off.test(p.name)))).slice(0, n);
        } else {  // 새로 들어온 상품: 최근 여러 쪽에서 모아 분류·이름이 겹치지 않게 골고루 (같은 상품군이 한꺼번에 들어와도 한 종류만 보이지 않게)
          // 2026-12-11 대표님 요청: 생활용품 계열(생활·주방·욕실)만 돌아가며 — 영양제·캐릭터 상품은 빼고
          const ip = /엘사|겨울왕국|디즈니|마블|산리오|헬로키티|쿠로미|짱구|마루코|포켓몬|피카츄|카카오프렌즈|라이언|춘식|잔망루피|뽀로로|도라에몽|스누피|미키|미니마우스|토이스토리|원피스|건담/;
          const hb = /[0-9.]+\s?g\s?[x×]\s?\d+\s?포|쾌변|가르시니아|오메가|비타민|유산균|프로바이오|콜라겐|히알루론|루테인|영양제|건강기능|차전자피|식이섬유|홍삼|밀크씨슬|정\s*\d+정|캡슐/;
          const pgs = ["living", "living", "kitchen", "bath", "living"].map((c) => [c, 1 + Math.floor(Math.random() * 10)]);
          const ds = []; if (hp && hp.fresh && hp.fresh.length) ds.push({ items: hp.fresh }); else for (const [c, pg] of pgs) ds.push(await fetch(`${API}/catalog/list?cat=${c}&sort=new&page=${pg}&size=40`).then((r) => r.json()).catch(() => ({})));  // 2026-12-13 한 번에 몰아 부르면 DB 과부하 → 하나씩
          const pool = shuffle(ds.flatMap((d) => d.items || []).filter((p) => p.image && !p.soldout && notSupp(p) && !ip.test(p.name) && !hb.test(p.name) && !(off && off.test(p.name))));
          const words = (t) => new Set(String(t).replace(/\[[^\]]*\]|\([^)]*\)/g, " ").split(/[^가-힣A-Za-z]+/).filter((w) => w.length >= 2).map((w) => w.slice(0, 2)));  // 앞 두 글자로 비교 (시계줄·시계수리 = 같은 종류)
          const picked = [], catN = {}, seen = [];
          for (const lim of [1, 2]) for (const p of pool) {
            if (picked.length >= n) break;
            if (picked.includes(p) || (catN[p.category] || 0) >= lim) continue;
            const w = words(p.name);
            if (seen.some((x) => [...w].filter((k) => x.has(k)).length >= 1)) continue;  // 이름 단어가 겹치면(신발끈·신발끈…) 건너뜀
            picked.push(p); seen.push(w); catN[p.category] = (catN[p.category] || 0) + 1;
          }
          for (const p of pool) { if (picked.length >= n) break; if (!picked.includes(p) && (catN[p.category] || 0) < 3) { picked.push(p); catN[p.category] = (catN[p.category] || 0) + 1; } }  // 칸이 비지 않게
          items = picked;
        }
        if (items.length >= Math.min(n, 4)) { const html = items.map(cardHTML).join(""); if (hp) whenNear(s, () => { grid.innerHTML = html; }); else grid.innerHTML = html; }  // 아래쪽 칸은 스크롤해서 가까이 올 때 바꿈
      } catch (e) { /* 실패하면 원래 상품 그대로 */ }
    }
  }
  // 첫 화면 배너 사진: 배너 문구에 맞는 상품만 (겨울 배너에 영양제가 섞이지 않게) — 열 때마다 바뀜
  async function bannerRefresh() {
    if (!DBMODE || !$(".mbanner")) return;
    const RULES = {
      winter: { cat: "winter", re: /핫팩|손난로|목도리|넥워머|장갑|방한|귀마개|털모자|비니|수면양말|기모|패딩|담요|전기요|전기매트|온수매트|히터|난로|보온|발열|극세사|플리스|무릎담요|문풍지|방풍|뽁뽁이|단열/, no: /영양|유산균|프로바이오|오메가|비타민|건강|캡슐|정\b|홍삼|콜라겐|루테인|밀크씨슬/ },
      office: { cat: "office", re: /./, no: /영양|유산균|오메가|비타민/ },
    };
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    for (const [k, r] of Object.entries(RULES)) {
      const art = $(`.mb-${k} .mb-art`); if (!art) continue;
      const n = art.querySelectorAll("img").length || 3;
      try {
        const qs = k === "winter" ? ["핫팩", "목도리", "방한장갑", "수면양말", "극세사담요", "넥워머"].map((q) => `q=${encodeURIComponent(q)}&page=1&size=12`) : [1, 2, 3].map((pg) => `cat=${r.cat}&page=${pg}&size=40`);
        const hp = await homePool(), pi = hp && hp[k === "winter" ? "winter" : "office"];
        const ds = []; if (pi && pi.length) ds.push({ items: pi }); else for (const q of qs) ds.push(await fetch(`${API}/catalog/list?${q}`).then((x) => x.json()).catch(() => ({})));  // 2026-12-13 하나씩 (DB 과부하 방지)
        const words = new Set();
        const pick = shuffle(ds.flatMap((d) => d.items || []).filter((p) => p.image && !p.soldout && r.re.test(p.name) && !r.no.test(p.name)))
          .filter((p) => { const w = (p.name.match(r.re) || [""])[0]; if (k === "winter" && words.has(w)) return false; words.add(w); return true; }).slice(0, n);
        if (pick.length >= Math.min(n, 2)) art.innerHTML = pick.map((p) => `<a href="${productHref(p.id)}" title="${esc(p.name)}"><img src="${esc(thumb(p.image, 400))}" alt="${esc(p.name)}" loading="lazy" decoding="async"></a>`).join("");
        else if (k === "winter") art.querySelectorAll("a").forEach((a) => { if (r.no.test(a.title || "")) a.remove(); });  // 못 받으면 최소한 영양제 사진은 빼기
      } catch (e) {}
    }
  }
  async function homeCounts() {  // 상품 수 문구는 손님 화면에서 지움 (관리자만 봄)
    if (!$(".mbanner")) return;
    const rep = [[/\s*· 상품 [\d,]{3,}개/g, ""], [/\s*· 무료배송 [\d,]+개/g, ""], [/전체 [\d,]+개 보기/g, "전체 상품 보기"], [/무료배송 [\d,]+개/g, "무료배송"], [/(문구·사무용품) [\d,]+개/g, "$1"], [/(방한용품) [\d,]+개/g, "$1"]];
    const w = document.createTreeWalker(document.querySelector("main") || document.body, NodeFilter.SHOW_TEXT);
    for (let t; (t = w.nextNode());) { let v = t.nodeValue; for (const [re, to] of rep) v = v.replace(re, to); if (v !== t.nodeValue) t.nodeValue = v; }
  }

  // ── 메인 화면 2027 운세 띠 배너 (2026-12-13) ──
  function homeFortune() {  // 2026-12-14 메인 맨 위: 신년운세 · 오늘의 운세 · AI 로또 · 앱 받기를 한 띠로
    const mb = $(".mbanner"), mn = document.querySelector("main"); if (!mb || !mn || $("#fx-hub")) return;
    const standalone = matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    const tile = (href, ico, t, s, extra = "") => `<a href="${href}" class="fx-tile${extra}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:14px 8px;border-radius:12px;background:rgba(255,255,255,.12);color:#fff;text-decoration:none;text-align:center;min-height:96px">${ico}<b style="font-size:15px">${t}</b><span style="font-size:12px;opacity:.88">${s}</span></a>`;
    // 상품 350만 개 소개 (12/13 집계 판매 중 3,571,764개) — 허브보다 위
    const stat = `<div class="wrap"><div id="home-stat" style="margin:12px 0 0;padding:14px 16px;border-radius:14px;background:linear-gradient(90deg,#fff4e6,#ffe8cc);color:#7a3e00;text-align:center;line-height:1.4"><div style="font-size:19px;font-weight:800">🛒 상품 <span style="font-size:24px;color:#e8590c">350만 개</span> 한곳에서</div><div style="font-size:13.5px;margin-top:2px">생활용품부터 겨울용품까지, 찾는 물건은 다 있어요</div></div></div>`;
    mn.insertAdjacentHTML("afterbegin", stat + `<div class="wrap"><div id="fx-hub" style="margin:12px 0 10px;padding:14px;border-radius:16px;background:linear-gradient(135deg,#3b1d6e,#7b2ff7 65%,#c86dd7);box-shadow:0 6px 20px rgba(91,40,180,.25)">
      <div style="display:flex;align-items:center;justify-content:space-between;color:#fff;margin:0 2px 10px"><b style="font-size:16px">🔮 무료 운세 · 로또 · 앱</b><span style="font-size:12px;opacity:.9">회원이면 모두 무료</span></div>
      <div class="fx-grid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px">
        ${tile(`${ROOT}fortune.html`, `<span style="font-size:28px;line-height:1">🔮</span>`, "2027 신년운세", "사주풀이까지")}
        ${tile(`${ROOT}fortune.html?tab=today`, `<span style="font-size:28px;line-height:1">☀️</span>`, "오늘의 운세", "매일 아침 알림")}
        ${tile(`${ROOT}fortune.html?tab=lotto`, `<span style="font-size:28px;line-height:1">🍀</span>`, "AI 로또 번호", "매주 5줄")}
        ${tile(`${ROOT}sleep.html`, `<span style="font-size:28px;line-height:1">🌙</span>`, "잠잘자기", "432·963Hz")}
        ${standalone ? tile(`${ROOT}search.html?free=1`, `<span style="font-size:28px;line-height:1">🚚</span>`, "무료배송관", "배송비 0원") : tile("#", `<img src="${ROOT}icons/icon-192.png?v=3" alt="" width="30" height="30" style="border-radius:8px">`, "담고사고 앱", "버튼 한 번 설치", " install-link")}
      </div></div></div><style>@media(max-width:640px){#fx-hub .fx-grid{grid-template-columns:repeat(3,1fr)!important}}#fx-hub .fx-tile:hover{background:rgba(255,255,255,.22)!important}#fx-hub .install-link{background:#ffd84d!important;color:#3b1d6e!important}#fx-hub .install-link span{opacity:1!important}</style>`);
  }

  // ── 첫 화면 안내 팝업 (이웃 후원 + 겨울용품) — "7일 동안 보지 않기" ──
  function homePopup() {
    if (!$(".mbanner") || $("#home-pop") || Date.now() < (+store.get("homepop_fx_off", 0) || 0)) return;
    document.body.insertAdjacentHTML("beforeend", `<div id="home-pop" role="dialog" aria-modal="true" aria-label="2027 운세 안내" style="position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px">
<div style="background:#fff;border-radius:16px;max-width:380px;width:100%;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.25);font-size:15px;line-height:1.55">
<a href="${ROOT}fortune.html" id="home-pop-fx" style="display:block;padding:22px 20px 18px;text-align:center;text-decoration:none;color:#fff;background:linear-gradient(135deg,#3b1d6e,#7b2ff7 60%,#c86dd7)"><div style="font-size:40px;line-height:1">🔮</div><b style="display:block;font-size:21px;margin:8px 0 4px">2027년 신년운세 무료!</b><span style="font-size:14px;opacity:.92">사주·띠·별자리로 풀어 보는 AI 운세<br>+ 매일 오늘의 운세 · 매주 로또 번호 5줄</span><span style="display:inline-block;margin-top:12px;background:#ffd84d;color:#3b1d6e;font-weight:800;border-radius:999px;padding:9px 20px">내 운세 보러 가기 ›</span></a>
<a href="${ROOT}category/winter.html" style="display:block;margin:14px 18px 4px;padding:14px;border-radius:12px;background:#eef6ff;color:#1a3d6d;text-decoration:none;text-align:center"><span style="font-size:22px">❄️</span> <b>겨울용품 카테고리 오픈!</b><br><small style="color:#3d5c85">핫팩·방한용품·수면양말·전기요까지 한곳에 ›</small></a>
<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 18px 16px;font-size:13px;color:#666">
<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="home-pop-7"> 7일 동안 보지 않기</label>
<button type="button" id="home-pop-x" style="border:0;background:#222;color:#fff;border-radius:8px;padding:8px 18px;font-size:14px;cursor:pointer">닫기</button></div></div></div>`);
    const close = () => { if ($("#home-pop-7")?.checked) store.set("homepop_fx_off", Date.now() + 7 * 864e5); $("#home-pop")?.remove(); };
    $("#home-pop-x").onclick = close;
    $("#home-pop").addEventListener("click", (e) => { if (e.target.id === "home-pop") close(); });
    $$("#home-pop a").forEach((x) => x.addEventListener("click", () => { if ($("#home-pop-7")?.checked) store.set("homepop_fx_off", Date.now() + 7 * 864e5); }));
  }
  // ── 최근 본 상품 (메인) ──
  async function initRecent() {
    const box = $("#recent-box");
    if (!box) return;
    const ids = store.get("recent", []);
    if (!ids.length) return;
    const all = await getProducts(ids.slice(0, 8));
    const list = ids.map((id) => all.find((p) => p.id === id)).filter(Boolean).slice(0, 4);
    if (!list.length) return;
    $("#recent-grid").innerHTML = list.map(cardHTML).join("");
    box.style.display = "";
  }

  // ── 상품 상세 ──
  // 2026-12-15 속도: 상세 사진은 화면에 넣기 "전에" 나중 받기(lazy)를 붙임 — 넣은 뒤에 붙이면 이미 수십 장(장당 수백KB)을 한꺼번에 받기 시작해 휴대폰에서 13~16초 걸렸음
  function lazyDetail(h) { let n = 0; return String(h).replace(/<img\b(?![^>]*\bloading=)/gi, (m) => (n++ < 2 ? m : m + ' loading="lazy" decoding="async"')); }
  // 상세페이지 사진 크기 맞추기: 큰 사진(가로 500px 이상, 780·860·1000 등)은 칸 폭에 꽉 차게, 작은 아이콘은 원래 크기로
  function fitDetail() {
    $$(".detail-body img").forEach((im, i) => {
      if (i > 1) { im.loading = "lazy"; } im.decoding = "async";  // 상세 사진은 내려볼 때 받기 (첫 화면 가볍게)
      const fit = () => { if (im.naturalWidth >= 500) im.classList.add("d-fit"); };
      if (im.complete) fit(); else im.addEventListener("load", fit, { once: true });
      im.removeAttribute("width"); im.removeAttribute("height");
    });
  }
  function initDetail() {
    const el = $("#buy");
    fitDetail(); setTimeout(fitDetail, 1500);  // 서버에서 받아 채우는 상품(item.html)도 한 번 더
    if (!el) return;
    // 상품번호는 관리자에게만 (관리자 화면에 로그인한 브라우저)
    // 상품번호 줄은 관리자에게도 안 보이게 (2026-11-20 대표님 요청)
    document.addEventListener("click", (ev) => { if (ev.target.closest(".pid-copy")) { navigator.clipboard?.writeText($(".d-meta .pid").textContent.trim()).then(() => { const b = ev.target.closest(".pid-copy"); b.textContent = "복사됨"; setTimeout(() => (b.textContent = "복사"), 1500); }).catch(() => {}); } });
    // 미리 만들어 둔 상품 페이지인데 관리자가 그 뒤에 고쳤으면 → 최신 정보 화면으로 (다음 사이트 빌드 전까지)
    if (el.dataset.built && el.dataset.id && API && !/\/(item|_p)(\.html)?$/.test(location.pathname) && !new URLSearchParams(location.search).get("x")) {  // 2026-12-07: 주소에서 .html 이 빠져도(/product/item) 다시 이동하지 않게 — 무한 새로고침(깜빡임) 방지
      fetch(`${API}/edits/one?id=${encodeURIComponent(el.dataset.id)}`).then((r) => r.json()).then((d) => {
        if (d.at && d.at > el.dataset.built) location.replace(`${ROOT}product/${encodeURIComponent(el.dataset.id)}.html?x=1`);
      }).catch(() => {});
    }
    document.body.classList.add("has-buybar");
    // 도착 예정일: 영업일 기준 출고 1~3일 + 배송 1일 (주말 제외)
    const eta = $("#eta");
    if (eta) { const add = (n) => { const d = new Date(); let k = 0; while (k < n) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) k++; } return d; };
      const f = (d) => `${d.getMonth() + 1}/${d.getDate()}(${"일월화수목금토"[d.getDay()]})`; eta.textContent = ` · 도착 예정 ${f(add(2))}~${f(add(4))}`; }
    if (memberPct() && $(".d-price")) {
      if (token() && member()) $(".d-price").insertAdjacentHTML("afterend", `<p class="member-badge on">회원 ${memberPct()}% 추가 즉시 할인 · 결제할 때 적용</p>`);
      else loginOn().then((on) => on && $(".d-price").insertAdjacentHTML("afterend", `<a class="member-badge" href="${ROOT}login.html">로그인하면 <b>${memberPct()}% 추가</b> 즉시 할인 ›</a>`));
    }
    const shipP = { shipping_fee: +el.dataset.ship || 0, sn: +el.dataset.sn || 0 }, pkN = +el.dataset.pk || 1, mqN = +el.dataset.mq || 1;
    const id = el.dataset.id, name = el.dataset.name, base = Number(el.dataset.price), adds = JSON.parse(el.dataset.opts || "[]"), qt = JSON.parse(el.dataset.qt || "[]");
    const unitAt = (n) => (qt.length ? qt[Math.min(n, qt.length) - 1] : base);
    store.set("recent", [id, ...store.get("recent", []).filter((x) => x !== id)].slice(0, 20));
    const inp = $("#qty"), sel = $("#opt");
    if (mqN > 1 && (+inp.value || 1) < mqN) inp.value = mqN;
    if (mqN > 1 && $(".d-price") && !$(".bulk-note")) $(".d-price").insertAdjacentHTML("afterend", `<p class="bulk-note">📦 <b>대량구매 상품</b> · 최소 ${mqN}개부터 구매할 수 있어요</p>`);
    const optIdx = () => (sel && sel.value !== "" ? Number(sel.value) : null);
    const sync = () => {
      const v = Math.max(mqN, Math.min(99, parseInt(inp.value) || mqN));
      inp.value = v;
      const o = optIdx(), unit = unitAt(v) + (o != null ? adds[o] : 0);
      const shipW = shipP.shipping_fee ? shipFor(shipP, v * pkN) : 0;  // 묶음 수량 칸의 '합계'와 같은 숫자 (배송비 포함 결제 금액)
      // 총 상품 금액 = 고른 수량의 상품값만 (배송비는 따로 표시, 결제 때 더해짐)
      $("#d-total").innerHTML = (qt.length && v > 1 && unitAt(v) < base ? `<small class="per">개당 ${won(unit)} · ${won((unitAt(1) - unitAt(v)) * v)} 할인</small>` : "") + won(unit * v) +
        (shipW ? `<small class="per ship">배송비 ${won(shipW)} 별도</small>` : `<small class="per ship free">무료배송</small>`);
      { const lb = $(".d-total > span small"); if (lb) lb.textContent = shipW ? "배송비 별도" : "무료배송 상품"; }
      $$("#qty-deal [data-q]").forEach((b) => b.classList.toggle("on", +b.dataset.q === v || (+b.dataset.q === 5 && v >= 5) || (+b.dataset.q === 3 && (v === 4 || (v >= 5 && !$("#qty-deal [data-q='5']"))))));
    };
    $$("#qty-deal [data-q]").forEach((b) => (b.onclick = () => { inp.value = b.dataset.q; sync(); }));
    $("#minus").onclick = () => { inp.value = +inp.value - 1; sync(); };
    $("#plus").onclick = () => { inp.value = +inp.value + 1; sync(); };
    inp.oninput = sync;
    if (sel) sel.onchange = sync;
    const needOpt = () => { if (sel && sel.value === "") { alert("옵션을 선택해 주세요."); sel.focus(); return true; } return false; };
    if ($("#add-cart")) $("#add-cart").onclick = () => {
      if (needOpt()) return;
      addToCart(id, +inp.value, optIdx());
      if (confirm("장바구니에 담았어요. 장바구니로 이동할까요?")) location.href = ROOT + "cart.html";
    };
    if ($("#buy-now")) $("#buy-now").onclick = () => {
      if (needOpt()) return;
      const o = optIdx();
      store.set("buynow", [o == null ? { id, qty: +inp.value } : { id, qty: +inp.value, opt: o }]);
      location.href = ROOT + "checkout.html?mode=now";
    };
    // 대량 구매 가격 제안 (3개 이상, 최대 3%)
    const OF = CFG.offer || { min_qty: 3, max_rate: 0.03 };
    const ofForm = $("#offer-form");
    if (ofForm) {
      const unitNow = () => base + (optIdx() != null ? adds[optIdx()] : 0);
      const floor = () => Math.ceil(unitNow() * (1 - OF.max_rate) / 10) * 10;
      const ratePrice = (r) => Math.max(floor(), Math.ceil(unitNow() * (1 - r) / 10) * 10);
      const paintOffer = () => {
        const q = +inp.value, u = unitNow(), p = parseInt(digits($("#offer-price").value)) || 0;
        $("#offer-rates").innerHTML = [0.01, 0.02, 0.03].map((r) => `<button type="button" class="chip${p === ratePrice(r) ? " on" : ""}" data-rate="${r}">${r * 100}% 낮게 · ${won(ratePrice(r))}</button>`).join("");
        $("#offer-calc").innerHTML = q < OF.min_qty ? `<b>수량을 ${OF.min_qty}개 이상</b>으로 늘려 주세요. (지금 ${q}개)`
          : `판매가 개당 ${won(u)} × ${q}개 = ${won(u * q)}` + (p ? `<br>제안가 개당 <b>${won(p)}</b> × ${q}개 = <b>${won(p * q)}</b> <span style="color:var(--sale)">(−${won((u - p) * q)})</span>` : "");
      };
      $("#offer-open").onclick = () => {
        if (needOpt()) return;
        ofForm.hidden = !ofForm.hidden;
        if (!ofForm.hidden) {
          if (+inp.value < OF.min_qty) { inp.value = OF.min_qty; sync(); }
          const a = store.get("addr", null);
          if (a) { if (!$("#offer-name").value) $("#offer-name").value = a.name || ""; if (!$("#offer-phone").value) $("#offer-phone").value = a.phone || ""; if (!$("#offer-email").value) $("#offer-email").value = a.email || ""; }
          if (!$("#offer-price").value) $("#offer-price").value = ratePrice(0.03);
          paintOffer();
        }
      };
      $("#offer-rates").onclick = (e) => { const b = e.target.closest("[data-rate]"); if (b) { $("#offer-price").value = ratePrice(+b.dataset.rate); paintOffer(); } };
      $("#offer-price").oninput = paintOffer;
      [inp, sel].forEach((x) => x && x.addEventListener("input", () => { if (!ofForm.hidden) { $("#offer-price").value = ratePrice(0.03); paintOffer(); } }));
      if (sel) sel.addEventListener("change", () => { if (!ofForm.hidden) { $("#offer-price").value = ratePrice(0.03); paintOffer(); } });
      $("#minus").addEventListener("click", () => !ofForm.hidden && paintOffer());
      $("#plus").addEventListener("click", () => !ofForm.hidden && paintOffer());
      $("#offer-send").onclick = async () => {
        if (needOpt()) return;
        const q = +inp.value, u = unitNow(), p = parseInt(digits($("#offer-price").value)) || 0;
        if (q < OF.min_qty) { alert(`가격 제안은 ${OF.min_qty}개 이상 구매할 때 할 수 있어요.`); return; }
        if (!p || p >= u) { alert("제안 가격은 판매가보다 낮게 적어 주세요."); return; }
        if (p < floor()) { alert(`개당 ${won(floor())}(최대 ${OF.max_rate * 100}% 할인)까지 제안할 수 있어요.`); return; }
        const name = $("#offer-name").value.trim(), phone = $("#offer-phone").value.trim();
        if (!name || digits(phone).length < 10) { alert("이름과 연락처를 정확히 입력해 주세요."); return; }
        const b = $("#offer-send"); b.disabled = true;
        const { ok, d } = await api("/offer/add", { product_id: id, opt: optIdx(), qty: q, price: p, name, phone, email: $("#offer-email").value.trim(), memo: $("#offer-memo").value });
        b.disabled = false;
        if (ok) {
          store.set("my_offers", [{ id: d.offer.id, phone, at: new Date().toISOString() }, ...store.get("my_offers", [])].slice(0, 30));
          alert(d.message + "\n제안번호: " + d.offer.id);
          ofForm.innerHTML = `<div class="offer-calc"><b>제안을 보냈어요</b> (제안번호 ${esc(d.offer.id)})<br>판매자가 답하면 바로 알려드릴게요.${pushBtn(phone, "답변 오면 알림 받기")}</div>`;
        } else alert(d.message);
      };
    }
    const wt = $(".wish-toggle");
    wt.classList.toggle("on", getWish().includes(id));
    wt.onclick = () => wt.classList.toggle("on", toggleWish(id));
    $("#share-btn").onclick = async () => {
      const data = { title: document.title, url: location.href.split("?")[0] };
      try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(data.url); alert("상품 주소를 복사했어요."); } } catch (e) {}
    };
    // 이미지 갤러리
    const tb = $$(".thumbs button"), mi = $("#main-img");
    let gi = 0, gTimer = null, gHold = false;
    const show = (i) => {
      gi = (i + tb.length) % tb.length;
      mi.style.opacity = "0";
      setTimeout(() => { mi.src = tb[gi].dataset.src; mi.style.opacity = "1"; }, 180);
      tb.forEach((x, j) => x.classList.toggle("on", j === gi));
    };
    const gStart = () => { clearInterval(gTimer); if (tb.length > 1 && !gHold && !matchMedia("(prefers-reduced-motion: reduce)").matches) gTimer = setInterval(() => show(gi + 1), 3000); };
    tb.forEach((b, j) => b.addEventListener("click", () => { show(j); gHold = true; clearInterval(gTimer); setTimeout(() => { gHold = false; gStart(); }, 10000); }));  // 손님이 고르면 10초 멈춤
    const gBox = $(".gallery .main-img");
    if (gBox) { gBox.addEventListener("mouseenter", () => clearInterval(gTimer)); gBox.addEventListener("mouseleave", gStart); }
    if (mi) mi.style.transition = "opacity .18s";
    gStart();  // 사진이 여러 장이면 3초마다 다음 사진으로 자동 넘김
    // 탭 강조
    const tabs = $$(".tabs a"), secs = tabs.map((a) => $(a.getAttribute("href")));
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) tabs.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + en.target.id)); }), { rootMargin: "-30% 0px -60% 0px" });
      secs.forEach((s) => s && io.observe(s));
    }
    sync();
    const both = PRE.both || Promise.resolve();
    initReviews(id); initQna(id, name);
    both.then(() => { if (PRE.item) relatedFill(PRE.item); });  // 추천은 리뷰·문의 응답이 온 뒤 마지막에
  }

  async function initReviews(id) {
    const box = $("#rv-box");
    const load = async () => {
      const { ok, d } = await (pre("rv", id) || api("/review/list", { product_id: id }));
      if (!ok) { box.innerHTML = `<p class="empty">아직 리뷰가 없어요.</p>`; return; }
      $$(".rv-count").forEach((e) => (e.textContent = d.count));
      if (d.count) $("#d-rating").innerHTML = `<span class="stars">${stars(d.avg)}</span><b>${d.avg}</b><a href="#review" class="muted">리뷰 ${d.count}개</a>`;
      const perk = `<p class="muted" style="margin:0 0 10px;font-size:13px">🎁 리뷰를 쓰시면 별점·내용과 상관없이 다음 주문(상품 금액 2만 원 이상)에 쓸 수 있는 <b>500원 할인 쿠폰</b>을 드려요.</p>`;
      box.innerHTML = perk + (d.count ? `<div class="rv-sum"><div class="big">${d.avg}</div><div><div class="stars" style="font-size:20px">${stars(d.avg)}</div><div class="muted">구매 고객 ${d.count}명의 평가</div></div></div>` +
        (d.photoCount ? `<div class="rv-filter"><button type="button" class="on" data-rvf="all">전체 ${d.count}</button><button type="button" data-rvf="photo">📷 포토리뷰 ${d.photoCount}</button></div>` : "") +
        d.reviews.map((r) => `<div class="rv-item${(r.photos || []).length ? " has-photo" : ""}"><span class="stars">${stars(r.rating)}</span>${(r.photos || []).length ? ` <span class="rv-badge">포토</span>` : ""}${r.benefit ? ` <span class="rv-badge rv-benefit" title="쿠폰·적립 등 혜택을 받고 작성한 리뷰예요">혜택 받은 리뷰</span>` : ""}<div class="meta">${esc(r.name)} · ${date(r.at)}${r.option ? " · " + esc(r.option) : ""}</div><p>${esc(r.text)}</p>${(r.photos || []).length ? `<div class="rv-photos">${r.photos.map((u) => `<a href="${esc(API + u)}" target="_blank" rel="noopener"><img src="${esc(API + u)}" alt="리뷰 사진" loading="lazy"></a>`).join("")}</div>` : ""}</div>`).join("")
        : `<p class="empty">${bear("joy","bear-sm")}아직 리뷰가 없어요. 첫 리뷰를 남겨 주세요.</p>`);
    };
    box.addEventListener("click", (e) => { const b = e.target.closest("[data-rvf]"); if (!b) return; $$(".rv-filter button").forEach((x) => x.classList.toggle("on", x === b)); $$(".rv-item", box).forEach((it) => { it.style.display = b.dataset.rvf === "photo" && !it.classList.contains("has-photo") ? "none" : ""; }); });
    load();
    const form = $("#rv-form");
    // 별점 안내 + 사진 첨부(선택) — 포토리뷰
    const RV_TXT = ["", "별로예요", "그저 그래요", "보통이에요", "좋아요", "아주 좋아요"];
    if (!$("#rv-star-txt")) $(".star-pick").insertAdjacentHTML("afterend", `<div id="rv-star-txt" class="rv-star-txt"></div>`);
    if (!$("#rv-photo")) $("#rv-text").insertAdjacentHTML("afterend", `<div class="rv-photo-box"><label class="btn btn-line sm rv-photo-btn">📷 사진 추가 <small>(선택 · 최대 3장)</small><input type="file" id="rv-photo" accept="image/*" multiple hidden></label><div id="rv-prev" class="rv-prev"></div></div>`);
    let rvPhotos = [];
    const rvShrink = (file) => new Promise((ok, no) => { const img = new Image(); img.onload = () => { const k = Math.min(1, 1280 / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); ok(c.toDataURL("image/jpeg", 0.8)); }; img.onerror = () => no(new Error("사진을 읽지 못했어요. 다른 사진으로 해 주세요.")); img.src = URL.createObjectURL(file); });
    const rvPaintPrev = () => { $("#rv-prev").innerHTML = rvPhotos.map((p, i) => `<span><img src="${p}" alt=""><button type="button" data-rvrm="${i}" aria-label="사진 빼기">×</button></span>`).join(""); };
    $("#rv-photo").addEventListener("change", async (e) => { const files = [...e.target.files].slice(0, 3 - rvPhotos.length); try { for (const f of files) rvPhotos.push(await rvShrink(f)); } catch (x) { alert(x.message); } e.target.value = ""; rvPaintPrev(); });
    $("#rv-prev").addEventListener("click", (e) => { const x = e.target.closest("[data-rvrm]"); if (x) { rvPhotos.splice(+x.dataset.rvrm, 1); rvPaintPrev(); } });
    $("#rv-open").onclick = () => {
      form.classList.toggle("open");
      const my = store.get("my_orders", []).find((o) => (o.items || []).includes(id));
      if (my) { $("#rv-order").value = my.orderId; $("#rv-phone").value = my.phone || ""; }
      const qo = new URLSearchParams(location.search).get("order");
      if (qo && !$("#rv-order").value) $("#rv-order").value = qo;
      if (token()) api("/me/orders", { token: token() }).then((r) => {  // 회원: 이 상품을 받은 주문 자동 선택
        const o = r.ok && r.d.orders.find((x) => x.lines.some((l) => String(l.id) === String(id)) && ["배송중", "배송완료", "구매확정"].includes(x.status));
        if (o) { $("#rv-order").value = o.orderId; $("#rv-phone").value = o.phone || ""; $("#rv-text").focus(); }
      });
    };
    let rating = 5;
    const paint = () => { $$(".star-pick button").forEach((b) => b.classList.toggle("on", +b.dataset.v <= rating)); const t = $("#rv-star-txt"); if (t) t.textContent = `${rating}점 · ${RV_TXT[rating]}`; };
    $$(".star-pick button").forEach((b) => (b.onclick = () => { rating = +b.dataset.v; paint(); }));
    paint();
    $("#rv-submit").onclick = async () => {
      const { ok, d } = await api("/review/add", { orderId: $("#rv-order").value.trim(), phone: $("#rv-phone").value, product_id: id, rating, text: $("#rv-text").value, photos: rvPhotos });
      alert(d.message || "오류가 났어요.");
      if (ok) { form.classList.remove("open"); $("#rv-text").value = ""; rvPhotos = []; rvPaintPrev(); load(); }
    };
    if (location.hash === "#review" && new URLSearchParams(location.search).get("write")) $("#rv-open").click();
  }

  async function initQna(id, name) {
    const box = $("#qa-box");
    const load = async () => {
      const { ok, d } = await (pre("qa", id) || api("/qna/list", { product_id: id }));
      const list = ok ? d.list : [];
      $$(".qa-count").forEach((e) => (e.textContent = list.length));
      box.innerHTML = list.length ? list.map((q) => `<div class="qa-item"><div class="q">${q.secret ? "비밀글이에요." : esc(q.text)}<span class="state${q.answered ? " done" : ""}">${q.answered ? "답변완료" : "답변대기"}</span></div>
        <div class="muted" style="margin:4px 0 0 22px">${esc(q.name)} · ${date(q.at)}</div>${q.answer ? `<div class="a">${esc(q.answer)}</div>` : ""}</div>`).join("")
        : `<p class="empty">등록된 문의가 없어요.</p>`;
    };
    load();
    const form = $("#qa-form");
    $("#qa-open").onclick = () => form.classList.toggle("open");
    $("#qa-submit").onclick = async () => {
      const { ok, d } = await api("/qna/add", { product_id: id, product_name: name, name: $("#qa-name").value, contact: $("#qa-contact").value, text: $("#qa-text").value, secret: $("#qa-secret").checked });
      alert(d.message || "오류가 났어요.");
      if (ok) { form.classList.remove("open"); $("#qa-text").value = ""; load(); }
    };
  }

  // ── 장바구니 ──
  async function initCart() {
    const box = $("#cart-box");
    if (!box) return;
    const render = async () => {
      const cart = getCart();
      if (!cart.length) {
        box.innerHTML = `<div class="empty">${bear("hi","bear-md")}장바구니에 담긴 상품이 없어요.<br><br><a class="btn btn-dark" style="max-width:240px;margin:0 auto" href="${ROOT}index.html">쇼핑 계속하기</a></div>`;
        $("#cart-sum").innerHTML = `<p class="muted">상품을 담으면 결제 금액이 여기에 보여요.</p>`; return;
      }
      const { lines, subtotal, shipping, total, soldout } = calc(cart, await getProducts(cart.map((x) => x.id)));
      const soldNote = soldout.length ? `<p class="note" style="margin-bottom:12px">일시품절: ${soldout.map(esc).join(", ")} — 결제 금액에서 빠져요.</p>` : "";
      box.innerHTML = soldNote + lines.map((l) => `<div class="c-row">
        <a href="${ROOT}product/${encodeURIComponent(l.id)}.html"><img src="${esc(img(l.image))}" alt=""></a>
        <div><a class="nm" href="${ROOT}product/${encodeURIComponent(l.id)}.html">${esc(l.name)}</a>
          ${l.optName ? `<div class="muted">옵션: ${esc(l.optName)}</div>` : ""}
          <div class="muted">${won(l.price)} · ${l.shipping_fee ? "배송비 " + won(l.shipping_fee) : "무료배송"}</div>
          <div class="qty" style="margin-top:10px"><button data-a="-" data-k="${l.ci}" aria-label="빼기">−</button><input value="${l.qty}" inputmode="numeric" pattern="[0-9]*" maxlength="2" data-k="${l.ci}" class="cart-qty" aria-label="수량"><button data-a="+" data-k="${l.ci}" aria-label="더하기">+</button></div>
</div>
        <strong>${won(l.price * l.qty)}</strong><button class="x" data-a="x" data-k="${l.ci}" aria-label="장바구니에서 삭제">삭제</button></div>`).join("");
      $("#cart-sum").innerHTML = `<h2>결제 예정 금액</h2><div class="sum"><div><span>상품 금액</span><span>${won(subtotal)}</span></div>
        <div><span>배송비</span><span>${shipping ? won(shipping) : "무료"}</span></div>
        <div class="total"><span>합계</span><b>${won(total)}</b></div></div>
        <a class="btn btn-dark" style="margin-top:22px" href="${ROOT}checkout.html">주문하기</a>
        <a class="btn btn-soft" style="margin-top:8px" href="${ROOT}index.html">쇼핑 계속하기</a>`;
    };
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-a]");
      if (!b) return;
      let c = getCart();
      const k = Number(b.dataset.k), it = c[k];
      if (!it) return;
      if (b.dataset.a === "+") it.qty = Math.min(99, it.qty + 1);
      if (b.dataset.a === "-") it.qty = Math.max(1, it.qty - 1);
      if (b.dataset.a === "x") c = c.filter((_, j) => j !== k);
      setCart(c); render();
    });
    // 수량 직접 입력 (1~99): 입력을 마치거나 엔터를 누르면 반영
    const setQty = (inp) => {
      const c = getCart(), it = c[Number(inp.dataset.k)];
      if (!it) return;
      const v = Math.max(1, Math.min(99, parseInt(String(inp.value).replace(/\D/g, "")) || 1));
      if (v !== it.qty) { it.qty = v; setCart(c); render(); } else inp.value = v;
    };
    box.addEventListener("input", (e) => { if (e.target.classList.contains("cart-qty")) e.target.value = e.target.value.replace(/\D/g, "").slice(0, 2); });
    box.addEventListener("change", (e) => { if (e.target.classList.contains("cart-qty")) setQty(e.target); });
    box.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.classList.contains("cart-qty")) { e.preventDefault(); e.target.blur(); } });
    box.addEventListener("focusin", (e) => { if (e.target.classList.contains("cart-qty")) e.target.select(); });
    render();
  }

  // ── 주문/결제 ──
  async function initCheckout() {
    if (!$("#checkout")) return;
    const now = new URLSearchParams(location.search).get("mode") === "now";
    const cart = now ? store.get("buynow", []) : getCart();
    if (!cart.length) { location.href = ROOT + "cart.html"; return; }
    const products = await getProducts(cart.map((x) => x.id));
    let coupon = "", discount = 0, widgets = null;
    let sums = calc(cart, products, 0);
    if (sums.soldout.length) {
      alert("일시품절된 상품은 주문에서 빠졌어요.\n- " + sums.soldout.join("\n- "));
      if (!sums.lines.length) { location.href = ROOT + (now ? "index.html" : "cart.html"); return; }
    }

    $("#order-items").innerHTML = sums.lines.map((l) => `<div class="c-row"><img src="${esc(img(l.image))}" alt=""><div><div class="nm">${esc(l.name)}</div>
      <div class="muted">${l.optName ? esc(l.optName) + " · " : ""}${l.qty}개${l.offer ? ` · <span style="color:var(--sale)">제안가 개당 ${won(l.price)}</span> <del>${won(l.list)}</del>` : ""}</div></div><strong>${won(l.price * l.qty)}</strong></div>`).join("");
    const paint = async () => {
      sums = calc(cart, products, discount);
      const rf = regionFeeFor($("#zip").value, ($("#addr1").value + " " + $("#addr2").value).trim(), sums.lines.map((l) => products.find((p) => String(p.id) === String(l.id))));
      if (rf.fee) { sums.shipping += rf.fee; sums.total += rf.fee; sums.remote = rf; }
      sums.member = token() && member() ? await memberQuote(cart.filter((x) => sums.lines.some((l) => l.id === x.id))) : 0;
      if (sums.member) sums.total -= sums.member;
      $("#order-sum").innerHTML = `<div class="sum"><div><span>상품 금액</span><span>${won(sums.subtotal)}</span></div>
        ${sums.discount ? `<div class="minus"><span>쿠폰 할인</span><span>−${won(sums.discount)}</span></div>` : ""}
        ${sums.member ? `<div class="minus"><span>회원 즉시 할인 (${memberPct()}%)</span><span>−${won(sums.member)}</span></div>` : ""}
        <div><span>배송비</span><span>${sums.shipping ? won(sums.shipping) : "무료"}</span></div>
        ${sums.remote ? `<p class="muted" style="margin:4px 0 0;font-size:12px">${esc(sums.remote.label)} 지역 추가 배송비 ${won(sums.remote.fee)}이 포함됐어요.</p>` : ""}
        <div class="total"><span>최종 결제 금액</span><b>${won(sums.total)}</b></div></div>
        ${!sums.member && memberPct() && !token() && !wasMember() && sessionStorage.getItem("login_on") === "1" ? `<a class="member-nudge" href="${ROOT}login.html">로그인하면 <b>${memberPct()}% 더</b> 즉시 할인돼요 · 네이버·카카오로 3초 ›</a>` : ""}`;
      $("#pay-btn").textContent = won(sums.total) + " 결제하기";
      if (widgets) await widgets.setAmount({ currency: "KRW", value: sums.total });
    };

    // 배송지 불러오기 · 메모 · 주소검색
    const saved = store.get("addr", null);
    const prefill = saved || (member() && { name: member().name, phone: member().phone, email: member().email });
    if (prefill) ["name", "phone", "email", "zip", "addr1", "addr2"].forEach((k) => { if (prefill[k]) $("#" + k).value = prefill[k]; });
    const offerItem = cart.find((x) => x.offer);
    if (offerItem) {
      if (offerItem.phone) $("#phone").value = offerItem.phone;
      $("#order-items").insertAdjacentHTML("afterend", `<p class="note" style="margin-top:12px">가격 제안이 수락된 주문이에요. 제안을 보낸 연락처로 주문해 주셔야 제안 가격이 적용돼요.</p>`);
    }
    $("#memo-sel").onchange = (e) => { const v = e.target.value; $("#memo").style.display = v === "직접 입력" ? "" : "none"; $("#memo").value = v === "직접 입력" ? "" : v; };
    // 주소 찾기: 새 창(팝업 차단에 막힘) 대신 화면 안에 띄움
    $("#find-addr").onclick = () => {
      if (typeof daum === "undefined" || !daum.Postcode) { alert("주소 검색을 불러오지 못했어요. 새로고침 후 다시 눌러 주세요."); return; }
      let lay = $("#addr-layer");
      if (!lay) {
        lay = document.createElement("div"); lay.id = "addr-layer";
        lay.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center";
        lay.innerHTML = `<div style="background:#fff;width:min(500px,94vw);height:min(560px,86vh);border-radius:10px;overflow:hidden;display:flex;flex-direction:column">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #eee"><b>주소 찾기</b><button type="button" id="addr-close" style="border:0;background:none;font-size:22px;cursor:pointer" aria-label="닫기">×</button></div>
          <div id="addr-embed" style="flex:1"></div></div>`;
        document.body.appendChild(lay);
        lay.addEventListener("click", (e) => { if (e.target === lay || e.target.id === "addr-close") lay.style.display = "none"; });
      }
      lay.style.display = "flex"; $("#addr-embed").innerHTML = "";
      new daum.Postcode({ width: "100%", height: "100%",
        oncomplete: (d) => { $("#zip").value = d.zonecode; $("#addr1").value = d.roadAddress || d.jibunAddress; lay.style.display = "none"; $("#addr2").focus(); paint(); } }).embed($("#addr-embed"));
    };
    ["zip", "addr1", "addr2"].forEach((k) => $("#" + k).addEventListener("change", () => paint()));
    // 약관 전체 동의
    const reqs = $$(".agree-req");
    $("#agree-all").onchange = (e) => reqs.forEach((c) => (c.checked = e.target.checked));
    reqs.forEach((c) => (c.onchange = () => ($("#agree-all").checked = reqs.every((x) => x.checked))));
    // 쿠폰
    {  // 2026-12-13 쿠폰함 + 첫 구매 쿠폰 (2만원 이상 1,000원 · 처음 주문하는 연락처만 · 1회)
      const row = $(".coupon-row");
      if (row && !$("#my-coupons")) {
        row.insertAdjacentHTML("afterend", `<div id="my-coupons" style="margin-top:8px;font-size:13px"></div>`);
        const paintBox = () => {
          const list = (store.get("my_coupons", []) || []).filter((c) => !c.expires || c.expires >= new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10));
          $("#my-coupons").innerHTML = (list.length ? `<div class="muted" style="margin-bottom:4px">내 쿠폰함</div>` + list.map((c) => `<button type="button" class="mini-btn" data-cp="${esc(c.code)}" style="margin:0 6px 6px 0">${esc(c.name)} · ${won(c.min_order || 0)} 이상 · ~${esc(c.expires || "")}</button>`).join("") : "")
            + (list.some((c) => /^FIRST/.test(c.code)) ? "" : `<button type="button" class="mini-btn" id="cp-first">첫 구매 1,000원 쿠폰 받기 <span class="muted">(2만원 이상)</span></button>`);
        };
        paintBox();
        $("#my-coupons").addEventListener("click", async (e) => {
          const b = e.target.closest("[data-cp]");
          if (b) { $("#coupon-in").value = b.dataset.cp; $("#coupon-btn").click(); return; }
          if (!e.target.closest("#cp-first")) return;
          const phone = ($("#phone")?.value || "").trim();
          const { ok, d } = await api("/coupon/first", { phone });
          if (!ok) { alert(d.message || "쿠폰을 받지 못했어요."); return; }
          const list = (store.get("my_coupons", []) || []).filter((c) => c.code !== d.code);
          list.unshift({ code: d.code, name: d.name, min_order: d.min_order, expires: d.expires }); store.set("my_coupons", list.slice(0, 10));
          paintBox(); $("#coupon-in").value = d.code; $("#coupon-btn").click();
        });
      }
    }
    $("#coupon-btn").onclick = async () => {
      const code = $("#coupon-in").value.trim();
      if (!code) { coupon = ""; discount = 0; $("#coupon-msg").textContent = ""; return paint(); }
      const { ok, d } = await api("/coupon/check", { code, subtotal: sums.subtotal });
      coupon = ok ? d.code : ""; discount = ok ? d.discount : 0;
      $("#coupon-msg").textContent = ok ? `‘${d.name}’ 쿠폰이 적용되었어요. (−${won(d.discount)})` : d.message;
      $("#coupon-msg").style.color = ok ? "var(--ok)" : "var(--sale)";
      paint();
    };

    await paint();
    const usePO = !!(CFG.portone_store_id && CFG.portone_channel_key);  // 포트원(KG이니시스 등) 사용 여부
    // 결제대행사 고르기: 주소에 ?pg=kpn 이 붙으면 한국결제네트웍스 채널 (카드사 심사 캡처용), 기본은 KG이니시스
    { const q = new URLSearchParams(location.search).get("pg"); if (q) sessionStorage.setItem("po_pg", q); }
    const poChannel = () => (sessionStorage.getItem("po_pg") === "kpn" && CFG.portone_channel_key_kpn) || CFG.portone_channel_key;
    if (usePO ? typeof PortOne === "undefined" : typeof TossPayments === "undefined") {
      $("#payment-method").innerHTML = `<p class="note" style="margin:0">결제 모듈을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침해 주세요.</p>`;
      $("#pay-btn").disabled = true; return;
    }
    if (usePO) {
      $("#payment-method").innerHTML = `<label class="po-m"><input type="radio" name="pom" value="CARD" checked> <b>신용·체크카드 / 간편결제</b></label>
        <p class="muted" style="font-size:13px;margin:8px 0 0">결제창에서 카드 또는 카카오페이·네이버페이·토스페이·페이코 등 간편결제를 고를 수 있어요.</p>`;
    } else {
      const tp = TossPayments(CFG.toss_client_key);
      widgets = tp.widgets({ customerKey: TossPayments.ANONYMOUS });
      await widgets.setAmount({ currency: "KRW", value: sums.total });
      await Promise.all([
        widgets.renderPaymentMethods({ selector: "#payment-method", variantKey: "DEFAULT" }),
        widgets.renderAgreement({ selector: "#agreement", variantKey: "AGREEMENT" }),
      ]);
    }

    $("#pay-btn").onclick = async () => {
      const f = (id) => $("#" + id).value.trim();
      const need = { name: "받는 분 이름", phone: "연락처", zip: "주소", addr2: "상세 주소" };
      for (const k in need) if (!f(k)) { alert(need[k] + "을(를) 입력해 주세요."); $("#" + k).focus(); return; }
      if (digits(f("phone")).length < 9) { alert("연락처를 정확히 입력해 주세요."); $("#phone").focus(); return; }
      if (!reqs.every((c) => c.checked)) { alert("필수 약관에 동의해 주세요."); return; }
      if ($("#save-addr").checked) { store.set("addr", { name: f("name"), phone: f("phone"), email: f("email"), zip: f("zip"), addr1: f("addr1"), addr2: f("addr2") }); memberSave({ addr: store.get("addr") }); }
      else store.set("addr", null);
      await paint();  // 주소에 따른 추가 배송비 반영
      const orderId = "T" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "0");  // 영문·숫자만 (KPN 등 일부 PG는 '-' 불가)
      const first = sums.lines[0].name;
      const orderName = (first.length > 40 ? first.slice(0, 40) + "…" : first) + (sums.lines.length > 1 ? ` 외 ${sums.lines.length - 1}건` : "");
      const order = { orderId, orderName, amount: sums.total, items: cart, coupon, fromCart: !now,
        customer: { name: f("name"), phone: f("phone"), email: f("email"), zip: f("zip"), addr: f("addr1") + " " + f("addr2"), addr1: f("addr1"), addr2: f("addr2"), memo: f("memo") } };
      store.set("pending_order", order);
      if (usePO) {  // 결제창 열기 전 서버에서 금액·재고·적자 여부를 미리 확인 (돈 안 빠짐)
        const b = $("#pay-btn"); b.disabled = true;
        try {
          const dr = await api("/confirm", { pg: "portone", dry: true, orderId, amount: sums.total, items: cart, customer: order.customer, coupon, token: token() || undefined, src: visitSrc, fromCart: !now });
          if (!dr.ok) { alert(dr.d.message || "주문을 확인하지 못했어요. 잠시 후 다시 시도해 주세요."); return; }
          try { sessionStorage.setItem("dg_pay", String(Date.now())); } catch (e) {}  // 결제창 다녀오는 동안 자동 로그아웃 안 되게
          const res = await PortOne.requestPayment({
            storeId: CFG.portone_store_id, channelKey: poChannel(),
            paymentId: orderId, orderName, totalAmount: sums.total, currency: "CURRENCY_KRW", payMethod: "CARD",
            customer: { fullName: order.customer.name, phoneNumber: digits(order.customer.phone), email: order.customer.email || "order@damgosago.com" },  // 이니시스는 이메일 필수 → 안 적으면 가게 대표 주소
            redirectUrl: new URL(ROOT + "success.html?pg=portone", location.href).href,
          });
          if (!res) return;
          if (res.code != null) { if (!/취소|cancel/i.test(res.message || res.code)) alert(res.message || "결제가 완료되지 않았어요."); return; }
          location.href = ROOT + "success.html?pg=portone&paymentId=" + encodeURIComponent(res.paymentId || orderId);
        } catch (e) { alert(e.message || "결제창을 열지 못했어요."); }
        finally { b.disabled = false; }
        return;
      }
      {  // 결제창 열기 전 도매처 실시간 재고 확인 (서버 연결 안 됨·미지원이면 건너뜀 — 결제 확인 때 서버가 다시 확인)
        const sc = await api("/stock/check", { items: cart, phone: f("phone") });
        const m = (sc.d && sc.d.message) || "";
        if (!sc.ok && m && !/연결하지 못했|준비 중/.test(m)) { alert(m); return; }
      }
      try {
        try { sessionStorage.setItem("dg_pay", String(Date.now())); } catch (e) {}
        await widgets.requestPayment({
          orderId, orderName,
          successUrl: new URL(ROOT + "success.html", location.href).href,
          failUrl: new URL(ROOT + "fail.html", location.href).href,
          customerName: order.customer.name,
          customerEmail: order.customer.email || undefined,
          customerMobilePhone: digits(order.customer.phone),
          metadata: {
            items: cart.map((x) => x.id + (x.opt != null ? "-" + x.opt : "") + "x" + x.qty).join(",").slice(0, 100),
            receiver: (order.customer.name + "/" + order.customer.phone).slice(0, 100),
            address: ("[" + order.customer.zip + "] " + order.customer.addr).slice(0, 100),
            memo: (order.customer.memo || "-").slice(0, 100),
          },
        });
      } catch (e) { if (e.code !== "USER_CANCEL") alert(e.message); }
    };
  }

  // ── 결제 완료 ──
  async function initSuccess() {
    const box = $("#success");
    if (!box) return;
    const q = new URLSearchParams(location.search);
    const po = q.get("pg") === "portone", paymentId = q.get("paymentId");
    if (po && q.get("code")) {  // 모바일 결제창에서 취소·실패하고 돌아온 경우
      box.innerHTML = `<h2>결제가 완료되지 않았어요</h2><p>${esc(q.get("message") || "결제가 취소되었어요.")}</p><a class="btn btn-dark sm" style="margin:22px auto 0;max-width:220px" href="${ROOT}cart.html">장바구니로</a>`; return;
    }
    let order = store.get("pending_order", null);
    if (po && paymentId && (!order || order.orderId !== paymentId)) {  // 다른 브라우저로 돌아온 경우: 서버에 맡긴 주문서로 처리
      box.innerHTML = `<h2>결제를 확인하고 있어요…</h2>`;
      const r = await api("/confirm", { pg: "portone", paymentId, orderId: paymentId });
      if (!r.ok) { box.innerHTML = `<h2>결제가 완료되지 않았어요</h2><p>${esc(r.d.message || "")}</p><p class="muted">결제된 금액이 있다면 자동으로 취소돼요. (주문번호 ${esc(paymentId)})</p><a class="btn btn-dark sm" style="margin:22px auto 0;max-width:220px" href="${ROOT}cart.html">장바구니로</a>`; return; }
      order = { orderId: paymentId, amount: r.d.amount, orderName: r.d.orderName, fromCart: r.d.fromCart, items: (r.d.items || []).map((id) => ({ id })), customer: { name: r.d.name, phone: r.d.phone, addr: r.d.addr } };
      store.set("pending_order", order); order.__done = true;
    }
    const paymentKey = q.get("paymentKey"), orderId = po ? paymentId : q.get("orderId"), amount = po ? order?.amount : Number(q.get("amount"));
    if (!order || order.orderId !== orderId || order.amount !== amount) {
      box.innerHTML = `<h2>주문 정보를 확인할 수 없어요</h2><p>고객센터로 문의해 주세요. (주문번호 ${esc(orderId || "-")})</p>`; return;
    }
    let ok = false, msg = "";
    if (order.__done) ok = true;
    else if (API) {
      const r = await api("/confirm", { ...(po ? { pg: "portone", paymentId } : { paymentKey }), orderId, amount, items: order.items, customer: order.customer, coupon: order.coupon, token: token() || undefined, src: visitSrc });
      ok = r.ok; msg = ok ? "" : r.d.message || "결제 승인에 실패했어요.";
    } else { ok = true; msg = "테스트 모드: 결제 승인 서버가 연결되지 않아 실제 결제는 이루어지지 않았어요."; }
    if (ok) {
      if (order.fromCart) setCart([]);
      store.set("pending_order", null);
      store.set("my_orders", [{ orderId, phone: order.customer.phone, rname: order.customer.name, at: new Date().toISOString(), name: order.orderName, items: order.items.map((x) => x.id) }, ...store.get("my_orders", [])].slice(0, 30));
      box.innerHTML = `<div class="mark"><svg class="ico" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2>주문이 완료되었습니다</h2>
        <p style="margin-top:6px">${esc(order.customer.name)}님, 주문해 주셔서 감사합니다.</p>
        <dl class="kv narrow" style="margin-top:26px;text-align:left;border-top:1px solid var(--ink);padding-top:18px">
          <dt>주문번호</dt><dd><b>${esc(orderId)}</b> <button class="mini-btn" onclick="navigator.clipboard&&navigator.clipboard.writeText('${esc(orderId)}');this.textContent='복사됨'">복사</button></dd><dt>결제 금액</dt><dd>${won(amount)}</dd><dt>배송지</dt><dd>${esc(order.customer.addr)}</dd></dl>
        <p class="muted" style="margin-top:18px">영업일 기준 1~3일 안에 출고돼요. 회원가입 없이도 <b>주문·배송 조회</b>에서 <b>주문번호와 연락처</b>로 언제든 배송 상황을 확인할 수 있어요. 주문번호는 이 화면과 주문 안내 메일에 있어요.</p>
        ${msg ? `<div class="note narrow" style="margin-top:16px">${esc(msg)}</div>` : ""}
        <div style="margin-top:6px">${pushBtn(order.customer.phone, "배송 알림 받기")}</div>
        <div class="act-row" style="justify-content:center;margin-top:26px"><a class="btn btn-dark sm" href="${ROOT}orders.html?id=${encodeURIComponent(orderId)}">주문 조회</a><a class="btn btn-line sm" href="${ROOT}index.html">쇼핑 계속하기</a></div>`;
    } else {
      box.innerHTML = `<h2>결제가 완료되지 않았어요</h2><p>${esc(msg)}</p><a class="btn btn-dark sm" style="margin:22px auto 0;max-width:220px" href="${ROOT}cart.html">장바구니로</a>`;
    }
  }
  function initFail() {
    if (!$("#fail")) return;
    $("#fail-msg").textContent = new URLSearchParams(location.search).get("message") || "결제가 취소되었어요.";
  }

  // ── 주문 조회 · 취소 · 반품/교환 ──
  const soldCx = (o) => o.status === "취소완료" && (o.history || []).some((h) => h.reason === "도매처 품절");
  const stLabel = (o) => soldCx(o) ? "품절 취소" : o.status;
  function initOrders() {
    const res = $("#order-result");
    if (!res) return;
    const FLOW = ["결제완료", "상품준비중", "배송중", "배송완료"];
    const mine = store.get("my_orders", []);
    const render = (o, phone) => {
      const step = o.status === "구매확정" ? 3 : FLOW.indexOf(o.status);
      const special = step < 0;
      const canCancel = o.status === "결제완료" && !o.ordered, shipped = ["배송중", "배송완료"].includes(o.status);
      res.innerHTML = `<div class="card"><h2>주문 ${esc(o.orderId)} <span class="state${special ? "" : " done"}">${esc(stLabel(o))}</span></h2>
        ${soldCx(o) ? `<div class="note" style="margin-top:12px;border-color:#f0b4b4;background:#fff5f5"><b>주문하신 상품이 공급처에서 품절되어 주문이 취소되었습니다.</b><br>결제하신 금액은 전액 환불 처리했어요. 카드사에 따라 3~7영업일 걸릴 수 있어요. 불편을 드려 정말 죄송합니다.<br><a href="${ROOT}search.html?q=${encodeURIComponent(o.lines[0].name.split(" ").slice(0, 2).join(" "))}" style="text-decoration:underline">비슷한 상품 보러 가기 ›</a></div>` : ""}
        ${special ? "" : `<div class="track">${FLOW.map((s, i) => `<div class="${i <= step ? "on" : ""}">${s}</div>`).join("")}</div>`}
        ${trackHTML(o)}
        ${o.receipt ? `<p style="margin:10px 0 0;font-size:13px"><a href="${esc(o.receipt)}" target="_blank" rel="noopener" style="text-decoration:underline">카드 영수증 보기</a></p>` : ""}
        ${o.claim && o.claim.returnTracking ? `<div class="track-box" style="margin-top:12px"><div class="track-head"><div><span class="muted">반품 송장 · ${esc(o.claim.returnCourier || "택배")}</span> <b>${esc(o.claim.returnTracking)}</b></div><div class="track-btns"><a class="btn btn-line sm" target="_blank" rel="noopener" href="${esc(trackUrl(o.claim.returnCourier, o.claim.returnTracking))}">반품 배송 조회</a></div></div></div>` : ""}
        ${o.claim ? `<div class="note" style="margin-top:16px">${esc(o.claim.type)} 신청 (${esc(o.claim.status)}) — ${o.claim.kind ? "[" + esc(o.claim.kind) + "] " : ""}${esc(o.claim.reason)}${o.claim.photos ? ` · 사진 ${o.claim.photos}장` : ""}${o.claim.refund != null ? `<br>예상 환불액 <b>${won(o.claim.refund)}</b> (배송비 ${won(o.claim.deduct)} 차감)` : ""}</div>` : ""}
        <div style="margin-top:20px">${o.lines.map((l) => `<div class="c-row" style="grid-template-columns:1fr auto"><div><a class="nm" href="${ROOT}product/${encodeURIComponent(l.id)}.html">${esc(l.name)}</a><div class="muted">${l.qty}개</div>${l.cx ? `<div style="margin-top:4px;font-size:13px;color:var(--sale)">❌ 취소된 상품이에요 (결제 금액 환불)</div>` : l.tracking && o.lines.some((x) => x.tracking !== l.tracking) ? `<div style="margin-top:4px;font-size:13px">🚚 ${esc(l.courier || "택배")} ${esc(l.tracking)} <a href="${esc(trackUrl(l.courier, l.tracking))}" target="_blank" rel="noopener" style="text-decoration:underline">배송 조회</a></div>` : !l.tracking && o.lines.some((x) => x.tracking) ? `<div class="muted" style="margin-top:4px;font-size:13px">이 상품은 따로 보내드려요 (출고 준비 중)</div>` : ""}
          ${shipped || o.status === "구매확정" ? `<a class="mini-btn" style="display:inline-block;margin-top:6px" href="${ROOT}product/${encodeURIComponent(l.id)}.html?write=1#review">리뷰 쓰기</a>` : ""}</div><strong>${won(l.price * l.qty)}</strong></div>`).join("")}</div>
        <dl class="kv" style="margin-top:18px;border-top:1px solid var(--line);padding-top:18px">
          <dt>주문일</dt><dd>${date(o.paidAt)}</dd><dt>결제 금액</dt><dd><b>${won(o.amount)}</b>${o.discount ? ` (쿠폰 −${won(o.discount)})` : ""} · ${esc(o.method || "")}</dd>
          <dt>받는 분</dt><dd>${esc(o.receiver.name || "")}</dd><dt>배송지</dt><dd>[${esc(o.receiver.zip || "")}] ${esc(o.receiver.addr || "")}</dd>
          ${o.receiver.memo ? `<dt>배송 메모</dt><dd>${esc(o.receiver.memo)}</dd>` : ""}</dl>
        ${!canCancel && ["결제완료", "상품준비중"].includes(o.status) ? `<p class="muted" style="margin:8px 0">상품준비중이라 바로 취소할 수 없어요. 취소가 필요하시면 카카오톡으로 문의해 주세요.</p>` : ""}
        <div class="act-row">${canCancel ? `<button class="btn btn-line sm" data-act="cancel">주문 취소</button>` : ""}${!canCancel && ["결제완료", "상품준비중"].includes(o.status) ? `<button class="btn btn-line sm" data-act="prep-cancel">취소/반품</button>` : ""}
          ${shipped ? `<button class="btn btn-line sm" data-act="confirm-receipt">구매 확정</button><button class="btn btn-line sm" data-act="반품">반품 신청</button><button class="btn btn-line sm" data-act="교환">교환 신청</button>` : ""}</div>
        <div class="mini-form" id="act-form"><label class="opt-label" id="act-label"></label>
          <div id="claim-extra" hidden><select class="field" id="claim-kind" style="margin-bottom:8px"><option value="">사유를 골라 주세요</option><option>상품 불량·파손</option><option>오배송 (다른 상품·옵션)</option><option>구성품 누락</option><option>단순 변심</option><option>기타</option></select></div>
          <textarea class="field" id="act-reason" placeholder="사유를 적어 주세요"></textarea>
          <div id="claim-photo" hidden style="margin-top:10px"><label class="opt-label">사진 첨부 <span id="claim-need" class="muted"></span></label>
            <input type="file" id="claim-files" accept="image/*" multiple style="display:block;margin-top:6px">
            <p class="muted" style="font-size:12.5px;margin:6px 0 0">불량·파손 부위, 받은 상품과 상자·송장이 보이게 찍어 주세요. 최대 3장.</p>
            <div id="claim-prev" style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"></div></div>
          <button class="btn btn-dark sm" style="margin-top:10px" id="act-send">신청하기</button></div></div>`;
      // 사진: 휴대폰 원본은 크니 1280px JPEG로 줄여서 보냄
      const shrink = (file) => new Promise((ok, no) => { const img = new Image(); img.onload = () => { const k = Math.min(1, 1280 / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); ok(c.toDataURL("image/jpeg", 0.8)); }; img.onerror = () => no(new Error("사진을 읽지 못했어요. 다른 사진으로 해 주세요.")); img.src = URL.createObjectURL(file); });
      let photos = [];
      const needPhoto = () => /불량|파손|오배송|누락/.test($("#claim-kind")?.value || "");
      let act = "";
      res.onclick = async (e) => {
        const b = e.target.closest("button[data-act]");
        if (b) {
          act = b.dataset.act;
          if (act === "prep-cancel") {  // 2026-12-11 상품준비중: 취소 불가 안내 → 카카오톡 문의
            if (confirm("상품준비중으로 취소가 불가합니다.\n카카오톡으로 문의해 주세요.\n\n지금 카카오톡 상담을 열까요?")) window.open("https://pf.kakao.com/_BNdvX/chat", "_blank", "noopener");
            return;
          }
          if (act === "confirm-receipt") {
            if (!confirm("구매를 확정할까요? 확정 후에는 반품/교환 신청이 어려워요.")) return;
            const r = await api("/order/confirm-receipt", { orderId: o.orderId, phone });
            alert(r.d.message); if (r.ok) render(r.d.order, phone); return;
          }
          $("#act-label").textContent = act === "cancel" ? "취소 사유" : act + " 사유";
          const claim = act !== "cancel";
          $("#claim-extra").hidden = !claim; $("#claim-photo").hidden = !claim;
          $("#act-form").classList.add("open"); (claim ? $("#claim-kind") : $("#act-reason")).focus(); return;
        }
        if (e.target.id === "act-send") {
          const reason = $("#act-reason").value.trim(), kind = $("#claim-kind").value;
          if (act !== "cancel") {
            if (!kind) { alert("사유를 골라 주세요."); return; }
            if (kind === "기타" && !reason) { alert("기타 사유를 적어 주세요."); $("#act-reason").focus(); return; }
            if (needPhoto() && !photos.length) { alert("불량·파손·오배송·누락은 사진을 꼭 첨부해 주세요. 확인 후 바로 처리해 드려요."); return; }
          }
          e.target.disabled = true; e.target.textContent = "보내는 중…";
          const r = act === "cancel" ? await api("/order/cancel", { orderId: o.orderId, phone, reason }) : await api("/order/claim", { orderId: o.orderId, phone, type: act, kind, reason: reason || kind, photos });
          e.target.disabled = false; e.target.textContent = "신청하기";
          alert(r.d.message); if (r.ok) { photos = []; render(r.d.order, phone); }
        }
      };
      res.onchange = async (e) => {
        if (e.target.id === "claim-kind") {
          const ar = $("#act-reason"); ar.placeholder = e.target.value === "기타" ? "기타 사유를 적어 주세요 (필수)" : "자세한 내용을 적어 주세요 (선택)"; if (e.target.value === "기타") ar.focus();
          $("#claim-need").textContent = needPhoto() ? "(필수)" : "(선택)";
          let n = $("#claim-fee"); if (!n) { n = document.createElement("p"); n.id = "claim-fee"; n.className = "note"; n.style.margin = "8px 0"; $("#claim-extra").appendChild(n); }
          const one = 3000, left = Math.max(0, o.amount - (o.refunded || 0));
          const ded = act === "반품" ? Math.min(left, (o.shipping > 0 ? o.shipping : one) + one) : one * 2;
          n.hidden = !/변심/.test(e.target.value);
          n.innerHTML = act === "반품" ? `단순 변심 반품은 배송비 <b>${won(ded)}</b>(처음 배송비 + 반품 회수비)을 뺀 <b>${won(left - ded)}</b>이 환불돼요. 상품마다 반품 배송비가 더 높으면 달라질 수 있어요.`
            : `단순 변심 교환은 왕복 배송비 <b>${won(ded)}</b>을 고객님이 부담하세요.`;
        }
        if (e.target.id !== "claim-files") return;
        const files = [...e.target.files].slice(0, 3 - photos.length);
        try { for (const f of files) photos.push(await shrink(f)); } catch (x) { alert(x.message); }
        e.target.value = "";
        $("#claim-prev").innerHTML = photos.map((p, i) => `<span style="position:relative"><img src="${p}" style="width:72px;height:72px;object-fit:cover;border:1px solid var(--line)"><button type="button" data-rm="${i}" style="position:absolute;top:-6px;right:-6px;border:0;border-radius:50%;width:20px;height:20px;background:#333;color:#fff;cursor:pointer">×</button></span>`).join("");
      };
      res.addEventListener("click", (e) => { const x = e.target.closest("[data-rm]"); if (x) { photos.splice(+x.dataset.rm, 1); x.parentElement.remove(); $("#claim-prev").innerHTML = photos.map((p, i) => `<span style="position:relative"><img src="${p}" style="width:72px;height:72px;object-fit:cover;border:1px solid var(--line)"><button type="button" data-rm="${i}" style="position:absolute;top:-6px;right:-6px;border:0;border-radius:50%;width:20px;height:20px;background:#333;color:#fff;cursor:pointer">×</button></span>`).join(""); } });
    };
    const lookup = async (orderId, phone) => {
      if (!orderId || !phone) { alert("주문번호와 연락처를 입력해 주세요."); return; }
      res.innerHTML = `<p class="empty">조회하고 있어요…</p>`;
      const { ok, d } = await api("/order/lookup", { orderId, phone });
      if (!ok) { res.innerHTML = `<p class="empty">${esc(d.message)}</p>`; return; }
      render(d.order, phone);
    };
    $("#o-btn").onclick = () => lookup($("#o-id").value.trim(), $("#o-phone").value.trim());
    if ($("#f-btn")) $("#f-btn").onclick = async () => {
      const box = $("#f-result"); box.innerHTML = `<p class="muted">찾고 있어요…</p>`;
      if (!$("#f-name").value.trim() || digits($("#f-phone").value).length < 9) { box.innerHTML = `<p class="muted" style="margin-top:10px">받는 분 이름과 연락처를 입력해 주세요.</p>`; return; }
      const { ok, d } = await api("/order/find", { name: $("#f-name").value.trim(), phone: $("#f-phone").value.trim() });
      // 2026-12-13 이름·연락처로는 주문 내용을 보여 주지 않고, 주문번호를 이메일·알림으로 보내 드림 → 주문번호 + 연락처로 조회
      box.innerHTML = `<p class="muted" style="margin-top:10px">${esc((d && d.message) || "잠시 후 다시 시도해 주세요.")}</p>`;
      const ip = $("#o-phone"); if (ip && !ip.value) ip.value = $("#f-phone").value.trim();
    };
    ["f-name", "f-phone"].forEach((k) => $("#" + k)?.addEventListener("keydown", (e) => { if (e.key === "Enter") $("#f-btn").click(); }));
    {  // 이 기기에서 주문한 적 있으면 이름·연락처 채우고 구매 내역 바로 보여 줌 (로그인 불필요)
      const a = store.get("addr", null) || member() || (mine[0] && mine[0].rname ? { name: mine[0].rname, phone: mine[0].phone } : null);
      if (a && $("#f-name") && !$("#f-name").value) { $("#f-name").value = a.name || ""; $("#f-phone").value = a.phone || ""; }
      if (a && $("#o-phone") && !$("#o-phone").value) $("#o-phone").value = a.phone || "";  // 2026-12-13 자동 조회 대신 연락처만 미리 채움 (이름·연락처 조회는 주문번호를 메일로 보내므로 자동으로 누르지 않음)
    }
    if (token()) (async () => {  // 회원: 내 주문 전체
      const r = await api("/me/orders", { token: token() });
      if (!r.ok || !r.d.orders.length) return;
      const list = r.d.orders, box = document.createElement("div");
      box.className = "card"; box.style.marginBottom = "16px";
      box.innerHTML = `<h2>${esc(member()?.name || "회원")}님의 주문</h2>` + list.map((o, i) => `<div class="c-row" style="grid-template-columns:1fr auto"><div><div class="nm">${esc(o.lines[0].name)}${o.lines.length > 1 ? ` 외 ${o.lines.length - 1}건` : ""}</div><div class="muted">${esc(o.orderId)} · ${date(o.paidAt)} · ${won(o.amount)} · <b${soldCx(o) ? ' style="color:#d33"' : ""}>${esc(stLabel(o))}</b></div>${soldCx(o) ? `<div class="muted" style="color:#d33">상품이 품절되어 주문이 취소되었습니다 (전액 환불)</div>` : ""}</div><button class="mini-btn" data-m="${i}">보기</button></div>`).join("");
      $("#o-id").closest(".narrow").prepend(box);
      box.onclick = (e) => { const b = e.target.closest("button[data-m]"); if (b) { const o = list[+b.dataset.m]; render(o, o.phone); res.scrollIntoView({ behavior: "smooth" }); } };
    })();
    if (mine.length) {
      $("#my-orders").innerHTML = `<h2>이 기기에서 주문한 내역</h2>` + mine.map((m, i) => `<div class="c-row" style="grid-template-columns:1fr auto"><div><div class="nm">${esc(m.name || m.orderId)}</div><div class="muted">${esc(m.orderId)} · ${date(m.at)}</div></div><button class="mini-btn" data-i="${i}">조회</button></div>`).join("");
      $("#my-orders").style.display = "";
      $("#my-orders").onclick = (e) => { const b = e.target.closest("button[data-i]"); if (b) { const m = mine[+b.dataset.i]; $("#o-id").value = m.orderId; $("#o-phone").value = m.phone; lookup(m.orderId, m.phone); } };
    }
    // 가격 제안 내역
    const OFS = { "대기": "답변 대기", "수락": "수락됨", "거절": "거절됨", "기간만료": "기간 만료", "주문완료": "주문 완료" };
    const offerRow = (o, phone) => `<div class="c-row" style="grid-template-columns:1fr auto;align-items:center"><div>
      <a class="nm" href="${ROOT}product/${encodeURIComponent(o.product_id)}.html">${esc(o.product_name)}</a>${o.opt_name ? ` <span class="muted">[${esc(o.opt_name)}]</span>` : ""}
      <div class="muted">${esc(o.id)} · ${o.qty}개 · 개당 <del>${won(o.unit)}</del> → <b style="color:var(--ink)">${won(o.price)}</b> · 합계 ${won(o.price * o.qty)}</div>
      <div class="muted">${o.status === "대기" ? `답변 기한 ${date(o.expiresAt)}` : o.status === "수락" ? `<b style="color:var(--ok)">${date(o.payBy)}까지 주문하세요</b>` : o.status === "주문완료" ? `주문 ${esc(o.orderId)}` : ""}${o.note ? " · 판매자: " + esc(o.note) : ""}</div></div>
      <div><span class="state${o.status === "수락" ? " done" : ""}">${OFS[o.status] || esc(o.status)}</span>
      ${o.status === "수락" ? `<br><button class="btn btn-dark sm" style="margin-top:8px" data-buy="${esc(o.id)}" data-phone="${esc(phone)}">제안가로 주문</button>` : ""}</div></div>`;
    let shownOffers = [];
    const showOffers = async (ids, phone, box) => {
      const { ok, d } = await api("/offer/check", { ids, phone });
      if (!ok) { box.innerHTML = `<p class="muted">${esc(d.message)}</p>`; return; }
      shownOffers = shownOffers.filter((x) => !d.offers.some((y) => y.id === x.id)).concat(d.offers.map((x) => ({ ...x, phone })));
      box.innerHTML = d.offers.length ? d.offers.map((o) => offerRow(o, phone)).join("") : `<p class="muted">제안을 찾을 수 없어요. 제안번호와 연락처를 확인해 주세요.</p>`;
    };
    const offersSec = $("#offers");
    if (offersSec) {
      const myOf = store.get("my_offers", []);
      const groups = {};
      myOf.forEach((m) => (groups[digits(m.phone)] = groups[digits(m.phone)] || []).push(m.id));
      const mineBox = $("#offer-mine");
      mineBox.innerHTML = myOf.length ? "" : `<p class="muted" style="margin:10px 0 0">이 기기에서 보낸 제안이 없어요. 상품 페이지에서 3개 이상 선택한 뒤 ‘대량 구매 가격 제안’을 눌러 보세요.</p>`;
      Object.entries(groups).forEach(([ph, ids]) => { const div = document.createElement("div"); mineBox.appendChild(div); showOffers(ids, ph, div).then(() => div.insertAdjacentHTML("beforeend", pushBtn(ph, "답변 오면 알림 받기"))); });
      $("#of-btn").onclick = () => {
        const idv = $("#of-id").value.trim().toUpperCase(), ph = $("#of-phone").value.trim();
        if (!idv || !ph) { alert("제안번호와 연락처를 입력해 주세요."); return; }
        let div = $("#offer-found"); if (!div) { div = document.createElement("div"); div.id = "offer-found"; div.style.marginTop = "14px"; offersSec.querySelector(".card").appendChild(div); }
        showOffers([idv], ph, div);
      };
      offersSec.addEventListener("click", (e) => {
        const b = e.target.closest("[data-buy]"); if (!b) return;
        const o = shownOffers.find((x) => x.id === b.dataset.buy); if (!o) return;
        const item = { id: o.product_id, qty: o.qty, offer: o.id, offer_price: o.price, phone: b.dataset.phone };
        if (o.opt != null) item.opt = o.opt;
        store.set("buynow", [item]);
        location.href = ROOT + "checkout.html?mode=now";
      });
    }
    const qid = new URLSearchParams(location.search).get("id");
    if (qid) { const m = mine.find((x) => x.orderId === qid); $("#o-id").value = qid; const dt = $("#o-id").closest("details"); if (dt) dt.open = true; if (m) { $("#o-phone").value = m.phone; lookup(qid, m.phone); } }
  }

  // ── 고객센터 1:1 문의 ──
  // ── 대량 구매 문의 ──
  async function initBulk() {
    if (!$("#bulk")) return;
    const id = new URLSearchParams(location.search).get("id");
    if (id) {
      const p = (await getProducts([id])).find((x) => x.id === id);
      if (p) {
        $("#bk-product").value = p.name;
        const bi = $("#bulk-item"); bi.hidden = false;
        bi.innerHTML = `<img src="${esc(img(p.image))}" alt=""><div><b>${esc(p.name)}</b><div class="muted">1개 ${won(p.price)}</div></div>`;
      }
    }
    const a = store.get("addr", null) || member();
    if (a) { $("#bk-contact").value = a.phone || ""; $("#bk-email").value = a.email || ""; }
    $("#bk-btn").onclick = async () => {
      const v = (k) => $("#bk-" + k).value.trim();
      if (!v("product") || !(parseInt(digits(v("qty"))) > 0)) { alert("상품과 필요 수량을 입력해 주세요."); return; }
      if (!v("name") || digits(v("contact")).length < 9) { alert("회사·단체명(담당자)과 연락처를 입력해 주세요."); return; }
      if (!$("#bk-agree").checked) { alert("개인정보 수집·이용에 동의해 주세요."); return; }
      const text = [`[대량 구매 견적 요청]`, `상품: ${v("product")}${id ? ` (상품번호 ${id})` : ""}`, `수량: ${v("qty")}개`, v("date") && `희망 날짜: ${v("date")}`, v("price") && `희망 단가/예산: ${v("price")}`,
        v("email") && `이메일: ${v("email")}`, v("text") && `요청 사항: ${v("text")}`].filter(Boolean).join("\n");
      const b = $("#bk-btn"); b.disabled = true;
      const { ok, d } = await api("/inquiry/add", { name: v("name"), contact: v("contact"), type: "대량구매", orderId: id || "", text });
      b.disabled = false;
      alert(ok ? "견적 요청이 접수되었어요. 확인 후 연락드릴게요." : d.message);
      if (ok) ["qty", "price", "text"].forEach((k) => ($("#bk-" + k).value = ""));
    };
  }

  // ── 상품 찾아드림: 찾는 물건을 남기면 대신 찾아서 담아 줌 (1:1 문의로 접수 → 관리자 알림) ──
  function initFinder() {
    if (!$("#finder")) return;
    const q = new URLSearchParams(location.search).get("q");
    if (q) $("#fd-product").value = q;
    const a = store.get("addr", null) || member();
    if (a) { $("#fd-name").value = a.name || ""; $("#fd-contact").value = a.phone || a.email || ""; }
    $("#fd-btn").onclick = async () => {
      const v = (k) => $("#fd-" + k).value.trim();
      if (v("product").length < 2) { alert("찾는 상품을 적어 주세요."); return; }
      if (!v("name") || (digits(v("contact")).length < 9 && !/@/.test(v("contact")))) { alert("이름과 연락처(휴대폰 또는 이메일)를 입력해 주세요."); return; }
      if (!$("#fd-agree").checked) { alert("개인정보 수집·이용에 동의해 주세요."); return; }
      const text = ["[상품 찾아드림 요청]", `상품: ${v("product")}`, v("detail") && `설명: ${v("detail")}`, v("link") && `참고 링크: ${v("link")}`,
        `수량: ${v("qty") || 1}개`, v("price") && `희망 가격: ${v("price")}`].filter(Boolean).join("\n");
      const b = $("#fd-btn"); b.disabled = true;
      const { ok, d } = await api("/inquiry/add", { name: v("name"), contact: v("contact"), type: "상품찾기", orderId: "", text });
      b.disabled = false;
      if (!ok) { alert(d.message); return; }
      $("#finder").innerHTML = `<div class="done-box"><div class="mark">✓</div><h2>요청이 접수되었어요</h2><p>‘${esc(v("product"))}’을(를) 찾아서 담아 드릴게요.<br>찾으면 남겨 주신 연락처로 바로 알려 드려요. (보통 1~2일)</p><a class="btn btn-dark sm" style="max-width:220px;margin:24px auto 0" href="${ROOT}index.html">쇼핑 계속하기</a></div>`;
    };
  }

  function initCs() {
    const b = $("#inq-btn");
    if (!b) return;
    b.onclick = async () => {
      if (!$("#inq-agree").checked) { alert("개인정보 수집·이용에 동의해 주세요."); return; }
      const { ok, d } = await api("/inquiry/add", { name: $("#inq-name").value, contact: $("#inq-contact").value, type: $("#inq-type").value, orderId: $("#inq-order").value, text: $("#inq-text").value });
      alert(d.message || "오류가 났어요.");
      if (ok) ["inq-text", "inq-order"].forEach((id) => ($("#" + id).value = ""));
    };
  }

  // 2026-12-13 머리글 아이콘 줄에 '앱 설치' (휴대폰·PC 모두, 앱으로 열었으면 숨김)
  { const hi = document.querySelector(".head-icons"), lg = hi && hi.querySelector(".login-link");
    if (lg && !hi.querySelector(".hi-app") && !(matchMedia("(display-mode: standalone)").matches || window.navigator.standalone))
      void document.head.insertAdjacentHTML("beforeend", "<style>@media(min-width:900px){.hi-app{display:none!important}}</style>"),  // PC는 맨 위 띠에 있음
      lg.insertAdjacentHTML("beforebegin", `<a class="icon-btn hi-app install-link" href="#" style="display:"><img src="${ROOT}icons/icon-192.png?v=3" alt="" aria-hidden="true" width="24" height="24" style="width:24px;height:24px;border-radius:6px;margin-bottom:2px">앱 설치</a>`); }
  // 2026-12-13 맨 위 띠: 앱 설치(새 아이콘, 항상 보임) · 오늘의 운세
  { const ul = document.querySelector(".util nav"), il = ul && ul.querySelector(".install-link");
    if (ul && !ul.querySelector(".util-fx")) {
      const sa = matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
      if (il) { if (sa) il.remove(); else { il.classList.add("util-app"); if (!/SamsungBrowser/i.test(navigator.userAgent)) il.style.display = "inline-flex"; il.style.alignItems = "center"; il.style.whiteSpace = "nowrap"; il.innerHTML = `<img src="${ROOT}icons/icon-192.png?v=3" alt="" width="16" height="16" style="display:inline-block;width:16px;height:16px;border-radius:4px;margin:0 4px 0 0">앱 설치`; } }
      (il && !sa ? il : ul.firstElementChild).insertAdjacentHTML(il && !sa ? "afterend" : "beforebegin", `<a class="util-fx" href="${ROOT}fortune.html?tab=today"><b>☀️ 오늘의 운세</b></a>`);
    } }
  // ── 앱 설치 (홈 화면에 추가) ──
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register(ROOT + "sw.js?api=" + encodeURIComponent(API || "")).catch(() => {});
  let installEvt = null;
  // 삼성 인터넷의 '앱 설치'는 구글 Play 프로텍트가 "안전하지 않은 앱"으로 막음 → 삼성 인터넷에서는 설치 안내를 띄우지 않음 (크롬은 정상)
  const samsungNet = /SamsungBrowser/i.test(navigator.userAgent);
  if (window.__bip && !samsungNet) installEvt = window.__bip;  // 페이지가 뜨기 전에 온 설치 신호도 잡음 (2026-12-13)
  window.addEventListener("beforeinstallprompt", (e) => { if (samsungNet) return; e.preventDefault(); installEvt = e; $$(".install-link").forEach((a) => (a.style.display = a.classList.contains("util-app") ? "inline-flex" : a.classList.contains("fx-tile") ? "flex" : "")); });
  const iPadOS = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;  // 2026-12-15 아이패드 사파리는 UA가 맥(Macintosh)으로 옴 → 터치 되면 아이패드
  const iosDev = /iphone|ipad|ipod/i.test(navigator.userAgent) || iPadOS;
  const isIos = iosDev && !window.navigator.standalone;
  if (isIos) $$(".install-link").forEach((a) => (a.style.display = a.classList.contains("util-app") ? "inline-flex" : a.classList.contains("fx-tile") ? "flex" : ""));
  // 휴대폰에서 보이는 앱 설치 띠 (설치 가능할 때만, 닫으면 7일 동안 안 보임, 이미 앱으로 열었으면 안 보임)
  const standalone = matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  const showBar = () => {
    if (standalone || $("#app-bar") || (!/android|iphone|ipad|ipod/i.test(navigator.userAgent) && !iPadOS && !installEvt) || Date.now() < (+store.get("appbar_off", 0) || 0)) return;
    document.body.insertAdjacentHTML("beforeend", `<div id="app-bar" class="app-bar"><img src="${ROOT}icons/icon-192.png?v=3" alt="" style="border-radius:10px" width="40" height="40"><div><b>담고사고 앱 받기</b><small>홈 화면에 설치하고 더 빠르게 쇼핑하세요</small></div><a href="#" class="install-link btn-app">설치</a><button type="button" aria-label="닫기" class="app-x">✕</button></div>`);
    $("#app-bar .app-x").onclick = () => { store.set("appbar_off", Date.now() + 7 * 864e5); $("#app-bar").remove(); };
  };
  window.addEventListener("beforeinstallprompt", () => { if (!samsungNet) showBar(); });
  if (isIos) setTimeout(showBar, 1500);
  // 2026-12-13 '설치' 한 번에 설치: 크롬 설치 창 → (이미 설치) 안내 → (삼성 인터넷·카톡 등) 크롬으로 열어 바로 설치 → (아이폰) 그림 안내
  const ua = navigator.userAgent, isAndroid = /android/i.test(ua), inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp/i.test(ua);
  const isChrome = /Chrome\/\d/.test(ua) && !/SamsungBrowser|EdgA|OPR|Whale|inapp|KAKAOTALK/i.test(ua);
  const sheet = (html) => { $("#inst-sheet")?.remove(); document.body.insertAdjacentHTML("beforeend", `<div id="inst-sheet" style="position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center"><div style="background:#fff;width:100%;max-width:480px;border-radius:18px 18px 0 0;padding:22px 20px 26px;text-align:center;box-shadow:0 -6px 30px rgba(0,0,0,.2)"><img src="${ROOT}icons/icon-192.png?v=3" alt="" width="72" height="72" style="border-radius:18px"><b style="display:block;font-size:18px;margin:10px 0 6px">담고사고 앱</b>${html}<button type="button" id="inst-x" style="margin-top:10px;border:0;background:none;color:#888;font-size:14px;cursor:pointer">닫기</button></div></div>`); $("#inst-x").onclick = () => $("#inst-sheet").remove(); $("#inst-sheet").addEventListener("click", (e) => { if (e.target.id === "inst-sheet") e.currentTarget.remove(); }); };
  const doPrompt = async () => { const ev = installEvt || window.__bip; if (!ev) return false; ev.prompt(); const c = await ev.userChoice.catch(() => null); installEvt = null; window.__bip = null; if (c && c.outcome === "accepted") { $$(".install-link").forEach((a) => (a.style.display = "none")); $("#app-bar")?.remove(); $("#inst-sheet")?.remove(); } return true; };
  const installedAlready = async () => { try { return navigator.getInstalledRelatedApps ? (await navigator.getInstalledRelatedApps()).length > 0 : false; } catch (e) { return false; } };
  const toChrome = () => { const u = new URL(location.href); u.searchParams.set("install", "1"); location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.href)};end`; };
  // 크롬으로 넘어온 경우(?install=1): 설치 창을 바로 띄울 수 있게 큰 버튼을 보여 줌 (브라우저 규칙상 한 번은 눌러야 함)
  if (/[?&]install=1/.test(location.search) && !standalone) {
    const showGo = () => sheet(`<p style="margin:0 0 14px;color:#555">버튼 한 번이면 홈 화면에 설치돼요.</p><button type="button" id="inst-go" style="width:100%;height:52px;border:0;border-radius:12px;background:#e8590c;color:#fff;font-size:17px;font-weight:800;cursor:pointer">설치하기</button>`) || ($("#inst-go").onclick = doPrompt);
    if (installEvt || window.__bip) setTimeout(showGo, 300); else window.addEventListener("beforeinstallprompt", () => setTimeout(showGo, 300), { once: true });
  }
  // 2026-12-14 아이폰 설치 안내 강화: 카톡 등 앱 안 브라우저는 사파리로 바로 열기 → 사파리에서 공유 버튼 위치를 화살표로 가리킴 (아이폰은 애플 규칙상 버튼만으로 설치 불가)
  const iosGuide = () => {
    const kakao = /KAKAOTALK/i.test(ua), crios = /CriOS/i.test(ua), safari = /Safari/i.test(ua) && !crios && !/FxiOS|EdgiOS|Whale|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua) && !inApp;
    const u = new URL(location.href); u.searchParams.set("install", "1");
    if (kakao) { location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(u.href); return; }  // 카톡 → 사파리로 바로 열림
    if (inApp || (!safari && !crios)) return sheet(`<p style="margin:0 0 10px;color:#555">이 앱 안에서는 설치할 수 없어요.<br><b>사파리</b>로 열면 설치할 수 있어요.</p><p style="margin:0 0 12px;font-size:15px;line-height:1.8">오른쪽 위·아래의 <b>⋯</b> 또는 <b>공유</b> 버튼 → <b>‘Safari로 열기’</b></p><a id="inst-safari" href="x-safari-https://${u.href.replace(/^https?:\/\//, "")}" style="display:flex;align-items:center;justify-content:center;width:100%;height:48px;border-radius:12px;background:#1a73e8;color:#fff;font-size:16px;font-weight:800;text-decoration:none;margin-bottom:8px">사파리로 열기</a><button type="button" id="inst-copy" style="width:100%;height:48px;border:0;border-radius:12px;background:#e8590c;color:#fff;font-size:16px;font-weight:800">주소 복사하기 (사파리에 붙여넣기)</button>`) || ($("#inst-copy").onclick = async () => { try { await navigator.clipboard.writeText(u.href); $("#inst-copy").textContent = "복사했어요! 사파리에 붙여넣어 주세요"; } catch (e) { prompt("이 주소를 복사해 사파리에 붙여넣어 주세요", u.href); } });
    // 2026-12-15 사파리 버전별 공유 버튼 위치 (애플 안내): iOS 27 이상 아래 주소창 왼쪽 ☰ → 공유 / 26 주소창 오른쪽 ⋯ → 공유 / 25 이하 아래 공유 버튼(□↑) / 아이패드 주소창 오른쪽 □↑
    const sv = +((ua.match(/Version\/(\d+)/) || [])[1] || 0), sm = "color:#888;font-size:13.5px";
    const step1 = crios ? "주소창 오른쪽 <b>공유 버튼(□↑)</b>"
      : iPadOS ? "주소창 오른쪽 <b>공유 버튼(□↑)</b>"
      : sv >= 27 ? "아래 주소창 <b>왼쪽 ☰ 버튼</b> → 맨 위 <b>공유</b>"
      : sv === 26 ? "주소창 오른쪽 <b>⋯ 버튼</b> → <b>공유</b>"
      : sv > 0 ? "화면 아래 <b>공유 버튼(□↑)</b>"
      : "아래 주소창 왼쪽 <b>☰</b> → <b>공유</b>, 또는 주소창 오른쪽 <b>⋯</b> → <b>공유</b>, 또는 화면 아래 <b>공유 버튼(□↑)</b>";
    const arrow = !crios && !iPadOS && sv >= 27;
    sheet(`<p style="margin:0 0 12px;color:#555">${iPadOS ? "아이패드는" : "아이폰은"} 애플 규칙상 <b>두 번만</b> 눌러 주시면 설치돼요.</p>
      <div style="text-align:left;display:inline-block;font-size:15.5px;line-height:2">
        <div>① ${step1}<br><span style="${sm}">(버튼 모양이 다르면 ☰ 또는 ⋯ → 공유, 또는 □↑)</span></div>
        <div>② 목록을 올려 <b>‘홈 화면에 추가’</b> → <b>추가</b><br><span style="${sm}">목록에 없으면 맨 아래 <b>‘동작 편집’</b>에서 <b>‘홈 화면에 추가’</b>를 넣어 주세요. <b>‘웹 앱으로 열기’</b>는 켠 채로 추가.</span></div>
      </div>
      <p style="margin:10px 0 0;color:#888;font-size:13px">그러면 홈 화면에 <b>담고사고</b> 앱 아이콘이 생겨요.</p>`);
    if (arrow) document.body.insertAdjacentHTML("beforeend", `<div id="ios-arrow" style="position:fixed;left:28%;bottom:6px;transform:translateX(-50%);z-index:10001;font-size:38px;animation:iosBounce 1s infinite;pointer-events:none">⬇️</div><style>@keyframes iosBounce{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,8px)}}</style>`);
    const rm = () => $("#ios-arrow")?.remove();
    setTimeout(() => { $("#inst-sheet")?.addEventListener("click", rm); }, 0);
  };
  // 아이폰 사파리로 넘어온 경우(?install=1): 바로 안내를 보여 줌
  if (iosDev && /[?&]install=1/.test(location.search) && !standalone && !inApp) setTimeout(iosGuide, 600);
  document.addEventListener("click", async (e) => {
    if (!e.target.closest(".install-link")) return;
    e.preventDefault();
    if (await doPrompt()) return;                                                        // ① 크롬: 바로 설치 창
    if (await installedAlready()) return sheet(`<p style="margin:0;color:#555">이미 휴대폰에 설치돼 있어요.<br>홈 화면의 <b>담고사고</b> 아이콘을 눌러 주세요.</p>`);
    if (isAndroid && (!isChrome || inApp || samsungNet)) return toChrome();               // ② 삼성 인터넷·카톡 등: 크롬으로 열어 바로 설치
    if (iosDev) return iosGuide();
    // 2026-12-15 맥 사파리(터치 없음): 크롬 안내 대신 사파리 'Dock에 추가' 안내를 바로
    if (/Macintosh/.test(ua) && !iPadOS && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS|Whale/i.test(ua)) return sheet(`<p style="margin:0;color:#555">맥 사파리에서는 화면 맨 위 메뉴<br><b>파일 → ‘Dock에 추가’</b>를 눌러 주세요.</p>`);
    // ③ 크롬인데 설치 신호가 아직 안 온 경우: 3초 기다렸다가 설치 창
    const b = e.target.closest(".install-link"), t = b.textContent; b.textContent = "준비 중…";
    const ev = await new Promise((r) => { if (window.__bip) return r(window.__bip); const h = (x) => r(x); window.addEventListener("beforeinstallprompt", h, { once: true }); setTimeout(() => r(null), 3000); });
    b.textContent = t;
    if (ev) { installEvt = ev; return sheet(`<button type="button" id="inst-go" style="width:100%;height:52px;border:0;border-radius:12px;background:#e8590c;color:#fff;font-size:17px;font-weight:800;cursor:pointer">설치하기</button>`) || ($("#inst-go").onclick = doPrompt); }
    sheet(`<p style="margin:0;color:#555">이 브라우저는 바로 설치를 지원하지 않아요.<br>크롬 오른쪽 위 <b>⋮ → ‘앱 설치’</b>를 눌러 주세요.</p>`);
  });


  // ── 방문 기록 (사이트 분석용, 개인정보 없이 무작위 방문자 번호만) ──
  const visitSrc = (() => {
    let v = null;
    try { v = JSON.parse(sessionStorage.getItem("src0") || "null"); } catch (e) {}
    if (!v) {
      const ref = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer.slice(0, 200) : "";
      const ua = navigator.userAgent, app = /KAKAOTALK/i.test(ua) ? "카카오톡" : /Instagram/i.test(ua) ? "인스타그램" : /FBAN|FBAV/i.test(ua) ? "페이스북" : /NAVER\(inapp|NAVER/.test(ua) ? "네이버 앱" : /Line\//i.test(ua) ? "라인" : /BAND\//i.test(ua) ? "밴드" : /DaumApps/i.test(ua) ? "다음 앱" : "";
      v = { ref, utm: new URLSearchParams(location.search).get("utm_source") || "", app };  // app: 앱 안 브라우저(카톡·인스타 등은 주소를 안 알려 줘서 따로 구분)
      try { sessionStorage.setItem("src0", JSON.stringify(v)); } catch (e) {}
    }
    return v;
  })();
  if (API && !/admin\.html$/.test(location.pathname) && !store.get("staff", 0)) {  // 2026-12-06 관리자 로그인한 브라우저(대표님)는 방문 집계에서 뺌
    let vid = store.get("vid", "");
    if (!vid) { vid = Math.random().toString(36).slice(2, 12); store.set("vid", vid); }
    try { fetch(API + "/track/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vid, path: (/\/item(\.html)?$/.test(location.pathname) && new URLSearchParams(location.search).get("id")) ? "/product/" + new URLSearchParams(location.search).get("id") + ".html" : location.pathname.replace(/^.*\/shop/, ""), ...visitSrc }), keepalive: true }).catch(() => {}); } catch (e) {}
  }
  updateCounts(); markWished(); paintLogin(); handleLoginHash().then(initLogin); initJoin(); initFortune();
  // 🤖 AI 상품 추천: 검색창 옆 버튼 → "이런 상품 찾아요" 문장으로 찾기 (2026-11-24)
  if (DBMODE && API && !document.querySelector(".ai-btn")) {
    const sf = document.querySelector("form.search");
    if (sf) {
      sf.insertAdjacentHTML("afterend", `<button type="button" class="ai-btn" title="원하는 걸 말로 적으면 찾아드려요">🤖 AI 품목 문의</button>`);
      document.body.insertAdjacentHTML("beforeend", `<div class="ai-modal" hidden><div class="ai-box" role="dialog" aria-label="AI 상품 추천">
        <button type="button" class="ai-x" aria-label="닫기">×</button>
        <h3>🤖 어떤 상품을 찾으세요?</h3>
        <p class="ai-tip">예) 피부가 건조해서 수분크림 찾아요 · 자취방에 쓸 작은 전기포트 · 강아지 겨울 옷</p>
        <form class="ai-form"><input name="q" maxlength="200" placeholder="찾는 상품을 편하게 적어 주세요" autocomplete="off"><button class="btn btn-dark">찾기</button></form>
        <div class="ai-out"></div>
        <p class="ai-note">AI가 상품 정보를 보고 고른 참고용 추천이에요. 효능·효과를 보장하지 않으니 상세정보를 꼭 확인해 주세요.</p>
      </div></div>`);
      const m = document.querySelector(".ai-modal"), out = m.querySelector(".ai-out"), inp = m.querySelector("input");
      const open = () => { m.hidden = false; setTimeout(() => inp.focus(), 50); }, close = () => { m.hidden = true; };
      document.querySelector(".ai-btn").addEventListener("click", open);
      m.querySelector(".ai-x").addEventListener("click", close);
      m.addEventListener("click", (e) => { if (e.target === m) close(); });
      m.querySelector(".ai-form").addEventListener("submit", async (e) => {
        e.preventDefault(); const q = inp.value.trim(); if (q.length < 2) return;
        out.innerHTML = `<div class="loading-more">AI가 상품을 고르고 있어요…</div>`;
        const d = await apiGet("/catalog/ai-find?q=" + encodeURIComponent(q));
        if (!d) { out.innerHTML = `<p class="muted">잠시 후 다시 시도해 주세요.</p>`; return; }
        out.innerHTML = `<p class="ai-msg">${esc(d.msg || "")}</p><div class="grid ai-grid">${(d.items || []).map(cardHTML).join("")}</div>`;
        $$(".ai-grid .p-card", out).forEach((c, i) => { const w = (d.items[i] || {}).why; if (w) c.insertAdjacentHTML("beforeend", `<p class="ai-why">💡 ${esc(w)}</p>`); });
        markWished();
        // 🔎 더 찾기: 우리 상품을 먼저 보여 주고, 원하면 쿠팡 파트너스로 (새 탭)
        if (d.kw) {
          out.insertAdjacentHTML("beforeend", `<div class="ai-more"><button type="button" class="btn ai-more-btn">🔎 원하는 게 없나요? 더 찾기</button><div class="ai-more-out"></div></div>`);
          out.querySelector(".ai-more-btn").addEventListener("click", async (ev) => {
            const b = ev.currentTarget, mo = out.querySelector(".ai-more-out"); b.disabled = true; b.textContent = "찾는 중…";
            const r = await apiGet("/catalog/more?q=" + encodeURIComponent(d.kw));
            b.remove();
            if (!r || !(r.items || []).length) { mo.innerHTML = `<p class="muted">${esc((r && r.msg) || "더 찾은 상품이 없어요.")}</p>`; return; }
            mo.innerHTML = `<p class="ai-msg">쿠팡에서 더 찾아봤어요</p><div class="cp-grid">${r.items.map((x) => `<a class="cp-card" href="${esc(x.url)}" target="_blank" rel="sponsored noopener nofollow"><img src="${esc(x.image)}" alt="" loading="lazy"><b>${esc(x.name)}</b><span>${Number(x.price).toLocaleString()}원${x.rocket ? " · 🚀로켓" : ""}${x.free ? " · 무료배송" : ""}</span></a>`).join("")}</div>
              <p class="cp-note">이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다. 쿠팡 상품은 쿠팡에서 판매·배송합니다.</p>`;
          });
        }
      });
    }
  }
  // ❄ 겨울 눈 (12/1~2월 말) · 🎄 크리스마스 장식 (12/5~12/26, 크리스마스 20일 전부터) — 날짜는 한국 시간 기준, 자동으로 켜지고 꺼짐
  //   미리보기: ?xmas=1 (크리스마스 장식 보기) · ?xmas=0 (미리보기 끄기)
  { const sp = new URLSearchParams(location.search), k = new Date(Date.now() + 9 * 3600e3), md = (k.getUTCMonth() + 1) * 100 + k.getUTCDate();
    if (sp.get("xmas") === "1") try { sessionStorage.setItem("xmas", "1"); } catch (e) {}
    if (sp.get("xmas") === "0") try { sessionStorage.removeItem("xmas"); } catch (e) {}
    let preview = false; try { preview = sessionStorage.getItem("xmas") === "1"; } catch (e) {}
    const xmas = preview || (md >= 1126 && md <= 1226);
    const XM_DUE = 1218;  // 2026-12-13 크리스마스 전 도착 주문 마감(월일, 한국 시간) — 이 날이 지나면 안내 문구가 자동으로 빠짐
    const snow = xmas || md >= 1126 || md <= 228;  // 눈: 12월 1일부터 2월 말까지
    const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    // 2026-12-14 대표님 요청: 눈 내리는 효과 끔
    if (false && snow && !calm && !document.querySelector(".xm-snow")) { let f = ""; for (let i = 0; i < 36; i++) f += `<i style="left:${Math.random() * 100}%;animation-duration:${8 + Math.random() * 10}s;animation-delay:${-Math.random() * 18}s;font-size:${8 + Math.random() * 12}px;opacity:${0.4 + Math.random() * 0.5}">❄</i>`; document.body.insertAdjacentHTML("beforeend", `<div class="xm-snow" aria-hidden="true">${f}</div>`); }
    if (xmas && !document.body.classList.contains("xmas")) {
      document.body.classList.add("xmas");
      const head = document.querySelector("header.head");
      /* 전구 줄 장식은 뺌 (2026-11-26) */
      const mb = document.querySelector("main > .mbanner");
      if (mb) {
        if (!document.querySelector("link[data-xmfont]")) document.head.insertAdjacentHTML("beforeend", `<link data-xmfont rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@500;900&display=swap&text=${encodeURIComponent("설렘 가득!크리스마스나와 소중한 사람을 위한 선물선물 모아보기무료배송 단체답례품겨울용품")}">`);
        /* 2026-12-04 대표님 요청: 빨간 배경 + 빛나는 큰 글씨 + 눈 위에 선물(실제 판매 상품) 쌓인 배너 */
        let sp = ""; for (let i = 0; i < 26; i++) sp += `<i style="left:${Math.random() * 100}%;top:${Math.random() * 70}%;animation-delay:${-Math.random() * 4}s;transform:scale(${0.4 + Math.random()})"></i>`;
        mb.insertAdjacentHTML("beforebegin", `<section class="xm-hero xm-red"><div class="wrap"><div class="xm-box">
        <div class="xm-spark" aria-hidden="true">${sp}</div><img class="xm-treeimg" src="${ROOT}img/xmas_tree.jpg" alt="" aria-hidden="true">
        <div class="xm-txt"><span class="xm-tag">설렘 가득!</span><h2><span class="xm-hat" aria-hidden="true"></span>크리스마스</h2><p>나와 소중한 사람을 위한 선물</p><!-- 2026-12-14 대표님 요청으로 배송 마감 문구 삭제 (다시 넣지 말 것) -->
        <div class="xm-links"><a class="xm-main" href="${ROOT}search.html?q=${encodeURIComponent("선물")}">선물 모아보기</a><a href="${ROOT}search.html?free=1">무료배송</a><a href="${ROOT}search.html?bulk=1">단체 답례품</a><a href="${ROOT}category/winter.html">겨울용품</a></div></div>
        <div class="xm-gifts"></div><div class="xm-ground" aria-hidden="true"></div>
      </div></div></section>`);
        { /* 선물 사진: 홈에 이미 그려진 상품 카드에서 골라 씀 — 서버에 조회를 더 보내지 않음 (DB 부담 0) */
          const SKIP = /영양제|유산균|오메가|비타민|홍삼|콜라겐|루테인|건강기능|캡슐|분말|다이어트|슬림|체지방|효소|식이섬유|\d+\s*(정|포|mg)\b|멀티탭|콘센트|배수구|변기|방충망/;
          const pick = (n) => { const gb = document.querySelector(".xm-gifts"); if (!gb || gb.children.length) return true;
            const seen = new Set(), cards = [...document.querySelectorAll("main a[href*='product/'] img")].filter((im) => im.src && im.complete && im.naturalWidth > 80 && !/placeholder|noimg|data:/.test(im.src) && !/xmas|banner/.test(im.src) && im.closest(".xm-hero") === null && !SKIP.test(im.alt || "") && !seen.has(im.src) && seen.add(im.src));
            if (cards.length < 5 && n < 8) return false;
            gb.innerHTML = cards.sort(() => Math.random() - 0.5).slice(0, 7).map((im, i) => `<a href="${esc(im.closest("a").getAttribute("href"))}" title="${esc(im.alt || "")}" style="--i:${i}"><img src="${esc(im.src)}" alt="${esc(im.alt || "")}" loading="lazy"></a>`).join("");
            return true; };
          let n = 0; const t = setInterval(() => { if (pick(++n) || n > 8) clearInterval(t); }, 1200); }
      }
    }
  }
  // 홈 첫 배너 사진 4장: 시중(네이버 최저가)보다 싼 상품 중에서 (처음 온 손님이 직접 비교해 보도록) — 4개 미만이면 그대로
  { const art = document.querySelector(".mb-brand .mb-art");
    if (art && DBMODE && API) apiGet("/catalog/cheaper").then((d) => { const it = ((d && d.items) || []).filter(notSupp).slice().sort(() => Math.random() - 0.5).slice(0, 4);
      if (it.length < 4) return;
      art.innerHTML = it.map((p) => `<a href="${productHref(p.id)}" title="${esc(p.name)}"><img src="${esc(thumb(p.image, 400))}" alt="${esc(p.name)}" loading="lazy" decoding="async"></a>`).join(""); }); }
  { const sup = document.querySelector('.gnb a[href$="category/supplement.html"]'); if (sup && !document.querySelector('.gnb a[href$="category/food.html"]')) sup.insertAdjacentHTML("afterend", `<a href="${ROOT}category/food.html"${/\/category\/food(\.html)?$/.test(location.pathname) ? ' class="on"' : ""}>식품</a>`); }
  { const al = document.querySelector("a.all"); if (al && !document.querySelector(".cat-hall")) { const sp = new URLSearchParams(location.search), onF = /search/.test(location.pathname) && sp.get("free") === "1", onB = /search/.test(location.pathname) && sp.get("bulk") === "1";
      al.insertAdjacentHTML("afterend", `<a class="cat-hall${onF ? " on" : ""}" href="${ROOT}search.html?free=1">🚚 무료배송관</a><a class="cat-hall${onB ? " on" : ""}" href="${ROOT}search.html?bulk=1">📦 대량구매관</a><a class="cat-hall${/fortune/.test(location.pathname) && !/tab=today/.test(location.search) ? " on" : ""}" href="${ROOT}fortune.html">🔮 2027 운세</a><a class="cat-hall${/tab=today/.test(location.search) ? " on" : ""}" href="${ROOT}fortune.html?tab=today">☀️ 오늘의 운세</a><a class="cat-hall${/\/sleep(\.html)?$/.test(location.pathname) ? " on" : ""}" href="${ROOT}sleep.html">🌙 잠잘자기</a>`); if (onF || onB) al.classList.remove("on"); } }
  { const nb = document.querySelector('nav a[href$="bulk.html"]'); if (nb && !document.querySelector(".nav-bulkshop")) nb.insertAdjacentHTML("beforebegin", `<a class="nav-freeshop" href="${ROOT}search.html?free=1"><b>🚚 무료배송관</b></a><a class="nav-bulkshop" href="${ROOT}search.html?bulk=1"><b>📦 대량구매관</b></a>`); nb.remove(); }
  // 💬 고객센터 = 카카오톡 채널 1:1 채팅 (2026-11-29)
  {  // 2026-12-11 휴대폰: 맨 아래 사업자 정보는 접어 두고 꼭 필요한 링크만
    const f = $("footer .wrap"); const legal = f && [...f.children].find((x) => x.tagName === "P" && /사업자등록번호/.test(x.textContent));
    if (legal && !$("footer .f-mini")) {
      legal.insertAdjacentHTML("beforebegin", `<div class="f-mini"><a href="${ROOT}terms.html">이용약관</a><a href="${ROOT}privacy.html"><b>개인정보처리방침</b></a><a href="${ROOT}refund.html">교환·환불</a><a href="${ROOT}orders.html">주문조회</a></div>`);
      const d = document.createElement("details"); d.className = "f-legal"; d.innerHTML = `<summary>퓨어라이프 사업자 정보</summary>`; legal.before(d); d.appendChild(legal);
      if (window.matchMedia("(min-width:900px)").matches) d.open = true;
    }
  }
  { const KCH = "https://pf.kakao.com/_BNdvX/chat";
    $$("footer h4").forEach((h) => { if (/고객센터/.test(h.textContent) && !h.parentElement.querySelector(".kakao-cs")) h.parentElement.insertAdjacentHTML("beforeend", `<a class="kakao-cs" href="${KCH}" target="_blank" rel="noopener">💬 카카오톡 상담하기</a>`); });
    if (/\/cs(\.html)?$/.test(location.pathname) && !$(".kakao-cs-big")) ($("main .wrap") || $("main"))?.insertAdjacentHTML("afterbegin", `<a class="kakao-cs-big" href="${KCH}" target="_blank" rel="noopener"><b>💬 카카오톡으로 상담하기</b><span>주문·배송·교환·반품, 카톡으로 편하게 물어보세요</span></a>`);
    // 2026-12-14 오른쪽 아래 떠 있는 카톡 버튼은 뺌 (맨 아래 고객센터·고객센터 화면에 상담 버튼이 있음)
    if (false) document.body.insertAdjacentHTML("beforeend", `<a class="kakao-fab" href="${KCH}" target="_blank" rel="noopener" aria-label="카카오톡 상담"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="#3c1e1e" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.2-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.5 10-7.9S17.5 3 12 3z"/></svg></a>`); }
  { // 2026-12-14 속도 5번: 상품 화면이면 리뷰·문의를 상품 정보와 동시에 미리 요청 (예전: 상품 정보 받은 뒤에야 시작)
    const pid = $("#item-tpl") ? (new URLSearchParams(location.search).get("id") || ((location.pathname.match(/\/product\/([^/]+?)(?:\.html)?$/) || [])[1] || "").replace(/^(item|_p)$/, "")) : "";
    if (pid && API) { PRE.id = pid; PRE.rv = api("/review/list", { product_id: pid }); PRE.qa = api("/qna/list", { product_id: pid }); PRE.both = Promise.allSettled([PRE.rv, PRE.qa]); }
  }
  initListing(); initRecent(); homeCounts(); staticFresh(); homeRefresh(); bannerRefresh(); setTimeout(homePopup, 600); homeFortune(); initPopular(); (() => { const t = setTimeout(waitShow, 2000); return fillItem().finally(() => { clearTimeout(t); waitHide(); }); })().then((r) => r !== false && initDetail()); initCart(); initCheckout(); initSuccess(); initFail(); initOrders(); initCs(); initBulk(); initFinder();

})();
