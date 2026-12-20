// Loaded only after the shared LIFF login, before any admin route.
// No credentials, questions or results are saved by this module.
const endpoint = "https://dqsfioiqwxuxpucwwhsv.supabase.co/functions/v1/johnny-public-search";
const ticketPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function element(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
}

function requireValid(value) {
    if (!value) throw Error("Invalid search response");
}

function publicUrl(value, suggestion = false) {
    requireValid(typeof value === "string" && value.length <= 3200 &&
        /^https:\/\/[a-z0-9.-]+\//i.test(value) && !/[\s\\\p{Cc}\p{Cf}]/u.test(value));
    const url = new URL(value);
    requireValid(!url.username && !url.password && !url.port &&
        /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname));
    if (suggestion) {
        requireValid((/^(?:www\.)?google\.com$/.test(url.hostname) &&
            url.pathname === "/search" && url.searchParams.get("q")) ||
            (url.hostname === "vertexaisearch.cloud.google.com" &&
            /^\/grounding-api-redirect\/[a-zA-Z0-9_-]+={0,2}$/.test(url.pathname)));
    }
    return url;
}

// An inert template prevents a malformed response from starting subrequests.
// Preserve Google's exact chip markup and styling, isolated from the dashboard.
const attributes = {
    div: ["class"],
    svg: ["class", "width", "height", "viewBox", "fill", "xmlns"],
    path: ["fill-rule", "clip-rule", "d", "fill"],
    circle: ["cx", "cy", "fill", "r"],
    a: ["class", "href"],
};

