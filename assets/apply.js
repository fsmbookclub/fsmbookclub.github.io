/* ============================================================
   FSM Book Club · 신청하기 (입교 신청 폼)
   ------------------------------------------------------------
   ★ 카카오톡 오픈채팅방 주소가 생기면 아래 KAKAO_OPENCHAT_URL 에
     한 줄만 넣어 주세요. 그때부터 완료 화면에
     '카카오톡 오픈채팅방 들어가기' 버튼이 자동으로 나타납니다.
     예) var KAKAO_OPENCHAT_URL = "https://open.kakao.com/o/abcd1234";
     비워 두면 인스타그램(@fsmbookclub) DM 안내가 대신 보입니다.

   신청 내용은 FormSubmit(무료 정적 폼 서비스)을 거쳐
   NOTIFY_EMAIL 로 즉시 메일이 갑니다. 별도 서버가 필요 없습니다.
   ============================================================ */

var KAKAO_OPENCHAT_URL = "";

/* 알림을 받을 메일 주소. FormSubmit에서 'Activate Form'을 한 번 누르면
   이 주소로 신청서가 바로 도착합니다. 활성화 메일에 적힌 해시값을 쓰면
   페이지 소스에 주소 대신 그 값을 넣을 수도 있습니다. */
var NOTIFY_EMAIL = "onthestage95@naver.com";
var INSTAGRAM_DM_URL = "https://ig.me/m/fsmbookclub";
var APPLY_STORE_KEY = "fsm.apply.submissions";
var APPLY_MAX_KEEP = 10;
var APPLY_TIMEOUT_MS = 30000;

