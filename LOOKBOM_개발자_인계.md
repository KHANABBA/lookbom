# 룩봄 개발자 인계 · 테스트 및 수정

대상은 [LOOKBOM_interactive](LOOKBOM_interactive/) 프로젝트입니다. 패키지 버전은 `4.0.0`이며 고객 앱·미용실 플랫폼·사진 AI·일반 카메라·Snap AR 실험 코드를 포함합니다. 다음 작업자는 로컬에서 재현하고, 결정된 실시간 헤어 구조·카메라를 검증한 뒤 수정 사항을 검토 가능한 Git 변경으로 전달하면 됩니다.

**제품 방향의 최신 정정:** 기본 stock 가발·염색 효과 대신 **기존 룩봄 스타일 디자인에 맞춘 자체 헤어 모양·mesh·재질을 개발**합니다. 사용자는 **엔진 비용이 없다면 Snap의 추적·렌더링 활용을 선호**합니다. 현재 주된 제약은 사용자 PC의 저장 공간이며 **사용자 PC에는 Lens Studio를 설치하지 않습니다.** Lens 제작에 사용할 별도 실행 환경을 확보해야 합니다. 자체 bob mesh·재질·소스는 **엔진 독립 준비물**로 별도 준비하는 단계입니다.

이 문서는 프로젝트 README·package.json·파일명 구조와 소유자가 전달한 배포·Snap·소스 공유 현황으로 작성했습니다. `.env`·키·토큰·Git 자격증명 내용은 열지 않았고 검사·빌드를 새로 실행하지 않았습니다. README의 일부 “계정 미확보·배포 전” 문구는 후속 진행을 반영하지 못하고 있으므로 아래 최신 인계 현황과 구분해야 합니다.

## 현재 상태

