#!/usr/bin/env python3
"""쇼핑몰 생성기 — data/products.csv + config.json → site/ 폴더에 정적 쇼핑몰 생성
실행: python3 build.py
생성물: 메인·카테고리·상품상세·검색·장바구니·주문결제·완료/실패·약관·공급사·관리자 페이지,
        products.json, naver_ep.txt(네이버쇼핑 EP 3.0), sitemap.xml, robots.txt
"""
import os, re, csv, json, html, shutil, datetime, hashlib, urllib.parse, urllib.request, urllib.error
import notice, seo
from pathlib import Path

ROOT = Path(__file__).parent
# 화면 파일이 바뀌면 주소 뒤 번호도 바뀌어서 손님 브라우저가 옛 파일을 쓰지 않게 함
ASSET_V = hashlib.md5(b"".join((ROOT / "static" / f).read_bytes() for f in ("style.css", "app.js"))).hexdigest()[:8]
OUT = ROOT / "site"
CFG = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
_PO = bool(CFG.get("portone_store_id") and CFG.get("portone_channel_key"))
PAY_LINE = "결제는 포트원(PortOne) 전자결제대행 서비스를 통해 안전하게 처리됩니다." if _PO else "고객님의 안전한 거래를 위해 토스페이먼츠 구매안전(에스크로) 서비스를 이용하실 수 있습니다."
PAY_SHORT = "PG 안전 결제" if _PO else "토스페이먼츠 구매안전 서비스"
PAY_FAQ = ("신용·체크카드와 간편결제(카카오페이·네이버페이·토스페이·페이코 등)를 이용하실 수 있습니다. 결제는 포트원(PortOne) 전자결제대행 서비스를 통해 안전하게 처리됩니다." if _PO
           else "신용·체크카드, 계좌이체, 가상계좌, 간편결제(토스페이 등)를 이용하실 수 있습니다. 결제는 토스페이먼츠를 통해 안전하게 처리됩니다.")
BIZ = CFG["business"]
BASE = CFG["base_url"].rstrip("/")
CATS = CFG["categories"]
SHOW_CATS = [c for c in CATS if not c.get("adult") or CFG.get("adult_verified")]
CAT_NAME = {c["slug"]: c["name"] for c in CATS}
e = html.escape
won = lambda n: f"{int(n):,}원"


