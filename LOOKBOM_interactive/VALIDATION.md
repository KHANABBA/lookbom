# 검증 기록 · 룩봄 v5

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
