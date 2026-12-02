/* ============================================================
   FSM Book Club · 연결 설정
   ------------------------------------------------------------
   아래 두 값을 채우면 리뷰가 Supabase에 저장되어 모임원 모두가
   같은 기록을 함께 봅니다. 비워 두면 이 브라우저에서만 동작하는
   '체험 모드'로 실행됩니다.

   1) https://supabase.com 에서 프로젝트를 만들고
   2) Project Settings → API 에서 Project URL 과 anon public key 를 복사해
      아래에 붙여 넣습니다. (anon key는 공개되어도 되는 키입니다)
   3) SQL Editor 에서 supabase/schema.sql 을 실행합니다.
   4) Authentication → Providers → Email 을 켜고,
      'Confirm email'을 끄면 가입 즉시 로그인됩니다.
      (켜 두면 가입 확인 메일의 링크를 눌러야 로그인됩니다)

   ※ 파일을 고치지 않고 연결하려면 브라우저 콘솔에서
     localStorage.setItem('fsm.supabase', JSON.stringify({url:'https://xxx.supabase.co', key:'anon-key'}))
     후 새로고침해도 됩니다.
   ============================================================ */
window.FSM_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  storageBucket: 'reviews'
};
