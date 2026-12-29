# 룩봄 v14 · 최신 소스와 테스트 인계

[모바일 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/mobile.html#customer) · [고객 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#customer) · [미용실](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#salon) · [함께 써보기](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/#both) · [헤어 시뮬레이터](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/hair-lab.html) · [공동 소스](https://github.com/KHANABBA/lookbom)

최신 기준은 이 문서와 [LOOKBOM_integration_status.json](LOOKBOM_integration_status.json)입니다. 같은 폴더의 과거 버전 안내는 이 v14 기록을 우선합니다.

## 바로 실행하기

공동 소스의 `LOOKBOM_interactive/`에서 Node24로 `npm ci` → `npm run check` → `npm test` → `npm run build` → `npm start`를 실행합니다. 개발 주소는 http://localhost:4173 입니다. 실제 값은 로컬 환경에만 설정하며 `.env.example`의 변수 이름을 참고합니다. 공개 저장소에 API 키·토큰·개인 사진·브라우저 프로필을 넣지 않습니다.

## 이번에 반영한 흐름

팀원 최신 v5 시안(개발16/안내15)을 실제 기존 앱에 반영했습니다. 사진 중심 시작 화면, 스타일 발견, 상담 작성·전달·답장·확정, 고객/미용실 함께 보기를 제공합니다. 상담 취소는 이력으로 보존하고 다시 상담하면 새 번호를 만듭니다. 사진 요청에는 사진만 붙여 확정 상태를 유지합니다. 미용실은 원선택/대안, 예상 시간·가격, 함께 확인, 완료 기록을 사용합니다. 결과 사진은 고객이 직접 사용 범위를 고른 뒤 이 기기에 보관하며 삭제·홍보 철회·매장 처리 확인을 구분합니다. 고객 공개 내보내기에 매장 메모를 넣지 않습니다.

## 실제 연결 범위

상담·알림·매장 신청·사진/기록은 같은 브라우저/기기의 실제 로컬 기능입니다. 실제 계정/매장 인증·지도 확인·문자/알림톡·다른 기기 전송·서버 권한/보관삭제·하루3회 제한이 완성된 서비스가 아닙니다. 사진 기한 표시는 이 기기의 화면 계산이며 원격 삭제의 증거가 아닙니다. 외부 홍보 게시 중단은 매장의 확인 기록입니다.

사진 AI는 기존 로그인과 전송 동의, 서버 전용 키·유효 크레딧이 필요한 별도 기능입니다. 기본 실시간 헤어 카메라에는 API 키가 필요하지 않습니다. 실시간 카메라 프레임은 기기 안에서 처리합니다.

## 검증과 남은 일

자동218검사·구문·빌드(68 assets, 10,276,959 bytes), 실제 앱 UI 7+4단계와 별도 큐4검사를 통과했습니다. 최종 좁은 화면 보정 후 320/360px의 한줄 CTA(각242×48/282×48), 가로 overflow0과 깨진 이미지0을 확인했습니다. 새 유료 API 호출0회이며 실제 휴대폰/사용자 얼굴/OS 권한·속도·발열은 검증하지 않았습니다. 상세 범위는 [앱 검증 기록](LOOKBOM_interactive/VALIDATION.md)을 참고하세요.

내부 헤어 V14 실험은 이번 UI 릴리스에 포함하지 않았고 운영 헤어 코드 변경은0입니다. `SIDE_BACK_PREVIEW_ENABLED=false`를 유지합니다. 완전한 기존 머리 제거·숨겨진 머리/피부/옷 복원·자연스러움은 미완입니다. 과거 헤어 실패 증거와 기존 도구는 보존합니다.

## 배포와 협업 기준

- Site 소스: `591b00d174216e6925667f38caa5e5ee836de7d6`
- 저장 버전: `appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_fb56ed2507948191a6d8ae9013d39a8c`
- 배포 ID: `appgdep_6b33666ad1748191a2432cffb6057e88` (succeeded, 기존 public URL/환경 revision1)
- 공동 저장소의 `main`에 있는 앱 소스는 위 Site 소스와 전수 대조합니다. 실행별 CI 결과는 GitHub Actions와 현재 상태 JSON의 검증 커밋을 확인하세요.
- 파일별 해시는 [SOURCE_MANIFEST.json](SOURCE_MANIFEST.json), 현재 상태는 [LOOKBOM_integration_status.json](LOOKBOM_integration_status.json)에 있습니다.

[Fork/PR 안내](CONTRIBUTING.md) 또는 [팀원 제출 폴더](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD)로 변경 소스·기준 커밋·전후 화면·검증 로그를 전달합니다. 소스 공유 권한과 Sites 운영 배포 권한은 별개입니다.

Node24 Linux의 검증 커밋 `7f4abb0c51015ec728c3446bfa76dfa50f911dcb`에서 자동218검사·빌드와 기존 작성 도구 검사가 통과했습니다. [CI 결과](https://github.com/KHANABBA/lookbom/actions/runs/52477296472). 이후 인계 메타데이터 변경은 앱 파일을 바꾸지 않습니다.
