// 사업자 정보 (전자상거래법 표시 의무) — 이 파일 한 곳만 고치면
// 게임 소개(/intro/) 푸터 · 사업자 정보 · 이용약관 · 환불정책 · 개인정보처리방침에 모두 반영돼요.
// 빈 칸('')인 항목은 화면에 표시되지 않아요. 정보가 확정되면 채워 주세요.
window.LUMI_BUSINESS = {
  /** 상호 */
  company: '루나아울',
  /** 대표자 성명 */
  ceo: '김도연',
  /** 사업자등록번호 (예: 123-45-67890) */
  bizNo: '467-61-00806',
  /** 통신판매업 신고번호 (예: 제2026-서울강남-01234호) — 신고 처리 완료 후 입력 */
  mailOrderNo: '',
  /** 사업장 주소 */
  address: '경기도 고양시 일산동구 일산로463번길 23-3',
  /** 고객센터 전화번호 */
  phone: '010-8868-1421',
  /** 고객센터 이메일 */
  email: 'kdy20716@gmail.com',
  /** 호스팅 서비스 제공자 */
  hosting: 'Vercel · Oracle Cloud',
};

/** [label, value] 목록 (빈 값 제외) */
window.LUMI_BUSINESS_LINES = function () {
  var b = window.LUMI_BUSINESS || {};
  return [
    ['상호', b.company],
    ['대표자', b.ceo],
    ['사업자등록번호', b.bizNo],
    ['통신판매업 신고번호', b.mailOrderNo],
    ['주소', b.address],
    ['전화', b.phone],
    ['이메일', b.email],
    ['호스팅 제공자', b.hosting],
  ].filter(function (x) { return !!x[1]; });
};

// 정적 페이지: <div data-lumi-business></div> 자리에 사업자 정보를 채움
(function () {
  function fill() {
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var html = window.LUMI_BUSINESS_LINES().map(function (x) {
      var v = x[0] === '이메일' ? '<a href="mailto:' + esc(x[1]) + '">' + esc(x[1]) + '</a>' : esc(x[1]);
      return '<span><b>' + esc(x[0]) + '</b> ' + v + '</span>';
    }).join(' <i aria-hidden="true">|</i> ');
    document.querySelectorAll('[data-lumi-business]').forEach(function (el) { el.innerHTML = html; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill);
  else fill();
})();
