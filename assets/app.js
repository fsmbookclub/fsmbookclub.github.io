/* ============================================================
   FSM Book Club · 리뷰 UI
   로그인/회원가입 · 리뷰 CRUD · 사진 · 인스타 스토리 카드
   ============================================================ */
(function () {
  'use strict';

  var Store = window.FSMStore;
  var Story = window.FSMStory;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function starsHTML(rating) {
    var full = Math.max(0, Math.min(5, Math.round(rating || 0)));
    var out = '';
    for (var i = 0; i < 5; i++) {
      out += i < full ? '★' : '<span class="off">★</span>';
    }
    return out;
  }

  function fmtDate(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2);
  }

  var state = {
    user: null,
    reviews: [],
    q: '',
    sort: 'new',
    rating: 'all',
    editingId: null,
    pendingPhoto: null,    // 새로 고른 사진 Blob
    removePhoto: false,
    previewUrl: null,
    editRating: 5,
    pendingAction: null,   // 로그인 후 이어서 할 일
    story: null,
    storyStyle: 'dark',
    storyToken: 0,
    saving: false
  };

  var el = {};

  /* ---------------------------------------------------------
     시작
     --------------------------------------------------------- */
  document.addEventListener('DOMContentLoaded', function () {
    cacheEls();
    if (!Store) {
      showFeedError('저장 모듈을 불러오지 못했습니다. 새로고침해 주세요.');
      return;
    }
    bindStatic();
    boot();
  });

  function cacheEls() {
    el.authBar = $('#rvAuthBar');
    el.modeNote = $('#rvModeNote');
    el.writeBtn = $('#rvWriteBtn');
    el.search = $('#rvSearch');
    el.sort = $('#rvSort');
    el.rating = $('#rvRating');
    el.count = $('#rvCount');
    el.feed = $('#rvFeed');
    el.empty = $('#rvEmpty');
    el.toast = $('#rvToast');

    el.authModal = $('#authModal');
    el.authForm = $('#authForm');
    el.authTabs = $$('[data-authtab]');
    el.authEmail = $('#authEmail');
    el.authPassword = $('#authPassword');
    el.authNick = $('#authNick');
    el.authNickWrap = $('#authNickWrap');
    el.authMsg = $('#authMsg');
    el.authSubmit = $('#authSubmit');
    el.authTitle = $('#authTitle');
    el.authNote = $('#authNote');

    el.editorModal = $('#editorModal');
    el.editorForm = $('#editorForm');
    el.editorTitle = $('#editorTitle');
    el.edTitle = $('#edTitle');
    el.edAuthor = $('#edAuthor');
    el.edOneliner = $('#edOneliner');
    el.edBody = $('#edBody');
    el.edOneCount = $('#edOneCount');
    el.edStars = $('#edStars');
    el.edMsg = $('#editorMsg');
    el.edSave = $('#edSave');
    el.photoPrev = $('#edPhotoPrev');
    el.photoImg = $('#edPhotoImg');
    el.photoRemove = $('#edPhotoRemove');
    el.camera = $('#edCamera');
    el.gallery = $('#edGallery');

    el.storyModal = $('#storyModal');
    el.storyCanvas = $('#storyCanvas');
    el.storyStyles = $('#storyStyles');
    el.storyShare = $('#storyShare');
    el.storyDownload = $('#storyDownload');
    el.storyStatus = $('#storyStatus');
    el.storyHint = $('#storyHint');

    el.confirmModal = $('#confirmModal');
    el.confirmTitle = $('#confirmTitle');
    el.confirmBody = $('#confirmBody');
    el.confirmYes = $('#confirmYes');
    el.confirmNo = $('#confirmNo');
  }

  async function boot() {
    try {
      state.user = await Store.init();
    } catch (e) {
      state.user = null;
    }
    renderAuthBar();
    renderModeNote();
    await refresh();
  }

  function bindStatic() {
    el.search.addEventListener('input', function () {
      state.q = this.value.trim();
      renderFeed();
    });
    el.sort.addEventListener('change', function () { state.sort = this.value; renderFeed(); });
    el.rating.addEventListener('change', function () { state.rating = this.value; renderFeed(); });

    el.writeBtn.addEventListener('click', function () {
      if (!state.user) { state.pendingAction = 'write'; openAuth('signin', '리뷰를 쓰려면 모임원 로그인이 필요합니다.'); return; }
      openEditor(null);
    });

    el.feed.addEventListener('click', onFeedClick);

    // 인증 모달
    el.authForm.addEventListener('submit', submitAuth);
    el.authTabs.forEach(function (tab) {
      tab.addEventListener('click', function () { setAuthTab(tab.getAttribute('data-authtab')); });
    });

    // 에디터
    el.editorForm.addEventListener('submit', submitEditor);
    el.edTitle.addEventListener('input', function () {
      /* 책 제목은 자유 입력 */
    });
    el.edOneliner.addEventListener('input', function () {
      el.edOneCount.textContent = String(this.value.length);
    });
    el.edStars.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-star]');
      if (!btn) return;
      state.editRating = parseInt(btn.getAttribute('data-star'), 10);
      paintStars();
    });
    el.camera.addEventListener('change', onPhotoPicked);
    el.gallery.addEventListener('change', onPhotoPicked);
    el.photoRemove.addEventListener('click', function () {
      state.pendingPhoto = null;
      state.removePhoto = true;
      if (state.previewUrl) { URL.revokeObjectURL(state.previewUrl); state.previewUrl = null; }
      el.photoPrev.hidden = true;
      el.camera.value = '';
      el.gallery.value = '';
    });

    // 스토리
    el.storyStyles.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-style]');
      if (!btn) return;
      state.storyStyle = btn.getAttribute('data-style');
      $$('.rv-style', el.storyStyles).forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
      drawStory();
    });
    el.storyShare.addEventListener('click', shareStory);
    el.storyDownload.addEventListener('click', function () { downloadStory(); });

    // 모달 닫기
    document.addEventListener('click', function (e) {
      var closer = e.target.closest('[data-close]');
      if (closer) {
        var modal = closer.closest('.rv-modal');
        if (modal) closeModal(modal);
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var open = $('.rv-modal.is-open');
      if (open) closeModal(open);
    });
  }

  /* ---------------------------------------------------------
     로그인 UI
     --------------------------------------------------------- */
  function renderAuthBar() {
    if (state.user) {
      el.authBar.innerHTML =
        '<span class="rv-chip rv-chip--user">🍝 <b>' + esc(state.user.nickname) + '</b> 님</span>' +
        '<span class="rv-chip rv-chip--mode ' + (Store.isSupabase ? 'is-live' : '') + '">' +
        (Store.isSupabase ? '모임원 계정' : '체험 모드') + '</span>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="rvLogout">로그아웃</button>';
      $('#rvLogout').addEventListener('click', async function () {
        await Store.signOut();
        state.user = null;
        renderAuthBar();
        toast('로그아웃했습니다.');
      });
    } else {
      el.authBar.innerHTML =
        '<span class="rv-chip rv-chip--mode ' + (Store.isSupabase ? 'is-live' : '') + '">' +
        (Store.isSupabase ? '모임원 로그인' : '체험 모드 · 이 브라우저에만 저장') + '</span>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="rvLogin">로그인</button>' +
        '<button type="button" class="btn btn-primary btn-sm" id="rvSignup">회원가입</button>';
      $('#rvLogin').addEventListener('click', function () { openAuth('signin'); });
      $('#rvSignup').addEventListener('click', function () { openAuth('signup'); });
    }
  }

  function renderModeNote() {
    if (!el.modeNote) return;
    if (Store.isSupabase) {
      el.modeNote.textContent = '모임원 계정으로 로그인하면 어느 기기에서나 같은 리뷰를 함께 볼 수 있습니다.';
    } else {
      el.modeNote.textContent = '지금은 체험 모드입니다. 계정과 리뷰가 이 브라우저에만 저장되고 다른 기기와는 공유되지 않습니다. Supabase를 연결하면(assets/config.js) 모임원 모두가 함께 씁니다.';
    }
  }

  function openAuth(mode, note) {
    setAuthTab(mode || 'signin');
    showMsg(el.authMsg, note || '', note ? 'info' : '');
    el.authPassword.value = '';
    openModal(el.authModal);
    setTimeout(function () { el.authEmail.focus(); }, 60);
  }

  function setAuthTab(mode) {
    $$('[data-authtab]', el.authModal).forEach(function (t) {
      t.classList.toggle('is-active', t.getAttribute('data-authtab') === mode);
      t.setAttribute('aria-selected', t.getAttribute('data-authtab') === mode ? 'true' : 'false');
    });
    var signup = mode === 'signup';
    el.authNickWrap.hidden = !signup;
    el.authTitle.textContent = signup ? '모임원 회원가입' : '모임원 로그인';
    el.authSubmit.textContent = signup ? '회원가입' : '로그인';
    el.authPassword.setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
    el.authForm.setAttribute('data-mode', mode);
    el.authNote.textContent = signup
      ? (Store.isSupabase ? '가입 후 메일 확인 링크를 눌러야 로그인할 수 있습니다.' : '닉네임은 리뷰에 표시됩니다. 비밀번호는 이 브라우저에만 해시로 저장됩니다.')
      : '';
    showMsg(el.authMsg, '', '');
  }

  function mapAuthError(err) {
    var m = String((err && err.message) || '');
    var low = m.toLowerCase();
    if (low.indexOf('invalid login credentials') > -1) return '이메일이나 비밀번호가 맞지 않습니다.';
    if (low.indexOf('already registered') > -1 || low.indexOf('already been registered') > -1) return '이미 가입된 이메일입니다. 로그인해 주세요.';
    if (low.indexOf('email not confirmed') > -1) return '이메일 확인이 필요합니다. 받은 메일함의 확인 링크를 눌러 주세요.';
    if (low.indexOf('password should be at least') > -1) return '비밀번호는 6자 이상이어야 합니다.';
    if (low.indexOf('rate limit') > -1 || low.indexOf('too many') > -1) return '잠시 후 다시 시도해 주세요. (요청이 너무 많습니다)';
    if (low.indexOf('failed to fetch') > -1 || low.indexOf('networkerror') > -1) return '서버에 연결하지 못했습니다. 네트워크를 확인해 주세요.';
    return m || '처리하지 못했습니다.';
  }

  async function submitAuth(e) {
    e.preventDefault();
    var mode = el.authForm.getAttribute('data-mode') || 'signin';
    var email = el.authEmail.value.trim();
    var password = el.authPassword.value;
    var nick = el.authNick.value.trim();

    el.authSubmit.disabled = true;
    showMsg(el.authMsg, '처리 중…', 'info');
    try {
      if (mode === 'signup') {
        var res = await Store.signUp(email, password, nick);
        if (res.needsConfirm) {
          setAuthTab('signin');
          showMsg(el.authMsg, '가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.', 'ok');
          el.authSubmit.disabled = false;
          return;
        }
        state.user = Store.getUser();
        toast('환영합니다, ' + state.user.nickname + ' 님 🍝');
      } else {
        state.user = await Store.signIn(email, password);
        toast(state.user.nickname + ' 님, 로그인했습니다.');
      }
      closeModal(el.authModal);
      renderAuthBar();
      await refresh();
      if (state.pendingAction === 'write') {
        state.pendingAction = null;
        openEditor(null);
      }
    } catch (err) {
      showMsg(el.authMsg, mapAuthError(err), 'is-error');
    } finally {
      el.authSubmit.disabled = false;
    }
  }

  /* ---------------------------------------------------------
     피드
     --------------------------------------------------------- */
  async function refresh() {
    try {
      state.reviews = await Store.listReviews();
      renderFeed();
    } catch (err) {
      showFeedError(mapStorageError(err));
    }
  }

  function mapStorageError(err) {
    var m = String((err && err.message) || '리뷰를 불러오지 못했습니다.');
    if (/relation|does not exist|schema/i.test(m)) return '리뷰 테이블을 찾지 못했습니다. supabase/schema.sql 을 먼저 실행해 주세요.';
    return m;
  }

  function showFeedError(msg) {
    el.feed.innerHTML = '';
    el.empty.hidden = false;
    el.empty.innerHTML = '<strong>리뷰를 불러오지 못했습니다</strong><span>' + esc(msg) + '</span>';
  }

  function visibleReviews() {
    var q = state.q.toLowerCase();
    var list = state.reviews.filter(function (r) {
      if (state.rating !== 'all' && String(r.rating) !== state.rating) return false;
      if (!q) return true;
      var hay = [r.book_title, r.book_author, r.oneliner, r.body, r.author].join(' ').toLowerCase();
      return hay.indexOf(q) > -1;
    });
    list.sort(function (a, b) {
      if (state.sort === 'rating_desc') return b.rating - a.rating || String(b.created_at).localeCompare(String(a.created_at));
      if (state.sort === 'rating_asc') return a.rating - b.rating || String(b.created_at).localeCompare(String(a.created_at));
      return String(b.created_at).localeCompare(String(a.created_at));
    });
    return list;
  }

  function renderFeed() {
    var list = visibleReviews();
    var total = state.reviews.length;

    if (total === 0) {
      el.feed.innerHTML = '';
      el.empty.hidden = false;
      el.empty.innerHTML =
        '<strong>아직 남겨진 기록이 없습니다</strong>' +
        '<span>' + (state.user ? '첫 책의 한 줄을 남겨 보세요.' : '모임원으로 로그인하면 사진과 한줄평을 남길 수 있습니다.') + '</span>';
    } else if (list.length === 0) {
      el.feed.innerHTML = '';
      el.empty.hidden = false;
      el.empty.innerHTML = '<strong>조건에 맞는 리뷰가 없습니다</strong><span>검색어나 필터를 바꿔 보세요.</span>';
    } else {
      el.empty.hidden = true;
      el.feed.innerHTML = list.map(cardHTML).join('');
    }

    if (state.q || state.rating !== 'all') {
      el.count.textContent = '전체 ' + total + '권 중 ' + list.length + '권';
    } else {
      el.count.textContent = total ? '함께 읽은 책 ' + total + '권' : '';
    }
  }

  function cardHTML(r) {
    var own = state.user && r.user_id === state.user.id;
    var edited = r.updated_at && r.created_at && (new Date(r.updated_at) - new Date(r.created_at) > 1000);
    var longBody = (r.body || '').length > 90;
    return '' +
      '<article class="rv-card" data-id="' + esc(r.id) + '">' +
        (r.photo_url
          ? '<button type="button" class="rv-card__photo" data-act="story" aria-label="사진으로 인스타 스토리 카드 만들기">' +
              '<img src="' + esc(r.photo_url) + '" alt="' + esc(r.book_title) + ' 사진" loading="lazy">' +
            '</button>'
          : '') +
        '<div class="rv-card__body">' +
          '<div class="rv-card__top">' +
            '<span class="rv-stars" aria-label="별점 ' + r.rating + '점">' + starsHTML(r.rating) + '</span>' +
            '<span class="rv-card__rating">' + r.rating + '.0</span>' +
          '</div>' +
          '<h4 class="rv-card__title">' + esc(r.book_title) + '</h4>' +
          (r.book_author ? '<p class="rv-card__author">' + esc(r.book_author) + '</p>' : '') +
          (r.oneliner ? '<p class="rv-card__one">“' + esc(r.oneliner) + '”</p>' : '') +
          (r.body ? '<p class="rv-card__text">' + esc(r.body) + '</p>' : '') +
          (longBody ? '<button type="button" class="rv-card__more" data-act="more">더보기</button>' : '') +
          '<div class="rv-card__foot">' +
            '<span class="rv-card__who">' + esc(r.author) + ' · ' + fmtDate(r.created_at) + (edited ? ' · 수정됨' : '') + '</span>' +
            '<div class="rv-card__acts">' +
              '<button type="button" class="rv-act rv-act--story" data-act="story">📲 스토리</button>' +
              (own ? '<button type="button" class="rv-act" data-act="edit">수정</button>' : '') +
              (own ? '<button type="button" class="rv-act rv-act--danger" data-act="delete">삭제</button>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function onFeedClick(e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var card = btn.closest('.rv-card');
    if (!card) return;
    var id = card.getAttribute('data-id');
    var review = state.reviews.filter(function (r) { return r.id === id; })[0];
    if (!review) return;
    var act = btn.getAttribute('data-act');

    if (act === 'story') openStory(review);
    else if (act === 'more') {
      var text = $('.rv-card__text', card);
      if (text) {
        var open = text.classList.toggle('is-open');
        btn.textContent = open ? '접기' : '더보기';
      }
    } else if (act === 'edit') openEditor(review);
    else if (act === 'delete') deleteReview(review);
  }

  /* ---------------------------------------------------------
     에디터
     --------------------------------------------------------- */
  function openEditor(review) {
    state.editingId = review ? review.id : null;
    state.pendingPhoto = null;
    state.removePhoto = false;
    state.editRating = review ? review.rating : 5;
    if (state.previewUrl) { URL.revokeObjectURL(state.previewUrl); state.previewUrl = null; }

    el.editorTitle.textContent = review ? '리뷰 수정' : '리뷰 쓰기';
    el.edTitle.value = review ? review.book_title : '';
    el.edAuthor.value = review ? review.book_author : '';
    el.edOneliner.value = review ? review.oneliner : '';
    el.edBody.value = review ? review.body : '';
    el.edOneCount.textContent = String(el.edOneliner.value.length);
    el.edSave.textContent = review ? '수정 완료' : '저장';
    el.camera.value = '';
    el.gallery.value = '';
    showMsg(el.edMsg, '', '');
    paintStars();

    if (review && review.photo_url) {
      el.photoImg.src = review.photo_url;
      el.photoPrev.hidden = false;
    } else {
      el.photoPrev.hidden = true;
      el.photoImg.removeAttribute('src');
    }

    openModal(el.editorModal);
    setTimeout(function () { el.edTitle.focus(); }, 60);
  }

  function paintStars() {
    $$('[data-star]', el.edStars).forEach(function (b) {
      var v = parseInt(b.getAttribute('data-star'), 10);
      b.classList.toggle('is-on', v <= state.editRating);
      b.setAttribute('aria-checked', v === state.editRating ? 'true' : 'false');
      b.setAttribute('role', 'radio');
    });
  }

  async function onPhotoPicked(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      var blob = await compressImage(file);
      state.pendingPhoto = blob;
      state.removePhoto = false;
      if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
      state.previewUrl = URL.createObjectURL(blob);
      el.photoImg.src = state.previewUrl;
      el.photoPrev.hidden = false;
    } catch (err) {
      showMsg(el.edMsg, err.message || '사진을 처리하지 못했습니다.', 'is-error');
    }
  }

  function compressImage(file, maxSide, quality) {
    maxSide = maxSide || 1200;
    quality = quality || 0.82;
    return new Promise(function (resolve, reject) {
      if (!file.type || file.type.indexOf('image/') !== 0) {
        reject(new Error('이미지 파일만 올릴 수 있습니다.'));
        return;
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var x = c.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, w, h);
        x.drawImage(img, 0, 0, w, h);
        c.toBlob(function (blob) {
          URL.revokeObjectURL(url);
          if (blob) resolve(blob);
          else reject(new Error('사진을 변환하지 못했습니다.'));
        }, 'image/jpeg', quality);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('사진을 읽지 못했습니다. 다른 사진을 골라 주세요.'));
      };
      img.src = url;
    });
  }

  async function submitEditor(e) {
    e.preventDefault();
    if (state.saving) return;
    var payload = {
      book_title: el.edTitle.value,
      book_author: el.edAuthor.value,
      rating: state.editRating,
      oneliner: el.edOneliner.value,
      body: el.edBody.value,
      photo: state.pendingPhoto,
      removePhoto: state.removePhoto
    };
    if (!payload.book_title.trim()) { showMsg(el.edMsg, '책 제목을 입력해 주세요.', 'is-error'); el.edTitle.focus(); return; }
    if (!payload.oneliner.trim()) { showMsg(el.edMsg, '한줄평을 입력해 주세요.', 'is-error'); el.edOneliner.focus(); return; }

    state.saving = true;
    el.edSave.disabled = true;
    showMsg(el.edMsg, '저장 중…', 'info');
    try {
      if (state.editingId) {
        await Store.updateReview(state.editingId, payload);
        toast('리뷰를 수정했습니다.');
      } else {
        await Store.createReview(payload);
        toast('리뷰를 저장했습니다. 🍝');
      }
      closeModal(el.editorModal);
      await refresh();
    } catch (err) {
      showMsg(el.edMsg, mapStorageError(err), 'is-error');
    } finally {
      state.saving = false;
      el.edSave.disabled = false;
    }
  }

  async function deleteReview(review) {
    var ok = await askConfirm({
      title: '리뷰를 지울까요?',
      body: '“' + (review.oneliner || review.book_title) + '” · 지운 기록은 되돌릴 수 없습니다.',
      yes: '지우기'
    });
    if (!ok) return;
    try {
      await Store.deleteReview(review.id);
      toast('리뷰를 지웠습니다.');
      await refresh();
    } catch (err) {
      toast(mapStorageError(err));
    }
  }

  /* ---------------------------------------------------------
     인스타그램 스토리 카드
     --------------------------------------------------------- */
  async function openStory(review) {
    state.story = review;
    state.storyStyle = state.storyStyle || 'dark';
    $$('.rv-style', el.storyStyles).forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-style') === state.storyStyle);
    });
    el.storyStatus.className = 'rv-msg';
    el.storyStatus.textContent = '';
    openModal(el.storyModal);
    drawStory();
  }

  async function drawStory() {
    var review = state.story;
    if (!review || !Story) return;
    var token = ++state.storyToken;
    Story.setCanvas(el.storyCanvas);

    var img = null;
    if (review.photo_url) {
      try { img = await Story.loadImage(review.photo_url); }
      catch (e) { img = null; }
    }
    if (token !== state.storyToken) return;

    Story.render({
      style: state.storyStyle,
      photo: img,
      title: review.book_title,
      author: review.book_author,
      rating: review.rating,
      oneliner: review.oneliner,
      author_name: review.author,
      date: review.created_at
    });
  }

  function storyFileName() {
    var t = state.story ? state.story.book_title : 'fsm';
    var safe = t.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'fsm';
    return 'fsm-story-' + safe + '.png';
  }

  async function storyBlob() {
    try {
      return await Story.toBlob();
    } catch (e) {
      showStoryStatus('이미지를 만들지 못했습니다. ' + (e.message || ''), 'is-error');
      throw e;
    }
  }

  async function shareStory() {
    var btn = el.storyShare;
    btn.disabled = true;
    try {
      var blob = await storyBlob();
      var file;
      try {
        file = new File([blob], storyFileName(), { type: 'image/png' });
      } catch (e) {
        file = null;
      }
      var canFiles = file && navigator.canShare && navigator.canShare({ files: [file] });
      if (canFiles && navigator.share) {
        try {
          await navigator.share({ files: [file], text: 'FSM Book Club · ' + (state.story ? state.story.book_title : '') });
          showStoryStatus('공유 시트에서 Instagram → 스토리를 고르면 바로 올라갑니다.', 'is-ok');
        } catch (err) {
          if (err && err.name === 'AbortError') {
            showStoryStatus('공유를 취소했습니다.', '');
          } else {
            downloadStory();
            showStoryStatus('공유 시트를 열지 못해 PNG로 저장했습니다. 인스타그램 앱 → 스토리 → 사진첩에서 선택해 주세요.', 'is-info');
          }
        }
      } else {
        downloadStory();
        showStoryStatus('이 브라우저는 이미지 공유를 지원하지 않아 PNG로 저장했습니다. 인스타그램 앱 → 스토리 → 사진첩에서 선택해 주세요.', 'is-info');
      }
    } catch (e) {
      /* storyBlob already reported */
    } finally {
      btn.disabled = false;
    }
  }

  async function downloadStory() {
    try {
      var blob = await storyBlob();
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = storyFileName();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      showStoryStatus('PNG(1080×1920)로 저장했습니다. 인스타그램 앱 → 스토리 → 사진첩에서 고르세요.', 'is-ok');
    } catch (e) { /* reported */ }
  }

  function showStoryStatus(msg, cls) {
    el.storyStatus.className = 'rv-msg is-show ' + (cls || '');
    el.storyStatus.textContent = msg;
  }

  /* ---------------------------------------------------------
     공용 UI
     --------------------------------------------------------- */
  function openModal(modal) {
    if (!modal) return;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('rv-lock');
  }

  function closeModal(modal) {
    if (!modal) return;
    if (modal === el.editorModal && state.previewUrl) {
      URL.revokeObjectURL(state.previewUrl);
      state.previewUrl = null;
    }
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    if (!$('.rv-modal.is-open')) document.body.classList.remove('rv-lock');
  }

  function showMsg(node, text, cls) {
    if (!node) return;
    node.className = 'rv-msg' + (text ? ' is-show ' : ' ') + (cls || '');
    node.textContent = text || '';
  }

  var toastTimer = null;
  function toast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('is-show'); }, 2600);
  }

  function askConfirm(opts) {
    return new Promise(function (resolve) {
      el.confirmTitle.textContent = opts.title || '확인';
      el.confirmBody.textContent = opts.body || '';
      el.confirmYes.textContent = opts.yes || '확인';
      openModal(el.confirmModal);

      function cleanup(result) {
        el.confirmYes.removeEventListener('click', onYes);
        el.confirmNo.removeEventListener('click', onNo);
        el.confirmModal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        closeModal(el.confirmModal);
        resolve(result);
      }
      function onYes() { cleanup(true); }
      function onNo() { cleanup(false); }
      function onBackdrop(e) { if (e.target.hasAttribute('data-close')) cleanup(false); }
      function onKey(e) { if (e.key === 'Escape') cleanup(false); }

      el.confirmYes.addEventListener('click', onYes);
      el.confirmNo.addEventListener('click', onNo);
      el.confirmModal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
    });
  }
})();
