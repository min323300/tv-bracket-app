/**
 * 블로그 문의 페이지(ask/) → 텔레그램 알림 중계 스크립트
 *
 * 고객이 문의 페이지에서 [문의 보내기]를 누르면, 이 스크립트가 받아서
 * 사장님 텔레그램으로 문의 내용 + 첨부 사진을 보내 줍니다.
 * 고객 정보는 GitHub에 남지 않고 텔레그램으로만 전달됩니다.
 *
 * 처음 한 번만 하는 설정 (자세한 순서는 README "블로그 문의 → 텔레그램 알림" 참고)
 * 1) script.google.com → [새 프로젝트] → 이 파일 내용을 전부 붙여넣고 저장
 * 2) 아래 BOT_TOKEN 에 텔레그램 BotFather 가 준 토큰을 붙여넣기
 *    (토큰은 이 구글 스크립트에만 넣으세요. GitHub 에는 절대 올리지 마세요.)
 * 3) 텔레그램에서 내 봇에게 아무 말이나 한 번 보내기 (예: 안녕)
 * 4) 위쪽 함수 선택에서 [연결하기] 를 고르고 ▶ 실행 → 권한 허용
 *    → 텔레그램에 "연결 완료" 메시지가 오면 성공
 * 5) [배포] → [새 배포] → 유형: 웹 앱, 실행 계정: 나, 액세스 권한: 모든 사용자 → 배포
 * 6) 나온 웹 앱 URL(https://script.google.com/macros/s/.../exec)을 알려주면 문의 페이지에 연결해 드려요.
 */
const BOT_TOKEN = '여기에_텔레그램_봇_토큰_붙여넣기';

const MAX_PHOTOS = 4;

/** 4)에서 한 번 실행: 내 텔레그램 대화방 번호를 찾아 저장하고 시험 메시지를 보냄 */
function 연결하기() {
  const res = tg_('getUpdates', { limit: 100 });
  const ups = (res.result || []).filter(u => u.message && u.message.chat);
  if (!ups.length) throw new Error('봇에게 온 메시지가 없어요. 텔레그램에서 내 봇에게 "안녕"이라고 보낸 뒤 다시 실행해 주세요.');
  const chatId = String(ups[ups.length - 1].message.chat.id);
  PropertiesService.getScriptProperties().setProperty('CHAT_ID', chatId);
  tg_('sendMessage', { chat_id: chatId, text: '✅ 연결 완료! 이제 블로그 문의가 여기로 옵니다.' });
  Logger.log('연결 완료. 대화방 번호: ' + chatId);
}

/** 배포 후 웹 앱 주소를 브라우저로 열면 동작 여부만 알려 줌 */
function doGet() {
  return out_({ ok: true, ready: !!chatId_() });
}

/** 문의 페이지에서 보낸 내용을 텔레그램으로 전달 */
function doPost(e) {
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return out_({ ok: true }); // 자동 스팸 봇이 채우는 숨은 칸
    const phone = clean_(d.phone, 20);
    if (!/\d{3,}/.test(phone)) return out_({ ok: false, error: 'phone' });

    // 같은 번호로 1분 안에 여러 번 오는 중복 제출 막기
    const cache = CacheService.getScriptCache();
    const key = 'p' + phone.replace(/\D/g, '');
    if (cache.get(key)) return out_({ ok: true, dup: true });
    cache.put(key, '1', 60);

    const chatId = chatId_();
    if (!chatId) return out_({ ok: false, error: 'not_connected' });

    const lines = [
      '📺 새 설치 문의 (블로그)',
      '',
      '👤 이름: ' + (clean_(d.name, 30) || '-'),
      '📞 연락처: ' + phone,
      '📍 주소: ' + (clean_(d.address, 150) || '-'),
      '🖥 모델명: ' + (clean_(d.model, 60) || '(사진 참고)'),
      '📏 TV 크기: ' + (clean_(d.size, 20) || '-'),
      '🔩 브라켓: ' + (clean_(d.bracket, 20) || '-'),
      '🧱 벽: ' + (clean_(d.wall, 20) || '-'),
      '📅 희망 날짜: ' + (clean_(d.date, 40) || '-'),
      '⏰ 희망 시간: ' + (clean_(d.time, 30) || '-'),
      '📝 요청사항: ' + (clean_(d.memo, 500) || '-'),
      '',
      '사진 ' + ((d.photos || []).length) + '장 첨부'
    ];
    tg_('sendMessage', { chat_id: chatId, text: lines.join('\n') });

    (d.photos || []).slice(0, MAX_PHOTOS).forEach((p, i) => {
      const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(String(p.data || ''));
      if (!m) return;
      const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), 'image/' + m[1],
        (clean_(p.label, 20) || '사진') + '-' + (i + 1) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]));
      // 파일(문서)로 보내면 텔레그램에서 원본 화질로 바로 다운로드할 수 있음
      tg_('sendDocument', { chat_id: chatId, caption: (clean_(p.label, 20) || '사진') + ' · ' + phone, document: blob });
    });
    return out_({ ok: true });
  } catch (err) {
    console.error(err);
    return out_({ ok: false, error: 'server' });
  }
}

function chatId_() {
  return PropertiesService.getScriptProperties().getProperty('CHAT_ID');
}

function tg_(method, payload) {
  if (!/^\d+:[\w-]{20,}$/.test(BOT_TOKEN.trim())) {
    throw new Error('맨 위 BOT_TOKEN 이 비어 있거나 모양이 틀려요. BotFather 가 준 토큰(숫자:영문)을 따옴표 안에 그대로 붙여넣고 저장해 주세요.');
  }
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + BOT_TOKEN.trim() + '/' + method, {
    method: 'post', payload: payload, muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  let j = {};
  try { j = JSON.parse(res.getContentText() || '{}'); } catch (e) { /* 텔레그램이 JSON 이 아닌 응답을 준 경우 */ }
  if (code === 401 || code === 404) {
    throw new Error('봇 토큰이 틀렸어요(텔레그램 ' + code + '). BotFather 에서 토큰을 다시 복사해 BOT_TOKEN 에 붙여넣고 저장해 주세요.');
  }
  if (!j.ok) throw new Error('텔레그램 오류: ' + (j.description || code));
  return j;
}

function clean_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim().slice(0, max);
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