| 항목 | 인계 기준 상태 |
| --- | --- |
| 사이트 | [룩봄 앱](https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site), 공개 열람 가능 |
| 배포 | 소유자 제공 기록상 v4 배포 완료. 커밋·배포 ID는 기술 부록 참고 |
| 자동 검사 | 최신 전달 기록은 테스트 **44개 통과**. 인수자가 동일 잠금 파일로 재실행 필요 |
| Snap 계정·앱 | 사용자 가입·명시적 약관 동의 완료, **Staging Enabled** |
| Snap Production | **Production Version 미설정** |
| 실시간 구조 방향 | **무료 엔진 조건에서 Snap 추적·렌더링 + 자체 헤어 활용 선호**. 제작 실행 환경 확보가 필요 |
| SDK 목록 조회 | 사용자 조직의 **Demo Group 23개 Lens 실제 조회 성공**. Hair Color는 있으나 헤어 **모양 변경 Lens는 없음** |
| 자체 Lens 저장 위치 | `LOOKBOM Hair AR` Lens Folder 생성 완료. 폴더 ID는 기술 부록 참고 |
| 자체 헤어 제작 | 룩봄 디자인에 맞춘 **엔진 독립 bob mesh·재질·소스** 별도 준비 중 |
| Lens Studio 설치 | **사용자 PC 미설치 유지·신규 약관 미동의**. 저장 공간 부족으로 사용자 PC 대용량 설치 금지 |
| 원격 제작 환경 | 현재 세션에 Lens Studio를 설치·실행할 Windows/macOS 원격 데스크톱이 없음 |
| 웹 제작 대안 | Web Builder의 2D 업로드·3D 라이브러리는 확인. 자체 3D bob 제작 흐름을 대신할 수 있는지는 미검증 |
| Web Builder 초안 | 기본 stock 효과 초안은 **발행·저장하지 않고 중단** |
| 헤어 AR | 실제 카메라에서 헤어 모양 변경·움직임 추종 성공 **미검증** |
| 일반 카메라 | 촬영·전후면·미리보기 반전·비율 보존·스트림 정리 코드 포함. 하드웨어 실측 미검증 |
| 사진 AI | 분석·참조 합성·텍스트 상담 경로 포함. 가장 최근 기록된 실제 분석 요청은 크레딧 소진 오류 |
| 공동 소스 저장소 | [KHANABBA/lookbom](https://github.com/KHANABBA/lookbom) **공개 소스 게시 완료**. 외부 작업자는 Fork·브랜치·PR로 참여 가능 |
| 다른 작업자 인계 | 비밀을 제외한 소스 ZIP **62개 파일·약 7.6 MB 생성 및 검증 완료**. 외부 작업자는 Fork·브랜치·PR로 참여하며 직접 write 권한 초대는 없음 |
| 클라우드 CI | 첫 headless CI 성공: 의존성 설치·구문 검사·자동 테스트·앱 빌드·자체 bob 기하 검사. [실행 기록](https://github.com/KHANABBA/lookbom/actions/runs/52248418851) |

**사이트 공개 열람, Snap Staging 활성화, 설정 ready, 실제 헤어 AR 성공은 서로 다른 상태입니다.** 일반 카메라 영상이나 일반 테스트 Lens의 표시만으로 커트 변형 성공을 기록하지 않습니다.

Demo Group의 실제 조회는 앱 토큰을 이용한 SDK 목록 접근 확인입니다. 자체 헤어 Lens 제작·카메라 실행·헤어 변형·추종까지 성공했다는 기록은 아닙니다.

현재 소스의 Snap SDK 드라이버를 바탕으로 자체 헤어를 연결하는 방향을 선호합니다. 별도 클라우드·원격 제작 환경이 확보됐거나 Snap 없는 파이프라인이 이미 구현됐다는 의미는 아닙니다.

## 1. 소스를 받아 로컬 재현

프로젝트 폴더에 `package.json`과 `package-lock.json`이 있습니다. Node.js·npm이 있는 환경에서 실행합니다. `package.json`에는 `engines` 버전이 지정돼 있지 않으므로 인수자가 사용한 Node·npm 버전을 검증 기록에 남깁니다.

아래 설치·실행은 **인수자의 개발 환경**에서 재현하는 절차입니다. 저장 공간이 부족한 사용자 PC에 Lens Studio나 대용량 개발 환경을 설치하는 것을 전제하지 않습니다.

```text
cd <받은 LOOKBOM_interactive 폴더>
npm ci
npm run check
npm test
npm run build
npm start
```

| 명령 | 실제 package.json의 역할 |
| --- | --- |
| `npm ci` | 잠금 파일 기준 의존성 설치 |
| `npm run check` | 고객·매장·AI·카메라·AR·서버·빌드 파일의 `node --check` |
| `npm test` | `node --test test/*.test.mjs` |
| `npm run build` | `node build.mjs`, 웹·SDK 번들·Worker 배포 결과 생성 |
| `npm start` | `node server.mjs`, 로컬 서버 실행 |

로컬 서버가 표시한 포트를 확인합니다. Snap Staging에 등록된 로컬 origin은 `http://localhost:4173`, `http://localhost:4174`입니다. 실제 실행 주소와 등록 origin을 일치시킵니다. `127.0.0.1`과 `localhost`, 다른 포트는 각각 별도 origin입니다. 종료는 서버 터미널에서 Ctrl+C입니다.

처음에는 UI·구문·자동 검사·빌드 재현부터 확인합니다. 실제 AI 요청은 비용이 발생할 수 있으며, 크레딧 소진 오류 이후 새 유료 호출은 별도 검증 계획과 사용 범위를 정한 뒤 진행합니다. 모의 테스트 통과와 유료 API 성공을 같은 결과로 기록하지 않습니다.

## 2. 폴더와 수정 위치

| 위치 | 역할·수정 기준 |
| --- | --- |
| `web/index.html`, `app.js`, `styles.css`, `icons.js` | 공통 화면·모드 전환·사진 표시·상담 카드 내보내기 |
| `web/client.js`, `client.css` | 고객 앱: 발견·체험·보관함·상담 카드 |
| `web/salon.js`, `salon.css` | 매장 큐·요청·제안·기록·태블릿 상담 |
| `web/store.js` | 브라우저 일반 상태 저장 |
| `web/camera.js`, `camera.css` | 일반 카메라 미리보기·촬영·스트림 수명주기 |
| `web/ai-ui.js`, `ai.css`, `ai-features.css` | 사진 준비·동의·합성 요청·결과 관리 |
| `web/ai-advisor.js`, `ai-advisor.css` | 사진 분석·추천·AI 텍스트 상담 UI |
| `web/snap-ar.js` | 실제 Snap SDK 드라이버 |
| `web/ar-camera.js`, `ar-camera.css` | AR 카메라 화면·상태·컨트롤 |
| `sdk/snap-entry.js` | Snap SDK 번들 진입점 |
| `web/vendor/` | 로컬 제공 SDK 번들과 라이선스 고지. 번들을 직접 고치기보다 진입점·빌드에서 재생성 |
| `web/assets/` | 승인 A3 로고·심볼, 예시 원본과 512×512 스타일 WebP 6종 |
| `worker/api.js` | 서버 AI API·AR 구성·오류 처리 |
| `server.mjs` | 로컬 서버 |
| `build.mjs` | 웹 자산·SDK·Worker 빌드 |
| `test/` | AI API·v3 API·카메라·AR 구성·Snap 드라이버 테스트 |
| `dist/` | 빌드 결과. 기능 수정은 원본에서 하고 다시 빌드 |
| `.openai/hosting.json` | 연결된 Site의 식별·호스팅 설정. 새 Site로 임의 교체하지 않기 |
| `README.md`, `VALIDATION.md` | 실행 안내·검증 이력. 코드와 함께 최종 현황 갱신 필요 |

직접 지정한 의존성은 `@snap/camera-kit@1.24.1`, 개발 의존성은 `esbuild@0.28.2`입니다. Camera Kit의 전이 `uuid`는 `11.1.1`로 override돼 있습니다. 직전 작업에서 audit 0건이 보고됐지만 인수 시점 결과를 다시 기록해야 합니다. SDK 업그레이드 때는 override·타입·번들·실제 Lens 호환성을 함께 점검합니다.

## 3. 환경 설정을 전달하는 방법

실제 값을 이 문서·채팅·PR·공개 저장소에 넣지 않습니다. 필요한 변수 이름만 다음과 같습니다.

```text
OPENAI_API_KEY
SNAP_CAMERA_KIT_API_TOKEN
SNAP_HAIR_LENSES_JSON
```

`OPENAI_API_KEY`는 서버 비밀 키입니다. Snap 토큰은 브라우저 SDK용 앱 토큰이지만 앱 권한·Trusted Origins에 맞게 관리합니다. `SNAP_HAIR_LENSES_JSON`은 룩봄 스타일과 실제 Lens·Group을 연결하는 설정입니다.

기존 로컬 `.env.local`의 다른 줄과 OpenAI 값을 보존합니다. 소유자가 승인한 비밀 전달·운영 설정 경로로 필요한 값만 공급하고, 개발자 간 코드 공유에 실제 `.env.local`을 포함하지 않습니다. 로컬 변경은 관리형 Site 운영 환경에 자동 반영되지 않습니다.

`/api/ar/config`의 준비 상태는 토큰·Lens 구성의 형식과 누락 여부를 보는 단계입니다. 토큰 권한·Lens 다운로드·웹 실행·실제 헤어 추종은 실행 시험으로 확인해야 합니다. 실제 값을 로그에 찍지 않습니다.

## 4. Snap 활용 선호와 제작 환경 제약

사용자의 최신 의사는 **비용이 없다면 기존 엔진을 활용하는 데 동의하지만, 저장 공간이 없는 본인 PC에 설치하는 대신 클라우드 제작 환경을 원한다**는 것입니다. 자체 개발 범위는 룩봄 헤어 자산·스타일 제어·앱이며 Snap은 추적·렌더링 엔진으로 활용하는 방향입니다.

Snap의 2026년 6월 29일 공식 안내는 **Camera Kit의 SDK 비용 없음**과 **Lens Studio의 월 라이선스 비용 없음**을 명시합니다. 이 범위를 룩봄 전체 사업비 0원으로 확대하지 않습니다. 원격 Windows/macOS 환경·저장 공간·콘텐츠 제작·별도 자산 권리·AI API·앱 호스팅 비용은 각각 확인해야 하며 현재 확정 견적은 없습니다. [공식 비용 안내](https://ar.snap.com/blog/snap-camera-kit-social-ar-filters-third-party-app)

| 구분 | 현재 확인·인계할 상태 |
| --- | --- |
| 사용자 PC | Lens Studio 미설치 유지. 공간 부족을 이유로 대용량 설치를 진행하지 않기 |
| Lens 제작 도구 | Lens Studio는 Windows/macOS용 데스크톱 도구. 사용 시 SDK와의 버전 호환 및 별도 약관 확인 필요 |
| 원격 데스크톱 | 현재 세션에 Lens Studio 설치·실행용 원격 데스크톱 미확보. 무료 제공을 약속한 상태도 아님 |
| ChatGPT Site | 앱 호스팅·배포 환경이며 Lens Studio 그래픽 제작용 데스크톱과는 별개 |
| Web Builder | 자체 2D 로고·PNG/GIF 업로드와 라이브러리 3D 콘텐츠는 공식 안내. 준비 중인 자체 3D bob 제작·연결의 대체 경로로 검증하지 못함 |
| 다음 작업 | 다른 작업자에게 소스를 넘겨 웹 앱 테스트·수정을 이어가고, 자체 Lens authoring 실행 환경을 따로 확보 |

[Lens Studio 공식 다운로드·실행 요건](https://lensstudio.com/download), [공식 Web Builder 제작 범위](https://developers.snap.com/camera-kit/ar-content/build-lenses)

자체 bob 자산은 엔진 독립 원본으로 유지합니다. 원격 제작 환경을 확보하기 전에는 설치·발행까지 완료했다고 쓰지 않으며, stock Web Builder 효과로 목표를 바꾸지 않습니다.

### Snap Staging과 Production

소유자 전달 기준, 룩봄 앱은 Staging Enabled이고 Production Version은 미설정입니다. 등록된 Staging Trusted Origins는 다음과 같습니다.

- `https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site`
- `http://localhost:4173`
- `http://localhost:4174`

공개 Site 주소가 등록돼 있어도 Camera Kit의 Production 승인이 완료된 것은 아닙니다. 내부 검증은 해당 앱의 Staging 설정으로 진행하며, 공개 운영 전에는 Snap 심사·Production 토큰·브랜딩·개인정보처리방침·기본 SDK 약관 UI 조건을 확인합니다. 기본 약관 UI를 자체 체크박스로 대체하거나 수정하지 않습니다. [공식 출시 절차](https://developers.snap.com/camera-kit/app-review/release-app), [SDK 약관 UI](https://developers.snap.com/camera-kit/app-review/terms-of-service-notice)

### 헤어 Lens가 가장 중요한 미검증 항목

[Hair Component](https://docs.lensstudio.com/develop/capabilities/ar/face/hair-simulation)는 Web 지원이지만 [Hair Simulation 완성 샘플](https://docs.lensstudio.com/develop/capabilities/ar/face/face-templates-hair-simulation)은 Camera Kit Web·Mobile 미지원 표시입니다. 완성 샘플을 그대로 가져오면 작동한다고 가정하지 않습니다.

사용자 조직의 Demo Group에서 23개를 실제 조회했지만 헤어 관련으로는 Hair Color만 확인했고 헤어 모양 변경 Lens는 없습니다. 기본 Web Builder stock 초안은 발행·저장하지 않고 중단했으며 제품 헤어 자산으로 인계하지 않습니다.

자체 bob mesh·재질·소스는 엔진 독립 형태로 준비합니다. 선호하는 Snap 경로에서는 이 자산을 추적·렌더링에 연결하고 `LOOKBOM Hair AR` 폴더로 발행한 뒤 Lens Source·Lens Group과 실제 `lensId`·`groupId`를 설정해야 합니다. 현재 자체 자산을 완료·발행된 프로젝트로 표시하지 않습니다. Lens Studio는 사용자 PC에 설치하지 않았고 신규 약관에도 동의하지 않았으며, 사용할 별도 제작 실행 환경도 미확보입니다.

다른 조직의 데모 토큰·렌즈 ID를 재사용하거나, 염색·일반 AR 필터를 커트 변형 성공으로 표시하지 않습니다. 룩봄의 스타일 이름과 실제 자체 헤어 모양도 일치해야 합니다. [공식 Lens 관리](https://developers.snap.com/camera-kit/ar-content/lens-scheduler)

Snap 경로의 계정·그룹·환경 설정 순서는 [Snap 연결 안내](LOOKBOM_Snap_setup.md), 기존 기능 비교는 [시장 검토](LOOKBOM_AI_camera_market.md)를 참고합니다. 이 문서들의 과거 “사용자 가입 전·설치 진행” 표현은 현재의 가입 완료·사용자 PC 설치 금지·제작 환경 미확보 상태와 아래 부록으로 갱신해 읽습니다.

## 5. 다음 작업자의 검증 순서

1. 잠금 파일로 설치하고 구문 검사·44개 테스트·빌드를 재현합니다. 실패가 있다면 파일·명령·오류와 재현 환경을 기록합니다.
2. 고객 앱과 미용실의 스타일 선택·사진·상담 카드·제안 흐름을 모바일과 데스크톱에서 확인합니다.
3. 실제 장치에서 일반 카메라 권한·전후면·사진 비율·미리보기 반전·닫기·탭 숨김 때의 카메라 종료를 확인합니다.
4. Snap 활용 선호를 기준으로 Demo Group 조회·일반 Lens의 SDK 동작을 자체 커트 검증과 분리합니다. 사용자 PC에 설치하지 않고 사용할 제작 환경·비용·접근 조건을 확인합니다.
5. 엔진 독립 bob 자산을 이어받고 별도 제작 환경에서 필요한 동의·도구가 준비되면 웹 호환 Lens로 연결·발행합니다. `applyLens === true`, 룩봄 디자인에 맞는 머리 형태·좌우 추종·앞머리·손·안경·긴 원래 머리 처리·저조도·속도를 검증합니다.
6. AR 캡처 결과·원본과 결과의 연결·상담 카드·사진 저장을 확인합니다. 브라우저별·기기별 한계를 기록합니다.
7. 유료 API 검증이 승인된 범위에서는 크레딧·로그인·전송 동의·요청 성공·오류를 각각 확인합니다. 최근 `/api/analyze`는 `api_billing_required`로 실패한 기록이며 분석·합성·AI 답변 성공은 아직 미검증입니다.

사진 기록은 같은 브라우저의 IndexedDB 최대 4건, 일반 상담 상태는 localStorage, 분석·채팅은 세션 메모리입니다. 기기 간 사진 동기화와 실제 매장 외부 전송·예약·결제·알림은 구현 범위에 없습니다. 이 동작을 버그와 미구현 범위로 구분합니다.

## 6. 여러 작업자가 함께 수정할 때

공동 소스용 **공개 GitHub 저장소 [KHANABBA/lookbom](https://github.com/KHANABBA/lookbom) 생성이 완료**됐습니다. 소스 게시를 마쳤으며 아래 절차로 수정안을 보낼 수 있습니다. 기존 배포 Site는 별도로 유지되며, GitHub 저장소 생성이 Site의 편집·배포 권한을 바꾸지는 않습니다.

공개 저장소의 소스는 링크로 열람할 수 있습니다. **외부 작업자는 자신의 GitHub 계정에서 Fork → 작업 브랜치 → Pull Request로 변경을 제안**합니다. 저장소에 직접 push하는 write 권한 초대는 아직 실행하지 않았습니다.

1. [룩봄 저장소](https://github.com/KHANABBA/lookbom)를 자신의 계정으로 Fork하고, 자신의 Fork를 clone합니다.
2. 원본의 `main`을 기준으로 `fix/...` 또는 `feat/...` 작업 브랜치를 만들고 담당 파일을 정합니다.
3. `LOOKBOM_interactive`에서 설치·구문 검사·테스트·빌드를 재현한 뒤 수정합니다. 작업 브랜치를 자신의 Fork에 push하고 원본 저장소의 `main`으로 PR을 보냅니다.
4. PR에 재현 문제, 바뀐 동작, 검사 결과, 남은 실제 장치·Lens 한계를 적습니다. 환경변수는 이름만 적고 실제 값·업로드 사진·개인 상담 기록을 넣지 않습니다.
5. 소유자가 PR을 검토·병합하고 기존 Site의 정식 배포 흐름으로 반영합니다. 병합한 커밋·배포 ID·URL을 기록합니다.

클라우드 headless CI의 첫 실행이 성공했습니다. 의존성 설치·구문 검사·자동 테스트·앱 빌드·자체 bob 기하 검사가 포함됩니다. [실행 기록](https://github.com/KHANABBA/lookbom/actions/runs/52248418851). 실제 장치 카메라·자체 헤어 Lens·브라우저 화면 검증은 이 결과에 포함되지 않습니다.

### Site 편집 권한

공개 Site URL은 열람 권한입니다. 현재 Sites 협업 도구에서 **editor 초대는 같은 워크스페이스 사용자만 지원**합니다. 같은 워크스페이스에서 권한을 받은 작업자도 해당 계정의 Sites 연결·소스 쓰기 접근이 필요합니다. GitHub의 Fork·PR, 저장소 write 권한, Site editor·배포 권한은 각각 별개입니다.

현재 외부 이메일 방문자 초대는 viewer 범위입니다. 외부 작업자는 위의 Fork·브랜치·PR 흐름으로 코드를 전달하고 소유자가 검토·병합·Site 배포를 수행합니다. 같은 워크스페이스 작업자에게 Site editor를 부여하거나 저장소 write 권한을 추가하는 경우에도 별도의 명시적 초대가 필요하며, 현재 직접 writer·Site editor 초대는 실행하지 않았습니다.

환경변수·소스 쓰기 자격증명을 기존 세션에서 복사해 전달하지 말고 각 작업자에게 허용된 정식 경로를 사용합니다. 공개 저장소에도 실제 키·토큰·`.env.local`을 넣지 않습니다.

## 7. 소스 ZIP 생성·검증 완료

비밀을 제외한 초기 인계용 ZIP은 **62개 파일·약 7.6 MB로 생성하고 검증을 완료**했습니다. 소스를 이동하거나 원본을 삭제한 작업이 아니라 허용 목록으로 구성한 복사본입니다. ZIP은 생성 당시 스냅샷이며, 이후 문서·코드 변경의 최신본은 GitHub에 게시된 버전을 기준으로 확인합니다. ZIP 생성·검증은 수신자의 다운로드나 공동작업자 초대 완료를 뜻하지 않습니다.

| 구분 | 포장 기준 |
| --- | --- |
| 재현·실행 | `package.json`, `package-lock.json`, `server.mjs`, `build.mjs`, `start.cmd`, `.gitignore` |
| 앱 원본 | 허용 목록의 `web/` HTML·JS·CSS·정적 이미지와 `worker/`, `sdk/`, `test/` |
| 공개 설정 템플릿 | 실제 비밀 값이 없는 `.env.example`. `.env.local`은 제외 |
| SDK 고지 | `web/vendor/`의 로컬 SDK 번들과 라이선스 고지, 빌드 진입점 |
| 문서 | 프로젝트 실행·검증 문서, 인계서, Snap 연결 안내·시장 검토 등. 상대 링크 유지 |
| 호스팅 선언 | 검토한 `.openai/hosting.json`의 프로젝트 식별·호스팅 선언. 운영 자격증명·실제 환경변수 값 제외 |
| 자체 헤어 | 엔진 독립 bob mesh·재질·생성 소스·검증 기록. 웹 호환 Lens 제작·발행이 완료됐다는 의미는 아님 |

실제 `.env`·키·토큰·인증 기록·`.git/`·`node_modules/`·`dist/`·캐시·브라우저 프로필·사용자의 업로드 사진·생성 결과·개인 상담 기록은 제외합니다. 작업 폴더 전체를 압축하지 않고 명시한 파일 목록만 사용합니다.

공개 저장소 준비 단계에서도 manifest의 61개 대상 파일과 현재 원본의 SHA-256 일치 및 텍스트 50개에 대한 알려진 API 키·GitHub 토큰·JWT·PEM·배포 우회 토큰 패턴 검사를 확인했으며, 해당 검사 범위에서 비밀 값은 발견되지 않았습니다. 이미지 11개는 텍스트 패턴 검사 대상이 아닙니다. 패턴 검사 결과를 모든 종류의 비밀에 대한 보증으로 확대하지 않습니다.

ZIP은 초기 테스트용 전달 수단이며 GitHub write 권한이나 Site 편집·배포 권한을 부여하지 않습니다. 지속적인 공동 수정은 앞의 Fork·브랜치·PR 흐름을 사용합니다.

## 기술 부록 · 비밀을 제외한 식별 정보

아래는 소유자가 제공한 안전한 식별 정보입니다. 토큰·키·자격증명은 포함하지 않습니다.

| 구분 | 값 |
| --- | --- |
| Snap 조직 ID | `dd01cf5c-0465-4c3f-bdd4-6dc353817327` |
| Snap 앱 ID | `e441cbf5-8bf8-4b50-afe0-6bb51c52da4c` |
| Snap 환경 | Staging Enabled / Production Version unset |
| 실시간 방향 | SDK 비용 없는 조건에서 Snap + 자체 헤어 활용 선호 / 제작 실행 환경 확보 필요 |
| Lens Studio | 사용자 PC 미설치 유지 / 신규 약관 미동의 / 별도 원격 데스크톱 미확보 |
| Snap 자체 헤어 Lens Folder | `LOOKBOM Hair AR` |
| 해당 Lens Folder ID | `e806783f-409c-4ce0-861e-579873078944` |
| Demo Group 확인 | SDK로 23개 실제 조회 성공 / Hair Color 포함 / 헤어 모양 변경 Lens 없음 |
| 공개 소스 저장소 | [KHANABBA/lookbom](https://github.com/KHANABBA/lookbom) / 공개 소스 게시 완료 |
| Site URL | `https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site` |
| Site 프로젝트 ID | `appgprj_6b319b755f4481919ecbe6244311e6c3` |
| v4 배포 커밋 | `cc487fbf6d4422b883a849c7210dc6f869e0dafa` |
| v4 배포 ID | `appgdep_6b31c7f849348191a71d3066a6f0a68e` |

인수자는 실제 배포 소스와 이 커밋이 일치하는지 소유자 권한으로 확인한 뒤 작업 기준점을 정합니다. 첫 클라우드 CI 성공은 위 실행 링크로 확인했습니다. 기존 Site에 기능을 새로 배포하거나 실제 카메라·Lens 시험을 완료한 기록은 아닙니다.
