# 룩봄 · A3 AI 헤어 상담 프로토타입 v4

프로젝트 버전은 `4.0.0`입니다. A3 사슴 심볼과 슬레이트 `#283541` / 라일락 `#C9BFE9` 디자인을 유지하면서 실시간 헤어 AR의 통합 대상으로 **Snap Camera Kit Web 1.24.1**을 선택했습니다. 일반 카메라 촬영과 기존 사진 기반 AI 분석·합성·상담 기능은 유지합니다.

**현재 Snap 계정·앱 토큰·웹 호환 헤어 Lens가 없어 실시간 헤어 변형과 움직임 추종은 미활성·성공 미검증입니다.** SDK 설치와 구성 API 준비가 헤어 AR 실행 완료를 뜻하지 않습니다. 코드 배포 상태와 실제 AR 실행 검증은 별도로 기록합니다.

## v4 구현 상태

| 구분 | 현재 상태 |
| --- | --- |
| SDK와 번들 | `@snap/camera-kit@1.24.1`, `esbuild@0.28.2` 설치, SDK 번들을 로컬 웹 자산으로 제공하도록 준비 |
| 전이 의존성 | `uuid@11.1.1` override 적용 후 `npm audit` 0건 확인. SDK가 사용하는 UUID 함수 경로는 `v4()`이며 Camera Kit 버전과 별개 |
| 서버 구성 API | `/api/ar/config` 구현 완료. 기존 29개와 새 구성 API 9개를 합쳐 서버 테스트 38개 통과 |
| UI·SDK 드라이버 | 화면·SDK 호출·렌즈 적용/오류·캡처·종료 연결 완료. 모의 SDK 6개 검사 통과 |
| 자격·콘텐츠 | 사용자 Camera Kit 조직·앱 토큰·권한 있는 웹 호환 헤어 Lens 미확보 |
| 실제 AR | 실제 얼굴의 헤어 변형·연속 추종 성공 미검증 |
| v4 배포 | 아직 시작 전 |

SDK 번들은 룩봄의 로컬 자산으로 제공하되 실행 엔진과 Lens는 Snap의 공식 WASM/CDN 경로를 사용합니다. CSP 통합은 필요한 공식 호스트에 한정하고, 모든 출처를 허용하는 방식으로 넓히지 않습니다. 설치·번들·의존성 점검은 실제 기기의 렌즈 품질이나 권한 검증을 대신하지 않습니다.

## Snap 실시간 AR에 필요한 설정

운영·로컬 구성에 다음 두 항목이 필요합니다.

```text
SNAP_CAMERA_KIT_API_TOKEN
SNAP_HAIR_LENSES_JSON
```

`SNAP_HAIR_LENSES_JSON`에는 룩봄 `styleId`와 실제 `lensId`·`groupId`를 연결합니다. 서버의 구성 검사에서 유효한 토큰·Lens 매핑이 준비된 경우에만 클라이언트 AR 시작을 허용하도록 연결합니다. **설정 ready는 형식·구성 준비 상태이며 실제 토큰 권한·Lens 로드·헤어 변형 성공을 보장하지 않습니다.**

Snap 토큰은 브라우저 SDK 초기화에 쓰는 클라이언트용 앱 토큰이므로 앱 권한과 Trusted Origins 제한이 중요합니다. OpenAI의 서버 비밀 키와 구분합니다. 로컬 `.env.local`에 기존 `OPENAI_API_KEY`를 보존하며 Snap 두 항목만 추가하고, 운영 Site에는 별도로 환경 설정을 반영해야 합니다. 실제 값은 문서나 채팅에 출력하지 않습니다.

사용자는 자신의 Snap 계정으로 사업자 조직·룩봄 앱을 활성화하고 약관을 직접 확인·동의해야 합니다. 준비 순서와 정확한 앱 origin은 [Snap 연결 안내](../LOOKBOM_Snap_setup.md)에 있습니다. 현재 계정 활성화나 토큰 발급을 대신 완료한 상태가 아닙니다.

### Hair Component와 완성 샘플의 지원 차이

