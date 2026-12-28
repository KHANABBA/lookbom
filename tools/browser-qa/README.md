# 실제 SDK 통합 검사

저장소 루트에서 node tools/browser-qa/serve.mjs를 실행하고 http://127.0.0.1:4177 을 여세요. 명시 버튼으로 실제 production driver·MediaPipe VIDEO·Three 렌더러를 움직이는 합성 예시 입력에 연결합니다. 엔진 mock이 아닙니다. 카메라 권한·유료 API는 요청하지 않고 프레임을 외부로 전송하지 않습니다. 원본 전환·합성 캡처·종료 상태를 확인하고 Ctrl+C로 서버를 종료하세요. SDK/WASM/모델 최초 다운로드는 필요합니다. 실제 스마트폰 카메라·개인 얼굴·모바일 성능 검증을 대신하지 않습니다.
