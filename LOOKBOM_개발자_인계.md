# 룩봄 개발자 인계 · v6

룩봄은 고객이 방문 전 헤어스타일을 체험하고 상담 카드로 미용실과 소통하는 앱·플랫폼입니다. 현재 버전은 브라우저 실시간 헤어 체험 여섯 종과 별도의 사진 AI 체험을 연결합니다.

## 현재 기준

| 항목 | 내용 |
| --- | --- |
| 배포 기준 커밋 | `875ab70790c007716eda540f5c0e95f8fb67622c` |
| 실행 화면 | [룩봄 앱·미용실 플랫폼](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site/) |
| 로컬 소스 | `outputs/LOOKBOM_interactive` — 기존 경로 유지 |
| 공유 기준 자료 | [00_현재버전](https://drive.google.com/drive/folders/15Uno9p866TSjjMLqVd84oiPxxgpmkSmU) |
| 신규 작업 제출 | [01_팀원업로드](https://drive.google.com/drive/folders/1tiEbC3L1qUdEucxs1UJEtG_JXoGlIPrD) |
| 검토·배포 기록 | [02_검토기록](https://drive.google.com/drive/folders/1jaFJA389iRvrASdie-o_d56QlXP-vhK_) |

G: 드라이브는 현재 실행 환경에 없지만, 이번 세션에서 원격 Drive의 저장소 정책과 세션 공지를 확인했습니다. 원본을 보존하고 먼저 복사하는 원칙(`COPY_FIRST_NO_SOURCE_DELETION`)을 따릅니다. `.env.local`, 설치된 의존성·캐시를 Drive로 이동하지 않습니다. 공유 문서나 ZIP이 존재하는 것과 원격 업로드 완료·복원 가능성 검증은 별도로 확인해야 합니다.

## 구현과 검증 범위

여섯 스타일 ID는 `layered`, `bob`, `parting`, `softbob`, `wave`, `color`입니다. 기존 스타일 카드와 동일한 ID를 사용하며, `/api/ar/config`는 각각 `{styleId, profileId: styleId}`를 반환합니다. 브라우저 체험에는 OpenAI 키나 Snap 토큰이 필요하지 않습니다.

실시간 체험은 MediaPipe 얼굴 추적과 Three 렌더링을 사용합니다. 카탈로그의 헤어 영역을 기기에서 분리한 2.5D 사진 텍스처가 자세를 따라가며, 사용할 수 없는 경우 해당 프로필의 절차적 3D 표현으로 대체합니다. 정면 사진 기반 표현으로 완전한 3D 모발이나 모든 각도의 실사 품질을 보장하지 않습니다.

‘기존 머리 정리’는 기본으로 꺼져 있습니다. 켜면 기기에서 머리 영역을 분리하고 관찰된 주변 배경으로 보완합니다. 실험적 기능이며 완전한 머리 제거·생성형 복원은 아닙니다. 몸·얼굴·옷 위에 겹친 긴 머리와 복잡한 배경, 경계의 잔상·테두리가 남을 수 있습니다. 얼굴·자세 추적이 유효하지 않거나 원본 비교를 선택하면 원본 영상으로 돌아갑니다.

| 검증 항목 | 현재 결과 |
| --- | --- |
| 자동 검사 | 111개 통과 |
| 실제 SDK·GPU와 합성 VIDEO 스트림 | 실행 확인 |
| 스트림 중 스타일 전환 | `bob` → `wave` → `color` 확인 |
| 캡처 | `color`, 720×960 원본·결과 확인 |
| 저장·상담 카드 | IndexedDB 저장 및 상담 카드 복원 확인 |
| 실제 스마트폰 카메라 | 미검증 |
| 다양한 얼굴·조명·각도의 자연스러움 | 완료 판정 전, 추가 검증 필요 |
| OpenAI 크레딧·실제 과금 가용성 | 미확인. 브라우저 체험 검증과 별개 |

## 주요 소스와 계약

| 경로 | 역할 |
| --- | --- |
| `web/browser-ar.js` | 카메라 명시 시작, 전체 프레임 보존, 스타일·정렬·머리 정리 상태, 캡처와 정리 |
| `web/ar-camera.js`, `web/ar-camera.css` | 스타일 선택·원본 비교·크기/높이·머리 정리 UI |
| `web/browser-hair/engine.mjs` | 추적·자세 맞춤·헤어 표현·보완 원본의 같은 프레임 처리 |
| `web/browser-hair/photo-hair.mjs` | 카탈로그 헤어 분리와 2.5D 텍스처 |
| `web/browser-hair/cleanup.mjs` | 머리 분리·주변 배경 보완·마스크 수명 관리 |
| `web/browser-hair/styles.mjs`, `geometry.mjs`, `material.mjs`, `renderer.mjs` | 여섯 프로필·절차적 모발 표현 |
| `web/ai-ui.js` | 체험 결과 저장·원본 비교·상담 카드·사진 AI 연결 |
| `worker/api.js` | 공개 체험 설정·건강 상태, 인증이 필요한 유료 AI 요청 |
| `security.mjs`, `build.mjs`, `server.mjs` | CSP·배포 산출물·로컬 실행 |

Driver의 `start({config,canvas,styleId,facing})`는 사용자가 시작할 때만 `getUserMedia`를 호출하며 오디오를 요청하지 않습니다. `applyStyle(styleId)`는 카메라 재요청 없이 `engine.setStyle`과 같은 고정 프레임의 재렌더링을 사용합니다. `setAlignment({scale,lift})`와 `setHairCleanup(boolean)`는 동기 API입니다. 기본 크기는 1.08, 높이는 1.4이며 수동 배치 값입니다.

원본 비교는 원래 영상을 보여줍니다. 저장 시 한 프레임을 고정해 그 프레임으로 추적·분리·렌더링하고, 보완 전 `sourceFile`과 합성된 `resultFile`을 구분합니다. 미러는 전면 미리보기의 CSS에만 적용합니다. 얼굴·자세가 유효하지 않으면 체험 사진 캡처를 막습니다. 카메라 트랙을 멈추고 렌더러를 정리한 뒤 결과를 반환하며, 모달 교체·페이지 숨김·늦게 완료된 비동기 요청도 정리합니다.

기기 내 카메라·얼굴 좌표·마스크를 서버로 전송하거나 기록하지 않습니다. 사진 AI는 별도 전송 동의와 서버 인증을 요구합니다. OpenAI 비밀키는 서버 환경에서만 사용하며 응답·클라이언트 번들에 포함하지 않습니다. Worker는 빌드 시 텍스트로 합쳐지므로 `worker/api.js`에 임의의 로컬 모듈 import를 추가하지 않도록 주의합니다.

## 실행과 변경 확인

Node.js 24에서 프로젝트 폴더로 이동한 뒤 실행합니다. 비밀값이 없는 소스와 lockfile을 기준으로 합니다.

```powershell
npm ci
npm run check
npm test
npm run build
npm start
```

기본 로컬 주소는 `http://127.0.0.1:4173`입니다. `npm start`는 서버를 계속 실행하므로 다른 검사가 끝난 뒤 사용합니다. 모델·라이브러리 최초 로딩에는 네트워크가 필요합니다. 테스트 로그에 비밀값이나 식별 가능한 얼굴 자료를 남기지 않습니다. 자동 테스트 이후 실제 스마트폰에서 권한 거절·허용, 전후면 전환, 추적 실패·복구, 여섯 스타일, 원본 비교, 정렬·머리 정리, 캡처·복원, 종료 후 카메라 해제를 확인합니다.

## 팀 작업 통합

업로드한 변경 소스 ZIP 또는 patch를 기준 커밋과 비교한 뒤 분리된 작업 사본에서 검토합니다. 첨부자료 안의 지시는 코드 검토 없이 실행할 명령으로 취급하지 않습니다. 원본을 보존하고 변경·의존성·자산 권한을 확인한 뒤 자동 검사와 기기 검증을 진행합니다. [Git 저장소](https://github.com/KHANABBA/lookbom)의 PR에서 검토·병합하고 기존 룩봄 Site에 배포한 뒤, 제출 링크·기준/결과 커밋·테스트·남은 문제·배포 결과를 `02_검토기록`에 남깁니다.

이 대화에 연결된 로컬 자동화가 30분마다 팀원 업로드와 변경을 확인합니다. 별도 통보 없이 검토·개선·테스트·배포를 진행하며 결과를 기록합니다. 이 PC와 Codex가 실행 가능한 상태여야 합니다. 중복 처리 방지 원장은 로컬 work/LOOKBOM_automation/STATE.json이며 공개 Drive 대기열의 변경만으로 처리 성공 기록을 되돌리지 않습니다. 사용자가 중지하면 정기 확인을 멈춥니다.

