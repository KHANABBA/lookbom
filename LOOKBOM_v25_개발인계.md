# 룩봄 v25 개발 인계

[앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [매장](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#salon)

저장 실패 안내가 실제 상단 헤더 아래에 붙어 있어 매장 시술 기록을 아래로 내려 작성할 때도 안내와 재시도 버튼을 확인할 수 있도록 바꿨습니다. 저장되지 않은 변경이 있을 때만 브라우저에 페이지 이탈 확인을 요청하고, 복구하거나 정리하면 해제합니다. 브라우저의 확인창은 지원 여부와 사용자 조작에 따르며, 모바일 종료 등 모든 상황에서 뜨거나 미저장 내용을 복구한다고 보장하지 않습니다. 실패 안내가 남아 있다면 재저장 전 새로고침/종료를 피하세요. [브라우저 동작 근거](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event)

고객이 확정된 상담을 고쳐 다시 전달하고 재확정해도 매장에서 쓰던 네 칸의 시술 초안을 남깁니다. 바뀐 상담은 자동으로 덮어쓰지 않고 최신 내용을 확인한 뒤 명시적으로 초안을 불러와 이어갑니다. 완료·취소의 해당 초안 정리, 다른 카드 초안 보존과 공개/비공개 기록 분리는 유지합니다.

매장이 이미 저장한 결과 참조를 해당 상담에 연결한 경우에 한해, 현재 상담번호/revision과 기존 초안 기준이 맞으면 카드와 초안 revision을 한 번에 이어 붙여 불필요한 잠금을 줄였습니다. 오래된 초안, 임의 updateCard 옵션, 다른 동작, 종료된 카드, 중복 참조는 이 경로로 재결속하지 않습니다. 실제 이미지/촬영/미리보기/SDK 코드는 변경·호출하지 않았고 테스트는 가상 참조 ID 메타데이터만 사용했습니다. 카메라와 V95–V98 작업은 계속 보류합니다.

검증: 관련 비카메라16파일93 tests/실패0/건너뜀0, 변경 구문,72 assets 빌드, 실제8RAW pins 독립 소스 검토를 통과했습니다. 신규 이탈 경고1개와 시술4개 중2개가 수정 전 실패했고 수정 후 통과했습니다. 나머지2개는 기존 보호 동작의 회귀를 확인합니다. 공개 변경 nonHTML4개는 테스트 RAW와 동일합니다. 합성 controller/storage/lifecycle 이벤트 검증이며 실제 스크롤·브라우저 확인창·실폰·카메라/SDK/유료 호출의 검증이 아닙니다. 전체 suite/CI는 실행하지 않았고 보류된 카메라/렌즈 suite를 피하려 [skip ci]를 사용합니다.

소스8개는 고정 raw/canonical 계약을 따릅니다. package2/styles.css만 경로별 정확한 CRLF→LF를 허용하고 package JSON 의미도 동일하며 JS/모듈/테스트는 RAW exact입니다. ZIP은 canonical Git blob 전체와 self-excluded manifest를 검증합니다. 제한 경로/키 서명 검사는 완전한 비밀 탐지 보장이 아닙니다. 비밀·개인사진·좌표·마스크·프로필·의존성/cache/private 실험은 새로 포함하지 않았습니다. 보류한 고객 private draft API 테스트는 work에만 보존했으며 배포·공유 소스에 넣거나 실행하지 않았습니다.

복원: 별도 폴더에 압축해제하고 Node24의 LOOKBOM_interactive에서 npm ci --no-audit --no-fund 후 검증 JSON에 적힌 비카메라 파일만 node --test로 실행하세요. npm test 전체나 카메라 suite는 사용자 재개 전 실행하지 않습니다. npm run build와 npm start로 로컬 앱을 실행할 수 있습니다. 비밀은 별도 로컬 설정입니다. 다른 기기 전달·실제 로그인/SMS·서버 보관삭제는 미완입니다. 기존 자동화 한 개를30분으로 유지하며 Telegram은 보내지 않았습니다. G 정책/notice가 unavailable이면 로컬 원본을 유지하고 원격 Drive 검증을 별도로 기록합니다.
