# UI22 기능 소스·CI·로컬 ZIP 검증 완료 — 원격 검증 별도

기능 커밋 [df603babaa47de268e7e16cc2389d49274f05afe](https://github.com/KHANABBA/lookbom/commit/df603babaa47de268e7e16cc2389d49274f05afe), native source eeae640e013b163408b0d85991d7236758f8be16. [CI 52918178013](https://github.com/KHANABBA/lookbom/actions/runs/52918178013)가 check·279 tests/0실패/0건너뜀·71 assets 빌드에 성공했습니다. Linux worker 10,332,717 B와 Windows worker 10,333,789 B는 플랫폼별 기록이며 바이트 동일성을 주장하지 않습니다.

로컬 `LOOKBOM_external_source_v22_qualified_verified.zip`: 15,059,662 B, SHA-256 `b6453713a996cbdf09569eab4635072647e0cb18dc977a240b428eb8603642fa`, MD5 `83f19b1fd7a2a71f153be0063b0fd0ac`. F22 canonical Git 기준 200 files / 199 payload와 self-excluded manifest를 검증한 Root receipt를 소비했습니다. 이 helper는 ZIP이나 테스트를 다시 실행하지 않았습니다. ZIP은 F22를 보존하며 이 후속 루트 메타데이터 변경을 포함하지 않습니다.

공유 입력 4개 중 2개는 RAW/canonical exact, package JSON 2개는 고정 계약의 CRLF→LF와 JSON 의미 동일성만 허용합니다. 공개 client.js RAW 1개와 HTML root/resource smoke 2개만 확인됐습니다. 전체 사이트·native picker·브라우저 상호작용·실폰·헤어 품질은 승인하지 않습니다.

Drive 검증은 별도 실제 receipt에 기록하며 이 helper는 원격 검증 여부를 주장하지 않습니다. 여기에는 새 원격 ID·URL이나 미래 M22 SHA를 만들지 않았습니다. 앱 트리는 고정 F22와 같고 루트 메타데이터 8개만 갱신합니다. 실제 인증·SMS·기기 간 전달·서버 보관삭제는 미완입니다. 비밀·개인사진·좌표·마스크·프로필·비공개 실험은 공유하지 않습니다.

## Previous handoff text — preserved history

# 현재 기준 — LOOKBOM v22

[공개 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site) · [현재 상태](LOOKBOM_integration_status.json) · [파일 해시](SOURCE_MANIFEST.json)

같은 min/max 값의 반복 대입을 막아 네이티브 날짜 입력의 노드·초점과 작성 중 값을 보존하고, 공유 상담카드의 아침 손질 설명 중복을 제거했습니다. 미완성 날짜/시간의 저장·전송 거부와 기존 UI20/21 동의·프로필·독립선택 동작은 유지합니다. 이전 UI21 성공은 역사로 보존합니다.

실제 고정 증거의 자동279/279·실패/건너뜀0·구문·빌드71assets/10,333,789B를 확인했습니다. 테스트를 다시 실행한 것은 아닙니다. 입력4개 중 2개 raw/canonical exact, 2개는 Root 계약에 지정된 경로·크기·SHA의 CRLF→LF만 허용하며 JSON 의미도 같습니다. 공개 web 1개는 테스트 RAW snapshot과 정확히 비교하고 공유본 canonical SHA는 별도로 기록합니다. HTML2개 root/resource smoke는 전체 사이트·상호작용·실폰 승인이 아닙니다.

Native22 source eeae640e013b163408b0d85991d7236758f8be16; saved appgprj_6b319b755f4481919ecbe6244311e6c3~appgver_a257c93aca7081919319b67393a5f762; deployment appgdep_6b35f7e4f7188191a6a45f2747e2ee9a succeeded. 브라우저/실폰 QA는 사용자 Escape 이후 미검증입니다. CI/공유 커밋/ZIP/원격검증은 Owner 별도 실제 증거 전까지 미확정입니다.

상담은 같은 브라우저의 로컬 기능입니다. 실제 로그인·매장승인·다른 기기 전달·SMS/알림톡·쿼터·서버 자동삭제는 미완이며 헤어 품질을 승인하지 않습니다. 이 스크립트는 SDK·카메라·유료API·네트워크·배포·업로드·Telegram발송·STATE/lock변경을 하지 않습니다. 비밀·개인사진·좌표·마스크·프로필·비공개 실험은 공유하지 않습니다. G: 미탑재를 업로드 성공으로 간주하지 않습니다.

복원은 별도 폴더에 압축해제 후 Node24에서 LOOKBOM_interactive npm ci/check/test/build/start; 비밀은 로컬에 별도 설정합니다.

