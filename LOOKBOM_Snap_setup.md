# 룩봄 · Snap Camera Kit 연결 안내

실시간 헤어 AR의 통합 대상으로 **Snap Camera Kit Web 1.24.1**을 선택했습니다. 현재 사용자 Snap 계정·앱 토큰·웹 호환 헤어 Lens는 확보하지 못했습니다. SDK 연결 코드를 준비하는 것과 실제 얼굴에서 머리가 바뀌며 움직임을 추종하는 시험에 성공하는 것은 별도입니다. **현재 실시간 헤어 AR 실행 성공은 확인하지 못했습니다.**

## 필요한 정보 — 5줄 요약

1. 사용자가 직접 만든 Snap 계정과 사용자 사업자 소유 Camera Kit 조직·룩봄 앱이 필요합니다.
2. 해당 앱의 **Web Staging API Token**과 실제 실행 주소의 **Trusted Origins**를 준비합니다.
3. 룩봄 앱에서 사용할 권한이 있는 **웹 호환 헤어 Lens**를 그룹에 넣고 `lensId`·`groupId`를 확인합니다.
4. 기존 `OPENAI_API_KEY`를 보존하며 로컬 `.env.local`에 Snap 설정 두 항목만 추가합니다.
5. 스테이징에서 실제 머리 변형·추종을 검증한 뒤 Snap 공개 출시 승인과 Production 토큰 전환을 진행합니다.

## 1. 사용자가 계정·앱을 준비하기