# ---------------- 데이터 ----------------
def placeholder_svg(p):
    """사진이 없는 상품용 임시 이미지"""
    hue = int(hashlib.md5(p["id"].encode()).hexdigest()[:2], 16) * 360 // 256
    cat = next((c for c in CATS if c["slug"] == p["category"]), {"emoji": "📦"})
    name = e(p["name"][:16])
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl({hue},70%,92%)"/><stop offset="1" stop-color="hsl({hue},60%,80%)"/></linearGradient></defs>
<rect width="600" height="600" fill="url(#g)"/><text x="300" y="300" font-size="180" text-anchor="middle">{cat["emoji"]}</text>
<text x="300" y="440" font-size="34" font-weight="700" text-anchor="middle" fill="#333" font-family="sans-serif">{name}</text>
<text x="300" y="490" font-size="22" text-anchor="middle" fill="#666" font-family="sans-serif">상품 사진 준비중</text></svg>'''


def fix_images(ps):
    """사진 점검 결과(data/image_fix.json, tools/image_check.py) 반영: https로 바꾸기 / 서버가 대신 받기 / 다른 사진으로 교체 / 사진 없으면 내림
    상세 설명의 http 사진은 https 사이트에서 막히므로 서버가 대신 받게 함"""
    f = ROOT / "data/image_fix.json"
    if os.environ.get("NO_IMGFIX") or not f.exists():
        return ps
    fx = json.loads(f.read_text(encoding="utf-8"))
    mp, alt = fx.get("map", {}), fx.get("alt", {})
    W = str(CFG.get("worker_url") or "").rstrip("/")
    def conv(u, st):
        if st == "https":
            return "https://" + u[7:]
        if st == "proxy" and W:
            return W + "/img?u=" + urllib.parse.quote(u, safe="")
        return u
    out, dropped = [], 0
    for p in ps:
        u = p.get("image") or ""
        st = mp.get(u)
        if st == "dead":
            if p["id"] in alt:
                a, ast = alt[p["id"]]
                p["image"] = conv(a, ast)
            else:
                dropped += 1; continue
        elif st:
            p["image"] = conv(u, st)
        p["images"] = [conv(x, mp.get(x) or ("proxy" if x.startswith("http://") else "")) for x in (p.get("images") or []) if mp.get(x) != "dead"]
        if W and "http://" in (p.get("detail_html") or ""):
            p["detail_html"] = re.sub(r'(<img[^>]+src=["\'])(http://[^"\']+)', lambda m: m.group(1) + W + "/img?u=" + urllib.parse.quote(m.group(2), safe=""), p["detail_html"])
        out.append(p)
    print(f"사진 점검 반영 ({fx.get('at')}): 사진 없어 내림 {dropped}개, 교체 {sum(1 for p in out if p['id'] in alt)}개")
    return out


def load_products():
    import product_import
    rows = list(csv.DictReader((ROOT / "data/products.csv").open(encoding="utf-8-sig")))
    ss_rows, warns, excluded = product_import.load(Path(os.environ.get("DATA_DIR") or ROOT / "data"), CATS, CFG.get("customer_discount", 0), CFG.get("pricing"), CFG.get("require_detail", True),
                                                     extra=sorted((ROOT / "warehouse").glob("*.csv.gz")) if os.environ.get("WITH_WAREHOUSE") else ())  # 상품 DB용만 창고 포함
    write("price_check.json", json.dumps(excluded, ensure_ascii=False))
    # KC 인증이 필요한 품목인데 인증번호가 없는 상품 (관리자 대시보드에서 확인)
    write("kc_check.json", json.dumps([{"id": p["id"], "name": p["name"], "kind": notice.kind_of(p)} for p in ss_rows if notice.needs_kc(p) and not p.get("kc")], ensure_ascii=False))
    kw = CFG.get("hide_no_kc_words") or []
    if kw:  # 전기 난방용품인데 KC 인증번호가 없으면 판매하지 않음
        n0 = len(ss_rows)
        ex, el = re.compile(CFG.get("hide_no_kc_except") or "$^"), re.compile(CFG.get("hide_no_kc_electric") or "$^")
        def kc_risk(n):  # 손난로·핫팩처럼 전기가 아닌 건 제외, 단 충전식·USB 손난로는 전기용품
            return any(k in n for k in kw) and (not ex.search(n) or bool(el.search(n)))
        ss_rows = [p for p in ss_rows if p.get("kc") or not kc_risk(p["name"])]
        if n0 != len(ss_rows):
            print(f"KC 인증번호 없는 전기 난방용품 {n0 - len(ss_rows)}개 숨김")
    # 도매매API상품.csv 중 배송비 0원인데 도매처 확인이 안 된 상품은 확인될 때까지 숨김 (무료배송으로 잘못 보이지 않게)
    api_csv, cache_p = ROOT / "data/도매매API상품.csv", ROOT / "data/domeme_api_cache.json"
    if api_csv.exists():
        cache = json.loads(cache_p.read_text(encoding="utf-8")) if cache_p.exists() else {}
        unsure = {"DM" + r["상품코드"][2:] for r in csv.DictReader(api_csv.open(encoding="utf-8-sig"))
                  if r["상품코드"].startswith("DM") and str(r.get("공급 배송비") or "0").strip() in ("", "0")
                  and "무료" not in str((cache.get(r["상품코드"][2:]) or {}).get("ship_type", ""))}
        n0 = len(ss_rows)
        ss_rows = [p for p in ss_rows if p["id"] not in unsure]
        if n0 != len(ss_rows):
            print(f"배송비 확인 전 도매매 상품 {n0 - len(ss_rows)}개 숨김 (매일 점검 후 다시 올라감)")
    for w in warns:
        print("⚠️", w)
    seen = {r["id"] for r in rows}
    rows += [r for r in ss_rows if r["id"] not in seen]
    rows += load_used(Path(os.environ.get("DATA_DIR") or ROOT / "data") / "중고상품.csv")
    out = []
    (OUT / "img").mkdir(parents=True, exist_ok=True)
    for r in rows:
        if r.get("status", "판매중") not in ("판매중", ""):
            continue
        p = {k: (v.strip() if isinstance(v, str) else (v if v is not None else "")) for k, v in r.items()}
        p["price"] = int(p["price"] or 0)
        p["normal_price"] = int(p["normal_price"] or 0) or p["price"]
        p["shipping_fee"] = int(p["shipping_fee"] or 0)
        p["category_name"] = CAT_NAME.get(p["category"], "기타")
        br = re.sub(r"\(주\)|주식회사|㈜", "", p.get("brand", "")).strip()
        p["brand"] = "" if re.fullmatch(r"[A-Za-z.\s]{1,3}", br) or "partner" in br.lower() or "협력사" in br else br
        p["naver_low"] = int(p.get("naver_low") or 0) if CFG.get("show_naver", True) else 0
        p["save"] = p["naver_low"] - p["price"] if p["naver_low"] > p["price"] else 0
        p["desc_lines"] = [x for x in p["description"].split("|") if x.strip()]
        p.setdefault("detail_html", "")
        p["options"] = p.get("options") or []
        p["option_name"] = p.get("option_name") or "옵션"
        p["images"] = p.get("images") or []
        if p["image"] and not p["image"].startswith("http") and not (ROOT / p["image"]).exists():
            p["image"] = ""
        if not p["image"]:
            fn = f"img/p{p['id']}.svg"
            (OUT / fn).write_text(placeholder_svg(p), encoding="utf-8")
            p["image"] = fn
        elif p["image"].startswith("http"):
            pass  # 외부 이미지 주소
        out.append(p)
    # 재고 동기화 결과(data/stock.json) 반영: 품절 표시, 도매가 변동 시 12% 기준 재계산, 품절 옵션 제외
    stock = json.loads((ROOT / "data/stock.json").read_text(encoding="utf-8")) if (ROOT / "data/stock.json").exists() else {}
    import product_import as _pi
    for p in out:
        st = (stock.get("items") or {}).get(p["id"]) or {}
        p["soldout"] = bool(st.get("soldout"))
        oc_down = re.match(r"^W[0-9A-Z]{6}$", str(p["id"])) and st.get("cost") and p.get("cost") and int(st["cost"]) < int(p["cost"])
        if st.get("cost") and p.get("cost") and int(st["cost"]) != int(p["cost"]) and CFG.get("pricing") and not oc_down:  # 오너클랜은 오를 때만 (내려간 건 옵션별 가격 차이일 수 있어 그대로 둠)
            pk_ = int(p.get("pk") or 1)  # 배송비 카드수수료·배송비 포함 8% 보장·공급사 최저가까지 (원래 가격 계산과 같게)
            new = max(_pi.price1(int(st["cost"]) * pk_, int(p.get("shipping_fee") or 0), CFG["pricing"]), int(p.get("mp") or 0))
            p["price"] = new; p["normal_price"] = new; p["cost"] = int(st["cost"])
            p["qt"] = []  # 도매가가 바뀌면 수량 할인은 다음 상품 가져오기 때 다시 계산
        if st.get("opts_soldout") and p["options"]:
            gone = set(st["opts_soldout"])  # 순서(번호)는 유지하고 표시만 (장바구니의 옵션 번호가 어긋나지 않게)
            for o in p["options"]:
                o["so"] = o["v"] in gone
            if all(o.get("so") for o in p["options"]):
                p["soldout"] = True
    # 네이버 최저가보다 많이 싼 상품(절약률 큰 순)이 위로, 최저가 정보 없는 상품은 뒤로
    if CFG.get("show_naver", True):
        out.sort(key=lambda p: -(p["save"] / p["naver_low"]) if p["save"] else 1)
    hide = set(CFG.get("hide_sources") or [])
    if not os.environ.get("WITH_WAREHOUSE"):  # 정적 사이트(1GB 한도)에는 빼고 상품 DB에만 올리는 공급처
        hide |= set(CFG.get("db_only_sources") or [])
    if "ownerclan" in hide:  # 오너클랜: 정적 사이트 용량이 꽉 차서 상품 DB에만 (또는 숨김 설정 시 전부 숨김)
        before = len(out); out = [p for p in out if not re.match(r"^W[0-9A-Z]{6}$", p["id"])]
        print(f"오너클랜 상품 {before - len(out)}개 정적 사이트에서 제외")
    if not os.environ.get("WITH_WAREHOUSE") and CFG.get("catalog_api") and (ROOT / "data/db_skip.json").exists():  # 상품 DB에 없는 상품은 사이트에서도 뺌 (없는 상품 링크 방지)
        skip = set(json.loads((ROOT / "data/db_skip.json").read_text(encoding="utf-8")))
        try:  # 서버가 방금 내린 상품(사진 깨짐 신고 등)도 바로 빼기 — 홈에 없는 상품 링크가 생기지 않게
            import urllib.request
            skip |= set(json.loads(urllib.request.urlopen(urllib.request.Request(CFG["worker_url"].rstrip("/") + "/db_removed", headers={"User-Agent": "allchaeum-d1"}), timeout=20).read().decode()))
        except Exception as ex:
            print("서버에서 내린 상품 목록을 못 받음(건너뜀):", ex)
        before = len(out); out = [p for p in out if str(p["id"]) not in skip]
        if before - len(out):
            print(f"상품 DB에 없는 상품 {before - len(out)}개 정적 사이트에서 제외")
    out = fix_images(out)
    out = apply_edits(out)
    out = drop_custom_expensive(out)
    out = clean_catalog(out)
    mark_new(out)
    out.sort(key=lambda p: p["soldout"])  # 품절 상품은 목록 맨 뒤로
    return out


EDITS_VER = "0"
SITE = {}  # 관리자 › 사이트 설정 (공지 띠 문구 등)


# 주문제작(받고 나서 만드는 상품: 반품·교환이 안 돼 분쟁 위험) · 100만원 이상 고가 상품은 판매하지 않음 (대표님 2026-11-19)
CUSTOM_MADE = re.compile(r"주문\s*(제작|생산)|맞춤\s*제작|제작\s*(상품|주문|기간|소요)|주문\s*후\s*(제작|생산)|오더\s*메이드|커스텀\s*제작|"
                         r"(로고|문구|이름|사진|각인)\s*(인쇄|각인|새김|제작)|인쇄\s*(주문|제작)|판촉물\s*제작|단체\s*(복|티)\s*제작|"
                         r"[\[(]\s*(주문제작|제작)\s*[\])]")
MAX_PRICE = 500_000  # 50만원 이상 판매 안 함 (대표님 2026-11-19: 잘못 비싸게 등록된 상품 방지)


def drop_custom_expensive(ps):
    out, n_custom, n_price = [], 0, 0
    for p in ps:
        text = p.get("name", "") + " " + " ".join(str(o.get("v", "")) for o in (p.get("options") or []))
        if CUSTOM_MADE.search(text):
            n_custom += 1; continue
        try:
            price = int(float(p.get("price") or 0))
        except (TypeError, ValueError):
            price = 0
        if price >= MAX_PRICE:
            n_price += 1; continue
        out.append(p)
    print(f"판매 제외: 주문제작 {n_custom}개 · 50만원 이상 {n_price}개 (합계 {n_custom + n_price}개)")
    try:
        (ROOT / "dist").mkdir(exist_ok=True)
        (ROOT / "dist/dropped_custom_expensive.json").write_text(json.dumps({"custom": n_custom, "price": n_price}), encoding="utf-8")
    except Exception:
        pass
    return out


def apply_edits(ps):
    """관리자 화면에서 고친 상품(이름·가격·카테고리·숨김·품절·소개·표시)을 서버에서 받아 반영.
    가격은 손해 방지: 공급사 최저가, 1개 기준 순마진 8% 아래로는 내려가지 않음"""
    global EDITS_VER
    import urllib.request
    url = (CFG.get("worker_url") or "").rstrip("/") + "/edits"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "allchaeum-d1"}), timeout=15) as r:
            data = json.loads(r.read().decode("utf-8"))
    except Exception as ex:
        print("상품 수정 내역을 못 받음(이번엔 건너뜀):", ex); return ps
    global SITE
    EDITS_VER = str(data.get("ver", 0)); items = data.get("items") or {}
    try:  # SEO 일괄 수정본 (상품명·검색 키워드·요약 설명) — 서버에 64칸으로 나눠 저장
        meta = json.loads(urllib.request.urlopen(urllib.request.Request(url + "/seo", headers={"User-Agent": "allchaeum-d1"}), timeout=15).read().decode("utf-8"))
        seo_items = {}
        for b in range(int(meta.get("n", 0))):
            seo_items.update(json.loads(urllib.request.urlopen(urllib.request.Request(f"{url}/seo?b={b}", headers={"User-Agent": "allchaeum-d1"}), timeout=30).read().decode("utf-8")))
        n_seo = 0
        for p in ps:
            e = seo_items.get(p["id"])
            if e:
                n_seo += 1
                if e.get("name"): p["name"] = e["name"]
                if e.get("kw"): p["kw"] = e["kw"]
                if e.get("summary"): p["summary"] = e["summary"]; p["seo_desc"] = e["summary"]
        if seo_items:
            print(f"SEO 수정 반영: {n_seo}개 (저장 {len(seo_items)}개)")
    except Exception as ex:
        print("SEO 수정본을 못 받음(이번엔 건너뜀):", ex)
    SITE = data.get("site") or {}
    if not items:
        return ps
    import product_import as _pi
    floor_p = dict(CFG.get("pricing", {})); floor_p["net_margin"] = (floor_p.get("qty_price") or {}).get("min_net_margin", 0.08); floor_p["min_margin_won"] = 0
    slugs = {c["slug"] for c in CATS}; out, n = [], 0
    # 상세페이지 본문·사진·옵션 수정본 (크기가 커서 따로 받음)
    big_ids = [i for i, e in items.items() if e.get("big")]
    bigs = {}
    for k in range(0, len(big_ids), 100):
        try:
            bigs.update(json.loads(urllib.request.urlopen(urllib.request.Request(url + "/big?ids=" + ",".join(big_ids[k:k + 100]), headers={"User-Agent": "allchaeum-d1"}), timeout=30).read().decode("utf-8")))
        except Exception as ex:
            print("상세 수정본을 못 받음(일부 건너뜀):", ex)
    for p in ps:
        e = items.get(p["id"])
        b = bigs.get(p["id"])
        if b:
            if "detail_html" in b: p["detail_html"] = b["detail_html"]; p["desc_lines"] = []
            if b.get("images"): p["image"] = b["images"][0]; p["images"] = b["images"][1:]
            if "options" in b: p["options"] = [{"v": o["v"], "add": int(o.get("add") or 0), "so": bool(o.get("so"))} for o in b["options"]]
            if "option_name" in b: p["option_name"] = b["option_name"]
        if not e:
            out.append(p); continue
        n += 1
        if e.get("hidden"):
            continue
        if e.get("name"): p["name"] = e["name"]
        if e.get("summary"): p["summary"] = e["summary"]
        if e.get("badge"): p["badge"] = e["badge"]
        if e.get("soldout"): p["soldout"] = True
        if e.get("category") in slugs:
            p["category"] = e["category"]; p["category_name"] = CAT_NAME.get(e["category"], p.get("category_name", ""))
        if e.get("price"):
            new = int(e["price"])
            if p.get("mp"): new = max(new, int(p["mp"]))
            if p.get("cost"): new = max(new, _pi.price_from_cost(int(p["cost"]), floor_p))
            p["price"] = str(new); p["normal_price"] = str(max(new, int(p.get("normal_price") or new)))
            if p.get("qt"):
                p["qt"] = [new] + [min(int(x), new) for x in p["qt"][1:]]
        out.append(p)
    print(f"관리자 수정 반영: {n}개")
    return out


def mark_new(ps):
    """처음 올라온 날을 data/first_seen.json에 기록하고, new_days(기본 7일) 안에 들어온 상품 사진에 NEW 표시"""
    import datetime
    path = os.path.join(ROOT, "data", "first_seen.json")
    today = datetime.date.today()
    first_run = not os.path.exists(path)
    seen = {} if first_run else json.load(open(path, encoding="utf-8"))
    base = (today - datetime.timedelta(days=365)).isoformat()  # 처음 켤 때 이미 있던 상품은 NEW 아님
    days = int(CFG.get("new_days", 7))
    n = 0
    for p in ps:
        d = seen.get(p["id"])
        if not d:
            d = seen[p["id"]] = base if first_run else today.isoformat()
        p["first_seen"] = d
        if not p.get("badge") and (today - datetime.date.fromisoformat(d)).days < days:
            p["badge"] = "NEW"; n += 1
    keep = {p["id"] for p in ps}
    seen = {k: v for k, v in seen.items() if k in keep}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(seen, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    print(f"새 상품(NEW 표시): {n}개")


# 건강기능식품·성인용품은 등록하지 않음 (도매처 분류가 틀려도 이름으로 한 번 더 거름)
ADULT_WORDS = re.compile(r"성인용품|19금|성인\s?전용|콘돔|러브젤|딜도|바이브레이터|자위")
# 건강식품 분류가 아닌 곳에 섞인 건강기능식품(분류 오류)은 빼고, 건강식품은 '건강식품' 분류로만 판매
SUPP_WORDS = re.compile(r"건강기능식품|영양제|비타민|유산균|프로바이오틱|오메가\s?3|홍삼|녹용|콜라겐|루테인|밀크씨슬|글루코사민|코엔자임|다이어트\s?보조|체지방\s?감소")
# 건강식품에 쓰면 안 되는 질병·과장 표현 (식약처 기준: 질병 예방·치료 효능 표시 금지)
CLAIM_WORDS = re.compile(r"치료|완치|특효|항암|암\s?예방|당뇨|고혈압|혈압\s?강하|만병|기적|의약품|약효|부작용\s?없|100%\s?효과|살\s?빠지|살빠짐|체중\s?감량\s?보장")
def BAN(p):
    n = p["name"]
    if ADULT_WORDS.search(n):
        return True
    if p.get("category") == "supplement":
        return bool(CLAIM_WORDS.search(n))
    return bool(SUPP_WORDS.search(n))


def dedup_key(name):
    """같은 상품을 여러 도매처가 올린 경우를 찾기 위한 이름 열쇠 (괄호 문구·특수문자·공백 제거, 소문자)"""
    # 앞머리 홍보 문구([특가] (당일출고) 등)만 지우고, 규격·색상이 들어간 괄호는 남김 (A4/A3, 색상 다른 상품을 합치지 않게)
    n = re.sub(r"^(\s*(\[[^\]]{0,12}\]|\([^)]{0,12}\)|【[^】]{0,12}】))+", " ", name or "")
    n = re.sub(r"[^0-9a-zA-Z가-힣]", "", n).lower()
    n = re.sub(r"(무료배송|당일출고|당일발송|빠른배송|국내배송|정품|신상|특가|초특가|최저가|인기)", "", n)
    return n


USED_GRADE = {"S": "S급 · 거의 새것 (사용감 없음)", "A": "A급 · 사용감 적음 (잔기스 약간)", "B": "B급 · 사용감 있음 (생활기스·변색 일부)", "C": "C급 · 기능 정상, 외관 하자 있음"}


def load_used(path):
    """중고 상품: data/중고상품.csv 한 줄 = 상품 1개 (보통 수량 1). 상태등급 S/A/B/C, 하자·구성품을 상세 맨 위에 표로 보여줌"""
    if not path.exists():
        return []
    out = []
    for r in csv.DictReader(path.open(encoding="utf-8-sig")):
        name, price = (r.get("상품명") or "").strip(), re.sub(r"[^0-9]", "", r.get("판매가") or "")
        if not name or not price or not (r.get("대표이미지") or "").strip():
            continue
        code = (r.get("상품코드") or "").strip() or ("UD" + hashlib.md5(name.encode()).hexdigest()[:8])
        g = (r.get("상태등급") or "").strip().upper()[:1]
        esc = lambda t: (t or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        rows = [("상품 상태", USED_GRADE.get(g, esc(r.get("상태등급")) or "중고")), ("상태 설명", esc(r.get("상태설명"))),
                ("하자", esc(r.get("하자")) or "없음"), ("구성품", esc(r.get("구성품"))), ("사용 기간", esc(r.get("사용기간")))]
        table = "".join(f"<tr><th>{k}</th><td>{v}</td></tr>" for k, v in rows if v)
        imgs = "".join(f'<img src="{u.strip()}" alt="{esc(name)}" loading="lazy">' for u in (r.get("추가이미지") or "").split("|") if u.strip())
        desc = (f'<div class="used-box"><h3>중고 상품 안내</h3><table class="used-tbl">{table}</table>'
                f'<p class="used-note">실제 상품 사진입니다. 위에 적힌 하자는 반품 사유가 되지 않으며, 그 밖의 반품·교환은 받은 날부터 7일 안에 가능합니다(단순 변심은 왕복 배송비 고객 부담).</p></div>'
                + (r.get("상세설명") or "") + imgs)
        stock = re.sub(r"[^0-9]", "", r.get("재고") or "1") or "1"
        out.append({"id": code if code.startswith("UD") else "UD" + code, "name": f"[중고 {g}급] {name}" if g in USED_GRADE else f"[중고] {name}",
                    "category": "used", "price": price, "normal_price": price, "shipping_fee": "0", "image": r["대표이미지"].strip(),
                    "brand": "", "maker": "", "origin": "", "event": "무료배송", "badge": "중고", "summary": (r.get("상태설명") or "")[:60],
                    "description": "", "detail_html": desc, "supplier": "직영", "status": (r.get("판매상태") or "판매중").strip() if stock != "0" else "품절", "naver_low": "", "used": True})
    return out


def clean_catalog(ps):
    """① 건강기능식품·19세 상품 제외 ② 이름이 같은 중복 상품은 1개 살 때 가장 싼 것 하나만 남김"""
    ps = [p for p in ps if not BAN(p)]
    # 식품은 팔지 않음 / 이름과 실제 상품(사진)이 다른 공급사 제외
    ps = [p for p in ps if p.get("category") != "food" and not any(p["name"].startswith(b) for b in CFG.get("ban_name_prefix", []))]
    best = {}
    for p in ps:
        k = dedup_key(p["name"])
        if len(k) < 6 or p.get("category") == "used":  # 중고는 한 점 한 점이 다른 상품이라 합치지 않음  # 너무 짧은 이름(예: '원통목걸이')은 다른 상품일 수 있어 합치지 않음
            best[("id", p["id"])] = p; continue
        cur = best.get(k)
        # 같은 상품이면 품절 아닌 것 → 오너클랜(반품 적음) 우선(10% 이내 가격 차이까지) → 더 싼 것
        def pref(x):
            oc = bool(re.match(r"^W[0-9A-Z]{6}$", str(x["id"])))
            return (bool(x.get("soldout")), int(x["price"]) / (1.10 if oc else 1.0))
        if cur is None or pref(p) < pref(cur):
            best[k] = p
    kept = list(best.values())
    print(f"정리: 건강기능식품·성인 제외 후 {len(ps)}개 → 중복 상품 정리 후 {len(kept)}개 (가장 싼 것만 남김)")
    return kept


def abs_img(p):
    return p["image"] if p["image"].startswith("http") else f"{BASE}/{p['image']}"


def rate(p):
    return round((1 - p["price"] / p["normal_price"]) * 100) if p["normal_price"] > p["price"] else 0


# ---------------- 아이콘 ----------------
def ico(path, extra=""):
    return f'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"{extra}>{path}</svg>'

I_SEARCH = ico('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>')
I_HEART = ico('<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>')
I_BAG = ico('<path d="M5.5 8h13l-1 12h-11z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>')
I_BOX = ico('<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/>')
I_HOME = ico('<path d="M4 11l8-7 8 7v8.5h-5.5V14h-5v5.5H4z"/>')
I_USER = ico('<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c1.2-3.8 4-5.6 7.5-5.6s6.3 1.8 7.5 5.6"/>')
I_MENU = ico('<path d="M4 7h16M4 12h16M4 17h16"/>')
I_TRUCK = ico('<path d="M2.5 6.5h11v10h-11zM13.5 10h4l3 3v3.5h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>')
I_SHIELD = ico('<path d="M12 3.5l7 2.5v5.5c0 4.2-3 7.3-7 9-4-1.7-7-4.8-7-9V6z"/><path d="M9 12l2.2 2.200L15.2 10"/>')
I_RETURN = ico('<path d="M4 9h11a4.5 4.5 0 0 1 0 9H8"/><path d="M7.5 5.500L4 9l3.5 3.5"/>')
I_TAG = ico('<path d="M3.5 12.500V4.500h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.3"/>')
I_CHAT = ico('<path d="M4 5.500h16v11H10l-4.5 3.500v-3.500H4z"/>')
I_PHONE = ico('<path d="M6.5 3.500h3l1.5 4-2 1.500a11 11 0 0 0 6 6l1.5-2 4 1.500v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.500a2 2 0 0 1 2-2z"/>')


# ---------------- 공통 레이아웃 ----------------
CHROME = {}
GUIDE_TXT = {}
GUIDE_CUT = {"g1": ("<tr><th>배송</th>", "<tr><th>교환·반품 비용</th>"), "g2": ("<tr><th>반품 방법</th>", "</table></section>"), "g3": ('<span class="bulk-ico"', '</a>\n<div class="d-share">'), "g4": ('<section class="tab-sec" id="review">', '<section class="tab-sec" id="guide">')}


def layout(title, body, root="./", desc="", canonical="", extra_head="", scripts="", og_img="", active="", lite=False):
    desc = desc or CFG["slogan"]
    verify = ""
    if CFG.get("naver_site_verification"):
        verify += f'<meta name="naver-site-verification" content="{e(CFG["naver_site_verification"])}">'
    if CFG.get("google_site_verification"):
        verify += f'<meta name="google-site-verification" content="{e(CFG["google_site_verification"])}">'
    public_cfg = {k: CFG.get(k) for k in ("toss_client_key", "portone_store_id", "portone_channel_key", "portone_channel_key_kpn", "worker_url", "free_shipping_over", "shop_name", "catalog_api", "remote_ship")}
    public_cfg["member_rate"] = (CFG.get("member_discount") or {}).get("rate", 0)  # 비율만 공개 (마진 값은 서버에만)
    if os.environ.get("CATALOG_API"):  # 테스트용: 설정을 안 바꾸고 DB 모드로 빌드
        public_cfg["catalog_api"] = CFG["catalog_api"] = True
    if CFG.get("catalog_api"):
        public_cfg["cat_names"] = {c["slug"]: c["name"] for c in CFG["categories"]}
    name = e(CFG["shop_name"])
    on = lambda c: ' class="on"' if active == c["slug"] else ""
    gnb = "".join(f'<a href="{root}category/{c["slug"]}.html"{on(c)}>{e(c["name"])}</a>' for c in SHOW_CATS)
    word = '담고<sup class="go">Go</sup>사고<sup class="go">Go</sup>'  # 한글 담고사고가 메인, 영어 Go는 작게
    logo = f'<a class="logo" href="{root}index.html" aria-label="{e(name)} 홈"><span class="logo-box"><img class="logo-3d" src="{root}icons/logo3d.png" alt="담고사고(담Go사Go)" width="578" height="148"><span class="logo-tag">담고 사고, 매일 쓰는 생활용품 쇼핑몰</span></span></a>'
    cfg_js = f"<script>window.SHOP_CFG={json.dumps(public_cfg, ensure_ascii=False)}</script>"
    top = f'''<div class="util"><div class="wrap"><span>{(f'<a href="{e(SITE.get("notice_link"))}" style="color:inherit"><b>{e(SITE["notice"])}</b></a>' if SITE.get("notice_link") else f'<b>{e(SITE["notice"])}</b>') if SITE.get("notice") else "무료배송 상품 따로 모아보기 · 회원가입 없이 바로 주문"}</span>
