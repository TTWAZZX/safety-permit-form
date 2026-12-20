(() => {
  "use strict";

  const config = window.JOHNNY_CONTROL_CONFIG || {};
  const emptyActions = () => Array.from({ length: 9 }, () => null);
  const state = {
    token: "",
    active: "overview",
    loaded: new Set(),
    overview: null,
    storageOffset: 0,
    storageLimit: 40,
    image: null,
    menuPageIndex: 0,
    menuAreaIndex: 0,
    previewPageIndex: 0,
    productionPageIndex: 0,
    productionMenus: [],
    productionImages: new Map(),
    menuPages: [
      {
        page_key: "page-1",
        alias_id: "page-1",
        name: "Menu Page 1",
        chatBarText: "เมนูหลัก",
        height: 1686,
        file: null,
        objectUrl: "",
        actions: [
          {
            type: "uri",
            label: "Report 1",
            uri: "https://liff.line.me/2007053300-s20OjYXq",
          },
          null,
          {
            type: "richmenuswitch",
            label: "ไปหน้า 2",
            richMenuAliasId: "page-2",
            data: "switch_to_p2",
          },
          {
            type: "uri",
            label: "Report 2",
            uri: "https://uat.tshpcl.com/safety/tsh-safety-core/",
          },
          null,
          null,
          { type: "message", label: "Admin", text: "คุยกับแอดมิน" },
          {
            type: "uri",
            label: "LIFF 1",
            uri: "https://liff.line.me/2007053300-REH5VxSz",
          },
          {
            type: "uri",
            label: "LIFF 2",
            uri: "https://liff.line.me/2007053300-QoEvbXyn",
          },
        ],
      },
      {
        page_key: "page-2",
        alias_id: "page-2",
        name: "Menu Page 2",
        chatBarText: "กิจกรรม",
        height: 1686,
        file: null,
        objectUrl: "",
        actions: [
          {
            type: "richmenuswitch",
            label: "กลับหน้า 1",
            richMenuAliasId: "page-1",
            data: "switch_to_p1",
          },
          ...Array.from({ length: 8 }, () => ({
            type: "uri",
            label: "Activity",
            uri: "https://liff.line.me/2007053300-JTSerFbF",
          })),
        ],
      },
    ],
  };
  const titles = {
    overview: "ภาพรวมระบบ",
    storage: "Storage Explorer",
    retention: "Retention & Legal Hold",
    line: "LINE Message Usage",
    quality: "คุณภาพคำตอบ",
    richmenu: "Rich Menu Studio",
    health: "System Health",
    audit: "Audit Log",
  };
  const el = (id) => document.getElementById(id);
  const escapeHtml = (value) =>
    String(value ?? "").replace(
      /[&<>'"]/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          "'": "&#39;",
          '"': "&quot;",
        })[char],
    );
  const formatBytes = (bytes) => {
    const value = Number(bytes || 0);
    if (value < 1024) return `${value} B`;
    if (value < 1048576) return `${(value / 1024).toFixed(1)} KB`;
    if (value < 1073741824) return `${(value / 1048576).toFixed(2)} MB`;
    return `${(value / 1073741824).toFixed(2)} GB`;
  };
  const formatDate = (value) =>
    value
      ? new Date(value).toLocaleString("th-TH", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "—";
  const daysUntil = (value) =>
    value
      ? Math.ceil((new Date(value).getTime() - Date.now()) / 86400000)
      : null;
  const requestId = (prefix) =>
    `${prefix}:${Date.now()}:${crypto.randomUUID()}`;

  function notice(message, type = "info") {
    const node = el("pageNotice");
    node.textContent = message;
    node.className = `notice${type === "error" ? " error" : ""}`;
    node.hidden = false;
    window.setTimeout(() => {
      if (node.textContent === message) node.hidden = true;
    }, 7000);
  }

  function renderAdminProfile(admin = {}) {
    const displayName =
      String(admin.displayName || "Safety Admin").trim() || "Safety Admin";
    const image = el("adminImage");
    const fallback = el("adminFallback");
    let pictureUrl = "";
    try {
      const candidate = new URL(String(admin.pictureUrl || ""));
      if (candidate.protocol === "https:") pictureUrl = candidate.href;
    } catch (_) {
      /* keep the text fallback */
    }

    el("adminName").textContent = displayName;
    fallback.textContent = displayName.slice(0, 1).toUpperCase();
    fallback.hidden = false;
    image.hidden = true;
    image.removeAttribute("src");
    image.onload = () => {
      image.hidden = false;
      fallback.hidden = true;
    };
    image.onerror = () => {
      image.hidden = true;
      fallback.hidden = false;
      image.removeAttribute("src");
    };
    if (pictureUrl) image.src = pictureUrl;
  }

  async function api(view, options = {}) {
    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => controller.abort(),
      options.timeout || Number(config.requestTimeoutMs) || 15000,
    );
    const url = new URL(config.apiUrl);
    url.searchParams.set("view", view);
    Object.entries(options.params || {}).forEach(([key, value]) => {
      if (value !== "" && value != null) url.searchParams.set(key, value);
    });
    try {
      const response = await fetch(url, {
        method: options.method || "GET",
        headers: {
          Authorization: `Bearer ${state.token}`,
          Accept: "application/json",
          ...(options.body instanceof FormData
            ? {}
            : options.body
              ? { "Content-Type": "application/json" }
              : {}),
        },
        body:
          options.body instanceof FormData
            ? options.body
            : options.body
              ? JSON.stringify(options.body)
              : undefined,
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      let payload = {};
      try {
        payload = await response.json();
      } catch {
        /* handled below */
      }
      if (!response.ok)
        throw Object.assign(new Error(payload.error || `HTTP ${response.status}`), { status: response.status });
      return payload;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function apiBlob(view, params = {}, timeoutMs) {
    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => controller.abort(),
      timeoutMs || Number(config.richMenuTimeoutMs) || 30000,
    );
    const url = new URL(config.apiUrl);
    url.searchParams.set("view", view);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== "" && value != null) url.searchParams.set(key, value);
    });
    try {
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${state.token}`,
          Accept: "image/png,image/jpeg",
        },
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) {
        let message = `HTTP ${response.status}`;
        try {
          message = (await response.json()).error || message;
        } catch {
          /* keep HTTP fallback */
        }
        throw new Error(message);
      }
      const blob = await response.blob();
      if (!["image/png", "image/jpeg"].includes(blob.type) || !blob.size)
        throw new Error("Backend ส่งภาพ Rich Menu ไม่ถูกต้อง");
      return blob;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function setGlobalStatus(ok, detail) {
    el("globalStatus").textContent = ok ? "ระบบพร้อมใช้งาน" : "ต้องตรวจสอบระบบ";
    el("globalUpdated").textContent =
      detail || `อัปเดต ${new Date().toLocaleTimeString("th-TH")}`;
    el("globalStatusDot").className = `status-dot ${ok ? "ok" : "bad"}`;
  }

  function metric(label, value, detail, level = "") {
    return `<article class="metric-card ${level}"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong><span>${escapeHtml(detail || "")}</span></article>`;
  }

  function alertLevel(percent) {
    return percent >= 95
      ? "danger"
      : percent >= 85
        ? "danger"
        : percent >= 70
          ? "warn"
          : "";
  }

  async function loadOverview(force = false) {
    if (!force && state.loaded.has("overview")) return;
    el("overviewCards").innerHTML = metric(
      "กำลังโหลด",
      "…",
      "อ่านข้อมูล Production",
    );
    const payload = await api("overview");
    state.overview = payload;
    state.loaded.add("overview");
    const data = payload.overview || {},
      storage = data.storage || {},
      retention = data.retention || {};
    const quota = Number(payload.storage_quota_bytes || 0),
      used = Number(storage.total_bytes || 0),
      percent = quota ? (used / quota) * 100 : 0;
    el("dryRunBadge").textContent = payload.cleanup_dry_run
      ? "✓ Storage Cleanup: DRY RUN"
      : "⚠ Storage Cleanup: LIVE";
    el("overviewCards").innerHTML = [
      metric(
        "Storage ทั้งหมด",
        formatBytes(used),
        `${percent.toFixed(1)}% ของ ${formatBytes(quota)}`,
        alertLevel(percent),
      ),
      metric(
        "Safety Evidence",
        `${Number(storage.safety_objects || 0).toLocaleString("th-TH")} รูป`,
        formatBytes(storage.safety_bytes),
      ),
      metric(
        "ใกล้ลบภายใน 7 วัน",
        Number(retention.due_7d || 0).toLocaleString("th-TH"),
        `เลยกำหนด ${Number(retention.due_count || 0)} รายการ`,
        Number(retention.due_count || 0) ? "warn" : "",
      ),
      metric(
        "Legal Hold",
        Number(data.legal_hold_count || 0).toLocaleString("th-TH"),
        "เคสที่ระงับการลบ",
      ),
      metric(
        "Cleanup Failed",
        Number(retention.failed_count || 0).toLocaleString("th-TH"),
        `กำลังประมวลผล ${Number(retention.processing_count || 0)}`,
        Number(retention.failed_count || 0) ? "danger" : "",
      ),
      metric(
        "Rich Menu Versions",
        Number(data.rich_menu?.version_count || 0).toLocaleString("th-TH"),
        `Draft ${Number(data.rich_menu?.draft_count || 0)}`,
      ),
      metric(
        "Tracked Evidence",
        formatBytes(retention.tracked_bytes),
        `${Number(retention.active_count || 0)} รายการ active`,
      ),
      metric(
        "Cleanup ล่าสุด",
        data.last_cleanup_event?.event_type || "ยังไม่มีข้อมูล",
        formatDate(data.last_cleanup_event?.created_at),
      ),
    ].join("");
    const buckets = Array.isArray(storage.buckets) ? storage.buckets : [];
    el("bucketUsage").innerHTML = buckets.length
      ? buckets
          .map(
            (bucket) =>
              `<div class="bucket-row"><strong>${escapeHtml(bucket.bucket_id)}</strong><div class="progress"><span style="width:${Math.min(100, (Number(bucket.byte_size || 0) / Math.max(used, 1)) * 100)}%"></span></div><span>${formatBytes(bucket.byte_size)} · ${Number(bucket.object_count).toLocaleString("th-TH")}</span></div>`,
          )
          .join("")
      : '<div class="empty">ยังไม่มีไฟล์ใน Storage</div>';
    el("upcomingSummary").innerHTML = [
      ["เลยกำหนดแล้ว", retention.due_count, "danger"],
      ["ภายใน 1 วัน", retention.due_1d, "warning"],
      ["ภายใน 3 วัน", retention.due_3d, ""],
      ["ภายใน 7 วัน", retention.due_7d, ""],
    ]
      .map(
        ([label, value, badge]) =>
          `<div class="summary-row"><strong>${label}</strong><span></span><span class="badge ${badge}">${Number(value || 0).toLocaleString("th-TH")} รายการ</span></div>`,
      )
      .join("");
    const warnings = [];
    if (percent >= 70) warnings.push(`Storage ใช้ ${percent.toFixed(1)}% แล้ว`);
    if (Number(retention.failed_count || 0))
      warnings.push(`มี Cleanup ล้มเหลว ${retention.failed_count} รายการ`);
    if (!payload.cleanup_dry_run)
      warnings.push("ระบบลบไฟล์จริงอยู่ในโหมด LIVE");
    el("alertStrip").hidden = !warnings.length;
    el("alertStrip").textContent = warnings.join(" · ");
    setGlobalStatus(
      !Number(retention.failed_count || 0),
      `อัปเดต ${formatDate(data.generated_at)}`,
    );
  }

  async function loadStorage(force = false) {
    if (!force && state.loaded.has(`storage:${state.storageOffset}`)) return;
    el("storageGrid").innerHTML =
      '<div class="empty">กำลังโหลดรูปที่ได้รับอนุญาต…</div>';
    const payload = await api("storage", {
      params: {
        limit: state.storageLimit,
        offset: state.storageOffset,
        status: el("storageStatus").value,
        search: el("storageSearch").value.trim(),
      },
    });
    state.loaded.add(`storage:${state.storageOffset}`);
    const items = payload.items || [];
    el("storageSummary").textContent =
      `พบ ${Number(payload.total || 0).toLocaleString("th-TH")} ไฟล์ · Signed URL มีอายุ 10 นาที`;
    el("storageGrid").innerHTML = items.length
      ? items
          .map(
            (item) =>
              `<article class="media-card">${item.image_url ? `<a href="${escapeHtml(item.image_url)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(item.image_url)}" loading="lazy" alt="หลักฐาน ${escapeHtml(item.case_number || "")}"></a>` : '<div class="image-placeholder">ไม่มี Preview</div>'}<div class="media-copy"><span class="badge ${item.status === "FAILED" ? "failed" : ""}">${escapeHtml(item.status)}</span><h3>${escapeHtml(item.case_number || item.source_kind || "ไม่ผูกเคส")}</h3><div class="media-meta"><span>${escapeHtml(item.source_kind)} · ${formatBytes(item.byte_size)}</span><span>อัปโหลด ${formatDate(item.object_created_at)}</span><span>กำหนดลบ ${formatDate(item.retain_until)}</span>${item.legal_hold ? "<span>🔒 Legal Hold</span>" : ""}</div></div></article>`,
          )
          .join("")
      : '<div class="empty">ไม่พบไฟล์ตามตัวกรอง</div>';
    const total = Number(payload.total || 0),
      page = Math.floor(state.storageOffset / state.storageLimit) + 1;
    el("storagePagination").innerHTML =
      `<button class="button ghost" data-page="prev" ${state.storageOffset === 0 ? "disabled" : ""}>← ก่อนหน้า</button><span>หน้า ${page}</span><button class="button ghost" data-page="next" ${state.storageOffset + state.storageLimit >= total ? "disabled" : ""}>ถัดไป →</button>`;
  }

  async function loadRetention(force = false) {
    if (!force && state.loaded.has("retention")) return;
    el("retentionRows").innerHTML = '<tr><td colspan="7">กำลังโหลด…</td></tr>';
    const payload = await api("retention");
    state.loaded.add("retention");
    const items = payload.retention?.items || [];
    const due = items.filter(
      (item) => item.retain_until && new Date(item.retain_until) <= new Date(),
    ).length;
    el("retentionStats").innerHTML = [
      metric("รายการทั้งหมด", items.length, "ไม่รวมที่ลบแล้ว"),
      metric("เลยกำหนด", due, "Dry Run ยังไม่ลบ", due ? "warn" : ""),
      metric(
        "Failed",
        items.filter((item) => item.status === "FAILED").length,
        "ตรวจ retry",
      ),
      metric(
        "Legal Hold",
        items.filter((item) => item.legal_hold).length,
        "ระงับการลบ",
      ),
      metric(
        "โหมด Cleanup",
        payload.cleanup_dry_run ? "DRY RUN" : "LIVE",
        payload.cleanup_dry_run ? "ปลอดภัย: ไม่ลบไฟล์" : "ลบไฟล์จริง",
        payload.cleanup_dry_run ? "" : "danger",
      ),
    ].join("");
    el("retentionRows").innerHTML = items.length
      ? items
          .map((item) => {
            const days = daysUntil(item.retain_until);
            return `<tr><td data-label="เคส"><strong>${escapeHtml(item.case_number || "—")}</strong></td><td data-label="ประเภท">${escapeHtml(item.source_kind)}</td><td data-label="สถานะ"><span class="badge ${item.status === "FAILED" ? "failed" : ""}">${escapeHtml(item.status)}</span></td><td data-label="ขนาด">${formatBytes(item.byte_size)}</td><td data-label="กำหนดลบ">${formatDate(item.retain_until)}<br><small>${days == null ? "" : days < 0 ? `เลย ${Math.abs(days)} วัน` : `เหลือ ${days} วัน`}</small></td><td data-label="Legal Hold">${item.legal_hold ? "🔒 เปิด" : "—"}</td><td data-label="ดำเนินการ">${item.case_id ? `<button class="button ghost hold-button" data-case-id="${escapeHtml(item.case_id)}" data-hold="${item.legal_hold ? "false" : "true"}">${item.legal_hold ? "ปลด Hold" : "เปิด Hold"}</button>` : "—"}</td></tr>`;
          })
          .join("")
      : '<tr><td colspan="7" class="empty">ไม่มีรายการ Retention</td></tr>';
  }

  async function loadLine(force = false) {
    if (!force && state.loaded.has("line")) return;
    el("lineQuotaPanel").textContent = "กำลังอ่านข้อมูลจาก LINE…";
    const payload = await api("line-usage");
    state.loaded.add("line");
    const limit = Number(payload.quota?.value || 0),
      used = Number(payload.consumption?.totalUsage || 0),
      percent = payload.percentage == null ? null : Number(payload.percentage);
    const nowParts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Tokyo",
        year: "numeric",
        month: "numeric",
        day: "numeric",
      })
        .formatToParts(new Date())
        .filter((part) => part.type !== "literal")
        .map((part) => [part.type, Number(part.value)]),
    );
    const daysInMonth = new Date(
      Date.UTC(nowParts.year, nowParts.month, 0),
    ).getUTCDate();
    const averagePerDay = nowParts.day ? used / nowParts.day : 0;
    const projected = Math.round(averagePerDay * daysInMonth);
    const remaining = Math.max(0, limit - used);
    el("lineQuotaPanel").innerHTML =
      `<div class="quota-number"><div><small>ใช้ไปแล้วในเดือนนี้ (ค่าประมาณจาก LINE)</small><strong>${used.toLocaleString("th-TH")} / ${limit ? limit.toLocaleString("th-TH") : "ไม่จำกัด"}</strong></div><span>${percent == null ? "Unlimited" : `${percent.toFixed(1)}%`}</span></div><div class="quota-bar"><span style="width:${Math.min(100, percent || 0)}%;${percent >= 95 ? "background:#d64545" : percent >= 85 ? "background:#e58d1b" : ""}"></span></div><p>${percent != null && percent >= 70 ? `⚠ ถึงระดับแจ้งเตือน ${percent >= 95 ? "95%" : percent >= 85 ? "85%" : "70%"}` : "สถานะการใช้งานปกติ"} · จำนวนข้อความคิดตามผู้รับ ไม่ใช่จำนวน bubble</p>`;
    el("lineForecastCards").innerHTML = [
      metric(
        "คงเหลือเดือนนี้",
        limit ? remaining.toLocaleString("th-TH") : "ไม่จำกัด",
        limit
          ? `${Math.max(0, daysInMonth - nowParts.day)} วันก่อนสิ้นเดือน`
          : "แพ็กเกจไม่จำกัด",
      ),
      metric(
        "เฉลี่ยต่อวัน",
        Math.round(averagePerDay).toLocaleString("th-TH"),
        `คำนวณจากวันที่ 1-${nowParts.day}`,
      ),
      metric(
        "ประมาณการสิ้นเดือน",
        projected.toLocaleString("th-TH"),
        limit
          ? `${((projected / Math.max(limit, 1)) * 100).toFixed(1)}% ของ quota`
          : "ใช้แนวโน้มปัจจุบัน",
        limit && projected > limit
          ? "danger"
          : projected > limit * 0.85
            ? "warn"
            : "",
      ),
      metric(
        "สถานะ quota",
        payload.quota?.type === "limited"
          ? "LIMITED"
          : String(payload.quota?.type || "UNKNOWN").toUpperCase(),
        percent == null
          ? "LINE ไม่ส่งเปอร์เซ็นต์"
          : `${percent.toFixed(1)}% ถูกใช้แล้ว`,
        alertLevel(percent || 0),
      ),
    ].join("");

    const followers = payload.followers || {};
    const followerReady = followers.status === "ready";
    const followerCount = Number(followers.followers || 0);
    const blocks = Number(followers.blocks || 0);
    el("lineFollowerDate").textContent =
      `${followers.date || "—"} · ${followers.status || "unavailable"}`;
    el("lineFollowerDate").className =
      `badge ${followerReady ? "" : "warning"}`;
    el("lineAudienceCards").innerHTML = [
      metric(
        "เพิ่มเพื่อนสะสม",
        followerReady ? followerCount.toLocaleString("th-TH") : "รอข้อมูล",
        "นับการเพิ่มครั้งแรก",
      ),
      metric(
        "Targeted Reach",
        followerReady
          ? Number(followers.targetedReaches || 0).toLocaleString("th-TH")
          : "รอข้อมูล",
        "ผู้ใช้ที่ LINE ระบุกลุ่มเป้าหมายได้",
      ),
      metric(
        "Blocks",
        followerReady ? blocks.toLocaleString("th-TH") : "รอข้อมูล",
        followerReady && followerCount
          ? `${((blocks / followerCount) * 100).toFixed(1)}% ของผู้เพิ่มเพื่อนสะสม`
          : "LINE ยังประมวลผล",
      ),
      metric(
        "ข้อมูลผู้ติดตาม",
        followerReady
          ? "READY"
          : String(followers.status || "UNAVAILABLE").toUpperCase(),
        "สถิติ LINE/JST",
        followerReady ? "" : "warn",
      ),
    ].join("");

    const daily = Array.isArray(payload.daily) ? payload.daily : [];
    const readyDays = daily.filter((day) => day.status === "ready");
    const sum = (key) =>
      readyDays.reduce((total, day) => total + Number(day[key] || 0), 0);
    const apiBroadcast = sum("apiBroadcast"),
      oaCampaign = sum("broadcast") + sum("targeting") + sum("stepMessage");
    el("lineReadySummary").textContent =
      `${readyDays.length}/${daily.length} วันพร้อมใช้`;
    el("lineReadySummary").className =
      `badge ${readyDays.length === daily.length ? "" : "warning"}`;
    el("lineChannelCards").innerHTML = [
      metric(
        "Reply API",
        sum("apiReply").toLocaleString("th-TH"),
        "ตอบ webhook ด้วย reply token",
      ),
      metric(
        "Push API",
        sum("apiPush").toLocaleString("th-TH"),
        "ส่งหา user/group โดยตรง",
      ),
      metric(
        "Multicast API",
        sum("apiMulticast").toLocaleString("th-TH"),
        "ส่งหารายชื่อ user หลายคน",
      ),
      metric(
        "Broadcast API",
        apiBroadcast.toLocaleString("th-TH"),
        "ส่งจาก Messaging API",
      ),
      metric(
        "Narrowcast API",
        sum("apiNarrowcast").toLocaleString("th-TH"),
        "ส่งตาม audience/attribute",
      ),
      metric(
        "OA Campaign",
        oaCampaign.toLocaleString("th-TH"),
        "All friends + Targeting + Step",
      ),
      metric(
        "Automation",
        (sum("autoResponse") + sum("welcomeResponse")).toLocaleString("th-TH"),
        "Auto-response + Welcome",
      ),
      metric(
        "Chat & External",
        (
          sum("chat") +
          sum("ccAutoReply") +
          sum("ccManualReply") +
          sum("thirdPartyChatTool")
        ).toLocaleString("th-TH"),
        "OA Chat + Chat Plus + third party",
      ),
    ].join("");

    const displayCount = (day, key) =>
      day.status === "ready"
        ? Number(day[key] || 0).toLocaleString("th-TH")
        : "—";
    const statusBadge = (day) =>
      `<span class="badge ${day.status !== "ready" ? "warning" : ""}">${escapeHtml(day.status || "unknown")}</span>`;
    el("lineApiRows").innerHTML = daily
      .map(
        (day) =>
          `<tr><td data-label="วันที่ (LINE/JST)">${escapeHtml(day.date)}</td><td data-label="Reply">${displayCount(day, "apiReply")}</td><td data-label="Push">${displayCount(day, "apiPush")}</td><td data-label="Multicast">${displayCount(day, "apiMulticast")}</td><td data-label="Broadcast API">${displayCount(day, "apiBroadcast")}</td><td data-label="Narrowcast">${displayCount(day, "apiNarrowcast")}</td><td data-label="สถานะ">${statusBadge(day)}</td></tr>`,
      )
      .join("");
    const breakdown = (day, entries) =>
      day.status === "ready"
        ? `<div class="line-breakdown">${entries.map(([label, key]) => `<span><small>${label}</small><strong>${displayCount(day, key)}</strong></span>`).join("")}</div>`
        : "—";
    el("lineOaRows").innerHTML = daily
      .map(
        (day) =>
          `<tr><td data-label="วันที่ (LINE/JST)">${escapeHtml(day.date)}</td><td data-label="แคมเปญ OA">${breakdown(
            day,
            [
              ["All friends", "broadcast"],
              ["Targeting", "targeting"],
              ["Step", "stepMessage"],
            ],
          )}</td><td data-label="ตอบกลับอัตโนมัติ">${breakdown(day, [
            ["Auto", "autoResponse"],
            ["Welcome", "welcomeResponse"],
          ])}</td><td data-label="Chat">${breakdown(day, [
            ["OA Chat", "chat"],
            ["Chat+ Auto", "ccAutoReply"],
            ["Chat+ Manual", "ccManualReply"],
          ])}</td><td data-label="ช่องทางเสริม">${breakdown(day, [
            ["Third party", "thirdPartyChatTool"],
            ["Notification", "pnpNoticeMessage"],
            ["Call to LINE", "pnpCallToLine"],
          ])}</td><td data-label="สถานะ">${statusBadge(day)}</td></tr>`,
      )
      .join("");
    el("lineDataNotice").innerHTML =
      `<strong>ขอบเขตข้อมูล</strong><span>ยอดเดือนปัจจุบันจาก quota/consumption รวมข้อความผ่าน Official Account Manager และเป็นค่าประมาณ ส่วนตารางรายวันแสดงทุกช่องที่ LINE ส่งกลับมา ค่า “unready” หมายถึง LINE ยังประมวลผล ไม่ใช่ยอดศูนย์ · อัปเดต ${formatDate(payload.generated_at)}${payload.cached ? " (ข้อมูล cache ไม่เกิน 15 นาที)" : ""}</span>`;
  }

  function productionActionDescription(action = {}) {
    if (action.type === "uri") return `เปิดลิงก์ ${action.uri || "—"}`;
    if (action.type === "message") return `ส่งข้อความ “${action.text || "—"}”`;
    if (action.type === "postback") return `ส่ง Postback “${action.data || "—"}”`;
    if (action.type === "richmenuswitch")
      return `สลับไป Alias ${action.richMenuAliasId || "—"}`;
    return `Action ${action.type || "ไม่ทราบประเภท"}`;
  }

  function renderProductionMenu() {
    const menus = state.productionMenus;
    const tabs = el("productionMenuTabs");
    const preview = el("productionMenuPreview");
    const meta = el("productionMenuMeta");
    const list = el("productionActionList");
    const cloneButton = el("cloneProductionButton");
    if (!menus.length) {
      tabs.innerHTML = "";
      preview.innerHTML = '<div class="preview-empty">ไม่พบ Rich Menu ที่ใช้งานอยู่จาก LINE</div>';
      meta.innerHTML = "";
      list.innerHTML = '<li class="empty">ไม่มีข้อมูลพื้นที่กด</li>';
      el("productionMenuStatus").textContent = "ไม่พบเมนู";
      cloneButton.disabled = true;
      return;
    }
    state.productionPageIndex = Math.min(state.productionPageIndex, menus.length - 1);
    const menu = menus[state.productionPageIndex];
    const menuId = String(menu.richMenuId || "");
    const image = state.productionImages.get(menuId);
    const height = Number(menu.size?.height || 1686);
    const width = Number(menu.size?.width || 2500);
    const areas = Array.isArray(menu.areas) ? menu.areas : [];
    tabs.innerHTML = menus
      .map(
        (item, index) =>
          `<button class="page-tab ${index === state.productionPageIndex ? "is-active" : ""}" type="button" role="tab" aria-selected="${index === state.productionPageIndex}" data-production-page="${index}">${item.is_default ? "หน้าเริ่มต้น" : `หน้า ${index + 1}`} · ${escapeHtml(item.name || item.aliases?.[0] || "Rich Menu")}</button>`,
      )
      .join("");
    preview.style.aspectRatio = `${width}/${height}`;
    preview.innerHTML = image?.url
      ? `<img src="${image.url}" alt="Rich Menu Production ${escapeHtml(menu.name || "")}">` +
        areas
          .map((area, index) => {
            const bounds = area?.bounds || {};
            const left = (Number(bounds.x || 0) / width) * 100;
            const top = (Number(bounds.y || 0) / height) * 100;
            const areaWidth = (Number(bounds.width || 0) / width) * 100;
            const areaHeight = (Number(bounds.height || 0) / height) * 100;
            return `<button type="button" class="preview-area production-preview-area" data-production-action="${index}" style="left:${left}%;top:${top}%;width:${areaWidth}%;height:${areaHeight}%" aria-label="ดูปุ่ม ${index + 1}: ${escapeHtml(area?.action?.label || area?.action?.type || "action")}"><span>${index + 1}</span></button>`;
          })
          .join("")
      : `<div class="preview-empty">${image?.error ? escapeHtml(image.error) : "กำลังอ่านภาพจาก LINE…"}</div>`;
    meta.innerHTML = `<dl><dt>สถานะ</dt><dd>${menu.is_default ? '<span class="badge">DEFAULT</span>' : '<span class="badge">ALIAS</span>'}</dd><dt>ชื่อ</dt><dd>${escapeHtml(menu.name || "—")}</dd><dt>ขนาด</dt><dd>${width.toLocaleString()} × ${height.toLocaleString()} px</dd><dt>Alias</dt><dd>${menu.aliases?.length ? menu.aliases.map(escapeHtml).join(", ") : "—"}</dd><dt>LINE ID</dt><dd><code>${escapeHtml(menuId)}</code></dd></dl>`;
    list.innerHTML = areas.length
      ? areas
          .map(
            (area, index) =>
              `<li><button type="button" data-production-action="${index}"><strong>ปุ่ม ${index + 1} · ${escapeHtml(area?.action?.label || area?.action?.type || "Action")}</strong><span>${escapeHtml(productionActionDescription(area?.action))}</span></button></li>`,
          )
          .join("")
      : '<li class="empty">ไม่พบพื้นที่กดในเมนูนี้</li>';
    const allImagesReady = menus.every((item) => state.productionImages.get(String(item.richMenuId || ""))?.blob);
    cloneButton.disabled = !allImagesReady || menus.length > 4;
    cloneButton.title = menus.length > 4 ? "Editor รองรับสูงสุด 4 หน้า" : "";
    el("productionMenuStatus").textContent = `${menus.length} หน้า · ${areas.length} ปุ่มในหน้านี้`;
  }

  function showProductionAction(index) {
    const menu = state.productionMenus[state.productionPageIndex];
    const area = Array.isArray(menu?.areas) ? menu.areas[index] : null;
    if (!area) return;
    const bounds = area.bounds || {};
    el("productionActionResult").textContent =
      `ปุ่ม ${index + 1}: ${productionActionDescription(area.action)} · พื้นที่ x ${bounds.x}, y ${bounds.y}, กว้าง ${bounds.width}, สูง ${bounds.height}`;
  }

  async function loadProductionMenus(rawMenus) {
    state.productionImages.forEach((item) => {
      if (item.url) URL.revokeObjectURL(item.url);
    });
    state.productionImages.clear();
    state.productionMenus = Array.isArray(rawMenus) ? rawMenus.slice(0, 20) : [];
    state.productionPageIndex = 0;
    renderProductionMenu();
    await Promise.allSettled(
      state.productionMenus.map(async (menu) => {
        const menuId = String(menu.richMenuId || "");
        try {
          const blob = await apiBlob("rich-menu-image", { rich_menu_id: menuId });
          state.productionImages.set(menuId, {
            blob,
            url: URL.createObjectURL(blob),
          });
        } catch (error) {
          state.productionImages.set(menuId, {
            error: error.message || "โหลดภาพจาก LINE ไม่สำเร็จ",
          });
        }
        renderProductionMenu();
      }),
    );
  }

  function actionsFromProductionMenu(menu) {
    const actions = emptyActions();
    const height = Number(menu.size?.height || 1686);
    (Array.isArray(menu.areas) ? menu.areas : []).forEach((area) => {
      const bounds = area?.bounds || {};
      const centerX = Number(bounds.x || 0) + Number(bounds.width || 0) / 2;
      const centerY = Number(bounds.y || 0) + Number(bounds.height || 0) / 2;
      const column = Math.min(2, Math.max(0, Math.floor(centerX / (2500 / 3))));
      const row = Math.min(2, Math.max(0, Math.floor(centerY / (height / 3))));
      actions[row * 3 + column] = area?.action || null;
    });
    return actions;
  }

  function cloneProductionToDraft() {
    const menus = state.productionMenus;
    if (!menus.length || menus.length > 4) return;
    const pages = menus.map((menu, index) => {
      const menuId = String(menu.richMenuId || "");
      const image = state.productionImages.get(menuId);
      const mime = image?.blob?.type === "image/jpeg" ? "image/jpeg" : "image/png";
      const extension = mime === "image/jpeg" ? "jpg" : "png";
      const alias = String(menu.aliases?.[0] || `production-page-${index + 1}`);
      const file = new File([image.blob], `production-${index + 1}.${extension}`, { type: mime });
      return {
        page_key: `page-${index + 1}`,
        alias_id: alias,
        name: String(menu.name || `Production Page ${index + 1}`),
        chatBarText: String(menu.chatBarText || `เมนู ${index + 1}`).slice(0, 14),
        height: Number(menu.size?.height || 1686),
        file,
        objectUrl: URL.createObjectURL(file),
        usesProductionImage: true,
        actions: actionsFromProductionMenu(menu),
      };
    });
    state.menuPages.forEach((page) => {
      if (page.objectUrl) URL.revokeObjectURL(page.objectUrl);
    });
    state.menuPages = pages;
    state.menuPageIndex = 0;
    state.menuAreaIndex = 0;
    state.previewPageIndex = 0;
    el("menuSetName").value = `แก้ไข Production ${new Date().toLocaleDateString("th-TH")}`;
    const defaultIndex = Math.max(0, menus.findIndex((menu) => menu.is_default));
    renderMenuBuilder();
    el("menuDefaultPage").value = pages[defaultIndex].page_key;
    el("richMenuForm").scrollIntoView({ behavior: "smooth", block: "start" });
    notice("พร้อมแก้ไข Production แล้ว · ระบบใช้ภาพเดิมให้อัตโนมัติ คุณแก้เฉพาะลิงก์หรือ Action ได้ จากนั้นบันทึก Validate และ Publish");
  }

  function versionCard(item, legacy = false) {
    const status = legacy
      ? item.is_default
        ? "DEFAULT LEGACY"
        : "LEGACY"
      : item.status;
    const actions = legacy
      ? ""
      : `<div class="version-actions">${["DRAFT", "FAILED"].includes(item.status) ? `<button class="button ghost menu-action" data-action="validate" data-id="${item.id}">Validate</button>` : ""}${["VALIDATED", "DRAFT"].includes(item.status) ? `<button class="button primary menu-action" data-action="publish" data-id="${item.id}">Publish</button>` : ""}${item.line_rich_menu_id && item.status !== "PUBLISHED" ? `<button class="button warning menu-action" data-action="rollback" data-id="${item.id}">Rollback</button>` : ""}</div>`;
    return `<article class="version-card">${item.image_url ? `<img src="${escapeHtml(item.image_url)}" loading="lazy" alt="${escapeHtml(item.name)}">` : ""}<div class="version-card-copy"><span class="badge ${status.includes("FAILED") ? "failed" : ""}">${escapeHtml(status)}</span><h4>${escapeHtml(item.name || `Rich Menu ${item.richMenuId?.slice(-8) || ""}`)}</h4><p>${legacy ? `LINE ID ${escapeHtml(item.richMenuId || "")}` : `Version ${item.version_no} · Revision ${item.revision}`}</p><p>${legacy ? (item.is_default ? "กำลังเป็น Default ปัจจุบัน" : "ค้นพบจาก LINE API") : `เผยแพร่ ${formatDate(item.published_at)}`}</p>${legacy && item.aliases?.length ? `<p>Alias: ${item.aliases.map(escapeHtml).join(", ")}</p>` : ""}${actions}</div></article>`;
  }

  function menuSetCard(item) {
    const status = String(item.status || "DRAFT");
    const pages = Array.isArray(item.pages) ? item.pages : [];
    const actions = `<div class="version-actions">${["DRAFT", "FAILED"].includes(status) ? `<button class="button ghost menu-set-action" data-action="validate" data-id="${item.id}">Validate ทั้งชุด</button>` : ""}${status === "VALIDATED" ? `<button class="button primary menu-set-action" data-action="publish" data-id="${item.id}">Publish ทั้งชุด</button>` : ""}${status === "ARCHIVED" && pages.every((page) => page.line_rich_menu_id) ? `<button class="button warning menu-set-action" data-action="rollback" data-id="${item.id}">Rollback ทั้งชุด</button>` : ""}</div>`;
    return `<article class="version-card"><div class="version-card-copy"><span class="badge ${status === "FAILED" ? "failed" : ""}">${escapeHtml(status)}</span><h4>${escapeHtml(item.name)}</h4><p>Set version ${Number(item.version_no || 0)} · ${pages.length} หน้า · เริ่มที่ ${escapeHtml(item.default_page_key)}</p>${pages.map((page) => `<p><strong>${escapeHtml(page.page_key)}</strong> · Alias ${escapeHtml(page.alias_id)}${page.line_rich_menu_id ? " · พร้อมใน LINE" : ""}</p>`).join("")}<p>เผยแพร่ ${formatDate(item.published_at)}</p>${actions}</div></article>`;
  }

  async function loadRichMenu(force = false) {
    if (!force && state.loaded.has("richmenu")) return;
    el("managedMenus").textContent = "กำลังโหลด…";
    el("legacyMenus").textContent = "กำลังตรวจเมนูเดิมจาก LINE…";
    const payload = await api("rich-menu", {
      timeout: Number(config.richMenuTimeoutMs) || 30000,
    });
    state.loaded.add("richmenu");
    const sets = Array.isArray(payload.managed_sets)
      ? payload.managed_sets
      : [];
    const legacyManaged = Array.isArray(payload.managed) ? payload.managed : [];
    el("managedMenus").innerHTML =
      sets.length || legacyManaged.length
        ? sets.map(menuSetCard).join("") +
          legacyManaged.map((item) => versionCard(item)).join("")
        : '<div class="empty">ยังไม่มีเวอร์ชันที่ Control Center จัดการ</div>';
    el("legacyMenus").innerHTML = payload.legacy?.length
      ? payload.legacy.map((item) => versionCard(item, true)).join("")
      : '<div class="empty">ไม่พบ Legacy ที่ยังไม่ถูกนำเข้า</div>';
    el("importLegacyButton").disabled = !payload.legacy?.length;
    await loadProductionMenus(payload.production);
  }

  async function loadHealth(force = false) {
    if (!force && state.loaded.has("health")) return;
    const payload = await api("health");
    state.loaded.add("health");
    const health = payload.health || {};
    el("healthCards").innerHTML = [
      metric(
        "สถานะรวม",
        health.healthy === false ? "ต้องตรวจสอบ" : "ปกติ",
        "ตรวจจาก Backend ล่าสุด",
        health.healthy === false ? "danger" : "",
      ),
      metric(
        "Webhook ค้าง",
        Number(health.webhooks?.stale_processing || 0).toLocaleString("th-TH"),
        `ล้มเหลว 24 ชม. ${Number(health.webhooks?.failed_24h || 0)}`,
        Number(health.webhooks?.failed_24h || 0) ? "danger" : "",
      ),
      metric(
        "Reminder ถึงกำหนด",
        Number(health.reminders?.due_now || 0).toLocaleString("th-TH"),
        `ส่งแล้ว 24 ชม. ${Number(health.reminders?.sent_24h || 0)}`,
      ),
      metric(
        "Storage Cleanup",
        payload.cleanup_dry_run ? "DRY RUN" : "LIVE",
        payload.cleanup_function || "ไม่พบชื่อ Function",
        payload.cleanup_dry_run ? "" : "danger",
      ),
    ].join("");
    const serviceCard = (name, ok, values) =>
      `<article class="health-card"><header><h3>${escapeHtml(name)}</h3><span class="badge ${ok ? "" : "failed"}">${ok ? "ปกติ" : "ตรวจสอบ"}</span></header><dl>${Object.entries(
        values,
      )
        .map(
          ([label, value]) =>
            `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`,
        )
        .join("")}</dl></article>`;
    el("healthServices").innerHTML = [
      serviceCard(
        "Webhook",
        !Number(health.webhooks?.failed_24h || 0) &&
          !Number(health.webhooks?.stale_processing || 0),
        {
          "สำเร็จ 24 ชม.": Number(
            health.webhooks?.completed_24h || 0,
          ).toLocaleString("th-TH"),
          "ล้มเหลว 24 ชม.": Number(
            health.webhooks?.failed_24h || 0,
          ).toLocaleString("th-TH"),
          ค้างประมวลผล: Number(
            health.webhooks?.stale_processing || 0,
          ).toLocaleString("th-TH"),
        },
      ),
      serviceCard("Reminder", !Number(health.reminders?.failed_24h || 0), {
        ถึงกำหนดตอนนี้: Number(health.reminders?.due_now || 0).toLocaleString(
          "th-TH",
        ),
        "ส่งแล้ว 24 ชม.": Number(
          health.reminders?.sent_24h || 0,
        ).toLocaleString("th-TH"),
        "ล้มเหลว 24 ชม.": Number(
          health.reminders?.failed_24h || 0,
        ).toLocaleString("th-TH"),
      }),
      serviceCard(
        "Scheduler",
        health.scheduler?.active !== false &&
          health.scheduler?.cadence_ok !== false,
        {
          เปิดใช้งาน: health.scheduler?.active === false ? "ไม่" : "ใช่",
          รอบเวลาถูกต้อง:
            health.scheduler?.cadence_ok === false ? "ไม่" : "ใช่",
          ตารางที่คาดหวัง: health.scheduler?.expected_schedule || "—",
        },
      ),
      serviceCard("Storage Cleanup", Boolean(payload.cleanup_dry_run), {
        Function: payload.cleanup_function || "—",
        โหมด: payload.cleanup_dry_run ? "DRY RUN (ไม่ลบไฟล์)" : "LIVE",
        สร้างข้อมูลเมื่อ: formatDate(health.generated_at),
      }),
    ].join("");
    el("healthDetails").textContent = JSON.stringify(
      {
        ...health,
        storage_cleanup: {
          function: payload.cleanup_function,
          dry_run: payload.cleanup_dry_run,
        },
      },
      null,
      2,
    );
  }

  async function loadAudit(force = false) {
    if (!force && state.loaded.has("audit")) return;
    const payload = await api("audit");
    state.loaded.add("audit");
    el("auditRows").innerHTML = payload.items?.length
      ? payload.items
          .map(
            (item) =>
              `<tr><td data-label="วันเวลา">${formatDate(item.created_at)}</td><td data-label="ผู้ดำเนินการ">${escapeHtml(item.actor_uid)}</td><td data-label="Action"><span class="badge">${escapeHtml(item.action)}</span></td><td data-label="รายการ">${escapeHtml(item.entity_type)}<br><small>${escapeHtml(item.entity_key)}</small></td><td data-label="รายละเอียด"><code>${escapeHtml(JSON.stringify(item.details || {})).slice(0, 300)}</code></td></tr>`,
          )
          .join("")
      : '<tr><td colspan="5" class="empty">ยังไม่มี Audit Log</td></tr>';
  }

  // Queue contents live only in this authenticated tab. Use the same LIFF
  // token, origin rules and request IDs as the rest of Control Center.
  function createQualityView() {
    const limit = 20;
    const dialog = el("qualityDialog");
    const fields = [el("qualityTopic"), el("qualityContent"), el("qualitySource")];
    const labels = { open: "รอดำเนินการ", draft: "ฉบับร่าง", approved: "อนุมัติแล้ว", dismissed: "ปิดแล้ว" };
    const reasons = { miss: "หาคำตอบไม่ได้", conflict: "ข้อมูลขัดกัน", negative: "ผู้ใช้แจ้งว่าไม่ช่วย" };
    const lineId = /U[0-9a-f]{32}/ig;
    const mask = (text) => String(text ?? "").replace(lineId, "[ปกปิด]");
    const number = (n) => Number(n || 0).toLocaleString("th-TH");
    const usd = (amount) => {
      const value = Number(amount);
      if (amount == null || !Number.isFinite(value) || value < 0) return "—";
      if (value > 0 && value < 0.000001) return "< 0.000001";
      return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
    };
    const cost = (row) => {
      const missing = Number(row.unpriced_calls);
      if (missing > 0 && !Number(row.estimated_usd)) return "—";
      return usd(row.estimated_usd);
    };
    const draft = (row) => [row.draft_topic, row.draft_content, row.source_ref].map(mask);
    const editable = (row) => row.status === "open" || row.status === "draft";
    let offset = 0, ticket = null, stage = "", writing = false;
    let rows = [], canPublish = false, sequence = 0;

    const tabs = [...el("qualityReport").querySelectorAll("[data-quality-tab]")];
    function showTab(name, focus = true) {
      const next = tabs.find(t => t.dataset.qualityTab === name && !t.hidden);
      if (!next) return;
      el("qualityDays").parentElement.hidden = name !== "Overview";
      el("qualitySubtitle").textContent = {
        Overview: "ดูผลการตอบและเลือกเรื่องที่ควรปรับปรุง",
        Queue: "ตรวจคำตอบ บันทึกร่าง และดูผลหลังอนุมัติ",
        Library: "ค้นคู่มือ ดูประวัติ และตรวจเนื้อหาที่อาจซ้ำกัน",
        Lookup: "ลองถามแบบพนักงานและดูว่าจอห์นนี่ค้นเจอเล่มที่ต้องการไหม",
        Costs: "เปรียบเทียบค่าใช้จ่ายและเวลาตอบของ AI",
      }[name];
      for (const tab of tabs) {
        const current = tab === next;
        tab.setAttribute("aria-selected", String(current));
        tab.tabIndex = current ? 0 : -1;
        el(tab.getAttribute("aria-controls")).hidden = !current;
      }
      if (focus) {
        const report = el("qualityReport");
        if (report.getBoundingClientRect().top < 96) report.scrollIntoView({block:"start"});
        next.focus({ preventScroll: true });
      }
    }
    for (const tab of tabs) {
      tab.onclick = () => showTab(tab.dataset.qualityTab);
      tab.onkeydown = event => {
        const available = tabs.filter(item => !item.hidden);
        const pos = available.indexOf(tab);
        let index;
        switch (event.key) {
          case "ArrowLeft": index = (pos + available.length - 1) % available.length; break;
          case "ArrowRight": index = (pos + 1) % available.length; break;
          case "Home": index = 0; break;
          case "End": index = available.length - 1; break;
          default: return;
        }
        event.preventDefault();
        showTab(available[index].dataset.qualityTab);
      };
    }
    el("qualityGoQueue").onclick = () => showTab("Queue");

    // Use counts from the same response, including older reports without a summary.
    function breakdown(m) {
      const parts = [
        ["ตอบได้", m.answered, "answered"], ["ถามเพิ่ม", m.clarify, "clarify"],
        ["ไม่พบข้อมูล", m.miss, "miss"], ["ข้อมูลไม่ตรงกัน", m.conflict, "conflict"],
        ["ระบบไม่พร้อม", m.unavailable, "unavailable"],
      ];
      const bar = el("qualityBar"), legend = el("qualityLegend");
      bar.replaceChildren();
      legend.replaceChildren();
      for (const [label, value, cls] of parts) {
        const amount = Number(value) || 0;
        const stripe = part("span", null, cls);
        stripe.style.flexGrow = String(Math.max(0, amount));
        bar.append(stripe);
        const item = part("li", label, cls);
        item.append(part("strong", number(amount)));
        legend.append(item);
      }
    }
    function highlights(count) {
      const pending = el("qualityStatus").value === "open";
      const badge = el("qualityQueueCount");
      badge.textContent = number(count);
      badge.hidden = !pending || !count;
      el("qualityInboxTitle").textContent = pending && !offset ? "งานที่รอตรวจ" : "งานจากหน้าที่เลือก";
      const box = el("qualityHighlights");
      box.replaceChildren();
      for (const row of rows.slice(0, 3)) {
        const button = part("button", null, "jq-highlight");
        button.type = "button";
        button.onclick = () => open(row);
        const text = part("span");
        text.append(part("strong", row.topic), part("small", row.intent));
        const urgent = recommendation(row)?.priority === "high";
        const status = row.status === "open" ? reviewGuide(row).label : labels[row.status];
        button.append(text, part("span", status || "รอตรวจ", urgent ? "badge danger" : "badge"), part("span", "›"));
        box.append(button);
      }
      if (!rows.length) box.append(part("p", pending ? "ไม่มีงานค้างในตอนนี้" : "ยังไม่มีงานในสถานะนี้", "empty"));
    }

    const priorities = { high: "สำคัญมาก", medium: "สำคัญ", normal: "ตามคิวปกติ" };
    const safeNote = (s) => typeof s === "string" && s.trim().length > 0 && s.length <= 500;
    function recommendation(row) {
      const tip = row.recommendation;
      return editable(row) && tip && typeof tip.priority === "string" && Object.hasOwn(priorities, tip.priority) &&
        [tip.why, tip.action, tip.check].every(safeNote) ? tip : null;
    }
    const caseGuides = {
      resolved: ["น่าจะมีคำตอบแล้ว", "ลองค้นหาอีกครั้ง ถ้าคู่มือตอบครบแล้ว ปิดงานได้โดยไม่ต้องแก้คู่มือ"],
      keywords: ["คำค้นอาจไม่ตรง", "ลองค้นด้วยคำที่พนักงานใช้ ถ้าเนื้อหาครบอยู่แล้ว ให้ตรวจคำค้นของเล่มที่เกี่ยวข้อง"],
      incomplete: ["คำตอบอาจไม่ครบ", "เทียบคำตอบกับคู่มือ เติมเฉพาะส่วนที่ขาดเมื่อยืนยันกับเจ้าของเรื่องแล้ว"],
      conflict: ["ข้อมูลอาจขัดกัน", "เทียบฉบับและวันที่มีผล ให้เจ้าของเรื่องยืนยันก่อนแก้คู่มือ"],
      missing: ["ยังไม่พบคำตอบ", "ลองค้นด้วยชื่ออื่น ถ้ายังไม่มีข้อมูล ให้ขอเอกสารยืนยันก่อนเพิ่มหัวข้อ"],
      unclear: ["ข้อมูลไม่พอ", "รอตัวอย่างที่ระบุเรื่องชัดเจนก่อนเลือกคู่มือ"],
      service: ["ระบบไม่พร้อม", "ลองค้นหาอีกครั้งเมื่อระบบพร้อม ยังไม่ต้องแก้คู่มือ"],
    };
    function reviewGuide(row) {
      if (row.intent === "แอดมินขอทบทวน") {
        return {label:"แอดมินเปิดเอง", action:"เลือกคู่มือเฉพาะเรื่องที่ตั้งใจแก้ หรือเขียนหัวข้อใหม่", manual:true};
      }
      if (typeof row.topic === "string" && row.topic.startsWith("เว็บ · ")) {
        return {label:"ตรวจข้อมูลจากเว็บ", action:"เทียบคำตอบกับแหล่งต้นทางและวันที่ อย่าเก็บข้อมูลที่เปลี่ยนบ่อยเป็นคำตอบตายตัว", web:true};
      }
      const sample = row.review_case;
      const valid = typeof sample?.diagnosis === "string" && Object.hasOwn(caseGuides, sample.diagnosis);
      const partial = typeof row.intent === "string" && row.intent.startsWith("ตรวจข้อมูลที่ยังตอบไม่ครบ");
      const key = row.intent === "ตรวจระบบระหว่างตอบ" && row.reason === "miss" ? "service"
        : valid ? sample.diagnosis : row.reason === "conflict" ? "conflict" : partial ? "incomplete" : "unclear";
      const [label, next] = caseGuides[key];
      let action = valid ? recommendation(row)?.action || next : next;
      if (key === "unclear") {
        if (row.source_id && row.revision && row.reason === "negative") action = "เทียบคู่มือฉบับที่ใช้อ้างอิงกับฉบับปัจจุบันก่อนแก้คำตอบ";
        else if (row.topic === "คะแนนและสิทธิ์") action = "รอให้ทราบว่าถามถึง Royal Point, Safety Spot หรือคะแนนจากการรายงานจุดเสี่ยงก่อนเลือกคู่มือ";
        else if (row.topic === "การเข้าใช้งาน") action = "รอชื่อระบบและขั้นตอนที่ติดก่อนเลือกคู่มือ ไม่ต้องขอรหัสผ่าน";
        else if (row.topic === "เรื่องอื่นที่ยังจัดหมวดไม่ได้") action = "รอตัวอย่างที่บอกหัวข้อและสิ่งที่ต้องการทราบ ยังไม่ต้องเลือกคู่มือ";
      }
      return {label, action: mask(action), key, sample: valid ? sample : null};
    }
    function unlinkedIssue(row) {
      return row.status === "open" && row.reason === "miss" &&
        row.intent === "ข้อมูลทั่วไปและข้อกำหนด" &&
        ["คะแนนและสิทธิ์", "การเข้าใช้งาน", "เรื่องอื่นที่ยังจัดหมวดไม่ได้"].includes(row.topic) &&
        !row.review_case && !row.editor_target && !row.source_id && !row.revision &&
        !row.draft_topic && !row.draft_content && !row.source_ref;
    }
    function caseSources(sample) {
      return canPublish && Array.isArray(sample?.sources) ? sample.sources.filter(s =>
        Number.isSafeInteger(s?.id) && s.id > 0 && Number.isSafeInteger(s.revision) && s.revision > 0
      ) : [];
    }
    function renderCase(row) {
      const guide = reviewGuide(row);
      const box = el("qualityCaseBody");
      box.replaceChildren();
      el("qualityCase").toggleAttribute("data-caution", editable(row) && ["unclear","conflict","service"].includes(guide.key));
      if (!editable(row) && !guide.sample) return;
      box.append(part("strong", (editable(row) ? "" : "ตอนเปิดงาน · ") + guide.label));
      if (editable(row)) {
        if (!guide.sample && !guide.manual && !guide.web) box.append(part("p", "งานนี้ไม่มีตัวอย่างคำถามเดิมให้ตรวจ"));
        box.append(part("p", guide.action));
        if (unlinkedIssue(row)) box.append(part("p", "ถ้าตามเรื่องต่อไม่ได้ ให้ปิดงานนี้ได้เลย เมื่อพบปัญหาอีกครั้งจะเปิดงานใหม่ให้ตรวจ", "jq-retire"));
      }
      if (!guide.sample) return;
      const {question, context, answer, detail} = guide.sample;
      if (safeNote(detail)) box.append(part("p", detail));
      if (!canPublish) return;
      const list = part("dl");
      const add = (title, value) => {
        if (typeof value === "string" && value.trim()) list.append(part("dt", title), part("dd", value.trim()));
      };
      add("ส่วนของคำถามที่เปิดดูได้", question);
      add("ลักษณะคำถาม", context);
      add("ส่วนของคำตอบที่เปิดดูได้", answer);
      add("คู่มือที่เกี่ยวข้องในครั้งนั้น", caseSources(guide.sample).map(s => "#" + s.id + " ฉบับ " + s.revision).join(" · "));
      if (list.childElementCount) {
        const details = part("details");
        details.append(part("summary", "ดูบางส่วนของการสนทนา"), list);
        box.append(details);
      }
    }
    function percent(n) {
      return Number.isFinite(n) && n >= 0 && n <= 100 ? number(n) + "%" : "—";
    }
    function renderLearning(summary) {
      const panel = el("qualityLearning");
      panel.hidden = !summary;
      if (!summary) {
        el("qualityLearningTitle").textContent = "ผลการตอบคำถาม";
        return;
      }
      el("qualityLearningTitle").textContent = summary.days === 1 ? "ภาพรวมการตอบใน 24 ชั่วโมง" :
        `ภาพรวมการตอบย้อนหลัง ${number(summary.days)} วัน`;
      el("qualityRates").textContent = `ตอบได้ ${percent(summary.answered_pct)} ของคำถาม · มีคนให้คะแนน ${percent(summary.rated_pct)} ของคำตอบ`;
      const list = el("qualitySignals");
      list.replaceChildren();
      if (Array.isArray(summary.signals)) {
        for (const text of summary.signals.filter(safeNote).slice(0, 3)) {
          const li = document.createElement("li");
          li.textContent = mask(text);
          list.append(li);
        }
      }
      el("qualityTips").hidden = !list.childElementCount;
    }

    const analysis = el("qualityAnalysis");
    const analysisDays = el("qualityAnalysisDays");
    const analyze = el("qualityAnalyze");
    const analysisStatus = el("qualityAnalysisStatus");
    const findings = el("qualityFindings");
    const analysisNote = el("qualityAnalysisNote");
    let generation = 0;

    function resetAnalysis() {
      generation++;
      analysisStatus.className = "";
      analysisStatus.textContent = "";
      findings.replaceChildren();
      analysisNote.textContent = "";
    }
    function analysisAccess(allowed) {
      clearTools(allowed);
      el("qualityTabLibrary").hidden = el("qualityTabLookup").hidden = !allowed;
      if (tabs.some(t => t.hidden && t.tabIndex === 0)) showTab("Overview", false);
      analysis.hidden = !allowed;
      if (!allowed) resetAnalysis();
    }
    function renderAnalysis(data, days) {
      const count = (n) => Number.isSafeInteger(n) && n >= 0;
      const validFinding = (row) => row && [row.title, row.evidence, row.suggestion].every(safeNote);
      if (data?.ok !== true || data.days !== days || !count(data.total) ||
          !count(data.unpriced_calls) || !safeNote(data.note) ||
          !(data.estimated_usd === null || Number.isFinite(data.estimated_usd) && data.estimated_usd >= 0) ||
          !Array.isArray(data.findings) || data.findings.length > 3 ||
          !data.findings.every(validFinding) || !data.total && data.findings.length) {
        throw Error("invalid analysis");
      }
      const fragment = document.createDocumentFragment();
      for (const item of data.findings) {
        const row = document.createElement("li");
        const title = document.createElement("h4");
        title.textContent = mask(item.title);
        row.append(title);
        for (const [label, value] of [["ข้อมูลที่พบ", item.evidence], ["ข้อเสนอแนะ", item.suggestion]]) {
          const line = document.createElement("p");
          const key = document.createElement("strong");
          key.textContent = label + " ";
          line.append(key, mask(value));
          row.append(line);
        }
        fragment.append(row);
      }
      const summary = ["ย้อนหลัง " + number(days) + " วัน"];
      if (data.total) {
        summary.push(number(data.total) + " คำถาม");
        summary.push(cost(data) === "—" ? "ยังประเมินค่าใช้จ่ายไม่ได้" : "ค่าใช้จ่ายโดยประมาณ " + cost(data) + " USD");
        if (data.unpriced_calls) summary.push("ยังไม่รวม " + number(data.unpriced_calls) + " ครั้งที่ไม่มีราคา");
        if (!data.findings.length) summary.push("ยังไม่มีข้อเสนอแนะ");
      } else {
        summary.push("ยังไม่มีคำถามให้วิเคราะห์");
      }
      findings.replaceChildren(fragment);
      analysisNote.textContent = mask(data.note);
      analysisStatus.textContent = summary.join(" · ");
    }
    analysisDays.onchange = resetAnalysis;
    analyze.onclick = async () => {
      const days = Number(analysisDays.value);
      if (!canPublish || analysis.hidden || analyze.disabled || ![3, 7].includes(days)) return;
      resetAnalysis();
      const current = generation;
      analyze.disabled = analysisDays.disabled = true;
      findings.setAttribute("aria-busy", "true");
      analysisStatus.textContent = "กำลังวิเคราะห์สถิติย้อนหลัง " + days + " วัน…";
      try {
        // This endpoint accepts a bare UUID. Never send review rows or draft content.
        const data = await api("action", {
          method: "POST", timeout: 30000,
          body: { action: "QUALITY_ANALYZE", days, request_id: crypto.randomUUID() },
        });
        if (current === generation) renderAnalysis(data, days);
      } catch (error) {
        if (current !== generation) return;
        analysisStatus.className = "notice error";
        analysisStatus.textContent = ({
          403: "เฉพาะผู้ดูแลหลักที่ใช้คำสั่งนี้ได้ กรุณารีเฟรชเพื่อตรวจสิทธิ์",
          409: "ระบบรับคำขอนี้ไปแล้ว กรุณาตรวจสอบก่อนสั่งวิเคราะห์อีกครั้ง",
          429: "กรุณารออย่างน้อยหนึ่งนาทีก่อนวิเคราะห์อีกครั้ง",
        })[error?.status] || "ยังแสดงผลวิเคราะห์ไม่ได้ กรุณาลองอีกครั้งภายหลัง";
      } finally {
        analyze.disabled = analysisDays.disabled = false;
        findings.removeAttribute("aria-busy");
      }
    };

    // Ranking applies to this page only. Bind actions to the same ordered
    // array as the displayed rows, keeping the original ID and version.
    function rankPage(ids) {
      const pending = rows.filter(editable);
      if (!pending.length || !Array.isArray(ids) || ids.length !== pending.length ||
          new Set(ids).size !== ids.length || pending.some((row) => !ids.includes(row.id) || !recommendation(row))) return false;
      const rank = new Map(ids.map((id, i) => [id, i]));
      rows = [...rows].sort((a, b) => (rank.get(a.id) ?? ids.length) - (rank.get(b.id) ?? ids.length));
      return true;
    }

    function renderMetrics({ metrics: m, models }, summary) {
      const votes = Number(m.helpful) + Number(m.unhelpful);
      const positive = votes ? percent(summary ? summary.helpful_pct : Math.round(100 * Number(m.helpful) / votes)) : "—";
      const missing = Number(m.unpriced_calls);
      breakdown(m);
      el("qualityCostPeriod").textContent = "· " + el("qualityDays").selectedOptions[0].textContent;
      el("qualityCards").innerHTML = [
        metric("คำถามที่บันทึกไว้", number(m.total), `ตอบได้ ${number(m.answered)} · ถามเพิ่ม ${number(m.clarify)}`),
        metric("คำถามที่ข้อมูลไม่พอ", number(Number(m.miss) + Number(m.conflict)),
          `ไม่พบ ${number(m.miss)} · ข้อมูลไม่ตรงกัน ${number(m.conflict)}`,
          Number(m.conflict) ? "warn" : ""),
        metric("สัดส่วนที่โหวตว่าช่วยได้", positive,
          votes ? `ช่วยได้ ${number(m.helpful)} · ไม่ช่วย ${number(m.unhelpful)}` : "ยังไม่มีการประเมิน"),
        metric("ค่าใช้จ่ายโดยประมาณ (USD)", cost(m),
          missing ? `ยังไม่รวม ${number(missing)} ครั้งที่ขาดราคา` : "คิดจากรายการที่บันทึกไว้"),
      ].join("");
      el("qualityModels").innerHTML = models.map((row) => `
        <tr>
          <td data-label="รุ่น AI">${escapeHtml(mask(row.model))}</td>
          <td data-label="เรียกใช้">${number(row.calls)}</td>
          <td data-label="คำถาม">${number(row.input)}</td>
          <td data-label="คำตอบ">${number(row.output)}</td>
          <td data-label="วิเคราะห์">${number(row.thinking)}</td>
          <td data-label="เครื่องมือ">${number(row.tools)}</td>
          <td data-label="โทเคนรวม">${number(row.total)}</td>
          <td data-label="ค้นเว็บ">${number(row.searches)}</td>
          <td data-label="ประมาณการ USD">${escapeHtml(cost(row))}
            ${Number(row.unpriced_calls) ? `<br>ขาดราคา ${number(row.unpriced_calls)} ครั้ง` : ""}
          </td>
        </tr>`).join("") || '<tr><td colspan="9">ยังไม่มีการเรียกใช้ที่บันทึกไว้</td></tr>';
    }

    // New actions use the authenticated control-center client. No local storage,
    // model keys, raw HTML, or silent AI calls when the report is opened.
    const tool = (name, args) => api("action", {
      method: "POST", timeout: 30000,
      body: { action: name, request_id: crypto.randomUUID(), ...args },
    });
    function part(tag, text, cls) {
      const node = document.createElement(tag);
      if (text != null) node.textContent = mask(text);
      if (cls) node.className = cls;
      return node;
    }
    function command(label, run, cls = "ghost") {
      const button = part("button", label, "button " + cls);
      button.type = "button";
      button.onclick = run;
      return button;
    }
    // These reports already contain all manuals. Page only the visible results,
    // so filtering and exports continue to use the complete report.
    function manualPages(list, entries, render, notices = []) {
      const size = 6, pages = Math.ceil(entries.length / size);
      const nav = part("nav", null, "jq-pages");
      nav.setAttribute("aria-label", "เลือกหน้าผลการค้นคู่มือ");
      const previous = command("ก่อนหน้า", () => go(page - 1, previous));
      const next = command("ถัดไป", () => go(page + 1, next));
      const position = part("span");
      position.setAttribute("aria-live","polite");
      nav.append(previous, position, next);
      let page = 0;
      function go(index, trigger) {
        if (trigger && (index < 0 || index >= pages)) return;
        page = index;
        const first = index * size;
        const fragment = document.createDocumentFragment();
        if (pages > 1) {
          position.textContent = "หน้า " + (page + 1) + " / " + pages;
          previous.disabled = page === 0;
          next.disabled = page + 1 >= pages;
          fragment.append(nav);
        }
        for (const entry of entries.slice(first, first + size)) fragment.append(render(entry));
        list.replaceChildren(...notices, fragment);
        if (trigger) {
          const focus = trigger.disabled ? (next.disabled ? previous : next) : trigger;
          focus.focus({preventScroll:true});
          nav.scrollIntoView({block:"start"});
        }
      }
      go(0, false);
    }
    function toolProblem(err) {
      if (/^[ก-๙]/.test(err?.message || "")) return mask(err.message).slice(0, 280);
      if (err?.status === 429) return "คำขอถี่เกินไป โปรดรอสักครู่แล้วลองใหม่";
      return "ยังยืนยันผลไม่ได้ กรุณารีเฟรชข้อมูลก่อนทำรายการซ้ำ";
    }
    function statusLine(node, text, problem = false) {
      node.className = problem ? "jq-bad" : "quality-caption";
      node.textContent = text;
    }
    function notes(parent, values, warning = false) {
      if (!Array.isArray(values)) return;
      for (const text of values.filter(safeNote).slice(0, 12)) parent.append(part("p", text, warning ? "jq-bad" : "jq-info"));
    }
    function sourceCard(item, title) {
      const panel = part("div", null, "jq-card");
      panel.append(part("strong", title), part("p", item.topic), part("div", item.content, "jq-copy"),
        part("small", item.source_ref || "ยังไม่มีที่มา"));
      return panel;
    }
    function comparison(before, after) {
      const grid = part("div", null, "jq-grid");
      grid.append(sourceCard(before, "ฉบับที่ใช้อยู่ · " + before.revision), sourceCard(after, "เนื้อหาที่เสนอ"));
      return grid;
    }
    function reviewOnly(doc) {
      return doc.review_only === true && doc.excerpt_only === true && doc.editable === false &&
        doc.eligible === false && ["approved","legacy"].includes(doc.review_status);
    }
    function sourceLine(doc) {
      const card = part("details", null, "jq-doc");
      const labels = { approved: "อนุมัติแล้ว", legacy: "ข้อมูลเดิม", pending: "รอตรวจ", blocked: "ระงับ" };
      card.append(part("summary", doc.topic + " · ฉบับ " + doc.revision),
        part("p", [labels[doc.review_status] || "ตรวจสอบสถานะ", doc.source_ref,
          doc.valid_from && "เริ่ม " + doc.valid_from, doc.valid_until && "สิ้นสุด " + doc.valid_until].filter(Boolean).join(" · "), "quality-caption"),
        part("div", doc.content, "jq-copy"));
      if (doc.review_status==="legacy") card.append(part("p","ข้อมูลเดิมยังไม่อนุมัติ โปรดตรวจสอบต้นฉบับและระบุที่มาก่อนเผยแพร่","jq-bad"));
      if (doc.truncated) card.append(part("p", "แสดงเนื้อหาบางส่วนเท่านั้น", "quality-caption"));
      if (reviewOnly(doc)) card.append(part("p","อ่านเทียบเฉพาะส่วนที่เปิดดูได้ · เลือกเป็นหลักฐานหรือแก้ไขจากหน้านี้ไม่ได้","quality-caption"));
      else if (doc.excerpt_only && doc.eligible) card.append(part("p","ตัดคำสั่งท้ายคู่มือออกแล้ว ใช้เนื้อหาเป็นหลักฐานได้โดยไม่แก้ทับเล่มเดิม","quality-caption"));
      return card;
    }
    let libraryBusy = false, aiBusy = false, perfBusy = false, toolEpoch = 0;
    let targetDoc = null, targetStale = false, selection = new Map(), aiPreview = null;
    let sourceHint = "";
    const lib = el("qualityLibraryResults"), libStatus = el("qualityLibraryStatus");
    const searchField = el("qualityLibraryQuery"), queryField = el("qualityQuery");
    const assistant = el("qualityAssistant"), evidence = el("qualityDocs");
    const guideBox = el("qualityGuide"), examples = el("qualitySuggestions");
    const aiResult = el("qualityAIResult"), aiStatus = el("qualityAIStatus");
    const difference = el("qualityDiff");
    const perf = el("qualityPerfResults"), perfStatus = el("qualityPerfStatus");
    function clearTools(allowed) {
      toolEpoch++;
      // Preserve unsaved search terms across a report refresh, never across loss of access.
      if (!allowed || !audit.dirty) audit.reset(allowed);
      lookup.reset(allowed);
      el("qualityLibrary").hidden = el("qualityPerformance").hidden = !allowed;
      lib.replaceChildren();
      perf.replaceChildren();
      libStatus.textContent = perfStatus.textContent = "";
      if (!allowed) searchField.value = "";
    }
    // One snapshot per audit. Neither opening the tab nor reading a report
    // calls Gemini. A write always carries the original alias list and revision.
    function createLibraryAudit() {
      // Translate only the report's fixed notices, never the underlying manual.
      const auditMessages = new Map([
        ["ดัชนีความหมายยังไม่พร้อม", "ยังค้นจากความหมายไม่ได้ ลองใช้ชื่อคู่มือหรือคำค้นตรงตัว"],
        ["ดัชนีพบเนื้อหาใกล้เคียงกัน ควรเทียบขอบเขตและกลุ่มผู้ใช้งาน", "เนื้อหาคล้ายกัน ลองเทียบว่าใช้กับใครและใช้ในกรณีไหน"],
        ["ยังไม่ได้ระบุที่มาในช่องอ้างอิง", "ยังไม่ได้ระบุที่มาของข้อมูล"],
      ]);
      const panel = el("qualityAudit"), status = el("qualityAuditStatus");
      const overview = el("qualityAuditOverview"), detail = el("qualityAuditDetail");
      const list = el("qualityAuditList"), metrics = el("qualityAuditMetrics");
      const filter = el("qualityAuditFilter"), query = el("qualityAuditQuery");
      const run = el("qualityAuditRun"), download = el("qualityAuditExport");
      const kinds = {duplicate:"อาจซ้ำ", conflict:"อาจขัดกัน", related:"เกี่ยวข้องกัน"};
      const states = {approved:"อนุมัติแล้ว", legacy:"ข้อมูลเดิม", pending:"รอตรวจ", blocked:"ระงับ"};
      const key = text => String(text).normalize("NFC").replace(/\s+/g,"").toLowerCase();
      const valid = text => text.length >= 2 && text.length <= 100 && mask(text) === text &&
        !/[\u0000-\u001f@<>#?]|https?:\/\/|www\.|[0-9๐-๙]{7}|รหัสผ่าน|เบอร์โทร|ชื่อพนักงาน/i.test(text);
      let busy = false, dirty = false, report = null;
      function reset(allowed) {
        panel.hidden = !allowed;
        overview.hidden = detail.hidden = download.hidden = true;
        metrics.replaceChildren();
        list.replaceChildren();
        detail.replaceChildren();
        status.textContent = query.value = el("qualityAuditCount").textContent = "";
        filter.value = "all";
        report = null;
        dirty = false;
      }
      async function discard() {
        return !dirty || await qualityConfirm("ถ้าไปต่อ คำค้นที่แก้ไว้จะไม่ถูกบันทึก ต้องการทิ้งคำค้นเหล่านี้ไหม", "ทิ้งคำค้น");
      }
      async function request(name, args, progress, onSuccess, message = status, owner = panel) {
        if (!canPublish || busy || dialog.open || libraryBusy) return;
        const epoch = toolEpoch;
        busy = owner.inert = true;
        owner.setAttribute("aria-busy","true");
        statusLine(message, progress);
        try {
          const data = await tool(name, args);
          if (!canPublish || epoch !== toolEpoch) return;
          if (!data.ok) throw Error();
          statusLine(message, "");
          onSuccess(data);
        } catch (err) {
          if (!canPublish || epoch !== toolEpoch) return;
          if (err?.status === 401 || err?.status === 403) {
            canPublish = false;
            analysisAccess(false);
            const info = el("qualityNotice");
            info.hidden = false;
            statusLine(info,"ไม่พบสิทธิ์ผู้ดูแลหลัก กรุณารีเฟรชเพื่อตรวจสิทธิ์ใหม่",true);
            return;
          }
          if (err?.status === 409 && owner !== panel) return lookup.stale();
          if (err?.status === 409 || (name === "QUALITY_LIBRARY_ALIASES" && ![400,422,429].includes(err?.status))) {
            // A timeout could mean a committed write. Never retry a stale snapshot.
            reset(true);
            statusLine(status, toolProblem(err) + " กรุณาตรวจคลังอีกครั้งก่อนแก้คำค้น", true);
          } else statusLine(message, toolProblem(err), true);
        } finally {
          busy = owner.inert = false;
          owner.removeAttribute("aria-busy");
        }
      }
      function links(doc) {
        return report.relations.filter(row => row.left === doc.id || row.right === doc.id);
      }
      function title(doc) {
        return "#" + doc.id + " " + doc.topic + " · ฉบับ " + doc.revision;
      }
      function renderList() {
        if (!report) return;
        const term = key(query.value), mode = filter.value;
        const matches = report.articles.filter(doc => {
          if (/^#\d+$/.test(term)) return "#" + doc.id === term;
          if (term && ![doc.id, doc.topic, ...doc.aliases].some(text => key(text).includes(term))) return false;
          if (mode === "issues") return doc.issues.length;
          if (mode === "missing") return doc.has_aliases === false;
          if (mode === "unreferenced") return doc.has_reference === false;
          if (mode === "readonly") return doc.eligible !== true;
          return mode === "all" || links(doc).some(row => row.kind === mode);
        });
        el("qualityAuditCount").textContent = matches.length
          ? "แสดง " + number(matches.length) + " จาก " + number(report.articles.length) + " ฉบับ"
          : report.articles.length ? "ไม่พบคู่มือ ลองเปลี่ยนคำค้นหรือเลือกดูทั้งหมด" : "ยังไม่มีคู่มือให้ตรวจ";
        manualPages(list, matches, doc => {
          const card = part("div",null,"jq-card");
          const heading = part("div",null,"jq-title");
          const button = command("ดูรายละเอียด", () => inspect(doc, button));
          button.setAttribute("aria-label",mask("ดูรายละเอียด " + title(doc)));
          heading.append(part("strong",title(doc)), button);
          card.append(heading, part("small", [states[doc.review_status] || "ตรวจสอบสถานะ",
            doc.has_aliases && !doc.aliases.length ? "ซ่อนคำค้นไว้" : number(doc.aliases.length) + " คำค้น",
            doc.issues.length ? "ควรตรวจ " + number(doc.issues.length) + " เรื่อง" : "ไม่พบข้อสังเกต",
            ...new Set(links(doc).map(row => kinds[row.kind])), doc.eligible !== true && "ดูได้อย่างเดียว"
          ].filter(Boolean).join(" · ")));
          return card;
        });
      }
      function showReport(data) {
        const s = data.summary;
        if (!s || !Array.isArray(data.articles) || !Array.isArray(data.relations)) throw Error();
        report = data;
        for (const [label,value] of [
          ["คู่มือทั้งหมด",s.total], ["พร้อมค้นตามความหมาย",s.indexed], ["อนุมัติแล้ว",s.approved],
          ["ข้อมูลเดิม",s.legacy], ["รอตรวจ",s.pending], ["ยังไม่มีคำค้น",s.no_aliases],
          ["ยังไม่ระบุที่มา",s.no_reference], ["เนื้อหายาว",s.long], ["คู่ที่ควรเปรียบเทียบ",s.relations],
        ]) {
          const stat = part("div",label,"jq-stat");
          stat.append(part("strong",number(value)));
          metrics.append(stat);
        }
        renderList();
        overview.hidden = download.hidden = false;
      }
      function inspect(doc, origin) {
        if (!report || busy || !canPublish) return;
        dirty = false;
        overview.hidden = true;
        detail.hidden = false;
        const heading = part("h4", title(doc));
        heading.tabIndex = -1;
        detail.replaceChildren(command("กลับไปรายการ", async () => {
          if (busy || !await discard()) return;
          dirty = false;
          detail.hidden = true;
          detail.replaceChildren();
          overview.hidden = false;
          origin.focus();
        }), heading, part("p", [states[doc.review_status], number(doc.chapters) + " ส่วน",
          number(doc.characters) + " ตัวอักษร"].join(" · "),"quality-caption"));
        heading.focus();
        for (const issue of doc.issues) detail.append(part("p",auditMessages.get(issue) ?? issue,"jq-bad"));
        for (const row of links(doc)) {
          const id = row.left === doc.id ? row.right : row.left;
          const other = report.articles.find(item => item.id === id);
          detail.append(part("p",kinds[row.kind] + " · " + (other ? title(other) : "#" + id) +
            " · " + (auditMessages.get(row.reason) ?? row.reason),"jq-info"));
        }
        if (doc.eligible !== true) {
          detail.append(part("p","คำค้นเดิม · " + (doc.aliases.join(" · ") || (doc.has_aliases ? "ปกปิดคำค้น" : "ยังไม่มี"))),
            part("p","ฉบับนี้ดูได้อย่างเดียว โปรดตรวจสถานะและเนื้อหากับเจ้าของเรื่องก่อน","jq-bad"));
          return;
        }
        const target = {target:doc.id, revision:doc.revision};
        const preview = part("div"), analysis = part("div"), notice = part("p");
        notice.setAttribute("role","status");
        const actions = part("div",null,"jq-tools");
        actions.append(command("ดูข้อความก่อนส่ง AI", () => {
          request("QUALITY_LIBRARY_PREVIEW", target, "กำลังเปิดคู่มือ…", result => {
            if (result.target !== doc.id || result.revision !== doc.revision || !Array.isArray(result.chapters)) throw Error("ไม่พบฉบับนี้ โปรดตรวจคลังใหม่");
            const card = part("details",null,"jq-doc");
            card.append(part("summary",title(doc)));
            if (result.partial) card.append(part("p","แสดงเฉพาะส่วนที่คัดกรองแล้ว กรุณาเทียบกับต้นฉบับก่อนตัดสินใจ","jq-bad"));
            for (const p of result.chapters) card.append(part("strong","ส่วนที่ " + p.chapter + (p.title ? " · " + p.title : "")),part("div",p.text,"jq-copy"));
            card.append(part("p","ยังไม่ได้ส่งให้ AI การส่งจะเกิดขึ้นเมื่อกดยืนยันการวิเคราะห์","quality-caption"));
            card.open = true;
            preview.replaceChildren(card);
          }, notice);
        }), command("ให้ AI วิเคราะห์ฉบับนี้", async () => {
          const warning = doc.review_status === "legacy" ? "ข้อมูลเดิมยังไม่อนุมัติ กรุณาตรวจต้นฉบับก่อนส่ง\n" : "";
          if (!await qualityConfirm(warning + title(doc) +
            "\nส่งเฉพาะข้อความสำหรับพนักงานที่ตรวจแล้วให้ Gemini วิเคราะห์ อาจมีค่าใช้จ่ายเล็กน้อย ขั้นตอนนี้ยังไม่แก้คำค้นหรือเผยแพร่เนื้อหา", "ส่งให้ AI วิเคราะห์")) return;
          request("QUALITY_LIBRARY_AI", {...target,confirm:"ANALYZE_KNOWLEDGE"}, "กำลังวิเคราะห์…", result => {
            if (result.target !== doc.id || result.revision !== doc.revision || !Array.isArray(result.aliases)) throw Error();
            analysis.replaceChildren(part("strong","ข้อเสนอจาก AI · ตรวจเทียบกับคู่มือก่อนเลือก"),part("p",result.summary,"jq-info"));
            if (result.partial) analysis.append(part("p","AI อ่านเพียงบางส่วนของคู่มือฉบับนี้","jq-bad"));
            notes(analysis,result.issues,true);
            for (const term of result.aliases) offer(term, suggestions);
            if (!suggestions.childElementCount) analysis.append(part("p","ไม่มีคำค้นใหม่จาก AI"));
          }, notice);
        }, "primary"));
        if (doc.review_status === "legacy") detail.append(part("p","ข้อมูลเดิมยังไม่อนุมัติ โปรดอ่านต้นฉบับก่อนใช้ AI","jq-bad"));
        detail.append(actions,notice,preview,analysis);

        const inputs = new Map(), original = part("div",null,"jq-aliases");
        const local = part("div",null,"jq-aliases"), suggestions = part("div",null,"jq-aliases");
        const manual = part("div",null,"jq-aliases"), tools = part("div",null,"jq-tools");
        const field = part("input"), note = part("p"), diff = part("div");
        note.setAttribute("role","status");
        diff.setAttribute("aria-live","polite");
        field.setAttribute("aria-label","เพิ่มคำค้นเอง");
        field.placeholder = "คำเรียกอื่นที่พนักงานใช้";
        field.maxLength = 100;
        field.autocomplete = "off";
        const save = command("บันทึกคำค้น", commit, "primary");
        function offer(text, container, checked = false) {
          if (typeof text !== "string" || mask(text) !== text || !key(text)) return false;
          if (inputs.has(key(text))) return false;
          const label = part("label"), box = part("input");
          box.type = "checkbox";
          box.checked = checked;
          box.onchange = update;
          inputs.set(key(text), {box,text});
          label.append(box,part("span",text));
          container.append(label);
          return true;
        }
        function update() {
          const aliases = Array.from(inputs.values()).filter(item => item.box.checked).map(item => item.text);
          const added = aliases.filter(term => !doc.aliases.includes(term));
          const removed = doc.aliases.filter(term => !aliases.includes(term));
          const invalid = aliases.length > 40 || aliases.some(t => !valid(t));
          dirty = !!(added.length || removed.length);
          save.disabled = !dirty || invalid;
          diff.replaceChildren(part("p","เมื่อบันทึกแล้วจะมี " + aliases.length + " คำ (สูงสุด 40 คำ)"),
            part("p","เพิ่ม · " + (added.join(" · ") || "ไม่มี"),"jq-info"),
            part("p","นำออก · " + (removed.join(" · ") || "ไม่มี"), removed.length ? "jq-bad" : "quality-caption"));
          if (invalid) diff.append(part("p","เลือกได้ไม่เกิน 40 คำ คำละ 2–100 ตัวอักษร งดลิงก์และข้อมูลส่วนตัว","jq-bad"));
          return aliases;
        }
        async function commit() {
          const aliases = update();
          if (busy || save.disabled || !canPublish || !detail.contains(save)) return;
          if (!await qualityConfirm(title(doc) + "\n" + diff.innerText +
            "\nยืนยันการเปลี่ยนคำค้นหรือไม่ คำค้นใหม่จะใช้ได้ทันที เนื้อหาและสถานะของคู่มือยังเหมือนเดิม", "บันทึกคำค้น")) return;
          if (busy || save.disabled || !canPublish || !detail.contains(save)) return;
          request("QUALITY_LIBRARY_ALIASES", {...target,before:doc.aliases,aliases,confirm:"UPDATE_ALIASES"},
            "กำลังบันทึกคำค้น…", result => {
              if (result.target !== doc.id || result.revision !== doc.revision + 1 || !Array.isArray(result.aliases)) throw Error();
              state.loaded.delete("audit");
              reset(true);
              lookup.reset(true);
              statusLine(status, "บันทึกคำค้น #" + doc.id + " แล้ว · ฉบับ " + result.revision + " · " + mask(result.aliases.join(" · ") || "ไม่มีคำค้น") + " · ตรวจคลังอีกครั้งเพื่อดูผลล่าสุด");
            }, note);
        }
        function add() {
          const term = field.value.trim().replace(/\s+/g," ");
          if (!valid(term) || key(term) === key(doc.topic)) return statusLine(note,"ใช้คำค้น 2–100 ตัวอักษรที่ต่างจากชื่อเรื่อง งดลิงก์และข้อมูลส่วนตัว",true);
          if (!offer(term, manual, true)) return statusLine(note,"มีคำนี้แล้ว โปรดเลือกจากรายการ",true);
          note.textContent = field.value = "";
          update();
          field.focus();
        }
        if (!doc.aliases.every(text => offer(text, original, true))) {
          detail.append(part("p","คำค้นเดิมมีข้อมูลซ้ำหรือถูกปกปิด จึงปิดการแก้ไขเพื่อป้องกันข้อมูลหาย","jq-bad"));
          return;
        }
        if (!doc.aliases.length) original.append(part("span","ยังไม่มีคำค้น"));
        for (const text of doc.suggestions || []) offer(text, local);
        field.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); add(); } };
        tools.append(field,command("เพิ่มคำค้น",add));
        detail.append(part("strong","คำค้นเดิม · เอาเครื่องหมายถูกออกหากต้องการเลิกใช้คำนี้"),original);
        if (local.childElementCount) detail.append(part("strong","คำแนะนำจากชื่อเรื่องและหัวข้อย่อย"),local);
        detail.append(suggestions,part("p","เลือกเฉพาะคำที่เจาะจงและตรงกับคู่มือ ห้ามใส่ชื่อพนักงานหรือข้อมูลส่วนตัว","quality-caption"),tools,manual,note,diff,save);
        update();
      }
      filter.onchange = query.oninput = renderList;
      run.onclick = async () => {
        if (busy || libraryBusy || !canPublish || !await discard()) return;
        reset(true);
        request("QUALITY_LIBRARY_AUDIT", {}, "กำลังตรวจคลัง…", showReport);
      };
      download.onclick = () => {
        if (!canPublish || !report || busy) return;
        const {summary,relations,articles} = report;
        const rows = articles.map(({id,revision,topic,review_status,chapters,characters,has_reference,has_aliases,aliases,issues}) =>
          ({id,revision,topic,review_status,chapters,characters,has_reference,has_aliases,aliases,issues}));
        const blob = new Blob([mask(JSON.stringify({summary,relations,articles:rows},null,2))], {type:"application/json"});
        const link = part("a");
        link.href = URL.createObjectURL(blob);
        link.download = "johnny-library-audit.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      };
      async function find(doc) {
        if (busy || libraryBusy || dialog.open || !canPublish || !await discard()) return;
        showTab("Library");
        reset(true);
        query.value = "#" + doc.id;
        panel.scrollIntoView({block:"center"});
        await request("QUALITY_LIBRARY_AUDIT", {}, "กำลังตรวจคลัง…", showReport);
        if (canPublish && report) {
          query.focus();
          if (!report.articles.some(item => item.id === doc.id && item.revision === doc.revision)) lookup.stale();
        }
      }
      return { reset, request, find, discard, get dirty() { return dirty; }, get busy() { return busy; } };
    }
    const audit = createLibraryAudit();
    // Lookup shares the audit's request lock, permission checks and epoch.
    // Keep simulated probes distinct from LINE events for an exact revision.
    function createLibraryLookup() {
      const panel = el("qualityLookup"), status = el("qualityLookupStatus"), days = el("qualityLookupDays"); if (!panel) return { reset(){}, stale(){} };
      const overview = el("qualityLookupOverview"), metrics = el("qualityLookupMetrics"), traffic = el("qualityLookupTraffic");
      const query = el("qualityLookupQuery"), filter = el("qualityLookupFilter"), sort = el("qualityLookupSort");
      const list = el("qualityLookupList"), scope = el("qualityLookupCount"), detail = el("qualityLookupDetail");
      const heading = el("qualityLookupTitle"), facts = el("qualityLookupFacts"), question = el("qualityLookupQuestion");
      const submit = el("qualityLookupTry"), result = el("qualityLookupResult"), note = el("qualityLookupTryStatus");
      const labels = {
        first:"พบเป็นอันดับแรก", shortlist:"พบในผลค้นหาอื่น", recovered:"พบเมื่อค้นเพิ่มในบทอื่น",
        miss:"ค้นไม่พบ", conflict:"ข้อมูลขัดกัน", ambiguous:"ยังเลือกคู่มือไม่ได้",
      };
      const count = n => Number.isSafeInteger(n) && n >= 0;
      const key = value => String(value).normalize("NFC").replace(/\s+/g,"").toLowerCase();
      const sum = (rows, read) => rows.reduce((total,row) => total + read(row),0);
      const chatIssues = ({traffic:t}) => t ? t.miss + t.conflict + t.unhelpful + t.unavailable : 0;
      const unclear = ({checks:c}) => c.ambiguous + c.conflict;
      const priority = doc => chatIssues(doc) || doc.checks.conflict ? 2 :
        !doc.checks.tested || doc.gaps || doc.checks.miss || doc.checks.ambiguous || doc.issues.length ? 1 : 0;
      const title = doc => "#" + doc.id + " " + doc.topic + " · ฉบับ " + doc.revision;
      let report = null, active = null, origin = null;
      function clearQuestion() {
        submit.disabled = question.value.trim().length < 2;
        result.replaceChildren();
        note.textContent = "";
      }
      function close() {
        detail.hidden = true;
        active = null;
        question.value = heading.textContent = "";
        facts.replaceChildren();
        clearQuestion();
      }
      function reset(allowed) {
        close();
        report = origin = null;
        panel.hidden = !allowed;
        overview.hidden = true;
        metrics.replaceChildren();
        list.replaceChildren();
        status.textContent = scope.textContent = traffic.textContent = query.value = "";
        filter.value = "all";
        sort.value = "priority";
      }
      function stale() {
        reset(true);
        statusLine(status,"ฉบับคู่มือเปลี่ยนแล้ว กรุณาทดสอบทั้งคลังอีกครั้ง",true);
      }
      function open(doc,button) {
        if (!report || audit.busy || !canPublish) return;
        origin = button;
        active = doc;
        overview.hidden = true;
        detail.hidden = false;
        heading.textContent = mask(title(doc));
        const t = doc.traffic, c = doc.checks;
        facts.replaceChildren(part("p",number(doc.chapters) + " ส่วน · มี " + number(doc.buttons) +
          " ส่วนที่ใช้ทำปุ่มถามต่อได้ · รายการอาจไม่ครบ " + number(doc.gaps) + " จุด","quality-caption"),
          part("strong","ผลทดสอบการค้น " + number(c.tested) + " ครั้ง"),
          part("p",Object.keys(labels).map(k => labels[k] + " " + number(c[k])).join(" · ")),
          part("strong","แชทจริงย้อนหลัง " + report.days + " วัน · เฉพาะรายการที่ระบุว่าใช้คู่มือฉบับนี้"),
          part("p",t ? "ทั้งหมด " + number(t.events) + " · ตอบได้ " + number(t.answered) +
            " · หาไม่พบ " + number(t.miss) + " · ขัดกัน " + number(t.conflict) + " · ถามกลับ " + number(t.clarify) +
            " · ระบบไม่พร้อม " + number(t.unavailable) + " · ช่วยได้ " + number(t.helpful) + " · ไม่ช่วย " + number(t.unhelpful)
            : report.signals.available ? "ยังไม่พบแชทที่ระบุว่าใช้ฉบับนี้" : "ยังอ่านสถิติแชทไม่ได้"));
        for (const issue of doc.issues) facts.append(part("p",issue,"jq-bad"));
        if (t?.unavailable) facts.append(part("p","ตรวจสถานะระบบก่อนแก้คู่มือ","jq-info"));
        heading.focus();
      }
      function draw() {
        if (!report) return;
        const term = key(query.value), mode = filter.value;
        const rows = report.articles.filter(doc => {
          if (term && !key("#" + doc.id + " " + doc.topic).includes(term)) return false;
          if (mode === "review") return priority(doc);
          if (mode === "miss") return doc.checks.miss;
          if (mode === "unclear") return unclear(doc);
          if (mode === "gaps") return doc.gaps;
          if (mode === "untested") return !doc.checks.tested;
          if (mode === "chat") return chatIssues(doc);
          return true;
        });
        const order = sort.value, events = doc => doc.traffic?.events || 0;
        rows.sort((a,b) => (order === "topic" ? a.topic.localeCompare(b.topic,"th") :
          order === "traffic" ? events(b) - events(a) : order === "miss" ? b.checks.miss - a.checks.miss :
          priority(b) - priority(a) || chatIssues(b) - chatIssues(a) || b.checks.miss - a.checks.miss) || a.id - b.id);
        scope.textContent = rows.length ? "แสดง " + number(rows.length) + " จาก " + number(report.articles.length) + " ฉบับ" :
          report.articles.length ? "ไม่พบฉบับที่ตรงกัน ลองเปลี่ยนคำค้นหรือเลือกดูทั้งหมด" : "ยังไม่มีคู่มือให้ทดสอบ";
        manualPages(list, rows, doc => {
          const rank = priority(doc), c = doc.checks;
          const card = part("div",null,"jq-card"), body = part("div"), tags = part("div",null,"quality-tags");
          tags.append(part("span",["ตรวจแล้ว","ควรทบทวน","ตรวจเป็นอันดับแรก"][rank],["badge","badge warning","badge danger"][rank]),
            part("small",doc.review_status === "approved" ? "อนุมัติแล้ว" : doc.review_status === "legacy" ? "ข้อมูลเดิม" : "ตรวจสอบสถานะ"));
          body.append(tags,part("strong",title(doc)),part("small","ทดสอบ " + number(c.tested) + " ครั้ง · พบอันดับแรก " +
            number(c.first) + " · ไม่พบ " + number(c.miss) + " · ไม่ชัดเจนหรือขัดกัน " + number(unclear(doc)) +
            " · รายการอาจไม่ครบ " + number(doc.gaps)),
            part("small",doc.traffic ? "แชทจริง " + number(doc.traffic.events) + " รายการ · จุดที่ควรตรวจ " + number(chatIssues(doc)) :
              report.signals.available ? "ยังไม่พบแชทที่ระบุว่าใช้ฉบับนี้" : "ยังอ่านสถิติแชทไม่ได้"));
          const button = command("ลองถาม",() => open(doc,button));
          button.setAttribute("aria-label",mask("ลองถาม " + title(doc)));
          card.append(body, button);
          return card;
        });
      }
      function show(data) {
        const rows = data.articles, s = data.signals;
        if (data.days !== Number(days.value) || !count(data.total) || !count(data.skipped) || !Array.isArray(rows) ||
            rows.length + data.skipped !== data.total || typeof s?.available !== "boolean" || !count(s.total) ||
            !count(s.unmatched) || s.unmatched > s.total || !count(s.outages) || s.outages > s.total || !rows.every(doc => doc && count(doc.id) && count(doc.revision) &&
              typeof doc.topic === "string" && count(doc.chapters) && count(doc.buttons) && count(doc.gaps) &&
              Array.isArray(doc.issues) && count(doc.checks?.tested) && Object.keys(labels).every(k => count(doc.checks[k])) &&
              (doc.traffic === null || s.available && ["events","answered","miss","conflict","clarify","unavailable","helpful","unhelpful"]
                .every(k => count(doc.traffic?.[k]))))) throw Error();
        report = data;
        const total = k => sum(rows,doc => doc.checks[k]);
        const stat = (name,value,hint) => {
          const cell = part("div",name,"jq-stat");
          cell.append(part("strong",number(value)),part("small",hint));
          metrics.append(cell);
        };
        const tested = rows.filter(doc => doc.checks.tested).length;
        stat("คู่มือที่ทดสอบแล้ว",tested,"จาก " + number(data.total) + " ฉบับ · ข้าม " + number(data.skipped) + " · ยังไม่ได้ทดสอบ " + number(rows.length - tested));
        stat("คำถามทดสอบ",total("tested"),"พบอันดับแรก " + number(total("first")) + " · พบในผลอื่น " + number(total("shortlist")) + " · พบในบทอื่น " + number(total("recovered")));
        stat("ค้นไม่พบคู่มือ",total("miss"),"เลือกคู่มือไม่ได้ " + number(total("ambiguous")) + " · ข้อมูลขัดกัน " + number(total("conflict")));
        stat("ฉบับที่ควรทบทวน",rows.filter(priority).length,"รวมฉบับที่รายการอาจไม่ครบ " + number(rows.filter(doc => doc.gaps).length) + " ฉบับ");
        traffic.className = !s.available || s.unmatched || s.outages ? "jq-bad" : "quality-caption";
        traffic.textContent = s.available ? "แชทจริงย้อนหลัง " + data.days + " วัน มี " + number(s.total) +
          " รายการ · ระบบไม่พร้อม " + number(s.outages) + " ครั้ง · ระบุฉบับได้ " + number(s.total - s.unmatched) + " รายการ · ระบุฉบับไม่ได้ " + number(s.unmatched) +
          " รายการ" + (s.unmatched ? " จึงอาจมีปัญหาที่ไม่ปรากฏในรายงานรายเล่ม" : "") + " · คะแนนมาจากผู้ที่กดประเมินเท่านั้น" :
          "ยังอ่านสถิติแชทไม่ได้ จึงแสดงเฉพาะผลทดสอบการค้น";
        draw();
        overview.hidden = false;
        statusLine(status,"ทดสอบแล้ว " + number(tested) + " จาก " + number(data.total) + " ฉบับ · กด “ลองถาม” เพื่อดูผลรายเล่มและลองพิมพ์คำถามเอง");
      }
      function run() {
        if (!canPublish || audit.busy || libraryBusy || dialog.open) return;
        reset(true);
        audit.request("QUALITY_LIBRARY_CHECK",{days:Number(days.value)},"กำลังทดสอบการค้นคู่มือ…",show,status,panel);
      }
      function attempt() {
        if (!active || submit.disabled || audit.busy || !canPublish) return;
        const args = {target:active.id,revision:active.revision,question:question.value.trim()};
        clearQuestion();
        audit.request("QUALITY_LIBRARY_TRY",args,"กำลังทดสอบคำถาม…",data => showTrial(args, data, result),note,panel);
      }
      function showTrial(args, data, result) {
          if (!data.ok || data.target !== args.target || data.revision !== args.revision || !Object.hasOwn(labels,data.status) ||
              !(data.position === null || count(data.position)) || ![data.steps,data.suggestions].every(a => Array.isArray(a) && a.every(safeNote))) throw Error();
          const found = ["first","shortlist","recovered"].includes(data.status);
          result.append(part("p", labels[data.status] + (data.position === null ? "" : " · อันดับ " + number(data.position)), found ? "jq-info" : "jq-bad"));
          const steps = data.steps.map(value => typeof value !== "string" ? value : value
            .replace("พบชื่อหรือคำเรียกในดัชนี ตรวจจากกลุ่มที่เกี่ยวข้อง ", "พบชื่อหรือคำเรียกที่ตรงกัน จึงค้นจากคู่มือที่เกี่ยวข้อง ")
            .replace("ไม่มีชื่อเฉพาะในดัชนี ตรวจจากคู่มือที่ค้นได้ ", "ไม่พบชื่อที่ตรงกัน จึงค้นจากคู่มือที่พร้อมใช้ ")
            .replace("พบฉบับที่เลือกเมื่อขยายการอ่านข้ามบท", "พบคู่มือฉบับนี้หลังจากค้นเพิ่มในบทอื่น")
            .replace("พบฉบับที่เลือกในกลุ่มข้อความที่คัดไว้", "พบคู่มือฉบับนี้ในผลค้นหา แต่มีฉบับอื่นอยู่ก่อน")
            .replace("ไม่พบฉบับที่เลือกในข้อความที่คัดไว้", "คู่มือฉบับนี้ไม่อยู่ในผลค้นหา"));
          for (const [label,values] of [["จอห์นนี่ค้นอย่างไร",steps],["ลองทำต่อ",data.suggestions]]) {
            if (!values.length) continue;
            const items = part("ul");
            for (const value of values) items.append(part("li",value));
            result.append(part("strong",label),items);
          }
      }
      days.onchange = () => reset(canPublish);
      filter.onchange = sort.onchange = query.oninput = draw;
      question.oninput = clearQuestion;
      question.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); attempt(); } };
      submit.onclick = attempt;
      el("qualityLookupRun").onclick = run;
      el("qualityLookupBack").onclick = () => { close(); overview.hidden = false; origin?.focus(); };
      el("qualityLookupAudit").onclick = () => { if (active) audit.find(active); };
      return {reset, stale, showTrial};
    }
    const lookup = createLibraryLookup();
    function lockLibrary(lock) {
      libraryBusy = lock;
      lib.inert = lock;
      for (const node of [searchField, el("qualityLibraryFind"), el("qualityStart")]) node.disabled = lock;
    }
    async function libraryTask(run) {
      if (!canPublish || libraryBusy || dialog.open || audit.busy) return;
      const epoch = toolEpoch;
      lockLibrary(true);
      statusLine(libStatus, "กำลังตรวจสอบ…");
      try {
        await run(() => canPublish && toolEpoch === epoch);
      } catch (err) {
        if (toolEpoch === epoch) statusLine(libStatus, toolProblem(err), true);
      } finally { lockLibrary(false); }
    }
    function showHistory(doc, card) {
      return libraryTask(async current => {
        const result = await tool("QUALITY_HISTORY", {target:doc.id});
        if (!current()) return;
        if (!result.ok || result.target !== doc.id || result.revision !== doc.revision) throw Error("ฉบับปัจจุบันเปลี่ยนแล้ว โปรดค้นใหม่");
        const box = part("div");
        card.querySelector(".jq-history")?.remove();
        box.className = "jq-history";
        for (const old of result.items) {
          const details = part("details", null, "jq-doc");
          details.append(part("summary", "ฉบับ " + old.revision + " · เก็บเมื่อ " + formatDate(old.created_at) + (old.review_status === "legacy" ? " · ข้อมูลเดิม" : "")), comparison(doc,old));
          details.append(command("คืนเนื้อหาฉบับ " + old.revision, async () => {
            if (!await qualityConfirm("คืนเนื้อหาฉบับ " + old.revision + " ของ “" + doc.topic + "” เป็นฉบับใหม่ที่ใช้ตอบพนักงานหรือไม่", "คืนเนื้อหาฉบับนี้")) return;
            return libraryTask(async stillCurrent => {
              const saved = await tool("QUALITY_RESTORE", {target:doc.id, revision:doc.revision, snapshot:old.snapshot, confirm:"RESTORE_KNOWLEDGE"});
              if (!saved.ok || saved.status !== "restored" || saved.knowledge_id !== doc.id) throw Error();
              if (!stillCurrent()) return;
              state.loaded.delete("audit");
              lib.replaceChildren();
              statusLine(libStatus, "คืนเนื้อหาแล้ว ค้นหาอีกครั้งเพื่อตรวจฉบับปัจจุบัน");
            });
          }, "warning"));
          box.append(details);
        }
        card.append(box);
        statusLine(libStatus, (result.items.length ? "พบฉบับก่อนหน้า " + result.items.length + " ฉบับ" : "ไม่มีฉบับก่อนหน้าที่เปิดดูได้") +
          (result.hidden ? " · บางฉบับต้องให้เจ้าของเรื่องตรวจข้อมูลก่อน" : ""));
      });
    }
    function librarySearch() {
      const query = searchField.value.trim();
      if (!query) return statusLine(libStatus, "กรุณาระบุคำค้น",true);
      lib.replaceChildren();
      return libraryTask(async current => {
        const data = await tool("QUALITY_FIND",{query});
        if (!current()) return;
        notes(lib,data.warnings,true);
        statusLine(libStatus, data.documents.length
          ? "พบเอกสารที่เกี่ยวข้อง " + data.documents.length + " ฉบับ · กดชื่อเรื่องเพื่ออ่านเนื้อหา"
          : "ไม่พบคู่มือ ลองใช้คำสั้น ๆ ชื่อย่อ หรือคำเรียกอื่น");
        const notices = [...lib.children];
        manualPages(lib, data.documents, doc => {
          const card = sourceLine(doc);
          if (doc.editable) card.append(command("ดูประวัติและคืนฉบับ", () => showHistory(doc,card)));
          return card;
        }, notices);
      });
    }
    el("qualityLibraryFind").onclick = librarySearch;
    searchField.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); librarySearch(); } };
    searchField.oninput = () => { lib.replaceChildren(); libStatus.textContent = ""; };
    el("qualityStart").onclick = async () => {
      const topic = searchField.value.trim();
      if (topic.length < 3) return statusLine(libStatus,"ระบุชื่อเรื่องอย่างน้อย 3 ตัวอักษร",true);
      if (!await qualityConfirm("เพิ่ม “" + topic + "” ในคิวทบทวนหรือไม่ ขั้นตอนนี้ยังไม่เผยแพร่ให้พนักงาน", "เปิดงานทบทวน")) return;
      return libraryTask(async current => {
        const result = await tool("QUALITY_START",{topic});
        if (!current()) return;
        if (!result.ok || !result.id) throw Error();
        el("qualityStatus").value = "open";
        offset = 0;
        lockLibrary(false);
        showTab("Queue", false);
        await load("เปิดงานทบทวนแล้ว");
        const row = rows.find(r => r.id === result.id);
        if (row) open(row);
      });
    };
    function resetAssistant() {
      targetDoc = null;
      el("qualityCaseBody").replaceChildren();
      el("qualityCase").hidden = true;
      targetStale = false;
      fields.forEach(f=>{ f.value=""; });
      queryField.value = "";
      for (const key of ["qualitySavedTitle","qualitySavedContent","qualitySavedSource"]) el(key).textContent = "";
      selection.clear();
      sourceHint = "";
      evidence.replaceChildren();
      clearGuide();
      examples.replaceChildren();
      examples.hidden = true;
      el("qualitySelected").replaceChildren();
      difference.replaceChildren();
      difference.hidden = true;
      clearResult();
    }
    function qualityConfirm(message, actionLabel = "ยืนยัน") {
      const box = el("qualityConfirm");
      if (box.open || box.onclose) return Promise.resolve(false);
      el("qualityConfirmMessage").textContent = mask(message);
      el("qualityConfirmAccept").textContent = actionLabel;
      box.returnValue = "";
      return new Promise(resolve => {
        // Only the explicit action counts as consent. Escape and cancel both decline.
        box.onclose = () => {
          const accepted = box.returnValue === "accept";
          box.onclose = null;
          el("qualityConfirmMessage").textContent = "";
          resolve(accepted);
        };
        el("qualityConfirmCancel").onclick = () => box.close("cancel");
        el("qualityConfirmAccept").onclick = () => box.close("accept");
        box.showModal();
        box.scrollTop = 0;
        el("qualityConfirmCancel").focus({ preventScroll: true });
      });
    }
    function clearResult() {
      aiPreview = null;
      aiResult.replaceChildren();
      aiStatus.textContent = "";
    }
    const pendingTarget = () => targetStale || Boolean(ticket?.editor_target && (!targetDoc || targetDoc.id !== ticket.editor_target || targetDoc.revision !== ticket.editor_revision));
    function selectionView() {
      const box = el("qualitySelected");
      box.replaceChildren();
      if (targetDoc) {
        const row = part("div",null,"jq-title");
        row.append(part("strong","แก้ไข “" + targetDoc.topic + "” ฉบับ " + targetDoc.revision));
        if (!ticket.editor_target) row.append(command("กลับไปเพิ่มหัวข้อใหม่", async () => {
          if (!await qualityConfirm("หยุดแก้บทความเดิมแล้วกลับไปใช้ร่างที่บันทึกไว้หรือไม่ ข้อความที่เพิ่งแก้จะหายไป", "กลับไปใช้ร่างเดิม")) return;
          targetDoc = null;
          targetStale = false;
          fields.forEach((f,i)=>{ f.value=draft(ticket)[i]; });
          clearResult();
          controls();
        }));
        box.append(row);
      } else if (ticket.editor_target) {
        box.append(part("p","ร่างนี้แก้ไขบทความเดิมฉบับ " + ticket.editor_revision + " โปรดตรวจต้นฉบับก่อนดำเนินการ","jq-bad"));
      } else box.append(part("p","กำลังเขียนหัวข้อใหม่ หากจะแก้คู่มือเดิม ให้เปิดคู่มือแล้วเลือก “แก้บทความนี้”","quality-caption"));
      if (targetStale) box.append(part("p","ต้นฉบับเปลี่ยนแล้ว กรุณาตรวจฉบับล่าสุดก่อนบันทึก หากเป็นร่างที่บันทึกแล้ว ให้ปิดรายการเดิมและเปิดงานทบทวนใหม่","jq-bad"));
      for (const doc of selection.values()) {
        const row = part("div",null,"jq-title");
        row.append(part("span","✓ " + doc.topic + " · ฉบับ " + doc.revision),
          command("นำออก", () => { selection.delete(doc.id); clearResult(); controls(); }));
        box.append(row);
      }
      for (const node of assistant.querySelectorAll("button,input")) node.disabled = aiBusy || writing;
      el("qualitySuggest").disabled ||= !queryField.value.trim() || pendingTarget();
      el("qualityGenerate").disabled ||= !selection.size || pendingTarget();
      el("qualityVerify").disabled ||= !selection.size || pendingTarget() || fields.some(field=>field.value.trim().length < field.minLength);
      const step = pendingTarget() ? "ตรวจต้นฉบับล่าสุดก่อนดำเนินการ" :
        !selection.size ? sourceHint || "ค้นคู่มือแล้วเลือก “ใช้เป็นหลักฐาน” เพื่อให้ AI ช่วยร่าง" :
        "เลือกหลักฐานแล้ว " + selection.size + " ฉบับ" + (fields.some(field=>field.value.trim().length < field.minLength) ? " · กรอกชื่อ คำตอบ และที่มาให้ครบเพื่อให้ AI ตรวจร่าง" : " · พร้อมให้ AI ตรวจร่าง");
      if (el("qualitySteps").textContent !== step) el("qualitySteps").textContent = step;
      for (const button of evidence.querySelectorAll("[data-select-doc]")) button.disabled ||= selection.has(Number(button.dataset.selectDoc));
    }
    function describeChanges(before, after) {
      const changed = [];
      if (before.topic !== after.topic) changed.push("แก้ชื่อเรื่อง");
      if (before.content !== after.content) changed.push("แก้เนื้อหา");
      if (!changed.length) changed.push("ชื่อเรื่องและเนื้อหาเหมือนเดิม");
      if ((before.source_ref || "") !== after.source_ref) {
        changed.push(before.source_ref ? "แก้ที่มา" : "เพิ่มที่มา");
      }
      if (before.review_status === "legacy") changed.push("เปลี่ยนจากข้อมูลเดิมเป็นอนุมัติแล้ว");
      return changed.join(" · ");
    }
    function reviewDestination(edit, publish) {
      const banner = el("qualityChanges");
      const approved = ticket.status === "approved";
      const compare = approved && canPublish && !!ticket.editor_target && !!ticket.editor_revision;
      el("qualityPublished").hidden = !approved || !canPublish;
      el("qualityCompareApproved").hidden = !compare;
      banner.classList.remove("jq-same");
      banner.hidden = false;
      if (approved) {
        banner.textContent = ticket.editor_target
          ? "บันทึกลงคลังคู่มือแล้ว · แก้คู่มือเลขที่ " + ticket.editor_target + " จากฉบับที่ " + ticket.editor_revision + " ข้างล่างคือข้อความที่อนุมัติในงานนี้"
          : "เพิ่มเป็นหัวข้อใหม่ในคลังคู่มือแล้ว ข้างล่างคือข้อความที่อนุมัติในงานนี้";
      } else if (ticket.status === "dismissed" || stage === "dismiss") {
        const closed = ticket.status === "dismissed";
        banner.textContent = (closed ? "ปิดงานแล้ว" : "พบ " + number(ticket.count) + " ครั้ง · ล่าสุด " + formatDate(ticket.last_seen)) +
          " · การปิดงานไม่เปลี่ยนข้อมูลในคลังคู่มือ";
        banner.append(part("p", (ticket.draft_topic ? "ฉบับร่างจะอยู่ในประวัติและยังไม่เผยแพร่ " : "") +
          "ดูย้อนหลังที่ “ปิดแล้ว” หากพบปัญหาเดิมอีก ระบบจะเปิดงานใหม่และเริ่มนับที่ 1"));
      } else if (pendingTarget()) {
        banner.textContent = "ร่างนี้ผูกกับคู่มือเลขที่ " + (ticket.editor_target || targetDoc?.id) + " ต้องตรวจฉบับเดิมให้ตรงกันก่อน";
      } else if (targetDoc && (edit || publish)) {
        const [topic,content,source_ref] = publish ? draft(ticket) : fields.map(f => f.value.trim());
        const after = { topic, content, source_ref };
        const same = topic === targetDoc.topic && content === targetDoc.content;
        banner.classList.toggle("jq-same", same);
        banner.textContent = "เมื่ออนุมัติ · คู่มือเลขที่ " + targetDoc.id + " ฉบับที่ " + targetDoc.revision +
          " → " + (Number(targetDoc.revision) + 1) + " · " + describeChanges(targetDoc, after);
      } else if (publish) {
        banner.textContent = "เมื่ออนุมัติ ระบบจะเพิ่มหัวข้อใหม่ในคลังคู่มือ โดยไม่เขียนทับเล่มเดิม";
      } else banner.hidden = true;
    }
    // Read the publication separately from the write. An unavailable check
    // must never trigger another approval or erase a confirmed receipt.
    const checkPublished = el("qualityVerifyPublished");
    const publication = el("qualityPublication");
    const publicationTrial = el("qualityPublicationTrial");
    const positiveId = n => Number.isSafeInteger(n) && n > 0;
    const publishedEdition = row => row.editor_target ? row.editor_revision + 1 : 1;
    function publishedUsage({usage,approved_revision}) {
      const label = "แชท 7 วันล่าสุด · ฉบับ " + approved_revision + " · ";
      const unavailable = label + "ยังอ่านสถิติไม่ได้ ลองตรวจผลอีกครั้งภายหลัง";
      if (!usage) return unavailable;
      if (usage.events === 0) return label + "ยังไม่มีแชทที่ระบุว่าใช้ฉบับนี้ จึงยังสรุปคุณภาพคำตอบไม่ได้";
      const outcomes = ["answered","miss","conflict","clarify","unavailable"];
      if (![...outcomes,"events","helpful","unhelpful"].every(k=>Number.isSafeInteger(usage[k]) && usage[k]>=0) ||
          outcomes.reduce((n,k)=>n+usage[k],0)!==usage.events ||
          usage.helpful + usage.unhelpful > usage.answered) return unavailable;
      return label + "พบ " + number(usage.events) + " คำถามที่ระบุฉบับนี้ ตอบได้ " + number(usage.answered) +
        " · ถามกลับ " + number(usage.clarify) + " · หาไม่พบ " + number(usage.miss) +
        " · ข้อมูลขัดกัน " + number(usage.conflict) + " · ระบบไม่พร้อม " + number(usage.unavailable) +
        (usage.helpful + usage.unhelpful ? " · ช่วยได้ " + number(usage.helpful) + " / ไม่ช่วย " + number(usage.unhelpful) : " · ยังไม่มีผู้ประเมิน");
    }
    async function readPublication(row, includeUsage = false) {
      const data = await tool("QUALITY_PUBLICATION", {id:row.id, version:row.version, ...(includeUsage ? {include_usage:true} : {})});
      const fields = {topic:"ชื่อเรื่อง", content:"เนื้อหา", source_ref:"ที่มา", review_status:"สถานะการอนุมัติ"};
      const expected = row.editor_target || row.knowledge_id;
      if (data.ok !== true || data.id !== row.id || data.version !== row.version ||
          !positiveId(data.target) || (expected && data.target !== expected) ||
          !positiveId(data.approved_revision) || data.approved_revision !== publishedEdition(row) ||
          typeof data.indexed !== "boolean" || typeof data.searchable !== "boolean" ||
          !Array.isArray(data.differences) || !data.differences.every(k => Object.hasOwn(fields,k)) ||
          (data.state === "missing" ? data.revision !== null : !positiveId(data.revision))) throw Error();
      const {state, revision, approved_revision:issued, differences} = data;
      const available = ["current","newer","different"].includes(state);
      if (available && (state === "newer" ? revision <= issued :
            revision !== issued || (state === "current") !== (differences.length === 0)) ||
          !available && data.searchable) throw Error();
      const titles = {
        current:"ตรงกับที่อนุมัติทั้งชื่อเรื่อง เนื้อหา และที่มา",
        newer:"มีฉบับใหม่กว่าที่อนุมัติในงานนี้",
        different:"ข้อมูลเปลี่ยนไปในฉบับเดิม",
        missing:"ไม่พบเลขคู่มือนี้ในคลังแล้ว",
        hidden:"ตอนนี้ยังเปิดคู่มือฉบับนี้เพื่อตรวจไม่ได้",
        inconsistent:"เลขฉบับในคลังเก่ากว่าฉบับที่อนุมัติ",
      };
      if (!Object.hasOwn(titles,state)) throw Error();
      const summary = "คู่มือเลขที่ " + data.target + " · อนุมัติฉบับ " + issued +
        (revision && revision !== issued ? " · ปัจจุบันฉบับ " + revision : "") + " — " + titles[state];
      const detail = !available ? "ตรวจสถานะและวันที่มีผลที่คลังคู่มือก่อนแก้ไขหรือเพิ่มหัวข้อ" :
        differences.length ? "สิ่งที่เปลี่ยนไป ได้แก่ " + differences.map(k => fields[k]).join(" · ") :
        state === "newer" ? "ชื่อเรื่อง เนื้อหา และที่มายังตรงกัน อาจมีการปรับคำค้นหรือคืนฉบับ" : "";
      const search = !available ? "" : !data.searchable ? "ยังทดสอบการค้นไม่ได้ กรุณาตรวจชื่อเรื่องและสถานะคู่มือ" :
        data.indexed ? "พร้อมให้ลองค้นฉบับปัจจุบันได้ทั้งจากชื่อและคำในคู่มือ" :
        "ยังไม่พร้อมค้นตามความหมาย แต่ลองค้นด้วยคำในคู่มือได้เลย";
      return {summary, detail, search, data, warn:state !== "current" || !data.searchable || !data.indexed};
    }
    let publicationEpoch = 0;
    checkPublished.onclick = async () => {
      const row = ticket, opened = publicationEpoch;
      if (!dialog.open || checkPublished.disabled || !canPublish || row?.status !== "approved") return;
      const active = () => dialog.open && opened === publicationEpoch && canPublish && ticket === row;
      const status = el("qualityPublicationStatus");
      checkPublished.disabled = true;
      publication.hidden = false;
      publication.removeAttribute("data-warning");
      publicationTrial.replaceChildren();
      status.textContent = "กำลังเทียบข้อมูลกับคู่มือที่ใช้อยู่…";
      try {
        const {summary,detail,search,data,warn} = await readPublication(row,true);
        if (!active()) return;
        publication.toggleAttribute("data-warning",warn);
        status.replaceChildren(part("strong",summary));
        if (detail) status.append(part("p",detail));
        status.append(part("p",publishedUsage(data),"jq-usage"));
        if (search) status.append(part("p",search));
        if (data.searchable) guideTrial(publicationTrial,{id:data.target,revision:data.revision},null,true);
      } catch (err) {
        if (!active()) return;
        publication.setAttribute("data-warning","");
        status.textContent = err?.status === 409 ? "งานนี้เปลี่ยนแล้ว ปิดหน้าต่างและอัปเดตข้อมูลก่อนตรวจอีกครั้ง" :
          "ยังตรวจคู่มือฉบับปัจจุบันไม่ได้ ลองตรวจผลอีกครั้งได้โดยไม่ต้องอนุมัติซ้ำ";
      } finally {
        if (active()) checkPublished.disabled = false;
      }
    };
    async function showReceipt(row, info, current) {
      const valid = () => current === sequence && canPublish;
      const line = part("span","กำลังตรวจคู่มือในคลัง…","jq-receipt");
      info.append(line);
      try {
        const check = await readPublication(row);
        if (!valid()) return;
        line.textContent = check.summary + (check.search && check.warn ? " · " + check.search : "");
        line.classList.toggle("jq-bad",check.warn);
      } catch {
        if (!valid()) return;
        line.textContent = "ยังตรวจฉบับปัจจุบันไม่ได้ ลองตรวจอีกครั้งโดยไม่ต้องอนุมัติซ้ำ";
      }
      info.append(command("ดูผลและลองค้น", () => {
        if (!valid() || dialog.open) return;
        open(row);
        if (dialog.open && ticket === row) checkPublished.click();
      }));
    }
    // Compare the stored draft against the snapshot bound to this ticket, not
    // the latest manual or the source that happened to trigger the question.
    let compareGeneration = 0;
    el("qualityCompareApproved").onclick = async () => {
      const row = ticket, button = el("qualityCompareApproved"), box = el("qualityCompared");
      if (!dialog.open || button.disabled || !canPublish || row?.status !== "approved" ||
          !row.editor_target || !row.editor_revision) return;
      const current = ++compareGeneration;
      const active = () => dialog.open && current === compareGeneration && canPublish && ticket === row;
      button.disabled = true;
      statusLine(box, "กำลังอ่านฉบับก่อนอนุมัติ…");
      try {
        const result = await tool("QUALITY_HISTORY", {target:row.editor_target});
        if (!active()) return;
        if (!result.ok || result.target !== row.editor_target || !Array.isArray(result.items)) throw Error();
        const old = result.items.find(item => item.revision === row.editor_revision);
        if (!old || !old.content || !old.topic || !row.draft_content || !row.draft_topic) {
          return statusLine(box, "ไม่พบฉบับก่อนอนุมัติที่เปิดดูได้ จึงยังเทียบข้อความไม่ได้", true);
        }
        const after = {topic:row.draft_topic, content:row.draft_content, source_ref:row.source_ref};
        statusLine(box, "เทียบกับฉบับที่ " + old.revision + " · " + describeChanges(old, after));
        const before = part("details", null, "jq-doc");
        before.append(part("summary","อ่านฉบับก่อนอนุมัติ"), part("strong",old.topic),
          part("div",old.content,"jq-copy"),part("p",old.source_ref || "ยังไม่มีที่มา"));
        box.append(before);
      } catch (err) {
        if (active()) statusLine(box, toolProblem(err), true);
      } finally {
        if (active()) button.disabled = false;
      }
    };
    function assistControls(edit,publish) {
      assistant.hidden = !canPublish || !edit;
      el("qualitySuggestArea").hidden = assistant.hidden || !!reviewGuide(ticket).web;
      el("qualityJumpAI").hidden = assistant.hidden;
      if (!assistant.hidden) selectionView();
      difference.hidden = !targetDoc || !(edit || publish);
      if (!difference.hidden) {
        difference.replaceChildren(comparison(targetDoc,{topic:fields[0].value,content:fields[1].value,source_ref:fields[2].value}));
      }
    }
    async function selectTarget(doc) {
      if (ticket.editor_target || !doc.editable || aiBusy) return;
      if (fields.some(f=>f.value.trim()) && !await qualityConfirm("นำเนื้อหาปัจจุบันของบทความนี้มาแทนข้อความในช่องร่างหรือไม่", "ใช้เนื้อหาบทความ")) return;
      targetDoc = doc;
      targetStale = false;
      fields.forEach((f,i)=>{ f.value=[doc.topic,doc.content,doc.source_ref][i] || ""; });
      if (doc.eligible && (selection.has(doc.id) || selection.size < 5)) selection.set(doc.id,doc);
      clearResult();
      controls();
    }
    function clearGuide() {
      guideBox.replaceChildren();
      guideBox.hidden = true;
    }
    function queryExamples(row) {
      if (!canPublish || !editable(row)) return;
      const queries = new Map([
        ["คะแนนและสิทธิ์", ["แลกแต้ม Royal Point", "สะสมคะแนน Safety Spot", "คะแนนจากรายงานจุดเสี่ยง"]],
        ["การเข้าใช้งาน", ["ลืมรหัสผ่าน Contractor", "เข้าสู่ระบบ Safety Spot", "ลงทะเบียน Royal Point"]],
        ["เรื่องอื่นที่ยังจัดหมวดไม่ได้", ["จุดติดตั้ง Spill Kit", "วิธีเบิก PPE", "ขอ E-Pass รายครั้ง"]],
      ]).get(row.topic);
      if (!queries) return;
      examples.hidden = false;
      examples.append(part("p","ตัวอย่างคำค้น · เลือกเมื่อทราบเรื่องแล้ว หรือพิมพ์เอง"));
      for (const query of queries) examples.append(command(query, () => {
        queryField.value = query;
        queryField.oninput();
        queryField.focus();
      }));
    }
    function guideTrial(entry, doc, open, published = false) {
      const row = ticket, epoch = toolEpoch;
      const parent = published ? publicationTrial : open ? guideBox : evidence;
      const current = () => dialog.open && stage === (published ? "view" : "edit") && canPublish && row === ticket &&
        epoch === toolEpoch && parent.contains(panel);
      const actions = part("div",null,"jq-trial-actions");
      const panel = part("div",null,"jq-trial");
      panel.id = "qualityTrial-" + doc.id;
      panel.hidden = true;
      const toggle = command(published ? "ลองค้นฉบับปัจจุบัน" : "ลองค้นซ้ำ", () => {
        if (!current() || aiBusy || writing) return;
        panel.hidden = !panel.hidden;
        toggle.setAttribute("aria-expanded",String(!panel.hidden));
        if (!panel.hidden) input.focus();
      });
      toggle.setAttribute("aria-controls",panel.id);
      toggle.setAttribute("aria-expanded","false");
      const label = part("label","ลองพิมพ์แบบที่พนักงานถาม");
      const input = part("input"), hint = part("p","ดูว่าค้นเจอเล่มนี้ไหม ไม่ใช้ AI และไม่ส่งเข้า LINE กรุณางดข้อมูลส่วนตัว","quality-caption");
      input.type = "text";
      input.autocomplete = "off";
      input.maxLength = 300;
      const query = queryField.value.trim(), sample = reviewGuide(row).sample;
      const generic = unlinkedIssue(row) && query === row.topic;
      input.value = published || generic ? "" : mask(query === row.topic && sample?.question || query).slice(0,300);
      input.placeholder = "พิมพ์คำถามที่อยากลอง";
      hint.id = panel.id + "-hint";
      input.setAttribute("aria-describedby",hint.id);
      label.append(input);
      const note = part("p"), result = part("div");
      note.setAttribute("role","status");
      result.tabIndex = -1;
      const run = command("ทดสอบคำถาม", attempt, "primary");
      if (open) actions.append(open);
      actions.append(toggle);
      panel.append(label,hint,run,note,result);
      entry.append(actions,panel);
      input.oninput = () => { result.replaceChildren(); note.textContent = ""; };
      input.onkeydown = e => {
        if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); attempt(); }
      };
      async function attempt() {
        if (!current() || panel.hidden || run.disabled || aiBusy || writing) return;
        const question = input.value.trim();
        result.replaceChildren();
        if (question.length < 2 || !/\p{L}/u.test(question)) {
          statusLine(note,"กรุณาพิมพ์คำถามอย่างน้อย 2 ตัวอักษร",true);
          input.focus();
          return;
        }
        const args = {target:doc.id,revision:doc.revision,question};
        run.disabled = true;
        if (!published) { aiBusy = true; controls(); }
        statusLine(note,"กำลังทดสอบการค้น…");
        try {
          const data = await tool("QUALITY_LIBRARY_TRY",args);
          if (!current() || input.value.trim() !== question) return;
          lookup.showTrial(args,data,result);
          if (published) {
            statusLine(note,"ผลนี้ตรวจการค้นคู่มือเท่านั้น ควรอ่านคำตอบใน LINE เทียบกับคู่มืออีกครั้ง");
            result.focus();
            return;
          }
          const next = {
            first:"เปิดคู่มืออ่านเทียบกับสิ่งที่ถาม ถ้าเนื้อหาครบและไม่ต้องแก้ไข จึงปิดงานได้",
            recovered:"พบเมื่อค้นลึกขึ้น ลองใช้คำพูดอีกแบบก่อนพิจารณาเพิ่มคำค้น",
            shortlist:"เทียบกับเล่มที่พบก่อน ถ้าผิดเรื่อง ลองเพิ่มชื่อระบบหรือขั้นตอนที่ต้องการ",
            miss:"เก็บงานไว้ก่อน ลองชื่อเรียกอื่น ถ้าคู่มือมีคำตอบอยู่แล้ว ให้ตรวจคำค้นของเล่มนี้",
            ambiguous:"ยังไม่ควรเลือกเล่ม ลองระบุชื่อระบบ ประเภทบัตร หรือขั้นตอนให้ชัดขึ้น",
            conflict:"เก็บงานไว้ก่อน เทียบเงื่อนไขและวันที่มีผลกับเจ้าของคู่มือ",
          };
          const reason = reviewGuide(row).key;
          const advice = reason === "conflict" ? next.conflict :
            reason === "service" ? "ตรวจสถานะระบบและลองถามในแชทอีกครั้งก่อนปิดงาน" :
            data.status === "first" && (reason === "incomplete" || row.reason === "negative")
              ? "เทียบคำตอบเดิมกับคู่มือก่อนปิดงาน เพราะจอห์นนี่อาจค้นถูกเล่มแต่ตอบไม่ครบ" : next[data.status];
          result.prepend(part("p",advice,"jq-next"));
          statusLine(note,"ผลนี้บอกว่าค้นเจอเล่มไหน ยังต้องตรวจคำตอบจริง");
          result.focus();
        } catch (err) {
          if (!current()) return;
          const message = {
            400:"ลองปรับคำถามให้ชัดและนำข้อมูลส่วนตัวออก",
            401:"กรุณาเข้าสู่ระบบใหม่เพื่อตรวจสิทธิ์",
            403:"กรุณาตรวจสิทธิ์ผู้ดูแลหลักก่อนทดสอบ",
            409:published ? "คู่มืออาจเปลี่ยนแล้ว กด “ตรวจผลหลังอนุมัติ” อีกครั้งก่อนลองค้น" :
              "ฉบับคู่มือเปลี่ยนหรือยังทดสอบไม่ได้ กด “หาเอกสารประกอบ” เพื่อดูฉบับล่าสุด",
          }[err?.status];
          statusLine(note,message || toolProblem(err),true);
        } finally {
          run.disabled = false;
          if (!published) { aiBusy = false; controls(); }
        }
      }
    }
    function showGuide(guide, cards) {
      clearGuide();
      if (!guide || !["local","ai","fallback"].includes(guide.mode) ||
          !safeNote(guide.message) || !Array.isArray(guide.items) || guide.items.length > 3) return;
      const rows = [];
      for (const item of guide.items) {
        const match = cards.get(item?.id);
        if (!match || match.doc.revision !== item.revision ||
            (!reviewOnly(match.doc) && (match.doc.eligible !== true || match.doc.review_only)) ||
            ![item.reason,item.action].every(safeNote) ||
            typeof item.heading !== "string" || typeof item.excerpt !== "string") return;
        const {doc, card} = match;
        const entry = part("details");
        entry.open = !rows.length;
        const title = (rows.length + 1) + ". " + doc.topic + " · ฉบับ " + doc.revision;
        entry.append(part("summary",title));
        if (reviewOnly(doc)) entry.append(part("small","อ่านเทียบเฉพาะส่วนที่เปิดดูได้","quality-caption"));
        entry.append(part("p", item.reason));
        if (item.heading || item.excerpt) {
          const quote = part("blockquote");
          if (item.heading) quote.append(part("strong", item.heading));
          if (item.excerpt) quote.append(part("span",item.excerpt));
          entry.append(quote);
        }
        entry.append(part("strong", "จุดที่ควรตรวจ"),part("p", item.action));
        const open = command("เปิดคู่มือ", () => {
          if (aiBusy || writing || !evidence.contains(card)) return;
          const more = card.closest(".jq-more-docs");
          if (more) more.open = true;
          card.open = true;
          const summary = card.querySelector("summary");
          summary.focus({preventScroll:true});
          summary.scrollIntoView({block:"start"});
        });
        open.setAttribute("aria-label","เปิดคู่มือ " + mask(title));
        guideTrial(entry,doc,open);
        rows.push(entry);
        const copy = card.querySelector(".jq-copy");
        const text = copy.textContent;
        const phrase = [item.excerpt,item.heading].map(mask).find(s => s && text.includes(s));
        if (phrase) {
          const start = text.indexOf(phrase);
          copy.replaceChildren(text.slice(0,start),part("mark",phrase),text.slice(start + phrase.length));
        }
      }
      const heading = part("div",null,"jq-guide-head");
      heading.append(part("strong", rows.length > 1 ? "คู่มือที่ควรตรวจ" : rows.length ? "เริ่มตรวจจากเล่มนี้" : "ยังไม่ต้องเลือกคู่มือ"),
        part("span", {local:"จากคำค้น", ai:"AI แนะนำ", fallback:"ใช้ผลค้นแทน AI"}[guide.mode], "badge"));
      guideBox.toggleAttribute("data-empty", !rows.length);
      guideBox.append(heading, part("p",guide.message), ...rows);
      guideBox.hidden = false;
    }
    function renderDocuments(data) {
      evidence.replaceChildren();
      const broad = data.guide?.items?.length === 0 && !ticket.editor_target && !targetDoc;
      const visible = broad && data.documents.length > 3 ? 0 : 3;
      sourceHint = broad ? "ถ้ายังไม่ทราบเรื่อง เก็บงานนี้ไว้ก่อนได้โดยไม่ต้องเลือกคู่มือ" :
        data.documents.some(d=>d.eligible && !d.review_only) ? "เปิดคู่มือด้านล่างแล้วเลือก “ใช้เป็นหลักฐาน” เพื่อให้ AI ช่วยร่าง" :
        data.documents.some(reviewOnly) ? "อ่านเทียบได้ หากต้องการให้ AI ร่าง ลองค้นหาคู่มือที่ใช้เป็นหลักฐานได้" :
        "ไม่มีหลักฐานที่ใช้ร่างได้ ลองเปลี่ยนคำค้น หรือกรอกร่างเองเมื่อมีเอกสารยืนยัน";
      const refs = caseSources(reviewGuide(ticket).sample);
      const cards = new Map();
      const more = part("details", null, "jq-more-docs");
      const linked = data.documents.slice(visible).filter(doc => refs.some(s => s.id === doc.id));
      if (data.documents.length > visible) more.append(part("summary", (visible ? "ดูตัวเลือกอื่นอีก " : "ดูผลค้น ") + number(data.documents.length - visible) +
        " ฉบับ" + (linked.length ? " · มีเล่มที่เกี่ยวข้องกับตัวอย่าง " + number(linked.length) + " ฉบับ" : "")));
      for (const [index, doc] of data.documents.entries()) {
        const card = sourceLine(doc);
        cards.set(doc.id,{doc,card});
        const ref = refs.find(s => s.id === doc.id);
        if (ref) card.querySelector("summary").append(part("span",
          ref.revision === doc.revision ? "เกี่ยวข้องกับตัวอย่าง" : "ตัวอย่างอ้างถึงฉบับ " + ref.revision, "badge"));
        const actions = part("div",null,"jq-tools");
        if (doc.eligible && !doc.review_only) {
          const select = command("ใช้เป็นหลักฐาน", () => {
            if (selection.size>=5) return statusLine(aiStatus,"เลือกได้สูงสุด 5 ฉบับ",true);
            selection.set(doc.id,doc);
            card.open = false;
            clearResult();
            controls();
            el("qualityGenerate").focus({preventScroll:true});
            dialog.scrollTop = 0;
            el("qualityScroll").scrollTop = 0;
          });
          select.dataset.selectDoc = String(doc.id);
          actions.append(select);
        }
        if (doc.editable && !doc.review_only && !ticket.editor_target) actions.append(command("แก้บทความนี้", async () => {
          await selectTarget(doc);
          if (targetDoc !== doc) return;
          card.open = false;
          el("qualityFields").scrollIntoView({block:"start"});
        }));
        if (!doc.eligible && !reviewOnly(doc)) actions.append(part("small","ใช้ตรวจเทียบได้เท่านั้น"));
        card.append(actions, card.querySelector(".jq-copy"));
        (index < visible ? evidence : more).append(card);
      }
      if (data.documents.length > visible) evidence.append(more);
      notes(visible ? evidence : more,data.warnings,true);
      if (!reviewGuide(ticket).web) {
        showGuide(data.guide, cards);
        for (const {doc,card} of cards.values()) {
          if (!doc.eligible || doc.review_only || guideBox.querySelector("#qualityTrial-" + doc.id)) continue;
          const test = part("div");
          card.querySelector(".jq-copy").before(test);
          guideTrial(test,doc);
        }
      }
    }
    async function askEditor(name) {
      if (!canPublish || !ticket || aiBusy || writing || stage!=="edit") return;
      const query = queryField.value.trim();
      if (!query) return statusLine(aiStatus,"กรุณาระบุคำค้น",true);
      const suggest = name==="QUALITY_SUGGEST";
      const find = name==="QUALITY_FIND" || suggest;
      if (suggest && (reviewGuide(ticket).web || pendingTarget())) return;
      const args = {query};
      if (find && !reviewGuide(ticket).web) {
        args.review_id = ticket.id;
        args.review_version = ticket.version;
        if (ticket.last_seen) args.review_seen = ticket.last_seen;
      }
      if (ticket.editor_target || targetDoc) args.target_id = ticket.editor_target || targetDoc.id;
      if (!find) {
        if (!selection.size || pendingTarget()) return;
        args.source_ids = [...selection.keys()];
        args.source_revisions = [...selection.values()].map(d=>d.revision);
        const legacy = [...selection.values()].filter(d=>d.review_status === "legacy");
        if (legacy.length) {
          const titles = legacy.map(d=>d.topic+" · ฉบับ "+d.revision).join("\n");
          const check = name === "QUALITY_CHECK";
          const choice = check ? "ยืนยันให้ AI ตรวจ" : "ยืนยันให้ AI ร่าง";
          const message = "คู่มือเหล่านี้ยังไม่ผ่านการอนุมัติ\n\n" + titles +
            "\n\nยืนยันว่าคุณตรวจต้นฉบับแล้ว และอนุญาตให้ Gemini ใช้ข้อความจากคู่มือเหล่านี้เพื่อ" +
            (check ? "ตรวจร่าง" : "ร่างคำตอบ") + "ครั้งนี้หรือไม่ การใช้ AI อาจมีค่าใช้จ่าย";
          if (!await qualityConfirm(message, choice)) return;
          args.confirmed_legacy = legacy.map(d=>d.id);
        }
        if (name==="QUALITY_CHECK") [args.topic,args.content,args.source_ref] = fields.map(f=>f.value.trim());
      }
      aiBusy = true;
      clearResult();
      if (find) { sourceHint = "กำลังหาเอกสารประกอบ…"; clearGuide(); evidence.replaceChildren(); }
      statusLine(aiStatus,suggest ? "กำลังให้ AI ช่วยเลือกคู่มือ…" : find ? "กำลังค้นคู่มือ…" : "กำลังเทียบหลักฐานด้วย Gemini…");
      controls();
      try {
        const data = await tool(name,args);
        if (!data.ok) throw Error();
        if (find) {
          if (args.target_id) {
            const current = data.documents.find(d=>d.id===args.target_id);
            if (!current?.editable || current.revision!==(ticket.editor_revision || targetDoc?.revision)) {
              targetStale = true;
              throw Error("ต้นฉบับเปลี่ยนหรือแก้ไขไม่ได้ กรุณาโหลดฉบับล่าสุด");
            }
            targetDoc = current;
            targetStale = false;
          }
          renderDocuments(data);
          statusLine(aiStatus,data.documents.length ? "พบ " + data.documents.length + " ฉบับ · เป็นเพียงตัวเลือก ไม่ต้องตรวจทุกเล่ม" : "ไม่พบคู่มือที่ตรงคำค้น บางเอกสารอาจอยู่ระหว่างตรวจสอบหรือมีข้อมูลที่ใช้กับ AI ไม่ได้");
          if (suggest && guideBox.hidden) statusLine(aiStatus,"ยังแนะนำคู่มือไม่ได้ ลองระบุชื่อระบบและสิ่งที่ต้องการทราบ",true);
          if (suggest) aiStatus.scrollIntoView({block:"start"});
        } else {
          notes(aiResult,data.warnings,true);
          notes(aiResult,data.findings);
          if (data.draft) {
            aiPreview=data.draft;
            aiResult.append(sourceCard(aiPreview,"ร่างจากหลักฐานที่เลือก"),command("นำร่างไปใช้",async ()=>{
              if (!aiPreview || aiBusy) return;
              if (fields.some(f=>f.value.trim()) && !await qualityConfirm("แทนข้อความในช่องร่างด้วยข้อเสนอของ AI หรือไม่ คุณยังแก้ไขได้ก่อนบันทึก", "แทนข้อความ")) return;
              const proposed = aiPreview;
              fields.forEach((f,i)=>{ f.value=[proposed.topic,proposed.content,proposed.source_ref][i]; });
              clearResult();
              statusLine(aiStatus,"นำร่างไปใส่ในช่องแก้ไขแล้ว กรุณาตรวจเนื้อหาและที่มาก่อนบันทึก");
              controls();
              fields[0].focus();
            },"primary"));
          }
          statusLine(aiStatus,"ตรวจทานผลกับต้นฉบับก่อนเผยแพร่ ยังไม่ได้บันทึกข้อมูล");
          if (aiResult.childElementCount) aiResult.scrollIntoView({block:"start"});
        }
      } catch(err) {
        if (find) { sourceHint = ""; clearGuide(); }
        statusLine(aiStatus,toolProblem(err),true);
        aiStatus.scrollIntoView({block:"nearest"});
      } finally { aiBusy=false; controls(); }
    }
    el("qualityJumpDraft").onclick = () => {
      el("qualityFields").scrollIntoView({block:"start"});
      fields[0].focus({preventScroll:true});
    };
    el("qualityJumpAI").onclick = () => {
      dialog.scrollTop = 0;
      el("qualityScroll").scrollTop = 0;
      const choice = ["qualityVerify","qualityGenerate","qualityFind"].map(id => el(id)).find(node => !node.disabled);
      choice?.focus({preventScroll:true});
    };
    el("qualityFind").onclick=()=>askEditor("QUALITY_FIND");
    el("qualitySuggest").onclick=()=>askEditor("QUALITY_SUGGEST");
    queryField.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();askEditor("QUALITY_FIND");}};
    queryField.oninput=()=>{sourceHint=""; clearGuide(); clearResult(); evidence.replaceChildren(); controls();};
    el("qualityGenerate").onclick=()=>askEditor("QUALITY_GENERATE");
    el("qualityVerify").onclick=()=>askEditor("QUALITY_CHECK");

    const perfDays = el("qualityPerfDays");
    const measured = n => Number.isFinite(n) && n >= 0 ? number(n) : "—";
    function performanceView(data) {
      // Leave unknown diagnostics and all amounts intact if the server wording changes.
      const describe = text => typeof text !== "string" ? text : text
        .replace("พบ HTTP 429 จำนวน ", "ใช้เกินขีดจำกัดของบริการ (429) ")
        .replace("เวลาตอบ P95 เท่ากับ ", "95% ของครั้งที่จับเวลาได้ใช้เวลาไม่เกิน ")
        .replace("เวลา ข้อผิดพลาดและการใช้รุ่นสำรองนับเฉพาะครั้งที่มีข้อมูลการเรียก", "เวลา ปัญหา และการใช้รุ่นสำรอง นับเฉพาะครั้งที่บันทึกผลได้")
        .replace("จำนวนโทเคนและคำค้นรวมเฉพาะครั้งที่มีข้อมูลโทเคน", "ยอดโทเคนและการค้นเว็บรวมเฉพาะครั้งที่มีข้อมูลโทเคน")
        .replace("ตรวจอัตราราคาและข้อมูลโทเคนที่ขาดก่อนประมาณงบหรือเปรียบเทียบต้นทุนระหว่างรุ่น", "ตรวจราคากับปริมาณข้อความที่ AI ใช้ให้ครบ ก่อนเทียบค่าใช้จ่ายแต่ละรุ่น");
      const stats = part("div",null,"jq-grid");
      for (const [title,value] of [
        ["คำถามที่บันทึกไว้", measured(data.questions)],["รวมโดยประมาณ (USD)",usd(data.estimated_usd)],
        ["เฉลี่ยต่อคำถาม (USD)",usd(data.usd_per_question)],["คาดว่าใช้ใน 30 วัน (USD)",usd(data.projected_30d_usd)]
      ]) {
        const stat = part("div",title,"jq-stat");
        stat.append(part("strong",value));
        stats.append(stat);
      }
      perf.replaceChildren(stats);
      if (Array.isArray(data.alerts)) notes(perf,data.alerts.map(describe),true);
      if (data.recommendations?.length) perf.append(part("h4","ข้อเสนอจาก AI · ยังไม่มีการเปลี่ยนรุ่น"));
      for (const item of data.recommendations || []) {
        const advice = part("div",null,"jq-info");
        advice.append(part("strong",item.model),part("p",describe(item.evidence)),part("p",describe(item.suggestion)));
        perf.append(advice);
      }
      perf.append(part("h4",data.models.length ? "เปรียบเทียบการใช้งานแต่ละรุ่น" : "ยังไม่มีข้อมูลการใช้ AI ในช่วงนี้"));
      if (data.models.length) perf.append(part("p","คำถามเดียวอาจใช้หลายรุ่น จึงนำยอดคำถามแต่ละรุ่นมาบวกกันไม่ได้ · — หมายถึงยังไม่มีข้อมูล","quality-caption"));
      const models = part("div",null,"jq-grid");
      for (const row of data.models) {
        const card = part("div",null,"jq-card");
        const values = part("dl",null,"jq-model-list");
        const pair = (a,b)=>measured(a)+" / "+measured(b);
        for (const [name,value] of [
          ["ตอบได้ / คำถามที่ใช้รุ่นนี้",pair(row.answered,row.questions)],
          ["ช่วยได้ / ไม่ช่วย",pair(row.helpful,row.unhelpful)],
          ["ใช้ทั้งหมด / จับเวลาได้ (ครั้ง)",pair(row.calls,row.measured_calls)],
          ["เวลาเฉลี่ย (มิลลิวินาที)",measured(row.avg_ms)],
          ["95% ใช้ไม่เกิน (มิลลิวินาที)",measured(row.p95_ms)],
          ["ไม่สำเร็จ / เกินขีดจำกัด (ครั้ง)",pair(row.failures,row.rate_limited)],
          ["ใช้เป็นรุ่นสำรอง (ครั้ง)",measured(row.fallbacks)],
          ["โทเคนรวม / ค้นเว็บ (ครั้ง)",pair(row.total,row.searches)],
          ["มีข้อมูลโทเคน / ขาดราคา (ครั้ง)",pair(row.token_calls,row.unpriced_calls)],
          ["ค่าใช้จ่ายโดยประมาณ (USD)",usd(row.estimated_usd)]
        ]) values.append(part("dt",name),part("dd",value));
        card.append(part("h4",row.model),values);
        models.append(card);
      }
      const explanation = part("details");
      explanation.append(part("summary","วิธีอ่านตัวเลขและคิดค่าใช้จ่าย"),
        part("p","1,000 มิลลิวินาทีเท่ากับ 1 วินาที · เวลา 95% คือเวลาที่ 95 จาก 100 ครั้งใช้ไม่เกินค่านี้","quality-caption"),
        part("p","โทเคนเป็นหน่วยวัดปริมาณข้อมูลที่ AI รับและสร้าง ส่วนการค้นเว็บนับเป็นครั้ง","quality-caption"),
        part("p","จำนวนครั้งที่เกินขีดจำกัดของบริการ (429) รวมอยู่ในยอดที่ไม่สำเร็จแล้ว","quality-caption"),
        part("p",data.note,"quality-caption"));
      perf.append(models, explanation);
    }
    async function measure(optimize) {
      if (!canPublish || perfBusy) return;
      const days = Number(perfDays.value), epoch = toolEpoch;
      const controls = [perfDays,el("qualityMeasure"),el("qualityOptimize")];
      perfBusy = true;
      controls.forEach(f=>f.disabled=true);
      statusLine(perfStatus,optimize ? "กำลังประเมินความคุ้มค่าด้วย Gemini…" : "กำลังอ่านสถิติ…");
      try {
        const data = await tool(optimize?"QUALITY_OPTIMIZE":"QUALITY_PERFORMANCE",{days});
        if (epoch!==toolEpoch || !canPublish) return;
        if (!data.ok || data.days!==days || !Array.isArray(data.models)) throw Error();
        performanceView(data);
        statusLine(perfStatus,"ย้อนหลัง " + days + " วัน · ประเมินจากยอดที่บันทึกไว้ก่อนหักส่วนลด ไม่รวมค่าวิเคราะห์รายงาน");
      } catch (err) {
        if (epoch===toolEpoch) statusLine(perfStatus,toolProblem(err),true);
      } finally { perfBusy=false; controls.forEach(f=>f.disabled=false); }
    }
    perfDays.onchange=()=>{ perf.replaceChildren(); perfStatus.textContent=""; };
    el("qualityMeasure").onclick=()=>measure(false);
    el("qualityOptimize").onclick=()=>measure(true);

    function renderQueue(count, ranked) {
      highlights(count);
      const empty = count === 0 && el("qualityStatus").value === "open";
      el("qualityEmpty").hidden = !empty;
      const end = offset + rows.length;
      const range = count ? `แสดง ${number(offset + 1)}–${number(end)} จาก ${number(count)} หัวข้อ` : "";
      el("qualityScope").textContent = range + (ranked ? " · เรียงงานที่ยังเปิดตามความสำคัญเฉพาะหน้านี้" : "");
      el("qualityItems").innerHTML = rows.map((row, index) => {
        const tip = recommendation(row);
        const guide = reviewGuide(row);
        const priority = tip?.priority === "high" ? "danger" : tip?.priority === "medium" ? "warning" : "";
        const tag = guide.key === "conflict" ? "danger" : ["unclear","service"].includes(guide.key) ? "warning" : "";
        const source = row.status === "approved"
          ? (row.editor_target ? " · บันทึกลงคู่มือเลขที่ " + number(row.editor_target) : " · เพิ่มหัวข้อในคลังแล้ว")
          : /^\d+$/.test(String(row.source_id)) && Number(row.revision) > 0
          ? ` · คู่มือต้นทาง #${number(row.source_id)} ฉบับ ${number(row.revision)}` : "";
        const name = escapeHtml(mask(row.topic));
        const label = editable(row) ? (row.status === "draft" ? "ตรวจฉบับร่าง" : "ทบทวน") : "ดูรายละเอียด";
        const reviewFirst = row.status === "open" && (guide.web || ["service","unclear","resolved"].includes(guide.key));
        const searchLabel = guide.web ? "ร่างและตรวจด้วย AI" : "ค้นคู่มือและลองถาม";
        const shortcut = canPublish && row.status === "approved"
          ? `<button type="button" class="button primary" data-published-index="${index}" aria-label="ตรวจผลหลังอนุมัติ ${name}">ตรวจผลหลังอนุมัติ</button>`
          : canPublish && editable(row) ? `<button class="button ${reviewFirst ? "ghost" : "primary"}" type="button" data-assist-index="${index}" aria-label="${searchLabel} ${name}">${searchLabel}</button>` : "";
        const retire = unlinkedIssue(row);
        return `<article class="quality-row">
          <div>
            <div class="quality-tags">
              ${tip ? `<span class="badge ${priority}">${priorities[tip.priority]}</span>` : ""}
              <span class="badge ${tag}">${escapeHtml(editable(row) || guide.sample || guide.manual ? guide.label : reasons[row.reason] || "รอตรวจสอบ")}</span>
              <small>${escapeHtml(labels[row.status])} · ${number(row.count)} ครั้ง</small>
            </div>
            <h4>${name} <span class="quality-intent">· ${escapeHtml(mask(row.intent))}</span></h4>
            ${editable(row) ? `<p class="jq-case-next">${escapeHtml(guide.action)}</p>` : ""}
            ${retire ? '<p class="jq-retire">ไม่มีตัวอย่างหรือร่าง ถ้าตามเรื่องต่อไม่ได้ ปิดเพื่อรอคำถามใหม่ได้</p>' : ""}
            <small>${!guide.manual && guide.key !== "service" && !guide.sample && editable(row) ? escapeHtml(reasons[row.reason] || "รอตรวจ") + " · " : ""}พบล่าสุด ${escapeHtml(formatDate(row.last_seen))}${source}</small>
            ${tip && !guide.sample && guide.key !== "service" ? `<details class="jq-suggestion"><summary>ดูคำแนะนำ</summary><p class="quality-suggestion">${escapeHtml(mask(tip.action))}</p></details>` : ""}
          </div>
          ${shortcut}
          ${retire ? `<button class="button ghost" type="button" data-retire-index="${index}" aria-label="ปิดเพื่อรอคำถามใหม่ ${name}">ปิดเพื่อรอคำถามใหม่</button>` : ""}
          <button class="button ${reviewFirst ? "primary" : "ghost"}" type="button" data-review-index="${index}" aria-label="${label} ${name}">${label}</button>
        </article>`;
      }).join("") || (empty ? "" : '<p class="empty">ยังไม่มีหัวข้อในสถานะนี้</p>');
      el("qualityPrev").disabled = offset === 0;
      el("qualityNext").disabled = end >= count;
      el("qualityPrev").parentElement.hidden = count <= limit;
    }

    async function load(message = "", receipt = null) {
      if (writing || dialog.open || libraryBusy || (perfBusy && !message) || audit.busy) return;
      const current = ++sequence;
      const info = el("qualityNotice");
      const report = el("qualityReport");
      const params = { days: el("qualityDays").value, status: el("qualityStatus").value, limit, offset };
      report.hidden = true;
      rows = [];
      canPublish = false;
      info.hidden = false;
      info.className = "notice";
      info.textContent = "กำลังโหลดผลประเมินและรายการทบทวน…";
      try {
        const data = await api("quality", { params });
        if (current !== sequence) return;
        if (!data.ok || !data.metrics || !Array.isArray(data.models) || !Array.isArray(data.items) ||
            !Number.isSafeInteger(data.count) || data.count < 0) throw Error("invalid report");
        if (offset && offset >= data.count) {
          offset = Math.max(0, Math.floor((data.count - 1) / limit) * limit);
          return load(message,receipt);
        }
        rows = data.items;
        canPublish = data.can_publish === true;
        analysisAccess(canPublish);
        const summary = data.learning?.days === Number(params.days) ? data.learning : null;
        renderMetrics(data, summary);
        renderLearning(summary);
        renderQueue(data.count, rankPage(summary?.ranked_ids));
        info.textContent = message;
        info.hidden = !message;
        report.hidden = false;
        if (receipt && canPublish) void showReceipt(receipt,info,current);
      } catch {
        if (current !== sequence) return;
        analysisAccess(false);
        info.className = "notice error";
        info.textContent = (message ? message + " · " : "") + "ยังเปิดรายงานไม่ได้ กรุณาตรวจสิทธิ์แล้วกดอัปเดตข้อมูลอีกครั้ง";
      }
    }

    const uncertain = new WeakSet();
    const modified = () => Boolean(targetDoc && targetDoc.id !== ticket.editor_target) || fields.some((node, i) => node.value !== draft(ticket)[i]);
    function controls() {
      if (!ticket) return;
      const dirty = modified();
      const edit = stage === "edit";
      const busy = writing || aiBusy;
      const publish = stage === "approve";
      const decision = publish || stage === "dismiss";
      const stored = ticket.status === "draft" && draft(ticket).every((value) => value.trim());
      el("qualityCase").hidden = decision || !el("qualityCaseBody").childElementCount;
      const guide = reviewGuide(ticket);
      el("qualityCaseTry").hidden = !edit || !canPublish || dirty || !!guide.web;
      el("qualityCaseTry").disabled = busy;
      el("qualityAdvice").hidden = !edit || !recommendation(ticket) || guide.key === "service";
      el("qualityAction").hidden = !!guide.sample;
      el("qualityFields").hidden = !edit;
      el("qualityPreview").hidden = edit || !ticket.draft_topic;
      el("qualityDismiss").hidden = !edit;
      el("qualityDismiss").textContent = unlinkedIssue(ticket) ? "ปิดเพื่อรอคำถามใหม่" : "ปิดงานนี้";
      el("qualitySave").hidden = !edit;
      el("qualityReview").hidden = !edit || !canPublish || !stored;
      el("qualityCommit").hidden = !decision;
      el("qualityClose").textContent = decision ? "ย้อนกลับ" : edit && !dirty ? "เก็บไว้ก่อน" : "กลับ";
      el("qualityClose").disabled = busy;
      el("qualityExit").disabled = busy;
      el("qualityExit").textContent = decision ? "ย้อนกลับ" : "ปิด";
      el("qualityExit").setAttribute("aria-label", decision ? "ย้อนกลับไปแก้ไข" : "ปิดหน้าทบทวน");
      el("qualityDismiss").disabled = busy || dirty || !!ticket.editor_target && !canPublish;
      el("qualitySave").disabled = busy || !dirty || pendingTarget();
      el("qualitySave").className = "button " + (stored && !dirty && canPublish ? "ghost" : "primary");
      el("qualityReview").disabled = busy || dirty || pendingTarget();
      fields.forEach((node) => { node.disabled = busy || pendingTarget(); });
      assistControls(edit,publish);
      reviewDestination(edit,publish);
      const commit = el("qualityCommit");
      commit.className = "button " + (publish ? "primary" : "danger");
      commit.disabled = busy || !decision || (publish && (pendingTarget() || uncertain.has(ticket)));
      commit.textContent = publish ? (targetDoc ? "ยืนยันแก้บทความเดิม" : "ยืนยันเผยแพร่หัวข้อใหม่") : "ยืนยันปิดรายการ";
      el("qualityStage").textContent = labels[ticket.status] + (publish ? " · รอยืนยัน" : "");
      el("qualityTitle").textContent = publish ? "ตรวจเนื้อหาก่อนเผยแพร่" :
        stage === "dismiss" ? "ปิดรายการนี้หรือไม่" : edit ? "ทบทวนหัวข้อ" : "รายละเอียดการทบทวน";
      el("qualityHint").textContent = writing ? "กำลังบันทึก…" :
        publish && targetDoc ? "ระบบจะเก็บฉบับเดิมไว้ในประวัติ แล้วบันทึกฉบับที่ตรวจลงคลังคู่มือให้ทันที" :
        publish ? "เมื่อยืนยัน ระบบจะเพิ่มหัวข้อใหม่นี้ในคลังความรู้ที่จอห์นนี่ใช้ตอบพนักงาน" :
        stage === "dismiss" ? "ยืนยันเพื่อนำงานนี้ออกจากคิวและเก็บประวัติ" :
        !edit ? (ticket.status === "approved" ? "ไม่ต้องคัดลอกลงตารางอีก เปิดคลังคู่มือเพื่อดูฉบับปัจจุบันได้" :
          ticket.status === "dismissed" ? "ปิดงานแล้ว" : "ผู้ดูแลหลักเป็นผู้ตรวจและอนุมัติร่างนี้") :
        dirty ? "บันทึกร่างก่อนเผยแพร่หรือปิดรายการ" :
        canPublish ? (stored ? "บันทึกร่างแล้ว ตรวจเนื้อหาอีกครั้งก่อนเผยแพร่" :
          guide.key === "unclear" || guide.key === "service" ? "เก็บไว้ก่อน งานจะยังอยู่ในคิวเดิม" :
          "บันทึกร่างเพื่อกลับมาตรวจและเผยแพร่ภายหลัง") : "คุณบันทึกฉบับร่างได้ ผู้ดูแลหลักเป็นผู้อนุมัติการเผยแพร่";
    }

    function showProblem(text) {
      const problem = el("qualityProblem");
      problem.textContent = text;
      problem.hidden = !text;
      if (text) problem.scrollIntoView({ block: "nearest" });
    }
    function uncertainReceipt() {
      showProblem("ยังยืนยันผลไม่ได้ คำขออาจบันทึกแล้ว กรุณาตรวจสถานะล่าสุดก่อนอนุมัติอีกครั้ง");
      el("qualityProblem").append(command("โหลดสถานะล่าสุด", async () => {
        if (writing || !ticket || !uncertain.has(ticket)) return;
        dialog.close();
        resetAssistant();
        ticket = null;
        offset = 0;
        el("qualityStatus").value = "all";
        await load("ตรวจรายการในทุกสถานะ หากอนุมัติแล้วให้กด “ตรวจผลหลังอนุมัติ” โดยไม่ต้องอนุมัติซ้ำ");
      }));
    }
    function changeStage(next) {
      stage = next;
      showProblem("");
      controls();
      dialog.scrollTop = 0;
      el("qualityScroll").scrollTop = 0;
      if (dialog.open) el("qualityClose").focus({ preventScroll: true });
      if (next === "approve" && uncertain.has(ticket)) uncertainReceipt();
    }
    function open(row, findEvidence = false) {
      if (!row || dialog.open || writing || libraryBusy || audit.busy || !Object.hasOwn(labels, row.status) ||
          !Number.isSafeInteger(row.version) || row.version < 1) return;
      resetAssistant();
      ticket = row;
      compareGeneration++;
      publicationEpoch++;
      checkPublished.disabled = false;
      publication.hidden = true;
      publicationTrial.replaceChildren();
      el("qualityPublicationStatus").replaceChildren();
      el("qualityCompareApproved").disabled = false;
      el("qualityCompared").replaceChildren();
      queryField.value = String(row.topic || "").slice(0,160);
      queryExamples(row);
      el("qualityContext").textContent = mask(`${row.topic} · ${row.intent}`);
      renderCase(row);
      const tip = recommendation(row);
      el("qualityWhy").textContent = mask(tip?.why);
      el("qualityAction").textContent = mask(tip?.action);
      el("qualityCheck").textContent = mask(tip?.check);
      const values = draft(row);
      fields.forEach((node, i) => { node.value = values[i]; });
      el("qualitySavedTitle").textContent = values[0];
      el("qualitySavedContent").textContent = values[1];
      el("qualitySavedSource").textContent = "แหล่งอ้างอิง · " + values[2];
      changeStage(editable(row) && (canPublish || !row.editor_target) ? "edit" : "view");
      dialog.showModal();
      el("qualityExit").focus({preventScroll:true});
      el("qualityScroll").scrollTop = 0;
      if ((row.editor_target || findEvidence) && canPublish && stage === "edit") void askEditor("QUALITY_FIND");
    }
    async function close() {
      if (writing || aiBusy || !ticket) return;
      if (stage === "approve" || stage === "dismiss") return changeStage("edit");
      if (stage === "edit" && modified() && !await qualityConfirm("ทิ้งการแก้ไขที่ยังไม่ได้บันทึกหรือไม่ เมื่อปิดแล้วจะกู้ข้อความที่เพิ่งแก้คืนไม่ได้", "ทิ้งการแก้ไข")) return;
      dialog.close();
      resetAssistant();
      ticket = null;
    }

    async function submit() {
      if (aiBusy || writing || !ticket || !editable(ticket) || !dialog.open || stage === "view") return;
      const payload = { id: ticket.id, version: ticket.version };
      let done = "";
      let receipt = null;
      if (stage === "edit") {
        if (!modified() || pendingTarget()) return;
        for (const field of fields) {
          const value = field.value.trim();
          if (value !== mask(value) || value.length < field.minLength || value.length > field.maxLength) {
            field.focus();
            return showProblem(`กรุณากรอก ${field.minLength}–${field.maxLength} อักขระ และงดรหัสผู้ใช้ LINE`);
          }
        }
        payload.action = targetDoc ? "QUALITY_UPDATE_DRAFT" : "QUALITY_DRAFT";
        [payload.topic, payload.content, payload.source_ref] = fields.map((node) => node.value.trim());
        done = "บันทึกฉบับร่างแล้ว ยังไม่ได้เผยแพร่";
      } else if (stage === "approve" && canPublish && !modified() && ticket.status === "draft") {
        if (pendingTarget() || uncertain.has(ticket)) return;
        payload.action = targetDoc ? "QUALITY_UPDATE_APPROVE" : "QUALITY_APPROVE";
        payload.confirm = targetDoc ? "UPDATE_KNOWLEDGE" : "APPROVE_KNOWLEDGE";
        done = targetDoc ? "บันทึกบทความฉบับใหม่แล้ว" : "เพิ่มหัวข้อใหม่ในคลังความรู้แล้ว";
      } else if (stage === "dismiss" && !modified()) {
        payload.action = ticket.editor_target ? "QUALITY_UPDATE_DISMISS" : "QUALITY_DISMISS";
        if (ticket.editor_target) {
          if (!canPublish) return;
          payload.target = ticket.editor_target;
          payload.revision = ticket.editor_revision;
          payload.request_id = crypto.randomUUID();
        }
        if (ticket.status === "open") {
          if (!ticket.last_seen || !Number.isSafeInteger(ticket.count) || ticket.count < 1 || ticket.editor_target) {
            return showProblem("ยังตรวจสอบข้อมูลล่าสุดไม่ได้ ให้อัปเดตงานทบทวนก่อนปิด");
          }
          payload.last_seen = ticket.last_seen;
          payload.count = ticket.count;
        }
        payload.confirm = "DISMISS_QUALITY";
        done = "ปิดงานแล้ว ดูประวัติได้ที่ “ปิดแล้ว” หากพบปัญหาเดิมอีก จะเปิดเป็นงานใหม่";
      } else return;
      if (targetDoc && stage !== "dismiss") {
        if (!canPublish) return;
        payload.target = targetDoc.id;
        payload.revision = targetDoc.revision;
        payload.request_id = crypto.randomUUID();
      }
      writing = true;
      showProblem("");
      controls();
      try {
        const result = payload.target ? await api("action",{method:"POST",body:payload}) : await action(payload);
        if (result.ok !== true || result.id !== ticket.id) throw Error("no confirmation");
        if (stage === "dismiss" && result.status !== "dismissed") throw Error("no confirmation");
        if (stage === "approve") {
          if (result.status !== "approved" || result.version !== ticket.version + 1 ||
              !positiveId(result.knowledge_id) || (targetDoc &&
                (result.knowledge_id !== targetDoc.id || result.target !== targetDoc.id ||
                 result.revision !== targetDoc.revision + 1))) throw Error("no confirmation");
          receipt = {...ticket,status:"approved",version:result.version,knowledge_id:result.knowledge_id,review_case:null};
          done = "อนุมัติและบันทึกลงคลังคู่มือแล้ว · คู่มือเลขที่ " + result.knowledge_id +
            (targetDoc ? " · " + describeChanges(targetDoc, {topic:ticket.draft_topic,content:ticket.draft_content,source_ref:ticket.source_ref}) : " · เพิ่มหัวข้อใหม่") +
            " ดูย้อนหลังได้ที่งานทบทวน เลือกสถานะ “อนุมัติแล้ว”";
        }
        dialog.close();
        resetAssistant();
        ticket = null;
        state.loaded.delete("audit");
      } catch (error) {
        if (stage === "approve" && (!error.status || error.status >= 500)) {
          uncertain.add(ticket);
          uncertainReceipt();
        } else if (stage === "dismiss" && ticket.status === "open" && error.status === 409) {
          showProblem("ยังไม่ปิดงาน อาจมีคำถามเพิ่มหรือแอดมินกำลังตรวจงานนี้ กรุณาปิดหน้าต่างแล้วโหลดใหม่เพื่อดูข้อมูลล่าสุด");
        } else if (error.status === 503) {
          showProblem("ยังยืนยันผลไม่ได้ ระบบไม่พร้อมชั่วคราว เก็บข้อความไว้ก่อน แล้วอัปเดตข้อมูลงานทบทวนเพื่อตรวจสถานะก่อนกดซ้ำ");
        } else if (/^[ก-๙]/.test(error.message)) {
          showProblem(mask(error.message).slice(0, 280));
        } else if (/duplicate|exists/i.test(error.message)) {
          showProblem("มีหัวข้อนี้แล้ว กรุณาตรวจหัวข้อเดิมก่อนเพิ่มหัวข้อใหม่");
        } else {
          showProblem("ยังยืนยันการบันทึกไม่ได้ กรุณาเก็บข้อความที่แก้ไขไว้แล้วปิดหน้าต่างและรีเฟรชเพื่อตรวจรุ่นล่าสุด");
        }
        return;
      } finally {
        writing = false;
        controls();
      }
      await load(done,receipt);
    }
    el("qualityRefresh").onclick = () => load();
    el("qualityDays").onchange = () => load();
    el("qualityStatus").onchange = () => { offset = 0; load(); };
    el("qualityClosedHistory").onclick = async () => {
      if (dialog.open || writing || libraryBusy || perfBusy || audit.busy) return;
      el("qualityStatus").value = "dismissed";
      offset = 0;
      await load();
      el("qualityStatus").focus();
    };
    el("qualityPrev").onclick = () => { offset = Math.max(0, offset - limit); load(); };
    el("qualityNext").onclick = () => { offset += limit; load(); };
    el("qualityItems").onclick = (event) => {
      const check = event.target.closest("[data-published-index]");
      if (check && canPublish && !dialog.open) {
        const row = rows[Number(check.dataset.publishedIndex)];
        if (row?.status !== "approved") return;
        open(row);
        if (dialog.open && ticket === row) checkPublished.click();
        return;
      }
      const retire = event.target.closest("[data-retire-index]");
      if (retire) {
        const row = rows[Number(retire.dataset.retireIndex)];
        if (!row || !unlinkedIssue(row) || dialog.open) return;
        open(row);
        if (dialog.open && ticket === row && stage === "edit") changeStage("dismiss");
        return;
      }
      const assist = event.target.closest("[data-assist-index]");
      if (assist && canPublish) return open(rows[Number(assist.dataset.assistIndex)],true);
      const button = event.target.closest("[data-review-index]");
      if (button) open(rows[Number(button.dataset.reviewIndex)]);
    };
    dialog.oncancel = (event) => { event.preventDefault(); close(); };
    el("qualityClose").onclick = close;
    el("qualityExit").onclick = close;
    el("qualityCaseTry").onclick = async () => {
      if (!ticket || stage !== "edit" || !canPublish || modified() || writing || aiBusy) return;
      await close();
      if (!dialog.open) showTab("Lookup");
    };
    el("qualityFields").oninput = () => { clearResult(); controls(); };
    el("qualitySave").onclick = submit;
    el("qualityCommit").onclick = submit;
    el("qualityReview").onclick = () => changeStage("approve");
    el("qualityDismiss").onclick = () => changeStage("dismiss");
    return () => load();
  }
  let refreshQuality;

  const loaders = {
    quality: () => (refreshQuality ??= createQualityView())(),
    overview: loadOverview,
    storage: loadStorage,
    retention: loadRetention,
    line: loadLine,
    richmenu: loadRichMenu,
    health: loadHealth,
    audit: loadAudit,
  };
  async function showView(name, force = false) {
    if (!loaders[name]) return;
    state.active = name;
    el("pageTitle").textContent = titles[name];
    document.querySelectorAll("[data-panel]").forEach((panel) => {
      const active = panel.dataset.panel === name;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
    document
      .querySelectorAll("[data-view]")
      .forEach((button) =>
        button.classList.toggle("is-active", button.dataset.view === name),
      );
    document.querySelector(".sidebar").classList.remove("is-open");
    try {
      await loaders[name](force);
    } catch (error) {
      notice(error.message || "โหลดข้อมูลไม่สำเร็จ", "error");
      setGlobalStatus(false, "โหลดข้อมูลไม่สำเร็จ");
    }
  }

  function confirmAction({ title, message, phrase = "" }) {
    return new Promise((resolve) => {
      const dialog = el("confirmDialog"),
        input = el("confirmPhraseInput"),
        wrap = el("confirmPhraseWrap");
      el("confirmTitle").textContent = title;
      el("confirmMessage").textContent = message;
      wrap.hidden = !phrase;
      input.value = "";
      input.placeholder = phrase;
      const close = () => {
        dialog.removeEventListener("close", close);
        resolve(
          dialog.returnValue === "confirm" &&
            (!phrase || input.value.trim() === phrase),
        );
      };
      dialog.addEventListener("close", close);
      dialog.showModal();
    });
  }

  async function action(body, timeout) {
    return api("action", {
      method: "POST",
      body: { ...body, request_id: requestId(body.action.toLowerCase()) },
      timeout,
    });
  }

  async function toggleHold(button) {
    const hold = button.dataset.hold === "true",
      caseId = button.dataset.caseId;
    const reason = hold
      ? window.prompt("ระบุเหตุผลที่เปิด Legal Hold")?.trim()
      : window.prompt("ระบุเหตุผลที่ปลด Legal Hold")?.trim();
    if (!reason) return;
    const ok = await confirmAction({
      title: hold ? "เปิด Legal Hold" : "ปลด Legal Hold",
      message: `ยืนยันการเปลี่ยนสถานะเคสนี้หรือไม่? เหตุผล: ${reason}`,
    });
    if (!ok) return;
    button.disabled = true;
    try {
      await action({
        action: "SET_LEGAL_HOLD",
        case_id: caseId,
        hold,
        reason,
        confirm: true,
      });
      state.loaded.delete("retention");
      state.loaded.delete("overview");
      await loadRetention(true);
      notice("อัปเดต Legal Hold และบันทึก Audit แล้ว");
    } catch (error) {
      notice(error.message, "error");
    } finally {
      button.disabled = false;
    }
  }

  async function runDryRun() {
    const ok = await confirmAction({
      title: "ทดลอง Storage Dry Run",
      message: "ระบบจะค้นหาและคำนวณไฟล์ถึงกำหนด แต่จะไม่ลบไฟล์จริง",
    });
    if (!ok) return;
    const button = el("runDryRunButton");
    button.disabled = true;
    try {
      const result = await action({
        action: "RUN_STORAGE_DRY_RUN",
        confirm: true,
      });
      notice(
        `Dry Run สำเร็จ: ${result.due_items} ไฟล์ รวม ${formatBytes(result.due_bytes)}`,
      );
      state.loaded.delete("retention");
      state.loaded.delete("overview");
      await loadRetention(true);
    } catch (error) {
      notice(error.message, "error");
    } finally {
      button.disabled = false;
    }
  }

  const actionValue = (action) =>
    action?.uri || action?.text || action?.data || "";
  const areaBounds = (index, height) => {
    const col = index % 3,
      row = Math.floor(index / 3);
    const x = Math.floor((2500 * col) / 3),
      nextX = Math.floor((2500 * (col + 1)) / 3);
    const y = Math.floor((height * row) / 3),
      nextY = Math.floor((height * (row + 1)) / 3);
    return { x, y, width: nextX - x, height: nextY - y };
  };

  function actionSummary(action) {
    if (!action) return "ไม่ทำงาน";
    if (action.type === "uri") return `ลิงก์: ${action.label || "เปิด URL"}`;
    if (action.type === "message") return `ข้อความ: ${action.text || "—"}`;
    if (action.type === "postback")
      return `Postback: ${action.label || action.data || "—"}`;
    if (action.type === "richmenuswitch")
      return `สลับไป ${action.richMenuAliasId || "—"}`;
    return action.type;
  }

  function syncPageFields() {
    const page = state.menuPages[state.menuPageIndex];
    page.name = el("menuPageName").value.trim();
    page.chatBarText = el("menuChatBar").value.trim();
    page.page_key = el("menuPageKey").value.trim();
    page.alias_id = el("menuAlias").value.trim();
    page.height = Number(el("menuHeight").value);
  }

  function renderMenuTabs() {
    const selectedDefault = el("menuDefaultPage").value;
    const tabs = state.menuPages
      .map(
        (page, index) =>
          `<button class="page-tab ${index === state.menuPageIndex ? "is-active" : ""}" type="button" data-menu-page="${index}" role="tab" aria-selected="${index === state.menuPageIndex}">หน้า ${index + 1}: ${escapeHtml(page.name)}</button>`,
      )
      .join("");
    el("menuPageTabs").innerHTML = tabs;
    el("previewPageTabs").innerHTML = state.menuPages
      .map(
        (page, index) =>
          `<button class="page-tab ${index === state.previewPageIndex ? "is-active" : ""}" type="button" data-preview-page="${index}">หน้า ${index + 1}</button>`,
      )
      .join("");
    el("menuActionTarget").innerHTML = state.menuPages
      .map(
        (page, index) =>
          `<option value="${escapeHtml(page.alias_id)}">หน้า ${index + 1}: ${escapeHtml(page.alias_id)}</option>`,
      )
      .join("");
    el("menuDefaultPage").innerHTML = state.menuPages
      .map(
        (page, index) =>
          `<option value="${escapeHtml(page.page_key)}">หน้า ${index + 1}: ${escapeHtml(page.page_key)}</option>`,
      )
      .join("");
    el("menuDefaultPage").value = state.menuPages.some(
      (page) => page.page_key === selectedDefault,
    )
      ? selectedDefault
      : state.menuPages[0].page_key;
  }

  function renderActionEditor() {
    const action =
      state.menuPages[state.menuPageIndex].actions[state.menuAreaIndex];
    const type = action?.type || "none";
    el("menuActionLegend").textContent = `ปุ่มที่ ${state.menuAreaIndex + 1}`;
    el("menuActionType").value = type;
    el("menuActionLabel").value = action?.label || "";
    el("menuActionValue").value = actionValue(action);
    el("menuActionValue").maxLength = type === "uri" ? 1000 : 300;
    el("menuActionTargetWrap").hidden = type !== "richmenuswitch";
    el("menuActionValueWrap").hidden =
      type === "none" || type === "richmenuswitch";
    if (type === "richmenuswitch")
      el("menuActionTarget").value =
        action.richMenuAliasId ||
        state.menuPages[1 - state.menuPageIndex].alias_id;
  }

  function renderMenuBuilder() {
    const page = state.menuPages[state.menuPageIndex];
    el("menuPageHeading").textContent =
      `ตั้งค่าหน้า ${state.menuPageIndex + 1}`;
    el("menuPageName").value = page.name;
    el("menuChatBar").value = page.chatBarText;
    el("menuPageKey").value = page.page_key;
    el("menuAlias").value = page.alias_id;
    el("menuHeight").value = String(page.height);
    el("menuImage").value = "";
    el("menuPageStatus").textContent = page.file
      ? page.usesProductionImage
        ? `ใช้ภาพ Production เดิม · ${formatBytes(page.file.size)}`
        : `${page.file.name} · ${formatBytes(page.file.size)}`
      : "ยังไม่เลือกภาพ";
    el("menuAreaGrid").innerHTML = page.actions
      .map(
        (action, index) =>
          `<button class="area-button ${index === state.menuAreaIndex ? "is-active" : ""}" type="button" data-menu-area="${index}"><strong>${index + 1}</strong><small>${escapeHtml(actionSummary(action))}</small></button>`,
      )
      .join("");
    el("menuAreas").value = JSON.stringify(
      menuConfigForPage(page).areas,
      null,
      2,
    );
    renderMenuTabs();
    renderActionEditor();
    previewMenu();
  }

  function updateCurrentAction({ render = true } = {}) {
    const type = el("menuActionType").value;
    let next = null;
    const label = el("menuActionLabel").value.trim();
    const value = el("menuActionValue").value.trim();
    if (type === "uri") next = { type, label, uri: value };
    if (type === "message") next = { type, label, text: value };
    if (type === "postback")
      next = { type, label, data: value, displayText: label || undefined };
    if (type === "richmenuswitch")
      next = {
        type,
        label,
        richMenuAliasId: el("menuActionTarget").value,
        data: `switch_to_${el("menuActionTarget").value.replace(/[^a-z0-9]/gi, "_")}`,
      };
    state.menuPages[state.menuPageIndex].actions[state.menuAreaIndex] = next;
    if (render) {
      renderMenuBuilder();
      return;
    }
    const summary = el("menuAreaGrid").querySelector(
      `[data-menu-area="${state.menuAreaIndex}"] small`,
    );
    if (summary) summary.textContent = actionSummary(next);
    el("menuAreas").value = JSON.stringify(
      menuConfigForPage(state.menuPages[state.menuPageIndex]).areas,
      null,
      2,
    );
    previewMenu();
  }

  function menuConfigForPage(page) {
    return {
      size: { width: 2500, height: page.height },
      selected: true,
      name: page.name,
      chatBarText: page.chatBarText,
      areas: page.actions
        .map((action, index) =>
          action ? { bounds: areaBounds(index, page.height), action } : null,
        )
        .filter(Boolean),
    };
  }

  function previewMenu() {
    const page = state.menuPages[state.previewPageIndex],
      preview = el("menuPreview"),
      configValue = menuConfigForPage(page);
    preview.style.aspectRatio = `2500/${page.height}`;
    if (!page.objectUrl)
      preview.innerHTML =
        '<div class="preview-empty">เลือกภาพของหน้านี้เพื่อดู Preview</div>';
    else
      preview.innerHTML =
        `<img src="${page.objectUrl}" alt="Preview ${escapeHtml(page.name)}">` +
        page.actions
          .map((action, index) =>
            action
              ? `<button type="button" class="preview-area" data-preview-action="${index}" style="left:${areaBounds(index, page.height).x / 25}%;top:${(areaBounds(index, page.height).y / page.height) * 100}%;width:${areaBounds(index, page.height).width / 25}%;height:${(areaBounds(index, page.height).height / page.height) * 100}%" aria-label="${escapeHtml(action.label || `ปุ่ม ${index + 1}`)}">${index + 1}<br>${escapeHtml(action.label || action.type)}</button>`
              : "",
          )
          .join("");
    el("menuAreas").value = JSON.stringify(
      menuConfigForPage(state.menuPages[state.menuPageIndex]).areas,
      null,
      2,
    );
    renderMenuTabs();
  }

  function simulatePreview(index) {
    const action = state.menuPages[state.previewPageIndex].actions[index];
    if (!action) return;
    if (action.type === "richmenuswitch") {
      const target = state.menuPages.findIndex(
        (page) => page.alias_id === action.richMenuAliasId,
      );
      if (target >= 0) {
        state.previewPageIndex = target;
        el("previewActionResult").textContent =
          `จำลองการสลับไปหน้า ${target + 1} (${action.richMenuAliasId})`;
        previewMenu();
        return;
      }
    }
    const descriptions = {
      uri: `จะเปิดลิงก์ ${action.uri}`,
      message: `จะส่งข้อความ “${action.text}”`,
      postback: `จะส่ง Postback “${action.data}”`,
    };
    el("previewActionResult").textContent =
      descriptions[action.type] || actionSummary(action);
  }

  async function uploadMenuImage(file) {
    const form = new FormData();
    form.append("action", "UPLOAD_RICH_MENU_IMAGE");
    form.append("request_id", requestId("richmenu-upload"));
    form.append("file", file);
    return api("action", {
      method: "POST",
      body: form,
      timeout: Number(config.richMenuTimeoutMs) || 30000,
    });
  }

  function imageDimensions(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () =>
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () =>
        reject(new Error("อ่านขนาดภาพ Rich Menu ไม่สำเร็จ"));
      image.src = url;
    });
  }

  async function saveDraft(event) {
    event.preventDefault();
    syncPageFields();
    const missing = state.menuPages.findIndex((page) => !page.file);
    if (missing >= 0)
      return notice(`กรุณาเลือกภาพสำหรับหน้า ${missing + 1}`, "error");
    const submit = event.submitter;
    submit.disabled = true;
    try {
      const uploads = [];
      for (const [index, page] of state.menuPages.entries()) {
        const dimensions = await imageDimensions(page.objectUrl);
        if (dimensions.width !== 2500 || dimensions.height !== page.height)
          throw new Error(
            `ภาพหน้า ${index + 1} ต้องมีขนาด 2500 × ${page.height} px (ไฟล์นี้ ${dimensions.width} × ${dimensions.height} px)`,
          );
        if (!page.actions.some(Boolean))
          throw new Error(`หน้า ${index + 1} ต้องมีปุ่มอย่างน้อย 1 พื้นที่`);
        uploads.push((await uploadMenuImage(page.file)).image);
      }
      const menuSet = {
        name: el("menuSetName").value.trim(),
        default_page_key: el("menuDefaultPage").value,
        pages: state.menuPages.map((page, index) => ({
          page_key: page.page_key,
          alias_id: page.alias_id,
          menu_config: menuConfigForPage(page),
          image: uploads[index],
        })),
      };
      const saved = await action(
        { action: "SAVE_RICH_MENU_SET_DRAFT", menu_set: menuSet },
        Number(config.richMenuTimeoutMs) || 30000,
      );
      notice(
        `บันทึก Rich Menu Set version ${saved.set.version_no} แล้ว (ยังไม่กระทบ Production)`,
      );
      state.loaded.delete("richmenu");
      state.loaded.delete("audit");
      await loadRichMenu(true);
    } catch (error) {
      notice(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  }

  async function menuAction(button) {
    const kind = button.dataset.action,
      id = button.dataset.id;
    let body = { action: "", version_id: id };
    if (kind === "validate") body.action = "VALIDATE_RICH_MENU";
    if (kind === "publish") {
      const ok = await confirmAction({
        title: "Publish Rich Menu ไปยัง Production",
        message:
          "เมนูนี้จะกลายเป็น Default สำหรับผู้ใช้ทั้งหมด การเปลี่ยนแปลงจะถูกบันทึกและ Rollback ได้",
        phrase: "PUBLISH_RICH_MENU",
      });
      if (!ok) return;
      body = {
        ...body,
        action: "PUBLISH_RICH_MENU",
        confirmation: "PUBLISH_RICH_MENU",
      };
    }
    if (kind === "rollback") {
      const ok = await confirmAction({
        title: "Rollback Rich Menu",
        message: "Default Rich Menu จะกลับไปใช้เวอร์ชันนี้",
        phrase: "ROLLBACK_RICH_MENU",
      });
      if (!ok) return;
      body = {
        ...body,
        action: "ROLLBACK_RICH_MENU",
        confirmation: "ROLLBACK_RICH_MENU",
      };
    }
    button.disabled = true;
    try {
      await action(body, Number(config.richMenuTimeoutMs) || 30000);
      notice(`${body.action} สำเร็จ`);
      state.loaded.delete("richmenu");
      state.loaded.delete("audit");
      await loadRichMenu(true);
    } catch (error) {
      notice(error.message, "error");
    } finally {
      button.disabled = false;
    }
  }

  async function menuSetAction(button) {
    const kind = button.dataset.action,
      id = button.dataset.id;
    let body = { action: "VALIDATE_RICH_MENU_SET", set_id: id };
    if (kind === "publish") {
      const ok = await confirmAction({
        title: "Publish Rich Menu ทั้ง 2 หน้า",
        message:
          "ระบบจะสร้างเมนูทั้งชุด เชื่อม Alias และตั้งหน้าเริ่มต้นให้ผู้ใช้ทั้งหมด หากขั้นตอนใดล้มเหลว Backend จะคืนค่าเดิม",
        phrase: "PUBLISH_RICH_MENU_SET",
      });
      if (!ok) return;
      body = {
        action: "PUBLISH_RICH_MENU_SET",
        set_id: id,
        confirmation: "PUBLISH_RICH_MENU_SET",
      };
    }
    if (kind === "rollback") {
      const ok = await confirmAction({
        title: "Rollback Rich Menu ทั้งชุด",
        message: "Alias และหน้าเริ่มต้นจะกลับไปยังชุดนี้พร้อมกัน",
        phrase: "ROLLBACK_RICH_MENU_SET",
      });
      if (!ok) return;
      body = {
        action: "ROLLBACK_RICH_MENU_SET",
        set_id: id,
        confirmation: "ROLLBACK_RICH_MENU_SET",
      };
    }
    button.disabled = true;
    try {
      await action(body, Number(config.richMenuTimeoutMs) || 60000);
      notice(`${body.action} สำเร็จ`);
      state.loaded.delete("richmenu");
      state.loaded.delete("audit");
      await loadRichMenu(true);
    } catch (error) {
      notice(error.message, "error");
    } finally {
      button.disabled = false;
    }
  }

  async function importLegacy() {
    const ok = await confirmAction({
      title: "นำเข้า Legacy Rich Menu",
      message:
        "ระบบจะสำรองภาพและ config ของเมนูเดิมเป็น Baseline โดยไม่เปลี่ยนเมนูที่ผู้ใช้กำลังเห็น",
      phrase: "IMPORT_LEGACY_RICH_MENUS",
    });
    if (!ok) return;
    const button = el("importLegacyButton");
    button.disabled = true;
    try {
      const result = await action(
        {
          action: "IMPORT_LEGACY_RICH_MENUS",
          confirmation: "IMPORT_LEGACY_RICH_MENUS",
        },
        60000,
      );
      notice(`นำเข้า ${result.imported} จาก ${result.discovered} เมนู`);
      state.loaded.delete("richmenu");
      state.loaded.delete("audit");
      await loadRichMenu(true);
    } catch (error) {
      notice(error.message, "error");
    } finally {
      button.disabled = false;
    }
  }

  function bindEvents() {
    el("sideNavigation").addEventListener("click", (event) => {
      const button = event.target.closest("[data-view]");
      if (button) showView(button.dataset.view);
    });
    document.addEventListener("click", (event) => {
      const go = event.target.closest("[data-go]");
      if (go) showView(go.dataset.go);
      const hold = event.target.closest(".hold-button");
      if (hold) toggleHold(hold);
      const menu = event.target.closest(".menu-action");
      if (menu) menuAction(menu);
      const menuSet = event.target.closest(".menu-set-action");
      if (menuSet) menuSetAction(menuSet);
      const menuPage = event.target.closest("[data-menu-page]");
      if (menuPage) {
        syncPageFields();
        state.menuPageIndex = Number(menuPage.dataset.menuPage);
        state.menuAreaIndex = 0;
        renderMenuBuilder();
      }
      const menuArea = event.target.closest("[data-menu-area]");
      if (menuArea) {
        state.menuAreaIndex = Number(menuArea.dataset.menuArea);
        renderMenuBuilder();
      }
      const previewPage = event.target.closest("[data-preview-page]");
      if (previewPage) {
        state.previewPageIndex = Number(previewPage.dataset.previewPage);
        previewMenu();
      }
      const previewAction = event.target.closest("[data-preview-action]");
      if (previewAction)
        simulatePreview(Number(previewAction.dataset.previewAction));
      const productionPage = event.target.closest("[data-production-page]");
      if (productionPage) {
        state.productionPageIndex = Number(productionPage.dataset.productionPage);
        renderProductionMenu();
      }
      const productionAction = event.target.closest("[data-production-action]");
      if (productionAction)
        showProductionAction(Number(productionAction.dataset.productionAction));
      const page = event.target.closest("[data-page]");
      if (page) {
        state.storageOffset = Math.max(
          0,
          state.storageOffset +
            (page.dataset.page === "next"
              ? state.storageLimit
              : -state.storageLimit),
        );
        loadStorage(true);
      }
    });
    el("refreshButton").addEventListener("click", () => {
      state.loaded.delete(state.active);
      showView(state.active, true);
    });
    el("retryButton").addEventListener("click", initialize);
    el("mobileMenuButton").addEventListener("click", () =>
      document.querySelector(".sidebar").classList.toggle("is-open"),
    );
    el("storageFilters").addEventListener("submit", (event) => {
      event.preventDefault();
      state.storageOffset = 0;
      [...state.loaded]
        .filter((key) => key.startsWith("storage:"))
        .forEach((key) => state.loaded.delete(key));
      loadStorage(true);
    });
    el("runDryRunButton").addEventListener("click", runDryRun);
    el("previewMenuButton").addEventListener("click", () => {
      try {
        previewMenu();
      } catch (error) {
        notice(error.message, "error");
      }
    });
    el("richMenuForm").addEventListener("submit", saveDraft);
    el("cloneProductionButton").addEventListener("click", cloneProductionToDraft);
    ["menuPageName", "menuChatBar", "menuHeight"].forEach((id) =>
      el(id).addEventListener("change", () => {
        syncPageFields();
        renderMenuBuilder();
      }),
    );
    el("menuPageKey").addEventListener("change", () => {
      syncPageFields();
      renderMenuBuilder();
    });
    el("menuAlias").addEventListener("change", () => {
      const page = state.menuPages[state.menuPageIndex],
        previousAlias = page.alias_id,
        nextAlias = el("menuAlias").value.trim();
      state.menuPages.forEach((candidate) =>
        candidate.actions.forEach((action) => {
          if (
            action?.type === "richmenuswitch" &&
            action.richMenuAliasId === previousAlias
          )
            action.richMenuAliasId = nextAlias;
        }),
      );
      syncPageFields();
      renderMenuBuilder();
    });
    ["menuActionType", "menuActionTarget"].forEach((id) =>
      el(id).addEventListener("change", updateCurrentAction),
    );
    ["menuActionLabel", "menuActionValue"].forEach((id) =>
      el(id).addEventListener("input", () =>
        updateCurrentAction({ render: false }),
      ),
    );
    el("menuImage").addEventListener("change", (event) => {
      const file = event.target.files[0];
      if (!file) return;
      if (file.size > 1048576) {
        event.target.value = "";
        return notice("ภาพต้องมีขนาดไม่เกิน 1 MB", "error");
      }
      const page = state.menuPages[state.menuPageIndex];
      if (page.objectUrl) URL.revokeObjectURL(page.objectUrl);
      page.file = file;
      page.objectUrl = URL.createObjectURL(file);
      page.usesProductionImage = false;
      state.previewPageIndex = state.menuPageIndex;
      renderMenuBuilder();
    });
    el("applyMenuJson").addEventListener("click", () => {
      try {
        const areas = JSON.parse(el("menuAreas").value);
        if (!Array.isArray(areas)) throw new Error("JSON ต้องเป็น Array");
        const page = state.menuPages[state.menuPageIndex],
          actions = emptyActions();
        areas.forEach((area) => {
          const bounds = area?.bounds || {};
          const col = Math.min(
            2,
            Math.floor(Number(bounds.x || 0) / (2500 / 3)),
          );
          const row = Math.min(
            2,
            Math.floor(Number(bounds.y || 0) / (page.height / 3)),
          );
          actions[row * 3 + col] = area.action || null;
        });
        page.actions = actions;
        renderMenuBuilder();
        notice("นำ JSON ไปใช้กับหน้านี้แล้ว");
      } catch (error) {
        notice(error.message || "JSON ไม่ถูกต้อง", "error");
      }
    });
    el("importLegacyButton").addEventListener("click", importLegacy);
    renderMenuBuilder();
  }

  async function initialize() {
    el("appLoading").hidden = false;
    el("appError").hidden = true;
    el("appShell").hidden = true;
    try {
      if (!config.liffId || !config.apiUrl)
        throw new Error("Frontend configuration is incomplete");
      if (new URLSearchParams(window.location.search).get("liff") !== "1") {
        const liffEntry = new URL(
          `https://liff.line.me/${encodeURIComponent(config.liffId)}`,
        );
        liffEntry.searchParams.set("target", "system-monitor");
        window.location.replace(liffEntry.href);
        return;
      }
      await liff.init({ liffId: config.liffId });
      if (!liff.isLoggedIn()) {
        const liffEntry = new URL(
          `https://liff.line.me/${encodeURIComponent(config.liffId)}`,
        );
        liffEntry.searchParams.set("target", "system-monitor");
        window.location.replace(liffEntry.href);
        return;
      }
      state.token = liff.getAccessToken() || "";
      if (!state.token) throw new Error("ไม่พบ LINE access token");
      el("loadingMessage").textContent = "กำลังโหลดสถานะระบบ…";
      const payload = await api("overview");
      state.overview = payload;
      state.loaded.add("overview");
      renderAdminProfile(payload.admin);
      el("appLoading").hidden = true;
      el("appShell").hidden = false;
      state.loaded.delete("overview");
      await loadOverview(true);
    } catch (error) {
      el("appLoading").hidden = true;
      el("appError").hidden = false;
      el("errorTitle").textContent = /Forbidden|403/.test(error.message)
        ? "ไม่มีสิทธิ์เข้าถึง"
        : "เปิด Control Center ไม่สำเร็จ";
      el("errorMessage").textContent = error.message || "กรุณาลองใหม่";
    }
  }

  bindEvents();
  window.addEventListener("load", initialize, { once: true });
})();