function suggestions(html) {
    requireValid(typeof html === "string" && html.length <= 48000 &&
        !/[\s/]on[a-z][\w-]*\s*=|<\s*(?:script|link|iframe|object|embed|img|audio|video)\b/i.test(html));
    const template = document.createElement("template");
    template.innerHTML = html;
    const fragment = template.content;
    const styles = fragment.querySelectorAll("style");
    requireValid(styles.length === 1 && !styles[0].attributes.length);
    const css = styles[0].textContent;
    styles[0].remove();
    // Only self-contained light/dark CSS. No imports, resources, escapes,
    // generated link overlays or selectors crossing the shadow boundary.
    requireValid(css && !/\\|\/\*|@(?!media\b)|(?:url|(?:-webkit-)?image(?:-set)?|expression|attr|paint)\s*\(|:host|::slotted|position\s*:\s*(?:fixed|sticky)|:\/\//i.test(css));
    const nodes = fragment.querySelectorAll("*");
    requireValid(nodes.length <= 160 && fragment.querySelector("a[href]"));
    for (const node of nodes) {
        const tag = node.localName;
        requireValid(Object.hasOwn(attributes, tag));
        for (const attr of node.attributes) {
            requireValid(attributes[tag].includes(attr.name));
            if (attr.name === "fill") requireValid(/^(?:#[0-9a-f]{3,8}|none|currentColor|white|black)$/i.test(attr.value));
        }
        if (tag === "a") {
            requireValid(node.namespaceURI === "http://www.w3.org/1999/xhtml");
            publicUrl(node.getAttribute("href"), true);
        }
    }
    const host = element("div", "js-suggestions");
    const root = host.attachShadow({mode: "open"});
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    requireValid(sheet.cssRules.length > 0);
    root.adoptedStyleSheets = [sheet];
    root.append(fragment);
    return host;
}

function displayResult(card, data) {
    requireValid(typeof data?.answer === "string" && data.answer.trim() &&
        data.answer.length <= 5000 && Array.isArray(data.sources) &&
        data.sources.length >= 1 && data.sources.length <= 100 &&
        /^\d{4}-\d{2}-\d{2}$/.test(data.today));
    const result = element("p", "js-answer", data.answer);
    const chips = suggestions(data.suggestions);
    const sources = element("nav", "js-sources");
    sources.setAttribute("aria-label", "แหล่งข้อมูล");
    sources.append(element("h2", "", "แหล่งข้อมูล"));
    for (const [index, source] of data.sources.entries()) {
        const url = publicUrl(source);
        const label = url.hostname === "vertexaisearch.cloud.google.com"
            ? "เปิดแหล่งข้อมูล" : url.hostname;
        const a = element("a", "", "[" + (index + 1) + "] " + label);
        a.href = source;
        a.rel = "noopener noreferrer";
        a.target = "_blank";
        const arrow = element("span", "", "↗");
        arrow.setAttribute("aria-hidden", "true");
        a.append(arrow);
        sources.append(a);
    }
    const when = new Intl.DateTimeFormat("th-TH", {dateStyle: "long", timeZone: "Asia/Bangkok"})
        .format(new Date(data.today + "T00:00:00Z"));
    card.replaceChildren(element("p", "js-date", "ค้นเมื่อ " + when), result, chips, sources);
}

function manualSearchLink(value) {
    if (typeof value !== "string" || value.length > 2400 ||
        !/^https:\/\/www\.google\.com\/search\?q=(?:[a-zA-Z0-9_.!~*'()+-]|%[a-fA-F0-9]{2})+$/.test(value)) return;
    const query = new URL(value).searchParams.get("q");
    if (!query?.trim() || /[\p{Cc}\p{Cf}\uFFFD]/u.test(query)) return;
    const link = element("a", "js-manual-search", "เปิด Google เพื่อค้นเอง");
    link.href = value;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    return link;
}

function dailyRetryEstimate(value) {
    if (typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|\+00:00)$/.test(value)) return;
    const retry = new Date(value);
    const delay = retry.getTime() - Date.now();
    if (!Number.isFinite(delay) || delay <= 0 || delay > 26 * 60 * 60 * 1000 ||
        retry.toISOString().slice(0, 19) !== value.slice(0, 19)) return;
    return new Intl.DateTimeFormat("th-TH", {
        dateStyle: "long", timeStyle: "short", timeZone: "Asia/Bangkok",
    }).format(retry);
}

function showError(card, status, google, dailyRetryAt, action) {
    if (status === 410 && action) {
        const button = element("button", "js-close js-renew", "ค้นใหม่ด้วยคำถามเดิม");
        button.type = "button";
        button.addEventListener("click", () => {
            button.disabled = true;
            void action();
        }, {once: true});
        card.replaceChildren(element("h2", "", "ค้นเรื่องเดิมอีกครั้งได้ครับ"),
            element("p", "", "ลิงก์เดิมใช้ไปแล้วหรือหมดเวลาครับพี่ ถ้าต้องการข้อมูลล่าสุด พี่ให้น้องค้นด้วย Google ใหม่ได้อีกครั้งภายใน 30 นาทีจากที่ถามครับ"),
            button);
        return;
    }
    const estimate = status === 429 && dailyRetryEstimate(dailyRetryAt);
    const messages = {
        401: "พี่เปิดลิงก์อีกครั้งใน LINE เพื่อยืนยันตัวตนได้เลยครับ",
        403: "พี่เปิดลิงก์ด้วยบัญชี LINE ที่ส่งคำถามมานะครับ",
        410: "ลิงก์นี้หมดเวลาหรือใช้กับบัญชีนี้ไม่ได้แล้วครับ พี่กลับไปถามน้องในแชทอีกครั้งได้เลยครับ",
        422: "น้องยังตรวจสอบคำตอบจากเว็บไม่ได้ครับ พี่ลองระบุหัวข้อ สถานที่ หรือวันที่ให้ชัดขึ้นนะครับ",
        429: estimate
            ? "โมเดลที่น้องใช้ค้นเว็บรุ่นหนึ่งถึงขีดจำกัดรายวันแล้วครับ คาดว่ารุ่นนี้จะค้นได้อีกครั้งประมาณ " + estimate + " น. ตามเวลาไทย พี่ลองถามใหม่ในแชทช่วงนั้นได้ครับ"
            : "ตอนนี้การค้นเว็บถึงขีดจำกัดครับ พี่ลองถามใหม่ในแชทภายหลังนะครับ",
    };
    card.replaceChildren(element("h2", "", "ยังแสดงผลไม่ได้"),
        element("p", "", messages[status] || "การค้นหาขัดข้องชั่วคราวครับ พี่ลองถามน้องอีกครั้งในแชทนะครับ"));
    if ([422, 429, 503].includes(status)) {
        const link = manualSearchLink(google);
        if (link) {
            const option = element("div", "js-sources");
            if (status === 429) option.append(element("p", "", "พี่กดค้นเองได้เลยครับ น้องใส่คำค้นไว้ให้แล้ว"));
            option.append(link);
            card.append(option);
        }
    }
}

export async function openJohnnySearch(tickets, liff) {
    const style = document.createElement("link");
    style.rel = "stylesheet";
    style.href = new URL("./johnny-search-15.css", import.meta.url).href;
    document.head.append(style);
    document.title = "ค้นเว็บกับจอห์นนี่";
    // Keep the existing dashboard controls mounted for its keyboard listeners.
    for (const child of document.body.children) child.hidden = true;
    document.body.classList.add("johnny-search");
    const main = element("main", "js-view");
    const heading = element("header");
    heading.append(element("span", "js-brand", "JOHNNY"),
        element("h1", "", "ค้นเว็บกับจอห์นนี่"));
    const card = element("section", "js-result");
    card.setAttribute("aria-live", "polite");
    main.append(heading, card);
    if (liff.isInClient()) {
        const close = element("button", "js-close", "กลับไปคุยกับจอห์นนี่");
        close.type = "button";
        close.addEventListener("click", () => liff.closeWindow());
        main.append(close);
    }
    document.body.append(main);
    history.replaceState(null, "", location.pathname + "?target=johnny-search");
    if (tickets.length !== 1 || !ticketPattern.test(tickets[0])) return showError(card, 410);
    const ticket = tickets[0];
    // If the connection dropped while the first lookup was being processed,
    // check the same ticket again. A lost response is never consent to renew.
    function offerReopen() {
        const button = element("button", "js-close js-reopen", "ลองเปิดอีกครั้ง");
        button.type = "button";
        button.addEventListener("click", () => {
            button.disabled = true;
            void submit(false);
        }, {once: true});
        card.append(button);
    }
    // An expired open never calls Google a second time on its own. Recheck
    // the current LIFF identity at the moment the owner confirms a new lookup.
    async function submit(renew) {
        card.replaceChildren(element("p", "js-loading", renew
            ? "น้องกำลังค้นข้อมูลใหม่ให้พี่ครับ…" : "น้องกำลังค้นและตรวจสอบข้อมูลให้พี่ครับ…"));
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 30000);
        try {
            const token = liff.getAccessToken();
            if (!token) return showError(card, 401);
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
                body: JSON.stringify(renew ? {ticket, renew: true} : {ticket}),
                signal: controller.signal, credentials: "omit", cache: "no-store",
                redirect: "error", referrerPolicy: "no-referrer",
            });
            if (!res.ok) {
                const details = [410, 422, 429, 503].includes(res.status)
                    ? await res.json().catch(() => null) : null;
                const confirm = !renew && res.status === 410 && details?.renew === true
                    ? () => submit(true) : undefined;
                showError(card, res.status, details?.google, details?.dailyRetryAt, confirm);
                if (!renew && res.status === 503 && !details?.google) offerReopen();
                return;
            }
            displayResult(card, await res.json());
        } catch {
            showError(card, 503);
            if (!renew) offerReopen();
        } finally {
            clearTimeout(timer);
        }
    }
    await submit(false);
}
