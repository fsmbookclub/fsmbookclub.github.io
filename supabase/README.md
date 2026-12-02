# FSM Book Club · 리뷰 기능 연결하기 (Supabase)

홈페이지의 리뷰·로그인·사진 기능은 **설정이 비어 있으면 체험 모드**로 동작합니다.
(계정과 리뷰가 그 브라우저에만 저장되고, 다른 기기와 공유되지 않습니다.)

모임원끼리 같은 리뷰를 함께 보려면 아래 4단계만 하면 됩니다. 10분이면 끝납니다.

## 1. Supabase 프로젝트 만들기

1. <https://supabase.com> 에서 무료로 가입 → **New project**
2. 이름은 `fsm-bookclub` 등 아무거나, 리전은 **Northeast Asia (Seoul)** 를 권장합니다.
3. 프로젝트가 준비될 때까지 1~2분 기다립니다.

## 2. 스키마 넣기

1. 왼쪽 메뉴 **SQL Editor** → **New query**
2. 이 폴더의 [`schema.sql`](./schema.sql) 내용을 통째로 붙여 넣고 **Run**
   - `book_reviews` 테이블, RLS 정책, `reviews` Storage 버킷, updated_at 트리거가 한 번에 만들어집니다.

## 3. 로그인 방식 켜기

1. **Authentication → Sign In / Providers → Email** 이 켜져 있는지 확인
2. **Authentication → Sign In / Providers → Email → Confirm email**
   - **끄면** 가입 즉시 로그인됩니다. (모임에서 쓰기 편함)
   - **켜면** 가입 확인 메일의 링크를 눌러야 로그인됩니다. (스팸으로 가기 쉬움)
3. 필요하면 **Authentication → URL Configuration → Site URL** 을
   `https://fsmbookclub.github.io/` 로 바꿔 두세요.

## 4. 키 붙여 넣기

**Project Settings → API** 에서 두 값을 복사해 `assets/config.js` 에 넣습니다.

```js
window.FSM_CONFIG = {
  supabaseUrl: 'https://xxxxxxxx.supabase.co',   // Project URL
  supabaseAnonKey: 'eyJhbGciOi...',              // anon public key
  storageBucket: 'reviews'
};
```

저장 후 커밋하면 끝입니다. (anon key는 브라우저에 노출되도록 만든 공개 키입니다.
service_role 키는 **절대** 넣지 마세요.)

> 파일을 고치지 않고 시험해 보려면 브라우저 콘솔에서
> `localStorage.setItem('fsm.supabase', JSON.stringify({url:'https://xxx.supabase.co', key:'anon-key'}))`
> 후 새로고침하면 그 브라우저만 Supabase에 연결됩니다.

## 동작 방식 메모

- 로그인: Supabase Auth REST (`/auth/v1/token`) — SDK 없이 `fetch`로 직접 호출합니다.
- 리뷰: `book_reviews` 테이블 (PostgREST).
- 사진: `reviews` 버킷에 `{user_id}/{review_id}-{timestamp}.jpg` 로 업로드하고
  공개 URL로 읽습니다. 업로드 전에 브라우저에서 긴 변 1200px / JPEG 0.82로 줄입니다.
- 수정·삭제는 RLS(`auth.uid() = user_id`)가 서버에서 최종 차단합니다.
  화면에서도 본인 리뷰에만 수정/삭제 버튼이 보입니다.
- 인스타 스토리 카드(1080×1920 PNG)는 브라우저 Canvas로만 만들고 서버에 저장하지 않습니다.