<nav><a href="#" class="install-link" style="display:none">앱 설치</a><a href="{root}login.html"><b>3초 간편가입</b></a><a href="{root}find.html"><b>상품 찾아드림</b></a><a href="{root}bulk.html">대량 구매</a><a href="{root}orders.html">주문·배송 조회</a><a href="{root}cs.html">고객센터</a><a href="{root}seller.html">공급사 입점</a></nav></div></div>
<header class="head"><div class="wrap">{logo}
<form class="search" action="{root}search.html" role="search"><input name="q" placeholder="찾으시는 상품을 검색해 보세요" aria-label="상품 검색"><button aria-label="검색">{I_SEARCH}</button></form>
<div class="pop" id="pop" hidden><button class="pop-tick" type="button" aria-expanded="false" aria-label="인기 순위 보기"><span class="pop-lb">인기</span><span class="pop-roll"></span><span class="pop-ar">&#9662;</span></button><div class="pop-list" role="dialog" aria-label="인기 순위 TOP 10"></div></div>
<div class="head-icons"><a class="icon-btn login-link" href="{root}login.html">{I_USER}<span class="login-txt">로그인·가입</span></a><a class="icon-btn" href="{root}orders.html">{I_BOX}주문조회</a>
<a class="icon-btn" href="{root}wish.html">{I_HEART}찜<span class="count" data-count="wish" style="display:none">0</span></a>
<a class="icon-btn" href="{root}cart.html">{I_BAG}장바구니<span class="count" data-count="cart" style="display:none">0</span></a></div>
</div></header>
<nav class="gnb" aria-label="카테고리"><div class="wrap"><a class="all" href="{root}search.html">전체 상품</a>{gnb}</div></nav>
'''
    bot = f'''
<footer><div class="wrap">
<div class="f-top"><div>{logo}<p>{e(CFG["slogan"])}</p><p class="give-foot">💛 구매하실 때마다 수익의 일부가 어려운 이웃 후원으로 쓰입니다.</p></div>
<div><h4>고객센터</h4><div class="tel">{e(BIZ["phone"])}</div><p>{e(BIZ["cs_hours"])}<br>{e(BIZ["email"])}</p></div>
<div><h4>쇼핑 안내</h4><ul><li><a href="{root}orders.html">주문·배송 조회</a></li><li><a href="{root}cs.html">자주 묻는 질문</a></li><li><a href="{root}cs.html#inquiry">1:1 문의</a></li><li><a href="{root}refund.html">교환·환불 안내</a></li></ul></div>
<div><h4>회사</h4><ul><li><a href="{root}terms.html">이용약관</a></li><li><a href="{root}privacy.html"><b>개인정보처리방침</b></a></li><li><a href="{root}seller.html">공급사 입점</a></li><li><a href="#" class="install-link" style="display:none">앱 설치하기</a></li></ul></div></div>
<p>상호 {e(BIZ["company"])} · 대표 {e(BIZ["ceo"])} · 사업자등록번호 {e(BIZ["biz_no"])} · 통신판매업신고 {e(BIZ["mail_order_no"])}{(" · 건강기능식품판매업신고 " + e(BIZ["health_food_no"])) if BIZ.get("health_food_no") else ""} <a href="https://www.ftc.go.kr/bizCommPop.do?wrkr_no={"".join(ch for ch in BIZ["biz_no"] if ch.isdigit())}" target="_blank" rel="noopener" style="text-decoration:underline">사업자정보 확인</a><br>
주소 {e(BIZ["address"])} · 전화 {e(BIZ["phone"])} · 이메일 {e(BIZ["email"])} · 개인정보보호책임자 {e(BIZ["privacy_officer"])} · 호스팅 제공 GitHub, Inc.<br>
{PAY_LINE}<br>
© {datetime.date.today().year} {name}. All rights reserved.</p>
</div></footer>
<nav class="tabbar" aria-label="하단 메뉴"><a href="{root}index.html">{I_HOME}홈</a><a href="{root}search.html">{I_MENU}전체</a><a href="{root}orders.html">{I_BOX}주문조회</a>
<a href="{root}wish.html">{I_HEART}찜<span class="count" data-count="wish" style="display:none">0</span></a><a href="{root}cart.html">{I_BAG}장바구니<span class="count" data-count="cart" style="display:none">0</span></a></nav>
'''
    if lite:  # 상품 페이지: 머리·꼬리·설정은 공용 파일(chrome.js)에서 (페이지 용량 절반)
        CHROME.setdefault(root, (json.dumps(public_cfg, ensure_ascii=False), top.replace(' class="on"', ""), bot))
        cfg_js, top, bot = "", f'<script src="{root}chrome.js?v={ASSET_V}"></script><script>CH.top()</script>', "<script>CH.bot()</script>"
    return f'''<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>{e(title)}</title><meta name="description" content="{e(desc)}">
{f'<link rel="canonical" href="{canonical}">' if canonical else ""}
<meta property="og:type" content="website"><meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}"><meta property="og:site_name" content="{name}">
{f'<meta property="og:image" content="{og_img}">' if og_img else ""}
{verify}<meta name="theme-color" content="#fdf8ef">
<link rel="icon" href="{root}favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="{root}icons/icon-180.png?v=2"><link rel="manifest" href="{root}manifest.json">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="{name}">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@1,700&text=Go&display=swap"><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;600;700&display=swap">
<link rel="stylesheet" href="{root}style.css?v={ASSET_V}">{extra_head}
{cfg_js}
</head><body data-root="{root}">
{top}<main>{body}</main>{bot}{scripts}<script src="{root}app.js?v={ASSET_V}"></script>
</body></html>'''


def ship_text(p, short=False):
    """배송비 표시: 무료배송 / 배송비 3,000원 / 배송비 3,000원 (N개마다)"""
    fee, sn = int(p.get("shipping_fee") or 0), int(p.get("sn") or 0)
    if not fee:
        return "무료배송"
    t = "배송비 " + won(fee)
    if short:
        return t
    return t + (" (1개마다)" if sn == 1 else f" ({sn}개마다)" if sn > 1 else "")


def card(p, root):
    r = rate(p)
    img = p["image"] if p["image"].startswith("http") else root + p["image"]
    return f'''<a class="p-card{' is-soldout' if p.get("soldout") else ''}" href="{root}product/{p["id"]}.html">
<div class="p-thumb"><img src="{e(img)}" alt="{e(p["name"])}" loading="lazy">{f'<span class="badge {e(p["badge"])}">{e(p["badge"])}</span>' if p["badge"] else ""}{'<span class="soldout-cover">일시품절</span>' if p.get("soldout") else ""}
<button class="wish-btn" data-wish="{e(p["id"])}" aria-label="찜하기">{I_HEART}</button></div>
<div class="p-brand">{e(p["brand"])}</div><div class="p-name">{e(p["name"])}</div>
<div class="p-price">{f'<span class="rate">{r}%</span>' if r else ""}<span>{won(p["price"])}</span>{f"<del>{won(p['normal_price'])}</del>" if r else ""}</div>
<div class="p-ship{'' if p["shipping_fee"] else ' free'}">{ship_text(p, True)}{f' · {int(p["mq"])}개부터' if int(p.get("mq") or 1) > 1 else ""}</div></a>'''


def write(path, text):
    f = OUT / path
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text, encoding="utf-8")


PRICE_BAR = '''<div class="price-filter" role="group" aria-label="가격대"><button data-pf="" class="on">전체 가격</button><button data-pf="0-10000">~1만원</button><button data-pf="10000-30000">1~3만원</button><button data-pf="30000-50000">3~5만원</button><button data-pf="50000-">5만원~</button><button class="free-only" data-free="1">무료배송만</button></div>'''
SORT_BAR = '''<div class="sort" role="group" aria-label="정렬"><button data-sort="rec" class="on">추천순</button><button data-sort="low">낮은 가격순</button>
<button data-sort="high">높은 가격순</button><button data-sort="sale">할인율순</button><button data-sort="name">이름순</button></div>'''


def listing(title, mode, items, root, cat="", count=None):
    """목록 틀: 첫 화면은 미리 그려 두고(검색엔진용), 정렬·페이지는 app.js가 처리"""
    n = len(items) if count is None else count
    return f'''<div class="wrap" id="listing" data-mode="{mode}" data-cat="{cat}">
<div class="list-head"><h1 id="list-title">{e(title)}<span class="cnt" id="list-count">{n:,}개</span></h1>{SORT_BAR}</div>{PRICE_BAR if mode != "wish" else ""}
<div class="grid" id="list-grid">{"".join(card(p, root) for p in items[:40])}</div><div class="pager" id="pager"></div>{f'<a class="find-bar" href="{root}find.html"><b>원하는 상품이 안 보이나요?</b> 남겨 주시면 대신 찾아서 담아 드려요 &rsaquo;</a>' if mode in ("search", "cat") else ""}</div>'''


# ---------------- 페이지 ----------------
BUILT_AT = __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(timespec="seconds")  # 상품 페이지가 만들어진 시각 (관리자가 그 뒤에 고치면 최신 화면으로)
_IN_DB = {}
def in_db(pid):
    """홈에 거는 상품이 상품 DB(D1)에 실제로 있는지 (아직 DB에 안 올라간 새 상품이면 홈 링크가 '상품 없음'이 됨). 확인 못 하면 있다고 봄"""
    if pid not in _IN_DB:
        try:
            u = CFG["worker_url"].rstrip("/") + "/catalog/item?id=" + urllib.parse.quote(pid)
            urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "allchaeum-d1"}), timeout=10).read()
            _IN_DB[pid] = True
        except urllib.error.HTTPError as ex:
            _IN_DB[pid] = ex.code != 404
        except Exception:
            _IN_DB[pid] = True
    return _IN_DB[pid]


def db_counts():
    """상품 DB(사이트 전체) 실제 개수 — 첫 화면에 정적 페이지 상품 수(일부) 대신 보여 줌. 못 받으면 None"""
    try:
        c = json.loads(urllib.request.urlopen(urllib.request.Request(CFG["worker_url"].rstrip("/") + "/catalog/counts", headers={"User-Agent": "allchaeum-d1"}), timeout=20).read().decode())
        total = sum(int(v or 0) for k, v in c.items() if not k.startswith("_") and k != "winter")
        return {"total": total, "free": int(c.get("_free") or 0), **{k: int(v or 0) for k, v in c.items()}} if total else None
    except Exception as ex:
        print("상품 DB 개수를 못 받음(정적 개수로 표시):", ex); return None


def build_home(ps):
    DC = db_counts() if CFG.get("catalog_api") else None  # 상품 DB 전체 개수 (있으면 이 숫자로)
    N_ALL = DC["total"] if DC else len(ps)
    # 수량 할인 최대 비율 (상품 중 가장 많이 내려가는 값, 내림)
    max_deal = int(max([(1 - p['qt'][-1] / p['qt'][0]) * 100 for p in ps if p.get('qt')] or [0]) + 1e-9)
    ld = {"@context": "https://schema.org", "@type": "WebSite", "name": CFG["shop_name"], "alternateName": CFG.get("shop_name_alt") or [], "url": BASE + "/",
          "potentialAction": {"@type": "SearchAction", "target": BASE + "/search.html?q={q}", "query-input": "required name=q"}}
    # 첫 화면 전시는 '다른 곳보다 싸거나 같은' 상품 먼저: 공급사가 정한 온라인 최저 판매가(mp)와 같거나 낮게 파는 상품
    # (다른 판매처는 이 가격 아래로 팔 수 없음) → 그다음 나머지. 같은 순서 안에서는 원래 순서 유지
    def cheap(p):
        mp = int(p.get("mp") or 0)
        return bool(mp) and int(p["price"]) <= mp
    n_cheap = sum(1 for p in ps if cheap(p))
    print(f"첫 화면 우선 전시(최저 판매가 이하): {n_cheap}개")
    home_ps = sorted(ps, key=lambda p: (0 if cheap(p) else 1))  # 안정 정렬
    by_cat = {c["slug"]: [p for p in home_ps if in_cat(p, c["slug"])] for c in SHOW_CATS}
    art = [p for p in ps if p["image"].startswith("http")][:4] or ps[:4]
    tiles = "".join(f'<a href="category/{c["slug"]}.html">{e(c["name"])}<small>{((DC or {}).get(c["slug"]) or len(by_cat[c["slug"]])):,}개</small></a>' for c in SHOW_CATS if by_cat[c["slug"]])
    top = sorted([c for c in SHOW_CATS if len(by_cat[c["slug"]]) >= 4], key=lambda c: -len(by_cat[c["slug"]]))[:4]
    sections = "".join(f'''<section class="section"><div class="wrap"><div class="sec-head"><div><h2>{e(c["name"])}</h2></div><a href="category/{c["slug"]}.html">더 보기</a></div>
