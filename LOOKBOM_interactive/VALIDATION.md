# 검증 기록 · 룩봄 v6

## 실제 SDK·WebGL 관찰

운영 앱과 동일한 CSP·production driver·실제 MediaPipe Tasks Vision1.5.0·Three0.188.0을 사용했습니다. 입력은 기존 합성 예시 사진을 움직인 canvas.captureStream 영상입니다. 실제 카메라나 사용자 얼굴 시험이 아닙니다. 카메라 권한·유료 AI 요청은 없었습니다.

- 자체 스타일 사진6종을 기기 내 분리·얼굴 맞춤 처리했고 여섯 representation이 모두 photo-2.5d로 초기화·렌더됐습니다. 원본 후보별 머릿결·커트·길이·색이 다르게 표시됐습니다.
- 초기3D카드 렌더의 강한 흰 반사와 두꺼운 띠를 발견해 반사·곡면·가닥 폭·팁을 조정했습니다. 정면 외형을 더 개선하기 위해 실제 스타일 사진의 머리만 추출한 사진 머릿결 경로를 기본 적용했습니다. 전체3D 재구성을 뜻하지 않습니다.
- Image Segmenter 실제 confidence mask192×256, 얼굴1개·tracked·poseValid 확인. 경계가 격리돼 filledPixels0이던 오류를 실제 SDK에서 발견하고 soft-halo 회귀 검사로 수정했습니다. 이후 부분 제거가 실제 적용됨을 확인했습니다. 얼굴·피부·옷 보호와 어깨 보존을 추가하면서 복원하지 못한 영역은 partial로 기록합니다.
- VIDEO모드에서 bob → wave → color 변경, 기존 머리 정리 켜기, 원본 보기에서 showHair=false·activeLens=false·cleanup off·촬영 비활성, 헤어 복귀를 확인했습니다. 새 카메라 요청 없이 스타일을 바꿉니다.
- 최종 color 촬영은 원본/결과720×960, 원본99,217bytes·결과98,754bytes였습니다. sourceStreamEnded=true, provider lookbom-web-ar, model LOOKBOM WebAR였습니다.
- 실제 ai-ui.importARResult와 IndexedDB를 거쳐 storedStyleId=color, cardStyleId=color, cardMediaMatches=true 확인. 새로고침 후 같은 media id·styleId·model·provider의 사진 기록과 상담 카드 복원을 관찰했습니다.
- 카메라 없는 데스크톱 환경은 이전과 같으므로 스마트폰 전면 카메라 검증을 대체하지 않습니다. 내부 XNNPACK CPU 초기화 정보 로그가 있어 전체 계산 GPU 실행을 주장하지 않습니다.

## 자동 검사 범위

기존 서버 인증·입력·오류·비용 제한, 일반 카메라·기존 Snap mock을 유지합니다. 새 검사는 여섯 프로필/단일 카메라 스타일 전환/일치하는 촬영 metadata/보완 전 원본 보존/같은 프레임 processed base/원본 복귀/렌더 실패/마스크 수명주기/soft-halo/얼굴·옷·몸통 보존/사진 머리 affine 정렬/참조 얼굴 픽셀 제거/독립 기하·UV·노멀·예산을 포함합니다. 테스트 통과는 실제 기기 성능이나 실사 품질 인증이 아닙니다.

## 인수 후 실제 스마트폰 확인

iPhone Safari 또는 Android Chrome으로 운영 HTTPS 링크 → 실시간 헤어 카메라 → 스타일 선택 → 카메라 허용 순서입니다. 밝은 곳에서 정면과 작은 좌우/상하 움직임, 크기·높이, 여섯 스타일, 원본 비교, 부분 머리 정리, 촬영·새로고침 복원·끄기/탭 숨김 표시등을 확인하세요. 기기·OS·브라우저·권한 거절 복구·발열·속도를 기록해야 합니다. 큰 측면 회전과 실제 개인 모질 재현은 미검증입니다. Telegram 웹뷰에서 카메라가 막히면 Safari/Chrome으로 여세요.

## 남은 품질 범위

사진 머릿결은 정면 중심2.5D이며 완전한3D 두상·모발 시뮬레이션이 아닙니다. 기존 긴 머리가 옷/피부를 가린 영역은 해당 표면을 생성해야 해서 현재 부분 정리로 남깁니다. 공간 보완은 주변의 관찰된 배경을 사용하는 방식이며 생성형 인페인팅이 아닙니다. 원래 머리의 완전 제거, 모든 각도·얼굴·조명에서 실제 모발과 구별되지 않는 품질, 개인 모질·모발 물리·실제 시술 결과를 보장하지 않습니다.

기존 OpenAI 사진 AI는 마지막 크레딧 소진 오류 이후 이번 릴리스에서 유료 호출을 하지 않았습니다. 서버 키와 크레딧이 있는 별도 환경에서 성공과 품질을 재검증해야 합니다. Snap 자체 Lens도 발행되지 않았습니다. 브라우저 저장은 같은 기기/브라우저이며 외부 매장 메시지·기기 간 동기화는 없습니다.