(function () {
  "use strict";

  var form = document.getElementById("applyForm");
  var doneBox = document.getElementById("apDone");
  var msgBox = document.getElementById("apMsg");
  var submitBtn = document.getElementById("apSubmit");
  if (!form || !doneBox) return;

  var lastRecord = null;

  /* ---------- 작은 도우미 ---------- */
  function $(id) { return document.getElementById(id); }

  function val(id) {
    var el = $(id);
    return el ? String(el.value || "").trim() : "";
  }

  function nowKst() {
    try {
      return new Date().toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
    } catch (e) {
      return new Date().toLocaleString();
    }
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function setMsg(text, kind) {
    if (!msgBox) return;
    msgBox.className = "rv-msg" + (kind ? " is-" + kind : "");
    msgBox.textContent = text || "";
    if (text) msgBox.classList.add("is-show");
  }

  function saveLocal(record) {
    try {
      var list = JSON.parse(localStorage.getItem(APPLY_STORE_KEY) || "[]");
      if (!Array.isArray(list)) list = [];
      list.unshift(record);
      localStorage.setItem(APPLY_STORE_KEY, JSON.stringify(list.slice(0, APPLY_MAX_KEEP)));
    } catch (e) { /* 저장 실패는 신청 자체를 막지 않습니다 */ }
  }

  function recordText(r) {
    return [
      "[FSM 독서회 입교 신청]",
      "이름: " + r.name,
      "연락처: " + r.contact,
      "이메일: " + (r.email || "(없음)"),
      "자기소개·동기: " + (r.intro || "(없음)"),
      "보낸 시각: " + r.sentAt
    ].join("\n");
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        resolve();
      } catch (e) {
        reject(e);
      }
      document.body.removeChild(ta);
    });
  }

  /* ---------- 전송 ---------- */
  function send(record) {
    var payload = {
      _subject: "[FSM 독서회] 입교 신청 · " + record.name,
      _template: "table",
      _captcha: "false",
      "이름·닉네임": record.name,
      "연락처(휴대폰/카카오톡 ID)": record.contact,
      "이메일": record.email || "(없음)",
      "자기소개·참여 동기": record.intro || "(없음)",
      "보낸 시각": record.sentAt,
      "보낸 곳": record.from
    };

    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctrl
      ? setTimeout(function () { ctrl.abort(); }, APPLY_TIMEOUT_MS)
      : null;

    return fetch("https://formsubmit.co/ajax/" + NOTIFY_EMAIL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          return { status: res.status, ok: res.ok, body: body };
        });
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  /* ---------- 완료 카드 ---------- */
  function chatButton() {
    if (KAKAO_OPENCHAT_URL) {
      return '<a class="btn btn-primary" href="' + esc(KAKAO_OPENCHAT_URL) +
        '" target="_blank" rel="noopener">💬 카카오톡 오픈채팅방 들어가기</a>';
    }
    return '<a class="btn btn-primary" href="' + esc(INSTAGRAM_DM_URL) +
      '" target="_blank" rel="noopener">📷 @fsmbookclub 인스타그램 DM 보내기</a>';
  }

  function chatNote() {
    if (KAKAO_OPENCHAT_URL) {
      return "오픈채팅방에 먼저 들어와 인사를 남겨 두시면 모임 공지를 가장 빠르게 받습니다.";
    }
    return "카카오톡 오픈채팅방은 준비 중입니다. 그동안은 인스타그램 DM(@fsmbookclub)으로 편하게 연락 주세요.";
  }

  function showDone(record) {
    var rows = [
      ["이름", record.name],
      ["연락처", record.contact],
      ["이메일", record.email || "(없음)"],
      ["소개·동기", record.intro || "(없음)"]
    ];
    var dl = rows.map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd>";
    }).join("");

    doneBox.innerHTML =
      '<h4>🍝 신청이 접수되었습니다</h4>' +
      '<p class="ap-lead">확인하는 대로 <b>' + esc(record.contact) + '</b> 로 연락드리겠습니다.<br>' +
      '신청 내용은 아래에서 그대로 복사해 둘 수 있습니다.</p>' +
      '<dl>' + dl + '</dl>' +
      '<div class="ap-actions">' +
      chatButton() +
      '<button type="button" class="btn btn-ghost" id="apCopy">📋 신청 내용 복사하기</button>' +
      '</div>' +
      '<p class="ap-note">' + esc(chatNote()) + '<br>' +
      '정기 모임은 매월 마지막 주 일요일 16:00 ~ 18:00입니다. ' +
      '다른 신청서를 쓰려면 <a href="#applyForm" id="apReset">여기를 눌러</a> 주세요.</p>';

    setMsg("", "");
    form.hidden = true;
    doneBox.hidden = false;
    doneBox.scrollIntoView({ behavior: "smooth", block: "center" });

    var copyBtn = document.getElementById("apCopy");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyText(recordText(record))
          .then(function () {
            copyBtn.textContent = "✅ 복사했습니다";
            setTimeout(function () { copyBtn.textContent = "📋 신청 내용 복사하기"; }, 2000);
          })
          .catch(function () {
            window.prompt("아래 내용을 길게 눌러 복사해 주세요.", recordText(record));
          });
      });
    }

    var reset = document.getElementById("apReset");
    if (reset) {
      reset.addEventListener("click", function (ev) {
        ev.preventDefault();
        doneBox.hidden = true;
        doneBox.innerHTML = "";
        form.hidden = false;
        form.reset();
        setMsg("", "");
        var nameEl = $("apName");
        if (nameEl) nameEl.focus();
      });
    }
  }

  /* ---------- 제출 ---------- */
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();

    var name = val("apName");
    var contact = val("apContact");
    var email = val("apEmail");
    var intro = val("apIntro");
    var honey = val("apHoney");

    if (honey) return; // 봇이 채운 숨은 칸
    if (!name) { setMsg("이름 또는 닉네임을 적어 주세요.", "error"); $("apName").focus(); return; }
    if (!contact) { setMsg("연락처(휴대폰 번호 또는 카카오톡 ID)를 적어 주세요.", "error"); $("apContact").focus(); return; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMsg("이메일 주소를 다시 확인해 주세요.", "error"); $("apEmail").focus(); return;
    }

    var record = {
      name: name,
      contact: contact,
      email: email,
      intro: intro,
      sentAt: nowKst(),
      from: location.href
    };
    lastRecord = record;
    saveLocal(record);

    submitBtn.disabled = true;
    submitBtn.textContent = "보내는 중…";
    setMsg("신청서를 보내고 있습니다…", "info");

    send(record)
      .then(function (res) {
        var body = res.body || {};
        var okFlag = String(body.success).toLowerCase() === "true";
        var msg = String(body.message || "");
        /* 폼이 아직 활성화 전이어도 신청서는 접수되어 보관됩니다. */
        var pending = res.ok && /activ/i.test(msg);
        if (okFlag || pending) {
          showDone(record);
          return;
        }
        throw new Error("formservice " + res.status + " " + msg);
      })
      .catch(function () {
        setMsg(
          "지금은 자동 전송이 되지 않았습니다. 신청 내용은 이 기기에 저장해 두었습니다. " +
          "잠시 뒤 다시 보내거나, 아래 '신청 내용 복사하기'로 내용을 복사해 인스타그램 DM(@fsmbookclub)으로 보내 주세요.",
          "error"
        );
        showRetry();
      })
      .finally(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = "🍝 신청 보내기";
      });
  });

  /* 전송 실패 시 복사 버튼만 따로 내어 줍니다 */
  function showRetry() {
    if (document.getElementById("apCopyFail")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "apCopyFail";
    btn.className = "btn btn-ghost btn-block";
    btn.style.marginTop = "10px";
    btn.textContent = "📋 신청 내용 복사하기";
    btn.addEventListener("click", function () {
      copyText(recordText(lastRecord))
        .then(function () {
          btn.textContent = "✅ 복사했습니다";
          setTimeout(function () { btn.textContent = "📋 신청 내용 복사하기"; }, 2000);
        })
        .catch(function () {
          window.prompt("아래 내용을 길게 눌러 복사해 주세요.", recordText(lastRecord));
        });
    });
    msgBox.parentNode.insertBefore(btn, msgBox.nextSibling);
  }
})();