<div class="grid">{"".join(card(p, "./") for p in [x for x in by_cat[c["slug"]][:12] if in_db(x["id"])][:4])}</div></div></section>''' for c in top)
    def pics(cat, n=4):
        pool = [p for p in (by_cat.get(cat) or home_ps) if p["image"].startswith("http") and not p.get("soldout")]
        cp = [p for p in pool if cheap(p)]
        if len(cp) >= n:  # 최저 판매가 이하 상품이 충분하면 그것만
            pool = cp
        step = max(1, len(pool) // (n * 7))
        picked = []
        for p in pool[::step][:n * 3]:
            if len(picked) < n and in_db(p["id"]):
                picked.append(p)
        return "".join(f'<a href="product/{p["id"]}.html" title="{e(p["name"])}"><img src="{e(p["image"])}" alt="{e(p["name"])}" loading="lazy"></a>' for p in picked)
    # 새로 들어온 상품: 한 종류만 몰리지 않게 카테고리마다 돌아가며 1개씩 (사진 있는·품절 아닌 상품, 같은 카테고리 안에서도 비슷한 상품 피하기)
    pools = [[p for p in by_cat[c["slug"]] if p["image"].startswith("http") and not p.get("soldout")] for c in SHOW_CATS]
    pools = [([p for p in pl if cheap(p)] if sum(1 for p in pl if cheap(p)) >= 2 else pl) for pl in pools]  # 카테고리마다 최저 판매가 이하 상품 먼저
    pools = sorted([pl for pl in pools if pl], key=len, reverse=True)
    mixed, seen_w = [], set()
    for rnd in range(30):
        for pl in pools:
            if len(mixed) >= 8:
                break
            step = max(1, len(pl) // 30)
            if rnd * step < len(pl):
                cand = pl[rnd * step]
                toks = {t for t in re.split(r"[^0-9A-Za-z가-힣]+", cand["name"]) if len(t) >= 2} | ({"가방"} if re.search(r"가방|백|파우치|클러치|케이스", cand["name"]) else set())
                if toks & seen_w or not in_db(cand["id"]):  # 이미 고른 상품과 겹치는 단어(가방류 등)가 있거나 아직 DB에 없으면 건너뜀
                    continue
                seen_w |= toks; mixed.append(cand)
        if len(mixed) >= 8:
            break
    mixed = mixed or ps[:8]
    rate_m = round(((CFG.get("member_discount") or {}).get("rate") or 0) * 100)
    slides = [
        ("brand", "담Go사Go", "좋은 물건을,<br>군더더기 없는 가격으로.", f"유통 수수료를 덜어낸 정직한 가격 · 상품 {N_ALL:,}개 · 무료배송 {(DC['free'] if DC else sum(1 for x in ps if not x['shipping_fee'])):,}개", "search.html", "전체 상품 보기", pics("living")),
        ("sleep", "숙면 주파수 · 무료", "잠을 못 주무시나요?<br>편안하게 주무세요", "432Hz · 963Hz 수면 주파수를 지금 바로 무료로 들어보세요", "sleep.html", "주파수 듣기", '<svg class="mb-moon" viewBox="0 0 200 160" width="200" height="160" aria-hidden="true"><circle cx="120" cy="70" r="46" fill="#fff6d8"/><circle cx="140" cy="56" r="42" fill="#3b3470"/><path d="M10 120q25-22 50 0t50 0 50 0 50 0" fill="none" stroke="#b9b0ff" stroke-width="5" stroke-linecap="round"/><path d="M10 142q25-22 50 0t50 0 50 0 50 0" fill="none" stroke="#8f86ff" stroke-width="5" stroke-linecap="round"/><circle cx="40" cy="40" r="3" fill="#fff"/><circle cx="70" cy="20" r="2" fill="#fff"/><circle cx="185" cy="30" r="2.5" fill="#fff"/></svg>'),
        ("winter", "겨울 준비", "추위 오기 전에,<br>겨울용품 한 번에!", f"핫팩·목도리·장갑·방한용품 {((DC or {}).get('winter') or len(by_cat.get('winter', []))):,}개", "category/winter.html", "겨울용품 보기", pics("winter")),
        ("office", "기업·학교 구매", "사무실·학교 비품은<br>담Go사Go 오피스", f"문구·사무용품 {((DC or {}).get('office') or len(by_cat.get('office', []))):,}개 · 견적서 바로 발급", "category/office.html", "문구·사무 보기", pics("office")),
    ]
    if max_deal >= 2:
        slides.append(("deal", "담을수록 할인", "같은 상품 2개부터<br>자동으로 할인", "쿠폰·적립금 없이 장바구니에서 바로 내려가요", "search.html", "상품 담으러 가기", pics("kitchen")))
    if rate_m:
        slides.append(("member", "회원 혜택", f"3초 간편가입하면<br>회원 {rate_m}% 더 할인", "가입 없이도 주문할 수 있지만, 회원이면 매번 더 싸게", "login.html", "3초 간편가입", pics("fashion")))
    slides.append(("bulk", "대량 구매", "단체·기업 구매는<br>대량 문의로 편하게", "단체·행사·회사 구매 · 여러 곳 배송", "bulk.html", "견적 요청하기", pics("tools")))
    def slide(i, k, tag, h, sub, href, btn, art_):
        hid = "" if i == 0 else ' aria-hidden="true" tabindex="-1"'
        return (f'<div class="mb-slide mb-{k}"{hid}><a class="mb-txt" href="{href}"><span class="mb-tag">{e(tag)}</span><h2>{h}</h2>'
                f'<p>{e(sub)}</p><span class="mb-btn">{e(btn)} &rsaquo;</span></a><div class="mb-art">{art_}</div></div>')
    banner = "".join(slide(i, *x) for i, x in enumerate(slides))
    dots = "".join(f'<button aria-label="{i + 1}번 배너"{" class=on" if i == 0 else ""}></button>' for i in range(len(slides)))
    body = f'''<section class="mbanner" aria-roledescription="carousel" aria-label="이벤트 배너"><div class="wrap"><div class="mb-box"><div class="mb-track">{banner}</div>
<div class="mb-ctrl"><span class="mb-count"><b>1</b> / {len(slides)}</span><button class="mb-prev" aria-label="이전 배너">&lsaquo;</button><button class="mb-next" aria-label="다음 배너">&rsaquo;</button><button class="mb-play" aria-label="자동 넘김 멈춤">&#10074;&#10074;</button></div>
<div class="mb-dots">{dots}</div></div></div></section>
<section class="office-band"><div class="wrap"><div><small>OFFICE · 기업·학교 구매</small><b>사무실·학교 비품은 담Go사Go 오피스</b>
<span>문구·사무용품 {len(by_cat.get("office", [])):,}개 · 견적서 바로 발급 · 많이 살수록 할인</span></div>
<div class="office-btns"><a class="btn" href="category/office.html">문구·사무 보기</a><a class="btn btn-ghost" href="bulk.html">기업 견적 문의</a></div></div></section>
<div class="benefits"><div class="wrap">
<div>{I_TRUCK}<p><b><a href="search.html?free=1" style="color:inherit">무료배송 {sum(1 for x in ps if not x["shipping_fee"]):,}개</a></b><span>같은 상품은 여러 개 사도 배송비 한 번</span></p></div>
<div>{I_TAG}<p><b>정직한 가격</b><span>수수료 거품을 뺀 판매가</span></p></div>
<div>{I_SHIELD}<p><b>안전 결제</b><span>{PAY_SHORT}</span></p></div>
<div>{I_RETURN}<p><b>7일 교환·반품</b><span>받아보고 결정하세요</span></p></div></div></div>
<section class="section"><div class="wrap"><div class="sec-head"><div><h2>새로 들어온 상품</h2><p>이번 주에 새로 만나보실 수 있는 상품입니다.</p></div><a href="search.html">전체 {N_ALL:,}개 보기</a></div>
<div class="grid">{"".join(card(p, "./") for p in mixed)}</div></div></section>
<section class="section"><div class="wrap"><div class="sec-head"><div><h2>카테고리</h2></div></div><div class="cat-tiles">{tiles}</div></div></section>
{sections}
<section class="section pop-home" id="pop-home" hidden><div class="wrap"><div class="sec-head"><div><h2>인기 순위 TOP 10</h2><p>최근 많이 본 상품과 추천 상품이에요.</p></div></div><ol class="pop-grid"></ol></div></section>
<section class="section" id="recent-box" style="display:none"><div class="wrap"><div class="sec-head"><div><h2>최근 본 상품</h2></div></div><div class="grid" id="recent-grid"></div></div></section>
<div class="section last"></div>'''
    alt = (CFG.get("shop_name_alt") or [""])[0]
    write("index.html", layout(f'{CFG["shop_name"]}({alt}) — {CFG["slogan"]}' if alt else f'{CFG["shop_name"]} — {CFG["slogan"]}', body, "./", canonical=BASE + "/", og_img=BASE + "/icons/og.jpg",
          desc=f'{CFG["shop_name"]}({alt}) 온라인 쇼핑몰 — 생활용품·주방·문구·겨울용품을 담고, 사고. {CFG["slogan"]}',
          extra_head=f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>'))


def in_cat(p, slug):
    """겨울용품은 원래 카테고리 + 겨울용품 카테고리 양쪽에"""
    return p["category"] == slug or (slug == "winter" and bool(p.get("winter")))


def build_categories(ps):
    for c in CATS:
        if not any(in_cat(p, c["slug"]) for p in ps):
            continue  # 상품 없는 카테고리(식품·성인 등)는 페이지를 만들지 않음
        if c.get("adult") and not CFG.get("adult_verified"):
            body = f'''<div class="wrap page"><div class="done-box"><div class="mark" style="font-weight:700">19</div><h2>청소년 이용불가</h2>
<p>이 카테고리는 만 19세 이상 성인인증 후 이용하실 수 있습니다.<br>성인인증 서비스를 준비하고 있습니다.</p></div></div>'''
            write(f'category/{c["slug"]}.html', layout(f'{c["name"]} — {CFG["shop_name"]}', body, "../"))
            continue
        items = [p for p in ps if in_cat(p, c["slug"])]
        body = f'<div class="wrap"><div class="crumb"><a href="../index.html">홈</a> / {e(c["name"])}</div></div>' + listing(c["name"], "cat", items, "../", c["slug"])
        write(f'category/{c["slug"]}.html', layout(f'{c["name"]} — {CFG["shop_name"]}', body, "../", active=c["slug"],
              desc=f'{CFG["shop_name"]} {c["name"]} 상품 {len(items)}개.', canonical=f'{BASE}/category/{c["slug"]}.html'))


def deal_shown(p):
    """3개 살 때 3% 이상 싸질 때만 안내 표시 (가격 계산은 항상 적용)"""
    qt = p.get("qt") or []
    return bool(len(qt) >= 3 and not p.get("soldout") and qt[2] <= qt[0] * 0.97)


def qty_table(p):
    """많이 살수록 싸지는 수량 할인 안내 (1·2·3·5개)"""
    qt = p.get("qt") or []
    if not deal_shown(p):
        return '<div class="qty-deal" id="qty-deal" hidden></div>'
    cells = "".join(f'<button type="button" data-q="{n}"><b>{n}개</b><span>개당 {won(qt[n - 1])}</span>{f"<em>{round((1 - qt[n - 1] / qt[0]) * 100)}%↓</em>" if n > 1 and qt[n - 1] < qt[0] else "<em>&nbsp;</em>"}</button>'
                    for n in (1, 2, 3, 5) if n <= len(qt) and not (n == 5 and qt[4] >= qt[2]))  # 5개가 3개보다 안 싸면 칸 생략
    return f'<div class="qty-deal" id="qty-deal"><p><b>많이 살수록 개당 가격이 내려가요</b> <span class="muted">2개부터 자동 할인 · 옵션이 달라도 같은 상품이면 합산돼요</span></p><div class="qty-cells">{cells}</div></div>'


def product_body(p, related):
    """상품 상세 본문 (정적 상품 페이지와 DB용 템플릿 item.html이 함께 씀)"""
    r = rate(p)
    img = p["image"] if p["image"].startswith("http") else "../" + p["image"]
    url = f'{BASE}/product/{p["id"]}.html'
    ld = {"@context": "https://schema.org", "@type": "Product", "name": p["name"], "image": [abs_img(p)] + p["images"],
          "description": seo.description(p, seo.max_deal(p)), "sku": p["id"], "brand": {"@type": "Brand", "name": p["brand"] or CFG["shop_name"]},
          "keywords": ", ".join(seo.tags(p)), "category": p.get("category_name", ""),
          "offers": {"@type": "Offer", "url": url, "priceCurrency": "KRW", "price": p["price"],
                     "availability": "https://schema.org/InStock", "itemCondition": "https://schema.org/NewCondition",
                     "shippingDetails": {"@type": "OfferShippingDetails", "shippingRate": {"@type": "MonetaryAmount", "value": p["shipping_fee"], "currency": "KRW"}}}}
    gallery = [img] + p["images"]
    thumbs = ('<div class="thumbs">' + "".join(f'<button data-src="{e(u)}" class="{"on" if i == 0 else ""}" aria-label="사진 {i + 1}"><img src="{e(u)}" alt="" loading="lazy"></button>' for i, u in enumerate(gallery)) + "</div>") if len(gallery) > 1 else ""
    desc = "".join(f"<p>{e(x)}</p>" for x in p["desc_lines"]) + (f'<div class="detail-html">{p["detail_html"]}</div>' if p["detail_html"] else "")
    if not desc:
        desc = f'<img src="{e(img)}" alt="{e(p["name"])}" loading="lazy" style="max-width:640px;width:100%"><p style="margin-top:18px">{e(p["name"])}</p><p class="muted">자세한 상품 정보는 고객센터로 문의해 주시면 안내해 드리겠습니다.</p>'
    opts = ""
    if p["options"]:
        opts = f'<label class="opt-label" for="opt">{e(p["option_name"])}</label><select id="opt" class="opt-select"><option value="">선택해 주세요</option>' + "".join(
            f'<option value="{i}"{" disabled" if o.get("so") else ""}>{"[품절] " if o.get("so") else ""}{e(o["v"])}{(" (+" + won(o["add"]) + ")") if o["add"] > 0 else ((" (" + won(o["add"]) + ")") if o["add"] < 0 else "")}</option>' for i, o in enumerate(p["options"])) + "</select>"
    body = f'''<div class="wrap"><div class="crumb"><a href="../index.html">홈</a> / {f'<a href="../category/{p["category"]}.html">{e(p["category_name"])}</a>' if p["category"] else ""}</div>