[Hair Component](https://docs.lensstudio.com/develop/capabilities/ar/face/hair-simulation) 문서는 Camera Kit Web·Mobile 지원을 표시하지만, [Hair Simulation 완성 샘플](https://docs.lensstudio.com/develop/capabilities/ar/face/face-templates-hair-simulation) 문서는 두 플랫폼 미지원으로 표시합니다. 완성 샘플을 그대로 웹에 배포할 수 있다고 가정하지 않습니다. **실제 웹 호환 헤어 Lens를 확보·제작하고 룩봄 앱의 그룹 권한으로 검증해야 합니다.** 임의 Lens ID나 다른 앱의 토큰을 사용하지 않습니다.

### 드라이버 구현 계획

실제 SDK 흐름은 `bootstrap → session → media source → loadLens → applyLens → play`입니다. `applyLens`가 `true`를 반환한 경우에만 적용 성공으로 처리하고, 캡처와 종료·탭 숨김·오류 복구를 연결합니다. 일반 카메라 영상이 보이는 상태를 헤어 AR 성공으로 표시하지 않습니다. 드라이버·UI·모의 SDK 검증은 현재 진행 중입니다.

공개 운영 전에는 Snap의 출시 승인·Production 토큰·Trusted Origins·기본 SDK 약관 UI 요건도 충족해야 합니다. 요금이나 헤어 콘텐츠 사용권을 확정한 문서는 아닙니다. [공식 출시 절차](https://developers.snap.com/camera-kit/app-review/release-app), [SDK 약관 UI](https://developers.snap.com/camera-kit/app-review/terms-of-service-notice)

## 기존 카메라·사진 AI·상담 기능

명시적인 카메라 버튼에서 `getUserMedia` 권한 요청과 라이브 영상 미리보기를 시작합니다. 전·후면 선택, 미리보기만 좌우 반전, 원본 비율 촬영, 닫기·탭 숨김 시 스트림 중지를 구현했습니다. 일반 카메라로 촬영한 정지 프레임을 AI 분석·합성에 보낼 수 있습니다. **이 사진 처리 흐름과 연속 영상 헤어 AR은 별도 기능입니다.** 카메라 하드웨어 실측은 아직 미검증입니다.

기존 고객 앱에는 스타일 6종, 검색·필터·보관함, 모질 자가 기록, 사진 분석·추천, 사용자 헤어 참조 사진 합성, AI 채팅, 상담 카드 편집·저장·전달·제안 수락이 있습니다. 미용실에는 고객 큐·상태 필터·제안·메모·확정·완료·태블릿 상담·기록·설정이 있습니다.

v3 브라우저 검사에서는 분석 사진 업로드·정규화·선호 입력·동의에 따른 요청 활성화, 참조 사진 업로드, 채팅 프리셋, 390×844 화면의 스타일 사진 6개 비율을 확인했습니다. 이는 v4 Snap AR의 실제 실행 검사가 아닙니다.

가장 최근 기록된 `/api/analyze` 실호출은 HTTP 503, `api_billing_required`와 API 선불 크레딧 소진 안내였습니다. 실제 분석·합성·AI 상담 성공 응답은 아직 확인하지 못했습니다. 사진 관찰·자가 기록·AI 이미지는 상담용 참고 자료이며 모질·시술 가능 여부나 실제 결과를 보장하지 않습니다.

## 접근·저장 범위

사이트의 공개 열람 설정 revision 2는 유지합니다. 유료 AI 요청은 ChatGPT 로그인이 필요합니다. 기존 사이트의 공개 상태가 v4 새 배포 완료를 뜻하지 않습니다.

상담 내용·보관함은 localStorage, 사진 생성 기록은 IndexedDB에 최대 4건 저장하는 구조입니다. 사진은 같은 브라우저에서 복원하며 기기 간 동기화는 없습니다. 분석 결과·AI 채팅은 세션 메모리입니다. 고객·미용실 간 카드 전달도 같은 브라우저의 프로토타입 연결이며 외부 매장 전송·예약·결제·알림은 포함하지 않습니다.

OpenAI 키는 서버 전용입니다. 사진의 외부 전송은 카메라 미리보기·기기 내 보관과 구분해 동의를 받고 요청하며, Snap SDK의 기본 약관 UI는 별도로 유지해야 합니다.

## 실행·검증·파일

Node.js 환경에서 프로젝트 폴더를 열어 실행합니다.

```text
npm start
npm run check
npm run build
```

`npm start`의 로컬 주소를 브라우저에서 열고 Ctrl+C로 종료합니다. 빌드는 웹 자산·SDK 번들과 서버 Worker 결과를 만듭니다. 이번 기록의 테스트 통과·audit 0건을 AR 하드웨어 실증이나 전체 보안 인증으로 표현하지 않습니다.

- `web/`: 고객·미용실·카메라·AI·AR UI 원본
- `web/camera.js`, `camera.css`: 일반 카메라·촬영·스트림 정리
- `web/client.js`, `client.css`, `web/salon.js`, `salon.css`: 고객·매장 화면
- `web/ai-ui.js`, `ai.css`: 사진 AI 요청·결과·브라우저 사진 저장
- `web/app.js`, `styles.css`: 공통 화면·사진·상담 카드 내보내기
- `web/assets/style-*.webp`: 512×512 개별 스타일 사진 6종
- `worker/api.js`: 서버 API·설정·오류 처리
- `dist/`: 빌드가 생성하는 웹·SDK 번들·Worker 결과
- `VALIDATION.md`: 완료 검사와 진행 중·미검증 항목

시장 조사와 SDK 설정은 [시장 검토](../LOOKBOM_AI_camera_market.md), [Snap 연결 안내](../LOOKBOM_Snap_setup.md)를 참고합니다.