## v5 이전 기록

## 실제 브라우저 통합 관찰

앱과 동일한 CSP·실제 production driver·실제 MediaPipe 1.5.0 VIDEO 모드·Three.js 0.188.0·자체 bob v2를 사용했습니다. 테스트 입력은 움직이는 기존 합성 예시 사진의 canvas.captureStream이며 실제 카메라·사용자 얼굴 시험이 아닙니다. 검사 페이지는 로컬 전용이며 제품 빌드에 포함하지 않습니다. 카메라 권한·유료 API 호출이 없었습니다.

- 입력 720×960, 얼굴 1개, tracked·poseValid·activeLens 참 확인.
- 원본 보기에서 헤어 숨김·촬영 비활성, 헤어 복귀 시 촬영 활성 확인.
- 기본 크기 1.08·높이 1.4가 driver state와 렌더·촬영에 연결됨.
- 동일 프레임 원본 JPEG 98,493 bytes·결과 JPEG 86,845 bytes, 결과 720×960, provider lookbom-web-ar·model LOOKBOM WebAR 확인.
- 촬영 응답 시 status stopped, sourceStreamEnded true 확인.
- 실제 CSP 아래 SDK/WASM/모델/메시 로드·WebGL 렌더 성공. GPU delegate 설정으로 시작했고 내부 XNNPACK CPU 초기화 로그도 관찰했으므로 전 계산 GPU 실행을 주장하지 않습니다.
- 별도 IMAGE 모드 정적 검증에서 1254×1254 얼굴 1개·12 anchor·fit RMSE 6.78px, 첫 inference 1115.7ms·warm 89.3ms 관찰. 스마트폰 FPS 측정이 아닙니다.
- v2 3D 모델은 곡면이지만 모발 표현은 아직 실사 수준이 아닙니다. 긴 머리·원래 정수리가 일부 보입니다.

## 자동 검사 범위

worker API(인증·입력·비용오류·구성), 기존 Snap 모의 드라이버, 새 browser driver(실제 미디어/엔진의 mock), 얼굴 anchor fit, CSP hash/pins를 검사합니다. browser driver는 명시 시작·unsupported style·늦은 초기화/카메라 응답 정리·원본 모드/얼굴 유실 촬영 차단·같은 프레임 캡처·탭 숨김·track 종료·크기/높이 범위·잘못된 입력 무변경을 포함합니다. mock은 실제 기기 품질을 입증하지 않습니다.

## 남은 실제 기기 검사

스마트폰 Safari/Chrome에서 운영 HTTPS 링크를 열어 전면 카메라 허용 → 슬릭 보브 선택 → 정면 감지 → 천천히 좌우/위아래 움직임 → 크기·높이 조절 → 원본 전환 → 촬영 → 카드 저장/새로고침 복원을 확인합니다. 30초 이상 사용하며 발열·응답 속도·안경/긴머리/조명/기기 회전·권한 거절 후 복구도 기록해야 합니다. 고개 추종 품질·모든 얼굴 적합성·발열·실제 사용자 얼굴은 아직 미검증입니다. 현재 연결된 데스크톱 브라우저는 camera_missing을 반환했습니다.

## 별도 기능 상태

기존 사진 AI 마지막 요청은 HTTP503 api_billing_required(API 선불 크레딧 소진)였습니다. 이번 릴리스에서는 추가 유료 호출을 하지 않았고 분석·합성·AI 상담 성공을 주장하지 않습니다. Snap 자체 헤어 Lens도 발행되지 않았습니다. GitHub Windows cloud probe의 도움말 성공과 진단 작업의 녹색 상태는 Lens 빌드 성공을 뜻하지 않습니다. 실제 runtime/export 단계는 그래픽 장치 없음으로 실패했습니다.

사진·카드는 브라우저 로컬 저장이며 외부 매장 동기화는 구현하지 않았습니다. 사진 프레임·얼굴 좌표는 추적 서버로 보내지 않으며, 별도 사진 AI 기능은 동의·인증 후 서버 외부 요청을 사용합니다.

## 최종 v6 검사

- 구문 검사·자동 테스트 111개 통과, Worker 빌드 46자산·9,927,589bytes.
- 마지막 실제 SDK 비교에서6종 모두 photo-2.5d, 얼굴1개·tracked. 부분 정리 2,643분석픽셀에 적용, 5,470분석픽셀은 미해결로 보존했습니다. 얼굴/옷 보존과 경계확장 회귀를 추가했습니다.
- 정수리 바깥 잔여 경계와 몸통 위 긴머리가 여전히 보입니다. 이 기능은 기본off·실험이며 완전 제거/자연복원으로 보고하지 않습니다.
- 390×844에서6종 선택과 문구 갱신, body width390·dialog width352·scrollWidth337=clientWidth337로 가로 넘침 없음 확인.