- [ ] [My Lenses](https://my-lenses.snapchat.com/)에서 Snap 계정을 직접 만들고 로그인합니다. 계정·조직 활성화·개발자 약관 동의는 사용자가 내용을 확인하고 직접 진행해야 합니다.
- [ ] 사용자 사업자 소유 조직으로 Camera Kit을 활성화합니다. 공식 안내상 활성화한 조직은 나중에 변경할 수 없으므로 소유 조직을 먼저 확인합니다.
- [ ] My Lenses의 **Camera Kit → Apps**에서 룩봄 프로젝트와 버전을 만들고 Web 설정을 확인합니다.
- [ ] 앱의 Web용 **Staging API Token**을 확인합니다. 초기 통합은 내부·디버그용 Staging으로 시작합니다.

공식 절차는 조직·앱 프로젝트·플랫폼별 토큰을 구분하며, 고객 대신 개발할 때에도 고객이 조직을 소유하도록 안내합니다. [공식 계정·프로젝트 설정](https://developers.snap.com/camera-kit/getting-started/setting-up-accounts)

### Trusted Origins에 사용할 주소

앱 설정의 **Platform Identifiers → Trusted Origins**에서 아래 실행 주소를 확인·등록합니다. 웹페이지 경로·`#customer` 등을 붙이지 않은 origin입니다.

| 용도 | 룩봄 실행 origin |
| --- | --- |
| 배포된 룩봄 앱 | `https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site` |
| 로컬 개발 | `http://localhost:4173` |

`http://127.0.0.1:4173`은 `http://localhost:4173`과 다른 origin입니다. 로컬 시험 주소를 일치시키고 실제 다른 주소를 사용한다면 해당 주소의 허용 설정도 확인합니다.

공식 문서는 지정 웹페이지의 API 사용을 위해 Trusted Origins 설정을 요구합니다. **Staging이면 localhost의 모든 포트가 자동 허용된다는 조건은 확인하지 못했으므로 자동 면제를 전제하지 않습니다.** 포털이 로컬 주소 등록을 제한한다면 실제 포털 안내와 지원 조건을 먼저 확인해야 합니다. Staging에는 워터마크와 낮은 사용 한도가 적용되며 공개 운영 승인을 대신하지 않습니다. [공식 출시·Trusted Origins·Staging 안내](https://developers.snap.com/camera-kit/app-review/release-app)

## 2. 실제 웹 호환 헤어 Lens 확보하기

**토큰만 있어도 헤어스타일이 자동 제공되는 구조는 아닙니다.** 룩봄 앱의 Lens Group에서 접근할 수 있는 헤어 효과가 필요합니다.

- [ ] 사용권과 Camera Kit Web 실행 호환성을 확인한 헤어 Lens를 확보하거나 제작합니다.
- [ ] 해당 Lens를 사용자 조직의 Lens Folder 등 허용된 Lens Source로 연결합니다.
- [ ] 룩봄 앱이 사용할 Lens Group에 추가·저장합니다.
- [ ] Lens 상세의 실제 `lensId`와 그룹 상세의 실제 `groupId`를 기록합니다.
- [ ] SDK 최소 버전·그룹 권한·실제 헤어 모양을 확인합니다. 일반 테스트 필터의 작동만으로 헤어 기능을 검증하지 않습니다.

공식 Lens Scheduler는 승인된 조직의 접근 권한과 앱에 전달할 Lens Group을 구분합니다. 기본 Test Lenses Pack이 있어도 헤어 효과·재사용 권한을 임의로 가정할 수 없습니다. 공개 Snapcode나 다른 앱에서 본 ID만 복사해서 사용할 수 있는 구조로 안내하지 않습니다. [공식 렌즈 관리·그룹 설정](https://developers.snap.com/camera-kit/ar-content/lens-scheduler)

### 중요한 지원 범위 정정

| 공식 문서 | 표시된 Camera Kit 지원 | 룩봄에서의 의미 |
| --- | --- | --- |
| [Hair Component](https://docs.lensstudio.com/develop/capabilities/ar/face/hair-simulation) | Web·Mobile 지원 | 헤어 컴포넌트 자체를 사용하는 개발 경로가 있습니다. |
| [Hair Simulation 완성 샘플](https://docs.lensstudio.com/develop/capabilities/ar/face/face-templates-hair-simulation) | Web·Mobile 미지원 표시 | 이 샘플을 그대로 웹에 배포하면 된다고 가정하면 안 됩니다. |

완성 샘플은 Lens Studio 홈에서 제공된다고 안내돼 있지만, **샘플의 존재·컴포넌트 지원·완성 Lens의 웹 호환성은 각각 확인해야 합니다.** 자체 헤어·기존 머리 제거·가림·렌더링 구성을 포함한 Lens의 실제 웹 시험이 필요합니다. 계정 없이 바로 사용할 수 있는 공식 헤어 `lensId/groupId` 세트는 확보하지 않았으며 문서에 임의 ID를 넣지 않았습니다.

사용자에게 필요한 최소 작업은 계정·조직·앱 소유 설정과 권한 확보입니다. 웹 호환 헤어 Lens 제작·검증은 별도 기술 작업이며 사용자가 샘플을 선택하는 것만으로 완료되는 항목이 아닙니다.

## 3. 로컬 설정 두 항목 추가하기

프로젝트의 기존 `.env.local`에서 **`OPENAI_API_KEY`와 다른 설정 줄을 그대로 보존**합니다. 아래 두 이름이 없다면 추가하고 이미 있다면 해당 값만 수정합니다. 파일 전체를 아래 예시로 덮어쓰지 않습니다.

```dotenv
SNAP_CAMERA_KIT_API_TOKEN=룩봄_앱에서_발급받은_Web_Staging_API_Token
SNAP_HAIR_LENSES_JSON=[{"styleId":"bob","lensId":"실제_Lens_ID","groupId":"실제_Lens_Group_ID"}]
```

위 값은 자리표시자입니다. `SNAP_HAIR_LENSES_JSON`은 한 줄의 올바른 JSON 배열로 입력합니다. `styleId`는 룩봄의 스타일과 실제 Lens 모양이 일치하는 항목만 연결하며, 처음에는 검증할 헤어 한 개로 시작하면 됩니다. `lensId`·`groupId`는 같은 앱에서 접근 가능한 실제 값이어야 합니다.

Snap API 토큰은 SDK가 브라우저에서 초기화할 때 사용하는 클라이언트용 앱 토큰입니다. 브라우저에 전달되므로 OpenAI의 서버 비밀 키와 성격이 다르며 **Trusted Origins와 앱 권한 제한이 중요**합니다. 토큰을 채팅·보고서에 붙여넣지 말고 지정 설정에 입력합니다. 공식 API는 앱 토큰과 `loadLens(lensId, groupId)`를 요구합니다. [Web SDK 설정](https://developers.snap.com/camera-kit/integrate-sdk/web/web-configuration), [1.24.1 API](https://developers.snap.com/reference/CameraKit/web/1.24.1/index.html)

설정 후 로컬 서버를 재시작하고 `http://localhost:4173`에서 시험합니다.

```text
npm start
```

로컬 `.env.local`의 값은 운영 사이트에 자동 복사되지 않습니다. 관리형 배포 환경의 두 Snap 설정은 별도 운영 설정·배포 작업으로 반영하며 토큰 값은 출력하지 않습니다. 이 가이드 작성으로 실제 운영 변수나 기존 OpenAI 키를 변경하지 않았습니다.

## 4. 스테이징 시험 후 공개 출시하기

- [ ] 허용된 origin에서 룩봄의 실시간 헤어 AR 진입을 열고 브라우저 카메라 권한을 허용합니다.
- [ ] Snap SDK가 표시하는 기본 약관 UI를 사용자가 확인·동의합니다. 룩봄의 사진 처리 동의로 SDK 약관 UI를 대체하거나 기본 문구·모양을 수정하지 않습니다.
- [ ] 등록한 헤어 Lens를 적용합니다. 단순 카메라 영상이 아니라 실제 머리 모양이 바뀌는지 확인합니다.
- [ ] 좌우 회전·앞머리·긴 머리 제거·손·안경 가림과 목표 모바일·태블릿의 속도를 시험합니다.
- [ ] 종료·탭 숨김 때 카메라 스트림이 정리되는지 확인합니다.

SDK의 **설정 ready**는 값이 준비됐다는 단계입니다. 토큰 유효성·그룹 권한·웹 호환 Lens 로드·적용·실제 움직임 추종이 모두 성공했다는 뜻이 아닙니다. 실제 시험에 성공하기 전에는 실시간 헤어 AR 완료로 표시하지 않습니다.

공식 안내상 웹 SDK는 첫 Lens 적용 전 필요한 약관 UI를 표시하며, 사용자가 거절하면 Lens 적용이 차단됩니다. 기본 UI를 유지해야 합니다. [공식 SDK 약관 UI](https://developers.snap.com/camera-kit/app-review/terms-of-service-notice)

스테이징 검증 뒤 공개 개인정보처리방침·실동작 데모 등 심사 자료를 준비하고 Snap의 공개 출시 승인을 받습니다. 승인 후 해당 룩봄 앱의 **Production API Token**으로 운영 설정을 전환·재배포하고 실제 서비스 origin에서 다시 확인합니다. 일반 웹사이트 공개 배포만으로 Camera Kit 공개 출시 승인을 대신할 수 없습니다. [공식 공개 출시 절차](https://developers.snap.com/camera-kit/app-review/release-app)

SDK·렌즈 콘텐츠에는 [Snap Developer Terms](https://www.snap.com/terms/developer)와 해당 콘텐츠의 사용권이 적용됩니다. 이 문서는 요금·상용 계약·렌즈 제작비를 확정하지 않습니다. 계정 생성·약관 동의·SDK 설치·키 열람을 대신 실행하지 않았습니다.