<div class="detail">
<div class="gallery"><div class="main-img"><img id="main-img" src="{e(img)}" alt="{e(p["name"] + " " + " ".join(seo.tags(p)[:3]))}">{f'<span class="badge {e(p["badge"])}">{e(p["badge"])}</span>' if p["badge"] else ""}</div>{thumbs}</div>
<div class="d-info-box">{f'<div class="d-brand">{e(p["brand"])}</div>' if p["brand"] else ""}<h1 class="d-name">{e(p["name"])}</h1>
{f'<p class="d-summary">{e(p["summary"])}</p>' if p["summary"] else ""}<div class="d-rating" id="d-rating"></div>
<div class="d-price">{f'<span class="rate">{r}%</span>' if r else ""}<span class="now">{won(p["price"])}</span>{f"<del>{won(p['normal_price'])}</del>" if r else ""}</div>
<dl class="d-meta"><dt>배송비</dt><dd>{"<b>무료배송</b>" if not p["shipping_fee"] else e(ship_text(p)) + '<br><small class="muted">' + ("부피가 커서 1개씩 따로 보내요 — 수량만큼 배송비가 붙어요" if int(p.get("sn") or 0) == 1 else f'{int(p["sn"])}개까지는 배송비 한 번 · {int(p["sn"])}개를 넘으면 {int(p["sn"])}개마다 추가' if int(p.get("sn") or 0) > 1 else "같은 상품은 몇 개를 사도(옵션을 섞어도) 배송비 한 번") + "</small>"}</dd>
{f'<dt>구매 수량</dt><dd><b>{int(p["mq"])}개부터 구매</b> <small class="muted">(1개 {won(p["price"])} · 상품값 {won(int(p["price"]) * int(p["mq"]))}부터)</small></dd>' if int(p.get("mq") or 1) > 1 else ""}<dt>배송 안내</dt><dd>결제 후 영업일 1~3일 안에 출고<span class="eta" id="eta"></span></dd><dt class="adm-only" hidden>상품번호</dt><dd class="adm-only" hidden><span class="pid">{e(p["id"])}</span> <button type="button" class="pid-copy" style="border:1px solid #ddd;background:#fff;border-radius:4px;font-size:11px;padding:1px 6px;cursor:pointer">복사</button> <a href="../admin.html#p={e(p["id"])}" style="font-size:11px">관리자에서 수정</a></dd></dl>
{opts}
<div class="qty-row"><span>수량</span><div class="qty"><button id="minus" aria-label="빼기">−</button><input id="qty" value="1" inputmode="numeric" aria-label="수량"><button id="plus" aria-label="더하기">+</button></div></div>
<div class="d-total"><span>총 상품 금액<small style="display:block;font-size:12px;color:var(--sub);font-weight:400">배송비 별도</small></span><strong id="d-total">{won(int(p["price"]))}</strong></div>
<div class="d-btns" id="buy" data-built="{BUILT_AT}" data-id="{e(p["id"])}" data-name="{e(p["name"])}" data-price="{p["price"]}" data-opts='{e(json.dumps([o["add"] for o in p["options"]]))}' data-qt='{e(json.dumps(p.get("qt") or []))}' data-ship="{int(p.get("shipping_fee") or 0)}" data-sn="{int(p.get("sn") or 0)}" data-pk="{int(p.get("pk") or 1)}" data-mq="{int(p.get("mq") or 1)}">
<button class="wish-toggle" aria-label="찜하기">{I_HEART}</button>{'<button class="btn btn-soldout" disabled>일시품절 · 입고되면 다시 판매해요</button>' if p.get("soldout") else '<button class="btn btn-line" id="add-cart">장바구니</button><button class="btn btn-dark" id="buy-now">바로 구매</button>'}</div>
{qty_table(p)}
<p class="give-note">💛 구매하실 때마다 수익의 일부가 어려운 이웃 후원으로 쓰입니다.</p>
<a class="bulk-box" id="bulk-box" href="../bulk.html?id={e(p["id"])}"{' hidden' if p.get("soldout") else ''}>
<span class="bulk-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/></svg></span>
<span class="bulk-txt"><b>대량 구매 문의</b><small>단체·기업 주문은 문의 주시면 빠르게 안내해 드려요</small>
<span class="bulk-tags"><em>단체·기업</em><em>여러 곳 배송</em></span></span>
<span class="bulk-go">견적 요청<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg></span></a>
<div class="d-share"><button id="share-btn">공유하기</button><a href="../cs.html#inquiry">문의하기</a></div>
</div></div>
<nav class="tabs"><a href="#info" class="on">상세정보</a><a href="#review">리뷰 <span class="rv-count">0</span></a><a href="#qna">문의 <span class="qa-count">0</span></a><a href="#guide">배송·교환·반품</a></nav>
<section class="tab-sec" id="info"><div class="detail-body">{desc}</div>
<div class="p-tags"><h3>관련 태그</h3>{"".join(f'<a href="../search.html?q={e(t)}">#{e(t)}</a>' for t in seo.tags(p))}</div>
<h3 style="margin-top:56px">상품정보 제공고시</h3><table class="notice-table">
{"".join(f"<tr><th>{e(k)}</th><td>{e(v)}</td></tr>" for k, v in notice.rows(p, BIZ))}</table></section>
<section class="tab-sec" id="review"><h3>리뷰 <button class="btn btn-line sm" id="rv-open">리뷰 쓰기</button></h3>
<div class="mini-form" id="rv-form"><p class="muted">상품을 구매하신 분만 작성하실 수 있습니다. 주문번호와 주문 시 입력한 연락처를 입력해 주세요.</p>
<div class="star-pick" aria-label="별점">{"".join(f'<button data-v="{i}" aria-label="{i}점">★</button>' for i in range(1, 6))}</div>
<div class="form"><div class="row"><input id="rv-order" placeholder="주문번호" aria-label="주문번호"><input id="rv-phone" placeholder="연락처" inputmode="tel" aria-label="연락처"></div>
<textarea id="rv-text" placeholder="상품은 어떠셨나요? (5자 이상)" style="margin-top:8px" aria-label="리뷰 내용"></textarea></div>
<button class="btn btn-dark sm" id="rv-submit" style="margin-top:10px">등록하기</button></div>
<div id="rv-box"><p class="empty">리뷰를 불러오고 있습니다.</p></div></section>
<section class="tab-sec" id="qna"><h3>상품 문의 <button class="btn btn-line sm" id="qa-open">문의하기</button></h3>
<div class="mini-form" id="qa-form"><div class="form"><div class="row"><input id="qa-name" placeholder="이름" aria-label="이름"><input id="qa-contact" placeholder="연락처 (답변 알림용, 선택)" aria-label="연락처"></div>
<textarea id="qa-text" placeholder="궁금하신 점을 남겨 주세요. (5자 이상)" style="margin-top:8px" aria-label="문의 내용"></textarea>
<label class="check"><input type="checkbox" id="qa-secret">비밀글로 문의하기</label></div>
<button class="btn btn-dark sm" id="qa-submit">등록하기</button></div>
<div id="qa-box"></div></section>
<section class="tab-sec" id="guide"><h3>배송·교환·반품 안내</h3><table class="notice-table">
<tr><th>배송</th><td>결제 확인 후 영업일 기준 1~3일 안에 출고되며, 출고 후 1~2일 안에 받아보실 수 있습니다. 배송비는 상품마다 표시된 금액이 결제할 때 더해집니다(무료배송 상품 제외). (제주 3,000원, 도서산간 5,000원 추가 배송비가 결제할 때 자동으로 더해집니다.)</td></tr>
<tr><th>교환·반품 기간</th><td>단순 변심: 상품을 받으신 날부터 7일 이내<br>상품 불량·오배송: 받으신 날부터 3개월 이내 또는 그 사실을 안 날부터 30일 이내</td></tr>
<tr><th>교환·반품 비용</th><td>{f"반품 배송비(편도) {won(p['return_fee'])}" if p.get("return_fee") else "반품 배송비: 상세페이지 참조"}{f" · 교환 배송비(왕복) {won(p['exchange_fee'])}" if p.get("exchange_fee") else ""}<br>단순 변심은 고객님 부담, 상품 불량·오배송은 판매자가 부담합니다.</td></tr>
<tr><th>반품 방법</th><td>상품은 출고지에서 바로 발송됩니다. 직접 보내지 마시고 주문·배송 조회에서 신청하시면 택배 기사님이 방문해 회수합니다.</td></tr>
<tr><th>교환·반품이 어려운 경우</th><td>고객님의 책임으로 상품이 훼손된 경우, 사용하거나 일부 소비하여 가치가 현저히 떨어진 경우, 포장을 개봉하여 재판매가 어려운 경우</td></tr>
<tr><th>신청 방법</th><td><a href="../orders.html" style="text-decoration:underline">주문·배송 조회</a>에서 주문번호와 연락처를 입력하신 뒤 신청하실 수 있습니다.</td></tr></table></section>
{f'<section class="section last"><div class="sec-head"><div><h2>함께 보면 좋은 상품</h2></div><a href="../category/{p["category"]}.html">{e(p["category_name"])} 더 보기</a></div><div class="grid" data-rel="{",".join(x["id"] for x in related)}"></div></section>' if related else '<div class="section last"></div>'}
</div>'''
    return body, ld, url, img


SEO_IDS = set()  # 검색 노출용으로 실제 내용을 담아 만든 상품 페이지


def build_products(ps):
    by_cat = {}
    for p in ps:
        by_cat.setdefault(p["category"], []).append(p)
    if CFG.get("catalog_api"):  # 상품 DB 모드: 검색 노출용 상위 상품은 내용이 들어간 진짜 상품 페이지, 나머지는 작은 이동 페이지 (용량 1GB 안)
        seo_n = int(CFG.get("seo_pages", 50000))
        SEO_IDS.update(p["id"] for p in ps[:seo_n] if not p.get("soldout"))
        for p in ps:
            if p["id"] in SEO_IDS:
                continue
            pid = html.escape(str(p["id"]), quote=True); q = urllib.parse.quote(str(p["id"]), safe="")
            write(f'product/{p["id"]}.html', f'<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>{e(p["name"])}</title>'
                  f'<link rel="canonical" href="{BASE}/product/item.html?id={q}"><meta http-equiv="refresh" content="0;url=item.html?id={q}">'
                  f'<script>location.replace("item.html?id={q}"+location.search.replace("?","&")+location.hash)</script></head>'
                  f'<body><a href="item.html?id={q}">{e(p["name"])}</a></body></html>')
        ps_pages = [p for p in ps if p["id"] in SEO_IDS]
    else:
        ps_pages = ps
    for p in ps_pages:
        sib = by_cat[p["category"]]
        k = sib.index(p)
        related = [x for x in (sib[k + 1:k + 5] + sib[:4]) if x is not p][:4]
        body, ld, url, img = product_body(p, related)
        for k, (a, b) in GUIDE_CUT.items():  # 배송·교환 안내의 공통 문장은 chrome.js 에서
            i = body.find(a); j = body.find(b, i)
            if i >= 0 and j > i:
                GUIDE_TXT.setdefault(k, body[i:j]); body = body[:i] + f"<script>document.write(CH.{k})</script>" + body[j:]
        write(f'product/{p["id"]}.html', layout(seo.title(p, CFG["shop_name"]), body, "../", active=p["category"], lite=True,
              desc=seo.description(p, seo.max_deal(p), (CFG.get("member_discount") or {}).get("rate", 0)), canonical=url, og_img=abs_img(p),
              extra_head=f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>'))
    if "../" in CHROME:
        cfg, top, bot = CHROME["../"]
        J = lambda x: json.dumps(x, ensure_ascii=False)
        write("chrome.js", f"window.SHOP_CFG={cfg};window.CH={{top(){{document.write({J(top)})}},bot(){{document.write({J(bot)})}},"
              + ",".join(f"{k}:{J(v)}" for k, v in GUIDE_TXT.items()) + "};")
    # 상품 DB용 템플릿: product/item.html?id=상품번호 → 브라우저가 서버(/catalog/item)에서 받아 채움 (100만 개도 페이지 1장)
    blank = {"id": "", "name": "상품 정보를 불러오고 있어요", "price": 0, "normal_price": 0, "image": "noimg.svg", "images": [], "summary": "",
             "brand": "", "shipping_fee": 0, "desc_lines": [], "detail_html": "", "options": [], "option_name": "옵션", "category": "",
             "category_name": "", "badge": "", "origin": "", "maker": "", "soldout": False}
    body = product_body(blank, [])[0].replace('<div class="wrap"><div class="crumb">', '<div class="wrap" id="item-tpl"><div class="crumb">', 1)
    write("product/item.html", layout(f'상품 — {CFG["shop_name"]}', body, "../", extra_head='<meta name="robots" content="noindex">'))


def simple(path, title, inner, scripts="", root="./", heading=True):
    h = f'<h1 class="page-title">{e(title)}</h1>' if heading else ""
    write(path, layout(f'{title} — {CFG["shop_name"]}', f'<div class="wrap page">{h}{inner}</div>', root, scripts=scripts))


SLEEP_HTML = r'''<section class="slp"><div class="slp-in">
<p class="slp-tag">담Go사Go 숙면 주파수 · 무료</p>
<h1>잠을 못 주무시나요?<br>편안하게 주무세요</h1>
<p class="slp-sub">듣고 싶은 주파수를 고르고 재생을 누르세요. 정한 시간이 지나면 소리가 천천히 작아지며 꺼집니다.</p>
<div class="slp-orb" id="slp-orb" aria-hidden="true"><i></i><i></i><i></i><b id="slp-hz">432</b><small>Hz</small></div>
<div class="slp-freq" role="radiogroup" aria-label="주파수 선택">
<button type="button" id="hz-432" role="radio" aria-checked="true" data-hz="432"><b>432Hz</b><span>낮고 부드러운 소리</span></button>
<button type="button" id="hz-963" role="radio" aria-checked="false" data-hz="963"><b>963Hz</b><span>맑고 가벼운 소리</span></button></div>
<button type="button" class="slp-play" id="slp-play" aria-pressed="false">재생</button>
<div class="slp-row"><label for="slp-vol">소리 크기</label><input type="range" id="slp-vol" min="1" max="100" value="30"></div>
<div class="slp-timer" role="radiogroup" aria-label="꺼짐 예약">
<button type="button" data-min="15">15분</button><button type="button" data-min="30" aria-checked="true">30분</button><button type="button" data-min="60">1시간</button><button type="button" data-min="0">계속</button></div>
<p class="slp-left" id="slp-left" aria-live="polite">30분 뒤 꺼짐</p>
<ul class="slp-tips"><li>처음엔 소리를 작게 시작하세요. 이어폰보다 스피커가 편합니다.</li><li>아이폰은 화면이 잠기면 소리가 멈출 수 있어요. 화면을 켠 채 어둡게 두세요.</li><li>홈 화면에 추가하면 앱처럼 바로 열 수 있어요.</li></ul>
<p class="slp-note">편안한 분위기를 위한 소리이며, 질병의 치료·예방 효과를 약속하지 않습니다. 불면이 계속되면 전문의와 상담하세요.</p>
</div></section>
<section class="slp-shop"><div class="wrap"><b>잠자리를 바꾸면 잠도 달라져요</b><span>베개·이불·수면안대·귀마개, 숙면용품을 담Go사Go 가격으로</span>
<a class="btn btn-dark" href="category/sleep.html">숙면용품 보러 가기 &rsaquo;</a></div></section>
<style>
.page:has(.slp){max-width:none;padding:0}
.slp{background:radial-gradient(120% 80% at 50% 0,#3b3470,#1d1a38 70%);color:#f4f1ff;padding:44px 16px 56px}
.slp-in{max-width:520px;margin:0 auto;text-align:center}
.slp-tag{display:inline-block;border:1.5px solid #b9b0ff;color:#d9d3ff;border-radius:8px;padding:4px 12px;font-size:14px;font-weight:700;margin:0}
.slp h1{font-size:clamp(30px,7vw,44px);line-height:1.15;margin:16px 0 10px;color:#fff;font-family:"Noto Serif KR",serif}
.slp-sub{color:#cfc9f0;margin:0 0 24px}
.slp-orb{position:relative;width:min(62vw,240px);aspect-ratio:1;margin:0 auto 26px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#8f86ff,#4a3fb0 60%,#2b2566);display:grid;place-content:center;box-shadow:0 0 60px #6d62ff55}
.slp-orb b{font-size:clamp(44px,13vw,64px);line-height:1;color:#fff}.slp-orb small{font-size:16px;color:#d9d3ff}
.slp-orb i{position:absolute;inset:0;border-radius:50%;border:2px solid #b9b0ff;opacity:0}
.slp.on .slp-orb i{animation:slp-ring var(--sp,4s) ease-out infinite}.slp.on .slp-orb i:nth-child(2){animation-delay:calc(var(--sp,4s)/3)}.slp.on .slp-orb i:nth-child(3){animation-delay:calc(var(--sp,4s)*2/3)}
@keyframes slp-ring{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.6);opacity:0}}
@media(prefers-reduced-motion:reduce){.slp.on .slp-orb i{animation:none}}
.slp-freq{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px}
.slp button{font:inherit;cursor:pointer;border-radius:14px;min-height:44px}
.slp-freq button{background:#2b2758;color:#e9e6ff;border:2px solid #4a4490;padding:14px 8px}
.slp-freq b{display:block;font-size:22px}.slp-freq span{font-size:13px;color:#bdb6ea}
.slp-freq [aria-checked=true],.slp-timer [aria-checked=true]{border-color:#c8c1ff;background:#5246c9;color:#fff}
.slp-play{width:100%;background:#fff;color:#1d1a38;border:0;font-size:20px;font-weight:800;padding:16px}
.slp-play[aria-pressed=true]{background:#ffd9e6}
.slp :focus-visible{outline:3px solid #ffd9e6;outline-offset:2px}
.slp-row{display:flex;align-items:center;gap:12px;margin:20px 0 14px}.slp-row label{flex:none;font-size:15px}.slp-row input{flex:1;accent-color:#c8c1ff;height:44px}
.slp-timer{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.slp-timer button{background:#2b2758;color:#e9e6ff;border:2px solid #4a4490;font-size:15px}
.slp-left{color:#cfc9f0;font-size:15px;margin:12px 0 22px}
.slp-tips{text-align:left;color:#d9d3ff;font-size:15px;padding-left:20px;margin:0 0 16px}.slp-tips li{margin:4px 0}
.slp-note{font-size:13px;color:#a9a2d6;margin:0}
.slp-shop{background:#f4f1ff;padding:28px 16px}.slp-shop .wrap{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;justify-content:space-between}
.slp-shop b{font-size:20px;display:block;width:100%}.slp-shop span{color:#555;flex:1 1 260px}
</style>
<script>{
const $=s=>document.querySelector(s),box=$(".slp"),play=$("#slp-play"),vol=$("#slp-vol"),left=$("#slp-left");
let hz=432,min=30,ac,osc,gain,endAt=0,tick;
try{const s=JSON.parse(localStorage.getItem("slp")||"{}");if(s.hz)hz=s.hz;if(s.min!=null)min=s.min;if(s.vol)vol.value=s.vol}catch(e){}
const save=()=>{try{localStorage.setItem("slp",JSON.stringify({hz,min,vol:+vol.value}))}catch(e){}};
const level=()=>(vol.value/100)**2*0.35;
function show(){$("#slp-hz").textContent=hz;box.style.setProperty("--sp",(hz>500?2.6:4)+"s");
 document.querySelectorAll(".slp-freq button").forEach(b=>b.setAttribute("aria-checked",+b.dataset.hz===hz));
 document.querySelectorAll(".slp-timer button").forEach(b=>b.setAttribute("aria-checked",+b.dataset.min===min));
 if(!osc)left.textContent=min?(min>=60?min/60+"시간":min+"분")+" 뒤 꺼짐":"끄기 전까지 계속 재생"}
function stop(fade){clearInterval(tick);if(!osc)return;const o=osc,t=ac.currentTime,f=fade?8:0.4;
 gain.gain.cancelScheduledValues(t);gain.gain.setValueAtTime(gain.gain.value,t);gain.gain.linearRampToValueAtTime(0,t+f);o.stop(t+f+0.05);
 osc=null;box.classList.remove("on");play.textContent="재생";play.setAttribute("aria-pressed","false");show()}
function start(){ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();
 gain=ac.createGain();gain.connect(ac.destination);osc=ac.createOscillator();osc.type="sine";osc.frequency.value=hz;osc.connect(gain);
 const t=ac.currentTime;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level(),t+4);osc.start();
 box.classList.add("on");play.textContent="멈춤";play.setAttribute("aria-pressed","true");
 endAt=min?Date.now()+min*60000:0;tick=setInterval(count,1000);count()}
function count(){if(!endAt){left.textContent=hz+"Hz 재생 중";return}const r=endAt-Date.now();
 if(r<=0){stop(true);left.textContent="잘 자요. 소리를 껐어요";return}
 const m=Math.floor(r/60000),s=Math.floor(r%60000/1000);left.textContent=m+"분 "+String(s).padStart(2,"0")+"초 뒤 꺼짐"}
play.addEventListener("click",()=>{try{osc?stop(false):start()}catch(e){left.textContent="이 브라우저에서는 소리를 낼 수 없어요"}});
document.querySelectorAll(".slp-freq button").forEach(b=>b.addEventListener("click",()=>{hz=+b.dataset.hz;save();show();
 if(osc)osc.frequency.setTargetAtTime(hz,ac.currentTime,0.3)}));
document.querySelectorAll(".slp-timer button").forEach(b=>b.addEventListener("click",()=>{min=+b.dataset.min;save();
 if(osc){endAt=min?Date.now()+min*60000:0;count()}show()}));
vol.addEventListener("input",()=>{save();if(osc)gain.gain.setTargetAtTime(level(),ac.currentTime,0.1)});
show();
}</script>'''


def build_sleep():
    simple("sleep.html", "잠을 못 주무시나요? 숙면 주파수 432Hz·963Hz", SLEEP_HTML, heading=False)


FAQ = [
    ("회원가입을 해야 주문할 수 있나요?", "아니요. 회원가입 없이 바로 주문하실 수 있습니다. 주문 후에는 주문번호와 연락처로 배송 상황을 확인하실 수 있습니다."),
    ("배송비는 얼마인가요?", "모든 상품은 무료로 배송해 드립니다. 다만 제주는 3,000원, 울릉·섬 지역 등 도서산간은 5,000원의 추가 배송비가 결제할 때 자동으로 더해집니다."),
    ("배송은 얼마나 걸리나요?", "결제 확인 후 영업일 기준 1~3일 안에 출고되며, 출고 후 보통 1~2일 안에 받아보실 수 있습니다. 여러 상품을 함께 주문하시면 상품별로 따로 배송될 수 있습니다."),
    ("주문을 취소하고 싶어요.", "주문·배송 조회에서 직접 취소하실 수 있습니다. 상품 준비 전에는 즉시 취소·환불되며, 이미 출고된 경우에는 반품으로 진행됩니다."),
    ("교환이나 반품은 어떻게 하나요?", "상품을 받으신 날부터 7일 이내에 주문·배송 조회에서 신청해 주세요. 상품은 출고지에서 바로 보내드리기 때문에 직접 보내지 마시고, 신청하시면 택배 기사님이 방문해 회수합니다. 단순 변심은 상품 페이지에 적힌 반품 배송비를 부담하셔야 하며, 불량·오배송은 무료로 처리해 드립니다."),
    ("환불은 언제 되나요?", "취소는 즉시, 반품은 상품이 도착해 확인된 뒤 3영업일 안에 결제하신 수단으로 환불됩니다. 카드사 사정에 따라 3~7영업일이 더 걸릴 수 있습니다."),
    ("어떤 결제 수단을 쓸 수 있나요?", PAY_FAQ),
    ("현금영수증을 받을 수 있나요?", "현금영수증은 결제 단계에서 신청하실 수 있습니다. 카드 결제는 카드 매출전표가 증빙이 됩니다."),
    ("여러 개 사면 할인되나요?", "네. 같은 상품을 2개 이상 담으시면 개당 가격이 자동으로 내려갑니다(옵션이 달라도 합산). 할인율은 상품 페이지의 ‘많이 살수록 개당 가격이 내려가요’ 표에서 확인하세요. 기업·단체 대량 구매는 ‘대량 구매 문의’로 견적을 요청하시면 됩니다."),
    ("쿠폰은 어디에 입력하나요?", "주문서의 결제 금액 영역에서 쿠폰 코드를 입력하고 적용 버튼을 누르시면 됩니다."),
    ("리뷰는 누구나 쓸 수 있나요?", "실제로 구매하신 분만 작성하실 수 있습니다. 상품이 발송된 뒤 상품 페이지에서 주문번호와 연락처를 입력해 작성해 주세요."),
]


def build_shop_pages():
    write("search.html", layout(f'상품 검색 — {CFG["shop_name"]}', listing("전체 상품", "search", [], "./", count=0), "./"))
    write("wish.html", layout(f'찜한 상품 — {CFG["shop_name"]}', listing("찜한 상품", "wish", [], "./", count=0), "./"))
    simple("cart.html", "장바구니", '''<div class="steps"><b>장바구니</b><span>›</span><span>주문/결제</span><span>›</span><span>주문 완료</span></div>
<div class="main"><div class="card"><div id="cart-box"></div></div><div class="sticky"><div class="card" id="cart-sum"></div></div></div>''')
    use_po = bool(CFG.get("portone_store_id") and CFG.get("portone_channel_key"))
    is_test = CFG.get("portone_test", True) if use_po else CFG["toss_client_key"].startswith("test_")
    test = "" if not is_test else \
        '<div class="note">지금은 <b>테스트 결제</b> 모드입니다. 실제로 결제되지 않습니다.</div>'
    simple("checkout.html", "주문/결제", f'''<div class="steps"><span>장바구니</span><span>›</span><b>주문/결제</b><span>›</span><span>주문 완료</span></div>{test}
<div class="main" id="checkout"><div>
<div class="card"><h2>주문 상품</h2><div id="order-items"></div></div>
<div class="card form"><h2>배송지</h2>
<label for="name">받는 분</label><input id="name" autocomplete="name">
<label for="phone">연락처</label><input id="phone" inputmode="tel" placeholder="010-0000-0000" autocomplete="tel">
<label for="email">이메일 (선택 · 주문·배송 알림 메일)</label><input id="email" type="email" autocomplete="email">
<label for="zip">주소</label><div class="row"><input id="zip" placeholder="우편번호" readonly><button type="button" id="find-addr">주소 찾기</button></div>
<input id="addr1" placeholder="기본 주소" readonly style="margin-top:8px" aria-label="기본 주소"><input id="addr2" placeholder="상세 주소" style="margin-top:8px" aria-label="상세 주소" autocomplete="address-line2">
<label for="memo-sel">배송 메모</label><select id="memo-sel"><option value="">선택 안 함</option><option>문 앞에 놓아 주세요</option><option>경비실에 맡겨 주세요</option><option>배송 전에 연락 주세요</option><option>부재 시 문 앞에 놓아 주세요</option><option>직접 입력</option></select>
<input id="memo" placeholder="배송 메모를 입력해 주세요" style="margin-top:8px;display:none" aria-label="배송 메모">
<label class="check" style="margin-top:14px"><input type="checkbox" id="save-addr" checked>이 기기에 배송지 저장하기</label></div>
<div class="card"><h2>결제 수단</h2><div id="payment-method"></div><div id="agreement"></div></div></div>
<div class="sticky"><div class="card"><h2>결제 금액</h2>
<label class="opt-label" for="coupon-in">쿠폰 코드</label><div class="coupon-row"><input id="coupon-in" placeholder="코드 입력" autocomplete="off"><button type="button" id="coupon-btn">적용</button></div>
<p id="coupon-msg" class="muted" style="margin:6px 0 14px;min-height:20px"></p>
<div id="order-sum"></div>
<div style="margin-top:18px"><label class="check all"><input type="checkbox" id="agree-all">전체 동의</label>
<label class="check"><input type="checkbox" class="agree-req">[필수] 주문 내용을 확인했으며 결제에 동의합니다.</label>
<label class="check"><input type="checkbox" class="agree-req"><span>[필수] 개인정보 수집·이용에 동의합니다. <a href="privacy.html" target="_blank">보기</a></span></label>
<label class="check"><input type="checkbox" class="agree-req">[필수] 배송을 위한 개인정보 제3자(택배사·공급사) 제공에 동의합니다.</label></div>
<button class="btn btn-dark" id="pay-btn" style="margin-top:14px">결제하기</button></div></div></div>''',
           scripts=('<script src="https://cdn.portone.io/v2/browser-sdk.js"></script>' if use_po else '<script src="https://js.tosspayments.com/v2/standard"></script>') + '<script src="https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js"></script>')
    simple("success.html", "주문 완료", '<div class="card done-box" id="success">결제를 확인하고 있습니다.</div>', heading=False)
    simple("fail.html", "결제 실패", '<div class="card done-box" id="fail"><h2>결제가 완료되지 않았습니다</h2><p id="fail-msg"></p><a class="btn btn-dark sm" style="max-width:220px;margin:24px auto 0" href="cart.html">장바구니로</a></div>', heading=False)
    simple("orders.html", "주문·배송 조회", '''<div class="narrow"><div class="card form"><p class="muted"><b>회원가입 없이</b> 주문할 때 적은 <b>받는 분 이름과 연락처</b>만으로 주문을 조회할 수 있어요. 취소·반품·교환도 여기에서 신청합니다.</p>
<label for="f-name">받는 분 이름</label><input id="f-name" placeholder="예) 홍길동" autocomplete="name">
<label for="f-phone">연락처</label><input id="f-phone" inputmode="tel" placeholder="010-0000-0000" autocomplete="tel">
<button class="btn btn-dark" id="f-btn" style="margin-top:18px">주문 조회하기</button><div id="f-result"></div>
<details class="find-order"><summary>주문번호로 조회하기</summary>
<div class="row"><input id="o-id" placeholder="주문번호 예) T261112AB12CD"><input id="o-phone" inputmode="tel" placeholder="010-0000-0000"></div><button class="btn btn-line" id="o-btn" style="margin-top:10px">조회하기</button></details></div>
<div class="card" id="my-orders" style="display:none"></div></div>
<div class="narrow" id="order-result" style="margin-top:16px;max-width:760px"></div>
''')
    simple("login.html", "로그인 · 간편 회원가입", f'''<div class="narrow"><div class="card login-box" id="login-box">
<p class="login-lead">따로 회원가입할 필요 없이, 쓰던 계정으로 <b>3초 만에 가입·로그인</b>돼요</p>
<p class="login-perk">가입하면 모든 주문 <b>{round((CFG.get("member_discount") or {}).get("rate", 0) * 100)}% 추가 즉시 할인</b></p>
<a class="sns-btn naver" data-provider="naver" href="#"><span class="sns-ico">N</span>네이버로 시작하기</a>
<a class="sns-btn kakao" data-provider="kakao" href="#"><span class="sns-ico">●</span>카카오로 시작하기</a>
<a class="sns-btn google" data-provider="google" href="#"><span class="sns-ico">G</span>구글로 시작하기</a>
<ul class="login-merit"><li>주문 내역·배송 조회를 어느 기기에서나</li><li>배송지 자동 입력으로 빠른 결제</li><li>찜한 상품 보관 · 회원 추가 할인</li></ul>
<p class="muted" style="margin-top:14px">로그인하면 <a href="terms.html" style="text-decoration:underline">이용약관</a>과 <a href="privacy.html" style="text-decoration:underline">개인정보처리방침</a>에 동의한 것으로 봅니다. 회원이 아니어도 <a href="orders.html" style="text-decoration:underline">비회원 주문 조회</a>와 주문을 그대로 이용할 수 있어요.</p></div>
<div class="card" id="me-box" hidden></div></div>''')
    faq = "".join(f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in FAQ)
    simple("cs.html", "고객센터", f'''<div class="policy" style="margin-top:0"><div class="cs-grid">
<div>{I_PHONE}<b>{e(BIZ["phone"])}</b>{e(BIZ["cs_hours"])}</div>
<a href="orders.html">{I_BOX}<b>주문·배송 조회</b>취소·반품·교환 신청</a>
<a href="#inquiry">{I_CHAT}<b>1:1 문의</b>남겨주시면 답변드립니다</a>
<a href="bulk.html">{I_BOX}<b>대량 구매 문의</b>기업·단체·사은품 견적</a>
<a href="find.html">{I_SEARCH}<b>상품 찾아드림</b>찾는 물건이 없으면 대신 찾아 드려요</a></div>
<div class="card"><h2>자주 묻는 질문</h2><div class="faq">{faq}</div></div>
<div class="card form" id="inquiry"><h2>1:1 문의</h2>
<div class="row"><input id="inq-name" placeholder="이름" aria-label="이름"><input id="inq-contact" placeholder="연락처 또는 이메일" aria-label="연락처"></div>
<label for="inq-type">문의 유형</label><select id="inq-type"><option>배송</option><option>주문·결제</option><option>취소·반품·교환</option><option>상품</option><option>기타</option></select>
<label for="inq-order">주문번호 (선택)</label><input id="inq-order">
<label for="inq-text">문의 내용</label><textarea id="inq-text" style="height:140px"></textarea>
<label class="check"><input type="checkbox" id="inq-agree"><span>문의 답변을 위한 개인정보(이름·연락처) 수집·이용에 동의합니다.</span></label>
<button class="btn btn-dark" id="inq-btn" style="margin-top:8px">문의 보내기</button></div></div>''')
    simple("bulk.html", "대량 구매 문의", '''<div class="narrow"><div class="card form" id="bulk">
<p class="muted">회사·단체 구매, 행사 사은품, 판촉물처럼 많은 수량이 필요하시면 남겨 주세요. 수량과 일정에 맞춰 견적을 보내 드립니다.<br>
<b>10개 이하</b>는 상품 페이지에서 바로 주문하시면 수량 할인이 자동으로 적용돼요.</p>
<div id="bulk-item" class="bulk-item" hidden></div>
<label for="bk-product">상품명 또는 상품 주소</label><input id="bk-product" placeholder="예) 메탈 선반 4단 화이트">
<div class="row"><div><label for="bk-qty">필요 수량</label><input id="bk-qty" inputmode="numeric" placeholder="예) 200"></div><div><label for="bk-date">받고 싶은 날짜 (선택)</label><input id="bk-date" type="date"></div></div>
<label for="bk-price">희망 단가 또는 예산 (선택)</label><input id="bk-price" placeholder="예) 개당 15,000원 / 총 300만 원">
<div class="row"><div><label for="bk-name">회사·단체명 / 담당자</label><input id="bk-name" placeholder="예) 담고상사 홍길동"></div><div><label for="bk-contact">연락처</label><input id="bk-contact" inputmode="tel" placeholder="010-0000-0000"></div></div>
<label for="bk-email">이메일 (견적서 받을 곳, 선택)</label><input id="bk-email" type="email">


<label for="bk-text">요청 사항</label><textarea id="bk-text" style="height:110px" placeholder="옵션(색상·사이즈)별 수량, 배송지가 여러 곳인지 등"></textarea>
<label class="check"><input type="checkbox" id="bk-agree"><span>견적 안내를 위한 개인정보(이름·연락처·이메일) 수집·이용에 동의합니다.</span></label>
<button class="btn btn-dark" id="bk-btn" style="margin-top:8px">견적 요청 보내기</button></div></div>''')
    LINKS = [("winter", "❄️ 겨울 준비, 한 번에 담기", "category/winter.html"), ("free", "🚚 무료배송 상품만 보기", "search.html?free=1"),
             ("office", "🗂️ 사무실·학교 소모품", "category/office.html"), ("kitchen", "🍳 주방·생활 꿀템", "category/kitchen.html"),
             ("find", "🔎 찾는 물건이 없으면 – 상품 찾아드림", "find.html"), ("bulk", "📦 대량 구매·견적 문의", "bulk.html"),
             ("join", "💛 회원가입하면 1% 더 할인", "login.html"), ("home", "🏠 담Go사Go 전체 상품", "index.html")]
    simple("link.html", "담Go사Go 바로가기", '<div class="narrow"><div class="card" style="text-align:center"><p style="font-size:18px;margin:6px 0 14px"><b>담을수록 싸지는 생활용품몰</b><br><span class="muted">쿠폰 없이 2개부터 자동 할인</span></p>' +
           "".join(f'<a class="btn btn-dark" style="display:block;margin:10px 0" href="{u}{"&" if "?" in u else "?"}utm_source=bio&utm_campaign={k}">{e(t)}</a>' for k, t, u in LINKS) +
           '<p class="give-note" style="margin-top:14px">💛 구매하실 때마다 수익의 일부가 어려운 이웃 후원으로 쓰입니다.</p></div></div>')
    simple("find.html", "상품 찾아드림", '''<div class="narrow"><div class="card form" id="finder">
<div class="find-hero"><b>찾는 물건이 없나요?</b><p>원하는 상품을 남겨 주시면 담Go사Go가 국내 도매처에서 대신 찾아<br>사이트에 담아 드리고, 연락처로 바로 알려 드려요. <b>요청은 무료</b>예요.</p>
<ol class="find-steps"><li><span>1</span>찾는 상품 남기기</li><li><span>2</span>도매처에서 찾기<br><small>보통 1~2일</small></li><li><span>3</span>사이트에 담고<br>알림 보내기</li></ol></div>
<label for="fd-product">찾는 상품</label><input id="fd-product" placeholder="예) 접이식 원목 캠핑 테이블 120cm">
<label for="fd-detail">자세한 설명 (색상·크기·용도 등, 선택)</label><textarea id="fd-detail" style="height:96px" placeholder="예) 4인용, 다리 높이 조절, 베이지 계열이면 좋겠어요"></textarea>
<label for="fd-link">참고 링크 (다른 쇼핑몰 주소·사진 주소, 선택)</label><input id="fd-link" placeholder="https://">
<div class="row"><div><label for="fd-qty">필요 수량</label><input id="fd-qty" inputmode="numeric" value="1"></div><div><label for="fd-price">희망 가격 (선택)</label><input id="fd-price" placeholder="예) 3만 원 이하"></div></div>
<div class="row"><div><label for="fd-name">이름</label><input id="fd-name"></div><div><label for="fd-contact">연락처 (휴대폰 또는 이메일)</label><input id="fd-contact" placeholder="010-0000-0000"></div></div>
<label class="check"><input type="checkbox" id="fd-agree"><span>상품을 찾은 뒤 알려 드리기 위한 개인정보(이름·연락처) 수집·이용에 동의합니다.</span></label>
<button class="btn btn-dark" id="fd-btn" style="margin-top:8px">찾아 주세요</button>
<p class="muted" style="margin-top:12px;font-size:13px">의약품·성인용품·식품(건강기능식품 제외)·KC 인증이 없는 전기제품은 찾아 드릴 수 없어요. 국내 도매처에 없는 상품은 못 찾을 수도 있어요.</p></div></div>''')
    write("404.html", layout(f'페이지를 찾을 수 없습니다 — {CFG["shop_name"]}', f'''<div class="wrap page"><div class="done-box"><div class="mark">?</div><h2>페이지를 찾을 수 없습니다</h2>
<p>주소가 바뀌었거나 판매가 끝난 상품일 수 있습니다.</p><a class="btn btn-dark sm" style="max-width:220px;margin:24px auto 0" href="{BASE}/">홈으로</a></div></div>''', BASE + "/"))
    write("noimg.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#f3f1ed"/><g fill="none" stroke="#c9c5bc" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><rect x="130" y="145" width="140" height="110"/><circle cx="170" cy="182" r="12"/><path d="M130 235l42-36 34 26 26-20 38 30"/></g></svg>')
    write("favicon.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A4C"/><stop offset="1" stop-color="#DE3D0C"/></linearGradient><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#g)"/><path d="M0 16A16 16 0 0 1 16 0h32a16 16 0 0 1 16 16v10C46 34 18 34 0 26z" fill="url(#h)"/><rect x="1" y="1" width="62" height="62" rx="15" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.6"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#8C2300" stroke-opacity=".5" transform="translate(.7 1.6)"><path d="M12 17h5.5l5 21.5h22.8L50 22H19.8" stroke-width="3.8"/><path d="M27.5 29.5l4.5 4.5 8.5-8.5" stroke-width="3.6"/></g><g stroke="#fff"><path d="M12 17h5.5l5 21.5h22.8L50 22H19.8" stroke-width="3.8"/><path d="M27.5 29.5l4.5 4.5 8.5-8.5" stroke-width="3.6"/></g></g><g fill="#8C2300" fill-opacity=".5"><circle cx="26.7" cy="48.1" r="3.4"/><circle cx="43.2" cy="48.1" r="3.4"/></g><circle cx="26" cy="46.5" r="3.4" fill="#fff"/><circle cx="42.5" cy="46.5" r="3.4" fill="#fff"/></svg>')
    write("manifest.json", json.dumps({"name": "담고사고 " + CFG["shop_name"], "short_name": "담고사고", "description": CFG["slogan"], "lang": "ko",
          "start_url": "./index.html", "scope": "./", "display": "standalone", "background_color": "#fbfaf8", "theme_color": "#fdf8ef",
          "icons": [{"src": "icons/icon-192.png?v=2", "sizes": "192x192", "type": "image/png", "purpose": "any"}, {"src": "icons/icon-512.png?v=2", "sizes": "512x512", "type": "image/png", "purpose": "any"}, {"src": "icons/icon-192.png?v=2", "sizes": "192x192", "type": "image/png", "purpose": "maskable"}, {"src": "icons/icon-512.png?v=2", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}],
          "shortcuts": [{"name": "주문·배송 조회", "url": "./orders.html"}, {"name": "장바구니", "url": "./cart.html"}]}, ensure_ascii=False))
    simple("offline.html", "인터넷 연결을 확인해 주세요", '<div class="done-box"><p>지금은 인터넷에 연결되어 있지 않습니다.<br>연결된 뒤 다시 시도해 주세요.</p><a class="btn btn-dark sm" style="max-width:220px;margin:24px auto 0" href="index.html">다시 시도</a></div>')


def build_policies():
    c, s = BIZ["company"], CFG["shop_name"]
    simple("terms.html", "이용약관", f'''<div class="card policy">
<h3>제1조 (목적)</h3><p>이 약관은 {e(c)}(이하 "회사")가 운영하는 {e(s)}(이하 "몰")에서 제공하는 전자상거래 서비스의 이용 조건과 절차, 회사와 이용자의 권리·의무를 정합니다.</p>
<h3>제2조 (구매 신청)</h3><p>이용자는 몰에서 상품을 선택하고 배송지 정보를 입력한 뒤 결제하는 방법으로 구매를 신청합니다. 회원가입 없이 비회원으로 구매할 수 있습니다.</p>
<h3>제3조 (계약의 성립)</h3><p>회사가 결제 승인을 확인하면 구매 계약이 성립합니다. 재고 부족 등으로 공급이 어려운 경우 지체 없이 알리고 결제를 취소합니다.</p>
<h3>제4조 (배송)</h3><p>결제 확인 후 영업일 기준 1~3일 안에 출고합니다. 일부 상품은 공급사에서 직접 발송됩니다.</p>
<h3>제5조 (청약철회)</h3><p>이용자는 「전자상거래 등에서의 소비자보호에 관한 법률」에 따라 상품을 받은 날부터 7일 이내에 청약을 철회할 수 있습니다. 자세한 사항은 교환·환불 안내를 따릅니다.</p>
<h3>제6조 (분쟁 해결)</h3><p>분쟁이 생기면 고객센터({e(BIZ["phone"])})로 접수해 주시면 성실히 처리합니다. 해결되지 않으면 공정거래위원회 또는 시·도지사가 의뢰하는 분쟁조정기관의 조정을 따를 수 있습니다.</p>
<p style="margin-top:20px;color:#888">시행일: {datetime.date.today():%Y-%m-%d}</p></div>''')
    simple("privacy.html", "개인정보처리방침", f'''<div class="card policy">
<p>{e(c)}(이하 "회사")는 「개인정보 보호법」에 따라 이용자의 개인정보를 보호하고 관련 고충을 신속하게 처리하기 위해 다음과 같이 개인정보처리방침을 둡니다.</p>
<h3>1. 수집하는 개인정보 항목과 수집 방법</h3>
<ul style="padding-left:18px;list-style:disc"><li>주문 시: 받는 분 이름, 연락처, 주소, 배송 메모, 이메일(선택)</li>
<li>상품 문의·1:1 문의 시: 이름, 연락처 또는 이메일(선택), 문의 내용</li><li>리뷰 작성 시: 주문번호, 연락처(구매 확인용), 리뷰 내용</li>
<li>사이트 이용 시 자동 수집: 이 브라우저에 저장되는 무작위 방문자 번호, 방문한 페이지, 유입 경로(어느 사이트에서 왔는지) — 이름·연락처 등 개인을 알아볼 수 있는 정보는 수집하지 않으며 방문 통계에만 씁니다.</li>
<li>대량 구매 문의 시: 회사·단체명, 담당자 이름, 연락처, 이메일(선택), 문의 내용</li>
<li>간편 로그인(네이버·카카오·구글) 시: 각 서비스의 회원 고유번호, 이름(또는 별명), 이메일, 휴대전화번호(동의한 경우에 한함) — 이용자가 해당 서비스에서 제공에 동의한 항목만 받습니다. 비밀번호는 받지 않습니다.</li>
<li>공급사 입점 신청 시: 회사명, 사업자등록번호, 담당자 이름, 연락처, 이메일</li>
<li>결제 정보(카드번호 등)는 결제대행사가 직접 처리하며 회사는 저장하지 않습니다.</li></ul>
<h3>2. 이용 목적</h3><p>회원 식별과 로그인 유지, 주문 내역·배송지·찜 목록 보관, 주문 확인과 상품 배송, 결제·환불 처리, 교환·반품 처리, 고객 문의 응대, 리뷰 작성 자격 확인, 공급사 입점 심사.</p>
<h3>3. 보유 및 이용 기간</h3><p>「전자상거래 등에서의 소비자보호에 관한 법률」에 따라 계약 또는 청약철회 등에 관한 기록 5년, 대금결제 및 재화 등의 공급에 관한 기록 5년, 소비자의 불만 또는 분쟁처리에 관한 기록 3년간 보관한 뒤 지체 없이 파기합니다. 회원 정보는 탈퇴를 요청하실 때까지 보관하며, 1년 동안 로그인하지 않으면 분리 보관하거나 삭제합니다. 문의 내용은 답변 완료 후 3년간 보관합니다.</p>
<h3>4. 개인정보의 제3자 제공</h3><p>회사는 배송을 위해 필요한 범위에서만 개인정보를 제공합니다.</p>
<table class="notice-table"><tr><th>제공받는 자</th><td>택배사, 해당 상품의 공급사(도매꾹·도매매, 오너클랜 등 도매처와 그 상품 공급업체)</td></tr><tr><th>제공 항목</th><td>받는 분 이름, 연락처, 주소, 배송 메모</td></tr>
<tr><th>이용 목적</th><td>상품 배송</td></tr><tr><th>보유 기간</th><td>배송 완료 후 3개월</td></tr></table>
<h3>5. 개인정보 처리 위탁</h3>
<table class="notice-table"><tr><th>(주)토스페이먼츠, (주)포트원, (주)KG이니시스, (주)한국결제네트웍스</th><td>결제 처리 및 결제 도용 방지</td></tr><tr><th>Cloudflare, Inc. (미국)</th><td>회원·주문·문의 데이터 보관 및 서버 운영</td></tr>
<tr><th>GitHub, Inc. (미국)</th><td>웹사이트 호스팅 (개인정보는 저장하지 않음)</td></tr>
<tr><th>tracker.delivery</th><td>배송 조회 (택배사·송장번호만 전달, 이름·주소는 전달하지 않음)</td></tr></table>
<h3>5-1. 개인정보의 국외 이전</h3>
<table class="notice-table"><tr><th>이전받는 자</th><td>Cloudflare, Inc. (미국, 개인정보 담당: privacyquestions@cloudflare.com)</td></tr>
<tr><th>이전 국가</th><td>미국 등 Cloudflare 데이터센터 소재 국가</td></tr>
<tr><th>이전 일시·방법</th><td>회원가입·주문·문의 시 네트워크를 통해 전송</td></tr>
<tr><th>이전 항목</th><td>회원 정보(간편 로그인 고유번호·이름·이메일·휴대전화번호), 주문·배송 정보(받는 분 이름·연락처·주소·배송 메모), 문의 내용</td></tr>
<tr><th>이용 목적·보유 기간</th><td>서버 운영과 데이터 보관 — 위 3항의 보유 기간 동안 (회원 탈퇴 시 지체 없이 파기)</td></tr></table>
<p>국외 이전을 원하지 않으시면 회원가입·주문을 하지 않으실 수 있으나, 이 경우 서비스 이용이 제한됩니다.</p>
<h3>6. 이용자 기기에 저장되는 정보</h3><p>장바구니, 찜, 최근 본 상품, 배송지(저장을 선택한 경우), 주문번호는 이용자의 브라우저에 저장됩니다. 로그인한 회원은 찜 목록과 저장을 선택한 배송지가 회원 정보에도 보관되어 다른 기기에서도 볼 수 있습니다. 로그인 상태는 브라우저에 저장된 로그인 키로 유지되며 30일이 지나면 만료됩니다. 브라우저 설정에서 사이트 데이터를 삭제하면 지워집니다.</p>
<h3>7. 이용자의 권리와 행사 방법</h3><p>이용자는 언제든지 자신의 개인정보에 대해 열람, 정정, 삭제, 처리정지를 요청할 수 있습니다. 고객센터({e(BIZ["phone"])}) 또는 이메일({e(BIZ["email"])})로 요청하시면 지체 없이 처리합니다. 만 14세 미만 아동의 개인정보는 수집하지 않습니다.</p>
<h3>8. 파기 절차와 방법</h3><p>보유 기간이 지나거나 처리 목적이 달성된 개인정보는 복구할 수 없는 방법으로 지체 없이 삭제합니다.</p>
<h3>9. 안전성 확보 조치</h3><p>전송 구간 암호화(HTTPS), 관리자 접근 통제, 결제 정보 미보관 등의 조치를 하고 있습니다.</p>
<h3>10. 개인정보 보호책임자</h3><p>{e(BIZ["privacy_officer"])} · {e(BIZ["phone"])} · {e(BIZ["email"])}</p>
<h3>11. 권익침해 구제 방법</h3><p>개인정보침해신고센터(privacy.kisa.or.kr, 국번 없이 118), 개인정보분쟁조정위원회(www.kopico.go.kr, 1833-6972), 경찰청 사이버수사국(ecrm.police.go.kr, 182)</p>
<p style="margin-top:20px;color:#888">시행일: {datetime.date.today():%Y-%m-%d}</p></div>''')
    simple("refund.html", "교환·환불 안내", f'''<div class="card policy">
<h3>1. 청약철회 (주문 취소·반품)</h3><p>「전자상거래 등에서의 소비자보호에 관한 법률」에 따라 상품을 받은 날부터 <b>7일 이내</b>에 청약철회(반품)를 할 수 있습니다. 상품이 표시·광고 내용과 다르거나 계약 내용과 다르게 이행된 경우에는 받은 날부터 <b>3개월 이내</b>, 그 사실을 안 날 또는 알 수 있었던 날부터 <b>30일 이내</b>에 청약철회를 할 수 있습니다. 출고 전 주문은 언제든 취소할 수 있습니다.</p>
<p><b>주문 취소</b>는 상품 준비(공급사 발주) 전까지만 가능합니다. 발주가 시작된 뒤에는 취소할 수 없으며, 상품을 받으신 뒤 7일 이내에 반품을 신청해 주세요.</p>
<h3>2. 환불 사유</h3><ul style="padding-left:18px"><li><b>단순 변심</b>: 상품 수령 후 7일 이내 반품 가능 (배송비 고객 부담)</li><li><b>상품 불량·파손·구성품 누락</b>: 전액 환불 (배송비 회사 부담)</li><li><b>오배송</b>(주문과 다른 상품·옵션): 전액 환불 또는 교환 (배송비 회사 부담)</li><li><b>출고 전 취소·품절</b>: 결제 금액 전액 환불</li></ul>
<h3>3. 신청 방법</h3><p>홈페이지 <a href="orders.html" style="text-decoration:underline">주문·배송 조회</a>에서 받는 분 이름과 연락처로 주문을 찾은 뒤 [주문 취소] 또는 [반품 신청]·[교환 신청]을 누르고 사유를 선택해 주세요. 불량·파손·오배송·누락은 사진을 함께 첨부해 주세요. 회원가입 없이 신청할 수 있으며, 고객센터 {e(BIZ["phone"])} 또는 {e(BIZ["email"])}로도 신청할 수 있습니다.</p>
<h3>4. 처리 절차</h3><ol style="padding-left:18px"><li>반품·교환 신청 접수 (주문·배송 조회 또는 고객센터)</li><li>신청 내용·사진 확인 후 회수 안내 — 상품을 임의로 보내지 마세요. 택배 기사님이 방문해 회수합니다.</li><li>회수된 상품 검수</li><li>환불 처리(결제하신 수단으로 취소) 또는 교환 상품 발송</li></ol>
<h3>5. 환불 소요 기간</h3><ul style="padding-left:18px"><li><b>출고 전 취소</b>: 신청 즉시 결제 취소</li><li><b>반품</b>: 회수 상품 확인 후 3영업일 이내 결제 취소</li><li>카드사·간편결제사 사정에 따라 실제 환불(카드 취소 반영)까지 3~7영업일이 더 걸릴 수 있습니다.</li></ul>
<h3>6. 반품·교환 배송비</h3><p>단순 변심 반품은 <b>처음 배송비와 반품 회수 배송비</b>를 뺀 금액이 환불됩니다(편도 배송비는 상품 페이지 ‘배송·교환·반품’에 표시, 없으면 3,000원). 단순 변심 교환은 왕복 배송비를 고객님이 부담합니다. 불량·파손·오배송·누락은 회사가 배송비를 모두 부담합니다.</p>
<h3>7. 교환·반품이 어려운 경우</h3><ul style="padding-left:18px"><li>고객님의 책임으로 상품이 멸실·훼손된 경우 (내용 확인을 위한 포장 훼손은 제외)</li><li>사용 또는 일부 소비로 상품 가치가 크게 떨어진 경우 (식품·화장품 개봉 등)</li><li>시간이 지나 재판매가 어려울 만큼 상품 가치가 떨어진 경우</li><li>복제가 가능한 상품의 포장을 훼손한 경우</li></ul>
<h3>8. 문의</h3><p>상호 {e(BIZ["company"])} · 고객센터 {e(BIZ["phone"])} ({e(BIZ["cs_hours"])}) · {e(BIZ["email"])}</p></div>''')


def build_partner_pages():
    cats = "".join(f'<option value="{c["slug"]}">{e(c["name"])}</option>' for c in CATS)
    simple("seller.html", "공급사 입점", f'''<div class="main"><div>
<div class="card"><h2>공급사 입점 안내</h2><p style="color:#555">{e(CFG["shop_name"])}에 상품을 공급해 주실 도매·제조 공급사를 모집해요.
상품을 올려주시면 검수 후 쇼핑몰에 노출하고, 주문이 들어오면 발주서를 보내드려요. 공급사는 고객에게 직접 배송만 해주시면 돼요.</p>
<ol style="padding-left:20px;margin-top:10px;color:#333"><li>아래에서 입점 신청 → 승인되면 <b>입점코드</b>를 받아요</li><li>입점코드로 상품 등록 (공급가·배송비·사진·설명)</li><li>검수 후 판매 시작, 주문 시 발주 안내</li></ol></div>
<div class="card form" id="apply-form"><h2>1. 입점 신청</h2>
<label>회사명</label><input name="company"><label>사업자등록번호</label><input name="biz_no" placeholder="000-00-00000">
<label>담당자</label><input name="manager"><label>연락처</label><input name="phone"><label>이메일</label><input name="email" type="email">
<label>주요 취급 상품</label><textarea name="items"></textarea>
<button class="btn btn-dark" style="margin-top:14px" data-api="/seller/apply">입점 신청하기</button></div>
<div class="card form" id="product-form"><h2>2. 상품 등록 (입점코드 필요)</h2>
<label>입점코드</label><input name="code" placeholder="승인 시 받은 코드">
<label>상품명</label><input name="name"><label>카테고리</label><select name="category" >{cats}</select>
<label>오픈마켓 판매가 (원, 무료배송 기준 — 쿠팡·11번가 등에서 지금 파는 가격)</label><input name="market_price" inputmode="numeric" id="market-in">

<div id="price-preview" class="note" style="margin:10px 0 0;line-height:1.8">오픈마켓 판매가를 입력하면 판매가·정산금이 자동 계산돼요.<br>판매가 = 오픈마켓가 그대로 / 정산금 = 판매가 − 카드수수료 − 플랫폼 3% (전 상품 무료배송)</div>
<label>권장 소비자가 (선택)</label><input name="normal_price" inputmode="numeric">
<label>브랜드 / 제조사 / 원산지</label><div class="row"><input name="brand" placeholder="브랜드"><input name="maker" placeholder="제조사"><input name="origin" placeholder="원산지"></div>
<label>대표 이미지 (정사각형 권장, 2MB 이하)</label><input name="image" type="file" accept="image/*" style="padding-top:10px">
<label>한 줄 소개</label><input name="summary">
<label>상세 설명 (줄마다 한 가지 특징)</label><textarea name="description" style="height:120px"></textarea>
<button class="btn btn-dark" style="margin-top:14px" data-api="/seller/product">상품 등록 요청</button></div>
<div class="card form" id="bulk-form"><h2>3. 엑셀로 한꺼번에 등록</h2>
<p style="color:#555;font-size:15px">담Go사Go 상품등록 양식을 내려받아 채워서 올려 주세요. 수백 개도 한 번에 접수돼요.<br>
가격은 <b>오픈마켓 판매가(무료배송 기준)</b>이 그대로 판매가가 되고, 대표 이미지는 <b>이미지 주소(https://…)</b>로 적어 주세요.</p>
<a class="btn btn-line" style="margin-top:12px" href="product_template.xlsx" download>담Go사Go 상품등록 양식 내려받기 (.xlsx)</a>
<label>입점코드</label><input id="bulk-code" placeholder="승인 시 받은 코드">
<label>작성한 엑셀 파일</label><input id="bulk-file" type="file" accept=".xlsx,.xls,.csv" style="padding-top:10px">
<button class="btn btn-dark" style="margin-top:14px" id="bulk-btn">엑셀 상품 등록 요청</button>
<div id="bulk-result" style="margin-top:14px;font-size:14px"></div></div>
</div><div><div class="card"><h2>공급사 혜택</h2><ul class="why" style="padding:0"><li>수수료는 카드수수료 + 3%뿐 (오픈마켓 10~13%)</li><li>입점비·월 이용료 없음</li><li>주문 즉시 발주 안내</li><li>많이 살수록 자동 수량 할인으로 객단가 상승</li></ul></div></div></div>''',
           scripts='<script>window.SHOP_CATS=' + json.dumps({"cats": CATS, "keywords": __import__("product_import").KEYWORDS}, ensure_ascii=False) + '</script><script src="partner.js"></script>')
    simple("admin.html", "관리자", '''<div class="narrow"><div class="card form" id="admin-login"><label for="admin-pw">관리자 비밀번호</label><input id="admin-pw" type="password" autocomplete="current-password">
<button class="btn btn-dark" style="margin-top:14px" id="admin-enter">들어가기</button></div></div>
<div id="admin-body" style="display:none"><div class="adm-tabs" id="adm-tabs"></div><div id="adm-view"></div></div>''', scripts='<script src="admin.js"></script>')


# ---------------- 네이버 EP · 사이트맵 ----------------
def build_feeds(ps):
    cols = ["id", "title", "price_pc", "price_mobile", "normal_price", "link", "mobile_link", "image_link",
            "category_name1", "brand", "maker", "origin", "event_words", "shipping", "search_tag"]
    lines = ["\t".join(cols)]
    clean = lambda s: str(s).replace("\t", " ").replace("\n", " ").strip()
    for p in ps:
        link = f'{BASE}/product/{p["id"]}.html'
        row = [p["id"], p["name"], p["price"], p["price"], p["normal_price"], link, link, abs_img(p),
               p["category_name"], p["brand"], p["maker"], p["origin"],
               ("무료배송" if not p["shipping_fee"] else ""), p["shipping_fee"], "|".join(seo.tags(p, 10))]  # 네이버 검색 태그 (최대 10개, | 구분)
        lines.append("\t".join(clean(x) for x in row))
    write("naver_ep.txt", "\n".join(lines) + "\n")

    # DB 모드의 product/<id>.html 은 이동용 빈 페이지라 검색 등록에서 뺌 (상품 검색 노출은 서버 렌더 상품 페이지로 따로)
    urls = ["", "search.html", "cs.html", "bulk.html", "find.html"] + [f'category/{c["slug"]}.html' for c in SHOW_CATS] + [f'product/{p["id"]}.html' for p in ps if not CFG.get("catalog_api") or p["id"] in SEO_IDS]
    today = datetime.date.today().isoformat()
    chunks = [urls[i:i + 45000] for i in range(0, len(urls), 45000)]  # 사이트맵 한 파일 5만 개 제한
    for n, ch in enumerate(chunks):
        write("sitemap.xml" if len(chunks) == 1 else f"sitemap-{n + 1}.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
              "".join(f"<url><loc>{BASE}/{u}</loc><lastmod>{today}</lastmod></url>\n" for u in ch) + "</urlset>\n")
    if len(chunks) > 1:
        write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
              "".join(f"<sitemap><loc>{BASE}/sitemap-{n + 1}.xml</loc><lastmod>{today}</lastmod></sitemap>\n" for n in range(len(chunks))) + "</sitemapindex>\n")
    write("edits_ver.txt", EDITS_VER)  # 관리자 수정 반영 확인용
    for fn, body in (CFG.get("verify_files") or {}).items():  # 검색엔진 소유 확인 파일 (구글 등)
        write(fn, body)
    write("robots.txt", (f"#DaumWebMasterTool:{CFG['daum_webmaster']}\n" if CFG.get("daum_webmaster") else "") + f"User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /checkout.html\nDisallow: /cart.html\nDisallow: /orders.html\nDisallow: /login.html\nDisallow: /wish.html\nDisallow: /success.html\nDisallow: /fail.html\nSitemap: {BASE}/sitemap.xml\n")

    pub = [{k: p[k] for k in ("id", "name", "category", "category_name", "price", "normal_price", "shipping_fee",
                              "image", "brand", "badge", "event", "summary", "supplier", "options", "option_name", "soldout")} | ({"qt": p["qt"]} if p.get("qt") else {}) | ({"sm": p["sm"]} if p.get("sm") else {}) | ({"mp": p["mp"]} if p.get("mp") else {}) | ({"sn": int(p["sn"])} if p.get("sn") else {}) | ({"mq": int(p["mq"])} if int(p.get("mq") or 1) > 1 else {}) | ({"pk": p["pk"]} if (p.get("pk") or 1) > 1 else {}) for p in ps]
    write("products.json", json.dumps(pub, ensure_ascii=False))  # 서버 가격 확인용 예비 파일 (손님 화면은 안 씀)
    for src, dst in (("온채널상품.csv", "onch_codes.json"), ("온채널겨울상품.csv", "onch_codes_winter.json"), ("온채널추가상품.csv", "onch_codes_more.json")):
        oc = ROOT / "data" / src
        if oc.exists():  # 온채널 매일 품절 점검용 상품코드 목록 (tools/onch_browser.js 가 읽음)
            with oc.open(encoding="utf-8-sig") as fp:
                write(dst, json.dumps([r[0] for r in list(csv.reader(fp))[1:] if r], ensure_ascii=False))
    # 손님 화면용: 목록·검색은 가벼운 색인 하나, 장바구니·결제는 상품별 작은 파일 (상품 2만 개 이상에서도 빠르게)
    cat_idx = {c["slug"]: i for i, c in enumerate(CATS)}
    idx = [[p["id"], p["name"], int(p["price"]), int(p["normal_price"]) if int(p["normal_price"]) != int(p["price"]) else 0, p["image"], p["brand"] or "", cat_idx.get(p["category"], -1), 1 if p.get("soldout") else 0, p.get("badge") or "", " ".join(seo.tags(p)), int(p["shipping_fee"] or 0), int(p.get("mq") or 1)] for p in pub]
    head = {"cats": [[c["slug"], c["name"]] for c in CATS], "f": ["id", "name", "price", "normal_price", "image", "brand", "cat", "soldout", "badge", "tags", "ship", "mq"]}
    (OUT / "idx").mkdir(exist_ok=True)
    by = {}
    for r in idx:
        by.setdefault(r[6], []).append(r)
    for i, c in enumerate(CATS):  # 카테고리별 색인: 카테고리 화면은 자기 것만, 검색은 전부 (휴대폰에서 빠르게)
        if by.get(i):
            write(f'idx/{c["slug"]}.json', json.dumps(head | {"items": by[i]}, ensure_ascii=False, separators=(",", ":")))
    write("idx/list.json", json.dumps([c["slug"] for i, c in enumerate(CATS) if by.get(i)]))
    if CFG.get("catalog_api"):  # 상품 DB 모드: 카드 정보도 DB에서 (p/*.json 안 만듦)
        return
    (OUT / "p").mkdir(exist_ok=True)
    for p in pub:
        (OUT / "p" / f'{p["id"]}.json').write_text(json.dumps(p, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    shutil.copytree(ROOT / "static" / "icons", OUT / "icons")
    for f in ("style.css", "app.js", "partner.js", "admin.js", "sw.js"):
        shutil.copy(ROOT / "static" / f, OUT / f)
    if (ROOT / "uploads").exists():
        shutil.copytree(ROOT / "uploads", OUT / "uploads")
    (OUT / ".nojekyll").write_text("")
    tpl = ROOT / "data" / "올채움_상품등록양식.xlsx"
    if tpl.exists():
        shutil.copy(tpl, OUT / "product_template.xlsx")
    ps = load_products()
    used_cats = {p["category"] for p in ps}
    SHOW_CATS[:] = [c for c in SHOW_CATS if c["slug"] in used_cats]  # 상품이 하나도 없는 카테고리(예: 중고)는 메뉴에서 숨김
    adult_slugs = {c["slug"] for c in CATS if c.get("adult")}
    adult = [p for p in ps if p["category"] in adult_slugs]
    if not CFG.get("adult_verified"):
        ps = [p for p in ps if p["category"] not in adult_slugs]
        if adult:
            print(f"🔞 성인용품 {len(adult)}개는 본인인증 연결 전이라 비공개")
    build_home(ps); build_categories(ps); build_products(ps)
    build_shop_pages(); build_sleep(); build_policies(); build_partner_pages(); build_feeds(ps)
    print(f"완료: 상품 {len(ps)}개 → {OUT}")


if __name__ == "__main__":
    main()
