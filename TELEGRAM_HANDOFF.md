# Telegram 개발 인계

[텔레그램으로 인계문 링크 전달하기](https://t.me/share/url?url=https%3A%2F%2Fgithub.com%2FKHANABBA%2Flookbom%2Fblob%2Fmain%2FTELEGRAM_HANDOFF.md&text=%EB%A3%A9%EB%B4%84%20v5%20%EA%B0%9C%EB%B0%9C%20%EC%9D%B8%EA%B3%84%EC%9E%85%EB%8B%88%EB%8B%A4.%20%EC%95%B1%C2%B7%EA%B3%B5%EA%B0%9C%20%EC%86%8C%EC%8A%A4%C2%B7%ED%85%8C%EC%8A%A4%ED%8A%B8%20%EC%A0%88%EC%B0%A8%C2%B7%EB%82%A8%EC%9D%80%20%EC%9E%91%EC%97%85%EC%9D%80%20%EC%95%84%EB%9E%98%20%EC%9D%B8%EA%B3%84%EB%AC%B8%EC%97%90%20%EC%A0%95%EB%A6%AC%ED%96%88%EC%8A%B5%EB%8B%88%EB%8B%A4.%20%EC%9E%90%EC%B2%B4%20%EB%8B%A8%EB%B0%9C%201%EC%A2%85%EC%9D%98%20%EC%8B%A4%ED%97%98%EC%A0%81%20%EB%B8%8C%EB%9D%BC%EC%9A%B0%EC%A0%80%20%EB%AF%B8%EB%A6%AC%EB%B3%B4%EA%B8%B0%EC%9D%B4%EB%A9%B0%20%EC%8A%A4%EB%A7%88%ED%8A%B8%ED%8F%B0%20%EC%A0%84%EB%A9%B4%20%EC%B9%B4%EB%A9%94%EB%9D%BC%20%EC%8B%A4%EA%B2%80%EC%A6%9D%EC%9D%B4%20%ED%95%84%EC%9A%94%ED%95%A9%EB%8B%88%EB%8B%A4.)

누르면 Telegram에서 받는 대화를 선택하고 문구를 확인한 뒤 보낼 수 있습니다. 이 작업에서는 실제 메시지를 발송하지 않았습니다. [공식 공유 링크 안내](https://core.telegram.org/widgets/share)

아래 문구를 복사해서 전달해도 됩니다.

---

룩봄 v5 개발·테스트 인계드립니다.

앱: https://lookbom-a3-interactive-parkjw.intype88.chatgpt.site
소스: https://github.com/KHANABBA/lookbom
상세 인계: https://github.com/KHANABBA/lookbom/blob/main/LOOKBOM_개발자_인계.md
검사 기록: https://github.com/KHANABBA/lookbom/actions/workflows/check.yml

실시간 기능은 MediaPipe1.5.0 + Three.js0.188.0으로 만든 무설치 브라우저 미리보기입니다. 유료 AR SDK나 OpenAI 키 없이 자체 슬릭 보브 bob 1종을 표시합니다. 원본/단발 비교·크기/높이 조절·같은 프레임 촬영·브라우저 사진 기록·상담 카드 연결을 구현했습니다.

자동 테스트73개·구문 검사·빌드 통과. 실제 SDK VIDEO 모드에 움직이는 합성 예시 입력을 연결해 추적·렌더·촬영·카메라 스트림 종료를 확인했습니다. 실제 사용자 얼굴과 스마트폰 전면 카메라의 추종·속도·발열은 아직 미검증입니다.

현재는 실험적인 3D 겹쳐보기입니다. 모발 표현·얼굴별 맞춤·기존 긴머리 제거·배경 복원·나머지5종은 추가 개발 대상입니다. 별도 OpenAI 사진 AI는 마지막 크레딧 소진 이후 성공 미검증입니다. 실제 매장 전송·기기 간 동기화는 아직 없습니다.

먼저 스마트폰 Safari/Chrome으로 앱을 열어 실시간 헤어 카메라 → 슬릭 보브 선택 → 카메라 허용 → 천천히 얼굴 움직임 → 크기/높이 조절 → 촬영 → 상담 카드/새로고침 복원 → 종료 후 카메라 표시등을 확인해 주세요. Telegram 웹뷰에서 막히면 외부 브라우저로 여세요.

개발은 Node24, LOOKBOM_interactive에서 npm ci → npm run check → npm test → npm run build → npm start. 카메라 없는 개발 환경은 tools/browser-qa/README.md의 실제 SDK 합성 영상 검사로 재현할 수 있습니다.

공동 수정은 Fork → 브랜치 → PR입니다. 공개 링크가 운영 편집/배포 권한을 주지는 않습니다. 키·토큰·.env.local·개인 사진은 GitHub/Telegram/PR에 공유하지 마세요.
