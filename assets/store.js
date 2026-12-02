/* ============================================================
   FSM Book Club · review store
   ------------------------------------------------------------
   두 가지 모드로 동작합니다.

   1) supabase : assets/config.js 에 Supabase URL / anon key를 채우면
      Auth(이메일) + PostgREST(book_reviews) + Storage(reviews 버킷)를
      REST로 직접 호출합니다. SDK·CDN 의존성이 없습니다.
   2) local    : 설정이 비어 있으면 이 브라우저 안에서만 동작하는
      체험 모드. 계정/세션은 localStorage, 리뷰와 사진은 IndexedDB.

   데이터 모양 (두 모드 공통)
   { id, user_id, author, book_title, book_author, rating,
     oneliner, body, photo_url, created_at, updated_at }
   ============================================================ */
(function (global) {
  'use strict';

  var cfg = Object.assign(
    { supabaseUrl: '', supabaseAnonKey: '', storageBucket: 'reviews' },
    global.FSM_CONFIG || {}
  );

  // assets/config.js 를 고치지 않고도 연결을 바꿀 수 있게 (브라우저 콘솔용)
  try {
    var override = JSON.parse(global.localStorage.getItem('fsm.supabase') || 'null');
    if (override && override.url && override.key) {
      cfg.supabaseUrl = override.url;
      cfg.supabaseAnonKey = override.key;
      if (override.bucket) cfg.storageBucket = override.bucket;
    }
  } catch (e) { /* ignore */ }

  var MODE = (cfg.supabaseUrl && cfg.supabaseAnonKey) ? 'supabase' : 'local';
  var TABLE = 'book_reviews';

  /* ---------------------------------------------------------
     공통 helpers
     --------------------------------------------------------- */
  function uuid() {
    if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function nowISO() { return new Date().toISOString(); }

  function sanitizeText(v, max) {
    if (v == null) return '';
    return String(v).replace(/\u0000/g, '').trim().slice(0, max);
  }

  function normalize(input) {
    var rating = parseInt(input.rating, 10);
    if (!(rating >= 1 && rating <= 5)) rating = 5;
    return {
      book_title: sanitizeText(input.book_title, 120),
      book_author: sanitizeText(input.book_author, 80),
      rating: rating,
      oneliner: sanitizeText(input.oneliner, 80),
      body: sanitizeText(input.body, 4000)
    };
  }

  /* ---------------------------------------------------------
     LOCAL mode · IndexedDB + localStorage
     --------------------------------------------------------- */
  var LocalDB = (function () {
    var dbPromise = null;

    function open() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise(function (resolve, reject) {
        if (!global.indexedDB) { reject(new Error('IndexedDB를 사용할 수 없습니다.')); return; }
        var req = indexedDB.open('fsm-bookclub', 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains('reviews')) {
            var store = db.createObjectStore('reviews', { keyPath: 'id' });
            store.createIndex('created_at', 'created_at');
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error('IndexedDB 열기 실패')); };
      });
      return dbPromise;
    }

    function done(tx) {
      return new Promise(function (resolve, reject) {
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    }

    function request(req) {
      return new Promise(function (resolve, reject) {
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }

    return {
      all: async function () {
        var db = await open();
        var rows = await request(db.transaction('reviews', 'readonly').objectStore('reviews').getAll());
        return rows || [];
      },
      get: async function (id) {
        var db = await open();
        return request(db.transaction('reviews', 'readonly').objectStore('reviews').get(id));
      },
      put: async function (record) {
        var db = await open();
        var tx = db.transaction('reviews', 'readwrite');
        tx.objectStore('reviews').put(record);
        await done(tx);
        return record;
      },
      remove: async function (id) {
        var db = await open();
        var tx = db.transaction('reviews', 'readwrite');
        tx.objectStore('reviews').delete(id);
        await done(tx);
      }
    };
  })();

  var USERS_KEY = 'fsm.local.users';
  var LOCAL_SESSION_KEY = 'fsm.local.session';

  function readUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY) || '[]'); }
    catch (e) { return []; }
  }
  function writeUsers(list) { localStorage.setItem(USERS_KEY, JSON.stringify(list)); }

  function b64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function unb64(str) {
    var raw = atob(str), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function hashPassword(password, saltB64) {
    if (!(global.crypto && crypto.subtle)) {
      throw new Error('이 브라우저에서는 안전한 로그인을 지원하지 않습니다. Supabase 연결을 권장합니다.');
    }
    var enc = new TextEncoder();
    var key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: unb64(saltB64), iterations: 120000, hash: 'SHA-256' },
      key, 256
    );
    return b64(new Uint8Array(bits));
  }

  function randomSalt() {
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return b64(bytes);
  }

  function publicUser(row) {
    return { id: row.id, email: row.email, nickname: row.nickname || (row.email || '').split('@')[0] };
  }

  function readLocalSession() {
    try {
      var raw = JSON.parse(localStorage.getItem(LOCAL_SESSION_KEY) || 'null');
      if (!raw || !raw.user) return null;
      return raw.user;
    } catch (e) { return null; }
  }

  function writeLocalSession(user) {
    if (user) localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify({ user: user, at: Date.now() }));
    else localStorage.removeItem(LOCAL_SESSION_KEY);
  }

  function revokeUrls() { /* object URL 정리는 list 단계에서 교체 시 수행 */ }

  var localPhotoUrls = {};

  function localReviewView(row) {
    if (row.photo instanceof Blob) {
      if (!localPhotoUrls[row.id]) localPhotoUrls[row.id] = URL.createObjectURL(row.photo);
    }
    return {
      id: row.id,
      user_id: row.user_id,
      author: row.author,
      book_title: row.book_title,
      book_author: row.book_author || '',
      rating: row.rating,
      oneliner: row.oneliner || '',
      body: row.body || '',
      photo_url: row.photo instanceof Blob ? localPhotoUrls[row.id] : null,
      created_at: row.created_at,
      updated_at: row.updated_at
    };
  }

  /* ---------------------------------------------------------
     SUPABASE mode · REST
     --------------------------------------------------------- */
  var SB_SESSION_KEY = 'fsm.supabase.session';
  var sbSession = null;
  var refreshing = null;

  function readSbSession() {
    try { return JSON.parse(localStorage.getItem(SB_SESSION_KEY) || 'null'); }
    catch (e) { return null; }
  }
  function writeSbSession(s) {
    sbSession = s;
    if (s) localStorage.setItem(SB_SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SB_SESSION_KEY);
  }

  function sbUrl(path) {
    return cfg.supabaseUrl.replace(/\/+$/, '') + path;
  }

  function sbHeaders(extra, withAuth) {
    var h = Object.assign({
      'apikey': cfg.supabaseAnonKey,
      'Accept': 'application/json'
    }, extra || {});
    if (withAuth !== false) {
      h['Authorization'] = 'Bearer ' + (sbSession && sbSession.access_token ? sbSession.access_token : cfg.supabaseAnonKey);
    }
    return h;
  }

  async function refreshSession() {
    if (!sbSession || !sbSession.refresh_token) return null;
    if (refreshing) return refreshing;
    refreshing = (async function () {
      try {
        var res = await fetch(sbUrl('/auth/v1/token?grant_type=refresh_token'), {
          method: 'POST',
          headers: sbHeaders({ 'Content-Type': 'application/json' }, false),
          body: JSON.stringify({ refresh_token: sbSession.refresh_token })
        });
        if (!res.ok) { writeSbSession(null); return null; }
        var data = await res.json();
        var next = {
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_at: Date.now() + (data.expires_in || 3600) * 1000,
          user: data.user
        };
        writeSbSession(next);
        return next;
      } catch (e) {
        return null;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function sbFetch(path, options) {
    options = options || {};
    var retried = false;
    while (true) {
      var headers = sbHeaders(options.headers, options.auth !== false);
      var res = await fetch(sbUrl(path), {
        method: options.method || 'GET',
        headers: headers,
        body: options.body
      });
      if (res.status === 401 && !retried && sbSession && sbSession.refresh_token && options.auth !== false) {
        var fresh = await refreshSession();
        retried = true;
        if (fresh) continue;
      }
      return res;
    }
  }

  async function sbError(res) {
    var text = '';
    try { text = await res.text(); } catch (e) { /* ignore */ }
    var payload = null;
    try { payload = JSON.parse(text); } catch (e) { /* ignore */ }
    var err = new Error(
      (payload && (payload.msg || payload.message || payload.error_description || payload.error)) ||
      ('요청 실패 (' + res.status + ')')
    );
    err.status = res.status;
    err.code = payload && (payload.code || payload.error_code);
    err.payload = payload;
    return err;
  }

  function sbReviewView(row) {
    var photo = null;
    if (row.photo_path) {
      photo = sbUrl('/storage/v1/object/public/' + cfg.storageBucket + '/' + row.photo_path);
    }
    return {
      id: row.id,
      user_id: row.user_id,
      author: row.author,
      book_title: row.book_title,
      book_author: row.book_author || '',
      rating: row.rating,
      oneliner: row.oneliner || '',
      body: row.body || '',
      photo_url: photo,
      created_at: row.created_at,
      updated_at: row.updated_at
    };
  }

  async function uploadPhoto(blob, userId, reviewId) {
    var path = userId + '/' + reviewId + '-' + Date.now() + '.jpg';
    var res = await fetch(sbUrl('/storage/v1/object/' + cfg.storageBucket + '/' + path), {
      method: 'POST',
      headers: sbHeaders({
        'Content-Type': 'image/jpeg',
        'x-upsert': 'true',
        'cache-control': 'max-age=31536000'
      }),
      body: blob
    });
    if (!res.ok) throw await sbError(res);
    return path;
  }

  /* ---------------------------------------------------------
     Public API
     --------------------------------------------------------- */
  var Store = {
    mode: MODE,
    isSupabase: MODE === 'supabase',
    bucket: cfg.storageBucket,

    async init() {
      if (MODE === 'supabase') {
        sbSession = readSbSession();
        if (sbSession && sbSession.expires_at && sbSession.expires_at < Date.now() + 30000) {
          await refreshSession();
        }
      }
      return Store.getUser();
    },

    getUser() {
      if (MODE === 'supabase') {
        if (!sbSession || !sbSession.user) return null;
        var u = sbSession.user;
        return {
          id: u.id,
          email: u.email,
          nickname: (u.user_metadata && u.user_metadata.nickname) || (u.email || '').split('@')[0]
        };
      }
      return readLocalSession();
    },

    async signUp(email, password, nickname) {
      email = sanitizeText(email, 160).toLowerCase();
      nickname = sanitizeText(nickname, 24);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('이메일 주소를 확인해 주세요.');
      if (!password || password.length < 6) throw new Error('비밀번호는 6자 이상이어야 합니다.');
      if (!nickname) throw new Error('닉네임을 입력해 주세요.');

      if (MODE === 'supabase') {
        var res = await fetch(sbUrl('/auth/v1/signup'), {
          method: 'POST',
          headers: sbHeaders({ 'Content-Type': 'application/json' }, false),
          body: JSON.stringify({ email: email, password: password, data: { nickname: nickname } })
        });
        if (!res.ok) throw await sbError(res);
        var data = await res.json();
        if (data.access_token) {
          writeSbSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: Date.now() + (data.expires_in || 3600) * 1000,
            user: data.user
          });
          return { user: Store.getUser(), needsConfirm: false };
        }
        return { user: null, needsConfirm: true, email: email };
      }

      var users = readUsers();
      if (users.some(function (u) { return u.email === email; })) {
        throw new Error('이미 가입된 이메일입니다. 로그인해 주세요.');
      }
      var salt = randomSalt();
      var hash = await hashPassword(password, salt);
      var row = {
        id: uuid(),
        email: email,
        nickname: nickname,
        salt: salt,
        hash: hash,
        created_at: nowISO()
      };
      users.push(row);
      writeUsers(users);
      var user = publicUser(row);
      writeLocalSession(user);
      return { user: user, needsConfirm: false };
    },

    async signIn(email, password) {
      email = sanitizeText(email, 160).toLowerCase();
      if (!email || !password) throw new Error('이메일과 비밀번호를 입력해 주세요.');

      if (MODE === 'supabase') {
        var res = await fetch(sbUrl('/auth/v1/token?grant_type=password'), {
          method: 'POST',
          headers: sbHeaders({ 'Content-Type': 'application/json' }, false),
          body: JSON.stringify({ email: email, password: password })
        });
        if (!res.ok) throw await sbError(res);
        var data = await res.json();
        writeSbSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_at: Date.now() + (data.expires_in || 3600) * 1000,
          user: data.user
        });
        return Store.getUser();
      }

      var users = readUsers();
      var found = users.filter(function (u) { return u.email === email; })[0];
      if (!found) throw new Error('이메일이나 비밀번호가 맞지 않습니다.');
      var hash = await hashPassword(password, found.salt);
      if (hash !== found.hash) throw new Error('이메일이나 비밀번호가 맞지 않습니다.');
      var user = publicUser(found);
      writeLocalSession(user);
      return user;
    },

    async signOut() {
      if (MODE === 'supabase') {
        if (sbSession && sbSession.access_token) {
          try {
            await fetch(sbUrl('/auth/v1/logout'), {
              method: 'POST',
              headers: sbHeaders({ 'Content-Type': 'application/json' })
            });
          } catch (e) { /* 세션은 어차피 지웁니다 */ }
        }
        writeSbSession(null);
        return;
      }
      writeLocalSession(null);
    },

    async listReviews() {
      if (MODE === 'supabase') {
        var res = await sbFetch('/rest/v1/' + TABLE + '?select=*&order=created_at.desc');
        if (!res.ok) throw await sbError(res);
        var rows = await res.json();
        return (rows || []).map(sbReviewView);
      }
      var all = await LocalDB.all();
      all.sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
      return all.map(localReviewView);
    },

    async createReview(input) {
      var data = normalize(input);
      if (!data.book_title) throw new Error('책 제목을 입력해 주세요.');
      if (!data.oneliner) throw new Error('한줄평을 입력해 주세요.');
      var user = Store.getUser();
      if (!user) throw new Error('로그인이 필요합니다.');

      if (MODE === 'supabase') {
        var id = uuid();
        var photoPath = null;
        if (input.photo) photoPath = await uploadPhoto(input.photo, user.id, id);
        var row = Object.assign({
          id: id,
          user_id: user.id,
          author: user.nickname,
          photo_path: photoPath
        }, data);
        var res = await sbFetch('/rest/v1/' + TABLE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Prefer': 'return=representation' },
          body: JSON.stringify(row)
        });
        if (!res.ok) throw await sbError(res);
        var rows = await res.json();
        return sbReviewView((rows && rows[0]) || row);
      }

      var record = Object.assign({
        id: uuid(),
        user_id: user.id,
        author: user.nickname,
        created_at: nowISO(),
        updated_at: nowISO(),
        photo: input.photo || null
      }, data);
      await LocalDB.put(record);
      return localReviewView(record);
    },

    async updateReview(id, input) {
      var data = normalize(input);
      if (!data.book_title) throw new Error('책 제목을 입력해 주세요.');
      if (!data.oneliner) throw new Error('한줄평을 입력해 주세요.');
      var user = Store.getUser();
      if (!user) throw new Error('로그인이 필요합니다.');

      if (MODE === 'supabase') {
        var patch = Object.assign({ updated_at: nowISO() }, data);
        if (input.photo) {
          patch.photo_path = await uploadPhoto(input.photo, user.id, id);
        } else if (input.removePhoto) {
          patch.photo_path = null;
        }
        var res = await sbFetch('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(user.id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Prefer': 'return=representation' },
          body: JSON.stringify(patch)
        });
        if (!res.ok) throw await sbError(res);
        var rows = await res.json();
        if (!rows || !rows.length) throw new Error('수정할 리뷰를 찾지 못했거나 권한이 없습니다.');
        return sbReviewView(rows[0]);
      }

      var existing = await LocalDB.get(id);
      if (!existing) throw new Error('리뷰를 찾지 못했습니다.');
      if (existing.user_id !== user.id) throw new Error('본인이 쓴 리뷰만 수정할 수 있습니다.');
      if ((input.photo || input.removePhoto) && localPhotoUrls[id]) {
        URL.revokeObjectURL(localPhotoUrls[id]);
        delete localPhotoUrls[id];
      }
      var next = Object.assign({}, existing, data, { updated_at: nowISO() });
      if (input.photo) next.photo = input.photo;
      else if (input.removePhoto) next.photo = null;
      await LocalDB.put(next);
      return localReviewView(next);
    },

    async deleteReview(id) {
      var user = Store.getUser();
      if (!user) throw new Error('로그인이 필요합니다.');

      if (MODE === 'supabase') {
        var res = await sbFetch('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(user.id), {
          method: 'DELETE',
          headers: { 'Prefer': 'return=minimal' }
        });
        if (!res.ok) throw await sbError(res);
        return true;
      }

      var existing = await LocalDB.get(id);
      if (!existing) return true;
      if (existing.user_id !== user.id) throw new Error('본인이 쓴 리뷰만 지울 수 있습니다.');
      await LocalDB.remove(id);
      if (localPhotoUrls[id]) { URL.revokeObjectURL(localPhotoUrls[id]); delete localPhotoUrls[id]; }
      return true;
    },

    /** 카카오톡/인스타 공유용: 사진 원본 Blob을 얻습니다 (가능한 경우). */
    async photoBlob(review) {
      if (!review || !review.photo_url) return null;
      try {
        var res = await fetch(review.photo_url);
        if (!res.ok) return null;
        return await res.blob();
      } catch (e) {
        return null;
      }
    },

    resetLocalDemo() {
      // 체험 모드 데이터를 지우고 싶을 때 콘솔에서: FSMStore.resetLocalDemo()
      if (MODE !== 'local') return;
      localStorage.removeItem(USERS_KEY);
      localStorage.removeItem(LOCAL_SESSION_KEY);
      try { indexedDB.deleteDatabase('fsm-bookclub'); } catch (e) { /* ignore */ }
    }
  };

  global.FSMStore = Store;
})(window);
